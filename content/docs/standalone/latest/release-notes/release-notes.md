---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway standalone release.
---

Review the release notes for agentgateway standalone.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v18-highlights}

With the 1.8 release, agentgateway sends Bedrock requests to Bedrock's own Anthropic Messages and OpenAI Chat Completions and Responses endpoints instead of translating them to Converse, and it tells clients which API each model prefers, so that they can avoid conversion altogether. Review the following highlights, then continue to the [breaking changes](#v18-breaking-changes) section.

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
- When you change a per-key budget's rolling window, late usage writes from older non-overlapping windows do not replace the stored budget window. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4503 -->

**Operations**

- File-backed config resource list responses now include `llm.settings` and `mcp.settings` entries for the fields set in the configuration file. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4487 -->
- Helm installs that leave native histogram scraping disabled no longer render `scrapeNativeHistograms`, so installs can succeed with Prometheus Operator versions older than v0.88.0. Previously, the install could fail only when the PodMonitor was enabled. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4370 -->
- In `hybrid` storage mode with PostgreSQL, a write to the resource API no longer hangs for about 30 seconds and then fails with a `500` pool timeout error after LLM traffic. The request-log database worker no longer blocks the database runtime while it waits for new records, and request-log schema migrations ignore a role-level `statement_timeout`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4398 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4448 -->
- On Windows, when `XDG_CONFIG_HOME` is unset, config lookup now finds the home directory from `USERPROFILE`, or from `HOMEDRIVE` with `HOMEPATH`, so the default config file can be found without passing `--config` or `--file`. Agentgateway no longer reads `HOME` on Windows, so `USERPROFILE` wins even when `HOME` is set. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4264 -->
- PostgreSQL request-log storage now replaces NUL characters in text and JSON fields with `U+FFFD`, so a prompt, completion, or custom attribute no longer rolls back the batch. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4274 -->
- The generated API reference now describes request log fields and budget status fields, including filters, analytics totals, and budget usage windows. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4444 -->
- The LLM Settings drawer in the UI now saves in hybrid mode. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4374 -->

**MCP**

- A2A agent cards no longer duplicate interface paths that already contain the public gateway route when a URL rewrite changes the backend path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4329 -->
- Legacy SSE `POST` requests to `/sse` can now populate MCP CEL variables for request-phase policies, while rate-limit failures on that endpoint still return HTTP errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4534 -->
- Legacy Streamable HTTP `GET /mcp` event streams now resume stateful MCP sessions from the encoded session ID, so any replica with the same session key can serve the stream. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4437 -->
- Local OpenAPI MCP targets now fail config validation when an operation is missing `operationId` or uses cookie parameters, instead of failing when a client initializes tools. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4511 -->
- OpenAPI MCP targets now build their tool list when configuration loads, and invalid schemas fail config loading before client sessions use the target. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4551 -->
- OpenAPI-backed MCP servers now negotiate an `initialize` protocol version that supports the handshake, including for clients that request `2025-11-25`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4328 -->

**Security**

- OAuth token exchange cache keys now include all exchange request fields, so requests that differ only by initial or chained parameter layout no longer share a cached token. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4468 -->

## ✨ Highlights {#v17-highlights}

