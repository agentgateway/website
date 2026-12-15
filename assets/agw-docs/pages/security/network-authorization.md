Use network authorization to accept or refuse each connection to the gateway before any request on the connection is processed. Expressions can check the client address, the client certificate, or the TLS SNI hostname. To authorize individual HTTP requests by path, header, or JWT claim instead, use an [authorization policy]({{< link-hextra path="/documentation/security/authorization/" >}}).

## About network authorization

You configure network authorization in the `spec.frontend.networkAuthorization` field of an {{< reuse "agw-docs/snippets/policy.md" >}} that targets a Gateway. The field takes the same `action` and `policy.matchExpressions` structure as the other authorization fields. If you omit `action`, the action defaults to `Allow`.

| Action | Behavior |
|---|---|
| `Allow` | Accepts the connection when at least one `Allow` expression matches. If any `Allow` expression exists, connections that match none of the `Allow` expressions are refused. |
| `Require` | Refuses the connection unless every `Require` expression matches. |
| `Deny` | Refuses the connection when at least one `Deny` expression matches, even if an `Allow` expression also matches. |

Keep the following behaviors in mind.

* **When the check runs**: The check runs once for each new downstream connection, before any request on the connection is processed. The result applies to every request that the connection carries. On HTTP listeners, the check runs when the connection is accepted. On HTTPS and TLS listeners, the TLS handshake completes first.
* **What a refused client sees**: The gateway closes the connection without an HTTP response. A client such as `curl` reports an error such as `Connection reset by peer` or `Empty reply from server`, depending on the network path. The proxy logs each refused connection. On HTTP and HTTPS listeners, the log entry contains the `network authorization denied` message.
* **Multiple policies**: Unlike other frontend settings, the network authorization rules of all the policies that target the same Gateway are combined. The `Deny` expressions are evaluated first, then the `Require` expressions, then the `Allow` expressions. As a result, you can refuse a client with a separate `Deny` policy without editing the policy that admits your clients.
* **Expressions that cannot be evaluated**: An expression that references a variable that is not set for the connection never matches. A `Require` expression of this kind refuses every connection. A `Deny` expression of this kind refuses no connection.

> [!WARNING]
> `source.address` is the peer address of the connection as the gateway observes it, which is not always the original client address. If the connection passes through a cloud load balancer or another proxy, `source.address` is that intermediate address. For example, every client that connects through `kubectl port-forward` appears as `127.0.0.1`. Find the address that the gateway sees for your clients before you apply a policy.

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Accept only clients from private networks

1. Send a request to the httpbin app through the gateway.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' http://$INGRESS_GW_ADDRESS:80/headers -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' localhost:8080/headers -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}

2. Find the address that the gateway sees for your client in the `src.addr` field of the request log entry.

   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep "http.path=/headers" | tail -1
   ```

   Example output for a request through `kubectl port-forward`:
   ```console
   2026-12-09T20:27:28.323734Z	info	request gateway={{< reuse "agw-docs/snippets/namespace.md" >}}/agentgateway-proxy listener=http route=httpbin/httpbin endpoint=10.244.0.6:8080 src.addr=127.0.0.1:46056 http.method=GET http.host=www.example.com http.path=/headers http.version=HTTP/1.1 http.status=200 protocol=http duration=2ms
   ```

3. Create a policy that accepts connections only from private network ranges. The `127.0.0.0/8` range admits the requests that you send through `kubectl port-forward`. If the address that you found in the previous step is in none of these ranges, add a range that contains it.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: network-authz
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     frontend:
       networkAuthorization:
         action: Require
         policy:
           matchExpressions:
           - "cidr('10.0.0.0/8').containsIP(source.address) || cidr('172.16.0.0/12').containsIP(source.address) || cidr('192.168.0.0/16').containsIP(source.address) || cidr('127.0.0.0/8').containsIP(source.address)"
   EOF
   ```

   Under `Require`, every expression in the list must match. To accept a client from any of several ranges, the example combines the ranges with `||` in one expression.

4. Repeat the request from step 1. Verify that the request is allowed because your client address is in one of the ranges.

   Example output:
   ```console
   200
   ```

5. Refuse your own client with a second policy that sets a `Deny` expression. The rules of the two policies are combined, so you do not need to edit the first policy. If you send requests through a load balancer, replace `127.0.0.0/8` with a range that contains the address that you found in step 2.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: network-authz-deny
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     frontend:
       networkAuthorization:
         action: Deny
         policy:
           matchExpressions:
           - "cidr('127.0.0.0/8').containsIP(source.address)"
   EOF
   ```

6. Send the request again. Verify that the gateway closes the connection without an HTTP response.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/headers -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -i localhost:8080/headers -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:
   ```console
   curl: (52) Empty reply from server
   ```

7. Search the proxy logs for the refused connection.

   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep "network authorization denied"
   ```

   Example output:
   ```console
   2026-12-09T20:27:45.665892Z	warn	proxy::gateway	proxy error: network authorization denied: authorization failed	connection.id=3 src.addr=127.0.0.1:59190
   ```

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} network-authz network-authz-deny -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
