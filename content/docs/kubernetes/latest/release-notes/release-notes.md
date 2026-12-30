---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway on Kubernetes release.
---

Review the release notes for agentgateway on Kubernetes.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v18-highlights}

Review the following highlights of the agentgateway 1.8 release, then continue to the [breaking changes](#v18-breaking-changes) section.

- **[Native Bedrock endpoints](#v18-bedrock-runtime-uses-native-endpoints-by-default)**: Bedrock Runtime chat requests use each model's native API by default, which avoids format conversion for clients such as Claude Code and Codex.
- **[Preferred endpoints in model discovery](#v18-llm)**: `/v1/models` lists each model's preferred API, so that clients can pick the API that avoids conversion.
- **[Decisions and SystemOne everywhere](#v18-decisions)**: Decisions and SystemOne work with Gemini, Azure OpenAI, and Copilot. CoreWeave and Nebius are new built-in providers.
- **[MCP Skills](#v18-mcp)**: Agents can discover and load skills through the gateway with the MCP Skills extension.
- **[Operations and security](#v18-observability)**: Access logs can record every upstream call, a new policy compresses responses, request paths can be normalized, and backend mTLS certificates can be loaded and hot-reloaded from files.

## 🔥 Breaking changes {#v18-breaking-changes}

Before you upgrade, review the breaking changes. In particular, Bedrock now uses native endpoints by default, which can need an extra IAM permission, and the default user identity now prefers the JWT email.

### Bedrock uses native endpoints by default {#v18-bedrock-runtime-uses-native-endpoints-by-default}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4300 -->

Bedrock Runtime chat requests now go to Bedrock Runtime's native Anthropic Messages and OpenAI Chat Completions and Responses endpoints instead of being translated to Converse. For example, Claude models receive Anthropic Messages requests at `/anthropic/v1/messages`. This avoids format conversion for clients such as Claude Code and Codex. Agentgateway still uses Converse where the native APIs fall short, such as Responses requests to Claude models, or models that have no native API, such as Amazon Nova.

The native endpoints are authorized with the same `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` actions as Converse. However, requests that now go to the native OpenAI Responses endpoint, such as Messages and Responses requests to `openai.*` models, also need `bedrock:InvokeModel` on your account's default Bedrock project, so a role that allows these actions only on model resources might be denied. Native Runtime also rejects some features that Converse accepted: `web_search` tools on Messages requests and `oauth-*` betas are dropped. Features that exist only on Converse, such as per-request metadata for attribution, do not apply to requests that use a native endpoint.

**Actions to take**:

* Before you upgrade, check that the gateway's AWS role allows `bedrock:InvokeModel` on the default project in addition to the models. For more information, see [Responses API](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-responses-api.html) in the AWS documentation.
* To keep the 1.7 behavior, where every Runtime chat request is converted to Converse, set the `AGENTGATEWAY_BEDROCK_RUNTIME_CONVERSE` environment variable to `true` in `spec.env` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource, and attach the resource to your Gateway with `spec.infrastructure.parametersRef`. The proxy pods restart with the new variable. Only the exact value `true` opts out. Other values, such as `1` and `TRUE`, keep the native endpoints.

For more information, see [Bedrock Mantle]({{< link-hextra path="/integrations/llm/providers/bedrock/#bedrock-mantle" >}}).

### The default user prefers the JWT email {#v18-default-user-jwt-email}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4430 -->

When `config.standardAttributes.user` is not set, `agentgateway.user` now resolves to `jwt.email`, then `jwt.sub`, then API key metadata (`agentgateway.dev/owner`, `user`, `owner`). The API key's `name` is no longer used, because it labels the key rather than a user.

This means:

* JWT users are recorded by email instead of `sub`, so request log and analytics history for the same person is split across the upgrade.
* Requests that carry both a JWT and an API key are attributed to the JWT user rather than the key owner.

**Actions to take**: To keep the 1.7 behavior, set `config.standardAttributes.user` in `spec.rawConfig` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource to the previous expression:

```yaml
config:
  standardAttributes:
    user: 'coalesce(apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.name, apiKey.owner, jwt.sub, jwt.email, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)'
```

### Larger request bodies are retried {#v18-retry-body-buffer}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4140 -->

Retries previously applied only to request bodies up to 64 KiB. Bodies up to the request buffer limit, 2 MiB by default or 32 MiB for LLM requests, are now buffered and retried, which increases memory use on routes with retries.

**Actions to take**: To limit memory use, lower `spec.frontend.http.maxBufferSize` in an {{< reuse "agw-docs/snippets/policy.md" >}}. For more information, see [Retries]({{< link-hextra path="/documentation/resiliency/retry/" >}}).

### Invalid backend TLS policies fail closed {#v18-backend-tls-fail-closed}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4198 -->

Requests to a backend with an invalid backend TLS policy, such as a policy with a bad CA certificate or hostname, now fail with HTTP `503`. The proxy reports the error as a warning. Previously, a backend whose policy was never accepted sent requests in plaintext, and a backend whose policy got an invalid update kept the last accepted version. An invalid update to a working policy now also fails closed. For more information, see [BackendTLS]({{< link-hextra path="/documentation/security/backendtls/" >}}).

### Model transformations rewrite the model in provider URL paths {#v18-path-model-transformations}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4188 -->

Model transformations now rewrite the model ID in the request path of Bedrock, Vertex AI, and Gemini requests. Previously, model transformations applied only to the `model` field in the request body. For more information, see [Transform requests]({{< link-hextra path="/documentation/llm/transformations/" >}}).

### Removed {#v18-removed}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4280 -->

- **AgentgatewayModel feature flag**: The controller Helm chart no longer has the `agentgatewayModels.enabled` value, and the controller no longer reads the `AGW_ENABLE_AGENTGATEWAY_MODELS` environment variable. The {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} API is always enabled. If you set `agentgatewayModels.enabled: false`, the API is enabled after you upgrade. Remove the value from your Helm values. Listeners still serve models only when they list `AgentgatewayModel` in `allowedRoutes.kinds`.

### Other behavior changes {#v18-behavior-changes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4250 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4316 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4341 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4226 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4387 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4405 -->

- **Response reasons**: Responses generated by policies are logged with a specific reason, such as `ExtAuth`, `ExtProc`, `Authorization`, `InvalidRequest`, or `ModelRouting`, instead of `DirectResponse`. Update dashboards and alerts that filter on `DirectResponse`. MCP backend external authorization denials also return the authorization service's status and response instead of `500`.
- **Buffer limit errors**: Request and response bodies that exceed a buffer limit now log an error and return a `413` or `502` response with a `request body too large` or `upstream response too large` body.
- **Inference routing in the response phase**: An endpoint picker's immediate response during the response phase is now sent to the client instead of being ignored.
- **Standard attributes**: Standard attributes, such as `agentgateway.user`, are always included in access logs.
- **Webhook guardrail masking**: When a webhook guardrail masks messages and returns the same number of messages with the same roles, the edits are applied in place. Tool calls, images, and `cache_control` markers are kept.
- **gRPC errors**: Local errors such as a missing service or backend are reported to gRPC clients as `UNAVAILABLE` instead of `UNKNOWN`, so that clients can retry.
- **Prompt guard policies**: Prompt guard policies, such as authentication for a vendor guardrail, move from inside each guard to the top level of the prompt guard. The nested fields still work, but are deprecated.
- **Bcrypt cost above `14` is ignored**: Basic authentication ignores htpasswd entries whose bcrypt cost is greater than `14` when it loads credentials, so requests with the credentials of those users now get a `401` response. To restore access, rehash the affected passwords with a cost of `14` or lower.

### Client-supplied metric labels are bounded {#v18-client-supplied-metric-labels-are-bounded}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4530 -->

Metric labels for LLM models and the MCP `method` and `resource` are now bounded. Unrecognized or rejected values are recorded as `_OTHER`. So are new model and resource values after a label reaches 1,000 distinct values.

**Actions to take**: To raise the limit, set the `METRICS_LABEL_VALUE_LIMIT` environment variable on the proxy. For more information, see [Data plane metrics]({{< link-hextra path="/documentation/observability/metrics/dataplane/" >}}).

## 🔒 Security {#v18-security-advisories}

This release fixes the following security advisories:

- **Moderate (4.4):** [AgentgatewayBackend policies allow cross-namespace backends without ReferenceGrant](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-cmpv-28qp-fqjm). Cross-namespace backend references from policies on an {{< reuse "agw-docs/snippets/backend.md" >}} now require a ReferenceGrant, and a missing grant reports `PartiallyValid` without attaching the denied backend target. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4536 -->
- **Moderate (4.3):** [Dynamic backend loopback and link-local restrictions skipped with CONNECT route mode](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-8qfj-9cv9-8898) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4528 -->
- **Moderate (4.2):** [Stateful MCP sessions can retain backend credentials across routes](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-gghm-86rw-mm23) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4532 -->
- **Low (3.1):** [Unbounded Prometheus labels](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-jpww-24cc-55hq) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4530 -->
- **Low:** [h2c upgrade requests can tunnel past route policies with malformed backends](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-865q-jmwq-g7g3) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4533 -->

## 🌟 New features {#v18-new-features}

### LLM APIs and providers {#v18-llm}

- **CoreWeave and Nebius providers**: CoreWeave Serverless Inference and Nebius Token Factory are available as built-in providers, with pricing in the catalog. Set `spec.provider: CoreWeave` or `spec.provider: Nebius` in an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}. For more information, see [CoreWeave Serverless Inference]({{< link-hextra path="/integrations/llm/providers/coreweave/" >}}) and [Nebius Token Factory]({{< link-hextra path="/integrations/llm/providers/nebius/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4463 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4225 -->
- **Copilot embeddings**: `/v1/embeddings` works with Copilot, including clients that send `input` as a single string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4240 -->
- **Preferred endpoints**: `/v1/models` lists `preferred_endpoints` for each model, so that clients can pick the API that avoids conversion. Catalog entries can use `endpoints` to mark non-chat models, such as embedding or image models. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4272 -->

  ```json
  {
    "id": "claude-opus-5-5",
    "owned_by": "aws.bedrock",
    "preferred_endpoints": ["/messages"]
  }
  ```

- **Nested virtual models**: A virtual model can target another virtual model. For more information, see [Virtual models]({{< link-hextra path="/documentation/llm/models/virtual/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4216 -->
- **Failover metadata**: Failover virtual models list their targets' context window, token limits, and modalities in `/v1/models`, like weighted and conditional models. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4313 -->
- **Translation improvements**:
  - Documents, images, and files are converted instead of silently dropped when translating Messages to Responses, Responses to Chat Completions, and Chat Completions or Messages to Bedrock. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4127 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4529 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4199 -->
  - Mid-stream errors from Anthropic reach Chat Completions clients as error chunks instead of a truncated stream. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4270 -->
  - Native Gemini `:streamGenerateContent` requests without `?alt=sse` are supported and receive a JSON array. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4554 -->
  - Structured-output schemas reach Gemini and Vertex AI unchanged as `responseJsonSchema`, so that standard JSON Schema keywords such as `$defs`, `$ref`, and `anyOf` are kept. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4261 -->
  - Gemma 4 and Gemini 4 receive `thinkingLevel` instead of `thinkingBudget`, so `reasoning_effort` no longer returns Google thinking-budget errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4151 -->
  - Claude Code's `advanced-tool-use` beta is mapped to Bedrock's equivalents, and Vertex AI drops `anthropic-beta` values that it does not support. To override the list, set `AGENTGATEWAY_VERTEX_ANTHROPIC_BETA_HEADERS`. For more information, see [Anthropic beta headers]({{< link-hextra path="/integrations/llm/providers/vertex/#anthropic-beta-headers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4420 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4416 -->
  - Anthropic token counting works with Bedrock and with the Vertex AI `count-tokens:rawPredict` path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4555 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4556 -->

### Decisions and SystemOne everywhere {#v18-decisions}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4402 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4277 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4222 -->

In 1.7, agentgateway spoke OpenAI Decisions and TypeSafe SystemOne natively and translated between the two. 1.8 adds Gemini, Azure OpenAI, and GitHub Copilot as backends. Clients keep using whichever API they already speak, and agentgateway translates the request and response, including errors, for the backend that serves the model.

| Backend | Decisions client (`/v1/decisions`) | SystemOne client (`/v1/systemone`) |
| --- | --- | --- |
| OpenAI | Native | Translated |
| TypeSafe | Translated | Native |
| Gemini (new) | Translated | Translated |
| Azure OpenAI (new) | Native | Native (Foundry) |
| GitHub Copilot (new) | Translated | Native |

For more information, see [Supported providers]({{< link-hextra path="/documentation/llm/api-types/decisions/#supported-providers" >}}).

### Model catalog and cost {#v18-catalog}

- **Fast and ultrafast tiers**: Anthropic fast mode and OpenAI ultrafast requests are recorded as the `fast` and `ultrafast` service tiers and priced at their rates. For more information, see [Service tiers]({{< link-hextra path="/documentation/llm/cost-controls/costs/#service-tiers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4363 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4259 -->
- **Dated model names**: Model names with a date suffix, such as `gpt-5.5-2026-10-01`, and bare Vertex AI Claude names are matched to their catalog entries for pricing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4549 -->
- **Original model**: `llm.originalModel` holds the model that the client requested, before any virtual model, alias, or body rewrite. Cost lookup uses the response model, then the request model, then the original model. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4215 -->

### MCP {#v18-mcp}

- **Skills extension**: Agentgateway supports the MCP Skills extension, including across multiplexed targets, so that agents can discover and load skills through the gateway. For more information, see [MCP skills]({{< link-hextra path="/documentation/mcp/spec-compatibility/#skills" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4214 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4490 -->
- **Pre-registered clients with any IdP**: `clientId` works with every MCP authentication provider, including none, so that IdPs without dynamic client registration, such as Auth0 and PingFederate, can be used. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4477 -->
- **Expired subject tokens**: Expired OAuth subject tokens are rejected with `401` before token exchange, including for Cross App Access (ID-JAG), so that clients refresh and retry. Previously, clients got HTTP `500` errors for about 60 seconds after the token expired. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4006 -->
- **Request outcome metrics**: MCP metrics have an `outcome` label (`success`, `tool_error`, `protocol_error`, `gateway_error`, or `unknown`), so that tool failures returned with HTTP `200` can be monitored. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4182 -->
- **Guardrails for tasks**: MCP guardrail request processors cover `tasks/*` methods. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4493 -->

### Traffic management {#v18-traffic-management}

- **Compression**: A new `compression` policy compresses responses with gzip, brotli, deflate, or zstd, and can decompress request bodies before body-aware policies run. For more information, see [Compression]({{< link-hextra path="/documentation/traffic-management/compression/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4178 -->
- **Blocked destinations for Dynamic Forward Proxy**: Set `AGENTGATEWAY_DYNAMIC_BACKEND_BLOCKED_CIDRS` on the proxy to block more CIDR ranges, in addition to the default loopback and link-local ranges. Blocked requests now return `403` instead of `503`. For more information, see [Dynamic Forward Proxy]({{< link-hextra path="/documentation/traffic-management/dfp/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4505 -->
- **Path normalization**: `spec.frontend.http.normalize` on an {{< reuse "agw-docs/snippets/policy.md" >}} normalizes request paths before routing, with `MergeSlash`, `DotSegment`, `DecodeUnreserved`, `RejectEscapedSlash`, and `UnescapeSlash`. For more information, see [Normalize paths before matching]({{< link-hextra path="/documentation/traffic-management/match/path/#normalize-paths" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4253 -->
- **DNS refresh interval**: `config.dns.maxTtl` caps how long a resolved address is used, for upstreams whose addresses change faster than their advertised TTL. For more information, see [Cap the DNS cache time]({{< link-hextra path="/documentation/setup/customize/configs/#dns-max-ttl" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4304 -->

### Observability {#v18-observability}

- **Upstream calls in CEL**: Access logs can read `upstreamCalls`, which records each outbound call, including MCP requests and policy calls such as token exchange, with its target, request headers, status, and duration. For more information, see [Log outbound calls from access logs]({{< link-hextra path="/reference/cel/yaml-and-examples/#log-outbound-calls-from-access-logs" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4044 -->
- **More LLM attributes**: LLM spans include `gen_ai.response.id` and `gen_ai.response.finish_reasons`. CEL adds `llm.responseId`, `llm.finishReasons`, and `llm.params.reasoning_effort`, which normalizes the client's requested effort across OpenAI, Anthropic, and Gemini. For more information, see [Generative AI attributes]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#generative-ai-attributes-llm" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4483 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4186 -->
- **Active request and connection metrics**: `agentgateway_requests_active` and `agentgateway_upstream_connections_active` report in-flight requests and upstream connections per backend. For more information, see [Data plane metrics]({{< link-hextra path="/documentation/observability/metrics/dataplane/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4187 -->
- **OTLP access logs**: OTLP log records include a body, such as `POST /v1/messages 200`, and a timestamp. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4312 -->
- **Model discovery in logs**: Requests to `/v1/models` are recorded with `gen_ai.operation.name: model_discovery`. For more information, see [Operation names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#operation-names" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4500 -->

### Security and identity {#v18-security}

- **mTLS certificates from files**: `mtlsCertificateRef` can point to a certificate, key, and CA on the agentgateway pod instead of a Secret. The files are reloaded when they change. To restrict which files the proxy can read, set `config.fileAccess` in `spec.rawConfig` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource. `/dev`, `/proc`, and `/sys` are denied by default. For more information, see [Client certificate from files]({{< link-hextra path="/documentation/security/backendtls/#client-cert-files" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3872 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4431 -->

  ```yaml
  mtlsCertificateRef:
  - kind: File
    file:
      cert: /var/run/certs/tls.crt
      key: /var/run/certs/tls.key
      root: /var/run/certs/ca.crt
  ```

- **Walk nested CEL fields**: `recurse(field)` follows a nested field to any depth. For example, a rule can check every actor in an RFC 8693 delegation chain with `jwt.act.recurse("act")`. For more information, see [CEL example expressions]({{< link-hextra path="/reference/cel/yaml-and-examples/#authorization" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4365 -->
- **Azure Content Safety on Kubernetes**: `azureContentSafety` prompt guards are available in the Kubernetes CRDs. Use `analyzeText` for harmful content categories and blocklists, and use `detectJailbreak` on request guards for Azure Prompt Shields. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4205 -->
- **GCP tokens in backend credential lists**: Backend authentication credential lists can fetch a Google Cloud access token or ID token with `credentials[].gcp`, for example to send the Google token in `Proxy-Authorization` while another method preserves the client's `Authorization` header. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4279 -->

## 🐛 Fixes {#v18-fixes}

**Traffic management**

- Buffer policies now use the same policy hierarchy as other traffic policies, so override inheritance controls which buffer settings win. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4491 -->
- Client disconnects no longer reduce backend health, and TCP connection health is based on backend connection failures instead of HTTP response status. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4441 -->
- HBONE connection pooling no longer deadlocks when concurrent requests wait on the same workload tunnel. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4436 -->
- HBONE gateway CONNECT requests can now target a Kubernetes Service hostname on a listener port, while unresolved hosts still return HTTP `400`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4516 -->
- HTTP/2 connection handoff avoids a deadlock when a waiting request is canceled as the pool delivers a connection. Previously, the deadlock could make the proxy hang. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4323 --> <!-- ref: https://github.com/agentgateway/agentgateway/issues/4317 -->
- Requests with more than one `Host` header line now return HTTP `400`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4401 -->
- Routes and listeners match request hostnames case-insensitively, and forwarded requests keep the original `Host` header casing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4233 -->
- When an HTTP/2 server advertises a smaller stream limit than expected, the pool opens another connection instead of queuing the next request behind the full connection. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4273 -->
- When power-of-two-choices load balancing falls back after sampling nonviable endpoints, fallback selection now picks a viable active endpoint in a later locality bucket before a rejected endpoint in an earlier bucket. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4497 -->
- When the downstream client disconnects, external processing now cancels its in-flight callout requests and stops reading a streamed upstream response body. Previously, a request that waited in an endpoint picker queue, such as in llm-d, kept its queue slot until the callout timed out, and a streamed model response kept generating until `max_tokens`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4174 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4285 -->

**LLM**

- Azure model cost lookup now tries the served model from the `x-ms-served-model` response header first and matches catalog entries case-insensitively, including entries without a trailing Azure version date. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4408 -->
- Base catalog loading now drops pricing tiers with unrecognized `serviceTier` values and uses the rest of the catalog, while catalog files that you load yourself still reject those tiers. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4447 -->
- Bedrock Invoke streaming responses contribute input, output, cache-write, and cache-read token counts from `amazon-bedrock-invocationMetrics` to LLM usage metrics and cost calculations. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4297 -->
- Bedrock requests now keep the Anthropic `thinking.display` setting and pass its value to Claude models unchanged. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4211 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4459 -->
- Chat Completions responses that omit the top-level `model` field now keep the request model during parsing and format conversion. Streamed chunks that omit `model` are accepted, so usage from the final chunk is still reported. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4181 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4265 -->
- Custom provider model-catalog lookups in the UI use `custom.providerOverride`, then the referenced provider name, and finally `custom`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4406 -->
- Messages replay to Bedrock drops assistant `thinking` blocks whose `signature` is empty, so Bedrock does not receive invalid reasoning content. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4115 -->
- Mistral reasoning responses that send `message.content` or `delta.content` as `thinking` and `text` parts pass through Chat Completions unchanged. Converted Messages and Responses replies keep only the text parts. Previously, non-streaming responses failed with `502`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3729 -->
- Provider failover now keeps provider and endpoint health separate when Service or InferencePool endpoint selection fails, including fail-open inference routing outcomes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4469 -->
- Realtime WebSocket traffic now uses the configured response buffer limit when parsing frames for token tracking and guardrail evaluation. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4535 -->
- Requests to the GitHub Copilot provider now include the `copilot-integration-id` header, which Copilot requires for some models, such as Gemini. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4499 -->
- Streaming LLM response transformations can read request-side CEL fields such as `llm.provider`, `llm.requestModel`, and `llm.streaming`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4241 -->
- Streaming response guards continue to evaluate later server-sent events after an oversized event, and split CRLF, LF, and CR line endings no longer prevent those events from being checked. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4502 -->
- In 1.8.1, webhook guardrails use the LLM buffer limit for masked responses. A response that exceeds only the generic limit no longer triggers `failureMode`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4593 -->

**Operations**

- A Gateway proxy that terminates HBONE now serves its metrics endpoint to a Prometheus instance in the same mesh. Previously, metrics scrapes over HBONE failed, so no metrics were collected. For more information, see [Data plane metrics]({{< link-hextra path="/documentation/observability/metrics/dataplane/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4118 -->
- Database-backed access logging now starts when a PostgreSQL role sets `statement_timeout`, and the request-log database worker no longer blocks while it waits for new records. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4398 -->
- JWKS errors and resource refresh logs now include the hostname and cause of DNS failures. Clients still receive HTTP `503` or gRPC `Unavailable`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4591 -->
- Helm installs that leave native histogram scraping disabled no longer render `scrapeNativeHistograms`, so installs can succeed with Prometheus Operator versions older than v0.88.0. Previously, the install could fail only when the controller ServiceMonitor or the proxy PodMonitor was enabled. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4370 -->
- The controller no longer panics when mesh configuration changes update the deployer view for a Gateway. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4195 -->
- The generated API reference now describes request log fields and budget status fields, including filters, analytics totals, and budget usage windows. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4444 -->
- The Kubernetes controller now rejects diagnostic feedback for an unwatched xDS resource type instead of creating state that can block a later acknowledgement. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4550 -->

**MCP**

- A2A agent cards no longer duplicate interface paths that already contain the public gateway route when a URL rewrite changes the backend path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4329 -->
- Legacy SSE `POST` requests to `/sse` can now populate MCP CEL variables for request-phase policies, while rate-limit failures on that endpoint still return HTTP errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4534 -->
- Legacy Streamable HTTP `GET /mcp` event streams now resume stateful MCP sessions from the encoded session ID, so any replica with the same session key can serve the stream. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4437 -->
- Local OpenAPI MCP targets now fail config validation when an operation is missing `operationId` or uses cookie parameters, instead of failing when a client initializes tools. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4511 -->
- OpenAPI MCP targets now build their tool list when configuration loads, and invalid schemas fail config loading before client sessions use the target. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4551 -->

**Security**

- A Gateway listener can use a cross-namespace ConfigMap CA certificate when a ReferenceGrant permits the Gateway-to-ConfigMap reference. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4315 -->
- Inline JWKS keys that omit `kid` or use symmetric `oct` keys now report `PartiallyValid` status on the {{< reuse "agw-docs/snippets/policy.md" >}}. In 1.7, the status said `Valid` while JWT authentication failed, because the proxy rejects the whole JWT provider. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4291 -->
- OAuth token exchange cache keys now include all exchange request fields, so requests that differ only by initial or chained parameter layout no longer share a cached token. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4468 -->
