Configure access to multiple OpenAI API endpoints such as for chat completions, embeddings, and models through the same {{< reuse "agw-docs/snippets/backend.md" >}}.

## About

To set up multiple LLM endpoints, use the `ai.routes` field in the `policies` section of the {{< reuse "agw-docs/snippets/backend.md" >}} resource. This field maps the API paths to supported route types. The keys are URL suffix matches, like `/v1/models`. The values are the route types, like `Completions` or `Passthrough`.

Alternatively, you can define the routes in a separate {{< reuse "agw-docs/snippets/policy.md" >}} resource attached to a gateway. This approach decouples routing configuration from the backend definition, which can simplify management when you have multiple routes pointing to the same backend.

- `Completions`: Parses the request, translates it to the LLM provider format, and fully processes it as an LLM request. This route type unlocks the full set of {{< reuse "agw-docs/snippets/agentgateway.md" >}} LLM features, such as tokenization and token-based rate limiting, prompt guards, prompt enrichment, model aliasing, transformations, cost tracking, and detailed observability.
- `Detect`: Forwards the request as-is, but makes a best effort to extract the model and token counts so that a subset of policies still applies, specifically token-based rate limiting and telemetry. Guardrails and other request-shaping policies do not apply. Use this route type for endpoints with a format that cannot be automatically parsed by {{< reuse "agw-docs/snippets/agentgateway.md" >}}, but where you still want metrics and rate limiting.
- `Passthrough`: Forwards the request to the LLM provider as-is, with no parsing, processing, or policies. Use passthrough for endpoints that do not need any traffic policy or manipulation, such as health checks or custom endpoints. Otherwise, use the other route types.

If more than one key matches a path, the longest key determines how the request is handled, regardless of the order of the keys. The wildcard character `*` matches any path that no other key matches. If no route is set, the route defaults to the Completions endpoint. The same default applies to a path that matches no key in a map without a `*` key.

Other route types parse a specific API format, such as `Embeddings` for the OpenAI `/v1/embeddings` endpoint, `Responses` for the OpenAI `/v1/responses` endpoint, and `Messages` for the Anthropic `/v1/messages` endpoint. Unlike `Passthrough`, the `Embeddings` route type records the token usage of embeddings requests.

### Paths behind a route prefix {#route-prefix}

Each key is matched against the end of the request path, after any URL rewrite in the HTTPRoute. The parsed route types, such as `Completions`, `Responses`, and `Embeddings`, set the path of the provider endpoint themselves. The `Detect` and `Passthrough` route types forward the path unchanged. If your HTTPRoute matches a path prefix such as `/openai`, rewrite the prefix to `/` so that a request to `/openai/v1/embeddings` reaches the provider as `/v1/embeddings`. Without the rewrite, the provider receives `/openai/v1/embeddings` and typically returns a 404 response.

## Before you begin

1. Set up an [agentgateway proxy]({{< link-hextra path="/documentation/setup" >}}).
2. Set up [API access to each LLM provider]({{< link-hextra path="/documentation/llm/api-keys/" >}}) that you want to use. The example in this guide uses OpenAI.

## Configure multiple endpoints

Configure access to multiple endpoints in your LLM provider, such as for chat completions, embeddings, and models through the same {{< reuse "agw-docs/snippets/backend.md" >}}. The following steps use OpenAI as an example.

