---
title: Chat completions
weight: 10
description: Send chat completion requests through agentgateway using the OpenAI Chat Completions API.
---

The OpenAI Chat Completions API (`/v1/chat/completions`) is the primary interface for text generation and chat applications in agentgateway.

## About

The [OpenAI Chat Completions API](https://developers.openai.com/api/docs/guides/text) is the most widely used LLM endpoint. Agentgateway proxies these requests to your configured providers while providing token usage tracking, observability metrics, and policy enforcement.

## Route type configuration

In the simplified `llm` configuration, agentgateway automatically maps `/v1/chat/completions` requests to the `completions` route type, so no explicit route configuration is required.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```

To configure the route type explicitly, use the `gateways` and `routes` format and set the `completions` route type in the `policies.ai.routes` map.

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
        "/v1/chat/completions": "completions"
    backendAuth:
      key: "$OPENAI_API_KEY"
```

> [!NOTE]
> For detailed information about model routing and configuration modes, see [Model routing and aliases]({{< link-hextra path="/documentation/llm/about/" >}}).

## Reasoning carryover on a converted route

A Chat Completions request does not need a provider that speaks the OpenAI Chat Completions format. When the request is converted to the Anthropic Messages format on the way out, reasoning history is carried across turns, so a client that replays its own assistant messages keeps the model's prior reasoning.

On the way out, an assistant message that carries `reasoning_content` together with a non-empty `reasoning_signature` is replayed as a signed `thinking` block, placed ahead of its text and tool calls. An unsigned `reasoning_content` is left out, because the provider rejects a thinking block that has no signature.

On the way back, the signature of a response thinking block is forwarded as `reasoning_signature`, in both the buffered and the streamed response, so that the client has what it needs to replay the turn. When a buffered response holds more than one thinking block, the thinking text is joined into a single `reasoning_content` and no `reasoning_signature` is sent.

> [!NOTE]
> Send the signature back along with the reasoning. A client that keeps `reasoning_content` but discards `reasoning_signature` loses its thinking history on the next turn, with no error and no warning.

For the same behavior in the other direction, where a Messages client reaches a provider that speaks Chat Completions, see [Converting to the Chat Completions format]({{< link-hextra path="/documentation/llm/api-types/messages/#converting-to-the-chat-completions-format" >}}).

> [!NOTE]
> Mistral reasoning models can return `message.content` or streaming `delta.content` as an array of `thinking` and `text` parts. The built-in [`mistral` provider]({{< link-hextra path="/integrations/llm/providers/mistral/" >}}) supports only the Chat Completions format for chat requests. On a Chat Completions route, agentgateway passes the parts through unchanged. Messages and Responses requests to this provider are converted to Chat Completions. The converted reply drops the reasoning. The reply has no `thinking` block or reasoning item, and it keeps only the text parts.

## Gemini and Vertex AI converted routes {#gemini-and-vertex-ai-converted-routes}

When a Chat Completions request reaches the Gemini or Vertex AI provider, agentgateway converts the request to the native Gemini `generateContent` format. Buffered Gemini replies are converted back to Chat Completions.

Gemini cannot call custom tools, so a `tool_choice` that forces a custom tool is rejected before the request reaches the provider. A buffered Gemini reply that returns more than one candidate becomes a Chat Completions reply with one choice per candidate. When Gemini reports usage, the converted reply keeps Gemini's reported total token count and includes reasoning tokens in the output count.

When Gemini returns a tool call with a thought signature, agentgateway encodes the signature in the Chat Completions `tool_call.id` value. Keep the full ID in the next request. Agentgateway decodes the ID and sends the signature back to Gemini with the tool call, which Gemini requires to accept the tool result.

For buffered replies, check `finish_reason` before using the output. A value of `length` means Gemini reached the token limit. A value of `content_filter` can indicate a safety restriction or a blocked tool call.

### Streaming replies

When you set `"stream": true`, agentgateway calls the provider’s native `streamGenerateContent` endpoint.

{{< reuse "agw-docs/snippets/gemini-chat-completions-streaming.md" >}}

## File parts on a converted route {#file-parts-on-a-converted-route}

When a Chat Completions user message reaches a provider that takes the Messages format, an inline `file` content part becomes a Messages `document` block. Set `file.file_data` to a base64 `data:` URI, such as `data:application/pdf;base64,<base64>`. The document title comes from `file.filename`. A `prompt_cache_breakpoint` on the file part becomes an ephemeral `cache_control` breakpoint on the document block.

The conversion rejects file parts that it cannot send inline to the Messages provider. A `file_id`, raw base64 string, remote URL, or file part with no content returns an unsupported conversion error.

## Converted Chat Completions requests {#converted-chat-completions-requests}

When a Chat Completions request reaches a provider that takes the Messages format, the conversion preserves the conversation order. Consecutive user-side entries, such as tool results followed by user text, are sent as one Messages user turn. Blocks on the wrong side of a turn are left out.

Only function tools reach the Messages provider. OpenAI custom tools and provider server tools are dropped. If `tool_choice` requires one of those dropped tools, the request fails before it reaches the provider.

The conversion keeps OpenAI `prompt_cache_breakpoint` markers as Messages `cache_control` marks, but drops OpenAI cache lifetimes such as `30m` and `12h`. Messages has no safe equivalent for those lifetime values.

OpenAI `service_tier` values `priority`, `fast`, and `ultrafast` become Messages `speed: "fast"`. The Messages format has only `fast` above standard, so the provider request uses one value for all three tiers. The `flex` tier is dropped.

## Usage in converted replies

Chat Completions replies follow OpenAI usage conventions, even when agentgateway converts the upstream provider response from another format. When a provider reports prompt-cache tokens, `usage.prompt_tokens` includes those tokens. When they are available, cache counts are also reported separately in fields such as `usage.prompt_tokens_details.cached_tokens`, `usage.prompt_tokens_details.cache_write_tokens`, `usage.cache_read_input_tokens`, and `usage.cache_creation_input_tokens`.

When a Gemini OpenAI-compatible response reports reasoning tokens separately from `usage.completion_tokens`, the normalized output count includes visible output and reasoning tokens. The converted Messages and Responses replies use this normalized output count in `usage.output_tokens`.

{{< reuse "agw-docs/snippets/chat-completions-streamed-usage.md" >}}

## Streamed replies from Messages providers {#streamed-replies-from-messages-providers}

When a Chat Completions request reaches a provider that answers in the Anthropic Messages format, agentgateway converts streamed provider events to Chat Completions chunks as the events arrive. Text, reasoning content, reasoning signatures, and tool-call deltas stream as incremental `delta` values. The final chunk includes `finish_reason` and `usage`. A completed reply is followed by `[DONE]`.

| Provider event | Chat Completions stream behavior |
|----------------|----------------------------------|
| `stop_reason` of `end_turn`, `tool_use`, or `pause_turn`, after a tool call reached the client | The final chunk has `finish_reason: "tool_calls"`. |
| `stop_reason` of `end_turn`, `tool_use`, or `pause_turn`, without a client-visible tool call | The final chunk has `finish_reason: "stop"`. |
| `stop_reason: "stop_sequence"` | The final chunk has `finish_reason: "stop"`. |
| `stop_reason: "max_tokens"` or `stop_reason: "model_context_window_exceeded"` | The final chunk has `finish_reason: "length"`. |
| `stop_reason: "refusal"` | The final chunk has `finish_reason: "content_filter"`. |
| Provider error before client output | The stream sends an error event and then `[DONE]`. |
| Provider error, invalid SSE, or an upstream failure after client output | The stream sends an error event and omits `[DONE]`. The missing `[DONE]` marker lets the client detect the incomplete reply. |

Anthropic server tool calls are not sent to Chat Completions clients, because the provider runs those tools itself. Client tool calls still stream as Chat Completions `tool_calls` deltas.

## Using the API

Using the Chat Completions API works exactly the same as consuming OpenAI directly, with only a change to the base URL. This allows you to continue using existing code and SDKs.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl 'http://localhost:4000/v1/chat/completions' \
--header 'Content-Type: application/json' \
--data '{
  "model": "gpt-4o-mini",
  "messages": [
    {
      "role": "user",
      "content": "Tell me a story"
    }
  ]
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

response = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[
        {
            "role": "user",
            "content": "this is a test request, write a short poem"
        }
    ]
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

const response = await openai.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "this is a test request, write a short poem" }]
});

console.log(response);
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}
