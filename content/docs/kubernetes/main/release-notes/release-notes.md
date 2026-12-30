---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway on Kubernetes release.
---

Review the release notes for agentgateway on Kubernetes.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v19-highlights}

Before you upgrade, also review the [breaking changes](#v19-breaking-changes).

- **[Browser login on Kubernetes](#v19-oidc)**: Add OpenID Connect (OIDC) sign-in to an application with a policy, and let API clients use bearer tokens on the same route.
- **[More LLM providers and formats](#v19-llm)**: Use Chat Completions, Responses, or Messages with more providers. Agentgateway now supports Databricks and Cloudflare Workers AI directly.
- **[MCP list caching](#v19-mcp)**: Cache tool lists at the gateway, per user or shared.
- **[UDP routing and concurrency limits](#v19-traffic-management)**: Route UDP traffic such as DNS with the Gateway API `UDPRoute`, and cap in-flight requests per user, model, or any CEL key.
- **[Stronger security defaults](#v19-security)**: Backends are offered hybrid post-quantum key exchange first, generated keys use P-384, and proxies meet the restricted Pod Security Standard.

## 🔥 Breaking changes {#v19-breaking-changes}

Changes to basic authentication and MCP caching can weaken access control without warning.

Use the following table to find the changes that affect your environment. For the upgrade steps, see [Upgrade]({{< link-hextra path="/documentation/operations/upgrade/" >}}).

| Change | Affects you if you use | Action |
| -- | -- | -- |
| [First htpasswd entry](#v19-htpasswd-first-entry) | htpasswd data that lists a user more than once | Keep only the current entry for each user. |
| [Shared MCP lists](#v19-mcp-shared-lists) | Per-user MCP lists with a positive `ttlMs` | Set `cacheScope: private` in the server's list responses. |
| [Pinned proxy images](#v19-pinned-proxy-image) | A 1.8 proxy image pinned in {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} | Update the image together with the controller. |
| [Model authorization](#v19-model-authorization-final) | Authorization on a model that a broader model also matches | Allow the callers on the most specific model. |
| [Guardrail errors](#v19-guardrail-error-status) | Webhook or OpenAI Moderation guardrails | Return verdicts with a `2xx` status, and review `failureMode`. |
| [Private IPv6 addresses](#v19-isglobalunicast-returns-true-for-private-ipv6-addresses) | `isGlobalUnicast()` to block private IPv6 clients | Check for `fc00::/7` explicitly. |
| [P-384 keys](#v19-generated-tls-certificates-use-p-384-by-default) | Istio mTLS or TLS interception with peers that need P-256 | Set `ECC_CURVE=P256` on the proxy. |
| [RBAC for `udproutes`](#v19-udproute-rbac) | `rbac.create: false` in a cluster that serves UDPRoute | Add access to `udproutes`, or the controller cannot become ready. |
| [Cross-namespace MCP selectors](#v19-mcp-selector-targets-require-referencegrant-for-cross-namespace-services) | MCP targets that select Services in other namespaces | Add a `ReferenceGrant` in each Service namespace. |
| [Invalid route filters](#v19-incompatible-filters) | Routes with the `IncompatibleFilters` reason in their status | Fix the filters. |
| [GCP external account credentials](#v19-file-based-gcp-external-account-credentials-in-secrets-are-rejected) | GCP Secrets with file or executable credential sources | Use another credential source. |
| [Route precedence](#v19-oldest-route) | Several HTTPRoutes or GRPCRoutes with equally specific matches | Give each route a distinct match. |
| [Unverified emails](#v19-unverified-emails) | JWTs with `email_verified: false`, and rules or dashboards that match users by email | Match on the subject, or verify the addresses. |
| [SNI in network authorization](#v19-sni-network-authorization) | `destination.hostname` in network authorization rules on HTTPS listeners | Review the rules. |
| [Repeated headers](#v19-extauth-repeated-headers) | HTTP external authorization services that compare a header to one exact value | Handle comma-separated values. |
| [OpenAI stored state](#v19-openai-stored-state) | `previous_response_id`, `conversation`, or `prompt` in Responses requests to providers that need conversion | Send the full history in `input`. |
| [Models without a price](#v19-catalog-models) | Cost tracking for older models | Add missing prices to a catalog overlay. |
| [MCP error codes](#v19-mcp-error-codes) | Alerts or clients that rely on `500` responses from MCP | Update the expected status codes. |
| [Text access logs](#v19-text-access-logs) | Parsers for text access logs | Handle quoted and escaped values. |
| [Stricter CRD validation](#v19-crd-validation) | Out-of-range integers or invalid resource quantities in agentgateway resources | Fix the values. |
| [Debounce variables](#v19-debounce) | `KGW_DEBOUNCE_AFTER` or `KGW_DEBOUNCE_MAX` | Rename the variables to `AGW_DEBOUNCE_*`. |
| [Other behavior changes](#v19-behavior-changes) | Stateful MCP sessions, commented htpasswd entries, or the admin interface | No action is needed. |

### Basic authentication uses the first htpasswd entry {#v19-htpasswd-first-entry}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->

In 1.8, the last entry for each user set the password. If you added new passwords at the end, the old passwords work again and the new ones fail.

**Actions to take**: Before you upgrade, remove the outdated entries for each user from your Secrets and policies. See [Basic authentication]({{< link-hextra path="/documentation/security/extauth/basic/" >}}).

### MCP list responses with a positive TTL are shared by default {#v19-mcp-shared-lists}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->

If an MCP server sets a positive `ttlMs` without a `cacheScope`, agentgateway shares the cached list across callers. **One user can see another user's list.**

**Actions to take**: For per-user lists, set `cacheScope: private` in the server's responses. See [List response caching]({{< link-hextra path="/documentation/mcp/virtual/#list-response-caching" >}}).

### Pinned 1.8 proxy images lose MCP session encryption {#v19-pinned-proxy-image}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5006 -->

The 1.9 controller mounts the managed session key as a file, which 1.8 proxies cannot read. If {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} pins the proxy to a 1.8 image, MCP session IDs from that proxy are no longer encrypted, and existing sessions stop working.

**Actions to take**: Update the pinned `image.tag` or `image.digest` together with the controller. If you must keep the 1.8 image for a while, set the `SESSION_KEY` environment variable on the proxy.

### A model's authorization rules are final {#v19-model-authorization-final}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4944 -->

If the best matching model denies the caller, the request now gets a `403` response. In 1.8, it could fall through to a broader match, such as a wildcard model.

**Actions to take**: If callers relied on the broader match, add them to the authorization rules of the specific {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}, or remove that model. See [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}).

### Guardrail error responses follow `failureMode` {#v19-guardrail-error-status}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4798 -->

If a webhook or OpenAI Moderation returns a status other than `2xx`, `failureMode` now decides whether to allow the request. In 1.8, agentgateway could read a verdict from an error response.

**Actions to take**: Return verdicts with a `2xx` status, and review the `failureMode` of each guard. See [Guardrails]({{< link-hextra path="/documentation/llm/guardrails/overview/" >}}).

### `isGlobalUnicast()` returns `true` for private IPv6 addresses {#v19-isglobalunicast-returns-true-for-private-ipv6-addresses}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

The CEL function now returns `true` for IPv6 unique local addresses (`fc00::/7`), as it already did for private IPv4 addresses. A rule that uses `isGlobalUnicast()` to block private clients no longer blocks private IPv6 clients.

**Actions to take**: To block private IPv6 clients, check the range directly with `cidr("fc00::/7").containsIP(source.address)`.

### Generated TLS certificates use P-384 by default {#v19-generated-tls-certificates-use-p-384-by-default}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4747 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4683 -->

Keys that the proxy generates for Istio mTLS and TLS interception now use P-384 instead of P-256. The controller also uses P-384 for its [xDS certificates]({{< link-hextra path="/documentation/install/tls/" >}}), which needs no action.

**Actions to take**: To keep P-256 on the proxy, set the `ECC_CURVE` environment variable to `P256` in `spec.env` of your {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}. See [Built-in customization]({{< link-hextra path="/documentation/setup/customize/options/#built-in" >}}).

### Custom RBAC needs access to `udproutes` {#v19-udproute-rbac}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4758 -->

If the cluster serves UDPRoute, the controller must list and watch these resources to become ready. The Helm chart grants access by default.

**Actions to take**: If you set `rbac.create: false`, add the UDPRoute read and status permissions to your ClusterRole. See [Chart-created RBAC resources]({{< link-hextra path="/documentation/install/advanced/#rbac-create" >}}).

### Cross-namespace MCP selectors honor ReferenceGrants {#v19-mcp-selector-targets-require-referencegrant-for-cross-namespace-services}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4712 -->

If an MCP target selects Services in another namespace, that namespace now needs a `ReferenceGrant` for the {{< reuse "agw-docs/snippets/backend.md" >}}. Without one, the Service is left out without an error, and the backend status stays `Accepted`.

**Actions to take**: Add a `ReferenceGrant` in the namespace of each selected Service. See [Dynamic MCP]({{< link-hextra path="/documentation/mcp/dynamic-mcp/#cross-namespace" >}}).

### Route rules with an invalid filter return `500` {#v19-incompatible-filters}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5149 -->

If agentgateway cannot apply a filter, requests that match the rule now get a `500` response. In 1.8, they could match another rule.

**Actions to take**: Look for routes with the `ResolvedRefs=False` condition and the `IncompatibleFilters` reason, and fix the filters.

### File-based GCP external account credentials in Secrets are rejected {#v19-file-based-gcp-external-account-credentials-in-secrets-are-rejected}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4843 -->

GCP Secret credentials that use `credential_source.file` or `credential_source.executable`, including nested `source_credentials`, are now rejected.

**Actions to take**: Use a Secret credential JSON without those sources, or omit `secretRef` and configure ambient GCP credentials on the gateway. See [GCP authentication]({{< link-hextra path="/documentation/security/backend-authn/providers/gcp/" >}}).

### The oldest route wins a tie {#v19-oldest-route}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4989 -->

When two HTTPRoutes or GRPCRoutes match a request equally well, the oldest route now wins, as the Gateway API requires. In 1.8, the route name decided. If you delete and re-create a route, it becomes the newest.

**Actions to take**: Give each route a distinct hostname, path, or header match. See [Route precedence]({{< link-hextra path="/documentation/traffic-management/match/#route-precedence" >}}).

### `agentgateway.user` no longer uses unverified emails {#v19-unverified-emails}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5174 -->

If a JWT sets `email_verified` to `false`, `agentgateway.user` now uses `jwt.sub` instead of `jwt.email`. The change affects logs, analytics, and authorization rules.

**Actions to take**: Update rules and dashboards that match these users by email, or verify the addresses in your identity provider.

### Network authorization reads the SNI on HTTPS listeners {#v19-sni-network-authorization}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4660 -->

HTTPS listeners now set `destination.hostname`. A `Deny` rule on it can start to block connections, and a `Require` rule can start to match.

**Actions to take**: Review the rules that use `destination.hostname`. See [Network authorization]({{< link-hextra path="/documentation/security/network-authorization/" >}}).

### External authorization receives every value of a repeated header {#v19-extauth-repeated-headers}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4854 -->

HTTP authorization checks now join the values of a repeated header with commas. In 1.8, they included only the first value.

**Actions to take**: Update authorization services that compare the header to one exact value.

### Converted Responses requests reject OpenAI stored state {#v19-openai-stored-state}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4953 -->

If agentgateway converts a Responses request to another format, the request now gets a `400` response if it sets `previous_response_id`, `conversation`, or `prompt`.

**Actions to take**: Send the full history in `input` instead. See [OpenAI stored state]({{< link-hextra path="/integrations/llm/providers/custom/#openai-stored-state" >}}).

### The cost catalog drops some older models {#v19-catalog-models}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4620 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4960 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/5082 -->

The built-in catalog no longer has prices for some models, such as `gpt-5` and `o3` from OpenAI, `claude-sonnet-4-5` from Anthropic, and `gemini-2.5-pro` on Vertex AI. Agentgateway cannot calculate costs for these models without a price.

**Actions to take**: To keep prices, add the models to a catalog overlay. See [How catalog sources combine]({{< link-hextra path="/documentation/llm/cost-controls/costs/#catalog-precedence" >}}).

### MCP errors return more specific status codes {#v19-mcp-error-codes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4780 -->

Backend authorization denials now return HTTP `403` instead of `500`. Unknown tools on a virtual MCP server now return `400` instead of `500`.

**Actions to take**: Update alerts that count `500` responses.

### Text access logs quote and escape values {#v19-text-access-logs}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4614 -->

Request paths, token claims, and other outside values are now quoted and escaped when needed, so they cannot add log lines or fields.

**Actions to take**: Update log parsers that expect raw values.

### CRDs reject out-of-range integers and invalid quantities {#v19-crd-validation}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4859 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4929 -->

The Kubernetes API server now rejects these values in agentgateway resources. The controller also checks quantities in {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} overlays.

**Actions to take**: Fix any values that are rejected when you next apply the resources.

### The `KGW_DEBOUNCE_*` variables are removed {#v19-debounce}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4673 -->

The controller no longer reads the `KGW_DEBOUNCE_AFTER` and `KGW_DEBOUNCE_MAX` environment variables.

**Actions to take**: Use `AGW_DEBOUNCE_AFTER` and `AGW_DEBOUNCE_MAX` instead.

### Other behavior changes {#v19-behavior-changes}

- **MCP sessions belong to a user**: Only the user who opened a stateful MCP session can resume it. Other users get a `404`, and so do 1.9 sessions that reach a 1.8 replica during a rolling upgrade. No action is needed, because MCP clients then start a new session. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5173 -->
- **Commented htpasswd entries**: Basic authentication now ignores htpasswd lines that start with `#`. In 1.8, `#user:hash` was a working login for `#user`. No action is needed after you upgrade. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4997 -->
- **Admin interface requests**: By default, the proxy admin interface now returns `403` unless the `Host` and `Origin` headers are `localhost`, `127.0.0.1`, or `[::1]`. No action is needed if you use `kubectl port-forward` and open a `localhost` address. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5154 -->

## ⚠️ Deprecations {#v19-deprecations}

Existing configurations continue to work. Use the replacement for new configurations.

| Deprecated | Replacement |
| -- | -- |
| Legacy AI backends, with `spec.ai` in an {{< reuse "agw-docs/snippets/backend.md" >}} | {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}, so that clients can select models by name on a shared endpoint. See [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4840 --> |

## ⚒️ Installation and upgrade changes {#v19-installation-changes}

- **Proxy rollout**: The 1.9 controller replaces managed Gateway proxy pods. During the rollout, you might see both 1.8 and 1.9 pods. See [Upgrade]({{< link-hextra path="/documentation/operations/upgrade/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4853 -->
- **Restricted pod security**: The controller and proxy pods now meet the Kubernetes restricted Pod Security Standard by default. See [Pod security defaults]({{< link-hextra path="/documentation/install/advanced/#pod-security-defaults" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4623 -->
- **xDS connection settings**: The controller now closes dead proxy connections with keepalive pings. Tune them with the `AGW_XDS_*` environment variables. See [xDS connections]({{< link-hextra path="/documentation/install/advanced/#xds-connections" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4673 -->

## 🌟 New features {#v19-new-features}

### Security and identity {#v19-security}

- <span id="v19-oidc"></span>**OIDC on Kubernetes**: You can now add OIDC sign-in to an application with an {{< reuse "agw-docs/snippets/policy.md" >}}. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4768 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4797 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4800 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4827 -->

  In the following example, `SessionOrBearer` lets users sign in through their browser, and API clients send a bearer JWT from the same issuer.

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

  See [OIDC]({{< link-hextra path="/documentation/security/extauth/oidc/" >}}).

- **Post-quantum key exchange by default**: Agentgateway now offers `X25519MLKEM768` first on TLS 1.3 connections to backends, as it already did for incoming connections. Backends can still choose a classical group. See [Post-quantum key exchange]({{< link-hextra path="/documentation/security/backendtls/#post-quantum" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4670 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4677 -->
- **TLS handshake details in CEL**: Log `source.tls.version` and `source.tls.keyExchangeGroup` to see what each client negotiated. See [Variables and functions]({{< link-hextra path="/reference/cel/variables/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4785 -->
- **OAuth client credentials for backends**: With `spec.backend.auth.oauthClientCredentials`, agentgateway gets an OAuth access token for a backend with its own credentials. See [Client credentials grant]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/standard/#client-credentials" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4861 -->
- **Claims from the request in signed JWTs**: Derive claims from the request with `jwtSign.claimExpressions`, and reject requests with missing values with `requiredClaims`. See [Add per-request claims]({{< link-hextra path="/documentation/security/backend-authn/jwt-sign/#add-per-request-claims" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4776 -->
- **Authorization response body in metadata**: Metadata expressions for HTTP external authorization can read `response.body` from the authorization service. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4646 -->
- **SPIFFE federation**: Choose which federated trust domains each listener accepts with the `agentgateway.dev/spiffe-additional-trust-domains` TLS option. The SPIFFE Workload API supplies the trust bundles. See [Use SPIFFE identities]({{< link-hextra path="/documentation/setup/listeners/mtls/#spiffe" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3325 -->

### LLM {#v19-llm}

- **More format translation**: Translation now preserves more details, such as signed reasoning and tool calls. The following conversions support both buffered and streaming requests. See [Supported providers]({{< link-hextra path="/documentation/llm/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4704 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4810 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4812 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4885 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4958 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5049 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5053 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5054 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5061 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5062 -->
  - Chat Completions clients to Responses providers.
  - Responses clients to Anthropic Messages providers.
  - Responses clients to the native Gemini `generateContent` API.
  - Messages clients to the native Gemini `generateContent` API.
- **Prices and reasoning efforts in `/v1/models`**: Clients can read per-token prices and supported reasoning efforts from `/v1/models`. See [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5056 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5059 -->
- **Databricks and Cloudflare Workers AI**: Both are now built-in providers. Set `spec.provider` to `Databricks` or `WorkersAI`. Databricks models are in the cost catalog. See [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}) and [Cloudflare Workers AI]({{< link-hextra path="/integrations/llm/providers/workersai/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4860 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4869 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5096 -->
- **Gemini embeddings and Interactions APIs**: Native embedding requests now route by model name. Interactions API requests are forwarded without conversion. See [Gemini]({{< link-hextra path="/documentation/llm/api-types/gemini/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5106 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4762 -->
- **Gemini and Vertex AI tool schemas**: Converted Chat Completions requests keep more JSON Schema keywords in tool parameters, such as `$defs` and `$ref`. See [Gemini structured outputs]({{< link-hextra path="/integrations/llm/providers/gemini/#structured-outputs" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4612 -->
- **More context in Decisions**: Decisions requests to Gemini can include conversation history, tool calls, and PDFs. See [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/#requests-to-gemini" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4531 -->
- **Audio, image, and OCR formats for custom providers**: Custom providers can now declare these API formats. See [Custom providers]({{< link-hextra path="/integrations/llm/providers/custom/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4665 -->

### Guardrails {#v19-guardrails}

- **Retries for guardrails**: Agentgateway can retry calls to prompt guards and webhooks without retrying the entire model request. See [Retry provider calls]({{< link-hextra path="/documentation/llm/guardrails/overview/#retry" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4544 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4693 -->
- **Custom rejection bodies for guardrails**: Set `bodyExpression` to build the response body with CEL. See [Build the body with CEL]({{< link-hextra path="/documentation/llm/guardrails/overview/#body-expression" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5112 -->
- **Azure Content Safety thresholds**: Set a severity threshold for each category with `categoryThresholds`. See [Set category thresholds]({{< link-hextra path="/documentation/llm/guardrails/azure-content-safety/#category-thresholds" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4600 -->

### MCP {#v19-mcp}

- **List caching**: Agentgateway can cache lists of tools, prompts, resources, and skills. For private lists, or servers that set no cache lifetime, configure `listCache` on the MCP target. The following example caches lists per user for five minutes. See [List response caching]({{< link-hextra path="/documentation/mcp/virtual/#list-response-caching" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->

  ```yaml
  listCache:
    ttl: 5m
    key: jwt.sub
  ```

- **Confidential clients in MCP authentication**: Set `clientSecretRef` in `spec.traffic.jwtAuthentication.mcp` for identity providers that require a client secret, such as Microsoft Entra ID. See [Entra ID]({{< link-hextra path="/documentation/mcp/auth/entra/#confidential-client" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5156 -->

### Traffic management {#v19-traffic-management}

- **Concurrency limits per user and model**: The new `spec.traffic.rateLimit.concurrency` policy limits in-flight requests, including streaming ones. Requests over any limit get a `429`. Each replica counts separately. See [Concurrency limits by key]({{< link-hextra path="/documentation/resiliency/connection/#concurrency" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3350 -->
- **UDP routing**: Agentgateway now proxies UDP traffic with the Gateway API `UDPRoute`. TCP and UDP listeners can share a port, such as port 53 for DNS. See [UDP listeners]({{< link-hextra path="/documentation/setup/listeners/udp/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4758 -->
- **More CEL functions**: CEL expressions support `cel.bind()` and more functions for lists, strings, and IP addresses. See [Additional functions]({{< link-hextra path="/reference/cel/variables/#additional-functions" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

### Cost and budgets {#v19-budgets}

- **Cost lookup status in CEL**: Use `llm.costStatus` to check whether the catalog has a price for a request. See [Monitor catalog lookups]({{< link-hextra path="/documentation/llm/cost-controls/costs/#monitor-catalog-lookups" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4557 -->

### Observability {#v19-observability}

- **OpenTelemetry naming**: Set `config.otelAttributeNames` to `latest` to use standard OpenTelemetry names, or `duplicate` to emit both sets while you migrate. The default is `legacy`. See [Latest attribute names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#latest-attribute-names" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4823 -->
- **OTLP exports**: Tune batches, queues, retries, and concurrency for traces and access logs. See [Tune export and retries]({{< link-hextra path="/documentation/observability/access-logs/export/#tune-otlp-export-throughput" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4748 -->
- **Downstream connection gauge**: `agentgateway_downstream_connections_active` reports open client connections and UDP sessions. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5050 -->
- **Controller API metrics**: Control plane metrics include the latency and retries of requests to the Kubernetes API. See [Control plane metrics]({{< link-hextra path="/documentation/observability/metrics/control-plane/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4848 -->
- **Deprecated fields in status**: The new `Deprecated` status condition lists the deprecated prompt guard and MCP authentication fields in your resources, with their replacements. See [Debug]({{< link-hextra path="/documentation/operations/debug/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5093 -->

## 🐛 Fixes {#v19-fixes}

**LLM**

- Response webhook guards can use `llm.requestModel` and `llm.originalModel` in header expressions. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4594 -->
- Bedrock filters unsupported `anthropic-beta` values, so that clients such as Claude Code no longer fail. See [Filter Anthropic beta headers]({{< link-hextra path="/integrations/llm/providers/bedrock/#anthropic-beta-headers" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4666 -->
- Token count requests for Claude models on Bedrock Runtime now always return a local estimate. Bedrock Claude requests that turn thinking off now work for models that require thinking. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4311 -->
- CEL expressions that depend on `request.body` now receive the body for requests that name the model in the path. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4636 -->
- Chat Completions custom tool calls in the OpenAI format no longer fail to parse. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4687 -->
- Converted custom tool call history pairs each output with the matching call. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4643 -->
- Request guardrails now check predicted output in `prediction.content`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5033 -->
- Request guardrails now check signed text, except for signed thinking. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5159 -->
- On routes that detect the request format, body policies now also apply when the `Content-Type` header has parameters, such as `application/json; charset=utf-8`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5175 -->
- OpenAI no longer rejects Chat Completions requests with function tools to GPT-6 models. Agentgateway sets `reasoning_effort` to `none`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4961 -->
- Claude requests on Vertex AI keep a stable field order, which avoids prompt cache misses. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4386 -->
- Vertex AI now accepts eight more Anthropic beta labels from clients such as Claude Code. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4770 -->
- Converted Anthropic replies that stop with `schema_enforcement_failed` now return an error instead of a successful completion. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5082 -->
- Model aliases now apply before request body policies on routes that detect the request format. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4705 -->
- Prompt guards now apply to Gemini and Vertex AI requests with the `$alt=json;enum-encoding=int` query parameter. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4559 -->
- Virtual models support Vertex AI embedding batches. Multipart requests with more than one `model` field are rejected. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4613 -->
- Embeddings responses without `prompt_tokens`, such as from Voyage AI, no longer fail to parse. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5168 -->
- Converted Messages replies keep empty tool results, refusals, and stop reasons, and leave out tool calls with truncated arguments. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4642 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4690 -->
- Native `rawPredict` routes use the model from the request path when the body has a different `model` value. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4857 -->
- Memory use no longer grows when concurrent requests use many prompt guard regex patterns. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4994 -->
- Converted Responses streams now send `response.failed` when the provider's stream ends with an error. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4789 -->
- Streamed Chat Completions requests to Azure OpenAI record the response model, ID, and service tier. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4661 -->
- Streamed Responses from Gemini keep thought signatures, so that tool loops continue. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4624 -->
- Vendor guardrails skip blank text, which caused `503` errors from Google Model Armor. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4524 -->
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
- Stateful MCP sessions return `404` when their upstream endpoint leaves the Service, so that clients start a new session. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4710 -->
- A2A agent cards keep correct addresses when the discovery URL or the agent's URL has query parameters. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5101 -->

**Traffic management**

- When an external processor fails, `FullDuplexStreamed` processing aborts the transfer instead of ending with a truncated body. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4900 -->
- If agentgateway cannot read a request body that it needs for routing, the client gets a `400` response instead of `404`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4783 -->
- Dynamic tunnel proxy targets now enforce the loopback destination block, and IPv6 backend addresses in brackets resolve. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4832 -->
- Host matching ignores a trailing dot, so that `example.com.` and `example.com` match the same listeners and routes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5151 -->
- Retry policies that set only `condition` or `precondition`, and empty CORS policies, no longer fail translation. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4856 -->
- CEL expressions can read headers that are not valid UTF-8, instead of treating them as missing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5176 -->

**Security**

- Basic authentication accepts htpasswd data with Windows line endings or trailing spaces. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->
- CEL expressions in backend authentication, authorization, and LLM routing can read all of the request variables that they use. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4852 -->
- JWT authentication skips keys that are unsupported or not meant for signing, instead of rejecting the whole key set. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4682 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5028 -->
- Mismatched TLS versions and cipher suites now return a configuration error instead of causing a panic. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4794 -->
- OAuth token responses can encode `expires_in` as a numeric string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4998 -->
- When several policies match a JWKS or other remote fetch, the controller uses the one that has `spec.backend.tls`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4933 -->
- Frontend TLS validation now checks the CA bundle in `ca.crt` and rejects malformed bundles. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4930 -->
- JWKS fetches can use a ClusterTrustBundle from the `caCertificateRefs` of a BackendTLSPolicy. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4656 -->
- JWKS fetches now work through a tunnel proxy when the URL is an inline `https` address. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5147 -->
- Secrets with values that are not valid UTF-8 are now rejected for basic authentication, API keys, and OIDC client secrets. The policy status names the Secret and key to fix. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4941 -->

**Operations and observability**

- Access logs that read `response.body` now record the body that external processing returned. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5029 -->
- Gateways report `Programmed=False` and the underlying error when a required resource is unavailable. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4494 -->
- Policies that are partially valid now report `Attached=True` when their valid parts attach to all targets. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4804 -->
- OTLP export timeouts now include the time to read the response. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4972 -->
- Embedding requests record `gen_ai.request.encoding_formats` as an array, such as `["float"]`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4756 -->

For all fixes, see the [changelog](https://github.com/agentgateway/agentgateway/releases/tag/v1.9.0).
