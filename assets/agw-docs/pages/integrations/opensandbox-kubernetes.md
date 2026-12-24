[OpenSandbox](https://github.com/opensandbox-group/OpenSandbox) runs AI agents and code execution workloads in isolated sandboxes. With OpenSandbox [Egress Forward Mode](https://open-sandbox.ai/guides/egress-forward-mode), you can use agentgateway as a centralized egress proxy on Kubernetes without setting proxy environment variables or granting `NET_ADMIN` and `NET_RAW` capabilities inside the sandbox.

When forward mode is enabled, the `opensandbox/egress` sidecar uses `nftables` to transparently redirect outbound TCP traffic from the sandbox to agentgateway over HTTP or HTTPS `CONNECT`. Agentgateway authenticates the sidecar with `Proxy-Authorization`, validates OpenSandbox identity headers, logs per-sandbox attribution, and routes outbound connections by TLS **Server Name Indication (SNI)** or HTTP `Host`.

## Architecture

The following diagram shows how outbound traffic flows from an OpenSandbox sandbox through agentgateway to an upstream origin.

```mermaid
flowchart LR
    sandbox["Sandbox workload"] -->|"nftables redirect"| egress["opensandbox/egress sidecar"]
    egress -->|"CONNECT + Proxy-Authorization + identity headers"| proxy["agentgateway proxy (Tunnel mode)"]
    proxy -->|"TLS SNI passthrough (443)"| origin["Upstream origin (DNS)"]
    proxy -->|"HTTP Host route + header injection (80)"| origin
```

1. The sandbox workload initiates a direct TCP connection without proxy environment variables.
2. The `opensandbox/egress` sidecar intercepts the connection via `nftables` and opens an HTTP or HTTPS `CONNECT` tunnel to agentgateway, attaching `Proxy-Authorization`, `OpenSandbox-Sandbox-Id`, and `OpenSandbox-Sandbox-Namespace`.
3. Agentgateway accepts the `CONNECT` request on port `3128` in Tunnel mode and re-enters internal Gateway listeners on port `443` or port `80`.
4. Agentgateway evaluates `networkAuthorization` and records `sandbox_id` and `sandbox_ns` in access logs using `source.connectHeaders`.
5. For allowed domains, agentgateway routes TLS traffic by SNI (passthrough) or HTTP traffic by `Host` (with optional header injection) and dials the authorized hostname via DNS instead of the raw `CONNECT` IP.

This integration uses Tunnel mode (`connect.mode: Tunnel`) rather than Route mode. OpenSandbox forward mode sends numeric `CONNECT <IP>:<port>` targets, whereas Route mode matches route `hostnames` against the `CONNECT` authority and cannot allowlist domains for numeric targets.

> [!WARNING]
> The example manifests use demo credentials (`opensandbox-demo-key` and `Bearer opensandbox-demo-token`) for local walkthroughs. Replace them before exposing OpenSandbox or agentgateway outside a local cluster.

## Before you begin

- A Kubernetes **1.30+** cluster. Agentgateway `v1.8.x` reconciles `gateway.networking.k8s.io/v1` `TLSRoute`, which requires Kubernetes 1.30 or later. If your cluster runs an earlier version or has no Gateway API CRDs, use [Encrypt the CONNECT hop with outer HTTPS](#encrypt-the-connect-hop-with-outer-https) instead.
- Gateway API `v{{< reuse "agw-docs/versions/k8s-gw-version.md" >}}` standard CRDs and [agentgateway installed]({{< link-hextra path="/documentation/quickstart/install/" >}}) (`v1.8.0+`, verified with `v1.8.1`), with the `{{< reuse "agw-docs/snippets/gatewayclass.md" >}}` GatewayClass.
- OpenSandbox `v{{< reuse "agw-docs/versions/opensandbox.md" >}}` or newer controller (`batchsandbox` or `agent-sandbox` provider) and `opensandbox-server` (`release-{{< reuse "agw-docs/versions/opensandbox.md" >}}`).
- `kubectl` and Python 3.10+ with the `opensandbox` SDK (`uv pip install opensandbox`).
- {{< reuse "agw-docs/snippets/prereq-uv.md" >}}

## Deploy the egress gateway

Deploy a dedicated `Gateway`, dynamic forward proxy backend, and {{< reuse "agw-docs/snippets/policy.md" >}} resources in the `opensandbox` namespace. This configuration authenticates the OpenSandbox egress sidecar, allowlists `example.com` on ports `443` and `80`, and injects sandbox identity headers on HTTP traffic.

1. Create the `opensandbox` namespace.

   ```bash
   kubectl create namespace opensandbox --dry-run=client -o yaml | kubectl apply -f -
   ```

2. Save the following configuration as `gateway-api.yaml` and apply it to your cluster.

   ```yaml
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
   metadata:
     name: opensandbox-egress
     namespace: opensandbox
   spec:
     service:
       spec:
         type: ClusterIP
   ---
   apiVersion: gateway.networking.k8s.io/v1
   kind: Gateway
   metadata:
     name: opensandbox-egress
     namespace: opensandbox
   spec:
     gatewayClassName: {{< reuse "agw-docs/snippets/gatewayclass.md" >}}
     infrastructure:
       parametersRef:
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
         name: opensandbox-egress
     listeners:
       - name: connect
         protocol: HTTP
         port: 3128
         allowedRoutes:
           namespaces:
             from: Same
       - name: https-passthrough
         protocol: TLS
         port: 443
         tls:
           mode: Passthrough
         allowedRoutes:
           namespaces:
             from: Same
       - name: http-egress
         protocol: HTTP
         port: 80
         allowedRoutes:
           namespaces:
             from: Same
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: dynamic-egress
     namespace: opensandbox
   spec:
     dynamicForwardProxy: {}
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: opensandbox-connect-tunnel
     namespace: opensandbox
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: opensandbox-egress
         port: 3128
     frontend:
       connect:
         mode: Tunnel
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: opensandbox-egress-authz
     namespace: opensandbox
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: opensandbox-egress
         port: 443
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: opensandbox-egress
         port: 80
     frontend:
       networkAuthorization:
         action: Require
         policy:
           matchExpressions:
             - 'source.connectHeaders["proxy-authorization"] == "Bearer opensandbox-demo-token" && "opensandbox-sandbox-id" in source.connectHeaders && source.connectHeaders["opensandbox-sandbox-namespace"] == "opensandbox"'
       accessLog:
         attributes:
           add:
             - name: sandbox_id
               expression: 'default(source.connectHeaders["opensandbox-sandbox-id"], "")'
             - name: sandbox_ns
               expression: 'default(source.connectHeaders["opensandbox-sandbox-namespace"], "")'
   ---
   apiVersion: gateway.networking.k8s.io/v1
   kind: TLSRoute
   metadata:
     name: allow-https
     namespace: opensandbox
   spec:
     parentRefs:
       - name: opensandbox-egress
         sectionName: https-passthrough
     hostnames:
       - example.com
     rules:
       - backendRefs:
           - group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
             name: dynamic-egress
             port: 443
   ---
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: allow-http
     namespace: opensandbox
   spec:
     parentRefs:
       - name: opensandbox-egress
         sectionName: http-egress
     hostnames:
       - example.com
     rules:
       - backendRefs:
           - group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
             name: dynamic-egress
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: opensandbox-http-headers
     namespace: opensandbox
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: HTTPRoute
         name: allow-http
     traffic:
       transformation:
         request:
           set:
             - name: x-opensandbox-sandbox-id
               value: 'source.connectHeaders["opensandbox-sandbox-id"]'
             - name: x-opensandbox-sandbox-namespace
               value: 'source.connectHeaders["opensandbox-sandbox-namespace"]'
             - name: x-injected-by
               value: '"agentgateway"'
         response:
           set:
             - name: x-opensandbox-sandbox-id
               value: 'source.connectHeaders["opensandbox-sandbox-id"]'
             - name: x-opensandbox-sandbox-namespace
               value: 'source.connectHeaders["opensandbox-sandbox-namespace"]'
             - name: x-injected-by
               value: '"agentgateway"'
   ```

   ```bash
   kubectl apply -f gateway-api.yaml
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Field | Description |
   |-------|-------------|
   | `spec.gatewayClassName` | Selects the `{{< reuse "agw-docs/snippets/gatewayclass.md" >}}` GatewayClass so agentgateway provisions the proxy Deployment and ClusterIP Service. |
   | `spec.listeners` | Defines the outer `connect` listener on port `3128` and inner listeners on ports `443` (`TLS` `Passthrough`) and `80` (`HTTP`). |
   | `spec.dynamicForwardProxy` | Configures `dynamic-egress` to resolve and dial the authorized destination hostname via DNS rather than the numeric `CONNECT` IP. |
   | `spec.frontend.connect.mode` | Sets `Tunnel` on port `3128` so agentgateway forwards `CONNECT` streams to internal listeners by destination port. |
   | `spec.frontend.networkAuthorization` | Requires `Proxy-Authorization`, `OpenSandbox-Sandbox-Id`, and the expected `OpenSandbox-Sandbox-Namespace` on inner listeners. |
   | `spec.frontend.accessLog.attributes.add` | Records `sandbox_id` and `sandbox_ns` from `source.connectHeaders` on every allowed and denied egress log entry. |
   | `spec.traffic.transformation` | Injects `x-opensandbox-sandbox-id`, `x-opensandbox-sandbox-namespace`, and `x-injected-by` on allowed HTTP requests and responses. |

3. Wait for the Gateway to become programmed.

   ```bash
   kubectl wait --for=condition=Programmed gateway/opensandbox-egress \
     -n opensandbox --timeout=60s
   ```

## Configure OpenSandbox

Configure `opensandbox-server` to inject the `opensandbox/egress` sidecar in forward mode and point it at the `opensandbox-egress` proxy Service. Because `SANDBOX_USE_SERVER_PROXY=true` proxies SDK execution calls through `opensandbox-server`, the server must be able to reach sandbox Pod IPs directly. On local `kind` clusters whose Pod CIDR is not routable from the host, run `opensandbox-server` inside the cluster instead of on the host.

1. Save the following OpenSandbox server configuration as `server.toml`.

   ```toml
   [server]
   host = "127.0.0.1"
   port = 8080
   api_key = "opensandbox-demo-key"

   [runtime]
   type = "kubernetes"
   execd_image = "opensandbox/execd:release-{{< reuse "agw-docs/versions/opensandbox.md" >}}"

   [kubernetes]
   namespace = "opensandbox"
   # Required when running opensandbox-server outside the cluster (host must also reach Pod IPs);
   # leave unset when running in-cluster.
   # kubeconfig_path = "/absolute/path/to/kubeconfig"
   workload_provider = "batchsandbox"                  # or "agent-sandbox"
   sandbox_create_timeout_seconds = 120

   [egress]
   image = "opensandbox/egress:release-{{< reuse "agw-docs/versions/opensandbox.md" >}}"
   mode = "forward"

   [egress.upstream_proxy]
   url = "http://opensandbox-egress.opensandbox.svc.cluster.local:3128"
   authorization = "Bearer opensandbox-demo-token"
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Field | Description |
   |-------|-------------|
   | `runtime.execd_image` | Pins the OpenSandbox `execd` image to `release-{{< reuse "agw-docs/versions/opensandbox.md" >}}`. |
   | `kubernetes.kubeconfig_path` | Leave unset when running inside the cluster. Set to an absolute kubeconfig path only when running `opensandbox-server` on a host that can route to Pod IPs. |
   | `kubernetes.workload_provider` | Selects the OpenSandbox Kubernetes workload controller (`batchsandbox` or `agent-sandbox`). |
   | `egress.mode` | Enables `forward` mode so the egress sidecar redirects outbound sandbox TCP connections via `nftables`. |
   | `egress.upstream_proxy.url` | Cluster-internal HTTP `CONNECT` URL for the `opensandbox-egress` Gateway Service on port `3128`. |
   | `egress.upstream_proxy.authorization` | Static `Proxy-Authorization` credential sent by the sidecar and validated by `networkAuthorization`. |

2. Start `opensandbox-server` using one of the following setups.

   {{< tabs >}}
   {{% tab name="In-cluster (recommended)" %}}
   In the OpenSandbox server Helm chart's `configToml`, replace the existing `[server]` section with the following settings. The API key must match `SANDBOX_API_KEY` in the verification step.

   ```toml
   [server]
   host = "0.0.0.0"
   port = 80
   api_key = "opensandbox-demo-key"
   ```

   Copy the `[runtime]`, `[kubernetes]`, `[egress]`, and `[egress.upstream_proxy]` sections from `server.toml` into `configToml`, replacing any existing sections with the same names. Leave `kubeconfig_path` unset. Deploy `opensandbox/server:release-{{< reuse "agw-docs/versions/opensandbox.md" >}}` with these values and forward the server port locally.

   ```bash
   kubectl port-forward -n opensandbox-system svc/opensandbox-server 8080:80
   ```
   {{% /tab %}}
   {{% tab name="Host-side server" %}}
   Use this setup only when your host can route directly to sandbox Pod IPs. Uncomment and set `[kubernetes].kubeconfig_path` in `server.toml`, then start `opensandbox-server`.

   ```bash
   opensandbox-server --config server.toml
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Verify the integration

Run the verification script from the [OpenSandbox agentgateway-egress example](https://github.com/opensandbox-group/OpenSandbox/tree/main/examples/agentgateway-egress) to confirm allowlist enforcement, anti-spoofing SNI routing, identity header injection, and link-local blocking.

1. Clone or open the OpenSandbox repository and run `main.py` with `SANDBOX_USE_SERVER_PROXY=true`.

   ```bash
   SANDBOX_DOMAIN=127.0.0.1:8080 \
   SANDBOX_API_KEY=opensandbox-demo-key \
   SANDBOX_USE_SERVER_PROXY=true \
   EXPECTED_NAMESPACE=opensandbox \
   uv run python examples/agentgateway-egress/main.py
   ```

   Example output:

   ```text
   Created sandbox: <sandbox-id>
   [PASS] HTTPS passthrough allowed: https://example.com -> 200
   [PASS] HTTPS denied domain blocked: https://example.org
   [PASS] Anti-spoofing SNI routing: 1.1.1.1:443 (SNI=example.com) -> HTTP/1.1 200 OK
   [PASS] HTTP allowed + CONNECT identity headers injected: x-opensandbox-sandbox-id=<sandbox-id>
   [PASS] HTTP denied domain rejected by agentgateway: http://example.org -> 404
   [PASS] Link-local metadata address dropped: 169.254.169.254 (BLOCKED:TimeoutError)
   All agentgateway egress checks passed.
   Sandbox <sandbox-id> destroyed.
   ```

2. Inspect the agentgateway proxy logs to confirm that both allowed and denied requests include `sandbox_id` and `sandbox_ns="opensandbox"`.

   ```bash
   kubectl logs -n opensandbox deploy/opensandbox-egress
   ```

## Encrypt the CONNECT hop with outer HTTPS

Use this optional configuration when you want TLS encryption between the `opensandbox/egress` sidecar and agentgateway (`ca_secret_name`), or when your cluster runs Kubernetes earlier than `1.30` without Gateway API `v1` `TLSRoute` CRDs. Terminating outer TLS on a `tunnelProtocol: connect` bind while routing inner plaintext HTTP on port `80` requires agentgateway `v1.8.0+` ([agentgateway#4546](https://github.com/agentgateway/agentgateway/pull/4546)).

1. Generate a demo **Certificate Authority (CA)** and server TLS certificate, then create the `gateway-ca` and `gateway-tls` Secrets in the `opensandbox` namespace.

   ```bash
   mkdir -p /tmp/ag-k8s-certs
   openssl req -x509 -newkey rsa:2048 -nodes \
     -keyout /tmp/ag-k8s-certs/ca.key -out /tmp/ag-k8s-certs/ca.crt \
     -days 30 -subj "/CN=opensandbox-agentgateway-ca"
   openssl req -newkey rsa:2048 -nodes \
     -keyout /tmp/ag-k8s-certs/tls.key -out /tmp/ag-k8s-certs/tls.csr \
     -subj "/CN=agentgateway-standalone.opensandbox.svc.cluster.local"
   printf "subjectAltName=DNS:agentgateway-standalone,DNS:agentgateway-standalone.opensandbox,DNS:agentgateway-standalone.opensandbox.svc,DNS:agentgateway-standalone.opensandbox.svc.cluster.local\n" \
     > /tmp/ag-k8s-certs/ext.cnf
   openssl x509 -req -in /tmp/ag-k8s-certs/tls.csr \
     -CA /tmp/ag-k8s-certs/ca.crt -CAkey /tmp/ag-k8s-certs/ca.key -CAcreateserial \
     -out /tmp/ag-k8s-certs/tls.crt -days 30 -extfile /tmp/ag-k8s-certs/ext.cnf

   kubectl create namespace opensandbox --dry-run=client -o yaml | kubectl apply -f -
   kubectl create secret generic gateway-ca -n opensandbox \
     --from-file=ca.crt=/tmp/ag-k8s-certs/ca.crt --dry-run=client -o yaml | kubectl apply -f -
   kubectl create secret tls gateway-tls -n opensandbox \
     --cert=/tmp/ag-k8s-certs/tls.crt --key=/tmp/ag-k8s-certs/tls.key --dry-run=client -o yaml | kubectl apply -f -
   ```

2. Save the following manifests as `standalone-https.yaml`, apply them, and wait for the Deployment to become ready.

   ```yaml
   apiVersion: v1
   kind: ConfigMap
   metadata:
     name: agentgateway-standalone-config
     namespace: opensandbox
   data:
     config.yaml: |
       frontendPolicies:
         accessLog:
           add:
             sandbox_id: 'default(source.connectHeaders["opensandbox-sandbox-id"], "")'
             sandbox_ns: 'default(source.connectHeaders["opensandbox-sandbox-namespace"], "")'
         networkAuthorization:
           rules:
           - 'source.connectHeaders["proxy-authorization"] == "Bearer opensandbox-demo-token" && "opensandbox-sandbox-id" in source.connectHeaders && source.connectHeaders["opensandbox-sandbox-namespace"] == "opensandbox"'

       binds:
       - port: 3128
         tunnelProtocol: connect
         listeners:
         - name: outer-tls
           hostname: "*"
           protocol: HTTPS
           tls:
             cert: /etc/agentgateway/tls/tls.crt
             key: /etc/agentgateway/tls/tls.key
           routes: []
       - port: 443
         mode: internal
         listeners:
         - name: https-passthrough
           hostname: "*"
           protocol: TLS
           tcpRoutes:
           - name: allow-https
             hostnames:
             - example.com
             backends:
             - dynamic: {}
       - port: 80
         mode: internal
         listeners:
         - name: http-egress
           hostname: "*"
           protocol: HTTP
           routes:
           - name: allow-http
             hostnames:
             - example.com
             policies:
               transformations:
                 request:
                   set:
                     x-opensandbox-sandbox-id: 'source.connectHeaders["opensandbox-sandbox-id"]'
                     x-opensandbox-sandbox-namespace: 'source.connectHeaders["opensandbox-sandbox-namespace"]'
                     x-injected-by: '"agentgateway"'
                 response:
                   set:
                     x-opensandbox-sandbox-id: 'source.connectHeaders["opensandbox-sandbox-id"]'
                     x-opensandbox-sandbox-namespace: 'source.connectHeaders["opensandbox-sandbox-namespace"]'
                     x-injected-by: '"agentgateway"'
             backends:
             - dynamic: {}
   ---
   apiVersion: apps/v1
   kind: Deployment
   metadata:
     name: agentgateway-standalone
     namespace: opensandbox
   spec:
     replicas: 1
     selector:
       matchLabels:
         app: agentgateway-standalone
     template:
       metadata:
         labels:
           app: agentgateway-standalone
       spec:
         containers:
         - name: agentgateway
           image: cr.agentgateway.dev/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}}
           args: ["-f", "/etc/agentgateway/config/config.yaml"]
           ports:
           - containerPort: 3128
             name: connect
           - containerPort: 15021
             name: health
           readinessProbe:
             httpGet:
               path: /healthz/ready
               port: 15021
             initialDelaySeconds: 1
             periodSeconds: 3
           volumeMounts:
           - name: config
             mountPath: /etc/agentgateway/config
             readOnly: true
           - name: tls
             mountPath: /etc/agentgateway/tls
             readOnly: true
         volumes:
         - name: config
           configMap:
             name: agentgateway-standalone-config
         - name: tls
           secret:
             secretName: gateway-tls
   ---
   apiVersion: v1
   kind: Service
   metadata:
     name: agentgateway-standalone
     namespace: opensandbox
   spec:
     selector:
       app: agentgateway-standalone
     ports:
     - name: connect
       port: 3128
       targetPort: 3128
   ```

   ```bash
   kubectl apply -f standalone-https.yaml
   kubectl rollout status deployment/agentgateway-standalone \
     -n opensandbox --timeout=60s
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Field | Description |
   |-------|-------------|
   | `data["config.yaml"]` | Embeds the standalone agentgateway configuration enforcing `networkAuthorization`, access-log attribution, and internal listeners on ports `443` and `80`. |
   | `binds[].tunnelProtocol` | Sets `connect` on port `3128` alongside an `HTTPS` listener (`outer-tls`) that terminates TLS using the mounted `gateway-tls` Secret. |
   | `binds[].mode` | Sets `internal` on ports `443` and `80` so only tunneled traffic from the `CONNECT` listener reaches those listeners. |
   | `spec.template.spec.containers[].image` | Runs `cr.agentgateway.dev/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}}` (`v1.8.0+` is required for outer-HTTPS `CONNECT` with inner HTTP on port `80`). |

