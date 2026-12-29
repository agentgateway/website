[OpenSandbox](https://github.com/opensandbox-group/OpenSandbox) runs AI agents and code execution workloads in isolated sandboxes. With OpenSandbox [Egress Forward Mode](https://open-sandbox.ai/guides/egress-forward-mode), you can run standalone agentgateway on Docker as a transparent egress proxy without setting proxy environment variables or granting `NET_ADMIN` and `NET_RAW` capabilities inside the sandbox.

In forward mode, the `opensandbox/egress` sidecar redirects outbound TCP connections from the sandbox via `nftables` to agentgateway over HTTP `CONNECT`. Agentgateway authenticates the sidecar using `Proxy-Authorization`, reads per-sandbox identity headers from `source.connectHeaders`, and enforces allowlists by TLS **Server Name Indication (SNI)** or HTTP `Host`. For general concepts on agentgateway `CONNECT` proxying, see [Egress proxy]({{< link-hextra path="/documentation/configuration/egress-proxy/" >}}).

## Architecture

The following diagram shows how outbound Docker sandbox traffic reaches an upstream origin through standalone agentgateway.

```mermaid
flowchart LR
    sandbox["Docker sandbox (no proxy env vars)"] -->|"nftables redirect"| egress["opensandbox/egress sidecar"]
    egress -->|"HTTP CONNECT + Proxy-Authorization + OpenSandbox-Sandbox-Id"| proxy["agentgateway (tunnelProtocol: connect)"]
    proxy -->|"TLS SNI passthrough (443)"| origin["Upstream origin (DNS)"]
    proxy -->|"HTTP Host route + header injection (80)"| origin
```

1. A sandbox container opens an outbound TCP connection directly with no `HTTP_PROXY` or `HTTPS_PROXY` environment variables.
2. The `opensandbox/egress` sidecar intercepts the connection with `nftables` and sends an HTTP `CONNECT <ip>:<port>` request to agentgateway on port `3128`, including `Proxy-Authorization` and `OpenSandbox-Sandbox-Id`.
3. Agentgateway accepts the tunnel on port `3128` (`tunnelProtocol: connect`) and re-enters internal binds on port `443` or port `80`.
4. Agentgateway validates `networkAuthorization` and logs `sandbox_id` using `source.connectHeaders`.
5. For allowed hostnames, agentgateway passes TLS traffic through by SNI or routes HTTP traffic by `Host` (injecting identity headers), dialing the authorized hostname via DNS rather than the raw `CONNECT` IP.

This integration uses Tunnel mode (`tunnelProtocol: connect`) rather than Route mode (`frontendPolicies.connect.mode: route`). OpenSandbox forward mode sends numeric `CONNECT <IP>:<port>` targets, whereas Route mode matches route `hostnames` against the `CONNECT` authority and cannot allowlist domains for numeric targets.

> [!WARNING]
> The example configuration files contain demo credentials (`opensandbox-demo-key` and `Bearer opensandbox-demo-token`) for local testing. Replace them before exposing OpenSandbox or agentgateway outside a local host.

## Before you begin

- {{< reuse "agw-docs/snippets/prereq-docker.md" >}} Use bridge networking.
- Access to the `cr.agentgateway.dev/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}}` container image (`v1.8.0+`, verified with `v1.8.1`).
- Python 3.10+ with `opensandbox` and `opensandbox-server>={{< reuse "agw-docs/versions/opensandbox.md" >}}` installed (`uv pip install opensandbox "opensandbox-server>={{< reuse "agw-docs/versions/opensandbox.md" >}}"`).
- {{< reuse "agw-docs/snippets/prereq-uv.md" >}}

## Start standalone agentgateway

Create a standalone agentgateway configuration that authenticates OpenSandbox `CONNECT` requests on port `3128` and routes internal port `443` (TLS passthrough) and port `80` (HTTP) traffic for `example.com`.

1. Save the following configuration as `agentgateway.yaml`.

   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   frontendPolicies:
     accessLog:
       add:
         sandbox_id: 'default(source.connectHeaders["opensandbox-sandbox-id"], "")'
     networkAuthorization:
       rules:
       - 'source.connectHeaders["proxy-authorization"] == "Bearer opensandbox-demo-token" && "opensandbox-sandbox-id" in source.connectHeaders'

   binds:
   # Outer HTTP CONNECT listener; re-enters internal binds below by destination port.
   - port: 3128
     tunnelProtocol: connect
     listeners: []

   # HTTPS passthrough: routes by TLS SNI and dials the authorized hostname via DNS
   # rather than the numeric IP in the outer CONNECT target.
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

   # HTTP egress: routes by Host header and injects sandbox identity
   # from the outer CONNECT headers onto outbound requests and responses.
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
                 x-injected-by: '"agentgateway"'
             response:
               set:
                 x-opensandbox-sandbox-id: 'source.connectHeaders["opensandbox-sandbox-id"]'
                 x-injected-by: '"agentgateway"'
         backends:
         - dynamic: {}
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Field | Description |
   |-------|-------------|
   | `frontendPolicies.accessLog.add` | Attaches `sandbox_id` from `source.connectHeaders` to every allowed and denied egress log entry. |
   | `frontendPolicies.networkAuthorization.rules` | Requires both the `Proxy-Authorization` bearer token and `OpenSandbox-Sandbox-Id` on `CONNECT` requests. |
   | `binds[].tunnelProtocol` | Sets `connect` on port `3128` so agentgateway forwards `CONNECT` streams to internal binds on ports `443` and `80`. |
   | `binds[].mode` | Sets `internal` on ports `443` and `80` so those listeners accept only tunneled traffic from port `3128`. |
   | `binds[].listeners[].tcpRoutes[].hostnames` | Allowlists `example.com` by TLS SNI without terminating encryption. |
   | `binds[].listeners[].routes[].policies.transformations` | Injects `x-opensandbox-sandbox-id` and `x-injected-by` on allowed HTTP requests and responses. |
   | `backends[].dynamic` | Dials the authorized SNI or `Host` hostname via DNS and blocks loopback and link-local addresses by default. |

2. Validate the configuration file.

   ```bash
   docker run --rm \
     -v "$(pwd)/agentgateway.yaml:/etc/agentgateway/config.yaml:ro" \
     cr.agentgateway.dev/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}} \
     -f /etc/agentgateway/config.yaml --validate-only
   ```

3. Start the `agentgateway-egress` container. On Docker Desktop, bind port `3128` to `127.0.0.1` to keep the demo proxy off other host interfaces. On Linux Docker Engine, omit the `-p` line and connect directly to the container over the default bridge network.

   ```bash
   docker run -d --name agentgateway-egress \
     -p 127.0.0.1:3128:3128 \
     -v "$(pwd)/agentgateway.yaml:/etc/agentgateway/config.yaml:ro" \
     cr.agentgateway.dev/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}} \
     -f /etc/agentgateway/config.yaml
   ```

## Configure and start OpenSandbox

Configure `opensandbox-server` for Docker bridge networking with Egress Forward Mode enabled, and start the server locally.

1. Save the following configuration as `server.toml`.

   ```toml
   [server]
   host = "127.0.0.1"
   port = 8080
   api_key = "opensandbox-demo-key"

   [runtime]
   type = "docker"
   execd_image = "opensandbox/execd:release-{{< reuse "agw-docs/versions/opensandbox.md" >}}"

   [docker]
   network_mode = "bridge"
   drop_capabilities = ["NET_ADMIN", "NET_RAW"]

   [egress]
   image = "opensandbox/egress:release-{{< reuse "agw-docs/versions/opensandbox.md" >}}"
   mode = "forward"

   [egress.upstream_proxy]
   url = "http://host.docker.internal:3128"
   authorization = "Bearer opensandbox-demo-token"
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Field | Description |
   |-------|-------------|
   | `runtime.execd_image` | Pins the OpenSandbox `execd` image to `release-{{< reuse "agw-docs/versions/opensandbox.md" >}}`. |
   | `docker.drop_capabilities` | Drops `NET_ADMIN` and `NET_RAW` from the sandbox container while `opensandbox/egress` enforces `nftables` outside the sandbox workload. |
   | `egress.mode` | Enables `forward` mode so the egress sidecar redirects outbound sandbox TCP connections via `nftables`. |
   | `egress.upstream_proxy.url` | Use `http://host.docker.internal:3128` on Docker Desktop or OrbStack. On Linux Docker Engine, replace `host.docker.internal` with the bridge IP address of the `agentgateway-egress` container. |
   | `egress.upstream_proxy.authorization` | Static `Proxy-Authorization` credential validated by `frontendPolicies.networkAuthorization`. |

2. Start `opensandbox-server`. If your Docker runtime uses a non-default socket (such as OrbStack), export `DOCKER_HOST` first.

   ```bash
   # Export DOCKER_HOST when using a non-default socket such as OrbStack:
   # export DOCKER_HOST="unix://${HOME}/.orbstack/run/docker.sock"

   opensandbox-server --config server.toml
   ```

## Verify the integration

Run the verification script from the [OpenSandbox agentgateway-egress example](https://github.com/opensandbox-group/OpenSandbox/tree/main/examples/agentgateway-egress) to test allowlist enforcement, anti-spoofing SNI routing, HTTP header injection, and link-local blocking.

1. Run `main.py` against the local `opensandbox-server`.

   ```bash
   SANDBOX_DOMAIN=127.0.0.1:8080 \
   SANDBOX_API_KEY=opensandbox-demo-key \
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

2. Inspect the `agentgateway-egress` container logs to verify that allowed and denied egress entries carry `sandbox_id="<sandbox-id>"`.

   ```bash
   docker logs agentgateway-egress
   ```

## Next steps

- To inject upstream API keys on HTTPS endpoints (such as LLM APIs), add an `HTTPS` listener with `tls.mode: dynamicCa` and bake or mount the dynamic CA root certificate into your sandbox image.
- To deploy this integration on Kubernetes with Gateway API or outer-HTTPS termination, see the {{< version include-if="main" >}}[OpenSandbox Kubernetes integration guide](/docs/kubernetes/main/integrations/agent-runtimes/opensandbox/){{< /version >}}{{< version exclude-if="main" >}}[OpenSandbox Kubernetes integration guide](/docs/kubernetes/latest/integrations/agent-runtimes/opensandbox/){{< /version >}}.

## Troubleshooting

- **Sandbox cannot reach `host.docker.internal:3128` on Linux:** Run `docker inspect agentgateway-egress` and find `NetworkSettings.Networks.bridge.IPAddress`. Use that address in `egress.upstream_proxy.url` in `server.toml`, keeping the `http://` scheme and port `3128`.
- **OpenSandbox server cannot connect to Docker:** Set `DOCKER_HOST` to your active Docker context socket before starting `opensandbox-server`.
- **Blocked HTTPS destinations fail with a TLS error instead of HTTP `403` or `404`:** In Tunnel mode, agentgateway establishes the `CONNECT` tunnel before inspecting TLS SNI, so unmatched destinations fail during the TLS handshake.
- **Outer HTTPS `CONNECT` with inner HTTP on port `80` fails on older releases:** Use agentgateway `v1.8.0` or newer, which fixes inner plaintext HTTP port handling under an outer HTTPS `CONNECT` listener ([agentgateway#4546](https://github.com/agentgateway/agentgateway/pull/4546)).

## Clean up

Stop `opensandbox-server` with Control-C and remove the `agentgateway-egress` container.

```bash
docker rm -f agentgateway-egress
```

## References

- [Egress proxy]({{< link-hextra path="/documentation/configuration/egress-proxy/" >}})
- [OpenSandbox agentgateway-egress example](https://github.com/opensandbox-group/OpenSandbox/tree/main/examples/agentgateway-egress)
- [OpenSandbox Agentgateway Egress walkthrough](https://open-sandbox.ai/examples/agentgateway-egress)
- [OpenSandbox Egress Forward Mode guide](https://open-sandbox.ai/guides/egress-forward-mode)
