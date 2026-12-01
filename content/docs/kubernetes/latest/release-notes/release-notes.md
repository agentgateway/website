---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway on Kubernetes release.
---

Review the release notes for agentgateway on Kubernetes.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v18-highlights}

With the 1.8 release, agentgateway sends Bedrock requests to Bedrock's own Anthropic Messages and OpenAI Chat Completions and Responses endpoints instead of translating them to Converse, and it tells clients which API each model prefers, so that they can avoid conversion altogether. Review the following highlights, then continue to the [breaking changes](#v18-breaking-changes) section.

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

**Operations**

- A Gateway proxy that terminates HBONE now serves its metrics endpoint to a Prometheus instance in the same mesh. Previously, metrics scrapes over HBONE failed, so no metrics were collected. For more information, see [Data plane metrics]({{< link-hextra path="/documentation/observability/metrics/dataplane/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4118 -->
- Database-backed access logging now starts when a PostgreSQL role sets `statement_timeout`, and the request-log database worker no longer blocks while it waits for new records. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4398 -->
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

## ✨ Highlights {#v17-highlights}

With the 1.7 release, agentgateway knows more about your models and your traffic than in previous versions. Review the following highlights, then continue to the [breaking changes](#v17-breaking-changes) section.

- **[Model metadata and service-tier costs](#v17-catalog)**: The model catalog knows each model's context window, modalities, and capabilities, and shares them through `/v1/models` and CEL. Costs reflect the service tier that served each request.
- **[New LLM APIs and providers](#v17-llm)**: Agentgateway speaks the OpenAI Decisions and TypeSafe SystemOne APIs natively and adds Perplexity and Copilot. Virtual models can choose a target by calling your own routing service.
- **[Broader guardrails](#v17-guardrails)**: Vendor guardrails support `scope`, tool output is inspected by default, and MCP traffic can be filtered with CEL.
- **[Kubernetes and operations](#v17-operations)**: HTTPS and TLS passthrough listeners can share a port, the Helm chart can skip RBAC resources, and `agctl bug-report` collects diagnostics into one archive.

## 🔥 Breaking changes {#v17-breaking-changes}

Before you upgrade, review the breaking changes. In particular, prompt guards inspect tool outputs by default, and dynamic forward proxy backends can no longer reach loopback or link-local addresses.

### Prompt guards inspect tool outputs by default {#v17-prompt-guard-scope}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3975 -->

All request prompt guards except webhooks now honor `scope`, including `openAIModeration` and `googleModelArmor`. The default request scope now also includes `ToolOutput`, so every request guard that uses the default scope also inspects tool results. Response guards still inspect `Messages` by default.

This change can produce new rejections or masking. It also increases the content that agentgateway sends to vendor guardrail APIs.

**Actions to take**: To keep the 1.6 behavior, set the scope of each guard in `spec.backend.ai.promptGuard.request` of an {{< reuse "agw-docs/snippets/policy.md" >}} explicitly.

```yaml
scope:
- SystemPrompt
- Messages
```

Webhook guards do not support `scope`. They always inspect the system prompt and messages. For more information, see [Scope]({{< link-hextra path="/documentation/llm/guardrails/overview/#scope" >}}).

### CEL header lookups return every value of a repeated header {#v17-cel-headers}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3778 -->

A CEL lookup such as `request.headers["x-example"]` now returns a list when the header appears more than once in the request. Previously, the result depended on whether agentgateway could optimize the expression internally. The same lookup could return a single value in one expression and a list in another. Expressions that read headers that appear only once are unaffected.

**Actions to take**: Review CEL expressions that read request headers that a client can repeat, such as in authorization rules and transformations. Make sure that the expressions handle a list value. A comparison such as `request.headers["x-role"] == "guest"` returns `false` for a repeated header, so a client can skip a deny rule by sending the header twice. To read the first value, use `request.headers.raw()["x-role"][0]`. For more information, see [Repeated request headers]({{< link-hextra path="/reference/cel/variables/#repeated-headers" >}}).

### Dynamic forward proxy backends cannot connect to loopback or link-local addresses {#v17-dynamic-loopback}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3889 -->

An {{< reuse "agw-docs/snippets/backend.md" >}} with `spec.dynamicForwardProxy` now rejects destinations that resolve to loopback, link-local, or unspecified addresses, such as cloud metadata servers. Agentgateway checks the address after DNS resolution and returns `503` for a rejected request.

**Actions to take**: If a dynamic forward proxy backend must reach a service that is local to the proxy, set `config.backend.allowDynamicLoopback: true` in `spec.rawConfig` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource. For more information, see [Allow loopback destinations]({{< link-hextra path="/documentation/traffic-management/dfp/#allow-dynamic-loopback" >}}) and [Raw config]({{< link-hextra path="/documentation/setup/customize/options/#raw-config" >}}).

### Error responses hide internal details {#v17-error-details}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/2162 -->

Error responses that the agentgateway proxy generates now carry a generic message instead of the internal cause of the error. This keeps internal details, such as signing key IDs, file paths, and upstream addresses, from being exposed to clients. The HTTP status codes are unchanged. The `error` field of the access log and the request traces still contain the full cause.

{{< reuse "agw-docs/pages/operations/client-error-messages.md" >}}

**Actions to take**: If clients, tests, or alerts parse error response bodies or match their text, update them to match the generic messages or use the status code instead. To find the cause of an error, check the proxy's access log. To return the full details to clients while you debug in a trusted environment, set the `AGENTGATEWAY_UNSAFE_EXPOSE_ERROR_DETAILS` environment variable to `true` in `spec.env` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource. Do not use this setting in production. For more information, see [Client-safe error responses]({{< link-hextra path="/documentation/operations/debug/#client-safe-error-responses" >}}).

### Removed {#v17-removed}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4072 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4080 -->

- **Messages-to-Completions preference**: The `AGENTGATEWAY_MESSAGES_PREFER_COMPLETIONS` environment variable is removed, as planned in 1.6. When a provider supports both formats, agentgateway always converts Anthropic Messages requests to the OpenAI Responses format. For an OpenAI-compatible server that does not implement `/v1/responses`, configure a `Custom` provider that declares only the `Completions` format. For more information, see [Supported formats]({{< link-hextra path="/integrations/llm/providers/custom/#supported-formats" >}}).

### Other behavior changes {#v17-behavior-changes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3864 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3661 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3932 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3809 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3812 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4029 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4002 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3964 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3925 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4011 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3802 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3873 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3897 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3793 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3957 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3992 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3953 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3831 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4090 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4091 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4168 -->

- **Proxy environment variables**: Callouts from the proxy, such as external authorization requests, guardrail requests, and AWS and Azure credential fetches, now use the `HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY`, and `NO_PROXY` environment variables to configure a forward proxy that these requests must be routed through. In 1.6, only Google Cloud Platform (GCP) credential fetches used these variables. If you set these variables in `spec.env` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource for another purpose, callouts go through that forward proxy after you upgrade. To keep all callouts direct, set `NO_PROXY` to `*`. For more information, see [Callout proxy]({{< link-hextra path="/documentation/setup/customize/callout-proxy/" >}}).
- **Normalized service tier**: `llm.serviceTier` is now one of `standard`, `flex`, `priority`, or `reserved`, regardless of the name that the provider uses. A provider tier that agentgateway does not recognize leaves the value unset. Update CEL expressions and dashboards that compare against provider-specific values such as `default`. For more information, see [Service tiers]({{< link-hextra path="/documentation/llm/cost-controls/costs/#service-tiers" >}}).
- **`AgentgatewayModel` wildcard precedence**: An exact model name such as `openai/gpt-5.5` in an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} now wins over a wildcard such as `openai/*`, matching standalone. For more information, see [Model matching]({{< link-hextra path="/documentation/llm/models/about/#model-matching" >}}).
- **Invalid OAuth configuration**: Invalid `oauthTokenExchange` or `crossAppAccess` backend authentication no longer blocks the rest of your configuration from reaching the proxy. Only requests that use the invalid block fail, with HTTP `500` and the message `backend authentication failed`. The proxy's access log records the cause, such as `oauthTokenExchange configuration is invalid` or `crossAppAccess configuration is invalid`. The policy reports `Accepted: True` with the reason `PartiallyValid`. For more information, see [Debug your setup]({{< link-hextra path="/documentation/operations/debug/" >}}).
- **Bedrock `tool_choice` and service tier**: Client `tool_choice` settings and the OpenAI `service_tier` values now reach Bedrock Converse instead of being dropped silently. Requests that force tool use on a model that does not support it, such as with extended thinking, or that ask for a tier that the model does not support, now return an error from Bedrock. For more information, see [Service tier]({{< link-hextra path="/integrations/llm/providers/bedrock/#service-tier" >}}).
- **Token rate limits for non-chat APIs**: Token-based LLM rate limits now count usage from Embeddings, Rerank, Decisions, and SystemOne requests.
- **LLM buffer size**: The 32 MiB default LLM request buffer now applies before request policies run instead of after.
- **Webhook guardrail responses**: A webhook `pass` response that contains any field other than `reason` is now an error. So is a `mask` response whose messages contain extra fields, which previously passed the content unmasked. The error follows the guard's `failureMode`. For more information, see [Webhook response actions]({{< link-hextra path="/documentation/llm/guardrails/webhook/guardrails/#webhook-response-actions" >}}).
- **Google Model Armor errors**: A non-success response from Model Armor is now a guard failure and follows the guard's `failureMode`.
- **Backend mirrors**: Request mirror filters in the `backendRefs` of an `HTTPRoute` now run after backend policies, so requests that backend authorization rejects are no longer mirrored. Mirror filters on a route rule still run before backend policies.
- **Model namespaces**: An {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} in a namespace that the listener's `allowedRoutes.namespaces` does not allow is now `Accepted: False` with the reason `NotAllowedByListeners`. The default is `from: Same`, so a model in another namespace no longer attaches. To fix it, set `from` to `All` or `Selector`, or move the model. For more information, see [Troubleshooting]({{< link-hextra path="/documentation/llm/models/serve/#requests-return-model_not_found" >}}).
- **MCP session errors**: Stateful MCP requests with a session ID that the proxy cannot decode, such as after the session key changes, now return `404` instead of `400`. Clients then start a new session.
- **gRPC health**: Errors that agentgateway itself returns to gRPC clients now record their `grpc-status`. Only server-side gRPC errors, such as `UNAVAILABLE` or `INTERNAL`, mark a backend unhealthy. A client-side gRPC status from an LLM provider no longer evicts the target from a failover group. This change matches how agentgateway treats `5xx` and `4xx` responses for HTTP.
- **gRPC policy calls**: When a gRPC policy call, such as to an external processing server, fails before it reaches the service, agentgateway now reports the mapped gRPC status instead of `UNKNOWN`. For example, DNS errors, refused connections, and timeouts report `UNAVAILABLE`.
- **Anthropic version header**: Agentgateway forwards the client's `anthropic-version` header instead of replacing it. When the client does not send the header, agentgateway still sets the default value `2023-06-01`.
- **Controller reconciliation metrics**: The controller no longer reports `agentgateway_controller_reconcile_duration_seconds` or `agentgateway_controller_reconciliations_running`. `agentgateway_controller_reconciliations_total` reports only the controller and result, without the `name` and `namespace` labels. Update dashboards and alerts that use these metrics. For more information, see [Control plane metrics reference]({{< link-hextra path="/documentation/observability/metrics/control-plane/#control-plane-metrics-reference" >}}).
- **Configuration warning Events**: Configuration warnings in the proxy's xDS responses now publish Kubernetes Events with the reason `AgentGatewayConfigWarning` and increment `agentgateway_xds_warnings_total`. Warnings do not count the response as rejected. In 1.6, these warnings were reported as rejections, with the `AgentGatewayNackError` reason and the `agentgateway_xds_rejects_total` counter. If your alerts watch for rejections, also alert on warnings. For more information, see [View configuration warnings]({{< link-hextra path="/documentation/observability/metrics/nacks/#config-warnings" >}}).
- **GenAI operation name**: The `gen_ai.operation.name` attribute in access logs and traces now reflects the request type, such as `generate_content`, `embeddings`, `rerank`, `realtime`, `decisions`, or `count_tokens`. Requests on a route with the `Detect` route type record the operation that the request path implies, such as `ocr` or `image_generation`, or `unknown` for a path that agentgateway does not recognize. In 1.6, every request except Embeddings requests recorded `chat`. Update queries and dashboards that filter on `chat`. For more information, see [Operation names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#operation-names" >}}).
- **CSRF `Origin` checks**: For a request without a `Sec-Fetch-Site` header, the CSRF policy now rejects `Origin: null` unless `additionalOrigins` includes `null`. In 1.6, agentgateway treated `Origin: null` as a missing origin and allowed the request. The same-origin check now compares only the host and ignores the scheme, so a TLS-terminating proxy in front of agentgateway no longer causes false rejections. For more information, see [CSRF]({{< link-hextra path="/documentation/security/csrf/" >}}).
- **Chat Completions streams always include usage**: Streamed Chat Completions replies now always end with a usage chunk before `data: [DONE]`, and you cannot turn this chunk off. In 1.6, setting `stream_options.include_usage` to `false` turned off the usage chunk. Make sure that your client code handles the usage chunk. The usage chunk has an empty `choices` array, so code that reads `choices[0]` from every chunk throws an error when it reaches the usage chunk. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4156 -->

## 🌟 New features {#v17-new-features}

### LLM APIs and providers {#v17-llm}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3832 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3839 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3852 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3854 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3928 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4018 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3771 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3605 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3843 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4030 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3828 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3776 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4010 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3912 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4152 -->

- **OpenAI Decisions and TypeSafe SystemOne**: Agentgateway supports the OpenAI Decisions and TypeSafe SystemOne APIs natively and translates between them. Set `spec.provider: Typesafe` on an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} to connect to TypeSafe. For more information, see [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/" >}}) and [TypeSafe]({{< link-hextra path="/integrations/llm/providers/typesafe/" >}}).
- **Perplexity provider**: Set `spec.provider: Perplexity` on an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} to connect to Perplexity with built-in defaults. The provider accepts Responses and Messages requests, but not Chat Completions requests. For other ways to connect, see [Perplexity]({{< link-hextra path="/integrations/llm/providers/perplexity/" >}}).
- **Copilot on Kubernetes**: Set `spec.ai.provider.copilot` on an {{< reuse "agw-docs/snippets/backend.md" >}}, or `spec.provider: Copilot` on an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}, to use the Copilot provider with credentials from a Kubernetes Secret. For more information, see [Copilot]({{< link-hextra path="/integrations/llm/providers/copilot/" >}}).
- **Callout router for virtual models**: A virtual model can select its target model by calling an external HTTP service. Set `spec.virtualModel.callout` on an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}, with an optional fallback model and response cache. For more information, see [Choose a model with an HTTP callout]({{< link-hextra path="/documentation/llm/models/virtual/#callout-routing" >}}).
- **Better format conversion**: Reasoning from vLLM, OpenRouter, and Bedrock is preserved in more conversions. Chat Completions requests to Anthropic send inline `file` parts as documents instead of dropping them, and a file part without inline data, such as a `file_id`, returns `400`. For more information, see [Encrypted reasoning]({{< link-hextra path="/integrations/llm/providers/bedrock/#encrypted-reasoning" >}}).
- **More CEL during request policies**: Request-phase CEL expressions on LLM traffic can read `llm.requestModel` before provider overrides and `llmRequest` for the parsed JSON request body. For more information, see [Variables and functions]({{< link-hextra path="/reference/cel/variables/" >}}).
- **Audio endpoints**: Agentgateway detects `/v1/audio/transcriptions`, `/v1/audio/translations`, and `/v1/audio/speech` requests, so that policies, logs, and metrics apply to audio traffic. Transcription and translation requests record `audio_seconds` and can be priced per audio minute with the new `perAudioMinute` catalog rate. In CEL, read `llm.audioSeconds`, `llm.costRates.perAudioMinute`, and `llm.cost.audioDuration`. The built-in catalog includes per-minute rates for some OpenAI transcription models, such as `whisper-1`. Speech requests are not metered. For more information, see [Audio models]({{< link-hextra path="/integrations/llm/providers/audio/" >}}).

### Model catalog and cost {#v17-catalog}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3960 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4016 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3965 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3981 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3661 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3825 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3977 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4088 -->

The model catalog now describes models as well as pricing them. Catalog entries can include a display name, release date, lifecycle status, token limits, modalities, capabilities, and reasoning controls.

- **Model metadata in `/v1/models`**: `/v1/models` returns the catalog metadata, so that clients can discover what each model supports. Clients can limit the list with the `limit` query parameter, or fetch one model at `/v1/models/<model-id>`. The following excerpt shows an entry.

  ```json
  {
    "id": "gpt-5.5",
    "object": "model",
    "owned_by": "openai",
    "name": "GPT-5.5",
    "context_window": 1050000,
    "max_input_tokens": 922000,
    "max_tokens": 128000,
    "architecture": {"input_modalities": ["text", "image", "file"], "output_modalities": ["text"]},
    "capabilities": {"reasoning": true, "structured_outputs": true, "tools": true, "temperature": false},
    "supported_parameters": ["max_tokens", "reasoning", "reasoning_effort", "response_format", "structured_outputs", "tool_choice", "tools"]
  }
  ```

  For more information, see [Verify model discovery]({{< link-hextra path="/documentation/llm/models/serve/#verify-model-discovery" >}}).
- **Model metadata in CEL**: The catalog entry of the model that served a request is available in CEL as `llm.model`, such as `llm.model.limits.context`. Agentgateway sets `llm.model` when it calculates the cost of the response. The value is unset when the model has no catalog entry. For more information, see [Use cost data in CEL, logs, traces, and metrics]({{< link-hextra path="/documentation/llm/cost-controls/costs/#step-4-use-cost-data-in-cel-logs-traces-and-metrics" >}}).
- **Service-tier pricing**: Pricing now accounts for the service tier that served each request. Agentgateway records the tier as `llm.serviceTier` for OpenAI, Azure, Anthropic, Bedrock, Vertex AI, and Gemini. A catalog pricing tier can set `serviceTier` alongside `contextOver`, so that flex or priority requests are priced at their actual rates. The built-in catalog includes service-tier prices for models such as those from OpenAI, Azure, and Vertex AI, and `agctl catalog import` adds Vertex AI Gemini tier rates from its default `vertex-pricing` source. You can configure rates for other models in the catalog JSON of a ConfigMap that `spec.modelCatalog` of the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource references.

  ```json
  "tiers": [
    {"serviceTier": "priority", "rates": {"input": "2.5", "output": "15"}},
    {"serviceTier": "priority", "contextOver": 272000, "rates": {"input": "5", "output": "22.5"}}
  ]
  ```

  For more information, see [Catalog JSON format]({{< link-hextra path="/documentation/llm/cost-controls/costs/#catalog-json-format" >}}).
- **1-hour and 12-hour cache pricing**: Cache writes with a longer time to live (TTL), such as Anthropic 1-hour and OpenAI 12-hour cache writes, are priced with the new `cacheWriteDetails` rates, keyed by TTL such as `1h` and `12h`. When a TTL has no rate, the `cacheWrite` rate applies. In CEL, read the cost of a TTL with brackets, such as `llm.cost.cacheWriteDetails['1h']`. For more information, see [Catalog JSON format]({{< link-hextra path="/documentation/llm/cost-controls/costs/#catalog-json-format" >}}).

### Guardrails {#v17-guardrails}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3732 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3810 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3830 -->

- **Reasoning and response scope**: Guards scan plaintext reasoning and thinking content as part of the `Messages` scope. Response prompt guards support `scope`. For more information, see [Scope]({{< link-hextra path="/documentation/llm/guardrails/overview/#scope" >}}).
- **Rejection headers**: A prompt guard's rejection response can add headers. Set `response.headers` on the guard. For more information, see [Customize rejection responses]({{< link-hextra path="/documentation/llm/guardrails/overview/#customize-rejection-responses" >}}).
- **CEL processor for MCP guardrails**: Set `spec.backend.mcp.guardrails.processors[].expression` on an {{< reuse "agw-docs/snippets/policy.md" >}} to reject or transform MCP requests and responses with CEL. No external policy server is required.

  ```yaml
  backend:
    mcp:
      guardrails:
        processors:
        - methods:
            tools/call: Request
          expression:
            condition: mcp.params.name == 'restricted_tool'
            reject: "This tool is unavailable"
  ```

  For more information, see [Set up CEL guardrails]({{< link-hextra path="/documentation/mcp/guardrails/cel/" >}}).

### Security {#v17-security}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3936 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3864 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3763 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4158 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4147 -->

- **MCP authorization without an ID**: Agentgateway now rejects MCP requests other than `notifications/*` that have no usable JSON-RPC `id` with `400`. In 1.6, a `tools/call` without an `id` reached the MCP server without MCP authorization. For more information, see [Tool access]({{< link-hextra path="/documentation/mcp/tool-access/" >}}).
- **MCP authentication with token passthrough**: MCP authentication now works with a JWT policy that sets `spec.traffic.jwtAuthentication.preserveToken: true`. For more information, see [Set up JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/setup/" >}}).
- **Callouts through a proxy**: You can now send the requests that the agentgateway proxy makes on its own behalf, such as external authorization requests, guardrail requests, and cloud provider credential fetches, through a forward proxy. For more information, see [Callout proxy]({{< link-hextra path="/documentation/setup/customize/callout-proxy/" >}}).
- **Optional chart-created RBAC**: Set `rbac.create` to `false` in the controller Helm chart to skip the ClusterRoles, Role, ClusterRoleBindings, and RoleBindings that the chart creates, for clusters that manage role-based access control (RBAC) outside of Helm. For more information, see [Chart-created RBAC resources]({{< link-hextra path="/documentation/install/advanced/#rbac-create" >}}).
- **ClusterTrustBundle CA certificates**: A BackendTLSPolicy or a listener with `frontendValidation` can read CA certificates from an experimental ClusterTrustBundle, on Kubernetes 1.37 and later. If you set `rbac.create` to `false`, grant the controller `get`, `list`, and `watch` on `clustertrustbundles`. For more information, see [CA certificate in a ClusterTrustBundle]({{< link-hextra path="/documentation/security/backendtls/#clustertrustbundle-ca" >}}) and [Listener mTLS]({{< link-hextra path="/documentation/setup/listeners/mtls/#ca-sources" >}}).

### Observability {#v17-observability}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3850 -->

- **Agent sessions**: Agentgateway detects the agent session that a request belongs to from well-known agent headers, such as `x-claude-code-session-id`. CEL expressions can read the session ID as `request.agent.session`. For more information, see [Agent sessions]({{< link-hextra path="/reference/cel/variables/#agent-sessions" >}}).

### MCP {#v17-mcp}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3824 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4060 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4062 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3976 -->

- **Conditional virtual MCP targets**: Set `spec.mcp.targets[].condition` on an {{< reuse "agw-docs/snippets/backend.md" >}} to a CEL expression that selects which targets take part in a request. For more information, see [Include targets conditionally]({{< link-hextra path="/documentation/mcp/virtual/#target-conditions" >}}).
- **Session cleanup across replicas**: Closing a stateful MCP session now resumes the encoded session before agentgateway closes the upstream sessions. Any replica with the same session key can close the upstream sessions.

### Kubernetes and operations {#v17-operations}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4000 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3797 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3833 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3991 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3634 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4020 -->

- **Shared HTTPS and TLS ports**: HTTPS and TLS passthrough listeners on the same Gateway can share a port. Agentgateway selects the listener by SNI hostname. For more information, see [Share the HTTPS port with a TLS passthrough listener]({{< link-hextra path="/documentation/setup/listeners/https/#tls-passthrough-shared-port" >}}).
- **Native histogram scraping**: In the controller Helm chart, the controller ServiceMonitor (`monitoring.serviceMonitor`) and the proxy PodMonitor (`monitoring.proxy.podMonitor`) support native histogram scraping, relabelings, and metric relabelings. Native histogram scraping is off by default and requires Prometheus v3.8.0 or later and Prometheus Operator v0.88.0 or later. For more information, see [Scrape native histograms]({{< link-hextra path="/documentation/observability/metrics/overview/#native-histograms" >}}).
- **Graceful HTTP/1 drain**: When a proxy drains or a connection reaches its maximum connection duration, HTTP/1 clients receive `Connection: close` on the next response, so that they close the connection cleanly.
- **`agctl bug-report`**: Collect cluster resources, logs, and metrics into a single archive to share for troubleshooting. For more information, see [Collect a bug report]({{< link-hextra path="/documentation/operations/debug/#bug-report" >}}).
- **Client Setup in the UI**: The UI can generate LLM client settings for the models that your Gateway serves, including a recipe for Continue. For more information, see [Generate LLM client settings]({{< link-hextra path="/documentation/observability/ui/#client-setup" >}}).

## 🐛 Fixes {#v17-fixes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3746 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3773 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3721 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3759 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3764 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3853 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3920 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3676 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3899 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3893 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3802 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3786 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3894 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4057 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4050 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4067 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4096 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4059 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3966 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4105 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3898 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4157 -->

**Traffic management**

- CEL calls such as `contains(a, b)`, `startsWith`, `endsWith`, and `matches` now read the second argument. Previously, they ignored it, so `contains(x, y)` always returned `true`.
- A policy that targets the endpoint picker (EPP) Service of an InferencePool now attaches, so you can raise the 10-second EPP timeout. For more information, see [Raise the endpoint picker timeout]({{< link-hextra path="/documentation/llm/inference/inference-routing/#epp-timeout" >}}).
- An {{< reuse "agw-docs/snippets/policy.md" >}} that sets retry `attempts: 0` now disables retries. Previously, an explicit `0` gave one retry. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4180 -->
<!-- Held for the 1.8 release cut, not in the triage keep list. Restore or delete then:
- External authorization and rate-limit trace logs no longer include response header, query-parameter, or body values that might contain credentials. (ref: https://github.com/agentgateway/agentgateway/pull/4139)
- Substrate TLS passthrough egress that does not match an allowed destination is blocked at ClientHello instead of completing TLS and returning HTTP `403`. (ref: https://github.com/agentgateway/agentgateway/pull/4093)
-->

**LLM**

- Usage and cost now include the reasoning tokens of OpenAI-compatible responses, such as from Gemini, the input and cache tokens of streamed Anthropic responses on `Detect` routes, and every iteration of Anthropic responses that report `usage.iterations`, such as for server-side compaction. Previously, these tokens were not counted.
- Bedrock conversion keeps prompt-cache markers when it drops unsupported content, passes Anthropic cache TTLs to Bedrock cache points, and no longer invalidates the prompt cache on mid-stream system messages.
- Built-in OpenAI-compatible providers, such as Groq and DeepInfra, no longer duplicate the base path, such as `/v1/v1/...`, on Detect and Passthrough routes.
- Gemini tool schemas that use `oneOf` no longer return empty tool calls. Messages and Responses requests keep the Gemini 3 thought signature, so tool loops no longer fail with `400`.
- Passthrough no longer fails on SSE streams with an unterminated final event.
- Claude models on Azure AI Foundry now follow the Anthropic prompt-cache token convention for normalized token counts and cost.
- The built-in model catalog keeps deprecated models that providers still serve, so that requests to these models are still priced. `agctl catalog import` now includes deprecated models by default. To leave them out, set `--legacy=false`.

**MCP**

- Backend authorization rules for MCP requests evaluate transformed tool names after route-level body transformations run.
- The controller creates the session key Secret of each Gateway only when the Secret is missing, and no longer overwrites the key on reconcile, which could invalidate stateful MCP sessions. If the Secret cannot be created, the Gateway reports `Programmed: False` with the reason `DeploymentFailed`.
- MCP streamable HTTP `POST` requests can list `application/json` and `text/event-stream` in separate `Accept` header lines instead of one comma-separated value.
- MCP responses now honor the `spec.traffic.timeouts.responseIdle` response idle timeout, which previously did not apply on MCP routes. A response, including an SSE stream, that sends no data for longer than the timeout is now ended.
- A configuration reload that races with MCP session creation no longer hangs the proxy.
- Reused stateful MCP sessions now apply the MCP guardrails of the current route, as they already did for MCP authorization. A request with an encrypted session ID that a different MCP backend issued returns `404`, and the client starts a new session. Previously, a session could skip the guardrails of another route or reach another backend.

**Operations**

- The metrics endpoint now sets the `Content-Type` header to `application/openmetrics-text` by default. Previously, scrapers that did not request OpenMetrics received `Content-Type: text/plain` and could parse the response as classic Prometheus text. For example, the Datadog Agent without `use_latest_spec: true` dropped every counter metric without an error. Browsers still receive `text/plain` so that they display the metrics. For more information, see [Metrics format]({{< link-hextra path="/documentation/observability/metrics/dataplane/#metrics-format" >}}).
