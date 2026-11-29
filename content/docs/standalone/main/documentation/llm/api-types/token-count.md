---
title: Token count
weight: 60
description: Count tokens through agentgateway using the Anthropic Messages token-count API.
---

The Anthropic token-count API (`/v1/messages/count_tokens`) estimates the number of input tokens in an Anthropic Messages request before sending it to a model.

## About

With the `anthropicTokenCount` route type, you can use the Anthropic Messages token-count endpoint. Use this endpoint when clients need to estimate request size before calling `/v1/messages`, such as to enforce budgets, avoid context-window limits, or show usage estimates. Claude token-count requests on Vertex AI use the provider path `/{version}/projects/{project}/locations/{location}/publishers/anthropic/models/count-tokens:rawPredict`. In that provider format, `count-tokens` identifies the endpoint and the request body supplies the model.

## Route type configuration

In the simplified `llm` configuration, requests to `/v1/messages/count_tokens` and Vertex AI Claude token-count requests map automatically to the `anthropicTokenCount` route type. No explicit route configuration is required.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: anthropic
    params:
      apiKey: "$ANTHROPIC_API_KEY"
```

To configure the route type explicitly, use the `gateways` and `routes` format and set the `anthropicTokenCount` route type in the `policies.ai.routes` map. Most configurations also map `/v1/messages` to the `messages` route type for the actual model request.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 4000
routes:
- backends:
  - ai:
      name: anthropic
      provider:
        anthropic: {}
  policies:
    ai:
      routes:
        "/v1/messages": "messages"
        "/v1/messages/count_tokens": "anthropicTokenCount"
    backendAuth:
      key: "$ANTHROPIC_API_KEY"
```

> [!NOTE]
> For detailed information about model routing and configuration modes, see [Model routing and aliases]({{< link-hextra path="/documentation/llm/about/" >}}).

## Using the API

Send a request to the `/v1/messages/count_tokens` endpoint with the same message shape that you would send to `/v1/messages`.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl 'http://localhost:4000/v1/messages/count_tokens' \
--header 'Content-Type: application/json' \
--data '{
  "model": "claude-opus-4-6",
  "messages": [
    {
      "role": "user",
      "content": "How many tokens are in this request?"
    }
  ]
}'
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}

For Anthropic-specific features such as Messages, token counting, extended thinking, and structured outputs, see the [Anthropic provider]({{< link-hextra path="/integrations/llm/providers/anthropic/" >}}) guide.