3. Replace the entire `[egress.upstream_proxy]` section, including its header, with the following block. Edit `configToml` in your Helm values for an in-cluster server or `server.toml` for a host-side server.

   ```toml
   [egress.upstream_proxy]
   url = "https://agentgateway-standalone.opensandbox.svc.cluster.local:3128"
   authorization = "Bearer opensandbox-demo-token"
   ca_secret_name = "gateway-ca"
   ```

4. Apply the updated configuration to `opensandbox-server`. For a host-side server, restart it with the updated `server.toml`.

   For an in-cluster server, run `helm upgrade` with the updated values. The upgrade replaces the server Pod and ends the existing port-forwarding session. Wait for the rollout to finish, then restart port forwarding.

   ```bash
   kubectl rollout status deployment/opensandbox-server -n opensandbox-system
   kubectl port-forward -n opensandbox-system svc/opensandbox-server 8080:80
   ```

5. In another terminal, rerun `main.py` and inspect the standalone proxy logs.

   ```bash
   SANDBOX_DOMAIN=127.0.0.1:8080 \
   SANDBOX_API_KEY=opensandbox-demo-key \
   SANDBOX_USE_SERVER_PROXY=true \
   EXPECTED_NAMESPACE=opensandbox \
   uv run python examples/agentgateway-egress/main.py

   kubectl logs -n opensandbox deploy/agentgateway-standalone
   ```

