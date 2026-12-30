---
title: Custom providers
weight: 22
description: Configure unsupported, self-hosted, and non-standard LLM providers with explicit API formats, paths, and backend targets.
---

Use custom providers for unsupported, self-hosted, or non-standard LLM
targets when you want to declare the provider target and supported API formats
explicitly.

If your upstream already matches a first-class provider page, or the provider is 
generic OpenAI-compatible without special path or format handling,
use the standard provider guides instead of this custom provider guide.

Custom providers are useful when:

- The provider supports only a subset of OpenAI APIs, such as chat completions
  but not responses.
- The provider supports multiple API shapes, such as OpenAI chat completions and
  Anthropic messages.
- The provider uses non-default paths for one or more API formats.
- You want to use LLM features, such as token counting, rate limiting,
  guardrails, transformations, and observability, with an
  {{< reuse "agw-docs/snippets/backend.md" >}} that routes to a Kubernetes
  Service or InferencePool.

For first-class providers such as OpenAI, Anthropic, Gemini, Vertex AI, Azure,
Bedrock, and Ollama, use the dedicated provider page unless you need explicit
format or backend target control. Some providers expose the standard OpenAI API
shape but have no first-class {{< reuse "agw-docs/snippets/backend.md" >}} type,
such as Cloudflare Workers AI, Cohere, CoreWeave Serverless Inference, DeepSeek, Groq, Mistral, Nebius Token Factory, Perplexity,
Together AI, and xAI. For these providers, use [OpenAI-compatible providers]({{< link-hextra path="/integrations/llm/providers/openai-compatible/" >}}) before using a custom provider.

For TypeSafe Jev with an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}},
set `spec.provider: Typesafe` unless you need custom target control. Use
`SystemOne` only when you declare a custom provider format.

## Supported targets

A custom provider must specify exactly one upstream target.

| Target | When to use |
|--------|-------------|
| `host` and `port` | Route to a DNS name or external endpoint. |
| `backendRef` to a Service | Route to a namespace-local Kubernetes Service. |
| `backendRef` to an InferencePool | Use Gateway API Inference Extension endpoint selection and agentgateway LLM features together. |

The `backendRef` must be namespace-local and can target only a Service or an
InferencePool. Service references require a port. InferencePool references do
not.

## Supported formats

Set `custom.formats` to declare the provider-native formats that the upstream
provider supports. You can also set `formats[].path` when the provider uses a
non-default path for that format.

| Format | Default upstream path |
|--------|-----------------------|
| `Completions` | `/v1/chat/completions` |
| `Messages` | `/v1/messages` |
| `Responses` | `/v1/responses` |
| `Decisions` | `/v1/decisions` |
| `SystemOne` | `/v1/systemone` |
| `Embeddings` | `/v1/embeddings` |
| `AnthropicTokenCount` | `/v1/messages/count_tokens` |
| `Realtime` | `/v1/realtime` |
| `Rerank` | `/v1/rerank` |
| `Transcription` | `/v1/audio/transcriptions` |
| `Speech` | `/v1/audio/speech` |
| `AudioTranslation` | `/v1/audio/translations` |
| `ImageGeneration` | `/v1/images/generations` |
| `ImageEdit` | `/v1/images/edits` |
| `ImageVariation` | `/v1/images/variations` |
| `OCR` | `/v1/ocr` |

Audio, image, and OCR requests are forwarded to the provider without conversion,
even if you do not declare their formats. Declare one of these formats to set a
custom `path` for it.

Agentgateway chooses from the provider-native formats that you declare. For
example, if a custom provider supports OpenAI chat completions but not OpenAI
responses, declare only `Completions`. If the provider exposes multiple API
shapes, declare each supported format and optionally set a per-format path.

