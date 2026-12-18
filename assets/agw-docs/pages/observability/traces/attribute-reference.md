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
| `route_rule` | Route has a named rule | Rule name within the matched route |{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,2.2.x" >}}
| `error` | Proxy errors | Proxy error message |{{< /version >}}
| `reason` | Non-upstream proxy responses | Response reason (for example, rate-limited or auth-rejected) |
| `retry.attempt` | When a retry occurred | Retry attempt number |
| `inferencepool.selected_endpoint` | Backend is an InferencePool | Endpoint that the inference extension selected from the InferencePool |{{< version exclude-if="1.0.x,1.1.x,1.2.x" >}}
| `connection.id` | Debug logging is enabled for the `request` target | Number that the proxy assigns to the client connection. The proxy prints the same `connection.id` on its own log lines, so you can match the span to them. The count restarts at 1 when the proxy restarts, so the number is unique only within one proxy process. |
| `request.id` | Debug logging is enabled for the `request` target | Number that the proxy assigns to the request. The proxy prints the same `request.id` on its own log lines. Like `connection.id`, the number is unique only within one proxy process. It is not the value of an `x-request-id` header. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
| `error.type` | Proxy errors and 5xx responses | Why the request failed. For a proxy error, the value is the same as `reason`, such as `JwtAuth`, or `_OTHER` if no reason is set. For a 5xx response, the value is the status code, such as `503`. The span status carries the error message. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x" >}}
| `agentgateway.group` | The group expression returns a value | Group of the caller. By default, the API key group or the first JWT group. To change it, set the `standardAttributes.group` CEL expression. |
| `agentgateway.session` | The request belongs to an agent session | Agent session of the request, from the `standardAttributes.session` CEL expression or from well-known agent headers, such as `x-claude-code-session-id` |
| `agentgateway.user` | The user expression returns a value | Caller of the request. By default, the first value that is set of the JWT `email` or `sub` claim, the API key owner or user, the basic auth username, or the client certificate identity. To change it, set the `standardAttributes.user` CEL expression. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x" >}}
| `rpc.system.name` | gRPC traffic with `otelAttributeNames` set to `duplicate` or `latest` | RPC system, set to `grpc` when the response has a gRPC status |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x" >}}
| `agw.connection.id` | `connection.id` |  |
| `agw.endpoint` | `endpoint` | Backend endpoint address |
| `agw.gateway` | `gateway` | Gateway name |
| `agw.inferencepool.selected_endpoint` | `inferencepool.selected_endpoint` |  |
| `agw.jwt.sub` | `jwt.sub` |  |
| `agw.listener` | `listener` | Listener name |
| `agw.protocol` | `protocol` | Backend protocol, such as `llm`, `mcp`, or `http` |
| `agw.reason` | `reason` | Non-upstream response reason |
| `agw.request.id` | `request.id` |  |
| `agw.retry.attempt` | `retry.attempt` |  |
| `agw.route` | `route` | Route name |
| `agw.route_rule` | `route_rule` | Rule name within the matched route |
| `agw.src.identity` | `src.identity` |  |
| `rpc.status_code` | `grpc.status` |  |{{< /version >}}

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
| `gen_ai.embeddings.dimension.count` | Number of embedding dimensions that the request asks for |
| `gen_ai.request.encoding_formats` | Embedding encoding format that the request asks for, as a one-item array, such as `["float"]` |
| `gen_ai.request.frequency_penalty` | Frequency penalty that the request sets |
| `gen_ai.request.max_tokens` | Maximum number of output tokens that the request sets |
| `gen_ai.request.presence_penalty` | Presence penalty that the request sets |
| `gen_ai.request.seed` | Seed that the request sets |
| `gen_ai.request.temperature` | Temperature that the request sets |
| `gen_ai.request.top_p` | Top-p value that the request sets |{{< version exclude-if="1.0.x" >}}
| `gen_ai.usage.cache_creation.input_tokens` | Input tokens that the provider wrote to the prompt cache |
| `gen_ai.usage.cache_read.input_tokens` | Input tokens that the provider read from the prompt cache |
| `gen_ai.usage.output_audio_tokens` | Output audio tokens that the provider reports |
| `gen_ai.usage.output_image_tokens` | Output image tokens that the provider reports |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x" >}}
| `agw.ai.usage.cost.cache_read` | Cost in USD of the input tokens that were read from the prompt cache |
| `agw.ai.usage.cost.cache_write` | Cost in USD of the input tokens that were written to the prompt cache |
| `agw.ai.usage.cost.input` | Cost in USD of the text input tokens that did not use the prompt cache |
| `agw.ai.usage.cost.input_audio` | Cost in USD of the input audio tokens |
| `agw.ai.usage.cost.output` | Cost in USD of the text output tokens, not counting reasoning tokens |
| `agw.ai.usage.cost.output_audio` | Cost in USD of the output audio tokens |
| `agw.ai.usage.cost.reasoning` | Cost in USD of the reasoning tokens |
| `agw.ai.usage.cost.total` | Total cost in USD of the request |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x" >}}
| `agw.ai.guardrails` | Guardrails that ran on the request, as a JSON array. Each entry has the `phase`, `guard`, and `action` of the guardrail, and a `guardrailId` if the guardrail has one. |
| `agw.ai.time_per_output_token` | Average time in seconds to generate each output token: the time from the first output token to the end of the response, divided by the number of output tokens |
| `agw.ai.time_to_first_token` | Time in seconds from the start of the request to the first output token |
| `gen_ai.usage.input_audio_tokens` | Input audio tokens that the provider reports |
| `gen_ai.usage.reasoning_tokens` | Reasoning tokens that the provider reports |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
| `agw.ai.usage.cost.pages` | Cost in USD of the billed pages |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x" >}}
| `agw.ai.original_model` | Model that the client requested, before model routing changed it |
| `agw.ai.usage.cost.audio_duration` | Cost in USD of the billed audio duration |
| `agw.ai.usage.cost.cache_write_details.12h` | Cost in USD of the input tokens that were written to the prompt cache with a 12-hour TTL. Set only when the cost is not zero. |
| `agw.ai.usage.cost.cache_write_details.1h` | Cost in USD of the input tokens that were written to the prompt cache with a 1-hour TTL. Set only when the cost is not zero. |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x" >}}
| `agw.ai.usage.audio_seconds` |  |
| `gen_ai.usage.audio.input_tokens` | Input audio tokens that the provider reports |
| `gen_ai.usage.audio.output_tokens` | Output audio tokens that the provider reports |
| `gen_ai.usage.cache_write.input_tokens` |  |
| `gen_ai.usage.image.output_tokens` | Output image tokens that the provider reports |
| `gen_ai.usage.reasoning.output_tokens` | Reasoning tokens that the provider reports |{{< /version >}}

The `agw.ai.usage.cost.*` attributes are set only when a model cost catalog has prices for the model. For more information, see [Model costs]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}).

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
| `mcp.error.message` | Error message if the request failed |{{< version exclude-if="1.0.x,1.1.x" >}}
| `gen_ai.prompt.name` | Name of the prompt (prompt requests only) |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x" >}}
| `agw.mcp.error.code` |  |
| `agw.mcp.error.message` |  |
| `agw.mcp.resource.type` |  |
| `agw.mcp.target` | Name of the MCP server |{{< /version >}}