## TLS interception and credential injection

To inspect HTTPS payloads or inject upstream API keys on HTTPS endpoints (such as LLM APIs), add an `HTTPS` listener that uses dynamic certificate generation (`agentgateway.dev/tls-certificate-source: DYNAMIC_CA`) and bake or mount the dynamic CA root certificate into your sandbox image.

## Troubleshooting

- **Gateway is not programmed or `TLSRoute` fails CRD validation:** Confirm that the cluster runs Kubernetes `1.30+` and has Gateway API `v{{< reuse "agw-docs/versions/k8s-gw-version.md" >}}` standard CRDs installed. On older clusters, use [Encrypt the CONNECT hop with outer HTTPS](#encrypt-the-connect-hop-with-outer-https).
- **Sandbox creation times out when running `opensandbox-server` on the host:** On local `kind` clusters, the Pod CIDR is not routable from the host, so `SANDBOX_USE_SERVER_PROXY=true` cannot reach sandbox Pods. Deploy `opensandbox-server` inside the cluster and connect through `kubectl port-forward`.
- **Connections fail `networkAuthorization`:** Verify that `[egress.upstream_proxy].authorization` in `server.toml` matches `source.connectHeaders["proxy-authorization"]` and that `[kubernetes].namespace` matches the namespace check in `opensandbox-egress-authz`.
- **TOML reports a duplicate table or key when switching to outer HTTPS:** Replace the entire `[egress.upstream_proxy]` section, including the header, with the outer HTTPS block. Commenting out only `url` and `authorization` leaves a duplicate header.
- **Inner HTTP traffic on port `80` dials port `443` under outer HTTPS:** Upgrade agentgateway to `v1.8.0` or newer, which includes the fix in [agentgateway#4546](https://github.com/agentgateway/agentgateway/pull/4546).

## Clean up

Delete the Gateway API resources or the optional standalone outer-HTTPS resources when testing is complete.

```bash
# Gateway API deployment
kubectl delete -f gateway-api.yaml --ignore-not-found

# Optional standalone outer-HTTPS deployment
kubectl delete -f standalone-https.yaml --ignore-not-found
kubectl delete secret gateway-ca gateway-tls -n opensandbox --ignore-not-found
```

## References

- [OpenSandbox agentgateway-egress example](https://github.com/opensandbox-group/OpenSandbox/tree/main/examples/agentgateway-egress)
- [OpenSandbox Agentgateway Egress walkthrough](https://open-sandbox.ai/examples/agentgateway-egress)
- [OpenSandbox Egress Forward Mode guide](https://open-sandbox.ai/guides/egress-forward-mode)
- {{< version include-if="main" >}}[OpenSandbox standalone integration guide](/docs/standalone/main/integrations/opensandbox/){{< /version >}}{{< version exclude-if="main" >}}[OpenSandbox standalone integration guide](/docs/standalone/latest/integrations/opensandbox/){{< /version >}}
