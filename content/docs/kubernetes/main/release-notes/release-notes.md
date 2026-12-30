---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway on Kubernetes release.
---

Review the release notes for agentgateway on Kubernetes.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v19-highlights}

Review the following highlights of the agentgateway 1.9 release, then continue to the [breaking changes](#v19-breaking-changes) section.

- **[Browser login on Kubernetes](#v19-oidc)**: Add OpenID Connect (OIDC) sign-in to an application with a policy, and let API clients use bearer tokens on the same route.
- **[Any client, any provider](#v19-llm)**: Point Chat Completions, Responses, or Messages clients at more providers, with streaming. Databricks and Cloudflare Workers AI are new built-in providers.
- **[MCP list caching](#v19-mcp)**: Cache tool lists at the gateway, per user or shared.
- **[UDP routing and concurrency limits](#v19-traffic-management)**: Route UDP traffic such as DNS with the Gateway API `UDPRoute`, and cap in-flight requests per user, model, or any CEL key.
- **[Stronger security defaults](#v19-security)**: Backends are offered hybrid post-quantum key exchange first, generated keys use P-384, and proxies meet the restricted Pod Security Standard.

## 🔥 Breaking changes {#v19-breaking-changes}

Before you upgrade, review the breaking changes. In particular, check for duplicate htpasswd users, MCP servers with per-user lists, pinned proxy images, and custom RBAC. For a checklist, see [Before you upgrade to 1.9]({{< link-hextra path="/documentation/operations/upgrade/#upgrade-19" >}}).

### The first htpasswd entry for a user wins {#v19-htpasswd-first-entry}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->

If htpasswd data lists a user more than once, basic authentication now uses the first entry. In 1.8, the last entry won. If you changed a password by adding a line to the end of the data, the old password works again after the upgrade, and the new password gets a `401` response.

**Actions to take**: Before you upgrade, remove the outdated entries for each user from your Secrets and policies. For more information, see [Basic authentication]({{< link-hextra path="/documentation/security/extauth/basic/" >}}).

### MCP lists are cached and shared by default {#v19-mcp-shared-lists}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->

If an MCP server sends a `ttlMs` greater than 0 without a `cacheScope`, agentgateway now caches its list responses and shares them with all callers. If the server returns different lists per user, **one user can see another user's list**.

**Actions to take**: For servers with per-user lists, set `cacheScope: private` in the server's list responses. For more information, see [List response caching]({{< link-hextra path="/documentation/mcp/virtual/#list-response-caching" >}}).

### Pinned 1.8 proxy images lose MCP session encryption {#v19-pinned-proxy-image}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5006 -->

The 1.9 controller mounts the managed session key as a file, which 1.8 proxies cannot read. If {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} pins the proxy to a 1.8 image, MCP session IDs from that proxy are no longer encrypted, and existing sessions stop working.

**Actions to take**: Update the pinned `image.tag` or `image.digest` together with the controller. If you must keep the 1.8 image for a while, set the `SESSION_KEY` environment variable on the proxy.

### A model's authorization rules are final {#v19-model-authorization-final}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4944 -->

When the model that best matches a request denies the caller, the request now gets a `403` response. In 1.8, the request could fall through to a broader match, such as a wildcard model.

**Actions to take**: If callers relied on the broader match, add them to the authorization rules of the specific {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}, or remove that model. For more information, see [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}).

### Guardrail error responses follow `failureMode` {#v19-guardrail-error-status}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4798 -->

Guardrail calls treat non-2xx webhook and OpenAI Moderation responses as provider errors, so `failureMode` controls whether traffic is rejected or allowed through. In 1.8, agentgateway could read a verdict from an error response.

**Actions to take**: Make sure that your webhook returns its verdict with a `2xx` status code. Review the `failureMode` of each guard. For more information, see [Guardrails]({{< link-hextra path="/documentation/llm/guardrails/overview/" >}}).

### `isGlobalUnicast()` returns `true` for private IPv6 addresses {#v19-isglobalunicast-returns-true-for-private-ipv6-addresses}

The `isGlobalUnicast()` CEL function now returns `true` for IPv6 unique local addresses (`fc00::/7`). Previously, the function returned `false`. Authorization rules that use this function to block private IPv6 clients now allow those clients. Before you upgrade, change these rules to check the private ranges instead, such as `cidr("fc00::/7").containsIP(source.address)`. The result for private IPv4 addresses is still `true`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

### Custom RBAC needs access to `udproutes` {#v19-udproute-rbac}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4758 -->

The controller now watches `UDPRoute` resources. If you set `rbac.create: false` in the Helm chart and your roles do not include `udproutes`, the 1.9 controller never becomes ready.

**Actions to take**: Before you upgrade, allow the controller to `get`, `list`, and `watch` `udproutes`, and to `patch` and `update` `udproutes/status`. For more information, see [Chart-created RBAC resources]({{< link-hextra path="/documentation/install/advanced/#rbac-create" >}}).

### Cross-namespace MCP selectors honor ReferenceGrants {#v19-mcp-selector-targets-require-referencegrant-for-cross-namespace-services}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4712 -->

An MCP target that selects Services in other namespaces now follows the gateway's backend reference policy. By default, a Service only appears in the target list if its namespace has a `ReferenceGrant` that allows the {{< reuse "agw-docs/snippets/backend.md" >}} to reference it. Otherwise, the Service is left out without an error, and the backend status stays `Accepted`. Services in the backend's own namespace are unaffected.

**Actions to take**: Before you upgrade, add a `ReferenceGrant` in the namespace of each selected Service. For more information, see [Dynamic MCP]({{< link-hextra path="/documentation/mcp/dynamic-mcp/#cross-namespace" >}}).

### Route rules with an invalid filter return `500` {#v19-incompatible-filters}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5149 -->

If a route rule has a filter that agentgateway cannot apply, requests that match the rule now get a `500` response. In 1.8, the rule was dropped, so requests could match another rule.

**Actions to take**: Look for routes with the `ResolvedRefs=False` condition and the `IncompatibleFilters` reason, and fix the filters.

### File-based GCP external account credentials in Secrets are rejected {#v19-file-based-gcp-external-account-credentials-in-secrets-are-rejected}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4843 -->

GCP Secret credentials that use `credential_source.file` or `credential_source.executable`, including nested `source_credentials`, are now rejected.

**Actions to take**: Use a Secret credential JSON without those sources, or omit `secretRef` and configure ambient GCP credentials on the gateway. For more information, see [GCP authentication]({{< link-hextra path="/documentation/security/backend-authn/providers/gcp/" >}}).

### Removed and deprecated {#v19-removed}

- **Debounce settings renamed**: The controller no longer reads the `KGW_DEBOUNCE_AFTER` and `KGW_DEBOUNCE_MAX` environment variables. Use `AGW_DEBOUNCE_AFTER` and `AGW_DEBOUNCE_MAX` instead. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4673 -->
- **Legacy AI backends**: Existing AI backends continue to work. For new configurations, use {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} so clients can select models by name on a shared endpoint. For more information, see [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4840 -->

### Other behavior changes {#v19-behavior-changes}

- **Proxies restart once**: When you upgrade the controller, every Gateway proxy rolls out again because its rendered configuration changes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4853 -->
- **The oldest route wins**: When two HTTPRoutes or GRPCRoutes match a request equally well, the oldest route now wins, as the Gateway API requires. If you delete and re-create a route, it becomes the newest. For more information, see [Route precedence]({{< link-hextra path="/documentation/traffic-management/match/#route-precedence" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4989 -->
- **MCP sessions belong to a user**: Only the user who opened a stateful MCP session can resume it. Requests from any other user get a `404` response. During a rolling upgrade, a session that starts on 1.9 also gets a `404` response from replicas that still run 1.8. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5173 -->
- **Unverified emails**: If a JWT sets `email_verified` to `false`, `agentgateway.user` now uses `jwt.sub` instead of `jwt.email`. Logs, analytics, and authorization rules that use the attribute see the new value. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5174 -->
- **Commented htpasswd entries**: Basic authentication ignores htpasswd lines that start with `#`. In 1.8, a commented entry such as `#user:hash` still accepts the username `#user`. Until you upgrade, delete the line to revoke the credential. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4997 -->
- **SNI in network authorization**: On HTTPS listeners, `destination.hostname` is now set in network authorization rules. A `Deny` rule on the hostname can start to block connections, and a `Require` rule can start to match. For more information, see [Network authorization]({{< link-hextra path="/documentation/security/network-authorization/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4660 -->
- **Repeated headers in external authorization**: HTTP authorization checks now include every value of a repeated header, joined with a comma. In 1.8, they included only the first value. Update authorization services that compare the header to one exact value. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4854 -->
- **OpenAI stored state**: Responses requests that agentgateway converts to another format now get a `400` response if they set `previous_response_id`, `conversation`, or `prompt`. Send the full history in `input` instead. For more information, see [OpenAI stored state]({{< link-hextra path="/integrations/llm/providers/custom/#openai-stored-state" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4953 -->
- **Models removed from the cost catalog**: The built-in catalog no longer has prices for some models, such as `gpt-5`, `o3`, `claude-sonnet-4-5`, and `gemini-2.5-pro`. Requests to these models have no cost. To keep prices, add the models to a catalog overlay. For more information, see [How catalog sources combine]({{< link-hextra path="/documentation/llm/cost-controls/costs/#catalog-precedence" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4620 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4960 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5082 -->
- **MCP error codes**: Backend authorization denials now return HTTP `403` instead of `500`. Unknown tools on a virtual MCP server now return `400` instead of `500`. Update alerts that count `500` responses. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4780 -->
- **Text access logs**: Values from clients and upstreams, such as request paths and token claims, are now quoted and escaped when needed, so they cannot add log lines or fields. Update log parsers that expect raw values. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4614 -->
- **P-384 keys**: Certificate keys that agentgateway generates now use P-384 instead of P-256. This applies to Istio mTLS and to the certificates that the control plane creates for xDS. For more information, see [TLS encryption]({{< link-hextra path="/documentation/install/tls/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4747 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4683 -->
- **Stricter CRD validation**: The Kubernetes API server now rejects integers that are out of range and invalid resource quantities in agentgateway resources. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4859 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4929 -->

## 🌟 New features {#v19-new-features}

### OIDC on Kubernetes {#v19-oidc}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4768 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4797 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4800 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4827 -->

You can now add OIDC sign-in to an application with an {{< reuse "agw-docs/snippets/policy.md" >}}. The controller discovers the provider's endpoints and signing keys from the issuer URL. Agentgateway handles browser sign-in and can renew sessions automatically when the provider supports ID token refresh.

The following example protects the `app` HTTPRoute. With `SessionOrBearer`, users can sign in through their browser and API clients can send a bearer JWT from the same issuer with `my-app` in its audience.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: app-oidc
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: app
  traffic:
    oidc:
      provider:
        issuer: https://login.example.com
      client:
        id: my-app
        secretRef:
          name: oidc-client
      redirectURI: https://app.example.com/oauth/callback
      credentials: SessionOrBearer
```

You can also add parameters to the login request and authenticate to the token endpoint with a private key. For more information, see [OIDC]({{< link-hextra path="/documentation/security/extauth/oidc/" >}}).

### LLM APIs and providers {#v19-llm}

- **More format translation**: Agentgateway can translate requests to the format that a provider supports, so you can switch providers without changing clients. In 1.9, translation keeps more of the original request and response, such as signed reasoning, tool calls, and usage. The following paths are new, for buffered and streaming requests. For each provider's support, see [Supported providers]({{< link-hextra path="/documentation/llm/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4704 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4810 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4812 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4885 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4958 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5049 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5053 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5054 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5061 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5062 -->
  - Chat Completions clients to Responses providers.
  - Responses clients to Anthropic Messages providers.
  - Responses clients to the native Gemini `generateContent` API.
  - Messages clients to the native Gemini `generateContent` API.
- **Databricks and Cloudflare Workers AI**: Both are now built-in providers. Set `spec.provider` to `Databricks` or `WorkersAI`. Databricks models are in the cost catalog. For more information, see [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}) and [Cloudflare Workers AI]({{< link-hextra path="/integrations/llm/providers/workersai/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4860 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4869 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5096 -->
- **Gemini embeddings and Interactions APIs**: Native `:embedContent` and `:batchEmbedContents` requests now route by model name. The Gemini and Vertex AI Interactions APIs are forwarded without conversion. For more information, see [Gemini]({{< link-hextra path="/documentation/llm/api-types/gemini/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5106 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4762 -->
- **Gemini and Vertex AI tool schemas**: Converted Chat Completions requests now send tool parameters as JSON Schema, which keeps keywords such as `$defs`, `$ref`, and `additionalProperties`. For more information, see [Gemini structured outputs]({{< link-hextra path="/integrations/llm/providers/gemini/#structured-outputs" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4612 -->
- **More context in Decisions**: Decisions requests to Gemini can include conversation history, tool calls, `input_json` instructions, and PDF data URLs. For more information, see [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/#requests-to-gemini" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4531 -->
- **Audio, image, and OCR formats for custom providers**: Custom providers can declare these API formats, with a path override for each one. For more information, see [Custom providers]({{< link-hextra path="/integrations/llm/providers/custom/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4665 -->
- **Retries for guardrails**: Agentgateway can retry calls to prompt guards. Webhook guards also accept `policies`, including `retry`. For example, you can give a moderation check up to three tries on `429` or `503` without retrying the entire model request. For more information, see [Retry provider calls]({{< link-hextra path="/documentation/llm/guardrails/overview/#retry" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4544 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4693 -->
- **Custom rejection bodies for guardrails**: Set `bodyExpression` to build the response body with a CEL expression, such as to include details from the guard. For more information, see [Build the body with CEL]({{< link-hextra path="/documentation/llm/guardrails/overview/#body-expression" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5112 -->
- **Azure Content Safety thresholds**: Set `categoryThresholds` to use a different severity threshold for each category. For more information, see [Set category thresholds]({{< link-hextra path="/documentation/llm/guardrails/azure-content-safety/#category-thresholds" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4600 -->

### Model discovery and pricing {#v19-catalog}

- **Prices and reasoning efforts in `/v1/models`**: Clients can read per-token prices and supported reasoning effort levels from `/v1/models` when the catalog has them. For more information, see [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5056 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5059 -->
- **Cost lookup status in CEL**: Use `llm.costStatus` to check whether the catalog has a price for a request. For more information, see [Monitor catalog lookups]({{< link-hextra path="/documentation/llm/cost-controls/costs/#monitor-catalog-lookups" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4557 -->

### MCP {#v19-mcp}

- **List caching**: Agentgateway can answer `tools/list` requests from a cache and save a round trip to the MCP server. This also works for prompts, resources, resource templates, and skills. For private lists or servers that don't provide a cache lifetime, configure `listCache` on the MCP target. The following example caches results for up to five minutes per authenticated user. For more information, see [List response caching]({{< link-hextra path="/documentation/mcp/virtual/#list-response-caching" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->

  ```yaml
  listCache:
    ttl: 5m
    key: jwt.sub
  ```

- **Confidential clients in MCP authentication**: Set `clientSecretRef` in `spec.traffic.jwtAuthentication.mcp` for identity providers that require a client secret, such as Microsoft Entra ID. For more information, see [Entra ID]({{< link-hextra path="/documentation/mcp/auth/entra/#confidential-client" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5156 -->

### Traffic management {#v19-traffic-management}

- **Concurrency limits per user and model**: The new `spec.traffic.rateLimit.concurrency` policy counts requests until the response finishes or the client disconnects, including while the model is streaming. Requests over any limit get a `429`. Each replica keeps its own counters. For more information, see [Concurrency limits by key]({{< link-hextra path="/documentation/resiliency/connection/#concurrency" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3350 -->
- **UDP routing**: Agentgateway now proxies UDP traffic with the Gateway API `UDPRoute`. TCP and UDP listeners can share a port, so a DNS service can handle both protocols on port 53. For more information, see [UDP listeners]({{< link-hextra path="/documentation/setup/listeners/udp/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4758 -->
- **More CEL functions**: CEL expressions support `cel.bind()` and more functions for lists, strings, and IP addresses. For more information, see [Additional functions]({{< link-hextra path="/reference/cel/variables/#additional-functions" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

### Security and identity {#v19-security}

- **Post-quantum key exchange by default**: Agentgateway already supported hybrid post-quantum key exchange on incoming TLS connections. In 1.9, the gateway also offers `X25519MLKEM768` first on TLS 1.3 connections to backends. Backends can still select a classical group. You can also turn on `MLKEM1024` for key exchange. For more information, see [Post-quantum key exchange]({{< link-hextra path="/documentation/security/backendtls/#post-quantum" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4670 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4677 -->
- **TLS handshake details in CEL**: Log `source.tls.version` and `source.tls.keyExchangeGroup` to see what each client negotiated before you tighten your listener policy. For more information, see [Variables and functions]({{< link-hextra path="/reference/cel/variables/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4785 -->
- **OAuth client credentials for backends**: With `spec.backend.auth.oauthClientCredentials`, agentgateway can use its own credentials to get an OAuth access token for a backend. For more information, see [Client credentials grant]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/standard/#client-credentials" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4861 -->
- **Claims from the request in signed JWTs**: For backends that accept signed JWTs, derive claims from the request with `jwtSign.claimExpressions`, and use `requiredClaims` to reject requests with missing values. For more information, see [Add per-request claims]({{< link-hextra path="/documentation/security/backend-authn/jwt-sign/#add-per-request-claims" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4776 -->
- **Authorization response body in metadata**: HTTP external authorization metadata expressions can read `response.body` from the authorization service, without buffering the response from your backend. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4646 -->
- **SPIFFE federation**: Choose which federated trust domains each listener accepts with the `agentgateway.dev/spiffe-additional-trust-domains` TLS option. The SPIFFE Workload API supplies the trust bundles. For more information, see [Use SPIFFE identities]({{< link-hextra path="/documentation/setup/listeners/mtls/#spiffe" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3325 -->
- **Restricted pod security**: The controller and proxy pods now meet the Kubernetes restricted Pod Security Standard by default. For more information, see [Pod security defaults]({{< link-hextra path="/documentation/install/advanced/#pod-security-defaults" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4623 -->

### Observability {#v19-observability}

- **OpenTelemetry naming**: Set `config.otelAttributeNames` to `latest` to use standard OpenTelemetry names where available and `agw.*` for gateway-specific attributes. Use `duplicate` to emit both sets while migrating dashboards. The default is `legacy`. For more information, see [Latest attribute names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#latest-attribute-names" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4823 -->
- **OTLP exports**: Tune batch sizes, flush intervals, queue limits, retries, and export concurrency for traces and access logs. Metrics count records dropped when the queue fills. For more information, see [Tune export and retries]({{< link-hextra path="/documentation/observability/access-logs/export/#tune-otlp-export-throughput" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4748 -->
- **Downstream connection gauge**: `agentgateway_downstream_connections_active` reports open client connections and UDP sessions. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5050 -->
- **Controller API metrics**: Control plane metrics include the latency and retries of requests to the Kubernetes API. For more information, see [Control plane metrics]({{< link-hextra path="/documentation/observability/metrics/control-plane/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4848 -->
- **Deprecated fields in status**: Policies that use the deprecated `spec.backend.mcp.authentication` field now report a `Deprecated` condition. Use `spec.traffic.jwtAuthentication.mcp` instead. For more information, see [Debug]({{< link-hextra path="/documentation/operations/debug/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5093 -->
- **xDS connection settings**: The controller now closes dead proxy connections with keepalive pings. To tune the interval, timeout, and connection age, set the `AGW_XDS_*` environment variables. For more information, see [xDS connections]({{< link-hextra path="/documentation/install/advanced/#xds-connections" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4673 -->

## 🐛 Fixes {#v19-fixes}

**LLM**

- Response webhook guards can use `llm.requestModel` and `llm.originalModel` in header expressions. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4594 -->
- Bedrock now filters unsupported `anthropic-beta` values from native Messages requests, so that clients such as Claude Code no longer fail. To change the allowlist, see [Filter Anthropic beta headers]({{< link-hextra path="/integrations/llm/providers/bedrock/#anthropic-beta-headers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4666 -->
- Token count requests for Claude models on Bedrock Runtime now always return a local estimate. Bedrock Claude requests that turn thinking off now work for models that require thinking. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4311 -->
- CEL expressions that depend on `request.body` now receive the body for requests that name the model in the path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4636 -->
- Chat Completions custom tool calls now use the `custom` field, as OpenAI sends them, instead of `custom_tool`. Previously, a request or provider reply that carried a custom tool call in the OpenAI format failed to parse. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4687 -->
- Custom tool call history that is converted for Chat Completions providers now pairs each output with the matching call. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4643 -->
- Request guardrails now check predicted output in `prediction.content`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5033 -->
- Request guardrails now check text that carries a signature. Only signed thinking is skipped, because providers reject it if it changes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5159 -->
- On routes that detect the request format, body policies now also apply when the `Content-Type` header has parameters, such as `application/json; charset=utf-8`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5175 -->
- Chat Completions requests with function tools to GPT-6 models now set `reasoning_effort` to `none`, so that OpenAI no longer rejects them. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4961 -->
- Claude requests on Vertex AI keep a stable field order, which avoids prompt cache misses. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4386 -->
- Vertex AI now accepts eight more Anthropic beta labels from clients such as Claude Code. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4770 -->
- Converted Anthropic replies that stop with `schema_enforcement_failed` now return an error instead of a successful completion. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5082 -->
- Model aliases now apply before request body policies on routes that detect the request format. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4705 -->
- Gemini and Vertex AI requests that include the `$alt=json;enum-encoding=int` query parameter are now recognized, so prompt guards apply to them. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4559 -->
- Virtual models support Vertex AI embedding batches. Multipart requests with more than one `model` field are rejected. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4613 -->
- Embeddings responses without `prompt_tokens`, such as from Voyage AI, no longer fail to parse. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5168 -->
- Converted Messages replies keep empty tool results, refusals, and stop reasons, and leave out tool calls with truncated arguments. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4642 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4690 -->
- Native `rawPredict` routes use the model from the request path when the body has a different `model` value. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4857 -->
- Memory use no longer grows when concurrent requests use many prompt guard regex patterns. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4994 -->
- Converted Responses streams now send `response.failed` when the provider's stream ends with an error. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4789 -->
- Streamed Chat Completions requests to Azure OpenAI record the response model, ID, and service tier. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4661 -->
- Streamed Responses from Gemini keep thought signatures on tool calls, so that the next turn of a tool loop works. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4624 -->
- Vendor guardrails skip blank text, so that Google Model Armor no longer returns `503` for tool call responses with blank reasoning content. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4524 -->
- Virtual models that a route targets stay on that route. Redirects keep the client's original query string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4631 -->
- Bedrock models now honor `spec.bedrock.endpointPreference` on an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4985 -->
- Conditional virtual models now report an `Invalid` status when a `when` expression is not valid CEL. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4801 -->

**MCP and A2A**

- On a virtual MCP server, a target that does not support a list method now contributes an empty list instead of failing the whole request. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4741 -->
- MCP requests that repeat the `Mcp-Method`, `Mcp-Name`, `MCP-Protocol-Version`, or `Mcp-Session-Id` header are rejected. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4940 -->
- MCP response transformations can read `mcpGuardrails` metadata from MCP guardrail processors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4634 -->
- Modern MCP clients can now connect to stdio and SSE targets that do not support `server/discover`, instead of getting `503` errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4453 -->
- Retry policies now retry MCP upstream connection failures. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4699 -->
- Well-known OAuth paths that agentgateway does not serve now return `404` before they reach an MCP backend. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4611 -->
- Stateful MCP sessions now return HTTP `404` when their upstream endpoint leaves the Service, so that MCP clients start a new session. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4710 -->
- A2A agent cards keep correct addresses when the discovery URL or the agent's URL has query parameters. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5101 -->

**Traffic management**

- When an external processor returns an error, `FullDuplexStreamed` processing now aborts the transfer, so that clients and upstreams do not treat a truncated body as complete. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4900 -->
- If agentgateway cannot read the request body that it needs to select a route, the client now gets a `400` response instead of `404`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4783 -->
- Dynamic tunnel proxy targets now enforce the loopback destination block, and IPv6 backend addresses in brackets resolve. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4832 -->
- Host matching ignores a trailing dot, so that `example.com.` and `example.com` match the same listeners and routes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5151 -->
- Retry policies that set only `condition` or `precondition`, and empty CORS policies, no longer fail translation. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4856 -->
- CEL expressions now see headers with bytes that are not valid UTF-8, with the invalid bytes replaced. Previously, these headers appeared to be missing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5176 -->

**Security**

- Basic authentication accepts htpasswd data with Windows line endings or trailing spaces. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->
- CEL expressions in backend authentication, authorization, and LLM routing now have access to all of the request variables that they use. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4852 -->
- JWT authentication skips keys that are unsupported or not meant for signing, instead of rejecting the whole key set. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4682 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5028 -->
- Mismatched TLS versions and cipher suites now return a configuration error instead of causing a panic. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4794 -->
- OAuth token responses can encode `expires_in` as a numeric string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4998 -->
- When several policies match a remote fetch, such as for a JWKS, the controller skips policies without `spec.backend.tls`, so that another policy can supply the TLS settings. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4933 -->
- Frontend TLS validation now checks the CA bundle in `ca.crt` and rejects malformed bundles. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4930 -->
- JWKS fetches can use a ClusterTrustBundle from the `caCertificateRefs` of a BackendTLSPolicy. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4656 -->
- JWKS fetches now work through a tunnel proxy when the URL is an inline `https` address. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5147 -->
- Secrets with values that are not valid UTF-8 are now rejected for basic authentication, API keys, and OIDC client secrets. The policy status names the Secret and key to fix. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4941 -->

**Operations and observability**

- Access logs that read `response.body` now record the body that external processing returned. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5029 -->
- Gateways now report `Programmed=False` with the reason `DeploymentFailed` and the underlying error when a required resource is unavailable. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4494 -->
- Policies that are partially valid now report `Attached=True` when their valid parts attach to all targets. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4804 -->
- OTLP export timeouts now include the time to read the response, so that a slow collector cannot exceed the deadline. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4972 -->
- Embedding requests record `gen_ai.request.encoding_formats` as an array, such as `["float"]`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4756 -->
