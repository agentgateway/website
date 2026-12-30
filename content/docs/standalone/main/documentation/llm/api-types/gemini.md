---
title: Gemini
weight: 33
description: Send requests through agentgateway in the native Gemini wire format, including streaming, token counting, embeddings, and the Interactions API.
---

The native Gemini API (`models/{model}:generateContent`) is the wire format that the Gemini and Vertex AI SDKs send.

## About

The [Gemini API](https://aistudio.google.com/api-reference/generate-content) addresses a model through the request path rather than the request body, as `models/{model}:generateContent`. A client that is built on the Gemini or Vertex AI SDK sends this format directly, so pointing that client at agentgateway needs no OpenAI-compatible shim.

The following table maps Gemini methods to route types.

| Route type | Endpoints |
|------------|-----------|
| `generateContent` | `models/{model}:generateContent` and `models/{model}:streamGenerateContent` |
| `geminiCountTokens` | `models/{model}:countTokens` |
| `detect` | `models/{model}:embedContent` and `models/{model}:batchEmbedContents` |

Because the model name comes from the path, any Gemini model works without a per-model entry in your configuration. The `tunedModels/{model}` form is preserved as well.

Native Gemini requests reach Gemini-family backends only:

- The Gemini API
- Vertex AI with a Gemini model
- [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}) with a Gemini model
- A custom provider that advertises the `generateContent` format

A native Gemini request that is routed to any other provider is rejected with an unsupported-conversion error rather than translated.

> [!NOTE]
> Prompt guards apply to `generateContent` and `streamGenerateContent`. They are skipped for `geminiCountTokens`, which counts tokens and never reaches a model. Thinking configuration in `generationConfig.thinkingConfig`, returned thought parts, and `thoughtsTokenCount` all pass through unchanged.

## Route type configuration

With the simplified `llm` configuration, agentgateway detects these methods automatically.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: gemini
    params:
      apiKey: "$GEMINI_API_KEY"
```

In the `gateways` and `routes` format, set the route types in the `policies.ai.routes` map. This map is required in this format: traffic that matches no entry is handled as chat completions, and a Gemini request then fails to parse.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 4000
routes:
- backends:
  - ai:
      name: gemini
      provider:
        gemini: {}
  policies:
    ai:
      routes:
        ":generateContent": "generateContent"
        ":streamGenerateContent": "generateContent"
        ":countTokens": "geminiCountTokens"
        ":embedContent": "detect"
        ":batchEmbedContents": "detect"
    backendAuth:
      key: "$GEMINI_API_KEY"
```

The keys are matched as path suffixes, so a leading colon matches the Gemini method suffix whatever version prefix the client sends.

> [!NOTE]
> For detailed information about model routing and configuration modes, see [Model routing and aliases]({{< link-hextra path="/documentation/llm/about/" >}}).

## Using the API

Send a request to `models/{model}` with the Gemini method suffix. Agentgateway forwards the body unchanged and returns the Gemini response shape to the client.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl -X POST 'http://localhost:4000/v1beta/models/gemini-2.5-flash:generateContent' \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": [
      {
        "role": "user",
        "parts": [{"text": "Say hello"}]
      }
    ]
  }'
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}

To estimate the size of a request before you send it, use the `:countTokens` suffix with the same body.

```shell
curl -X POST 'http://localhost:4000/v1beta/models/gemini-2.5-flash:countTokens' \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": [
      {
        "role": "user",
        "parts": [{"text": "How many tokens are in this request?"}]
      }
    ]
  }'
```

## Streaming

Streaming uses the `:streamGenerateContent` suffix. To receive server-sent events, include the `alt=sse` query parameter.

```shell
curl -N 'http://localhost:4000/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse' \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": [
      {
        "role": "user",
        "parts": [{"text": "Count to five"}]
      }
    ]
  }'
```

{{< reuse "agw-docs/snippets/gemini-stream-without-alt-sse.md" >}}

## Embeddings {#embeddings}

Agentgateway forwards `:embedContent` and `:batchEmbedContents` to Gemini or Vertex AI without converting them to another format. It reads the model from the path and token usage from the response. Prompt guards do not apply.

Send a request for a single embedding.

```sh
curl "http://localhost:4000/v1beta/models/gemini-embedding-001:embedContent" \
  -H 'Content-Type: application/json' \
  -d '{
    "content": {"parts": [{"text": "Agentgateway routes LLM traffic"}]}
  }'
```

For `:batchEmbedContents`, the items must all name the same `model` or all omit it. Otherwise, the request fails with HTTP `400` (`every batch item must use the same model`). If the items name a model, agentgateway replaces it with the model in the request path.

## Interactions API {#interactions}

The [Interactions API](https://aistudio.google.com/docs/interactions-overview) is a newer Gemini and Vertex AI endpoint that carries the model in the request body instead of the path. Agentgateway forwards Interactions API requests with the `detect` route type. The request and the response pass through without format conversion. Agentgateway reads the model and the token usage from them, so model routing, token-based rate limiting, cost tracking, and telemetry still work. Prompt guards, prompt enrichment, and translation to another provider do not apply. Route these requests to a Gemini or Vertex AI backend only.

| Provider | Interactions API path |
|----------|-----------------------|
| Gemini API | `/{version}/interactions`, such as `/v1beta/interactions` |
| Vertex AI | `/{version}/projects/{project}/locations/{location}/interactions` |

1. Map the Interactions API path to the `detect` route type.

   - In the simplified `llm` configuration, agentgateway recognizes both paths automatically. No route configuration is required.
   - In the `gateways` and `routes` format, add the `/interactions` key to the `policies.ai.routes` map. The key is matched as a path suffix, so it covers both paths. Without the key, the request is parsed as chat completions and fails with a `400` error such as `missing field messages`.

     ```yaml
     # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
     gateways:
       default:
         port: 4000
     routes:
     - backends:
       - ai:
           name: gemini
           provider:
             gemini: {}
       policies:
         ai:
           routes:
             ":generateContent": "generateContent"
             ":streamGenerateContent": "generateContent"
             ":countTokens": "geminiCountTokens"
             ":embedContent": "detect"
             ":batchEmbedContents": "detect"
             "/interactions": "detect"
         backendAuth:
           key: "$GEMINI_API_KEY"
     ```

2. Send an Interactions API request. Put the model in the request body.

   ```shell
   curl -X POST 'http://localhost:4000/v1beta/interactions' \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "gemini-2.5-flash",
       "input": "Say hello"
     }'
   ```

3. Check the agentgateway logs. The request is recorded with the `chat` operation and the token usage from the response. A streamed response records the usage from its final `interaction.completed` event.

   Example output, truncated:

   ```console
   info	request ... http.path=/v1beta/interactions http.status=200 protocol=llm gen_ai.operation.name=chat gen_ai.provider.name=gcp.gemini gen_ai.request.model=gemini-2.5-flash gen_ai.usage.input_tokens=7 gen_ai.usage.output_tokens=6 ...
   ```

For Gemini-specific provider settings, see the [Gemini]({{< link-hextra path="/integrations/llm/providers/gemini/" >}}) and [Vertex AI]({{< link-hextra path="/integrations/llm/providers/vertex/" >}}) provider guides.
