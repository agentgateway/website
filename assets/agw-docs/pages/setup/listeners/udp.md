The following guide deploys a sample DNS server, sets up a UDP listener on the gateway, and creates a [UDPRoute](https://gateway-api.sigs.k8s.io/geps/gep-2645/) to the DNS server.

## About UDP routes {#about}

Use UDP routes for protocols that run on UDP, such as DNS. Consider the following behavior before you use a UDP route.

* **One route per listener.** A UDP datagram has no hostname or path to match on, so each listener serves only one UDP route. If you attach several UDPRoutes to one listener, or add several rules to one UDPRoute, only the oldest route and its first rule serve traffic. The other UDPRoutes still report `Accepted: True`.
* **Sessions.** Agentgateway creates a session for each client address and port, and sends the replies of the backend to that client. A session ends after 60 seconds without traffic. If the backend never replies, the session ends after 10 seconds. You cannot change these timeouts.
* **Session limit.** Each UDP port serves up to 8,192 sessions at a time on each proxy replica. Agentgateway drops datagrams from new clients above this limit, and counts them in the `agentgateway_downstream_connections_shed_total` metric.
* **Weights.** If the route has more than one backend, agentgateway selects a backend by weight when a session starts. All datagrams in the session go to the same backend.
* **Policies.** An {{< reuse "agw-docs/snippets/policy.md" >}} cannot target a UDPRoute. To control which clients can send UDP traffic, target the Gateway with a `frontend.networkAuthorization` policy. HTTP policies, such as rate limits and transformations, do not apply to UDP traffic.
* **Ports.** A Gateway can have a TCP listener and a UDP listener on the same port, such as port 53 for DNS. A second UDP listener on the same port is not supported. If a ListenerSet adds one, that listener reports `Conflicted: True` with the reason `ProtocolConflict`.

## Before you begin

1. Install the Gateway API CRDs and the control plane by following the [Get started guide]({{< link-hextra path="/documentation/quickstart/install/" >}}). UDPRoute requires the `v1` API, which the standard channel includes since Gateway API 1.6.

2. Deploy a sample DNS server. The server listens on port 5353 and answers requests for `app.example.com` with the `192.0.2.10` address.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: v1
   kind: ConfigMap
   metadata:
     name: dns-server
     namespace: default
     labels:
       app: dns-server
   data:
     Corefile: |
       .:5353 {
         hosts {
           192.0.2.10 app.example.com
         }
         log
       }
   ---
   apiVersion: apps/v1
   kind: Deployment
   metadata:
     name: dns-server
     namespace: default
     labels:
       app: dns-server
   spec:
     selector:
       matchLabels:
         app: dns-server
     template:
       metadata:
         labels:
           app: dns-server
       spec:
         containers:
         - name: coredns
           image: registry.k8s.io/coredns/coredns:v1.12.1
           args: ["-conf", "/etc/coredns/Corefile"]
           ports:
           - containerPort: 5353
             protocol: UDP
           volumeMounts:
           - name: config
             mountPath: /etc/coredns
         volumes:
         - name: config
           configMap:
             name: dns-server
   ---
   apiVersion: v1
   kind: Service
   metadata:
     name: dns-server
     namespace: default
     labels:
       app: dns-server
   spec:
     selector:
       app: dns-server
     ports:
     - name: dns
       protocol: UDP
       port: 53
       targetPort: 5353
   EOF
   ```

## Set up the Gateway for UDP routes {#udp-setup}

1. Create a Gateway with a UDP listener on port 5300.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: Gateway
   metadata:
     name: udp-gateway
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     labels:
       app: dns-server
   spec:
     gatewayClassName: {{< reuse "agw-docs/snippets/gatewayclass.md" >}}
     listeners:
     - name: dns
       protocol: UDP
       port: 5300
       allowedRoutes:
         namespaces:
           from: All
         kinds:
         - kind: UDPRoute
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Setting | Description |
   | -- | -- |
   | `spec.gatewayClassName` | The name of the Kubernetes GatewayClass that you want to use to configure the Gateway. |
   | `spec.listeners` | The listeners for this Gateway. This example listens for UDP traffic on port 5300. |
   | `spec.listeners[].allowedRoutes` | The routes that can attach to the listener. This example allows UDPRoutes from any namespace. |

2. Verify that the Gateway is programmed.

   ```sh
   kubectl get gateway udp-gateway -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   Example output:

   ```console
   NAME          CLASS          ADDRESS       PROGRAMMED   AGE
   udp-gateway   agentgateway   203.0.113.5   True         6s
   ```

3. Verify that the Service for the Gateway exposes the UDP port.

   ```sh
   kubectl get svc udp-gateway -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   Example output:

   ```console
   NAME          TYPE           CLUSTER-IP     EXTERNAL-IP   PORT(S)          AGE
   udp-gateway   LoadBalancer   10.96.23.148   203.0.113.5   5300:30992/UDP   6s
   ```

## Create a UDPRoute {#udproute}

1. Create a UDPRoute that forwards traffic from the `dns` listener to the DNS server. The UDPRoute and the Service are in the same namespace, so you do not need a ReferenceGrant.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: UDPRoute
   metadata:
     name: dns
     namespace: default
     labels:
       app: dns-server
   spec:
     parentRefs:
     - name: udp-gateway
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
       sectionName: dns
     rules:
     - backendRefs:
       - name: dns-server
         port: 53
   EOF
   ```

2. Verify that the UDPRoute reports `Accepted` and `ResolvedRefs`.

   ```sh
   kubectl get udproute dns -n default -o jsonpath='{range .status.parents[0].conditions[*]}{.type}={.status}{"\n"}{end}'
   ```

   Example output:

   ```console
   Accepted=True
   ResolvedRefs=True
   ```

## Verify the UDP route {#verify-udp-route}

Send a DNS request through the gateway. Verify that you get the `192.0.2.10` address from the sample DNS server.

{{< tabs >}}
{{% tab name="Cloud Provider LoadBalancer" %}}
```sh
export INGRESS_GW_ADDRESS=$(kubectl get svc -n {{< reuse "agw-docs/snippets/namespace.md" >}} udp-gateway -o jsonpath="{.status.loadBalancer.ingress[0]['hostname','ip']}")
dig @$INGRESS_GW_ADDRESS -p 5300 app.example.com +short
```
{{% /tab %}}
{{% tab name="In-cluster client for local testing" %}}
The `kubectl port-forward` command does not support UDP, so send the request from a pod in the cluster.

```sh
kubectl run dns-client --rm -i --restart=Never --image=nicolaka/netshoot -- \
  dig @udp-gateway.{{< reuse "agw-docs/snippets/namespace.md" >}}.svc.cluster.local -p 5300 app.example.com +short
```
{{% /tab %}}
{{< /tabs >}}

Example output:

```console
192.0.2.10
```

Agentgateway writes one access log entry for each session, after the session ends. The entry has the `protocol=udp` field.

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete udproute,deployment,service,configmap -n default -l app=dns-server
kubectl delete gateway udp-gateway -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
