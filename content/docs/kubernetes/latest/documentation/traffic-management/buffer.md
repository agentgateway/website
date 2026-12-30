---
title: Body buffering
weight: 11
description: Buffer request and response bodies before forwarding them.
---

By default, agentgateway streams request and response bodies. Use `traffic.buffer` to hold a body in memory before forwarding it.

> [!NOTE]
> This policy is different from [Buffering]({{< link-hextra path="/documentation/traffic-management/buffering/" >}}), which configures the gateway-level `frontend.http.maxBufferSize` limit used by policies that need buffering.

## Buffer settings

You can configure request buffering, response buffering, or both.

| Field | Description | Default |
| -- | -- | -- |
| `traffic.buffer.request.maxBytes` | Maximum number of request body bytes to buffer. | Uses the global proxy buffer setting, which defaults to `2Mi`. |
| `traffic.buffer.response.maxBytes` | Maximum number of response body bytes to buffer. | Uses the global proxy buffer setting, which defaults to `2Mi`. |
| `traffic.buffer.request.failureMode` | What happens when the request exceeds `maxBytes`. `FailClosed` returns HTTP `413`. `FailOpen` buffers up to `maxBytes` and streams the rest of the body. | `FailClosed` |
| `traffic.buffer.response.failureMode` | What happens when the response exceeds `maxBytes`. `FailClosed` returns HTTP `502`. `FailOpen` buffers up to `maxBytes` and streams the rest of the body. | `FailClosed` |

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

   The gateway rejects requests larger than `64Ki` with HTTP `413`. For responses larger than `256Ki`, it streams the remaining bytes to the client.

2. Review the policy.

   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} body-buffer -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o yaml
   ```

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} body-buffer -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