1. Update your {{< reuse "agw-docs/snippets/backend.md" >}} resource to include a `routes` field that maps API paths to route types.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: openai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         openai: {}
           # Optional: specify default model
           #model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
        # host: api.openai.com  # Optional: custom host if needed
        # port: 443  # Optional: custom port
     policies:
       auth:
         secretRef:
           name: openai-secret
       ai:
         routes:
           "/v1/chat/completions": "Completions"
           "/v1/embeddings": "Embeddings"
           "/v1/models": "Passthrough"
           "*": "Passthrough"
   EOF
   ```

   | Setting | Description |
   |---------|-------------|
   | `v1/chat/completions` | Routes to the chat completions endpoint with LLM-specific processing. This endpoint is used for chat-based interactions. For more information, see the [OpenAI API docs for the endpoint](https://developers.openai.com/api/reference/resources/chat).|
   | `v1/embeddings` | Routes to the embeddings endpoint with `Embeddings` processing, which parses the request and records the token usage of the request. This endpoint is used to get vector embeddings that machine learning models can use more easily than chat-based interactions. For more information, see the [OpenAI API docs for the endpoint](https://developers.openai.com/api/reference/resources/embeddings).|
   | `v1/models` | Routes to the models endpoint with `Passthrough` processing. This endpoint is used to get basic information about the models that are available. For more information, see the [OpenAI API docs for the endpoint](https://developers.openai.com/api/reference/resources/models/methods/list).|
   | `*` | Matches any path that doesn't match the specific endpoints otherwise set. Typically, you set this value to `Passthrough` to pass through to the provider API without LLM-specific processing.|

2. Create an HTTPRoute resource that routes traffic to the OpenAI {{< reuse "agw-docs/snippets/backend.md" >}} along the `/openai` path matcher. The `URLRewrite` filter replaces the `/openai` prefix with `/`. As a result, a request to `/openai/v1/embeddings` reaches OpenAI as `/v1/embeddings`. For more information, see [Paths behind a route prefix](#route-prefix).

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: openai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /openai
       filters:
       - type: URLRewrite
         urlRewrite:
           path:
             type: ReplacePrefixMatch
             replacePrefixMatch: /
       backendRefs:
       - name: openai
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

3. **Alternative: define routes in an {{< reuse "agw-docs/snippets/policy.md" >}}**

   Instead of setting up the `routes` map on the {{< reuse "agw-docs/snippets/backend.md" >}}, you can configure them in a separate {{< reuse "agw-docs/snippets/policy.md" >}} attached to the HTTPRoute. This decouples routing configuration from the backend definition.

   1. Create the {{< reuse "agw-docs/snippets/backend.md" >}} resource without the `routes` field:

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: openai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         openai:
           model: {{< reuse "agw-docs/snippets/openai-model.md" >}}  # Optional: specify default model
        # host: api.openai.com  # Optional: custom host if needed
        # port: 443  # Optional: custom port
     policies:
       auth:
         secretRef:
           name: openai-secret
   EOF
   ```

   2. Create an {{< reuse "agw-docs/snippets/policy.md" >}} resource that targets the HTTPRoute and defines the `routes`:

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: openai-routes
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: openai
     backend:
       ai:
         routes:
           "/v1/chat/completions": "Completions"
           "/v1/embeddings": "Embeddings"
           "/v1/models": "Passthrough"
           "*": "Passthrough"
   EOF
   ```

   3. Send requests to different OpenAI endpoints. With the routes configured, you can access different OpenAI endpoints by including the full path in your requests:

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   **Chat completions:**
   ```sh
   curl "$INGRESS_GW_ADDRESS/openai/v1/chat/completions" \
     -H content-type:application/json \
     -d '{
       "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
       "messages": [{"role": "user", "content": "Hello!"}]
     }' | jq
   ```

   **Embeddings:**
   ```sh
   curl "$INGRESS_GW_ADDRESS/openai/v1/embeddings" \
     -H content-type:application/json \
     -d '{
       "model": "text-embedding-ada-002",
       "input": "The food was delicious"
     }' | jq
   ```

   **Models list:**
   ```sh
   curl "$INGRESS_GW_ADDRESS/openai/v1/models" | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   **Chat completions:**
   ```sh
   curl "localhost:8080/openai/v1/chat/completions" \
     -H content-type:application/json \
     -d '{
       "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
       "messages": [{"role": "user", "content": "Hello!"}]
     }' | jq
   ```

   **Embeddings:**
   ```sh
   curl "localhost:8080/openai/v1/embeddings" \
     -H content-type:application/json \
     -d '{
       "model": "text-embedding-ada-002",
       "input": "The food was delicious"
     }' | jq
   ```

   **Models list:**
   ```sh
   curl "localhost:8080/openai/v1/models" | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}
