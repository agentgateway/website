---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway standalone release.
---

Review the release notes for agentgateway standalone.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## 🔥 Breaking changes {#v19-breaking-changes}

### Generated TLS certificates use P-384 by default {#v19-generated-tls-certificates-use-p-384-by-default}

Generated certificate authority (CA) certificate signing requests (CSRs) and dynamic CA leaf certificates now use the `P384` elliptic curve when `config.eccCurve` is unset. To keep the previous `P256` curve for man-in-the-middle (MITM) and Istio mutual TLS (mTLS) certificates, set `config.eccCurve: P256`.

### Guardrail calls treat non-2xx webhook and OpenAI Moderation responses as provider errors, so `failureMode` controls whether traffic is rejected or allowed through. {#v19-guardrail-calls-treat-non-2xx-webhook-and-openai-moderation-responses-as-provider-errors-so-failuremode-controls-whether-traffic-is-rejected-or-allowed-through}

### The effective config API endpoint is removed {#v19-the-effective-config-api-endpoint-is-removed}

The standalone `/api/config/effective` endpoint was removed. Use the config resource API for resource reads and the runtime inspection guide for loaded runtime state. The standalone UI can now use runtime hints from agentgateway to prefill model setup, such as provider API key environment variables, AWS credentials and region, and Google Cloud project and region.

### `isGlobalUnicast()` returns `true` for private IPv6 addresses {#v19-isglobalunicast-returns-true-for-private-ipv6-addresses}

The `isGlobalUnicast()` CEL function now returns `true` for IPv6 unique local addresses (`fc00::/7`). Previously, the function returned `false`. Authorization rules that use this function to block private IPv6 clients now allow those clients. Before you upgrade, change these rules to check the private ranges instead, such as `cidr("fc00::/7").containsIP(source.address)`. The result for private IPv4 addresses is still `true`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

### Error status is not a verdict {#v19-error-status-is-not-a-verdict}

Guardrail calls treat non-2xx webhook and OpenAI Moderation responses as provider errors, so `failureMode` controls whether traffic is rejected or allowed through.


## ⚠️ Removed {#v19-removed}

### Legacy LLM `ai` backends are discouraged {#v19-legacy-llm-ai-backends-are-discouraged}

Use `llm.models` for new standalone LLM provider configurations. Routing-based `ai` backends remain available for configurations that need HTTP routing behavior that the `llm` section cannot express. For more information, see [Routing-based configuration for LLMs]({{< link-hextra path="/documentation/llm/configuration-modes/" >}}).

## 🌟 New features {#v19-new-features}

### Operations {#v19-operations}

