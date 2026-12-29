---
title: Embeddings
weight: 35
description: Send embedding requests through agentgateway using the OpenAI-compatible Embeddings API.
---

The Embeddings API (`/v1/embeddings`) creates vector representations of text that you can use for search, retrieval, clustering, and other semantic workflows.

## About

Agentgateway supports the OpenAI-compatible Embeddings API. Requests to `/v1/embeddings` are routed to your configured provider while agentgateway applies the same routing, authentication, observability, and policy framework that you use for other LLM traffic.

## Route type configuration

In the simplified `llm` configuration, agentgateway automatically maps `/v1/embeddings` requests to the `embeddings` route type, so no explicit route configuration is required.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```

To configure the route type explicitly, use the `gateways` and `routes` format and set the `embeddings` route type in the `policies.ai.routes` map.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 4000
routes:
- backends:
  - ai:
      name: openai
      provider:
        openAI: {}
  policies:
    ai:
      routes:
        "/v1/embeddings": "embeddings"
    backendAuth:
      key: "$OPENAI_API_KEY"
```

Without the `embeddings` entry, agentgateway parses a `/v1/embeddings` request as a chat completion. The request fails with a `400` response. The error message contains ``missing field `messages` ``.

> [!NOTE]
> For detailed information about model routing and configuration modes, see [Model routing and aliases]({{< link-hextra path="/documentation/llm/about/" >}}).

## Using the API

Send a request to the `/v1/embeddings` endpoint. The response includes an embedding vector for each input item.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl 'http://localhost:4000/v1/embeddings' \
--header 'Content-Type: application/json' \
--data '{
  "model": "text-embedding-3-small",
  "input": [
    "agentgateway routes LLM traffic",
    "embeddings turn text into vectors"
  ]
}'
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}

## Native Gemini embeddings {#gemini}

Clients that use the Gemini SDK send embedding requests to `models/{model}:embedContent` instead of `/v1/embeddings`. For these requests, see [Gemini embeddings]({{< link-hextra path="/documentation/llm/api-types/gemini/#embeddings" >}}).

## Amazon Bedrock Titan models {#titan}

Amazon Bedrock Titan text embedding models take one string for each request. A request with an `input` array fails with a `400` response and the message `Titan requires a single string input`. Set `encoding_format` to `float` in requests to Titan. With `base64`, the response has an empty `embedding`. The OpenAI Python SDK sends `base64` unless you set the format.
