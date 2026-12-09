---
title: "Expose Strimzi Kafka Through agentgateway with TLSRoute"
category: "Tutorial"
image: "img/blog/kafka-strimzi-tlsroute/cover.png"
summary: "Agents are only as useful as the context they can reach, and much of that context moves as events in Kafka. Put agentgateway in front of a Strimzi Kafka cluster and reach it from your laptop through a Gateway API TLSRoute."
toc: true
publishDate: 2026-12-09
author: "Hugo Guerrero"
description: "Use agentgateway as the single ingress for a Strimzi Kafka cluster. A TLS passthrough listener and one TLSRoute per broker let Kafka clients on your laptop reach a kind cluster on localhost:9094, with no port-forward. Includes every manifest and the commands to test it."
---

{{< reuse-image src="img/blog/kafka-strimzi-tlsroute/cover.png" alt="Hand-drawn diagram: a Kafka client on a laptop connects to localhost:9094, agentgateway passes TLS through and routes by SNI with one TLSRoute to the Kafka bootstrap Service and one to the broker-0 Service inside a kind cluster" >}}

Agents are only as useful as the context they can reach. Most of the attention goes to the models and the tools: LLM providers, MCP servers, other agents. But a lot of the context that matters most does not sit behind an API. An order shipped. A payment failed. A build broke. That context moves as **events**, and for many companies those events live in Kafka.

