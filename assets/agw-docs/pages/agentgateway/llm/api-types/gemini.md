Serve clients that send the native Gemini wire format, such as the Gemini and Vertex AI SDKs, through {{< reuse "agw-docs/snippets/agentgateway.md" >}}.

## About

The [Gemini API](https://aistudio.google.com/api-reference/generate-content) addresses a model through the request path rather than the request body, as `models/{model}:generateContent`. A client that is built on the Gemini or Vertex AI SDK sends this format directly, so pointing that client at {{< reuse "agw-docs/snippets/agentgateway.md" >}} needs no OpenAI-compatible shim.

The following table maps Gemini methods to route types.

| Route type | Endpoints |
|------------|-----------|
| `GenerateContent` | `models/{model}:generateContent` and `models/{model}:streamGenerateContent` |
| `GeminiCountTokens` | `models/{model}:countTokens` |{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" %}}
| `Detect` | `models/{model}:embedContent` and `models/{model}:batchEmbedContents` |{{% /version %}}

Because the model name comes from the path, any Gemini model works without a per-model entry in your configuration. The `tunedModels/{model}` form is preserved as well.

Native Gemini requests reach Gemini-family backends only:

- The Gemini API
- Vertex AI with a Gemini model{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
- [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}) with a Gemini model{{< /version >}}

A native Gemini request that is routed to any other provider is rejected with an unsupported-conversion error rather than translated.

> [!NOTE]
> Guardrails apply to `GenerateContent`. They are skipped for `GeminiCountTokens`, which counts tokens and never reaches a model. Thinking configuration in `generationConfig.thinkingConfig`, returned thought parts, and `thoughtsTokenCount` all pass through unchanged.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Set up access to the [Gemini]({{< link-hextra path="/integrations/llm/providers/gemini/" >}}) or [Vertex AI]({{< link-hextra path="/integrations/llm/providers/vertex/" >}}) LLM provider.

## Step 1: Add the Gemini route types

Create an {{< reuse "agw-docs/snippets/backend.md" >}} that maps the Gemini method suffixes to their route types. The default behavior routes all traffic as `Completions`, so the native Gemini paths must be mapped explicitly.

If you already set up [multiple endpoints]({{< link-hextra path="/integrations/llm/providers/multiple-endpoints/" >}}), add these paths to your existing {{< reuse "agw-docs/snippets/backend.md" >}}.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: google-native
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  ai:
    provider:
      gemini: {}
  policies:
    auth:
      secretRef:
        name: google-secret
    ai:
      routes:
        ":generateContent": "GenerateContent"
        ":streamGenerateContent": "GenerateContent"
        ":countTokens": "GeminiCountTokens"
EOF
```

{{% reuse "agw-docs/snippets/review-table.md" %}}

| Setting | Description |
|---------|-------------|
| `ai.provider.gemini` | Define the Gemini provider. Leave `model` unset so that the model from the request path is used. |
| `policies.auth` | The authentication token to use to authenticate to the LLM provider. The example refers to the `google-secret` secret from the Gemini provider setup. |
| `policies.ai.routes` | Map each Gemini method suffix to its route type. The keys are matched as path suffixes, so the method suffix on its own matches whatever version prefix the client sends. |

## Step 2: Create an HTTPRoute

Create an HTTPRoute that routes the native Gemini paths to the {{< reuse "agw-docs/snippets/backend.md" >}}.

```yaml
kubectl apply -f- <<EOF
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: google-native
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  parentRefs:
  - name: agentgateway-proxy
    namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
  rules:
  - matches:
    - path:
        type: PathPrefix
        value: /v1beta/models
    backendRefs:
    - name: google-native
      namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
      group: {{< reuse "agw-docs/snippets/group.md" >}}
      kind: {{< reuse "agw-docs/snippets/backend.md" >}}
EOF
```

## Step 3: Send a native Gemini request

Send a request to `models/{model}` with the Gemini method suffix. {{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} forwards the body unchanged and returns the Gemini response shape to the client.

{{< tabs >}}
{{% tab name="Cloud Provider LoadBalancer" %}}

```sh
curl "$INGRESS_GW_ADDRESS/v1beta/models/gemini-2.5-flash:generateContent" \
  -H content-type:application/json \
  -d '{
    "contents": [{"role": "user", "parts": [{"text": "Say hello"}]}]
  }' | jq
```

{{% /tab %}}
{{% tab name="Port-forward for local testing" %}}

```sh
curl "localhost:8080/v1beta/models/gemini-2.5-flash:generateContent" \
  -H content-type:application/json \
  -d '{
    "contents": [{"role": "user", "parts": [{"text": "Say hello"}]}]
  }' | jq
```

{{% /tab %}}
{{< /tabs >}}

To estimate the size of a request before you send it, use the `:countTokens` suffix with the same body.

## Step 4: Stream a response

Streaming uses the `:streamGenerateContent` suffix. To receive server-sent events, include the `alt=sse` query parameter.

{{< tabs >}}
{{% tab name="Cloud Provider LoadBalancer" %}}

```sh
curl -N "$INGRESS_GW_ADDRESS/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse" \
  -H content-type:application/json \
  -d '{
    "contents": [{"role": "user", "parts": [{"text": "Count to five"}]}]
  }'
