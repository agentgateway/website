## Core HTTP attributes

{{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
| Attribute | Description |
|-----------|-------------|
| `gateway` | Gateway name |
| `listener` | Listener name |
| `route` | Route name |
| `endpoint` | Backend endpoint address |
| `protocol` | Backend protocol (for example, `llm`, `mcp`, `http`) |
| `http.method` | HTTP request method |
| `http.host` | Request host |
| `http.path` | Request path, including the query string |
| `http.status` | Response status code |
| `http.version` | HTTP version, such as `HTTP/1.1` |
| `src.addr` | Client source address and port |
| `url.scheme` | Request scheme, such as `http` or `https` |
| `network.protocol.version` | HTTP protocol version, such as `1.1` or `2` |
| `trace.id` | Trace ID of the outgoing span |
| `span.id` | Span ID of the outgoing span |
| `duration` | Request duration |
{{% /version %}}
{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
The request span uses the [OpenTelemetry semantic convention names](https://opentelemetry.io/docs/specs/semconv/http/http-spans/) for HTTP attributes. Stdout access logs keep the earlier `http.method`, `http.host`, `http.path`, `http.version`, `http.status`, and `src.addr` names, and so do the child spans for outbound calls, such as [policy call child spans](#policy-child-spans). To remove a request span attribute, use the name in this table, such as `client.address`.

| Attribute | Description |
|-----------|-------------|
| `gateway` | Gateway name |
| `listener` | Listener name |
| `route` | Route name |
| `endpoint` | Backend endpoint address |
| `protocol` | Backend protocol (for example, `llm`, `mcp`, `http`) |
| `http.request.method` | HTTP request method |
| `server.address` | Request host |
| `server.port` | Request port. Set only when the request authority includes a port. |
| `url.scheme` | Request scheme, such as `http` or `https` |
| `url.path` | Request path, without the query string |
| `url.query` | Query string. Set only when the request has one. |
| `http.response.status_code` | Response status code |
| `network.protocol.version` | HTTP protocol version, such as `1.1` or `2` |
| `client.address` | Client IP address |
| `trace.id` | Trace ID of the outgoing span |
| `span.id` | Span ID of the outgoing span |
| `duration` | Request duration |
{{% /version %}}

## Conditional attributes

These attributes are only present when the relevant feature or traffic type is active.

| Attribute | When present | Description |
|-----------|-------------|-------------|
| `grpc.status` | gRPC traffic | gRPC status code from the response |
| `tls.sni` | TLS connections without an HTTP `Host` header | TLS SNI value from the connection |
| `src.identity` | mTLS traffic | Client certificate identity |
| `jwt.sub` | JWT authentication | The `sub` claim from the JWT token |
| `route_rule` | Route has a named rule | Rule name within the matched route |
| `error` | Proxy errors | Proxy error message |
| `reason` | Non-upstream proxy responses | Response reason (for example, rate-limited or auth-rejected) |
| `retry.attempt` | When a retry occurred | Retry attempt number |
| `inferencepool.selected_endpoint` |  | Endpoint selected from an InferencePool. |{{< version exclude-if="1.0.x,1.1.x,1.2.x,2.3.x" >}}
| `connection.id` | Debug logging is enabled for the `request` target. | Internal connection identifier. |
| `request.id` | Debug logging is enabled for the `request` target. | Internal request identifier. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2026.7.1,2.3.x" >}}
| `error.type` |  | Proxy response reason for proxy errors, or HTTP 5xx status code. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2026.7.1,2.3.x" >}}
| `agentgateway.group` |  | Result of the `standardAttributes.group` CEL expression, defaulting to API key group or first JWT group. |
| `agentgateway.session` |  |  |
| `agentgateway.user` |  | Result of the `standardAttributes.user` CEL expression, defaulting to JWT, API key, basic auth, or source identity fields. |{{< /version >}}

## Generative AI attributes (LLM)

These attributes follow the [OTel semantic conventions for generative AI spans](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-spans/).

| Attribute | Description |
|-----------|-------------|
| `gen_ai.operation.name` | Operation type, such as `chat` or `embeddings` |
| `gen_ai.provider.name` | LLM provider (for example, `openai`) |
| `gen_ai.request.model` | Requested model |
| `gen_ai.response.model` | Model that served the response |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
| `gen_ai.response.id` | Provider response ID |
| `gen_ai.response.finish_reasons` | Provider finish reasons, one per returned choice |{{< /version >}}
| `gen_ai.usage.input_tokens` | Input token count |
| `gen_ai.usage.output_tokens` | Output token count |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
| `gen_ai.usage.audio_seconds` | Audio duration in seconds for transcription and translation requests |{{< /version >}}
| `gen_ai.embeddings.dimension.count` | Requested embedding dimensions count. |
| `gen_ai.request.encoding_formats` | Requested embedding encoding format as a one-item array, such as `["float"]`. |
| `gen_ai.request.frequency_penalty` | Requested frequency penalty. |
| `gen_ai.request.max_tokens` | Requested maximum output token count. |
| `gen_ai.request.presence_penalty` | Requested presence penalty. |
| `gen_ai.request.seed` | Requested seed. |
| `gen_ai.request.temperature` | Requested temperature. |
| `gen_ai.request.top_p` | Requested top-p value. |{{< version exclude-if="1.0.x" >}}
| `gen_ai.usage.cache_creation.input_tokens` | Provider-reported input tokens written to the prompt cache. |
| `gen_ai.usage.cache_read.input_tokens` | Provider-reported input tokens read from the prompt cache. |
| `gen_ai.usage.output_audio_tokens` | Provider-reported output audio token count. |
| `gen_ai.usage.output_image_tokens` | Provider-reported output image token count. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,2.3.x" >}}
| `agw.ai.usage.cost.cache_read` | Estimated cost for cache-read input tokens. |
| `agw.ai.usage.cost.cache_write` | Estimated cost for cache-write input tokens. |
| `agw.ai.usage.cost.input` | Estimated cost for non-cache text input tokens. |
| `agw.ai.usage.cost.input_audio` | Estimated cost for input audio tokens. |
| `agw.ai.usage.cost.output` | Estimated cost for non-reasoning text output tokens. |
| `agw.ai.usage.cost.output_audio` | Estimated cost for output audio tokens. |
| `agw.ai.usage.cost.reasoning` | Estimated cost for reasoning tokens. |
| `agw.ai.usage.cost.total` | Total estimated request cost. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,2026.7.1,2.3.x" >}}
| `agw.ai.guardrails` | Minimal JSON records for evaluated guardrails. |
| `agw.ai.time_per_output_token` | Seconds from the first output token to response end, divided by output token count. |
| `agw.ai.time_to_first_token` | Seconds from request start to the first output token. |
| `gen_ai.usage.input_audio_tokens` | Provider-reported input audio token count. |
| `gen_ai.usage.reasoning_tokens` | Provider-reported reasoning token count. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2026.7.1,2.3.x" >}}
| `agw.ai.usage.cost.pages` | Estimated cost for billed pages. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2026.7.1,2.3.x" >}}
| `agw.ai.original_model` | Client-requested model before model routing rewrote it. |
| `agw.ai.usage.cost.audio_duration` | Estimated cost for billed audio duration. |
| `agw.ai.usage.cost.cache_write_details.12h` | Estimated cost for cache-write input tokens with a 12h TTL. |
| `agw.ai.usage.cost.cache_write_details.1h` | Estimated cost for cache-write input tokens with a 1h TTL. |{{< /version >}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
LLM requests that model routing serves also carry the `agw.ai.original_model` attribute. Model routing serves {{< conditional-text include-if="kubernetes" >}}`{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` resources{{< /conditional-text >}}{{< conditional-text include-if="standalone" >}}the `llm.models` configuration, including virtual models{{< /conditional-text >}}. The attribute records the model name that the client sent, and `gen_ai.request.model` records the model that reaches the provider after routing. Use the two values together to see which target served a request for a virtual model. Access logs carry the same attribute, including for requests that fail routing, such as a request for a model that does not exist.
{{% /version %}}

{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" %}}
### Operation names {#operation-names}

The route type determines the `gen_ai.operation.name` attribute. For `detect` routes, the request path determines it instead. Access logs, the `gen_ai_operation_name` metric label, and the request log database use the same values.

| Value | Route type | Request path on a `detect` route |
|-------|------------|----------------------------------|
| `chat` | OpenAI Chat Completions, OpenAI Responses, and Anthropic Messages | `/v1/chat/completions`, `/v1/responses`, or `/v1/messages` |
| `generate_content` | Gemini `generateContent` and `streamGenerateContent` | A Gemini or Vertex AI `:generateContent` or `:streamGenerateContent` path |
| `embeddings` | OpenAI Embeddings | `/v1/embeddings` |
| `rerank` | Rerank | `/v1/rerank` or `/v2/rerank` |
| `realtime` | OpenAI Realtime | None |
| `decisions` | Decisions and SystemOne | `/v1/decisions` or `/v1/systemone` |
| `count_tokens` | Anthropic and Gemini token count | `/v1/messages/count_tokens`, or a Gemini or Vertex AI `:countTokens` path |
| `image_generation` | None | `/v1/images/generations`, `/v1/images/edits`, or `/v1/images/variations` |
| `ocr` | None | `/v1/ocr` |
| `transcription` | None | `/v1/audio/transcriptions` or `/v1/audio/translations` |
| `speech` | None | `/v1/audio/speech` |
| `compaction` | None | `/v1/responses/compact` |
| `unknown` | None | Any other path |

Passthrough routes omit `gen_ai.operation.name`.
{{% /version %}}

## MCP attributes

| Attribute | Description |
|-----------|-------------|
| `mcp.method.name` | MCP method (for example, `tools/call`) |
| `mcp.target` | Name of the MCP server |
| `mcp.session.id` | MCP session identifier |
| `mcp.resource.type` | Type of the resource accessed |
| `mcp.resource.uri` | URI of the resource accessed |
| `gen_ai.tool.name` | Name of the tool called (tool calls only) |
| `mcp.error.code` | Error code if the request failed |
| `mcp.error.message` | Error message if the request failed |{{< version exclude-if="1.0.x,1.1.x,2.3.x" >}}
| `gen_ai.prompt.name` | MCP prompt resource name. |{{< /version >}}

## A2A attributes {#a2a-attributes}

| Attribute | Description |
|-----------|-------------|
| `a2a.method` | JSON-RPC method from the A2A request body, such as `message/send`. |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,2.3.x" >}}
| `a2a.response.error_code` | JSON-RPC error code from the A2A response. |
| `a2a.response.outcome` | Whether the A2A response had an error, a result, or neither, such as `success`, `error`, or `unknown`. |
| `a2a.result.kind` | A2A response result kind, such as `task` or `message`. |
| `a2a.task.state` | Task status state from the A2A response result. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,2026.7.1,2.3.x" >}}
| `a2a.context.id` | Context ID from the A2A response result. |{{< /version >}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,2026.7.1,2.3.x" %}}
## Substrate attributes {#substrate-attributes}

| Attribute | Description |
|-----------|-------------|
| `ate.atespace` | Actor atespace for the request. |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2026.7.1,2.3.x" >}}
| `ate.actor.name` | Actor name for the request. |
| `ate.actor.uid` | Actor UID for the request. |
| `ate.router.resume` | Actor resume disposition, such as `none`, `joined`, or `triggered`. |
| `ate.router.route.duration` | Actor routing duration in seconds. |{{< /version >}}
{{% /version %}}

## Policy call child spans {#policy-child-spans}

When agentgateway makes outbound calls to policy services, such as external authorization (ext_authz), rate limiting, guardrails, or OAuth token exchange, each call appears as a child span that is nested under the parent request span.

Each policy child span includes the following attributes:

| Attribute | Description |
|-----------|-------------|
| `agentgateway.outbound.kind` | Always `Policy` for policy call spans. |
| `agentgateway.outbound.subtype` | Policy type: `ext_authz`, `ext_proc`, `guardrail`, `rate_limit`, or `oidc`. |
| `http.method` | HTTP method of the outbound call. Always `POST` for gRPC policy calls. |
| `http.host` | Hostname of the policy service. |
| `http.path` | gRPC method path for the policy call. |
| `http.status` | HTTP response status code. Set on success. |
| `error.type` | Error type string. Set on failure, along with the span error status. |

> [!NOTE]
> The `filter`, `attributes`, and `remove` settings behave differently for policy child spans than for the parent request span:
> - **`filter`**: Applies to the entire trace. If the filter drops the parent span, all policy child spans are dropped with it. You cannot selectively filter individual policy spans.
> - **`attributes`**: Added only to the parent request span. Policy child spans have a fixed attribute set and are not affected by your `attributes` config.
> - **`remove`**: Removes attributes only from the parent request span. The fixed attributes on policy child spans cannot be removed.
