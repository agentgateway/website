---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway standalone release.
---

Review the release notes for agentgateway standalone.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v18-highlights}

Review the following highlights of the agentgateway 1.8 release, then continue to the [breaking changes](#v18-breaking-changes) section.

- **[Native Bedrock endpoints](#v18-bedrock-runtime-uses-native-endpoints-by-default)**: Bedrock Runtime chat requests use each model's native API by default, which avoids format conversion for clients such as Claude Code and Codex.
- **[Preferred endpoints in model discovery](#v18-llm)**: `/v1/models` lists each model's preferred API, so that clients can pick the API that avoids conversion.
- **[Decisions and SystemOne everywhere](#v18-decisions)**: Decisions and SystemOne work with Gemini, Azure OpenAI, and Copilot. CoreWeave and Nebius are new built-in providers.
- **[MCP endpoints and Skills](#v18-mcp)**: The simplified `mcp` configuration can serve multiple MCP endpoints, and agents can discover and load skills through the gateway with the MCP Skills extension.
- **[Operations](#v18-observability)**: Access logs can record every upstream call, a new policy compresses responses, request paths can be normalized, and the UI can be served under any path prefix.

## 🔥 Breaking changes {#v18-breaking-changes}

Before you upgrade, review the breaking changes. In particular, Bedrock now uses native endpoints by default, which can need an extra IAM permission, the default user identity now prefers the JWT email, and `passthrough` on a model again forces passthrough for every path.

### Bedrock uses native endpoints by default {#v18-bedrock-runtime-uses-native-endpoints-by-default}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4300 -->

Bedrock Runtime chat requests now go to Bedrock Runtime's native Anthropic Messages and OpenAI Chat Completions and Responses endpoints instead of being translated to Converse. For example, Claude models receive Anthropic Messages requests at `/anthropic/v1/messages`. This avoids format conversion for clients such as Claude Code and Codex. Agentgateway still uses Converse where the native APIs fall short, such as Responses requests to Claude models, or models that have no native API, such as Amazon Nova.

The native endpoints are authorized with the same `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` actions as Converse. However, requests that now go to the native OpenAI Responses endpoint, such as Messages and Responses requests to `openai.*` models, also need `bedrock:InvokeModel` on your account's default Bedrock project, so a role that allows these actions only on model resources might be denied. Native Runtime also rejects some features that Converse accepted: `web_search` tools on Messages requests and `oauth-*` betas are dropped. Features that exist only on Converse, such as per-request metadata for attribution, do not apply to requests that use a native endpoint.

**Actions to take**:

* Before you upgrade, check that the gateway's AWS role allows `bedrock:InvokeModel` on the default project in addition to the models. For more information, see [Responses API](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-responses-api.html) in the AWS documentation.
* To keep the 1.7 behavior, where every Runtime chat request is converted to Converse, set the `AGENTGATEWAY_BEDROCK_RUNTIME_CONVERSE` environment variable to `true` in the environment of the agentgateway process, and restart agentgateway. Only the exact value `true` opts out. Other values, such as `1` and `TRUE`, keep the native endpoints.

For more information, see [Bedrock Mantle]({{< link-hextra path="/integrations/llm/providers/bedrock/#bedrock-mantle" >}}).

### The default user prefers the JWT email {#v18-default-user-jwt-email}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4430 -->

When `config.standardAttributes.user` is not set, `agentgateway.user` now resolves to `jwt.email`, then `jwt.sub`, then API key metadata (`agentgateway.dev/owner`, `user`, `owner`). The API key's `name` is no longer used, because it labels the key rather than a user.

This means:

* JWT users are recorded by email instead of `sub`, so request log and analytics history for the same person is split across the upgrade.
* New API keys that you create in the UI are owned by the creator's email. Existing keys keep their `sub`-based owner.
* Requests that carry both a JWT and an API key are attributed to the JWT user rather than the key owner.

**Actions to take**: To keep the 1.7 behavior, set `config.standardAttributes.user` to the previous expression:

```yaml
config:
  standardAttributes:
    user: 'coalesce(apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.name, apiKey.owner, jwt.sub, jwt.email, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)'
```

### `passthrough` on a model forces passthrough {#v18-passthrough-path-model-transformations}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4185 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4188 -->

A model's `passthrough` setting once again means "always pass through", as documented. In 1.7, it applied only to paths that agentgateway did not recognize, so known APIs such as `/v1/chat/completions` were still parsed. Models that set `passthrough` now pass every request through unparsed.

Model transformations also rewrite the model ID in the request path of Bedrock, Vertex AI, and Gemini requests, instead of applying only to the `model` field in the request body.

**Actions to take**: To have known APIs processed, remove the `passthrough` setting from the model. For more information, see [Passthrough and endpoint detection]({{< link-hextra path="/documentation/configuration/traffic-management/llm/#llm-passthrough-precedence" >}}).

### Larger request bodies are retried {#v18-retry-body-buffer}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4140 -->

Retries previously applied only to request bodies up to 64 KiB. Bodies up to the request buffer limit (`frontendPolicies.http.maxBufferSize`, 2 MiB by default, or 32 MiB for LLM requests) are now buffered and retried, which increases memory use on routes with retries.

**Actions to take**: To limit memory use, lower `maxBufferSize`. For more information, see [Retry requests with large bodies]({{< link-hextra path="/documentation/configuration/resiliency/retries/#large-bodies" >}}).

### Strict validation for backend authentication fields {#v18-strict-validation-for-backend-authentication-fields}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4514 -->

Standalone configurations with unknown or misspelled fields under `backendAuth` now fail at startup instead of loading with those fields ignored. A short-form `backendAuth.key`, such as `key: main-key`, can also include sibling `credentials` entries. For more information, see [Static keys and passthrough]({{< link-hextra path="/documentation/configuration/security/backend-authn/key/" >}}).

### Other behavior changes {#v18-behavior-changes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4250 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4316 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4341 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4226 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4305 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4405 -->

- **Response reasons**: Responses generated by policies are logged with a specific reason, such as `ExtAuth`, `ExtProc`, `Authorization`, `InvalidRequest`, or `ModelRouting`, instead of `DirectResponse`. Update dashboards and alerts that filter on `DirectResponse`. MCP backend external authorization denials also return the authorization service's status and response instead of `500`.
- **Buffer limit errors**: Request and response bodies that exceed a buffer limit now log an error and return a `413` or `502` response with a `request body too large` or `upstream response too large` body.
- **Inference routing in the response phase**: An endpoint picker's immediate response during the response phase is now sent to the client instead of being ignored.
- **Standard attributes**: Standard attributes, such as `agentgateway.user`, are always included in access logs.
- **Webhook guardrail masking**: When a webhook guardrail masks messages and returns the same number of messages with the same roles, the edits are applied in place. Tool calls, images, and `cache_control` markers are kept.
- **gRPC errors**: Local errors such as a missing service or backend are reported to gRPC clients as `UNAVAILABLE` instead of `UNKNOWN`, so that clients can retry.
- **Stdio MCP request timeout**: Requests to a `stdio` MCP target now time out after 10 seconds by default, and the client receives a `504` response. In 1.7, `stdio` requests had no deadline. To give long-running tools more time, set `mcp.policies.timeout.backendRequestTimeout`. In a routing-based configuration, set `routes[].policies.timeout.backendRequestTimeout` instead. For more information, see [stdio]({{< link-hextra path="/integrations/mcp/servers/stdio/" >}}).
- **Bcrypt cost above `14` is ignored**: Basic authentication ignores htpasswd entries whose bcrypt cost is greater than `14` when it loads credentials, so requests with the credentials of those users now get a `401` response. To restore access, rehash the affected passwords with a cost of `14` or lower.

### Client-supplied metric labels are bounded {#v18-client-supplied-metric-labels-are-bounded}

Metric labels whose values can come from client requests, including LLM model labels and MCP `method` and `resource`, are now bounded. After the limit is reached, new values are recorded as `_OTHER`. Set `METRICS_LABEL_VALUE_LIMIT` to raise the limit.

## 🔒 Security {#v18-security-advisories}

This release fixes the following security advisories:

- **Moderate (4.3):** [Dynamic backend loopback and link-local restrictions skipped with CONNECT route mode](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-8qfj-9cv9-8898) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4528 -->
- **Moderate (4.2):** [Stateful MCP sessions can retain backend credentials across routes](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-gghm-86rw-mm23) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4532 -->
- **Low (3.1):** [Unbounded Prometheus labels](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-jpww-24cc-55hq) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4530 -->
- **Low:** [h2c upgrade requests can tunnel past route policies with malformed backends](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-865q-jmwq-g7g3) <!-- ref: https://github.com/agentgateway/agentgateway/pull/4533 -->

## 🌟 New features {#v18-new-features}

### LLM APIs and providers {#v18-llm}

- **CoreWeave and Nebius providers**: CoreWeave Serverless Inference and Nebius Token Factory are available as built-in providers, with pricing in the catalog. Set `provider: coreweave` or `provider: nebius`. For more information, see [CoreWeave Serverless Inference]({{< link-hextra path="/integrations/llm/providers/coreweave/" >}}) and [Nebius Token Factory]({{< link-hextra path="/integrations/llm/providers/nebius/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4463 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4225 -->
- **Copilot embeddings**: `/v1/embeddings` works with Copilot, including clients that send `input` as a single string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4240 -->
- **Preferred endpoints**: `/v1/models` lists `preferred_endpoints` for each model, so that clients can pick the API that avoids conversion. Catalog entries can use `endpoints` to mark non-chat models, such as embedding or image models. For more information, see [Models]({{< link-hextra path="/documentation/llm/api-types/models/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4272 -->

  ```json
  {
    "id": "claude-opus-5-5",
    "owned_by": "aws.bedrock",
    "preferred_endpoints": ["/messages"]
  }
  ```

- **Nested virtual models**: A virtual model can target another virtual model. For more information, see [Virtual models]({{< link-hextra path="/documentation/llm/virtual-models/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4216 -->
- **Failover metadata**: Failover virtual models list their targets' context window, token limits, and modalities in `/v1/models`, like weighted and conditional models. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4313 -->
- **Retries in `llm.policies`**: `llm.policies` accepts `retry`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4424 -->

  ```yaml
  llm:
    policies:
      retry:
        attempts: 2
        codes: [429]
        backoff: 5s
  ```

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

For example, an OpenAI Decisions client can use a Gemini decision model without any changes.

```yaml
llm:
  models:
  - name: gemini-decision-1
    provider: gemini
```

```sh
curl localhost:4000/v1/decisions -d '{
  "model": "gemini-decision-1",
  "input": "The package was left in the rain and the box is soaked through.",
  "questions": [{"type": "predicate", "name": "visible_damage", "instructions": "Does the customer report visible damage?"}]
}'
```

For more information, see [Supported providers]({{< link-hextra path="/documentation/llm/api-types/decisions/#supported-providers" >}}).

### Model catalog and cost {#v18-catalog}

- **Fast and ultrafast tiers**: Anthropic fast mode and OpenAI ultrafast requests are recorded as the `fast` and `ultrafast` service tiers and priced at their rates. For more information, see [Service tiers]({{< link-hextra path="/documentation/llm/cost-controls/costs/#service-tiers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4363 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4259 -->
- **Dated model names**: Model names with a date suffix, such as `gpt-5.5-2026-10-01`, and bare Vertex AI Claude names are matched to their catalog entries for pricing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4549 -->
- **Original model**: `llm.originalModel` holds the model that the client requested, before any virtual model, alias, or body rewrite. Cost lookup uses the response model, then the request model, then the original model. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4215 -->

### MCP {#v18-mcp}

- **MCP endpoints in the simplified config**: The `mcp` block accepts `endpoints`, so multiple MCP paths, each with its own servers and policies, no longer require the full `binds` configuration. Endpoints inherit the top-level settings and policies. An endpoint policy replaces the shared policy of the same type, except authorization rules, which are combined. In the UI, MCP servers are grouped by endpoint, MCP policies can be applied to a specific endpoint, and the playground can pick an endpoint. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4473 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4527 -->

  ```yaml
  mcp:
    targets: [time]               # served at /mcp
    policies:
      mcpAuthorization:
        rules: [{deny: 'mcp.tool.name == "delete_db"'}]
    endpoints:
    - path: /sales/mcp
      targets: [crm]
      policies:
        mcpAuthorization:
          rules: [{allow: 'jwt.team == "sales"'}]   # added to the shared rules
  ```

- **Skills extension**: Agentgateway supports the MCP Skills extension, including across multiplexed targets, so that agents can discover and load skills through the gateway. For more information, see [MCP skills]({{< link-hextra path="/documentation/mcp/spec-compatibility/#skills" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4214 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4490 -->
- **Pre-registered clients with any IdP**: `clientId` works with every MCP authentication provider, including none, so that IdPs without dynamic client registration, such as Auth0 and PingFederate, can be used. For more information, see [Supported providers]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn/#providers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4477 -->
- **Expired subject tokens**: Expired OAuth subject tokens are rejected with `401` before token exchange, including for Cross App Access (ID-JAG), so that clients refresh and retry. Previously, clients got HTTP `500` errors for about 60 seconds after the token expired. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4006 -->
- **Request outcome metrics**: MCP metrics have an `outcome` label (`success`, `tool_error`, `protocol_error`, `gateway_error`, or `unknown`), so that tool failures returned with HTTP `200` can be monitored. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4182 -->
- **Guardrails for tasks**: `mcpGuardrails` request processors cover `tasks/*` methods. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4493 -->

### Traffic management {#v18-traffic-management}

- **Compression**: A new `compression` policy compresses responses with gzip, brotli, deflate, or zstd, and can decompress request bodies before body-aware policies run. For more information, see [Compression]({{< link-hextra path="/documentation/configuration/traffic-management/compression/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4178 -->

  ```yaml
  policies:
    compression:
      response:
        compress:
          algorithms: [zstd, gzip]
      request:
        decompress: {}
  ```

- **Dynamic backend and Substrate egress handling**: Dynamic Forward Proxy destinations now use the prohibited address list, including CIDRs from `AGENTGATEWAY_DYNAMIC_BACKEND_BLOCKED_CIDRS`, and denied destinations return HTTP `403`. Substrate egress supports WebSocket upgrades, selects credential injections by the longest safe request-path prefix, and can exchange egress tokens with RFC 8693 OAuth token exchange. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4505 -->
- **Path normalization**: `frontendPolicies.http.normalize` normalizes request paths before routing, with `mergeSlash`, `dotSegment`, `decodeUnreserved`, `rejectEscapedSlash`, and `unescapeSlash`. For more information, see [Normalize paths before matching]({{< link-hextra path="/documentation/configuration/traffic-management/matching/#normalize-paths" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4253 -->
- **DNS refresh interval**: `config.dns.maxTtl` caps how long a resolved address is used, for upstreams whose addresses change faster than their advertised TTL. For more information, see [Cap the DNS cache time]({{< link-hextra path="/documentation/configuration/static-configuration/#dns-max-ttl" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4304 -->

### Observability {#v18-observability}

- **Upstream calls in CEL**: Access logs can read `upstreamCalls`, which records each outbound call, including MCP requests and policy calls such as token exchange, with its target, request headers, status, and duration. For example, to log the token audience sent to each MCP target: <!-- ref: https://github.com/agentgateway/agentgateway/pull/4044 -->

  ```yaml
  frontendPolicies:
    accessLog:
      add:
        mcp_token_aud: 'upstreamCalls.filter(c, c.subtype == "Mcp").map(c, unvalidatedJwtPayload(c.request.headers.authorization.split(" ")[1]).aud)'
  ```

  For more information, see [Log outbound calls from access logs]({{< link-hextra path="/reference/cel/yaml-and-examples/#log-outbound-calls-from-access-logs" >}}).
- **More LLM attributes**: LLM spans include `gen_ai.response.id` and `gen_ai.response.finish_reasons`. CEL adds `llm.responseId`, `llm.finishReasons`, and `llm.params.reasoning_effort`, which normalizes the client's requested effort across OpenAI, Anthropic, and Gemini. For more information, see [Generative AI attributes]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#generative-ai-attributes-llm" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4483 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4186 -->
- **Active request and connection metrics**: `agentgateway_requests_active` and `agentgateway_upstream_connections_active` report in-flight requests and upstream connections per backend. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4187 -->
- **OTLP access logs**: OTLP log records include a body, such as `POST /v1/messages 200`, and a timestamp. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4312 -->
- **Model discovery in logs**: Requests to `/v1/models` are stored in the request-log database with `gen_ai.operation.name: model_discovery`, and the Logs UI shows them as **Model discovery** entries. For more information, see [Operation names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#operation-names" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4500 -->
- **Request-log storage can be turned off**: Set `config.logging.database.enabled: false` to stop storing request logs in a database while keeping `config.database` for other runtime features, such as hybrid configuration storage and API key budgets. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4334 -->

### Security and identity {#v18-security}

- **Walk nested CEL fields**: `recurse(field)` follows a nested field to any depth. For example, a rule can check every actor in an RFC 8693 delegation chain. For more information, see [CEL example expressions]({{< link-hextra path="/reference/cel/yaml-and-examples/#authorization" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4365 -->

  ```yaml
  authorization:
    rules:
    - require: 'has(jwt.act) && jwt.act.recurse("act").all(a, a.sub in ["agent-a", "agent-b"])'
  ```

- **GCP tokens in backend credential lists**: Backend authentication credential lists can fetch a Google Cloud access token or ID token with `credentials[].gcp`, for example to send the Google token in `Proxy-Authorization` while another method preserves the client's `Authorization` header. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4279 -->

### CLI and UI {#v18-cli-ui}

- **UI under a path prefix**: Set `ui.basePath` to serve the UI behind a reverse proxy that strips a prefix, such as `/team/agentgateway`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4266 -->
- **Windows installer**: Install on Windows with PowerShell, without Git Bash or other tools. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4478 -->

  ```powershell
  irm https://agentgateway.dev/install.ps1 | iex
  ```

- **Model display names**: Set `llm.models[].displayName` so that models that share a pattern such as `*` can be told apart in the UI. Model pickers and the curl snippet also include exact match headers when the selected model requires them. For more information, see [Launch the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#client-setup" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4203 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4204 -->
- **Config resource API**: The config resource API documents the JSON schema of each resource kind, returns a stable server-managed `uid` for stored resources, and supports endpoint-scoped MCP resources with IDs such as `/sales/mcp:crm`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4167 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4464 -->
- **More UI improvements**: CEL MCP guardrails can be edited in the UI, MCP tool errors are shown in the playground, errors are shown in the editor drawer, and the local rate limit form notes that limits are per instance in hybrid mode. For more information, see [Rate limiting]({{< link-hextra path="/documentation/configuration/resiliency/rate-limits/#rate-limit-types" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4364 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4138 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4324 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4466 -->

## 🐛 Fixes {#v18-fixes}

**Traffic management**

- Buffer policies now use the same policy hierarchy as other traffic policies, so override inheritance controls which buffer settings win. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4491 -->
- Client disconnects no longer reduce backend health, and TCP connection health is based on backend connection failures instead of HTTP response status. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4441 -->
- HBONE connection pooling no longer deadlocks when concurrent requests wait on the same workload tunnel. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4436 -->
- HBONE gateway CONNECT requests can now target a Kubernetes Service hostname on a listener port, while unresolved hosts still return HTTP `400`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4516 -->
- HTTP requests that arrive through an outer TLS CONNECT tunnel now keep the inner listener's `http` scheme, so dynamic backends use port `80` when the Host header omits a port. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4546 -->
- HTTP/2 connection handoff avoids a deadlock when a waiting request is canceled as the pool delivers a connection. Previously, the deadlock could make the proxy hang. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4323 --> <!-- ref: https://github.com/agentgateway/agentgateway/issues/4317 -->
- Requests with more than one `Host` header line now return HTTP `400`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4401 -->
- Routes and listeners match request hostnames case-insensitively, and forwarded requests keep the original `Host` header casing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4233 -->
- When an HTTP/2 server advertises a smaller stream limit than expected, the pool opens another connection instead of queuing the next request behind the full connection. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4273 -->
- When power-of-two-choices load balancing falls back after sampling nonviable endpoints, fallback selection now picks a viable active endpoint in a later locality bucket before a rejected endpoint in an earlier bucket. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4497 -->
- When the downstream client disconnects, external processing now cancels its in-flight callout requests and stops reading a streamed upstream response body. Previously, a request that waited in an endpoint picker queue, such as in llm-d, kept its queue slot until the callout timed out, and a streamed model response kept generating until `max_tokens`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4174 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4285 -->

**LLM**

- Applying an `llm.policy` config resource in `hybrid` mode now succeeds when the baseline file has no `llm` section or `llm.settings` resource. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4492 -->
- Azure model cost lookup now tries the served model from the `x-ms-served-model` response header first and matches catalog entries case-insensitively, including entries without a trailing Azure version date. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4408 -->
- Bedrock Invoke streaming responses contribute input, output, cache-write, and cache-read token counts from `amazon-bedrock-invocationMetrics` to LLM usage metrics and cost calculations. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4297 -->
- Bedrock requests now keep the Anthropic `thinking.display` setting and pass its value to Claude models unchanged. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4211 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4459 -->
- Chat Completions responses that omit the top-level `model` field now keep the request model during parsing and format conversion. Streamed chunks that omit `model` are accepted, so usage from the final chunk is still reported. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4181 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4265 -->
- Custom provider model-catalog lookups in the UI use `custom.providerOverride`, then the referenced provider name, and finally `custom`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4406 -->
- Messages replay to Bedrock drops assistant `thinking` blocks whose `signature` is empty, so Bedrock does not receive invalid reasoning content. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4115 -->
- Mistral reasoning responses that send `message.content` or `delta.content` as `thinking` and `text` parts pass through Chat Completions unchanged. Converted Messages and Responses replies keep only the text parts. Previously, non-streaming responses failed with `502`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/3729 -->
- PostgreSQL budget schema setup uses migrations with an advisory lock, so multiple proxies can start against the same budget database without schema conflicts. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4368 -->
- Provider failover now keeps provider and endpoint health separate when Service or InferencePool endpoint selection fails, including fail-open inference routing outcomes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4469 -->
- Realtime WebSocket traffic now uses the configured response buffer limit when parsing frames for token tracking and guardrail evaluation. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4535 -->
- Requests to the GitHub Copilot provider now include the `copilot-integration-id` header, which Copilot requires for some models, such as Gemini. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4499 -->
- Streaming LLM response transformations can read request-side CEL fields such as `llm.provider`, `llm.requestModel`, and `llm.streaming`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4241 -->
- Streaming response guards continue to evaluate later server-sent events after an oversized event, and split CRLF, LF, and CR line endings no longer prevent those events from being checked. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4502 -->
- Webhook guardrails read mask replies with the LLM buffer limit, so a masked conversation larger than the generic response limit is processed instead of following the guard's `failureMode`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4593 -->
- When you change a per-key budget's rolling window, late usage writes from older non-overlapping windows do not replace the stored budget window. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4503 -->

**Operations**

- DNS resolution failures now report the hostname and cause in JWKS loading errors and resource-refresh logs while preserving `503` and gRPC `Unavailable` responses. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4591 -->
- During graceful shutdown, telemetry shuts down after connection draining finishes, so logs and spans emitted while requests drain can be exported. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4568 -->
- File-backed config resource list responses now include `llm.settings` and `mcp.settings` entries for the fields set in the configuration file. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4487 -->
- Helm installs that leave native histogram scraping disabled no longer render `scrapeNativeHistograms`, so installs can succeed with Prometheus Operator versions older than v0.88.0. Previously, the install could fail only when the PodMonitor was enabled. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4370 -->
- In `hybrid` storage mode with PostgreSQL, a write to the resource API no longer hangs for about 30 seconds and then fails with a `500` pool timeout error after LLM traffic. The request-log database worker no longer blocks the database runtime while it waits for new records, and request-log schema migrations ignore a role-level `statement_timeout`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4398 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4448 -->
- On Windows, when `XDG_CONFIG_HOME` is unset, config lookup now finds the home directory from `USERPROFILE`, or from `HOMEDRIVE` with `HOMEPATH`, so the default config file can be found without passing `--config` or `--file`. Agentgateway no longer reads `HOME` on Windows, so `USERPROFILE` wins even when `HOME` is set. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4264 -->
- PostgreSQL request-log storage now replaces NUL characters in text and JSON fields with `U+FFFD`, so a prompt, completion, or custom attribute no longer rolls back the batch. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4274 -->
- The generated API reference now describes request log fields and budget status fields, including filters, analytics totals, and budget usage windows. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4444 -->
- The LLM Settings drawer in the UI now saves in hybrid mode. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4374 -->
- Updating a missing non-policy config resource now returns a not-found error with the collection `PUT` endpoint to create it. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4560 -->
- Version metadata now reads the Cargo profile from both old and new build-directory layouts, so release images no longer report `build_profile: "build"`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4595 -->

**MCP**

- A2A agent cards no longer duplicate interface paths that already contain the public gateway route when a URL rewrite changes the backend path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4329 -->
- Legacy SSE `POST` requests to `/sse` can now populate MCP CEL variables for request-phase policies, while rate-limit failures on that endpoint still return HTTP errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4534 -->
- Legacy Streamable HTTP `GET /mcp` event streams now resume stateful MCP sessions from the encoded session ID, so any replica with the same session key can serve the stream. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4437 -->
- Local OpenAPI MCP targets now fail config validation when an operation is missing `operationId` or uses cookie parameters, instead of failing when a client initializes tools. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4511 -->
- OpenAPI MCP targets now build their tool list when configuration loads, and invalid schemas fail config loading before client sessions use the target. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4551 -->
- OpenAPI-backed MCP servers now negotiate an `initialize` protocol version that supports the handshake, including for clients that request `2025-11-25`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4328 -->

**Security**

- OAuth token exchange cache keys now include all exchange request fields, so requests that differ only by initial or chained parameter layout no longer share a cached token. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4468 -->