| Client request format | Preferred custom provider format |
|-----------------------|----------------------------------|
| OpenAI chat completions | `Completions`, then `Messages`, then `Responses` |
| Anthropic messages | `Messages`, then `Responses`, then `Completions` |
| OpenAI responses | `Responses`, then `Completions`, then `Messages` |
| OpenAI decisions | `Decisions`, then `SystemOne` |
| TypeSafe SystemOne | `SystemOne`, then `Decisions` |
| OpenAI embeddings | `Embeddings` |
| Anthropic token count | `AnthropicTokenCount` |
| OpenAI realtime | `Realtime` |
| Rerank | `Rerank` |

If no declared provider format can serve a client request format in this table,
agentgateway rejects the request.

Use `SystemOne` for a TypeSafe SystemOne upstream. With `SystemOne`, OpenAI
Decisions requests from `/v1/decisions` go to `/v1/systemone` on the upstream.
The conversion returns the upstream response in the Decisions format. The
conversion also works in the other direction: SystemOne requests from
`/v1/systemone` can go to a `Decisions` upstream.

An error such as `failed to parse Messages request` names the route type that
parsed the client request before provider conversion. Check that the request
path maps to the expected route type and that the body matches that format.

A client query string is kept only when the custom provider receives the same
API format that the client sent. When the request is converted to another
format, the client query string is dropped. For details, see
[Query strings on converted requests]({{< link-hextra path="/documentation/llm/about/#query-strings-on-converted-requests" >}}).

When a provider declares both `Responses` and `Completions`, agentgateway always
converts Anthropic messages requests to Responses. This rule is fixed, regardless
of the `formats` list order.

The same rule applies to the built-in `openai` provider and to `azure` for models
other than Claude. On an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}},
it also applies to `Ollama`, `Groq`, `Huggingface`, and `XAI`.

The Responses conversion drops extended-thinking history. Chat Completions
preserves it.

Use the `openai` provider only for the OpenAI API. For other OpenAI-compatible
servers, use a custom provider with the formats that the server supports.
To preserve thinking history or connect to a server without `/v1/responses`,
declare `Completions` and omit `Responses`.

### Converted replies and errors

When an Anthropic messages request is converted to the `Responses` or the
`Completions` format, the reply is converted back with these behaviors.

- A reply that the provider stops for content filtering returns
  `stop_reason: "refusal"`, in both the buffered and the streamed form. The
  provider signals content filtering as `finish_reason: "content_filter"` in
  Chat Completions, and as a refusal or
  `incomplete_details.reason: "content_filter"` in Responses.
- A buffered Chat Completions reply that includes `message.refusal` returns that
  refusal text as a Messages text block and reports `stop_reason: "refusal"`.
- A buffered Chat Completions reply that includes `tool_calls` reports
  `stop_reason: "tool_use"`, even when the provider sets
  `finish_reason: "stop"`.
- A buffered Chat Completions reply with empty `message.content`, empty
  `message.refusal`, and no tool calls returns an empty `content` array, not an
  empty text block.
- A function call with object arguments becomes a `tool_use` block whose `input`
  is that object. Empty or `null` arguments become `{}`. In a buffered reply, a
  function call is omitted when its arguments are malformed, are a JSON array or
  scalar, or are truncated by the output token limit. A truncated reply still
  reports `stop_reason: "max_tokens"`.
- When the provider rejects a prompt that is longer than the model's context
  window, the converted error message starts with
  `capability_rejected: prompt_too_long`, followed by the original message.
  Clients such as Claude Code use this marker to compact the prompt and retry.
  The marker is added only to an HTTP 400 error that has the
  `context_length_exceeded` code, or that has no code and a message that says
  the prompt exceeds the context window. An error that already contains
  `capability_rejected:` keeps its message. A Gemini or Vertex AI provider
  returns errors in the Google format, which does not get the marker.
- Response usage follows the API format that the client called. Messages
  responses use Anthropic usage conventions, so `usage.input_tokens` excludes
  prompt-cache tokens. Chat Completions and Responses replies use OpenAI usage
  conventions. In those replies, the main input count includes prompt-cache
  tokens. When a Gemini OpenAI-compatible response reports reasoning tokens
  separately from `usage.completion_tokens`, converted Messages and Responses
  replies include visible output and reasoning tokens in `usage.output_tokens`.
