---
title: Body buffering
weight: 11
description: Buffer request and response bodies before forwarding them.
---

Use the `traffic.buffer` policy to buffer request or response bodies in the gateway proxy before the bodies are forwarded. By default, agentgateway streams bodies. When you configure `traffic.buffer`, the proxy accumulates the configured body direction in memory until the body is complete, and then forwards it.

> [!NOTE]
> This policy is different from [Buffering]({{< link-hextra path="/documentation/traffic-management/buffering/" >}}), which configures the gateway-level `frontend.http.maxBufferSize` limit used by policies that need buffering.

## Buffer settings

You can configure request buffering, response buffering, or both.

| Field | Description | Default |
| -- | -- | -- |
| `traffic.buffer.request.maxBytes` | Maximum number of request body bytes to buffer. | Uses the global proxy buffer setting, which defaults to `2Mi`. |
| `traffic.buffer.response.maxBytes` | Maximum number of response body bytes to buffer. | Uses the global proxy buffer setting, which defaults to `2Mi`. |
| `traffic.buffer.request.failureMode` | What happens when a request body exceeds the limit. `FailClosed` rejects the request with a `413` response. `FailOpen` buffers up to the limit, and then streams the rest of the body. | `FailClosed` |
| `traffic.buffer.response.failureMode` | What happens when a response body exceeds the limit. `FailClosed` returns a `502` response to the client. `FailOpen` buffers up to the limit, and then streams the rest of the body. | `FailClosed` |

The `maxBytes` value accepts byte-size strings such as `32Ki`, `2Mi`, or `10M`. Large buffered bodies can increase proxy memory usage, so set strict limits for routes that receive untrusted or large payloads.

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Buffer request and response bodies

Use a {{< reuse "agw-docs/snippets/policy.md" >}} to configure body buffering for a Gateway, HTTPRoute, or route rule.

1. Create a policy that buffers request bodies up to `64Ki` and response bodies up to `256Ki`.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: body-buffer
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     traffic:
       buffer:
         request:
           maxBytes: 64Ki
         response:
           maxBytes: 256Ki
           failureMode: FailOpen
   EOF
   ```

   In this example, a request body larger than `64Ki` gets a `413` response, because `failureMode` defaults to `FailClosed`. A response body larger than `256Ki` still reaches the client.

2. Review the policy.

   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} body-buffer -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o yaml
   ```

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} body-buffer -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
