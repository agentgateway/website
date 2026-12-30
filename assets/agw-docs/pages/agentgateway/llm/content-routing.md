Route requests to different LLM backends based on request body content, such as the requested model name.

{{< version exclude-if="1.3.x,1.2.x,1.1.x" >}}
> [!NOTE]
> **Model-centric alternative**: To select a model from request context without writing route matches, you can also use the {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}experimental {{< /version >}}`{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` API with `virtualModel.conditional`. For more information, see [Virtual models]({{< link-hextra path="/documentation/llm/models/virtual/" >}}).
{{< /version >}}

## About content-based routing {#about}

Content-based routing (also known as body-based routing or intelligent routing) allows you to route requests to different backends based on the content of the request body, not just headers or path. This is particularly useful for LLM applications where you want to route to different providers based on the `model` field in the request JSON.

For example, you might want to:
- Route `gpt-4` requests to OpenAI and `claude-3` requests to Anthropic
- Direct certain models to specific backend endpoints based on cost or performance
- Route different model families to dedicated infrastructure

{{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} implements content-based routing by using a transformation on the Gateway to extract values from the request body into headers, then using header-based routing rules to select the appropriate backend.

### How it works

Content-based routing works in two steps:

1. **Extract body field to header**: Use a transformation policy on the Gateway, in the `PreRouting` phase, to extract a field from the JSON request body (like `model`) into a custom header
2. **Match on header**: Use standard header matching in the HTTPRoute to route based on that header value

This pattern lets you route based on any field in the request body while using the standard Gateway API routing capabilities.

## Before you begin

1. Set up an [agentgateway proxy]({{< link-hextra path="/documentation/setup/gateway/" >}}).
2. Set up [API access to each LLM provider]({{< link-hextra path="/documentation/llm/api-keys/" >}}) that you want to route to.

## Route by model name {#model-routing}

This example shows how to route requests to different backends based on the `model` field in the request body.

1. Create multiple {{< reuse "agw-docs/snippets/backend.md" >}} resources for different models. This example creates backends for OpenAI and Anthropic models.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: openai-backend
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         openai:
           model: gpt-4o
     policies:
       auth:
         secretRef:
           name: openai-secret
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: anthropic-backend
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         anthropic:
           model: claude-3-5-sonnet-latest
     policies:
       auth:
         secretRef:
           name: anthropic-secret
   EOF
   ```

2. Create an HTTPRoute with multiple rules that match on the `x-model` header. The transformation policy (created in step 3) will extract the model name from the request body into this header.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: content-routing
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
       # Route GPT models to OpenAI
       - matches:
           - path:
               type: PathPrefix
               value: /v1/chat/completions
             headers:
               - type: RegularExpression
                 name: x-model
                 value: "^gpt-.*"
         backendRefs:
           - name: openai-backend
             namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
       # Route Claude models to Anthropic
       - matches:
           - path:
               type: PathPrefix
               value: /v1/chat/completions
             headers:
               - type: RegularExpression
                 name: x-model
                 value: "^claude-.*"
         backendRefs:
           - name: anthropic-backend
             namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

3. Create a {{< reuse "agw-docs/snippets/policy.md" >}} resource to extract the `model` field from the request body into the `x-model` header. The transformation uses a CEL expression to parse the JSON body and extract the model field. This policy must target the Gateway with `phase: PreRouting` to run before route selection.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: extract-model
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     traffic:
       phase: PreRouting
       transformation:
         request:
           set:
           - name: "x-model"
             value: 'json(request.body).model'
   EOF
   ```

4. Send a request with `gpt-4o` in the model field. Verify that the request routes to the OpenAI backend.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```bash
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json -d '{
     "model": "gpt-4o",
     "messages": [{"role": "user", "content": "Say hello"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   gpt-4o-2024-08-06
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```bash
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json -d '{
     "model": "gpt-4o",
     "messages": [{"role": "user", "content": "Say hello"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   gpt-4o-2024-08-06
   ```
   {{% /tab %}}
   {{< /tabs >}}

5. Send a request with `claude-3-5-sonnet-latest` in the model field. Verify that the request routes to the Anthropic backend.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```bash
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json -d '{
     "model": "claude-3-5-sonnet-latest",
     "messages": [{"role": "user", "content": "Say hello"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   claude-3-5-sonnet-20241022
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```bash
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json -d '{
     "model": "claude-3-5-sonnet-latest",
     "messages": [{"role": "user", "content": "Say hello"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   claude-3-5-sonnet-20241022
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Route by custom field {#custom-field}

Use the `priority` field in the request body to route high-priority requests to a dedicated backend.

1. If you completed [Route by model name](#model-routing), delete its HTTPRoute and {{< reuse "agw-docs/snippets/policy.md" >}}. Both examples match `/v1/chat/completions` and use a transformation policy on the same Gateway, so the two routes and the two policies conflict.

   ```bash
   kubectl delete httproute content-routing -n {{< reuse "agw-docs/snippets/namespace.md" >}} --ignore-not-found
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} extract-model -n {{< reuse "agw-docs/snippets/namespace.md" >}} --ignore-not-found
   ```

2. Create backends for different priority levels.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: high-priority-backend
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         openai:
           model: gpt-4o
     policies:
       auth:
         secretRef:
           name: openai-secret
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: standard-priority-backend
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         openai:
           model: gpt-4o-mini
     policies:
       auth:
         secretRef:
           name: openai-secret
   EOF
   ```

3. Create an HTTPRoute that sends requests with the `x-priority: high` header to `high-priority-backend`. All other requests to the same path go to `standard-priority-backend`.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: priority-routing
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
       - matches:
           - path:
               type: PathPrefix
               value: /v1/chat/completions
             headers:
               - type: Exact
                 name: x-priority
                 value: "high"
         backendRefs:
           - name: high-priority-backend
             namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
       - matches:
           - path:
               type: PathPrefix
               value: /v1/chat/completions
         backendRefs:
           - name: standard-priority-backend
             namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

4. Create a {{< reuse "agw-docs/snippets/policy.md" >}} on the Gateway. In the `PreRouting` phase, the policy copies `priority` from the request body to the `x-priority` header. If the field is missing, `coalesce()` sets the header to `standard`.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: extract-priority
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     traffic:
       phase: PreRouting
       transformation:
         request:
           set:
           - name: "x-priority"
             value: 'coalesce(json(request.body).priority, "standard")'
   EOF
   ```

5. Send a request with `priority` set to `high`. Verify that the high-priority backend responds with a `gpt-4o` model.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```bash
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json -d '{
     "model": "gpt-4o",
     "priority": "high",
     "messages": [{"role": "user", "content": "Urgent request"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   gpt-4o-2024-08-06
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```bash
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json -d '{
     "model": "gpt-4o",
     "priority": "high",
     "messages": [{"role": "user", "content": "Urgent request"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   gpt-4o-2024-08-06
   ```
   {{% /tab %}}
   {{< /tabs >}}

6. Send a request without `priority`. Verify that the standard-priority backend responds with a `gpt-4o-mini` model.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```bash
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json -d '{
     "model": "gpt-4o",
     "messages": [{"role": "user", "content": "Normal request"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   gpt-4o-mini-2024-07-18
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```bash
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json -d '{
     "model": "gpt-4o",
     "messages": [{"role": "user", "content": "Normal request"}]
   }' | jq -r '.model'
   ```

   Example output:
   ```
   gpt-4o-mini-2024-07-18
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Known limitations {#limitations}

When implementing content-based routing, be aware of these limitations:

> [!WARNING]
> **PreRouting phase required**: Content-based routing requires `traffic.phase: PreRouting` and must target the Gateway (not HTTPRoute). This way, transformations run before route selection. Without PreRouting, the extracted header arrives too late for route matching.

- **Performance impact**: Extracting fields from the request body adds processing overhead. For high-throughput scenarios, consider using header-based routing when possible.
- **JSON parsing**: The `json()` CEL function requires valid JSON. Malformed JSON in the request body will cause routing failures.

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```shell
kubectl delete httproute content-routing priority-routing -n {{< reuse "agw-docs/snippets/namespace.md" >}} --ignore-not-found
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} extract-model extract-priority -n {{< reuse "agw-docs/snippets/namespace.md" >}} --ignore-not-found
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} openai-backend anthropic-backend high-priority-backend standard-priority-backend -n {{< reuse "agw-docs/snippets/namespace.md" >}} --ignore-not-found
```

## Next steps

- Learn about [transformations]({{< link-hextra path="/documentation/traffic-management/transformations/" >}}) for more advanced request manipulation
{{% version exclude-if="1.2.x,1.1.x,1.0.x,2.2.x" %}}
- Route to [multiple inference pools]({{< link-hextra path="/documentation/llm/multiple-inference-pools/" >}}) with native body-based routing
{{% /version %}}
- Set up [load balancing]({{< link-hextra path="/documentation/llm/load-balancing/" >}}) across multiple providers
- Configure [failover]({{< link-hextra path="/documentation/llm/failover/" >}}) for high availability
- Use [cost tracking]({{< link-hextra path="/documentation/llm/cost-controls/cost-tracking/" >}}) to monitor spending per route
