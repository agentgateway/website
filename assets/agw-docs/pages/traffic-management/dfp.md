Dynamically resolve upstream hosts at request time.

## About Dynamic Forward Proxy

A Dynamic Forward Proxy (DFP) backend lets agentgateway forward HTTP and HTTPS requests without a predefined list of upstream hosts. Agentgateway determines the destination from the host and port in each request.

Use a DFP when upstream hosts change frequently or when you want to control and monitor egress traffic. You can apply rate limiting, authentication, and authorization policies, and use access logs and metrics to monitor requests.

To configure a DFP, set `spec.dynamicForwardProxy` on an {{< reuse "agw-docs/snippets/backend.md" >}} and reference it in an HTTPRoute. In this guide, agentgateway reads the hostname from the HTTP `Host` header and uses DNS to resolve it to an IP address. Agentgateway then forwards the request to that address.

### Considerations

DFPs offer great flexibility for defining routing patterns for your upstream hosts. However, consider the following downsides when using a DFP:

* You cannot configure failover or client-side load balancing policies for DFP-configured routes because no pre-defined upstream hosts exist that determine the desired upstream service.
* Agentgateway resolves hostnames asynchronously. A request for an uncached hostname must wait for the DNS lookup to finish, which can add latency. By default, agentgateway caches the resolved addresses and refreshes them in the background while the hostname is in use.

## Before you begin

{{< reuse "agw-docs/snippets/prereq.md" >}}

## Set up a Dynamic Forward Proxy

1. Create an {{< reuse "agw-docs/snippets/backend.md" >}} with `spec.dynamicForwardProxy` set to `{}`.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: dfp-backend
     namespace: httpbin
   spec:
     dynamicForwardProxy: {}
   EOF
   ```

2. Create an HTTPRoute that routes incoming traffic to the `dfp-backend` {{< reuse "agw-docs/snippets/backend.md" >}}.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     namespace: httpbin
     name: dfp-httproute
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
       - backendRefs:
           - name: dfp-backend
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

3. Send a request to the gateway with the `Host` header set to `httpbin.org`. Agentgateway forwards the request to `httpbin.org`, which returns its welcome page. To test a different destination without changing the configuration, set the `Host` header to an in-cluster service such as `httpbin.httpbin.svc.cluster.local:8000`.
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vik http://$INGRESS_GW_ADDRESS:80 -H "host: httpbin.org" 
   ```
   {{% /tab %}}
   {{% tab name="Port forward for local testing" %}}
   1. Port-forward the gateway proxy on port 8080.
      ```sh
      kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 8080:80
      ```
   2. Send a request to the gateway proxy.
      ```sh
      curl -vik http://localhost:8080 -H "host: httpbin.org"
      ```
   {{% /tab %}}
   {{< /tabs >}}

  
   Example output: 
   ```console
   * Request completely sent off
   < HTTP/1.1 200 OK
   HTTP/1.1 200 OK
   ...
   <!DOCTYPE html>
   <html lang="en">

   <head>
        <meta charset="UTF-8">
        <title>httpbin.org</title>
        <link rel="stylesheet" type="text/css" href="/flasgger_static/swagger-ui.css">
        <link rel="icon" type="image/png" href="/static/favicon.ico" sizes="64x64 32x32 16x16" />
        <style>
   ...
   ```

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
## Loopback and link-local destinations {#loopback-destinations}

A Dynamic Forward Proxy uses the destination named in each request. Without restrictions, clients could reach services inside the proxy pod or on its node.

Examples include the admin interface on `localhost:15000` and the cloud metadata server at `169.254.169.254`, which can issue cloud credentials. This is called server-side request forgery (SSRF).

To prevent this attack, a Dynamic Forward Proxy refuses to connect to the following addresses by default.

