---
title: Responses
weight: 20
description: Send requests through agentgateway using the OpenAI Responses API.
---

The OpenAI Responses API (`/v1/responses`) is OpenAI's interface for stateful, multi-step model interactions.

## About

The [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses) is a unified interface that supports text and multimodal generation, built-in tools, and multi-turn conversation state. Agentgateway proxies these requests to your configured providers while providing token usage tracking, observability metrics, and policy enforcement.

A provider that advertises the `responses` format also serves [Anthropic Messages]({{< link-hextra path="/documentation/llm/api-types/messages/" >}}) clients and [OpenAI Chat Completions]({{< link-hextra path="/documentation/llm/api-types/completions/" >}}) clients. The conversion maps the client request to Responses and maps the buffered or streamed reply back. For the Messages conversion order and its limits, see [Provider format conversion]({{< link-hextra path="/documentation/llm/api-types/messages/#provider-format-conversion" >}}).

## Chat Completions clients on Responses providers {#chat-completions-clients-on-responses-providers}

When the selected provider supports Responses but not native Chat Completions, the conversion maps the Chat Completions request to the Responses format.

{{< reuse "agw-docs/snippets/completions-to-responses-provider.md" >}}

## Namespaced tools {#responses-namespaced-tools}

Responses requests can include namespace tools. When the selected provider takes Chat Completions, Anthropic Messages, or Bedrock Converse requests, the conversion flattens each namespace member into a function name in the `namespace__function` format. The conversion restores buffered and streamed replies to the Responses shape. Function calls keep the original `namespace` and `name` fields.

A function tool choice can use the bare member name only when that name is unique across the namespace tools. When more than one namespace has a function with the same name, set the tool choice function name to `namespace__function`. Chat Completions, Messages, and Bedrock conversions cannot enforce `allowed_tools` choices or convert custom namespace members. Requests that use those features fail before they reach the provider.

During flattening, the conversion copies namespace descriptions onto each function tool. If the copied namespace descriptions exceed 8 MiB for one request, the request fails with `RequestTooLarge` before it reaches the provider.

## Requests converted to the Messages format {#requests-converted-to-messages}

When a provider takes the Messages format and does not take Responses, Chat Completions, or Bedrock Converse, agentgateway converts the request to Messages.

{{< reuse "agw-docs/snippets/responses-to-messages-request.md" >}}

## Route type configuration

In the simplified `llm` configuration, agentgateway automatically maps `/v1/responses` requests to the `responses` route type, so no explicit route configuration is required.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```

To configure the route type explicitly, use the `gateways` and `routes` format and set the `responses` route type in the `policies.ai.routes` map.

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
        "/v1/responses": "responses"
    backendAuth:
      key: "$OPENAI_API_KEY"
```

> [!NOTE]
> For detailed information about model routing and configuration modes, see [Model routing and aliases]({{< link-hextra path="/documentation/llm/about/" >}}).

## OpenAI stored state {#openai-stored-state}

{{< reuse "agw-docs/snippets/responses-stored-state.md" >}}

A `function_call_output` item without a `call_id` is sent as a user message, not as a tool result.

## Usage in converted replies

Responses replies follow OpenAI usage conventions, even when agentgateway converts the upstream provider response from another format. When a provider reports prompt-cache tokens, `usage.input_tokens` includes those tokens. When they are available, cache counts are also reported separately in `usage.input_tokens_details.cached_tokens` and `usage.input_tokens_details.cache_write_tokens`.

When a Gemini OpenAI-compatible response reports reasoning tokens separately from `usage.completion_tokens`, converted Responses replies include both visible output and reasoning tokens in `usage.output_tokens`.

When a Chat Completions or Anthropic Messages provider returns signed or redacted reasoning, agentgateway puts that reasoning in `encrypted_content` on a `reasoning` item. Keep that item in the `input` of the next request. Agentgateway sends the reasoning back to the provider so the model can continue from the prior reasoning. When a Gemini model returns a tool call, the `reasoning` item before the `function_call` item contains the Gemini thought signature. Gemini requires that signature to accept the tool result.

## Converted streaming replies {#converted-streaming-replies}

Streaming Responses requests can use providers that serve Chat Completions, Anthropic Messages, or Bedrock Converse. Agentgateway streams the converted output items as they arrive, and then repeats the output in the final `response.completed`, `response.incomplete`, or `response.failed` event, as the Responses API requires.

If the provider ends a converted stream because the output token limit is reached, the final response has `status: "incomplete"`, `incomplete_details.reason: "max_output_tokens"`, and the last unfinished output item has `status: "incomplete"`. If the provider fails after streaming partial output, the client receives the output that arrived before the failure, followed by a `response.failed` event.

## Conversion to Chat Completions {#responses-to-chat-completions}

When the selected provider declares the `completions` format and omits `responses`, agentgateway converts a Responses request to Chat Completions. The conversion keeps system, developer, user, assistant, tool-call, and tool-output items that Chat Completions can represent.

If the Responses request has no function tools after conversion, including when `tools` is empty, the converted request omits `tools`, `tool_choice`, and `parallel_tool_calls`. Built-in, MCP, programmatic, apply-patch, and shell choices are dropped. A request with an `allowed_tools` choice fails before it reaches the provider.

{{< reuse "agw-docs/snippets/responses-to-completions-request.md" >}}

{{< reuse "agw-docs/snippets/completions-to-responses-reply.md" >}}

## Using the API

Using the Responses API works exactly the same as consuming OpenAI directly, with only a change to the base URL. This allows you to continue using existing code and SDKs.

Use HTTP POST for Responses requests through agentgateway, because the Responses WebSocket transport is not supported. With the simplified `llm` configuration, a WebSocket upgrade request to `/v1/responses` returns a `405 Method Not Allowed` error with the `websocket_not_supported` code. With the `routes` format, when `policies.ai.routes` maps `/v1/responses` to `responses`, the upgrade request fails with a `400` error instead.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl 'http://localhost:4000/v1/responses' \
--header 'Content-Type: application/json' \
--data '{
  "model": "gpt-4o-mini",
  "input": "Tell me a story"
}'
```

{{% /tab %}}
{{% tab name="Python" %}}

> [!NOTE]
> The `api_key` parameter is required in the OpenAI library. Depending on your agentgateway configuration, it may or may not be required, and can be set to a mock value.

```python
import openai

client = openai.OpenAI(
    api_key="anything",
    base_url="http://localhost:4000/v1"
)

response = client.responses.create(
    model="gpt-4o-mini",
    input="this is a test request, write a short poem"
)

print(response)
```

{{% /tab %}}
{{% tab name="JavaScript" %}}

```javascript
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: "anything",
  baseURL: "http://localhost:4000/v1",
});

const response = await openai.responses.create({
  model: "gpt-4o-mini",
  input: "this is a test request, write a short poem"
});

console.log(response);
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}
