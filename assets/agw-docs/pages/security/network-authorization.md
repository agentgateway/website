Use network authorization to decide whether the gateway accepts a connection at all, based on where the connection comes from. The gateway checks each new connection before the gateway processes any request on the connection. To authorize individual HTTP requests by path, header, or JWT claim instead, use an [authorization policy]({{< link-hextra path="/documentation/security/authorization/" >}}).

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

## Accept only clients from private networks

1. Send a request through the gateway and find the address that the gateway sees for your client in the `src.addr` field of the proxy logs.

   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} --tail=1
   ```

2. Create a policy that accepts connections only from private network ranges. The `127.0.0.0/8` range admits the requests that you send through `kubectl port-forward`. If the address that you found in the previous step is not in one of these ranges, add a range that contains the address. Under `Require`, every expression in the list must match. To accept a client from any of several ranges, combine the ranges with `||` in one expression, as in this example.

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

3. To find connections that were refused on an HTTP or HTTPS listener, search the proxy logs for the denial message.

   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep "network authorization denied"
   ```

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} network-authz -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