- When a streamed reply in the `Responses` format fails, the converted Messages
  stream emits the content blocks that arrived before the failure, then emits
  an Anthropic `error` event. After the error, the stream does not emit
  `message_delta` or `message_stop`, and later Responses events are ignored.

### Anthropic messages to the Responses format

The Responses conversion covers text, system instructions, images, function
tools, tool-use history, tool results that are text or images, structured
output, prompt cache breakpoints, and streaming. Prompt cache breakpoints are
kept on system text, input text, input images, assistant text, tool result text,
and tool result images. They are kept only when the model name starts with
`gpt-` and its major and minor version is `5.6` or later. A function tool that omits
`strict` is sent with `strict: false`, so that the optional properties of its
input schema stay optional. A structured output JSON schema is sent with
`text.format.strict` set to `false`, so that optional schema properties stay
optional. The reasoning effort, from `output_config.effort` or
from a `thinking` budget, is sent as `reasoning.effort`. A request that sets
`thinking.type` to `disabled` sends no reasoning setting. An adaptive `thinking`
request without an effort uses `high` as the reasoning effort. Older OpenAI chat
models whose IDs start with `gpt-3.5`, `gpt-4`, or `chatgpt-4o` also receive no
reasoning setting, because those models reject reasoning parameters.

A tool result that omits `content` is sent as an empty function output.

A `speed` value of `fast` is sent as `service_tier: "priority"`. Other `speed`
values are dropped.

When `output_config.effort` is omitted, a `thinking` budget maps to these
OpenAI effort buckets.

| `thinking.budget_tokens` | OpenAI effort |
|--------------------------|---------------|
| `0` through `2047` | `low` |
| `2048` through `4095` | `medium` |
| `4096` through `8191` | `high` |
| `8192` through `16383` | `xhigh` |
| `16384` or higher | `max` |

The following Messages features are dropped from the converted request, with no
error and no warning to the client. When debug logging is enabled, the debug log
records omitted request paths under
`messages request fields not sent to responses`.

- Thinking and redacted-thinking history, so the model loses its prior
  reasoning on each turn
- The `stop_sequences` and `top_k` fields, so a request that relies on a stop
  sequence to end generation behaves differently
- Citations on text blocks in the message history. The text itself is kept.
- Document, search-result, and server-tool content blocks, and content blocks
  of a type that agentgateway does not recognize
- Server tools, such as web search, in the `tools` list

In the reply, the reasoning output of the model is dropped, so the reply has no
`thinking` block. When debug logging is enabled, debug logs record omitted paths
for buffered Responses replies under
`responses reply fields not sent to messages`. A buffered reply keeps each URL
citation as a
`web_search_result_location` citation with the source `url` and `title`. The
`cited_text` and `encrypted_index` fields are empty strings, because the
Responses format does not return them. File citations and `logprobs` are
dropped. A streamed reply has no citations.

### OpenAI Responses to the Completions format {#openai-responses-to-completions}

When a provider declares `Completions` and omits `Responses`, agentgateway
converts an OpenAI Responses request to Chat Completions. The conversion sends
user message media as Chat Completions content parts.

If the Responses request does not have function tools after conversion, including
when it has an empty `tools` list, the converted request omits `tools`,
`tool_choice`, and `parallel_tool_calls`.

{{< reuse "agw-docs/snippets/responses-to-completions-request.md" >}}

| Responses input | Chat Completions output |
|-----------------|-------------------------|
| `input_image` with `image_url` | `image_url` part. The conversion keeps `detail` and `prompt_cache_breakpoint`. |
| `input_file` with `file_data`, `file_id`, or a data URL in `file_url` | `file` part. The conversion keeps `filename` and `prompt_cache_breakpoint`. |

