---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway on Kubernetes release.
---

Review the release notes for agentgateway on Kubernetes.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## 🌟 New features {#v19-new-features}

### Security {#v19-security}

- **Backend TLS prefers post-quantum key exchange by default**: Backend TLS connections now send an `X25519MLKEM768` key share first when the `aws-lc-rs` crypto provider is available, so backends that support ML-KEM negotiate the hybrid group without a custom `keyExchangeGroups` list. In FIPS builds, a backend without ML-KEM uses a HelloRetryRequest before it negotiates P-256. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4670 -->
- **Configure generated certificate keys with P-384**: Standalone deployments can set `config.eccCurve` or `ECC_CURVE` to `P384` to generate P-384 keys for CA-client CSRs and dynamic CA leaf certificates. Kubernetes-mode control planes now generate P-384 keys for self-managed xDS CA and serving certificates. For more information, see [Static configuration]({{< link-hextra path="/documentation/configuration/static-configuration/#generated-key-curve" >}}) and [TLS encryption]({{< link-hextra path="/documentation/install/tls/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4683 -->
- **Federated SPIFFE trust domains**: Configure listener and backend TLS to source identities and trust bundles from the SPIFFE Workload API, including federated trust domains with `additionalTrustDomains`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3325 -->
- **HTTP external authorization metadata can read the authorization response body**: HTTP external authorization metadata expressions can read the authorization service response body, such as `response.body`, without causing the proxied backend response body to be buffered. Use this behavior when you need to copy values from the authorization response into `extauthz` metadata for later policies, logs, or traces. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4646 -->
- **ML-KEM-1024 TLS key exchange**: `MLKEM1024` is now available as an opt-in value for TLS `keyExchangeGroups`. Builds that use the SymCrypt crypto provider reject ML-KEM groups as unsupported instead of falling back to X25519. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4677 -->
- **OAuth token exchange endpoint URLs can include their request path.**: For `oauthTokenExchange` and `crossAppAccess`, configure a full token endpoint URL such as `https://auth.example.com/oauth/token`. Do not also set `path` when the endpoint URL includes a path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4671 -->
- **Substrate egress can present a client certificate**: HTTPS egress rules from the Substrate control plane can now set a client certificate for the backend connection. The certificate is either minted by the Substrate actor certificate issuer as an ECDSA P-256 certificate or read from a PEM bundle in a credential provider. When the same rule also mints an actor JWT, the JWT is bound to the certificate through the certificate's SHA-256 digest. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4525 -->

### Traffic management {#v19-traffic-management}

- **Per-key concurrency limits**: Set `concurrencyLimit` policies to bound in-flight requests per CEL key on each proxy instance. Requests over the configured key limit are rejected with `429`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3350 -->

### LLM {#v19-llm}

- **Azure Content Safety category thresholds**: Set Azure Content Safety `categoryThresholds` to use different severity thresholds for `hate`, `selfHarm`, `sexual`, and `violence` checks. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4600 -->
- **Custom providers support audio, image, and OCR formats**: Custom providers can now declare audio, image, and OCR API formats, including transcription, speech, audio translations, image generation, image edits, image variations, and OCR. Use per-format path overrides to route those OpenAI-style paths to providers that expose the same payloads on different endpoints. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4665 -->
- **Gemini and Vertex AI tool schemas use JSON Schema**: OpenAI-compatible Chat Completions requests to Gemini and Vertex AI now send `tools[].function.parameters` as `parametersJsonSchema`, which preserves JSON Schema keywords such as `$defs`, `$ref`, and `additionalProperties`. `const` becomes a single-value `enum`, and `allOf` is flattened because Gemini accepts but does not enforce those keywords. For more information, see [Gemini structured outputs]({{< link-hextra path="/integrations/llm/providers/gemini/#structured-outputs" >}}) and [Vertex AI structured outputs]({{< link-hextra path="/integrations/llm/providers/vertex/#structured-outputs" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4612 -->
- **Gemini Decisions translation supports history and tool context**: Gemini and SystemOne decision-model requests can include conversation history, function and custom tool calls, `input_json` instructions, and PDF data URLs. For more information, see [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/#requests-to-gemini" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4531 -->
- **Webhook guard policies**: Add guard-level `policies`, such as retry settings, to webhook prompt guards in Kubernetes mode. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4693 -->

### MCP {#v19-mcp}

- **OpenAPI MCP tools can derive names from paths**: OpenAPI MCP targets can load operations that omit `operationId`. When an operation has no `operationId`, the generated tool name is derived from the HTTP method and path, such as `getV1ProductsProductId` for `GET /v1/products/{productId}`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3922 -->

### CLI and UI {#v19-cli-and-ui}

- **UI copy actions and model pickers are easier to use**: Copy buttons across Client Setup, virtual keys, logs, and raw configuration now share the same feedback and can fall back to selection-based copying when the Clipboard API is unavailable. Long model options wrap in model pickers, so labels and match details remain visible. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4657 -->

## 🐛 Fixes {#v19-fixes}

**LLM**

- API key budget usage follows the server-managed API key ID, so regenerating an API key no longer resets budget usage. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4284 -->
- Bedrock now filters unsupported `anthropic-beta` values from native Anthropic Messages requests by default. Set `AGENTGATEWAY_BEDROCK_ANTHROPIC_BETA_HEADERS` to replace the allowlist, or include `default` to extend it. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4666 -->
- Bedrock Runtime now returns local estimates for Anthropic token-count requests when Bedrock has no native CountTokens support, and Bedrock Claude requests that turn thinking off are translated for models that require always-on or between-tools thinking. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4311 -->
- CEL expressions that depend on `request.body` now receive the body for path-model LLM requests. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4636 -->
- Chat Completions custom tool calls now use the `custom` field, as OpenAI sends them, instead of `custom_tool`. Previously, a request or provider reply that carried a custom tool call in the OpenAI format failed to parse. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4687 -->
- Detect routes that read JSON request bodies replace client model aliases with a configured provider model before request-body policies apply. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4705 -->
- Gemini and Vertex AI requests that include the Google `$alt=json;enum-encoding=int` system parameter keep the `generateContent` route behavior, including prompt guards. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4559 -->
- LLM request routing now handles more request shapes consistently. Virtual model routing supports Vertex AI embedding batches through `batchEmbedContents`, multipart requests expose `llm.requestModel` without parsing `llmRequest`, duplicate multipart `model` fields are rejected, and `/v1/completions` detect routes report the `text_completion` operation name. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4613 -->
- Messages clients that route through Chat Completions now preserve empty tool results, refusal text, tool-call stop reasons, and empty replies in the converted Messages shape. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4642 -->
- Responses custom tool-call history sent to Chat Completions providers now pairs each tool output with its matching `call_id`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4643 -->
- Streamed Chat Completions requests to Azure OpenAI record `llm.responseModel`, `llm.responseId`, and `llm.serviceTier` when the stream starts with a prompt-filter chunk. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4661 -->
- Streamed Responses from Gemini now preserve thought signatures on tool-call deltas, so the next turn of a tool loop can include the required signature. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4624 -->
- Vendor guardrails skip request or response scopes whose collected text is empty or whitespace, so Google Model Armor no longer returns `503` for tool-call responses with blank reasoning content. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4524 -->
- Virtual model targets now stay pinned to the referenced model route, and redirect responses keep the client's original query string instead of upstream-injected values. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4631 -->

**MCP**

- A legacy Server-Sent Events (SSE) MCP target with an invalid URI fails with an unavailable MCP error that names the target. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4711 -->
- MCP response transformations can read `mcpGuardrails` metadata returned by MCP guardrail processors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4634 -->
- MCP target discovery treats `server/discover` rejections from stdio and SSE targets as unsupported discovery, so modern clients can fall back to `initialize` instead of receiving `503` errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4453 -->
- OpenAPI MCP tool calls omit `null` query values and return upstream `4xx` responses as tool results with `isError: true`, while preserving the response body. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3858 -->
- Retry policies now retry MCP upstream transport failures, so transient connection drops can reach a healthy backend attempt. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4699 -->
- Stateful MCP sessions now return HTTP `404` when their pinned upstream endpoint leaves the Service, so MCP clients start a new session instead of treating the session as an upstream transport failure. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4710 -->
- Well-known OAuth paths that are not served as protected resource metadata, authorization server metadata, or client registration now return `404` before they reach an MCP backend. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4611 -->

**Traffic management**

- CEL expressions now match upstream CEL behavior for more functions, list helpers, numeric comparisons, timestamp and duration bounds, IP and CIDR helpers, and string or bytes literals. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->
- For HTTPS traffic, CEL network authorization policies can now match Server Name Indication by using `destination.hostname`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4660 -->
- Gateway status now reports `Programmed=False` with reason `DeploymentFailed` and the underlying resource error when a required deployment resource is unavailable. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4494 -->
- When HTTP/1 requests are rejected before the body is read, responses linger on close so clients behind reverse proxies receive the rejection instead of a `503`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4667 -->

**Security**

- JWKS fetches now resolve BackendTLSPolicy `caCertificateRefs` that point to ClusterTrustBundle resources and reject unsupported reference kinds instead of treating them as ConfigMaps. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4656 -->

**Operations**

- Per-Gateway xDS updates now reach only the proxy for the Gateway that owns the changed resource. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4686 -->
- Text-format access logs quote and escape values from clients or upstreams when needed, so values such as request paths, token claims, MCP names, and LLM model names cannot add log lines or fields. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4614 -->
- The UI resolves LLM and MCP playground endpoints from runtime configuration and keeps readable resource kinds visible when another kind is forbidden. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4635 -->