```

{{% /tab %}}
{{% tab name="Port-forward for local testing" %}}

```sh
curl -N "localhost:8080/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse" \
  -H content-type:application/json \
  -d '{
    "contents": [{"role": "user", "parts": [{"text": "Count to five"}]}]
  }'
```

{{% /tab %}}
{{< /tabs >}}

{{< reuse "agw-docs/snippets/gemini-stream-without-alt-sse.md" >}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" %}}
## Create embeddings {#embeddings}

{{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} forwards `:embedContent` and `:batchEmbedContents` to Gemini or Vertex AI without converting them to another format. It reads the model from the path and token usage from the response. Guardrails do not apply.

A listener that serves [{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} resources]({{< link-hextra path="/documentation/llm/models/about/" >}}) detects both methods automatically. If you use the {{< reuse "agw-docs/snippets/backend.md" >}} from [step 1](#step-1-add-the-gemini-route-types), add these entries to `spec.policies.ai.routes` and reapply the configuration.

```yaml
":embedContent": "Detect"
":batchEmbedContents": "Detect"
```

Send a request for a single embedding. The Backend and HTTPRoute on this page send requests to the Gemini API, not to Vertex AI.

{{< tabs >}}
{{% tab name="Cloud Provider LoadBalancer" %}}

```sh
curl "$INGRESS_GW_ADDRESS/v1beta/models/gemini-embedding-001:embedContent" \
  -H content-type:application/json \
  -d '{
    "content": {"parts": [{"text": "Agentgateway routes LLM traffic"}]}
  }' | jq
```

{{% /tab %}}
{{% tab name="Port-forward for local testing" %}}

```sh
curl "localhost:8080/v1beta/models/gemini-embedding-001:embedContent" \
  -H content-type:application/json \
  -d '{
    "content": {"parts": [{"text": "Agentgateway routes LLM traffic"}]}
  }' | jq
```

{{% /tab %}}
{{< /tabs >}}

Example output, truncated:

```json
{
  "embedding": {
    "values": [
      -0.022374668,
      -0.004560777,
      0.013309286,
      ...
    ]
  }
}
```

For `:batchEmbedContents`, the items must all name the same `model` or all omit it. Otherwise, the request fails with HTTP `400` (`every batch item must use the same model`). If the items name a model, agentgateway replaces it with the model in the request path.

## Use the Interactions API {#interactions}

The [Interactions API](https://aistudio.google.com/docs/interactions-overview) is a newer Gemini and Vertex AI endpoint that carries the model in the request body instead of the path. {{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} forwards Interactions API requests with the `Detect` route type. The request and the response pass through without format conversion. {{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} reads the model and the token usage from them, so model routing, token-based rate limiting, cost tracking, and telemetry still work. Guardrails, prompt enrichment, and translation to another provider do not apply. Route these requests to a Gemini or Vertex AI backend only.

| Provider | Interactions API path |
|----------|-----------------------|
| Gemini API | `/{version}/interactions`, such as `/v1beta/interactions` |
| Vertex AI | `/{version}/projects/{project}/locations/{location}/interactions` |

A listener that serves [{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} resources]({{< link-hextra path="/documentation/llm/models/about/" >}}) recognizes both paths automatically. On an HTTPRoute with an AI backend, map the path yourself, as shown in the following steps.

1. Add the `/interactions` key to the routes of the {{< reuse "agw-docs/snippets/backend.md" >}}. The key is matched as a path suffix, so it covers both paths. Without the key, the request is parsed as chat completions and fails with a `400` error such as `missing field messages`.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: google-native
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         gemini: {}
     policies:
       auth:
         secretRef:
           name: google-secret
       ai:
         routes:
           ":generateContent": "GenerateContent"
           ":streamGenerateContent": "GenerateContent"
           ":countTokens": "GeminiCountTokens"
           ":embedContent": "Detect"
           ":batchEmbedContents": "Detect"
           "/interactions": "Detect"
   EOF
   ```

2. Add the Interactions API path to the HTTPRoute.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: google-native
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /v1beta/models
       - path:
           type: PathPrefix
           value: /v1beta/interactions
       backendRefs:
       - name: google-native
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

3. Send an Interactions API request. Put the model in the request body.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}

   ```sh
   curl "$INGRESS_GW_ADDRESS/v1beta/interactions" \
     -H content-type:application/json \
     -d '{
       "model": "gemini-2.5-flash",
       "input": "Say hello"
     }' | jq
   ```

   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}

   ```sh
   curl "localhost:8080/v1beta/interactions" \
     -H content-type:application/json \
     -d '{
       "model": "gemini-2.5-flash",
       "input": "Say hello"
     }' | jq
   ```

   {{% /tab %}}
   {{< /tabs >}}

   The proxy logs record the request with the `chat` operation and the token usage from the response. A streamed response records the usage from its final `interaction.completed` event.
{{% /version %}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete httproute google-native -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} google-native -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