The conversion rejects the following inputs.

- An `input_image` without `image_url`, such as an image that sets only `file_id`
- An `input_file` that has no `file_data`, no `file_id`, and no data URL in
  `file_url`. A remote URL in `file_url` is not fetched.
- An image or file in a system, developer, or assistant message

If the upstream is the OpenAI Chat Completions API, a user message that has both
a file part and an image with a `prompt_cache_breakpoint` is rejected by OpenAI.

The built-in Gemini and Vertex AI providers also convert Responses requests, with
different file rules. For details, see
[Gemini]({{< link-hextra path="/integrations/llm/providers/gemini/#responses-images-files" >}})
and [Vertex AI]({{< link-hextra path="/integrations/llm/providers/vertex/#responses-images-files" >}}).

{{< reuse "agw-docs/snippets/completions-to-responses-reply.md" >}}

### OpenAI stored state {#openai-stored-state}

{{< reuse "agw-docs/snippets/responses-stored-state.md" >}}

A `function_call_output` item without a `call_id` is sent as a user message, not
as a tool result.

### OpenAI chat completions to the Responses format {#openai-chat-completions-to-responses}

When the selected provider format is `Responses`, the conversion maps an OpenAI
chat completions request to Responses. A Chat Completions request reaches a
`Responses` provider only when no higher-priority format in the
[preferred format table](#supported-formats) is available.

{{< reuse "agw-docs/snippets/completions-to-responses-provider.md" >}}

### OpenAI Responses to the Messages format {#openai-responses-to-messages}

When a provider declares `Messages` and omits `Responses` and `Completions`,
agentgateway converts an OpenAI Responses request to Messages.

{{< reuse "agw-docs/snippets/responses-to-messages-request.md" >}}

### Reasoning carryover between formats

Extended-thinking history is carried between the `Messages` and `Completions`
formats in both directions, so a thinking session on a converted route keeps its
prior reasoning from one turn to the next. Self-hosted engines such as
[vLLM]({{< link-hextra path="/integrations/llm/providers/vllm/" >}}) report
reasoning as `reasoning_content` and accept it back on an assistant message,
which is what makes the carryover possible.

For an Anthropic messages client that reaches a `Completions` provider, an
assistant `thinking` block in the message history is sent as
`reasoning_content`, and the `reasoning_content` in a response becomes a
`thinking` block ahead of the text block. In a stream, the thinking block opens
with `thinking_delta` events, adds a `signature_delta` when the engine sends a
signature, and stops before the text or tool-use block that follows.

For an OpenAI chat completions client that reaches a `Messages` provider, an
assistant message that carries `reasoning_content` together with a non-empty
`reasoning_signature` is replayed as a signed `thinking` block ahead of its text
and tool calls. The signature of a response thinking block is forwarded back as
`reasoning_signature`.

The following cases do not round-trip.

| Case | What happens |
|------|--------------|
| An unsigned `reasoning_content`, sent to a `Messages` provider | Left out, because the provider rejects a thinking block that has no signature. |
| A turn with more than one signed thinking block, sent to a `Completions` provider | The thinking text is joined into a single `reasoning_content`, but no `reasoning_signature` is sent. The signature is carried only when the turn has exactly one signed block. |
| A `redacted_thinking` block, sent to a `Completions` provider | Dropped, because it holds nothing that an OpenAI-compatible engine can replay. |
| An Anthropic messages request that takes the Responses conversion instead | The thinking history is dropped from the converted request, with no error and no warning, so the model loses its prior reasoning. See [Anthropic messages to the Responses format](#anthropic-messages-to-the-responses-format). |

### OpenAI chat completions to the Messages format {#openai-chat-completions-to-messages}

When a provider declares `Messages` and omits `Completions`, agentgateway converts
an OpenAI chat completions request to Messages.

{{< reuse "agw-docs/snippets/completions-to-messages-request.md" >}}

### Inline file parts {#inline-file-parts}

For an OpenAI chat completions client that reaches a `Messages` provider, an
inline `file` content part in a user message becomes a Messages `document`
block. Set `file.file_data` to a base64 `data:` URI, such as
`data:application/pdf;base64,<base64>`. The file can be a PDF or a UTF-8 text file.
Any other file type returns an error. The document title comes from
`file.filename`. A `prompt_cache_breakpoint` on the file part becomes an
ephemeral `cache_control` breakpoint on the document block.

The conversion rejects a `file_id`, raw base64 string, remote URL, or file part
with no content. Those forms have no inline content to send to the Messages
provider.

### Tool calls sent to a Messages provider {#tool-calls-to-messages}

When an OpenAI chat completions request is converted to the Messages format, the
conversion changes tools as follows.

{{< reuse "agw-docs/snippets/completions-to-messages-tools.md" >}}

### Anthropic messages to the Completions format

Agentgateway converts an Anthropic messages request to Chat Completions only when
the provider declares `Completions` and omits `Responses`. This conversion
preserves reasoning history and handles the following fields.

| Field | What happens |
|-------|--------------|
| `output_config.effort` | Sent as `reasoning_effort`, even when the request omits `thinking`. Without `output_config.effort`, the effort comes from the `thinking` budget, using the same OpenAI effort buckets as the Responses conversion. A request that sets `thinking.type` to `disabled` sends no `reasoning_effort`. An adaptive `thinking` request without an effort sends `reasoning_effort: "high"`. Some models get a different reasoning effort, as described after this table. |
| `tools[].strict` | Kept as set. A tool that omits `strict` is sent without it. |
| `tool_result.content` | A tool result that omits `content` is sent as an empty tool message. |
| `tool_choice` | Sent only when the value can require a tool. If no tools remain after conversion, `auto` and `none` are dropped, and `disable_parallel_tool_use` is dropped. A required or named tool choice is still sent, so the provider reports the missing tool. If the choice names only a server tool that Chat Completions cannot send, the request fails before it reaches the provider. |
| `speed` | `fast` is sent as `service_tier: "priority"`. Other values are dropped. |
| `stop_sequences` | Sent as `stop`. When the reply has `finish_reason: "stop"` and a string in the vLLM `stop_reason` field or the SGLang `matched_stop` field, the Messages reply has `stop_reason: "stop_sequence"` and that string in `stop_sequence`. A numeric stop-token ID is ignored, so a natural end of turn still returns `stop_reason: "end_turn"`. |

The OpenAI Chat Completions API rejects function tools with a reasoning effort other than `none` for some reasoning models. When the model name starts with `gpt-` and its version is `5.3` or later, such as `gpt-5.3` or `gpt-6`, a request with tools is sent with `reasoning_effort: "none"`. Any thinking that the client asked for through `thinking` or `output_config.effort` is dropped. If a model does not support the `none` effort, declare the `Responses` format instead.

Older OpenAI chat models whose IDs start with `gpt-3.5`, `gpt-4`, or
`chatgpt-4o` reject reasoning effort. When an Anthropic messages client sends a
request to one of those models through a `Completions` provider, the request is
sent without `reasoning_effort`, and any thinking that the client asked for is
dropped. Every other model receives the reasoning effort that the client asked
for, if any.

In both conversions, these prefixes are matched against the model name that is
sent to the provider. A model name with a vendor prefix, such as `openai/gpt-4o`,
does not match, so the reasoning effort is still sent.

## Set the provider identity {#provider-override}

A custom provider reports itself as `custom` in cost lookups and telemetry, because agentgateway has no first-class provider type to name it by. Every custom provider therefore shares one identity, which makes per-provider cost and usage impossible to separate.

Set `custom.providerOverride` to the identity that you want agentgateway to use instead. The following {{< reuse "agw-docs/snippets/backend.md" >}} routes to a self-hosted Llama model and reports it as `vllm` rather than as `custom`.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: self-hosted-llama
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  ai:
    provider:
      custom:
        providerOverride: vllm
        model: llama3.2
        formats:
        - type: Completions
      host: llama.{{< reuse "agw-docs/snippets/namespace.md" >}}.svc.cluster.local
      port: 8000
```

The value changes two things.

| Consumer | Effect |
| -- | -- |
| Model cost catalog | Agentgateway looks up the model price under this provider name. Without a match in the catalog, the request is not priced, and `llm.cost` stays unset. |
| Telemetry | The `gen_ai.provider.name` attribute on metrics, spans, and access logs carries this value rather than `custom`. |

Set the field on the {{< reuse "agw-docs/snippets/backend.md" >}}, in `spec.ai.provider.custom` or `spec.ai.groups[].providers[].custom`, or on an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}. On a model, the field is in `spec.custom`.

> [!NOTE]
> Choose a value that matches the provider name in your [model cost catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}). A value that no catalog entry uses is still reported in telemetry, but no cost is calculated for the request.

## Route to a host and port

Use `host` and `port` when the LLM provider is reachable by DNS name or IP
address. The following example declares that the provider supports both OpenAI
chat completions and Anthropic messages.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: ollama-custom
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  ai:
    provider:
      custom:
        model: llama3.2
        formats:
        - type: Completions
          path: /v1/chat/completions
        - type: Messages
          path: /v1/messages
      host: ollama.{{< reuse "agw-docs/snippets/namespace.md" >}}.svc.cluster.local
      port: 11434
```

## Route to a Service

Use a Service `backendRef` when the LLM provider runs behind a Kubernetes
Service in the same namespace as the {{< reuse "agw-docs/snippets/backend.md" >}}.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: local-llm
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  ai:
    provider:
      custom:
        backendRef:
          name: llm-service
          port: 8080
        model: llama3
        formats:
        - type: Completions
```

## Route to an InferencePool

Use an InferencePool `backendRef` when you want the Endpoint Picker Extension
(EPP) to select a model server, but you also want agentgateway to run the LLM
request and response pipeline.

With this flow, the route points to the {{< reuse "agw-docs/snippets/backend.md" >}},
and the custom provider points to the InferencePool.

```mermaid
graph LR
    Client --> Gateway
    Gateway --> HTTPRoute
    HTTPRoute --> AgentgatewayBackend
    AgentgatewayBackend --> InferencePool
    InferencePool --> ModelServer["model server"]
```

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: qwen-inferencepool
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  ai:
    provider:
      custom:
        backendRef:
          group: inference.networking.k8s.io
          kind: InferencePool
          name: vllm-qwen25-15b-instruct
        model: Qwen/Qwen2.5-1.5B-Instruct
        formats:
        - type: Completions
          path: /v1/chat/completions
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: qwen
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
    backendRefs:
    - group: {{< reuse "agw-docs/snippets/group.md" >}}
      kind: {{< reuse "agw-docs/snippets/backend.md" >}}
      name: qwen-inferencepool
```

> [!NOTE]
> Most users can keep the default llm-d Router OpenAI parser and send
> OpenAI-compatible requests, such as `/v1/chat/completions`. If clients send a
> different request format, configure the llm-d Router EPP parser, such as
> `router.epp.parser`, for that client-facing format. For parser options, see the
> [llm-d Router parser docs](https://github.com/llm-d/llm-d-router/blob/main/pkg/epp/framework/plugins/requesthandling/parsers/README.md).

## Limitations

- Custom providers cannot target another {{< reuse "agw-docs/snippets/backend.md" >}}.
- Custom provider `backendRef` can target only namespace-local Services and
  InferencePools.
- Custom providers do not add arbitrary gRPC provider support.
- Do not combine provider-level `path` or `pathPrefix` with `formats[].path`.
  Use one path configuration style per provider.
- The `Detect` and `Passthrough` route modes are not custom provider formats.
  Use provider routes when you need those modes for a request path.