{{< version include-if="1.7.x" >}}
| Address type | IPv4 | IPv6 |
| -- | -- | -- |
| Loopback | `127.0.0.0/8` | `::1` |
| Link-local, including the cloud metadata server | `169.254.0.0/16` | `fe80::/10` |
| Unspecified, which connects to the local host | `0.0.0.0` | `::` |
{{< /version >}}
{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| Address type | IPv4 | IPv6 |
| -- | -- | -- |
| Loopback | `127.0.0.0/8` | `::1/128` |
| Link-local, including the cloud metadata server | `169.254.0.0/16` | `fe80::/10` |
| Unspecified, which connects to the local host | `0.0.0.0/8` | `::/128` |
| Cloud metadata endpoints on IPv6 | Not applicable | `fd20:ce::254/128`, `fd00:ec2::254/128`, `fd00:ec2::23/128` |
{{< /version >}}

The check has the following scope:

* **Checks run after DNS resolution.** Hostnames resolving to blocked addresses, such as `localhost`, are also blocked. The check covers IPv4-mapped forms of blocked addresses, such as `::ffff:127.0.0.1`.
* **Pod and Service addresses remain reachable.** For example, requests to `httpbin.httpbin.svc.cluster.local:8000` still work.
* **Only the Dynamic Forward Proxy is checked.** Other backends, such as a Service or a static {{< reuse "agw-docs/snippets/backend.md" >}}, are not affected.

A refused request fails with a {{< version include-if="1.7.x" >}}`503`{{< /version >}}{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}`403`{{< /version >}} response and the body `backend not allowed`.

{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
### Block more destinations {#blocked-cidrs}

To block more ranges, such as an internal network, set the `AGENTGATEWAY_DYNAMIC_BACKEND_BLOCKED_CIDRS` environment variable on the proxy to a comma-separated list of CIDR ranges. The proxy adds these ranges to the default list.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
metadata:
  name: dfp-blocked-cidrs
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  env:
  - name: AGENTGATEWAY_DYNAMIC_BACKEND_BLOCKED_CIDRS
    value: "10.20.0.0/16,fd42::/16"
```

Reference the resource from the Gateway, as shown in [Allow loopback destinations](#allow-dynamic-loopback). If a value is not a valid CIDR range, the proxy does not start.

If you set `allowDynamicLoopback`, the proxy skips the whole check, so it also ignores the ranges in this variable.
{{< /version >}}

### Allow loopback destinations {#allow-dynamic-loopback}

To allow local destinations, set `config.backend.allowDynamicLoopback` in the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource's `rawConfig`. There is no dedicated field for this setting.

> [!WARNING]
> This setting affects every Dynamic Forward Proxy route on the Gateway. Clients using these routes can reach the cloud metadata server at `169.254.169.254` and every service inside the proxy pod, including the admin interface. Restrict destinations with HTTPRoute `hostnames` and restrict clients with an authorization policy.

These steps first verify the default behavior using the proxy's readiness endpoint at `localhost:15021`.

1. Send a request with the host header set to the proxy's own readiness endpoint. The request is refused.
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/healthz/ready -H "host: localhost:15021"
   ```
   {{% /tab %}}
   {{% tab name="Port forward for local testing" %}}
   ```sh
   curl -i http://localhost:8080/healthz/ready -H "host: localhost:15021"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:
   {{< version include-if="1.7.x" >}}
   ```console
   HTTP/1.1 503 Service Unavailable
   content-type: text/plain
   content-length: 19

   backend not allowed
   ```
   {{< /version >}}
   {{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   ```console
   HTTP/1.1 403 Forbidden
   content-type: text/plain
   content-length: 19

   backend not allowed
   ```
   {{< /version >}}

2. Check the proxy logs for the reason.
   {{< version include-if="1.7.x" >}}
   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep loopback
   ```

   Example output:
   ```console
   error	request gateway={{< reuse "agw-docs/snippets/namespace.md" >}}/agentgateway-proxy listener=http route=httpbin/dfp-httproute endpoint=localhost:15021 ... http.status=503 protocol=http error="dynamic backend resolved to a loopback or link-local address" reason=NoHealthyBackend
   ```
   {{< /version >}}
   {{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep 'prohibited address'
   ```

   Example output:
   ```console
   error	request gateway={{< reuse "agw-docs/snippets/namespace.md" >}}/agentgateway-proxy listener=http route=httpbin/dfp-httproute endpoint=localhost:15021 ... http.status=403 protocol=http error="dynamic backend resolved to a prohibited address" reason=Authorization
   ```
   {{< /version >}}

3. Create an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource that allows loopback destinations.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
   metadata:
     name: dfp-loopback
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     rawConfig:
       config:
         backend:
           allowDynamicLoopback: true
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Setting | Description |
   | -- | -- |
   | `spec.rawConfig.config.backend.allowDynamicLoopback` | Set to `true` to let every Dynamic Forward Proxy on the Gateway connect to loopback, link-local, and unspecified addresses. The default is `false`. |

4. Reference the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource from the Gateway. If a reference already exists, add the setting to that resource instead.

   The Gateway's `rawConfig` replaces the GatewayClass's entire `rawConfig`. The two are not merged.

   ```sh
   kubectl patch gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} --type merge \
     -p '{"spec":{"infrastructure":{"parametersRef":{"group":"{{< reuse "agw-docs/snippets/group.md" >}}","kind":"{{< reuse "agw-docs/snippets/gatewayparameters.md" >}}","name":"dfp-loopback"}}}}'
   ```

   Example output:
   ```console
   gateway.gateway.networking.k8s.io/agentgateway-proxy patched
   ```

5. Wait for the proxy to restart. The `rawConfig` change rolls out new proxy pods.
   ```sh
   kubectl rollout status deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   Example output:
   ```console
   Waiting for deployment "agentgateway-proxy" rollout to finish: 1 old replicas are pending termination...
   deployment "agentgateway-proxy" successfully rolled out
   ```

6. If using port-forwarding, restart `kubectl port-forward` to connect to a new pod. Send the request again. The proxy now forwards it to the readiness endpoint.
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/healthz/ready -H "host: localhost:15021"
   ```
   {{% /tab %}}
   {{% tab name="Port forward for local testing" %}}
   ```sh
   curl -i http://localhost:8080/healthz/ready -H "host: localhost:15021"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:
   ```console
   HTTP/1.1 200 OK
   content-type: text/plain
   content-length: 6

   ready
   ```
{{< /version >}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} dfp-backend -n httpbin
kubectl delete httproute dfp-httproute -n httpbin
```
{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
If you allowed loopback destinations, revert the setting.

* If you added the setting to an existing {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource, remove `config.backend.allowDynamicLoopback` from its `rawConfig`.
* If you created the `dfp-loopback` resource, remove the reference from the Gateway and delete the resource.
  ```sh
  kubectl patch gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} --type json \
    -p '[{"op":"remove","path":"/spec/infrastructure/parametersRef"}]'
  kubectl delete {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} dfp-loopback -n {{< reuse "agw-docs/snippets/namespace.md" >}}
  ```
{{< /version >}}