With the 1.7 release, agentgateway knows more about your models and your traffic than in previous versions. Review the following highlights, then continue to the [breaking changes](#v17-breaking-changes) section.

- **[Model metadata and service-tier costs](#v17-catalog)**: The model catalog knows each model's context window, modalities, and capabilities, and shares them through `/v1/models` and CEL. Costs reflect the service tier that served each request.
- **[New LLM APIs and providers](#v17-llm)**: Agentgateway speaks the OpenAI Decisions and TypeSafe SystemOne APIs natively, adds Perplexity, and lets virtual models choose a target by calling your own routing service.
- **[Broader guardrails](#v17-guardrails)**: Vendor guardrails support `scope`, tool output is inspected by default, and MCP traffic can be filtered with CEL.
- **[Agent sessions and analytics](#v17-observability)**: Agentgateway detects agent sessions automatically, and the new `agctl standalone` CLI summarizes tokens, cost, cache hit rate, and latency by model, user, or any logged attribute.
- **[OIDC for browsers and API clients](#v17-security)**: One OIDC policy can accept both browser sessions and bearer ID tokens.

## 🔥 Breaking changes {#v17-breaking-changes}

Before you upgrade, review the breaking changes. In particular, standalone deployments now encrypt MCP sessions by default, prompt guards inspect tool outputs by default, and dynamic backends can no longer reach loopback or link-local addresses.

### Standalone encrypts MCP sessions with a key by default {#v17-session-key}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4031 -->

Agentgateway allows defining an MCP session key that encrypts MCP session IDs. The agentgateway Kubernetes control plane already generated this key. Standalone deployments now match this.

When you set neither `SESSION_KEY` nor `config.session.key`, agentgateway generates a key. In `file` storage mode, the default, agentgateway writes the key to `config.session.key` in your configuration file. In `hybrid` mode, agentgateway stores the key in the database. In `readOnly` mode, or when agentgateway cannot write the configuration file, such as in the default `readonly` mode of the Helm chart, session IDs stay unencrypted and agentgateway logs a warning.

If agentgateway generates a key during the upgrade, MCP sessions established before the upgrade are rejected, and clients must establish new sessions.

**Actions to take**:

* If you keep your configuration file in version control, set `SESSION_KEY` before you upgrade, so that agentgateway does not write a secret into the file.
* If you install with the Helm chart in the default `readonly` mode, set `session.secretName` to encrypt session IDs. For more information, see [Use an existing session key Secret]({{% upstream %}}{{< link-hextra path="/documentation/setup/install/helm/#helm-session-secret" >}}{{% /upstream %}}{{% downstream %}}{{< link-hextra path="/documentation/setup/install/helm/" >}}{{% /downstream %}}).
* To keep sessions unencrypted, set `SESSION_KEY` or `config.session.key` to `disabled`.

For more information, see [Session key]({{< link-hextra path="/integrations/mcp/servers/http/#session-key" >}}).

### Prompt guards inspect tool outputs by default {#v17-prompt-guard-scope}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3975 -->

All request prompt guards except webhooks now honor `scope`, including `openAIModeration`, `googleModelArmor`, and `azureContentSafety`. The default request scope now also includes `toolOutput`, so every request guard that uses the default scope also inspects tool results. Response guards still inspect `messages` by default.

This change can produce new rejections or masking. It also increases the content that agentgateway sends to vendor guardrail APIs.

**Actions to take**: To keep the 1.6 behavior, set the scope of each request guard explicitly.

```yaml
scope:
- systemPrompt
- messages
```

Webhook guards do not support `scope`. They always inspect the system prompt and messages. For more information, see [Scope]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#scope" >}}).

### CEL header lookups return every value of a repeated header {#v17-cel-headers}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3778 -->

A CEL lookup such as `request.headers["x-example"]` now returns a list when the header appears more than once in the request. Previously, the result depended on whether agentgateway could optimize the expression internally. The same lookup could return a single value in one expression and a list in another. Expressions that read headers that appear only once are unaffected.

**Actions to take**: Review CEL expressions that read request headers that a client can repeat, such as in authorization rules and transformations. Make sure that the expressions handle a list value. A comparison such as `request.headers["x-role"] == "guest"` returns `false` for a repeated header, so a client can skip a deny rule by sending the header twice. To read the first value, use `request.headers.raw()["x-role"][0]`. For more information, see [Repeated request headers]({{< link-hextra path="/reference/cel/variables/#repeated-headers" >}}).

### Dynamic backends cannot connect to loopback or link-local addresses {#v17-dynamic-loopback}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3889 -->

Dynamic backends now reject destinations that resolve to loopback, link-local, or unspecified addresses, such as cloud metadata servers. Agentgateway checks the address after DNS resolution and returns `503` for a rejected request.

**Actions to take**: If a dynamic backend must reach a service that is local to the gateway, set `config.backend.allowDynamicLoopback: true`. For more information, see [Loopback and link-local destinations]({{< link-hextra path="/documentation/configuration/egress-proxy/#loopback-destinations" >}}).

### Error responses hide internal details {#v17-error-details}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/2162 -->

Error responses that agentgateway generates now carry a generic message instead of the internal cause of the error. This keeps internal details, such as signing key IDs, file paths, and upstream addresses, from being exposed to clients. The HTTP status codes are unchanged. The `error` field of the access log and the request traces still contain the full cause.

{{< reuse "agw-docs/pages/operations/client-error-messages.md" >}}

**Actions to take**: If clients, tests, or alerts parse error response bodies or match their text, update them to match the generic messages or use the status code instead. To find the cause of an error, check the access log. To return the full details to clients while you debug in a trusted environment, set the `AGENTGATEWAY_UNSAFE_EXPOSE_ERROR_DETAILS` environment variable to `true`. Do not use this setting in production. For more information, see [Client-safe error responses]({{< link-hextra path="/documentation/operations/debug/#client-safe-error-responses" >}}).

### Removed {#v17-removed}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4072 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4080 -->

- **Messages-to-Completions preference**: The `AGENTGATEWAY_MESSAGES_PREFER_COMPLETIONS` environment variable is removed, as planned in 1.6. When a provider supports both formats, agentgateway always converts Anthropic Messages requests to the OpenAI Responses format. For an OpenAI-compatible server that does not implement `/v1/responses`, configure a `custom` provider that declares only the `completions` format. For more information, see [Provider format conversion]({{< link-hextra path="/documentation/llm/api-types/messages/#provider-format-conversion" >}}).

### Other behavior changes {#v17-behavior-changes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3864 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3661 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4061 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3826 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3812 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4029 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4002 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3964 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3925 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4011 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3973 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3815 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3802 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3873 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3897 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3793 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3957 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3928 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3831 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4090 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4091 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4097 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4163 -->

- **Proxy environment variables**: Callouts, such as JWKS fetches, external authorization requests, and AWS and Azure credential fetches, now use the `HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY`, and `NO_PROXY` environment variables when `config.callouts.tunnel` is omitted. In 1.6, only Google Cloud Platform (GCP) credential fetches used these variables. If the environment that runs agentgateway exports these variables for other tools, callouts go through that proxy after you upgrade. To keep callouts direct, set `NO_PROXY` to `*`. For more information, see [Callout proxy]({{< link-hextra path="/documentation/configuration/callout-proxy/" >}}).
- **Normalized service tier**: `llm.serviceTier` is now one of `standard`, `flex`, `priority`, or `reserved`, regardless of the name that the provider uses. A provider tier that agentgateway does not recognize leaves the value unset. Update CEL expressions and dashboards that compare against provider-specific values such as `default`. For more information, see [Service tiers]({{< link-hextra path="/documentation/llm/cost-controls/costs/#service-tiers" >}}).
- **Request log database migration**: At startup, agentgateway adds analytics columns to the request log database, SQLite or PostgreSQL, and backfills them from existing rows. The migration can take some time on large databases. After the migration, an earlier version such as 1.6 does not start on a migrated PostgreSQL database until you delete the new migration records. For more information, see [Schema migrations]({{< link-hextra path="/documentation/observability/access-logs/database/#schema-migrations" >}}).
- **UI accepts bearer ID tokens**: An OIDC policy in `ui.policies.oidc` now defaults to `credentials: sessionOrBearer`. The UI accepts a bearer ID token in the `Authorization` header in addition to a browser session. To accept only browser sessions, as in 1.6, set `credentials: session` on the policy. For more information, see [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}).
- **GenAI operation name**: The `gen_ai.operation.name` attribute in access logs and traces now reflects the request type, such as `generate_content`, `embeddings`, `rerank`, `realtime`, `decisions`, or `count_tokens`. Requests on a route with the `detect` route type record the operation that the request path implies, such as `ocr` or `image_generation`, or `unknown` for a path that agentgateway does not recognize. In 1.6, every request except Embeddings requests recorded `chat`. Update queries and dashboards that filter on `chat`. For more information, see [Operation names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#operation-names" >}}).
- **Bedrock `tool_choice` and service tier**: Client `tool_choice` settings and the OpenAI `service_tier` values now reach Bedrock Converse instead of being dropped silently. Requests that force tool use on a model that does not support it, such as with extended thinking, or that ask for a tier that the model does not support, now return an error from Bedrock. For more information, see [Service tier]({{< link-hextra path="/integrations/llm/providers/bedrock/#service-tier" >}}).
- **Token rate limits for non-chat APIs**: Token-based LLM rate limits now count usage from Embeddings, Rerank, Decisions, and SystemOne requests.
- **LLM buffer size**: The 32 MiB default LLM request buffer now applies before request policies run instead of after.
- **Webhook guardrail responses**: A webhook `pass` response that contains any field other than `reason` is now an error. So is a `mask` response whose messages contain extra fields, which previously passed the content unmasked. The error follows the guard's `failureMode`. For more information, see [Pass content from a webhook]({{< link-hextra path="/documentation/llm/prompt-guards/webhooks/#pass" >}}).
- **Google Model Armor errors**: A non-success response from Model Armor is now a guard failure and follows the guard's `failureMode`.
- **Backend mirrors**: Request mirrors that are attached to a backend now run after backend policies, so requests that backend authorization rejects are no longer mirrored. Mirrors that are attached to a route still run before backend policies.
- **MCP OpenAPI paths**: A non-root path in the `host` URL or `path` field of an OpenAPI MCP target now overrides the server path prefix from the schema. Previously, the path was ignored. An omitted, empty, or root path keeps the schema server path. For more information, see [Override the schema server path]({{< link-hextra path="/integrations/mcp/servers/openapi/#override-schema-server-path" >}}).
- **MCP OpenAPI responses**: Non-JSON responses from an OpenAPI MCP target are returned as typed MCP content, such as text, audio, or a binary resource, instead of a `{code, message}` wrapper. The HTTP status code of a `4xx` response is no longer part of the tool result. For more information, see [Tool response content]({{< link-hextra path="/integrations/mcp/servers/openapi/#tool-response-content" >}}).
- **MCP session errors**: Stateful MCP requests with a session ID that the proxy cannot decode, such as after the session key changes, now return `404` instead of `400`. Clients then start a new session.
- **gRPC health**: Errors that agentgateway itself returns to gRPC clients now record their `grpc-status`. Only server-side gRPC errors, such as `UNAVAILABLE` or `INTERNAL`, mark a backend unhealthy. A client-side gRPC status from an LLM provider no longer evicts the target from a failover group. This change matches how agentgateway treats `5xx` and `4xx` responses for HTTP.
- **gRPC policy calls**: When a gRPC policy call, such as to an external processing server, fails before it reaches the service, agentgateway now reports the mapped gRPC status instead of `UNKNOWN`. For example, DNS errors, refused connections, and timeouts report `UNAVAILABLE`.
- **Anthropic version header**: Agentgateway forwards the client's `anthropic-version` header instead of replacing it. When the client does not send the header, agentgateway still sets the default value `2023-06-01`.
- **Decisions and SystemOne requests to custom providers**: A `custom` provider, including one without `formats`, now rejects `/v1/decisions` and `/v1/systemone` requests with `400` unless it declares the `decisions` or `systemOne` format. In 1.6, agentgateway forwarded them without conversion. For more information, see [Custom providers without a Decisions format]({{< link-hextra path="/documentation/llm/api-types/decisions/#custom-provider-requirements" >}}).
- **CSRF `Origin` checks**: For a request without a `Sec-Fetch-Site` header, the CSRF policy now rejects `Origin: null` unless `additionalOrigins` includes `null`. In 1.6, agentgateway treated `Origin: null` as a missing origin and allowed the request. The same-origin check now compares only the host and ignores the scheme, so a TLS-terminating proxy in front of agentgateway no longer causes false rejections. For more information, see [CSRF]({{< link-hextra path="/documentation/configuration/security/csrf/" >}}).
- **Environment variables in hybrid mode**: In `hybrid` storage mode, `${VAR}` in resources that you save through the UI or API now stays literal, except in the `params.apiKey` field of an LLM provider or model. In 1.6, agentgateway expanded it. Enter literal values, or set these fields in the configuration file. For more information, see [`hybrid` mode]({{< link-hextra path="/documentation/setup/storage/#binary-hybrid" >}}).
- **Filter validation**: Invalid filter settings now fail configuration validation instead of failing each request. For example, a configuration with a request mirror `percentage` outside `0.0` to `1.0`, such as `percentage: 50`, or a direct response with both `body` and `bodyExpression` no longer loads. Invalid header names or values and invalid redirect or rewrite paths are also rejected. For more information, see [Mirroring]({{< link-hextra path="/documentation/configuration/resiliency/mirroring/" >}}).
- **Chat Completions streams always include usage**: Streamed Chat Completions replies now always end with a usage chunk before `data: [DONE]`, and you cannot turn this chunk off. In 1.6, setting `stream_options.include_usage` to `false` turned off the usage chunk. Make sure that your client code handles the usage chunk. The usage chunk has an empty `choices` array, so code that reads `choices[0]` from every chunk throws an error when it reaches the usage chunk. For more information, see [Usage in streamed replies]({{< link-hextra path="/documentation/llm/api-types/completions/#usage-in-streamed-replies" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4156 -->

## 🌟 New features {#v17-new-features}

### LLM APIs and providers {#v17-llm}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3832 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3839 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3852 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3928 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4018 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3771 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3769 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3823 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4030 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3828 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3776 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4010 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3912 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4152 -->

- **OpenAI Decisions and TypeSafe SystemOne**: Agentgateway supports the OpenAI Decisions and TypeSafe SystemOne APIs natively and translates between them. Set `provider: typesafe` to connect to TypeSafe. For more information, see [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/" >}}) and [TypeSafe]({{< link-hextra path="/integrations/llm/providers/typesafe/" >}}).
- **Perplexity provider**: Set `provider: perplexity` in an `llm.models` entry to connect to Perplexity with built-in defaults. The provider accepts Responses and Messages requests, but not Chat Completions requests. For more information, see [Perplexity]({{< link-hextra path="/integrations/llm/providers/perplexity/" >}}).
- **Callout router for virtual models**: A virtual model can select its target model by calling an external HTTP service. Set `routing.callout` in an `llm.virtualModels` entry, with an optional fallback model and response cache. For more information, see [Callout routing]({{< link-hextra path="/documentation/llm/virtual-models/#callout-routing" >}}).
- **Per-model HTTP transformations**: Set `requestTransformation` on an `llm.models` entry, or in `llm.providers[].defaults` for every model of a provider, to modify the headers, body, and metadata of requests. A model's value replaces the provider default. For more information, see [LLM request transformation]({{< link-hextra path="/documentation/llm/transformations/#llm-request-transformation" >}}).
- **Better format conversion**: Reasoning from vLLM, OpenRouter, and Bedrock is preserved in more conversions. Chat Completions requests to Anthropic send inline `file` parts as documents instead of dropping them, and a file part without inline data, such as a `file_id`, returns `400`. For more information, see [Encrypted reasoning]({{< link-hextra path="/integrations/llm/providers/bedrock/#encrypted-reasoning" >}}).
- **More CEL during request policies**: Request-phase CEL expressions on LLM traffic can read `llm.requestModel` before provider overrides and `llmRequest` for the parsed JSON request body. For more information, see [Variables and functions]({{< link-hextra path="/reference/cel/variables/" >}}).
- **Audio endpoints**: Agentgateway detects `/v1/audio/transcriptions`, `/v1/audio/translations`, and `/v1/audio/speech` requests, so that policies, logs, and metrics apply to audio traffic. Transcription and translation requests record `audio_seconds` and can be priced per audio minute with the new `perAudioMinute` catalog rate. In CEL, read `llm.audioSeconds`, `llm.costRates.perAudioMinute`, and `llm.cost.audioDuration`. The built-in catalog includes per-minute rates for some OpenAI transcription models, such as `whisper-1`. Speech requests are not metered. For more information, see [Audio]({{< link-hextra path="/documentation/llm/api-types/audio/" >}}).

### Model catalog and cost {#v17-catalog}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3960 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4016 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3965 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3981 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3661 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3825 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3977 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3970 -->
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

  For more information, see [Models]({{< link-hextra path="/documentation/llm/api-types/models/" >}}).
- **Model metadata in CEL**: The catalog entry of the model that served a request is available in CEL as `llm.model`, such as `llm.model.limits.context`. Agentgateway sets `llm.model` when it calculates the cost of the response. The value is unset when the model has no catalog entry. For more information, see [Use cost data]({{< link-hextra path="/documentation/llm/cost-controls/costs/#use-cost-data" >}}).
- **Service-tier pricing**: Pricing now accounts for the service tier that served each request. Agentgateway records the tier as `llm.serviceTier` for OpenAI, Azure, Anthropic, Bedrock, Vertex AI, and Gemini. A catalog pricing tier can set `serviceTier` alongside `contextOver`, so that flex or priority requests are priced at their actual rates. The built-in catalog includes service-tier prices for models such as those from OpenAI, Azure, and Vertex AI, and `agctl catalog import` adds Vertex AI Gemini tier rates from its default `vertex-pricing` source. You can configure rates for other models.

  ```yaml
  tiers:
  - serviceTier: priority
    rates: {input: "2.5", output: "15"}
  - serviceTier: priority
    contextOver: 272000
    rates: {input: "5", output: "22.5"}
  ```

  For more information, see [Model costs]({{< link-hextra path="/documentation/llm/cost-controls/costs/#advanced-catalog-format" >}}).
- **1-hour and 12-hour cache pricing**: Cache writes with a longer time to live (TTL), such as Anthropic 1-hour and OpenAI 12-hour cache writes, are priced with the new `cacheWriteDetails` rates, keyed by TTL such as `1h` and `12h`. When a TTL has no rate, the `cacheWrite` rate applies. In CEL, read the cost of a TTL with brackets, such as `llm.cost.cacheWriteDetails['1h']`. For more information, see [Advanced: Catalog format]({{< link-hextra path="/documentation/llm/cost-controls/costs/#advanced-catalog-format" >}}).
- **Budgets without a window**: An API key budget without a `window` accumulates usage for its lifetime, which provides a fixed spending limit. For more information, see [Per-key budgets]({{< link-hextra path="/documentation/llm/cost-controls/budget-limits/per-key/" >}}).

### Guardrails {#v17-guardrails}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3732 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3711 -->

- **Reasoning and response scope**: Guards scan plaintext reasoning and thinking content as part of the `messages` scope. Response prompt guards support `scope`. For more information, see [Scope]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#scope" >}}).
- **CEL processor for MCP guardrails**: Use `kind: expression` in `mcpGuardrails.processors` to reject or transform MCP requests and responses with CEL. No external policy server is required.

  ```yaml
  mcpGuardrails:
    processors:
    - kind: expression
      methods: {"tools/call": request}
      condition: mcp.params.name == 'restricted_tool'
      reject: "This tool is unavailable"
  ```

  For more information, see [Set up CEL guardrails]({{< link-hextra path="/documentation/mcp/guardrails/cel/" >}}).

### Security and identity {#v17-security}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3826 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3903 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3821 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3936 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3864 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4158 -->

- **OIDC with bearer tokens**: Set `credentials: sessionOrBearer` on an OIDC policy to accept a bearer ID token as well as a browser session. One policy then covers both browser and API clients. With `credentials: permissive`, browsers still sign in, and other requests fall through to other authentication policies. Pair `permissive` with an `authorization` policy, because it does not reject unauthenticated requests by itself. For more information, see [Bearer tokens for API clients]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/#bearer-id-tokens" >}}).
- **Backend credentials from CEL**: A backend authentication key can be computed from a CEL expression, such as a value that an external authorization server returns. Set `backendAuth.key.expression`, or `expression` in a `backendAuth.credentials` entry. For more information, see [Compute the key from the request]({{< link-hextra path="/documentation/configuration/security/backend-authn/key/#key-expression" >}}).
- **MCP authentication with token passthrough**: MCP authentication now works with a JWT policy that sets `preserveToken: true`. For more information, see [MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn/" >}}).
- **Callouts through a proxy**: Send the requests that agentgateway makes on its own behalf, such as JWKS fetches, OIDC discovery, external authorization, and cloud provider credential fetches, through an HTTP proxy. Set `config.callouts.tunnel`, or use the standard proxy environment variables. For more information, see [Callout proxy]({{< link-hextra path="/documentation/configuration/callout-proxy/" >}}).
- **MCP authorization without an ID**: Agentgateway now rejects MCP requests other than `notifications/*` that have no usable JSON-RPC `id` with `400`. In 1.6, a `tools/call` without an `id` reached the MCP server without MCP authorization. For more information, see [MCP authorization]({{< link-hextra path="/documentation/configuration/security/authorization/mcp-authz/" >}}).

### Observability {#v17-observability}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3850 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4061 -->

- **Agent sessions**: Agentgateway detects the agent session that a request belongs to from well-known agent headers, such as `x-claude-code-session-id`. CEL expressions can read the session ID as `request.agent.session`, and the request log database records it as `agentgateway.session`. To identify sessions yourself, set `config.standardAttributes.session` to a CEL expression. For more information, see [Agent sessions]({{< link-hextra path="/reference/cel/variables/#agent-sessions" >}}).
- **Richer analytics**: The request log database records cache read and write tokens, reasoning tokens, time to first token, and time per output token. `agctl standalone analytics` summarizes requests, errors, tokens, cost, time to first token, tokens per second, and cache hit rate. You can group the results by provider, model, status, user, or any logged attribute, and bucket them by time or into latency histograms.

  ```sh
  agctl standalone analytics --by provider,model --since 168h
  agctl standalone analytics --by agentgateway.user --provider openai
  agctl standalone analytics --by model,ttft
  ```

  For more information, see [Query analytics with agctl]({{< link-hextra path="/documentation/llm/cost-controls/dashboard/#cli" >}}).

### MCP {#v17-mcp}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3976 -->

- **Session cleanup across replicas**: Stateful Streamable HTTP `DELETE` requests now resume the session before agentgateway closes the upstream sessions. Any replica with the same session key can close the upstream sessions.

### Traffic management and operations {#v17-operations}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3797 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3833 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4012 -->

- **Native histogram scraping**: The PodMonitor of the standalone Helm chart supports native histogram scraping, relabelings, and metric relabelings. Native histogram scraping is off by default and requires Prometheus v3.8.0 or later and Prometheus Operator v0.88.0 or later. For more information, see [Scrape native histograms]({{< link-hextra path="/documentation/observability/metrics/prometheus/#native-histograms" >}}).
- **Graceful HTTP/1 drain**: When agentgateway drains or a connection reaches its maximum connection duration, HTTP/1 clients receive `Connection: close` on the next response, so that they close the connection cleanly. For more information, see [Shutdown and drain]({{< link-hextra path="/documentation/configuration/static-configuration/#shutdown-drain" >}}).
- **Hostname destinations from an endpoint picker**: Set `destinationMode: passthrough` in `inferenceRouting` so that an endpoint picker (EPP) can select a DNS hostname, such as a load balancer in another cluster. For more information, see [Hostname destinations]({{< link-hextra path="/documentation/llm/inference/#hostname-destinations" >}}).

### CLI and UI {#v17-cli-ui}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4032 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3994 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4008 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4004 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4013 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3803 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4020 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3923 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3919 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3038 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3179 -->

- **`agctl standalone`**: Manage a standalone agentgateway through its admin API. Use `get`, `apply`, and `delete` for resources such as models, policies, and MCP targets. Use `keys` and `budgets` to manage API keys and check their budgets. For more information, see [Manage resources with agctl]({{< link-hextra path="/documentation/operations/config-resources/#agctl" >}}).
- **LiteLLM fallbacks and cooldowns**: `agentgateway import --from litellm` converts LiteLLM `default_fallbacks` into priority-based failover, and `allowed_fails` and `cooldown_time` into model health eviction. For more information, see [Import fallbacks]({{< link-hextra path="/documentation/configuration/import/#fallbacks" >}}).
- **Raw editing**: The form editors in the UI have a raw YAML mode. Fields that the form does not support are kept when you save. For more information, see [Edit a resource as YAML]({{< link-hextra path="/documentation/setup/ui/launch-ui/#raw-mode" >}}).
- **More UI improvements**: Required fields, schema help, and errors appear next to each field. A top-level **Settings** page groups gateway-wide settings, Client Setup includes a recipe for Continue, you can rotate an API key with an auto-generated value, and the filters on the **Logs** and **Analytics** pages are searchable. For more information, see [Settings]({{< link-hextra path="/documentation/setup/ui/launch-ui/#tour-settings" >}}).

## 🐛 Fixes {#v17-fixes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/3746 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3940 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3773 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3721 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3759 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3764 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3853 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3920 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3676 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3899 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3888 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3893 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3774 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3786 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3894 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4062 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4057 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3892 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3863 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4050 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4067 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4096 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4059 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3878 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3966 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4105 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4109 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/3898 -->

**Traffic management**

- External authorization with `includeRequestBody` and no `maxRequestBytes` no longer rejects every request that has a body with `413`. The limit defaults to 8192 bytes.
- CEL calls such as `contains(a, b)`, `startsWith`, `endsWith`, and `matches` now read the second argument. Previously, they ignored it, so `contains(x, y)` always returned `true`.
- Retry policies can set `attempts: 0` to disable retries, and omitted retry attempts still default to one retry. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4180 -->
<!-- Held for the 1.8 release cut, not in the triage keep list. Restore or delete then:
- External authorization and rate-limit trace logs no longer include response header, query-parameter, or body values that might contain credentials. (ref: https://github.com/agentgateway/agentgateway/pull/4139)
- Substrate TLS passthrough egress that does not match an allowed destination is blocked at ClientHello instead of completing TLS and returning HTTP `403`. (ref: https://github.com/agentgateway/agentgateway/pull/4093)
-->

**LLM**

- Usage and cost now include the reasoning tokens of OpenAI-compatible responses, such as from Gemini, the input and cache tokens of streamed Anthropic responses on `detect` routes, and every iteration of Anthropic responses that report `usage.iterations`, such as for server-side compaction. Previously, these tokens were not counted.
- Bedrock conversion keeps prompt-cache markers when it drops unsupported content, passes Anthropic cache TTLs to Bedrock cache points, and no longer invalidates the prompt cache on mid-stream system messages.
- Built-in OpenAI-compatible providers, such as Groq and DeepInfra, no longer duplicate the base path, such as `/v1/v1/...`, on Detect and Passthrough routes.
- Gemini tool schemas that use `oneOf` no longer return empty tool calls. Messages and Responses requests keep the Gemini 3 thought signature, so tool loops no longer fail with `400`.
- Passthrough no longer fails on SSE streams with an unterminated final event.
- Claude models on Azure AI Foundry now follow the Anthropic prompt-cache token convention for normalized token counts and cost.
- A route-level API key budget no longer replaces a gateway-level budget.
- The built-in model catalog keeps deprecated models that providers still serve, so that requests to these models are still priced. `agctl catalog import` now includes deprecated models by default. To leave them out, set `--legacy=false`.

**MCP**

- Backend authorization rules for MCP requests evaluate transformed tool names after route-level body transformations run.
- Duplicate MCP target names now fail configuration validation. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4160 -->
- MCP authentication derives JWKS URLs without a double slash when an issuer value ends with `/`.
- MCP streamable HTTP `POST` requests can list `application/json` and `text/event-stream` in separate `Accept` header lines instead of one comma-separated value.
- MCP responses now honor the `responseIdleTimeout` response idle timeout, which previously did not apply on MCP routes. A response, including an SSE stream, that sends no data for longer than the timeout is now ended.
- MCP target conditions are now checked on each request of a session, not only when the session is initialized. A request whose conditions select different targets than the session returns `404`, and the client starts a new session. For more information, see [Target conditions]({{< link-hextra path="/integrations/mcp/servers/virtual/#target-conditions" >}}).
- A configuration reload that races with MCP session creation no longer hangs agentgateway.
- Reused stateful MCP sessions now apply the MCP guardrails of the current route, as they already did for MCP authorization. A request with an encrypted session ID that a different MCP backend issued returns `404`, and the client starts a new session. Previously, a session could skip the guardrails of another route or reach another backend.

**UI**

- The MCP and LLM playgrounds no longer send the credentials of the signed-in session implicitly.

**Operations**

- Standalone configuration reloads now track files that agentgateway reads during parsing, such as `backendTLS.root` certificate files, `params.apiKey` files, htpasswd files, GCP credentials, and OAuth client credentials, so later file changes are picked up without a process restart.
- `/config_dump` now redacts database URLs, which previously showed the password.
- The metrics endpoint now sets the `Content-Type` header to `application/openmetrics-text` by default. Previously, scrapers that did not request OpenMetrics received `Content-Type: text/plain` and could parse the response as classic Prometheus text. For example, the Datadog Agent without `use_latest_spec: true` dropped every counter metric without an error. Browsers still receive `text/plain` so that they display the metrics. For more information, see [Metrics format]({{< link-hextra path="/documentation/observability/metrics/overview/#metrics-format" >}}).
