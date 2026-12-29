---
title: Messages
weight: 30
description: Send requests through agentgateway using the Anthropic Messages API.
---

The Anthropic Messages API (`/v1/messages`) is the native interface for Anthropic Claude models.

## About

The [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages) is the primary endpoint for Claude models.
Agentgateway proxies these requests to your configured providers while providing token usage tracking, observability metrics, and policy enforcement.

When using the Anthropic provider, Agentgateway automatically handles additional requirements, such as the `x-api-key` and `anthropic-version` headers that the Anthropic API requires.

The related [`/v1/messages/count_tokens`]({{< link-hextra path="/documentation/llm/api-types/token-count/" >}}) endpoint estimates token usage before sending a request and is handled by the `anthropicTokenCount` route type.

## Route type configuration

In the simplified `llm` configuration, agentgateway automatically maps `/v1/messages` requests to the `messages` route type, so no explicit route configuration is required.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: anthropic
    params:
      apiKey: "$ANTHROPIC_API_KEY"
```

To configure the route type explicitly, use the `gateways` and `routes` format and set the `messages` route type in the `policies.ai.routes` map. To also support token counting, map `/v1/messages/count_tokens` to the `anthropicTokenCount` route type.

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

## Provider format conversion

A Messages request does not need a provider that speaks the Anthropic Messages format. When the selected provider advertises a different format, agentgateway converts the request on the way out and converts the reply back into the Messages shape, so the client receives Anthropic responses either way.

A client query string, such as the `?beta=true` that Claude Code sends, is kept only when the provider receives the Messages format. When the request is converted to Responses, Chat Completions, or Bedrock Converse, the client query string is dropped, because its parameters belong to the Messages API. One exception applies: a built-in provider that sets `hostOverride` without `pathPrefix` receives the client path and query string unchanged.

Agentgateway uses the first of these formats that the provider supports.

| Order | Provider format | What happens |
|-------|-----------------|--------------|
| 1 | `messages` | The request is sent natively, with no conversion. |
| 2 | `generateContent` | A buffered request is converted to the native Gemini format. A streamed request uses the next format in the list. |
| 3 | `responses` | The request is converted to the OpenAI Responses format. |
| 4 | `completions` | The request is converted to the OpenAI Chat Completions format. |
| 5 | Bedrock Converse | The request is converted to the Amazon Bedrock Converse format. |

The first four rows are values that a `custom` provider declares in its `formats` list. Built-in providers support a fixed set of formats. The `openAI`, `ollama`, `groq`, `huggingface`, and `xai` providers support both `responses` and `completions`. The `azure` provider also supports both formats for models other than Claude. The `gemini` provider, and the `vertex` provider for Gemini models, support `generateContent` and `completions`.

Bedrock Converse is not a `formats` value. A [`bedrock` provider]({{< link-hextra path="/integrations/llm/providers/bedrock/" >}}) handles Messages requests based on the Bedrock endpoint. On Mantle, Claude models receive the native Anthropic Messages format. On Runtime, Claude models receive the native Anthropic Messages format when native support is available. Requests fall back to Bedrock Converse when native support is not available.

When a provider supports both `responses` and `completions`, agentgateway always converts Messages requests to Responses. This rule is fixed, regardless of the `formats` list order.

The Responses conversion drops extended-thinking history. The Chat Completions conversion preserves it.

Use the `openAI` provider only for the OpenAI API. For other OpenAI-compatible servers, use a [`custom` provider]({{< link-hextra path="/integrations/llm/providers/custom/" >}}) with the formats that the server supports. If the server does not support `/v1/responses`, declare `completions` and omit `responses`. Use the same configuration to preserve extended-thinking history.

### Converted replies and errors

These behaviors apply to converted replies in the Messages format.

- A reply that the provider stops for content filtering returns `stop_reason: "refusal"`, in both the buffered and the streamed form. The provider signals content filtering as `finish_reason: "content_filter"` in Chat Completions, and as a refusal or `incomplete_details.reason: "content_filter"` in Responses.
- A buffered Chat Completions reply that includes `message.refusal` returns that refusal text as a Messages text block and reports `stop_reason: "refusal"`.
- A buffered Chat Completions reply that includes `tool_calls` reports `stop_reason: "tool_use"`, even when the provider sets `finish_reason: "stop"`.
- A buffered Chat Completions reply with empty `message.content`, empty `message.refusal`, and no tool calls returns an empty `content` array, not an empty text block.
- A function call with object arguments becomes a `tool_use` block whose `input` is that object. Empty or `null` arguments become `{}`. In a buffered reply, a function call is omitted when its arguments are malformed, are a JSON array or scalar, or are truncated by the output token limit. A truncated reply still reports `stop_reason: "max_tokens"`.
- When the provider rejects a prompt that is longer than the model's context window, the converted error message starts with `capability_rejected: prompt_too_long`, followed by the original message. Clients such as Claude Code use this marker to compact the prompt and retry. The marker is added only to an HTTP 400 error that has the `context_length_exceeded` code, or that has no code and a message that says the prompt exceeds the context window. An error that already contains `capability_rejected:` keeps its message. A Gemini or Vertex AI provider returns errors in the Google format, which does not get the marker.
- Response usage follows Anthropic Messages conventions. The `usage.input_tokens` field excludes prompt-cache tokens. When the provider returns them, `usage.cache_read_input_tokens` and `usage.cache_creation_input_tokens` report cache tokens separately. When a Gemini OpenAI-compatible response reports reasoning tokens separately from `usage.completion_tokens`, the converted `usage.output_tokens` value includes visible output and reasoning tokens.
- When a streaming Chat Completions reply fails, the converted Messages stream emits the content blocks that arrived before the failure. Then, the stream emits an Anthropic `error` event. Failures include provider error chunks and streams that end with `finish_reason: "error"`.

### Converting to the Responses format

The Responses conversion covers a common agent subset:

- Text and system instructions
- Image inputs, supplied by URL, base64 data, or file ID
- Function tools, tool choice, and the parallel tool-call preference. A tool that omits `strict` is sent with `strict: false`, so that the optional properties of its input schema stay optional.
- Assistant tool-use history, and tool results that are text or images
- Structured output JSON schemas. The converted Responses request sets `text.format.strict` to `false`, so optional schema properties stay optional.
- Reasoning effort, from `output_config.effort` or from a `thinking` budget
- Processing speed. The `speed: "fast"` value is sent as `service_tier: "priority"`. Other `speed` values are dropped.
- Prompt cache breakpoints on system text, input text, input images, assistant text, tool result text, and tool result images. The model name must start with `gpt-`, and its major and minor version must be `5.6` or later.
- Streaming and usage reporting

A tool result that omits `content` is sent as an empty function output.

The reasoning effort is sent as the Responses `reasoning.effort` field. A request that sets `thinking.type` to `disabled` sends no reasoning setting, even when `output_config.effort` is set. An adaptive `thinking` request without an effort uses `high` as the reasoning effort. Older OpenAI chat models whose IDs start with `gpt-3.5`, `gpt-4`, or `chatgpt-4o` also receive no reasoning setting, because those models reject reasoning parameters. The exception for requests with tools, which the [Chat Completions conversion](#converting-to-the-chat-completions-format) applies, does not apply here.

When `output_config.effort` is omitted, a `thinking` budget maps to these OpenAI effort buckets.

| `thinking.budget_tokens` | OpenAI effort |
|--------------------------|---------------|
| `0` through `2047` | `low` |
| `2048` through `4095` | `medium` |
| `4096` through `8191` | `high` |
| `8192` through `16383` | `xhigh` |
| `16384` or higher | `max` |

> [!WARNING]
> The Responses format has no equivalent for `stop_sequences` or `top_k`. Agentgateway accepts both fields and drops them, with no error and no warning to the client. A request that relies on a stop sequence to end generation behaves differently against a provider that takes the Responses conversion.

A Messages feature that the Responses format cannot represent is dropped from the converted request, with no error and no warning to the client. When debug logging is enabled, the debug log records omitted request paths under `messages request fields not sent to responses`. These features are dropped this way:

- Thinking and redacted-thinking history, so the model loses its prior reasoning on each turn
- Citations on text blocks in the message history. The text itself is kept.
- Document, search-result, and server-tool content blocks, and content blocks of a type that agentgateway does not recognize, including these parts of a tool result
- Server tools, such as web search, in the `tools` list

The reply is converted back with these differences. When debug logging is enabled, debug logs record omitted paths for buffered Responses replies under `responses reply fields not sent to messages`.

- The reasoning output of the model is dropped, so the reply has no `thinking` block.
- A buffered reply keeps each URL citation as a `web_search_result_location` citation with the source `url` and `title`. The `cited_text` and `encrypted_index` fields are empty strings, because the Responses format does not return them. File citations and `logprobs` are dropped. A streamed reply has no citations.
- If a streaming Responses reply fails, the converted Messages stream emits the content blocks that arrived before the failure, then emits an Anthropic `error` event. After the error, the failed stream does not emit `message_delta` or `message_stop`. Later Responses events are ignored.

### Converting to the Chat Completions format

Agentgateway converts a Messages request to Chat Completions only when the provider declares `completions` and omits `responses`. To configure the supported formats, see [Custom providers]({{< link-hextra path="/integrations/llm/providers/custom/" >}}).

The Chat Completions conversion carries extended-thinking history in both directions, so a thinking session on a converted route keeps its prior reasoning from one turn to the next. Self-hosted engines that report reasoning as `reasoning_content` also accept it back on an assistant message, which is what makes the carryover possible.

On the way out, an assistant `thinking` block in the message history is sent as `reasoning_content`. A turn made of thinking alone is still sent.

On the way back, the `reasoning_content` in a buffered response becomes a `thinking` block ahead of the text block. In a stream, a thinking content block opens with `thinking_delta` events, adds a `signature_delta` when the engine sends a signature, and stops before the text or tool-use block that follows. Reasoning that the engine withholds arrives with an empty text and a signature that carries it, so the block is sent on the signature alone, in both the buffered and the streamed form.

Three cases do not round-trip.

| Case | What happens |
|------|--------------|
| A turn with more than one signed thinking block | The thinking text is joined, but no `reasoning_signature` is sent. The signature is carried only when the turn has exactly one signed block. |
| A `redacted_thinking` block | Dropped, because it holds nothing that an OpenAI-compatible engine can replay. |
| A request that takes the Responses conversion instead | The thinking history is dropped from the converted request, with no error and no warning, so the model loses its prior reasoning. See [Converting to the Responses format](#converting-to-the-responses-format). |

Function tools keep their `strict` setting. A tool that omits `strict` is sent without it.

A tool result that omits `content` is sent as an empty tool message.

The `speed: "fast"` value is sent as `service_tier: "priority"`. Other `speed` values are dropped.

If no tools remain after conversion, `tool_choice` is sent only when the value can require a tool. The `auto` and `none` values are dropped, and `disable_parallel_tool_use` is dropped. A required or named tool choice is still sent, so the provider reports the missing tool. If the choice names only a server tool that Chat Completions cannot send, the request fails before it reaches the provider.

When a Gemini model returns a tool call, agentgateway adds a `thinking` block with empty text before the `tool_use` block. The `signature` field of that block holds the Gemini thought signature. Keep that block in the message history of the next request. Agentgateway sends the signature back to Gemini with the tool call. Gemini requires the signature to accept the tool result.

The `stop_sequences` field is sent to the provider as `stop`. The reply reports which stop sequence ended generation only when the engine names it. When the Chat Completions reply has `finish_reason: "stop"` and a string in the vLLM `stop_reason` field or the SGLang `matched_stop` field, the Messages reply has `stop_reason: "stop_sequence"` and that string in `stop_sequence`. A numeric stop-token ID is ignored, so a natural end of turn still returns `stop_reason: "end_turn"`. This applies to buffered and streamed replies.

The reasoning effort comes from `output_config.effort`, or from the `thinking` budget when `output_config.effort` is not set, and is sent as `reasoning_effort`. The effort applies even when the request omits `thinking`. A request that sets `thinking.type` to `disabled` sends no `reasoning_effort`, even when `output_config.effort` is set. An adaptive `thinking` request without an effort is sent with `reasoning_effort: "high"`. A `thinking` budget maps to the same OpenAI effort buckets as the Responses conversion.

The OpenAI Chat Completions API rejects function tools with a reasoning effort other than `none` for some reasoning models. When the model name starts with `gpt-` and its version is `5.3` or later, such as `gpt-5.3` or `gpt-6`, a request with tools is sent with `reasoning_effort: "none"`. Any thinking that the client asked for through `thinking` or `output_config.effort` is dropped. If a model does not support the `none` effort, use a provider that supports the `responses` format.

Older OpenAI chat models whose IDs start with `gpt-3.5`, `gpt-4`, or `chatgpt-4o` reject reasoning effort. In the Chat Completions conversion, requests to those models are sent without `reasoning_effort`, and any thinking that the client asked for is dropped. Every other model receives the reasoning effort that the client asked for, if any.

In both conversions, these prefixes are matched against the model name that is sent to the provider. A model name with a vendor prefix, such as `openai/gpt-4o`, does not match, so the reasoning effort is still sent.

### Converting to the Bedrock Converse format

The Bedrock Converse conversion carries extended-thinking history in both directions, including encrypted reasoning.

The Bedrock Converse conversion preserves tool choice for Messages requests. The `auto` value becomes the Bedrock `toolChoice.auto` value, and `any` becomes `toolChoice.any`. A `tool` choice becomes `toolChoice.tool`. The `none` value or an omitted tool choice is omitted, and the tools are still sent, so the model can still call them. Extended thinking does not rewrite the choice. A model that rejects forced tool use with thinking returns a provider error.

On the way out, a `thinking` block in the message history becomes a Bedrock `reasoningContent.reasoningText` block, with its signature. A `redacted_thinking` block becomes a Bedrock `reasoningContent.redactedContent` block, so that a client can replay encrypted reasoning that Bedrock returned on an earlier turn. `document`, `search_result`, `server_tool_use`, and `web_search_tool_result` blocks are dropped because Bedrock Converse has no equivalent block types.

Bedrock Converse has no system role inside the message list. A system message that comes before any user or assistant message is added to the Bedrock system prompt. A system message after a user or assistant message stays in place instead: its text is sent as user text wrapped in `<system-reminder>` tags, and its cache markers are kept. Moving the message into the system prompt would change the cached prefix of every request. When the system message follows a tool call, its text is sent after the tool results, because tool results must directly follow the tool call.

Each `cache_control` marker becomes a Bedrock cache point after the content that the marker is on, and the `cache_control.ttl` value becomes the TTL of the cache point. The conversion drops some content before sending the request to Bedrock. When dropped content has a cache marker, the marker moves to nearby content that the conversion keeps:

- **Dropped blocks:** A marker on a dropped block moves to the nearest earlier content that the conversion keeps:

  - When content comes before the dropped block in the same message, the marker moves to the end of that content.
  - When the dropped block is the first block of the message, the marker moves to the end of the closest earlier message that has content.
  - When no earlier message has content, the marker moves to the end of the system prompt.

  If that content already ends with a cache point, no cache point is added.
- **Dropped server tools:** Server tools, such as web search, are dropped from the `tools` list. A marker on a dropped server tool moves to the closest earlier tool definition that the conversion keeps, unless that tool definition already has a marker. When no kept tool definition comes before the server tool, the marker is dropped.
- **Tool results:** Bedrock accepts cache points only between top-level content blocks. A marker on any part inside a tool result moves to after the whole tool result.

Messages that are left empty after the conversion drops unsupported blocks are not sent to Bedrock. The conversion adds at most four cache points to a request, so a marker is dropped when four cache points are already set.

In replies, Bedrock reasoning text becomes a `thinking` block. Encrypted reasoning becomes a `redacted_thinking` block that preserves the payload for replay. This applies to both buffered and streamed replies.

A stream sends the encrypted block in one `content_block_start` event after Bedrock finishes the block. If the buffered fragments exceed the LLM buffer limit, the stream emits an `api_error` event with `Stream processing error` and stops. The limit is 32 MiB unless you set `frontendPolicies.http.maxBufferSize`. For more information, see [Body buffering]({{< link-hextra path="/documentation/configuration/traffic-management/buffer/" >}}).

For other client APIs, see [Encrypted reasoning]({{< link-hextra path="/integrations/llm/providers/bedrock/#encrypted-reasoning" >}}).

## Using the API

Send a request to the `/v1/messages` endpoint. The request is forwarded to the Anthropic API and the response is returned to the client.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl -X POST http://localhost:4000/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-opus-4-6",
    "max_tokens": 100,
    "messages": [{"role": "user", "content": "Hello!"}]
  }'
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}

For Anthropic-specific features such as token counting, extended thinking, and structured outputs, see the [Anthropic provider]({{< link-hextra path="/integrations/llm/providers/anthropic/" >}}) guide.