- **`agctl standalone apply` preserves exported resource fields**: `agctl standalone apply` now preserves supported top-level resource fields from `get -o yaml --no-metadata` exports, and the config resource API rejects unsupported top-level fields in write requests instead of ignoring them. For more information, see [Update a resource]({{< link-hextra path="/documentation/operations/config-resources/#update" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4641 -->
- **API keys can be generated on the server**: Standalone config resource API and UI requests can create `llm.apiKey` resources without a `key` or `keyHash`; the response shows the generated key once and stores only the hash. The `agctl standalone keys create` command can attach metadata during creation, and budgets are added through the update workflow. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4558 -->

### LLM {#v19-llm}

- **Azure Content Safety category thresholds**: Set Azure Content Safety `categoryThresholds` to use different severity thresholds for `hate`, `selfHarm`, `sexual`, and `violence` checks. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4600 -->
- **Chat Completions clients can use Responses providers**: OpenAI Chat Completions clients can now use providers and models that expose only the OpenAI Responses API. For more information, see [Chat Completions clients on Responses providers]({{< link-hextra path="/documentation/llm/api-types/responses/#chat-completions-clients-on-responses-providers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5062 -->
- **Cost catalog lookup status in CEL**: CEL expressions can read `llm.costStatus` to check whether the cost catalog lookup was `exact`, `unpriced`, `missing`, or `noCatalog`. Use this field to allow or block LLM requests based on whether catalog price data is available, and check `has(llm.costStatus)` before reading it. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4557 -->
- **Custom providers support audio, image, and OCR formats**: Custom providers can now declare audio, image, and OCR API formats, including transcription, speech, audio translations, image generation, image edits, image variations, and OCR. Use per-format path overrides to route those OpenAI-style paths to providers that expose the same payloads on different endpoints. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4665 -->
- **Databricks is available as a native LLM provider**: Use the `databricks` provider in standalone configuration, or `spec.provider: Databricks` on an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}`, to route LLM traffic to a Databricks workspace. Set `llm.models[].params.databricksWorkspace` or `spec.databricks.workspace` to the workspace host. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4860 -->
- **Databricks models in the catalog**: Databricks models are available in the built-in catalog with Unity AI Gateway model names and Databricks service-tier pricing detection. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4869 -->
- **Gemini and Vertex AI Interactions API requests can route through Detect**: Gemini and Vertex AI Interactions API requests on `/{version}/interactions` and `/{version}/projects/{project}/locations/{location}/interactions` now use the `Detect` route type. The gateway forwards the request and response without format conversion, while still extracting common fields such as model and usage when they are present. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4762 -->
- **Gemini and Vertex AI tool schemas use JSON Schema**: OpenAI-compatible Chat Completions requests to Gemini and Vertex AI now send `tools[].function.parameters` as `parametersJsonSchema`, which preserves JSON Schema keywords such as `$defs`, `$ref`, and `additionalProperties`. `const` becomes a single-value `enum`, and `allOf` is flattened because Gemini accepts but does not enforce those keywords. For more information, see [Gemini structured outputs]({{< link-hextra path="/integrations/llm/providers/gemini/#structured-outputs" >}}) and [Vertex AI structured outputs]({{< link-hextra path="/integrations/llm/providers/vertex/#structured-outputs" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4612 -->
- **Gemini Decisions translation supports history and tool context**: Gemini and SystemOne decision-model requests can include conversation history, function and custom tool calls, `input_json` instructions, and PDF data URLs. For more information, see [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/#requests-to-gemini" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4531 -->
- **Guardrail rejection bodies can use CEL expressions**: Guardrail rejection responses can now set `bodyExpression` to build the response body from the rejected guard in `guardrails[0]`. Use this field when a fixed `body` or `message` cannot include details from the guard provider result. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5112 -->
- **LiteLLM model group aliases import as virtual models**: The LiteLLM importer now maps `router_settings.model_group_alias` entries to agentgateway virtual models when the alias points directly at an imported model group. The importer reports findings for hidden aliases, alias chains, missing targets, and name conflicts; for more information, see [Import model group aliases]({{< link-hextra path="/documentation/configuration/import/#model-group-aliases" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3055 -->
- **LLM API format conversions use the shared intermediate representation**: Responses requests that route to Chat Completions, buffered Chat Completions replies that route back to Responses, and buffered Gemini replies that route back to Chat Completions now use the same intermediate representation as other LLM format conversions. This preserves signed reasoning, Gemini thought signatures, provider token totals, and conversion-specific request fields more consistently across converted routes. For more information, see [Conversion to Chat Completions]({{< link-hextra path="/documentation/llm/api-types/responses/#responses-to-chat-completions" >}}) and [Gemini and Vertex AI converted routes]({{< link-hextra path="/documentation/llm/api-types/completions/#gemini-and-vertex-ai-converted-routes" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4810 -->
- **Models API returns configured metadata and catalog details**: The `/v1/models` response can now include configured `metadata` for standalone concrete and virtual models. Model entries can also include `max_output_tokens`, supported reasoning efforts, and per-token pricing from the model catalog. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5056 -->
- **Responses streams can serve Anthropic Messages clients**: OpenAI Responses providers can now stream replies to Anthropic Messages clients through the shared conversion path, preserving streamed content part and tool call boundaries. For more information, see [Messages]({{< link-hextra path="/documentation/llm/api-types/messages/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5053 -->
- **Streaming LLM format conversions**: Streaming OpenAI Responses requests can now use Anthropic Messages providers. Converted streaming replies from Chat Completions and Messages providers preserve partial output, usage, namespaced tool calls, and reasoning replay data, and report provider failures with the client API's native error event. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5049 -->

### Legacy AI backends are discouraged for new configurations {#v19-legacy-ai-backends-are-discouraged-for-new-configurations}

Standalone `ai` backend blocks are now discouraged for new LLM configurations. Use `llm.models` so clients can select models by name on shared LLM endpoints.

### Security {#v19-security}

- **Backend TLS prefers post-quantum key exchange by default**: Backend TLS connections now send an `X25519MLKEM768` key share first when the `aws-lc-rs` crypto provider is available, so backends that support ML-KEM negotiate the hybrid group without a custom `keyExchangeGroups` list. In FIPS builds, a backend without ML-KEM uses a HelloRetryRequest before it negotiates P-256. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4670 -->
- **CEL expressions can inspect downstream TLS handshakes**: CEL expressions can now read `source.tls.version`, `source.tls.cipherSuite`, `source.tls.keyExchangeGroup`, `source.tls.offeredCipherSuites`, and `source.tls.offeredKeyExchangeGroups` when agentgateway terminates downstream TLS. Use these fields in authorization, logging, tracing, and metrics to distinguish client TLS versions, accepted cipher suites, and post-quantum key exchange offers. For more information, see [Variables and functions]({{< link-hextra path="/reference/cel/variables/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4785 -->
- **Configure generated certificate keys with P-384**: Standalone deployments can set `config.eccCurve` or `ECC_CURVE` to `P384` to generate P-384 keys for CA-client CSRs and dynamic CA leaf certificates. Kubernetes-mode control planes now generate P-384 keys for self-managed xDS CA and serving certificates. For more information, see [Static configuration]({{< link-hextra path="/documentation/configuration/static-configuration/#generated-key-curve" >}}) and [TLS encryption]({{< link-hextra path="/documentation/install/tls/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4683 -->
- **Federated SPIFFE trust domains**: Configure listener and backend TLS to source identities and trust bundles from the SPIFFE Workload API, including federated trust domains with `additionalTrustDomains`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3325 -->
- **HTTP external authorization metadata can read the authorization response body**: HTTP external authorization metadata expressions can read the authorization service response body, such as `response.body`, without causing the proxied backend response body to be buffered. Use this behavior when you need to copy values from the authorization response into `extauthz` metadata for later policies, logs, or traces. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4646 -->
- **Managed key Secrets mount as files by default**: The standalone chart and Kubernetes deployer now mount the managed session key and OIDC cookie key Secrets as files instead of injecting them through Secret-backed environment variables. Explicit `SESSION_KEY`, `OIDC_COOKIE_SECRET`, `config.session.key`, and `config.oidc.cookieSecret` values still take precedence when you set them. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5006 -->
- **ML-KEM-1024 TLS key exchange**: `MLKEM1024` is now available as an opt-in value for TLS `keyExchangeGroups`. Builds that use the SymCrypt crypto provider reject ML-KEM groups as unsupported instead of falling back to X25519. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4677 -->
- **OAuth client credentials are available for backend authentication**: Use `backendAuth.oauthClientCredentials` in standalone configuration, or `spec.backend.auth.oauthClientCredentials` on an `{{< reuse "agw-docs/snippets/policy.md" >}}`, to get backend tokens with the RFC 6749 client credentials grant. The gateway authenticates as its own OAuth client and does not require an incoming user token. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4861 -->
- **OAuth token exchange endpoint URLs can include their request path.**: For `oauthTokenExchange` and `crossAppAccess`, configure a full token endpoint URL such as `https://auth.example.com/oauth/token`. Do not also set `path` when the endpoint URL includes a path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4671 -->
- **OIDC, jwtSign, and OTLP export controls**: OIDC browser authentication can now send `authorizationParams` and authenticate with `privateKeyJwt`, and backend `jwtSign` can compute claims from CEL expressions. OTLP access log export now includes retry, batch, queue, and concurrency controls. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4748 -->
- **Substrate egress can present a client certificate**: HTTPS egress rules from the Substrate control plane can now set a client certificate for the backend connection. The certificate is either minted by the Substrate actor certificate issuer as an ECDSA P-256 certificate or read from a PEM bundle in a credential provider. When the same rule also mints an actor JWT, the JWT is bound to the certificate through the certificate's SHA-256 digest. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4525 -->

### Traffic management {#v19-traffic-management}

- **Per-key concurrency limits**: Set `concurrencyLimit` policies to bound in-flight requests per CEL key on each proxy instance. Requests over the configured key limit are rejected with `429`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3350 -->
- **UDPRoute support**: UDPRoute resources can route UDP traffic through Gateway listeners with `protocol: UDP`. TCP and UDP listeners can share a port, and the generated Service exposes UDP listener ports with `protocol: UDP`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4758 -->

### MCP {#v19-mcp}

- **Cache MCP list responses from upstream targets**: You can now set `listCache` on MCP targets to cache upstream `tools/list`, `prompts/list`, `resources/list`, `resources/templates/list`, and `skills/list` pages by key and TTL. Gateway policies still run for each request that uses a cached response. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->
- **MCP Client Setup page**: The agentgateway UI now includes **MCP > Client Setup** to generate Streamable HTTP connection settings for MCP clients, including Claude Code, Codex CLI, Cursor, VS Code, Windsurf, OpenCode, Goose, Continue, and MCP Inspector. For more information, see [Generate MCP client settings]({{< link-hextra path="/documentation/setup/ui/#mcp-client-setup" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4773 -->
- **OpenAPI MCP tools can derive names from paths**: OpenAPI MCP targets can load operations that omit `operationId`. When an operation has no `operationId`, the generated tool name is derived from the HTTP method and path, such as `getV1ProductsProductId` for `GET /v1/products/{productId}`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3922 -->

### CLI and UI {#v19-cli-and-ui}

- **Config resource writes can reject stale updates**: Single-resource config resource updates and deletes can use `If-Match` with the listed `revision` to reject stale writes with HTTP `412` instead of overwriting a newer change. For more information, see [Prevent stale writes]({{< link-hextra path="/documentation/operations/config-resources/#prevent-stale-writes" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4664 -->
- **Playground URL overrides and guided Bedrock model setup**: The agentgateway UI now lets you override the LLM gateway base URL and MCP endpoint URL in the playground, and the LLM playground can continue through multiple MCP tool-call rounds. The Add model drawer also guides Bedrock setup through Provider, Connect, and Models steps, including an All models option for `bedrock/*` routing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4772 -->
- **UI copy actions and model pickers are easier to use**: Copy buttons across Client Setup, virtual keys, logs, and raw configuration now share the same feedback and can fall back to selection-based copying when the Clipboard API is unavailable. Long model options wrap in model pickers, so labels and match details remain visible. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4657 -->

### Observability {#v19-observability}

- **Downstream connection gauge**: The data plane metrics now include `agentgateway_downstream_connections_active`, a gauge for currently open downstream connections and UDP sessions. For more information, see [Data plane metrics]({{< link-hextra path="/documentation/observability/metrics/dataplane/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5050 -->
- **Filter the standalone Grafana dashboard by bind and listener**: The standalone Grafana dashboard now includes **Bind** and **Listener** variables, so users can separate ingress and egress traffic when they review HTTP, LLM, and MCP metrics. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4898 -->
- **Migrate telemetry to latest OpenTelemetry attribute names**: Set `config.otelAttributeNames` to `duplicate` to emit both legacy and latest names for request spans, OTLP access logs, and the `otel` stdout access log preset while you migrate dashboards, alerts, and queries. Then set it to `latest` to emit only the latest OpenTelemetry semantic convention names and `agw.*` agentgateway-specific names; `legacy` remains the default. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4823 -->

## 🐛 Fixes {#v19-fixes}

**LLM**

- Adds `llm.requestModel` and `llm.originalModel` to response webhook header expressions on response guardrail calls. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4594 -->
- Anthropic Messages providers now stream converted `/v1/chat/completions` replies as Chat Completions chunks, including final usage, finish reasons, and incomplete-stream errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4958 -->
- API key budget usage follows the server-managed API key ID, so regenerating an API key no longer resets budget usage. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4284 -->
- Azure AI Content Safety guardrails now fail validation when a request guard sets neither `analyzeText` nor `detectJailbreak`, or when a response guard omits `analyzeText` or sets `detectJailbreak`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4803 -->
- Bedrock now filters unsupported `anthropic-beta` values from native Anthropic Messages requests by default. Set `AGENTGATEWAY_BEDROCK_ANTHROPIC_BETA_HEADERS` to replace the allowlist, or include `default` to extend it. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4666 -->
- Bedrock Runtime now returns local estimates for Anthropic token-count requests when Bedrock has no native CountTokens support, and Bedrock Claude requests that turn thinking off are translated for models that require always-on or between-tools thinking. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4311 -->
- Buffered OpenAI Responses requests can now use Anthropic Messages providers, and Bedrock Converse conversions preserve request and reply behavior across Chat Completions, Messages, and Responses traffic. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4812 -->
- CEL expressions that depend on `request.body` now receive the body for path-model LLM requests. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4636 -->
- Chat Completions and Messages conversions now preserve conversation order through the shared request and reply path, map OpenAI `priority`, `fast`, and `ultrafast` tiers to Messages `speed: "fast"`, and drop OpenAI prompt-cache lifetimes that Messages cannot represent. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4704 -->
- Chat Completions custom tool calls now use the `custom` field, as OpenAI sends them, instead of `custom_tool`. Previously, a request or provider reply that carried a custom tool call in the OpenAI format failed to parse. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4687 -->
- Chat Completions request guardrails now inspect OpenAI `prediction.content` as message content, so masking and rejection policies also apply to predicted output. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5033 -->
- Chat Completions requests with function tools to OpenAI GPT model names version `5.3` and later, including GPT-6 series names, now use `reasoning_effort: "none"` so models that require that combination do not reject the request. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4961 -->
- Chat Completions streams from Gemini and Vertex AI providers now send thought, text, and tool-call chunks in order, keep the initial model and service tier on each chunk, and end with one usage chunk before `data: [DONE]` when the provider reports usage. Streams that end without a Gemini finish reason now return an error event. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5054 -->
- Claude on Vertex prompt-cache reads now keep `tools`, `system`, and `messages` as the final request body keys, which avoids cache misses after a successful cache write. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4386 -->
- Claude Opus 5.6 is available in the model catalog, and converted Anthropic replies that stop with `schema_enforcement_failed` now surface an error instead of a successful completion. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5082 -->
- Detect routes that read JSON request bodies replace client model aliases with a configured provider model before request-body policies apply. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4705 -->
- Gemini and Vertex AI requests that include the Google `$alt=json;enum-encoding=int` system parameter keep the `generateContent` route behavior, including prompt guards. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4559 -->
- LLM request conversion now sends buffered Messages and Responses requests to Gemini through native `generateContent`, preserves more tool and cache edge cases, and rejects Responses requests that depend on OpenAI-stored state with instructions to send full history. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4885 -->
- LLM request routing now handles more request shapes consistently. Virtual model routing supports Vertex AI embedding batches through `batchEmbedContents`, multipart requests expose `llm.requestModel` without parsing `llmRequest`, duplicate multipart `model` fields are rejected, and `/v1/completions` detect routes report the `text_completion` operation name. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4613 -->
- Messages clients that route through Chat Completions now preserve empty tool results, refusal text, tool-call stop reasons, and empty replies in the converted Messages shape. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4642 -->
- Native `rawPredict` routes use the model from the request path when the request body also includes a different `model` value. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4857 -->
- OpenAI audio pricing catalog refreshes use the renamed pricing sections and `Details` column, keeping audio model rates current. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4883 -->
- Prompt guard regex rules are shared across requests, so compiled regex caches no longer grow with concurrent requests that use many patterns. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4994 -->
- Responses custom tool-call history sent to Chat Completions providers now pairs each tool output with its matching `call_id`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4643 -->
- Responses streams that are converted from Chat Completions now emit `response.failed` when the upstream stream ends with `finish_reason: "error"`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4789 -->
- Streamed Chat Completions requests to Azure OpenAI record `llm.responseModel`, `llm.responseId`, and `llm.serviceTier` when the stream starts with a prompt-filter chunk. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4661 -->
- Streamed Responses from Gemini now preserve thought signatures on tool-call deltas, so the next turn of a tool loop can include the required signature. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4624 -->
- The playground and generated client setup URLs now include `llm.pathPrefix` when LLM traffic shares the UI gateway, so same-origin URLs include both `ui.basePath` and the LLM prefix. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5031 -->
- Vendor guardrails skip request or response scopes whose collected text is empty or whitespace, so Google Model Armor no longer returns `503` for tool-call responses with blank reasoning content. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4524 -->
- Vertex Anthropic requests keep eight more accepted beta labels, including `thinking-display-updates-2026-08-18`, instead of filtering them from clients such as Claude Code. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4770 -->
- Virtual model targets now stay pinned to the referenced model route, and redirect responses keep the client's original query string instead of upstream-injected values. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4631 -->
- When a Messages client reaches a Chat Completions provider, converted replies omit tool calls whose arguments are not a JSON object, including truncated arguments, while a token-limit stop still reports `stop_reason: "max_tokens"`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4690 -->

**MCP**

- A legacy Server-Sent Events (SSE) MCP target with an invalid URI fails with an unavailable MCP error that names the target. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4711 -->
- In MCP multiplex mode, targets that do not implement `tools/list`, `prompts/list`, `resources/list`, or `resources/templates/list` now contribute an empty page instead of failing the whole list request. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4741 -->
- MCP backend authorization denials return HTTP `403`, unknown tools return JSON-RPC `Invalid params`, and upstream target discovery faults are reported as upstream failures. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4780 -->
- MCP list-change notifications now invalidate cached `tools/list`, `prompts/list`, and `resources/list` responses even when another route to the same backend applies backend authentication, so clients do not keep stale lists. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4970 -->
- MCP requests that repeat `Mcp-Method`, `Mcp-Name`, or `MCP-Protocol-Version` are rejected, and stateful session requests that repeat `Mcp-Session-Id` are rejected before the session is resumed or closed. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4940 -->
- MCP response transformations can read `mcpGuardrails` metadata returned by MCP guardrail processors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4634 -->
- MCP target discovery treats `server/discover` rejections from stdio and SSE targets as unsupported discovery, so modern clients can fall back to `initialize` instead of receiving `503` errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4453 -->
- OpenAPI MCP tool calls omit `null` query values and return upstream `4xx` responses as tool results with `isError: true`, while preserving the response body. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3858 -->
- Retry policies now retry MCP upstream transport failures, so transient connection drops can reach a healthy backend attempt. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4699 -->
- Stateful MCP sessions now return HTTP `404` when their pinned upstream endpoint leaves the Service, so MCP clients start a new session instead of treating the session as an upstream transport failure. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4710 -->
- Stateless MCP `notifications/initialized` requests now return `202 Accepted` without opening upstream connections or forwarding duplicate initialized notifications. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4723 -->
- Well-known OAuth paths that are not served as protected resource metadata, authorization server metadata, or client registration now return `404` before they reach an MCP backend. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4611 -->

**Traffic management**

- `FullDuplexStreamed` external processing now aborts request and response body streams when the processor returns a gRPC error, so clients and upstreams see the truncated transfer. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4900 -->
- A request whose body cannot be read while `request.body` is used before route selection now returns HTTP `400` with `could not read request body` instead of `404 route not found`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4783 -->
- Body decompression yields while decoding, so large compressed bodies do not monopolize the scheduler. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4926 -->
- CEL expressions now support `cel.bind()` and match upstream CEL behavior for more functions, list helpers, numeric comparisons, timestamp and duration bounds, IP and CIDR helpers, and string or bytes literals. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->
- Compressed HTTP request bodies now reject zstd windows larger than 8 MiB and non-standard large Brotli windows before decompression allocates them. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4855 -->
- Dynamic tunnel proxy targets from dynamic backends now enforce the loopback destination block, and bracketed IPv6 backend targets resolve as IP addresses. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4832 -->
- For HTTPS traffic, CEL network authorization policies can now match Server Name Indication by using `destination.hostname`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4660 -->
- Local configuration reloads now keep the OS-assigned listener port for `port: 0` when the bind key and IP address stay the same. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4982 -->
- When HTTP/1 requests are rejected before the body is read, responses linger on close so clients behind reverse proxies receive the rejection instead of a `503`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4667 -->

**Operations**

- Access logs that read `response.body` now record a response body that external processing replaced. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5029 -->
- File-backed config resource list responses now include HTTP and TCP routes without names, using IDs such as `@index:0`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4685 -->
- Hybrid Postgres replicas reconnect and reload configuration after an idle `LISTEN` connection stops responding. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4172 -->
- Idle HTTP connections retain less memory because the per-request proxy future is boxed only for active requests. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5038 -->
- Local file configurations start watching the file before the first load, so edits saved during startup trigger a reload. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4902 -->
- OTLP retry timeouts now apply while the response body is read, so a slow collector response cannot run past the configured deadline. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4972 -->
- Text-format access logs quote and escape values from clients or upstreams when needed, so values such as request paths, token claims, MCP names, and LLM model names cannot add log lines or fields. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4614 -->
- The admin UI loads editor code after the first render, shows model providers and log details consistently, and formats small costs without rounding them to `$0.00`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4765 -->
- The standalone UI home page shows the configured LLM and MCP listener ports, including the `default` gateway port when a surface does not set its own `port`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4668 -->
- The UI resolves LLM and MCP playground endpoints from runtime configuration and keeps readable resource kinds visible when another kind is forbidden. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4635 -->

**Security**

- Agentgateway waypoints now request Istio workload certificates with `SECRET_TTL`, so trust root rotations are picked up on the configured renewal schedule. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4757 -->
- Basic authentication now accepts htpasswd files with CRLF or trailing whitespace, and duplicate user entries use the first matching line. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->
- Basic authentication now ignores htpasswd lines whose first non-whitespace character is `#`, so commenting out an entry revokes that credential. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4997 -->
- CEL expressions in backend authentication, authorization, and LLM routing are now registered before evaluation, so request-derived variables are available consistently. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4852 -->
- HTTP external authorization check requests now include every value of repeated headers, joined with `, `, and join repeated `cookie` headers with `; `. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4854 -->
- JWT authentication uses the supported keys in a JWKS even when the set also contains unsupported keys. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4682 -->
- Mismatched TLS versions and cipher suites now return a configuration error instead of panicking during validation, config reload, or handshake setup. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4794 -->
- OAuth token exchange accepts token endpoint responses that encode `expires_in` as either a JSON number or a numeric string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4998 -->

**Observability**

- Embedding requests emit `gen_ai.request.encoding_formats` as an array, such as `["float"]`, in spans and JSON access logs. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4756 -->

**CEL**

- `form.decode` now groups repeated form keys before building the decoded map, avoiding repeated list copies for inputs with many occurrences of the same key. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4937 -->

**Configuration**

- Unnamed listeners under `binds` now default to `listener-<port>-<idx>` instead of `listener<idx>`, so defaults stay unique across binds in the shared gateway, and configuration load now rejects duplicate listener names within the gateway. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4938 -->