I have written before about why this matters for agents. A proactive agent should [start work from an event](https://theagenticarch.com/posts/always-on-agents-need-a-home/), not from a cron job that polls. An agent that acts on business state needs [a durable, ordered history](https://theagenticarch.com/posts/agents-need-history-not-just-memory/) of what happened. And event streams deserve [the same product discipline as APIs](https://theagenticarch.com/posts/events-are-apis-too/): an owner, a contract, and purpose-based access.

All of that assumes one boring thing works: clients can reach the cluster. This post is about that part. We will put [agentgateway](https://agentgateway.dev) in front of a [Strimzi](https://strimzi.io) Kafka cluster and reach it from the host machine through a Gateway API `TLSRoute`.

## Why these three pieces

**agentgateway** is an open source proxy, a Linux Foundation project written in Rust. It was built for agent traffic: LLM requests, MCP tool calls and agent-to-agent (A2A) traffic. It is also a Kubernetes Gateway API implementation, so the same gateway handles HTTP and gRPC, and, as we use here, TLS passthrough through `TLSRoute`. One gateway and one set of Gateway API resources can cover the traffic an agent depends on, including the events.

**Strimzi** runs Apache Kafka on Kubernetes. You describe the cluster with custom resources (`Kafka`, `KafkaNodePool`, `KafkaTopic`, `KafkaUser`) and operators do the rest. It is a [CNCF incubating project](https://www.cncf.io/blog/2024/02/08/strimzi-joins-the-cncf-incubator/). Since Strimzi 1.1 it also has a listener type called `tlsroute`, which creates the `TLSRoute` resources for you. That is what makes this tutorial short.

**kind** gives us a cluster on the laptop. We map one host port to the gateway, so clients connect to `localhost:9094`.

## What you will build

{{< reuse-image src="img/blog/kafka-strimzi-tlsroute/architecture.png" alt="Hand-drawn flow: a host Kafka client connects over TLS with SNI to 127.0.0.1:9094, which kind maps to NodePort 30094 on the kind node. That reaches the agentgateway Gateway kafka-gateway, a TLS Passthrough listener on 9094. The gateway matches the SNI name and sends bootstrap.kafka.localtest.me to the bootstrap Service and broker-0.kafka.localtest.me to the broker-0 Service, each through its own TLSRoute." >}}

The manifests and scripts are in [hguerrero/agentgateway-strimzi](https://github.com/hguerrero/agentgateway-strimzi).

## Why this needs a TLSRoute

A Kafka client does not stay on the address you gave it. It connects to the **bootstrap** address, asks for cluster metadata, and then connects to **each broker** at the address that broker advertises. So every broker needs its own address that reaches that broker, and the cluster needs one for bootstrap.

On a Gateway you have three route types to choose from, and only one fits:

- **HTTPRoute** needs to read HTTP requests. Kafka is not HTTP, and the traffic is TLS that we do not want to terminate.
- **TCPRoute** has no hostname to match on. One gateway port maps to one backend, so you end up with one port per broker.
- **TLSRoute** matches on the SNI name in the TLS handshake. One port can serve the bootstrap and every broker, each with its own hostname.

Giving each broker its own port or load balancer also works, and Strimzi supports it with its `nodeport` and `loadbalancer` listeners. The cost is one port or IP address per broker. With SNI, scaling the cluster adds a hostname, not a network resource.

With `mode: Passthrough`, the gateway reads the SNI name from the first TLS message and forwards the stream. It never decrypts it. Kafka's own certificates stay in place from client to broker.

## Prerequisites

- Docker, `kind`, `kubectl`, `helm`
- [`kafkactl`](https://deviceinsight.github.io/kafkactl/) for the test: `brew install deviceinsight/packages/kafkactl`

Clone the example repo and work from its root:

```bash
git clone https://github.com/hguerrero/agentgateway-strimzi.git
cd agentgateway-strimzi
```

The versions used here are kind v0.33.0, Gateway API v1.6.3, agentgateway v1.7.0 and Strimzi 1.3.1.

## Step 1: Create the kind cluster

1. Look at `kind-config.yaml`:

   ```yaml
   kind: Cluster
   apiVersion: kind.x-k8s.io/v1alpha4
   nodes:
     - role: control-plane
       extraPortMappings:
         # host:9094 -> kind node:30094 (the NodePort of the gateway Service)
         - containerPort: 30094
           hostPort: 9094
           listenAddress: "127.0.0.1"
           protocol: TCP
   ```

   Port 9094 on your machine goes to port 30094 on the kind node. In Step 4 we pin the gateway's Service to that NodePort.

2. Create the cluster:

   ```bash
   kind create cluster --name kafka-tlsroute --config kind-config.yaml
   ```

3. You should see `You can now use your cluster with: kubectl cluster-info --context kind-kafka-tlsroute`.

## Step 2: Install Gateway API and agentgateway

1. Install the Gateway API CRDs. `TLSRoute` is in the standard channel, so you do not need the experimental one:

   ```bash
   kubectl apply --server-side -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.6.3/standard-install.yaml
   ```

2. Install the agentgateway CRDs and the controller:

   ```bash
   helm upgrade -i --create-namespace -n agentgateway-system --version v1.7.0 \
     agentgateway-crds oci://cr.agentgateway.dev/charts/agentgateway-crds
   helm upgrade -i -n agentgateway-system --version v1.7.0 --wait \
     agentgateway oci://cr.agentgateway.dev/charts/agentgateway
   ```

3. Check that the `agentgateway` GatewayClass is accepted:

   ```bash
   kubectl get gatewayclass
   ```

   ```text
   NAME           CONTROLLER                      ACCEPTED   AGE
   agentgateway   agentgateway.dev/agentgateway   True       30s
   ```

## Step 3: Install the Strimzi operator

Install it after the Gateway API CRDs. The operator looks for the `TLSRoute` resource when it starts. If you install it first, restart the operator deployment once the CRDs exist.

```bash
kubectl create ns kafka
helm upgrade -i -n kafka --version 1.3.1 --wait \
  strimzi oci://quay.io/strimzi-helm/strimzi-kafka-operator
```

## Step 4: Create the Gateway

Open `manifests/gateway.yaml`. It has two resources.

1. `AgentgatewayParameters` customizes the Service that agentgateway generates for the Gateway. The overlay is merged into the generated Service, and here it pins the type and port that the kind mapping points at:

   ```yaml
   apiVersion: agentgateway.dev/v1alpha1
   kind: AgentgatewayParameters
   metadata:
     name: nodeport
     namespace: kafka
   spec:
     service:
       spec:
         type: NodePort
         ports:
           - port: 9094
             nodePort: 30094
   ```

2. The `Gateway` has one TLS listener in passthrough mode. The wildcard hostname covers the bootstrap name and every broker name:

   ```yaml
   apiVersion: gateway.networking.k8s.io/v1
   kind: Gateway
   metadata:
     name: kafka-gateway
     namespace: kafka
   spec:
     gatewayClassName: agentgateway
     infrastructure:
       parametersRef:
         group: agentgateway.dev
         kind: AgentgatewayParameters
         name: nodeport
     listeners:
       - name: kafka-tls
         protocol: TLS
         port: 9094
         hostname: "*.kafka.localtest.me"
         tls:
           mode: Passthrough # Kafka's own TLS is untouched; the gateway only routes on SNI
         allowedRoutes:
           namespaces:
             from: Same
           kinds:
             - kind: TLSRoute
   ```

   `localtest.me` and its subdomains resolve to `127.0.0.1`, so there is nothing to add to `/etc/hosts`.

3. The Gateway and Kafka live in the same namespace, so `allowedRoutes.namespaces.from: Same` is enough for the routes to attach.

## Step 5: Create the Kafka cluster

Open `manifests/kafka.yaml`. The part that matters is the `external` listener:

```yaml
listeners:
  - name: external
    port: 9094
    type: tlsroute
    tls: true
    configuration:
      # Strimzi creates one TLSRoute per hostname and attaches it to the Gateway.
      bootstrap:
        host: bootstrap.kafka.localtest.me
      hostTemplate: broker-{nodeId}.kafka.localtest.me
      advertisedPortTemplate: "9094" # the port clients reach on the host
      parentRefs:
        - group: gateway.networking.k8s.io
          kind: Gateway
          name: kafka-gateway
```

1. `bootstrap.host` is the name clients start with.
2. `hostTemplate` gives each broker its name. `{nodeId}` is replaced with the broker's node ID, so broker 0 is `broker-0.kafka.localtest.me`.
3. `advertisedPortTemplate` is the port clients are told to use for each broker. It must be the port clients reach on the host, which is 9094 here. If it does not match, clients are sent to a port the gateway does not listen on.
4. `parentRefs` points at the Gateway. This is how Strimzi knows where to attach the routes it creates.

The rest of the file is a single-node KRaft cluster with ephemeral storage, which is enough for a demo.

Apply both files and wait for the cluster:

```bash
kubectl apply -f manifests/gateway.yaml -f manifests/kafka.yaml
kubectl -n kafka wait kafka/my-cluster --for=condition=Ready --timeout=300s
```

Now look at what exists:

```bash
kubectl -n kafka get gateway,svc,tlsroute
```

```text
NAME                                              CLASS          ADDRESS        PROGRAMMED   AGE
gateway.gateway.networking.k8s.io/kafka-gateway   agentgateway   10.96.111.16   True         31s

NAME                                          TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                      AGE
service/kafka-gateway                         NodePort    10.96.111.16    <none>        9094:30094/TCP               31s
service/my-cluster-dual-role-0                ClusterIP   10.96.227.197   <none>        9094/TCP                     30s
service/my-cluster-kafka-bootstrap            ClusterIP   10.96.243.27    <none>        9091/TCP                     30s
service/my-cluster-kafka-brokers              ClusterIP   None            <none>        9090/TCP,9091/TCP,8443/TCP   30s
service/my-cluster-kafka-external-bootstrap   ClusterIP   10.96.17.34     <none>        9094/TCP                     30s

NAME                                                            AGE
tlsroute.gateway.networking.k8s.io/my-cluster-dual-role-0       30s
tlsroute.gateway.networking.k8s.io/my-cluster-kafka-bootstrap   30s
```

Three things to notice:

- The Gateway is `PROGRAMMED: True`.
- The `kafka-gateway` Service is a `NodePort` on `9094:30094`. That is the overlay from Step 4.
- Strimzi created two TLSRoutes for you: one for the bootstrap name and one for broker 0. You did not write either of them.

## Step 6: Connect from your machine

1. Look at `.kafkactl.yml` in the repo root. The `agentgateway` context points at the bootstrap name and uses the cluster CA:

   ```yaml
   contexts:
     agentgateway:
       brokers:
         - bootstrap.kafka.localtest.me:9094
       tls:
         enabled: true
         ca: ./ca.crt # Strimzi cluster CA, extracted from the my-cluster-cluster-ca-cert secret
       clientID: kafkactl-agentgateway
       requestTimeout: 10s

   current-context: agentgateway
   ```

2. Run the test script. It extracts the CA from the `my-cluster-cluster-ca-cert` secret into `ca.crt`, then lists the brokers, creates a topic, produces a message and consumes it:

   ```bash
   ./scripts/test.sh
   ```

3. You should see output similar to this:

   ```text
   ID     ADDRESS
   0      broker-0.kafka.localtest.me:9094
   topic deleted: demo
   topic created: demo
   1 messages produced
   hello through agentgateway
   ```

The first two lines are the important ones. Kafka told the client that broker 0 lives at `broker-0.kafka.localtest.me:9094`. The client connected to that name, went through the same gateway listener, and the second TLSRoute sent it to the right broker. The client verified the broker certificate against the cluster CA, so the connection was TLS from your terminal to the broker.

No `kubectl port-forward` is running. If you do not have `kafkactl`, `./scripts/test-docker.sh` runs the same test with the Kafka CLI in a container.

## Step 7: See the SNI routing

Here is the same routing without any Kafka client. `openssl` connects to the host port and sends a hostname:

```bash
for h in bootstrap broker-0 nope; do
  printf "$h: "
  echo | openssl s_client -connect 127.0.0.1:9094 -servername $h.kafka.localtest.me 2>/dev/null \
    | grep -m1 -o "subject=.*\|no peer certificate available" || echo "no TLS (connection closed)"
done
```

```text
bootstrap: subject=O=io.strimzi, CN=my-cluster-kafka
broker-0: subject=O=io.strimzi, CN=my-cluster-kafka
nope: no peer certificate available
```

The two known names get Kafka's certificate. The gateway never presented one of its own. The name with no TLSRoute gets nothing, because there is no route for it.

## What the gateway does here, and what it does not

This is a routing setup, so it helps to be exact about it.

- **What it does.** It gives Kafka a single entry point that you manage with the same Gateway API resources as the rest of your traffic. Routing is by SNI, and Strimzi keeps the routes in sync with the brokers.
- **What it does not do.** The gateway does not read Kafka's protocol, because it does not decrypt the TLS. Authentication, ACLs and topic-level access stay with Kafka, through Strimzi's `KafkaUser` and the listener's authentication settings. The demo cluster here has no authentication, so do not copy it as is.

That split is fine for this use. In the events-as-products picture, the contract, ownership and access rules still belong to the event itself. The gateway's job is to make the cluster reachable in a consistent and declarative way.

## Moving beyond kind

Three things change when you leave the laptop:

1. **The Service.** Drop the `AgentgatewayParameters` overlay and let the Gateway's Service be a `LoadBalancer`. The host port mapping goes away.
2. **DNS.** Replace `localtest.me` with a wildcard record for a domain you own, pointing at the load balancer. Update `bootstrap.host` and `hostTemplate` to match.
3. **Brokers.** Raise `replicas` in the `KafkaNodePool`. According to the Strimzi announcement, the operator adds a `TLSRoute` for each new broker, so there is nothing else to create. For the Strimzi side in more detail, see their post on [TLSRoute support](https://strimzi.io/blog/2026/07/09/gateway-api-tlsroute-support-in-strimzi/).

## Clean up

```bash
./scripts/cleanup.sh
```

This deletes the `kafka-tlsroute` kind cluster.

## Where to go next

You now have a Kafka cluster reachable through the same kind of gateway that can front your LLM providers, MCP servers and agents. That is the part I find most useful: one place to look, and one set of Gateway API resources, for the traffic that agents depend on, events included.

- Get the [example repo](https://github.com/hguerrero/agentgateway-strimzi) and try the scaling step.
- Read about [agentgateway](https://agentgateway.dev) and its [Kubernetes docs](https://agentgateway.dev/docs/kubernetes/latest/).
- Read why event streams need [the same discipline as APIs](https://theagenticarch.com/posts/events-are-apis-too/).