## A2A attributes {#a2a-attributes}

These attributes are set on requests to A2A backends.

| Attribute | Description |
|-----------|-------------|
| `a2a.method` | JSON-RPC method of the A2A request, such as `message/send` |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x" >}}
| `a2a.response.error_code` | JSON-RPC error code of the A2A response |
| `a2a.response.outcome` | Outcome of the A2A response: `success` for a result, `error` for an error, or `unknown` when the response has neither |
| `a2a.result.kind` | Kind of result in the A2A response, such as `task` or `message` |
| `a2a.task.state` | State of the task in the A2A response |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x" >}}
| `a2a.context.id` | Context ID in the A2A response |{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x" >}}
| `a2a.method.name` |  |
| `agw.a2a.response.error_code` |  |
| `agw.a2a.response.outcome` |  |
| `agw.a2a.result.kind` |  |
| `gen_ai.conversation.id` |  |{{< /version >}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x" %}}
## Substrate attributes {#substrate-attributes}

These attributes are set on requests that agentgateway routes to Agent Substrate actors.

| Attribute | Description |
|-----------|-------------|
| `ate.atespace` | Substrate atespace of the actor |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
| `ate.actor.name` | Name of the actor |
| `ate.actor.uid` | UID of the actor |
| `ate.router.resume` | Whether the request had to wait for the actor to start: `none` if the actor was already running, `triggered` if this request started the actor, or `joined` if the request waited for a start that another request triggered |
| `ate.router.route.duration` | Time in seconds from receiving the request to resolving the worker endpoint of the actor |{{< /version >}}
{{% /version %}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x" %}}
## Latest attribute names {#latest-attribute-names}

The tables on this page list the default attribute names. To use the [OpenTelemetry semantic convention](https://opentelemetry.io/docs/specs/semconv/) names instead, and the `agw.` prefix for the attributes that have no semantic convention name, set `otelAttributeNames`.

{{< conditional-text include-if="kubernetes" >}}
```yaml
spec:
  rawConfig:
    config:
      otelAttributeNames: latest
```

Set the field in the `rawConfig` section of your {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource.
{{< /conditional-text >}}{{< conditional-text include-if="standalone" >}}
```yaml
config:
  otelAttributeNames: latest
```
{{< /conditional-text >}}

| Value | Attribute names |
|-------|-----------------|
| `legacy` | The default. The names in the other tables on this page. |
| `duplicate` | Each renamed attribute appears under its legacy name and under its latest name. Use this value to move dashboards, alerts, and queries to the latest names before you set `latest`. |
| `latest` | The latest names only. |

The setting applies to the request span, the policy call child spans, OTLP access logs, and the stdout access log with the `otel` preset. It does not change the other stdout access logs or the Prometheus metrics.

With `duplicate` or `latest`, the following values also change:

- `rpc.status_code` is the name of the gRPC status, such as `UNAVAILABLE`, not a number. The request span also gets `rpc.system.name`, set to `grpc`.
- `server.address` takes the place of `tls.sni`.
- With `latest`, the request span does not have `trace.id`, `span.id`, or `duration`, because the span itself has these values.

The following table maps each legacy name to its latest name.

| Legacy name | Latest name |
|-------------|-------------|
| `connection.id` | `agw.connection.id` |
| `endpoint` | `agw.endpoint` |
| `gateway` | `agw.gateway` |
| `inferencepool.selected_endpoint` | `agw.inferencepool.selected_endpoint` |
| `jwt.sub` | `agw.jwt.sub` |
| `listener` | `agw.listener` |
| `protocol` | `agw.protocol` |
| `reason` | `agw.reason` |
| `request.id` | `agw.request.id` |
| `retry.attempt` | `agw.retry.attempt` |
| `route` | `agw.route` |
| `route_rule` | `agw.route_rule` |
| `src.identity` | `agw.src.identity` |
| `grpc.status` | `rpc.status_code` |
| `gen_ai.usage.audio_seconds` | `agw.ai.usage.audio_seconds` |
| `gen_ai.usage.input_audio_tokens` | `gen_ai.usage.audio.input_tokens` |
| `gen_ai.usage.output_audio_tokens` | `gen_ai.usage.audio.output_tokens` |
| `gen_ai.usage.cache_creation.input_tokens` | `gen_ai.usage.cache_write.input_tokens` |
| `gen_ai.usage.output_image_tokens` | `gen_ai.usage.image.output_tokens` |
| `gen_ai.usage.reasoning_tokens` | `gen_ai.usage.reasoning.output_tokens` |
| `mcp.error.code` | `agw.mcp.error.code` |
| `mcp.error.message` | `agw.mcp.error.message` |
| `mcp.resource.type` | `agw.mcp.resource.type` |
| `mcp.target` | `agw.mcp.target` |
| `a2a.method` | `a2a.method.name` |
| `a2a.response.error_code` | `agw.a2a.response.error_code` |
| `a2a.response.outcome` | `agw.a2a.response.outcome` |
| `a2a.result.kind` | `agw.a2a.result.kind` |
| `a2a.context.id` | `gen_ai.conversation.id` |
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
