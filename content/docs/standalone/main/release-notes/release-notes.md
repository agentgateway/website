---
title: Release notes
weight: 20
description: What's new, changed, and fixed in each agentgateway standalone release.
---

Review the release notes for agentgateway standalone.

> [!NOTE]
> For more details, review the [GitHub release notes in the agentgateway repository](https://github.com/agentgateway/agentgateway/releases).

## ✨ Highlights {#v19-highlights}

Before you upgrade, also review the [breaking changes](#v19-breaking-changes).

- **[One sign-in for LLM, MCP, and the UI](#v19-sign-in)**: Set up SSO or API keys once on the gateway, and choose what accepts them.
- **[A revamped UI](#v19-ui)**: Follow the UI prompts to add and test a model. Connect LLM and MCP clients from one page.
- **[More LLM providers and formats](#v19-llm)**: Use Chat Completions, Responses, or Messages with more providers. Agentgateway now supports Databricks and Cloudflare Workers AI directly.
- **[MCP list caching](#v19-mcp)**: Cache tool lists at the gateway, per user or shared. OpenAPI specs without `operationId` now load as tools.
- **[UDP routing and concurrency limits](#v19-traffic-management)**: Route UDP traffic such as DNS, and cap in-flight requests per user, model, or any CEL key.
- **[Stronger security defaults](#v19-security)**: Backends are offered hybrid post-quantum key exchange first, generated keys use P-384, and the admin port no longer serves the UI.

## 🔥 Breaking changes {#v19-breaking-changes}

Changes to listener names, basic authentication, MCP caching, and Helm security contexts can weaken security without warning.

Use the following table to find the changes that affect your environment. For the upgrade steps, see [Upgrade]({{< link-hextra path="/documentation/operations/upgrade/" >}}).

| Change | Affects you if you use | Action |
| -- | -- | -- |
| [Default listener names](#v19-default-listener-names) | Unnamed listeners under `binds`, or listener names that repeat | Name each listener, and use the names in your policies. |
| [First htpasswd entry](#v19-htpasswd-first-entry) | htpasswd data that lists a user more than once | Keep only the current entry for each user. |
| [Shared MCP lists](#v19-mcp-shared-lists) | Per-user MCP lists with a positive `ttlMs` | Set `cacheScope: private` in the server's list responses. |
| [UI on the admin port](#v19-admin-port-ui) | The UI on the admin port, `15000` by default | Serve the UI on a gateway. |
| [Model authorization](#v19-model-authorization-final) | Authorization on a model that a broader model also matches | Allow the callers on the most specific model. |
| [Guardrail errors](#v19-guardrail-error-status) | Webhook or OpenAI Moderation guardrails | Return verdicts with a `2xx` status, and review `failureMode`. |
| [Private IPv6 addresses](#v19-isglobalunicast-returns-true-for-private-ipv6-addresses) | `isGlobalUnicast()` to block private IPv6 clients | Check for `fc00::/7` explicitly. |
| [Azure Content Safety validation](#v19-azure-content-safety-validation) | Azure Content Safety guards | Set at least one supported check on each guard. |
| [P-384 keys](#v19-generated-tls-certificates-use-p-384-by-default) | Istio mTLS or TLS interception with peers that need P-256 | Set `config.eccCurve: P256`. |
| [Helm security contexts](#v19-helm-security-context) | `securityContext` in your Helm values | List every setting that you want to keep. |
| [Unverified emails](#v19-unverified-emails) | JWTs with `email_verified: false`, and rules or dashboards that match users by email | Match on the subject, or verify the addresses. |
| [SNI in network authorization](#v19-sni-network-authorization) | `destination.hostname` in network authorization rules on HTTPS listeners | Review the rules. |
| [Repeated headers](#v19-extauth-repeated-headers) | HTTP external authorization services that compare a header to one exact value | Handle comma-separated values. |
| [OpenAI stored state](#v19-openai-stored-state) | `previous_response_id`, `conversation`, or `prompt` in Responses requests to providers that need conversion | Send the full history in `input`. |
| [Budgets by key ID](#v19-budget-key-id) | Several API keys that have budgets and share an ID | Give each key its own ID. |
| [Models without a price](#v19-catalog-models) | Cost tracking or USD budgets for older models | Add missing prices to a catalog overlay. |
| [MCP error codes](#v19-mcp-error-codes) | Alerts or clients that rely on `500` responses from MCP | Update the expected status codes. |
| [Text access logs](#v19-text-access-logs) | Parsers for text access logs | Handle quoted and escaped values. |
| [Admin interface hostnames](#v19-admin-local-hosts) | The admin interface through a local proxy or a custom hostname | Send a local `Host` header. |
| [Config API validation](#v19-config-api-fields) | Scripts that write to the config resource API | Remove unsupported top-level fields. |
| [Effective configuration API](#v19-effective-config) | Scripts that call `/api/config/effective` | Use `/api/runtime` or `/api/config/resources`. |
| [`agctl` budget flags](#v19-agctl-budget-flags) | `agctl standalone keys create --budget` | Create the key, and then add budgets. |
| [Analytics groupings](#v19-analytics-groupings) | Scripts that call `agctl standalone analytics` | Read the histograms, or add `--distributions=false`. |
| [Other behavior changes](#v19-behavior-changes) | Stateful MCP sessions or commented htpasswd entries | No action is needed. |

### Unnamed listeners get new default names {#v19-default-listener-names}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4938 -->

The default name of a listener now includes its port. For example, `listener0` on port 8080 becomes `listener-8080-0`.

**A policy that targets the old name stops working without a warning.** Duplicate listener names, or names that match a gateway, now fail to load.

**Actions to take**: Give each listener under `binds` a unique `name`. Update the policies, dashboards, and log filters that use the old names. See [Listener names]({{< link-hextra path="/documentation/configuration/listeners/#listener-names" >}}).

### Basic authentication uses the first htpasswd entry {#v19-htpasswd-first-entry}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->

In 1.8, the last entry for each user set the password. If you added new passwords at the end, the old passwords work again and the new ones fail.

**Actions to take**: Before you upgrade, remove the outdated entries for each user. See [Basic authentication]({{< link-hextra path="/documentation/configuration/security/authentication/basic-authn/" >}}).

### MCP list responses with a positive TTL are shared by default {#v19-mcp-shared-lists}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->

If an MCP server sets a positive `ttlMs` without a `cacheScope`, agentgateway shares the cached list across callers. **One user can see another user's list.**

**Actions to take**: For per-user lists, set `cacheScope: private` in the server's responses. See [List response caching]({{< link-hextra path="/integrations/mcp/servers/virtual/#list-response-caching" >}}).

### Standalone no longer serves the UI on the admin port by default {#v19-admin-port-ui}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4771 -->

`http://localhost:15000/ui` now returns `404`. The admin API on the port still works.

**Actions to take**: Choose one of the following options.

* To serve the UI on a gateway, add a `ui` section to your configuration. Before you allow remote access, [secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}).
* To restore the 1.8 behavior, set the `ADMIN_UI_ENABLED=true` environment variable. This variable is not recommended, and might be removed in a future release. See [Launch the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}).

### A model's authorization rules are final {#v19-model-authorization-final}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4944 -->

If the best matching model denies the caller, the request now gets a `403` response. In 1.8, it could fall through to a broader match, such as a wildcard model.

**Actions to take**: If callers relied on the broader match, add them to the `authorization` rules of the specific model, or remove that model. See [Combine patterns]({{< link-hextra path="/documentation/llm/about/#combine-patterns" >}}).

### Guardrail error responses follow `failureMode` {#v19-guardrail-error-status}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4798 -->

If a webhook or OpenAI Moderation returns a status other than `2xx`, `failureMode` now decides whether to allow the request. In 1.8, agentgateway could read a verdict from an error response.

**Actions to take**: Return verdicts with a `2xx` status, and review the `failureMode` of each guard. See [Provider failures]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#provider-failures" >}}).

### `isGlobalUnicast()` returns `true` for private IPv6 addresses {#v19-isglobalunicast-returns-true-for-private-ipv6-addresses}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

The CEL function now returns `true` for IPv6 unique local addresses (`fc00::/7`), as it already did for private IPv4 addresses. A rule that uses `isGlobalUnicast()` to block private clients no longer blocks private IPv6 clients.

**Actions to take**: To block private IPv6 clients, check the range directly with `cidr("fc00::/7").containsIP(source.address)`.

### Empty Azure Content Safety guards fail to load {#v19-azure-content-safety-validation}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4803 -->

The configuration now fails to load if a guard has no check to run, or if a response guard sets `detectJailbreak`.

**Actions to take**: Set `analyzeText` on each guard, or `detectJailbreak` on request guards. See [Azure Content Safety]({{< link-hextra path="/documentation/llm/prompt-guards/azure-content-safety/" >}}).

### Generated TLS certificates use P-384 by default {#v19-generated-tls-certificates-use-p-384-by-default}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4747 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4683 -->

Keys that agentgateway generates for Istio mTLS and TLS interception now use P-384 instead of P-256.

**Actions to take**: To keep P-256, set `config.eccCurve: P256`. See [Choose the generated key curve]({{< link-hextra path="/documentation/configuration/static-configuration/#generated-key-curve" >}}).

### Helm `securityContext` values replace the defaults {#v19-helm-security-context}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4623 -->

In 1.8, Helm merged your `securityContext` values with the chart's defaults. In 1.9, your values replace them. **If you set only some fields, the container loses the other protections**, such as the read-only root filesystem and dropped capabilities.

**Actions to take**: List every setting that you want to keep. See [Common Helm values]({{< link-hextra path="/documentation/setup/install/helm/#common-helm-values" >}}).

### `agentgateway.user` no longer uses unverified emails {#v19-unverified-emails}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5174 -->

If a JWT sets `email_verified` to `false`, `agentgateway.user` now uses `jwt.sub` instead of `jwt.email`. The change affects logs, analytics, and authorization rules.

**Actions to take**: Update rules and dashboards that match these users by email, or verify the addresses in your identity provider.

### Network authorization reads the SNI on HTTPS listeners {#v19-sni-network-authorization}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4660 -->

HTTPS listeners now set `destination.hostname`. A `deny` rule on it can start to block connections, and a `require` rule can start to match.

**Actions to take**: Review the rules that use `destination.hostname`. See [Require TLS SNI]({{< link-hextra path="/documentation/configuration/security/authorization/network-authz/#require-tls-sni" >}}).

### External authorization receives every value of a repeated header {#v19-extauth-repeated-headers}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4854 -->

HTTP authorization checks now join the values of a repeated header with commas. In 1.8, they included only the first value.

**Actions to take**: Update authorization services that compare the header to one exact value.

### Converted Responses requests reject OpenAI stored state {#v19-openai-stored-state}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4953 -->

If agentgateway converts a Responses request to another format, the request now gets a `400` response if it sets `previous_response_id`, `conversation`, or `prompt`.

**Actions to take**: Send the full history in `input` instead. See [OpenAI stored state]({{< link-hextra path="/documentation/llm/api-types/responses/#openai-stored-state" >}}).

### Budgets follow the API key ID {#v19-budget-key-id}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4284 -->

If an API key has an ID, regenerating the key no longer resets its budget usage. Two keys with budgets cannot share an ID.

**Actions to take**: Give each key that has a budget its own ID. See [Rotate a virtual key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/#rotate-a-virtual-key" >}}).

### The cost catalog drops some older models {#v19-catalog-models}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4620 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/4960 -->
<!-- ref: https://github.com/agentgateway/agentgateway/pull/5082 -->

The built-in catalog no longer has prices for some models, such as `gpt-5` and `o3` from OpenAI, `claude-sonnet-4-5` from Anthropic, and `gemini-2.5-pro` on Vertex AI. Without a price, agentgateway cannot enforce USD budgets for these models.

**Actions to take**: To keep prices, add the models to a catalog overlay. See [Override catalog entries]({{< link-hextra path="/documentation/llm/cost-controls/costs/#override-catalog-entries" >}}).

### MCP errors return more specific status codes {#v19-mcp-error-codes}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4780 -->

Backend authorization denials now return HTTP `403` instead of `500`. Unknown tools on a virtual MCP server and missing OpenAPI path parameters now return `400` instead of `500`.

**Actions to take**: Update alerts that count `500` responses.

### Text access logs quote and escape values {#v19-text-access-logs}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4614 -->

Request paths, token claims, and other outside values are now quoted and escaped when needed, so they cannot add log lines or fields.

**Actions to take**: Update log parsers that expect raw values.

### The admin interface accepts only local hostnames {#v19-admin-local-hosts}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5154 -->

By default, the admin interface now returns `403` unless the `Host` and `Origin` headers are `localhost`, `127.0.0.1`, or `[::1]`.

**Actions to take**: If you reach the admin interface through a local proxy or a custom hostname, send a local `Host` header instead.

### The config resource API rejects unsupported fields {#v19-config-api-fields}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4641 -->

Write requests with unsupported top-level fields now fail. In 1.8, the API ignored the fields.

**Actions to take**: Remove unsupported fields from your write requests.

### The effective configuration API is removed {#v19-effective-config}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/5017 -->

The admin API no longer serves `/api/config/effective`.

**Actions to take**: Use `/api/runtime` to see the running configuration, or `/api/config/resources` to read the configuration. See [Config resources]({{< link-hextra path="/documentation/operations/config-resources/" >}}).

### Budget flags are removed from `agctl` {#v19-agctl-budget-flags}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4558 -->

The `agctl standalone keys create` command no longer has the `--budget` and `--budget-action` flags.

**Actions to take**: Create the key, and then add budgets when you [update the key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/#agctl-update" >}}).

### Analytics no longer groups by latency {#v19-analytics-groupings}

<!-- ref: https://github.com/agentgateway/agentgateway/pull/4928 -->

The `agctl standalone analytics` command can no longer group by `ttft` or `outputTokensPerSecond`. The output now includes two histogram columns by default.

**Actions to take**: Read the histogram columns instead of the removed groupings. If a script parses the output, add `--distributions=false`.

### Other behavior changes {#v19-behavior-changes}

- **MCP sessions belong to a user**: Only the user who opened a stateful MCP session can resume it. Other users get a `404`, and so do 1.9 sessions that reach a 1.8 replica during a rolling upgrade. No action is needed, because MCP clients then start a new session. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5173 -->
- **Commented htpasswd entries**: Basic authentication now ignores htpasswd lines that start with `#`. In 1.8, `#user:hash` was a working login for `#user`. No action is needed after you upgrade. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4997 -->

## ⚠️ Deprecations {#v19-deprecations}

Existing configurations continue to work. Use the replacement for new configurations.

| Deprecated | Replacement |
| -- | -- |
| Legacy `ai` backends | `llm.models`, so that clients can select models by name on a shared endpoint. See [Routing-based configuration]({{< link-hextra path="/documentation/llm/configuration-modes/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4840 --> |

## ⚒️ Installation and upgrade changes {#v19-installation-changes}

- **Restricted pod security**: Pods from the Helm chart now meet the Kubernetes restricted Pod Security Standard. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4623 -->
- **Helm secrets**: Set `secrets` to store provider keys and other sensitive values in a Kubernetes Secret. The chart also mounts the managed session and OIDC cookie keys as files instead of environment variables. See [Install with Helm]({{< link-hextra path="/documentation/setup/install/helm/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4474 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5006 -->
- **New binary installs listen on localhost**: The configuration file that the binary generates now allows only local connections, with `bindAddress` and `ui.hostnames`. Existing files and container images do not change. To allow remote access, [secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), and then remove both fields. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5153 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5154 -->

## 🌟 New features {#v19-new-features}

### Security and identity {#v19-security}

- <span id="v19-sign-in"></span>**One place to set up authentication**: Configure API keys and OIDC once on the gateway, then use `requireAuthentication` to choose what LLM, MCP, UI, and other routes accept. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4950 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4980 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5060 -->

  For example, require SSO for the UI, and accept either SSO or an API key for model requests:

  ```yaml
  ui:
    policies:
      requireAuthentication: [oidc]
  llm:
    policies:
      requireAuthentication: [oidc, apiKey]
  ```

  Keys that you create in **Access** > **API Keys** in the UI are now shared across features, instead of applying only to LLM requests.

  > [!WARNING]
  > Shared keys do not turn on authentication by themselves. With passive or permissive policies, any route without a `requireAuthentication` list is public. See [Check for open routes]({{< link-hextra path="/documentation/configuration/security/authentication/shared-sign-in/#open-routes" >}}).

  For the full setup, see [Shared sign-in]({{< link-hextra path="/documentation/configuration/security/authentication/shared-sign-in/" >}}).

- **Post-quantum key exchange by default**: Agentgateway now offers `X25519MLKEM768` first on TLS 1.3 connections to backends, as it already did for incoming connections. Backends can still choose a classical group. See [Post-quantum key exchange]({{< link-hextra path="/documentation/configuration/security/backend-tls/#post-quantum" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4670 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4677 -->
- **TLS handshake details in CEL**: Log `source.tls.version` and `source.tls.keyExchangeGroup` to see what each client negotiated. See [Variables and functions]({{< link-hextra path="/reference/cel/variables/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4785 -->
- **Workload Authorization Grant**: With `backendAuth.workloadAuthorizationGrant`, agents can call a third-party API as themselves, without a shared API key or an OAuth client for each agent. The specification is a draft, so the fields can change. See [Workload Authorization Grant]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/workload-authorization-grant/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4934 -->
- **Identity chaining**: Set `profile: identityChaining` on `crossAppAccess` to exchange an access token for one in another domain. See [Identity chaining]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/cross-app-access/#identity-chaining" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4948 -->
- **OAuth client credentials for backends**: With `backendAuth.oauthClientCredentials`, agentgateway gets an OAuth access token for a backend with its own credentials. See [Client credentials grant]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/#client-credentials" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4861 -->
- **Claims from the request in signed JWTs**: Derive claims from the request with `jwtSign.claimExpressions`, and reject requests with missing values with `requiredClaims`. See [Add per-request claims]({{< link-hextra path="/documentation/configuration/security/backend-authn/jwt-sign/#add-per-request-claims" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4776 -->
- **More OIDC options**: The `oidc` policy can add `authorizationParams` to the login request and authenticate to the token endpoint with a private key. See [OIDC]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/#customize-the-authorization-request" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4797 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4827 -->
- **SPIFFE federation**: Choose which federated trust domains each listener accepts with `tls.spiffe.additionalTrustDomains`. The SPIFFE Workload API supplies the trust bundles. See [Use SPIFFE identities]({{< link-hextra path="/documentation/configuration/listeners/#spiffe" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3325 -->
- **Retries for external authorization**: HTTP external authorization calls can be retried with `policies.retry`. See [Retry authorization calls]({{< link-hextra path="/documentation/configuration/security/authorization/external-authz/#retry" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4544 -->
- **Authorization response body in metadata**: Metadata expressions for HTTP external authorization can read `response.body` from the authorization service. See [HTTP external authorization]({{< link-hextra path="/documentation/configuration/security/authorization/external-authz/#http-external-authorization" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4646 -->
- **Full token endpoint URLs**: For `oauthTokenExchange` and `crossAppAccess`, you can set the endpoint as one URL that includes the path, such as `https://auth.example.com/oauth/token`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4671 -->

### Operations and UI {#v19-operations}

- <span id="v19-ui"></span>**Add a model**: Pick a provider, choose which models to expose, and preview the routing. Then click **Save and test** to send a chat request. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4806 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4851 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5032 -->
- **Connect a client**: Under **Access** > **Client Setup**, pick your LLM or MCP client to get steps and a configuration for your gateway. See [Generate client settings]({{< link-hextra path="/documentation/setup/ui/launch-ui/#client-setup" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5037 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4773 -->
- **Browser sign-in for clients**: With OIDC, developers can connect Claude Code, Codex, and OpenCode with their own account, so you have fewer API keys to issue and rotate. See [Configure OIDC for LLM clients]({{< link-hextra path="/documentation/setup/ui/launch-ui/#browser-sign-in" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5037 -->
- **Playgrounds**: Try a model or call a tool with your own OIDC identity, and let a model call MCP tools over several rounds. See [Playground]({{< link-hextra path="/documentation/llm/playground/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4772 -->
- **Policy editors**: More policies have an editor, and complex policies are easier to configure with guided steps and presets. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4836 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4842 -->
- **Safer configuration updates**: In the config resource API, `If-Match` avoids overwriting someone else's edits, and `?waitForReload=true` waits for the reload. See [Prevent stale writes]({{< link-hextra path="/documentation/operations/config-resources/#prevent-stale-writes" >}}) and [Propagation timing]({{< link-hextra path="/documentation/operations/config-resources/#propagation-timing" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4664 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4946 -->
- **API keys generated on the server**: The config resource API can generate an API key for you. The response shows the key once, and agentgateway stores only the hash. See [Manage API keys]({{< link-hextra path="/documentation/operations/config-resources/#manage-api-keys" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4558 -->

### LLM {#v19-llm}

- **More format translation**: Translation now preserves more details, such as signed reasoning and tool calls. The following conversions support both buffered and streaming requests. See [Supported providers]({{< link-hextra path="/documentation/llm/about/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4704 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4810 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4812 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4885 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4958 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5049 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5053 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5054 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5061 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5062 -->
  - [Chat Completions clients to Responses providers]({{< link-hextra path="/documentation/llm/api-types/responses/#chat-completions-clients-on-responses-providers" >}}).
  - [Responses clients to Anthropic Messages providers]({{< link-hextra path="/documentation/llm/api-types/responses/#requests-converted-to-messages" >}}).
  - Responses clients to the native Gemini `generateContent` API.
  - Messages clients to the native Gemini `generateContent` API.
- **Prices and reasoning efforts in `/v1/models`**: Clients can read per-token prices and supported reasoning efforts from `/v1/models`. To publish your own fields, add `metadata` to a model. See [Models]({{< link-hextra path="/documentation/llm/api-types/models/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5056 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5059 -->
- **Databricks and Cloudflare Workers AI**: Both are now built-in providers. Set `provider: databricks` or `provider: workersai`. Databricks models are in the cost catalog. See [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}) and [Cloudflare Workers AI]({{< link-hextra path="/integrations/llm/providers/workersai/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4860 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4869 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5096 -->
- **Gemini embeddings and Interactions APIs**: Native embedding requests now route by model name. Interactions API requests are forwarded without conversion. See [Gemini]({{< link-hextra path="/documentation/llm/api-types/gemini/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5106 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/4762 -->
- **Gemini and Vertex AI tool schemas**: Converted Chat Completions requests keep more JSON Schema keywords in tool parameters, such as `$defs` and `$ref`. See [Gemini structured outputs]({{< link-hextra path="/integrations/llm/providers/gemini/#structured-outputs" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4612 -->
- **More context in Decisions**: Decisions requests to Gemini can include conversation history, tool calls, and PDFs. See [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/#requests-to-gemini" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4531 -->
- **Audio, image, and OCR formats for custom providers**: Custom providers can now declare these API formats. See [Custom providers]({{< link-hextra path="/integrations/llm/providers/custom/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4665 -->
- **LiteLLM aliases**: The LiteLLM importer converts model group aliases to virtual models. See [Import model group aliases]({{< link-hextra path="/documentation/configuration/import/#model-group-aliases" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3055 -->

### Guardrails {#v19-guardrails}

- **Retries for guardrails**: Agentgateway can retry calls to prompt guards and webhooks without retrying the entire model request. See [Retry provider calls]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#retry" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4544 -->
- **Custom rejection bodies for guardrails**: Set `bodyExpression` to build the response body with CEL. See [Build the body with CEL]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#body-expression" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5112 -->
- **Azure Content Safety thresholds**: Set a severity threshold for each category with `categoryThresholds`. See [Set category thresholds]({{< link-hextra path="/documentation/llm/prompt-guards/azure-content-safety/#category-thresholds" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4600 -->

### MCP {#v19-mcp}

- **List caching**: Agentgateway can cache lists of tools, prompts, resources, and skills. For private lists, or servers that set no cache lifetime, configure `listCache` on the MCP target. The following example caches lists per user for five minutes. See [List response caching]({{< link-hextra path="/integrations/mcp/servers/virtual/#list-response-caching" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4679 -->

  ```yaml
  listCache:
    ttl: 5m
    key: jwt.sub
  ```

- **OpenAPI tools without an `operationId`**: These operations now load as tools, with names from the HTTP method and path. See [Tool names]({{< link-hextra path="/integrations/mcp/servers/openapi/#tool-names" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3922 -->
- **OpenAPI tool errors**: Upstream `4xx` responses now become tool results with `isError: true`, so that models can react to the error. See [Error responses]({{< link-hextra path="/integrations/mcp/servers/openapi/#tool-response-errors" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3858 -->

### Traffic management {#v19-traffic-management}

- **Concurrency limits per user and model**: The new `concurrencyLimit` policy limits in-flight requests, including streaming ones. Requests over any limit get a `429`. Each replica counts separately. The following example allows 32 requests in total, four per user, and two per user for each model. See [Concurrency limits by key]({{< link-hextra path="/documentation/configuration/resiliency/connection-limits/#concurrency" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/3350 -->

  ```yaml
  llm:
    policies:
      concurrencyLimit:
      - limit: 32
      - limit: 4
        key: jwt.sub
      - limit: 2
        key: jwt.sub + "/" + llm.requestModel
  ```

- **UDP routing**: Use `udpRoutes` on a listener under `binds` to proxy UDP traffic. TCP and UDP listeners can share a port, such as port 53 for DNS. See [UDP routes]({{< link-hextra path="/documentation/configuration/udp-routes/" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4758 -->
- **Frontend policies per gateway**: Set `frontendPolicies` on a gateway to override the top-level settings for that port. See [Set frontend policies for one gateway]({{< link-hextra path="/documentation/configuration/gateways/#frontend-policies" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/5035 -->
- **More CEL functions**: CEL expressions support `cel.bind()` and more functions for lists, strings, and IP addresses. See [Additional functions]({{< link-hextra path="/reference/cel/variables/#additional-functions" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4692 -->

### Cost and budgets {#v19-budgets}

- **Cost lookup status in CEL**: Use `llm.costStatus` to check whether the catalog has a price for a request. See [Use cost data]({{< link-hextra path="/documentation/llm/cost-controls/costs/#use-cost-data" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4557 -->
- **LLM costs**: The redesigned **Costs** page shows pricing tiers and lets you override individual rates. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5013 -->

### Observability {#v19-observability}

- **OpenTelemetry naming**: Set `config.otelAttributeNames` to `latest` to use standard OpenTelemetry names, or `duplicate` to emit both sets while you migrate. The default is `legacy`. See [Latest attribute names]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#latest-attribute-names" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4823 -->
- **OTLP exports**: Tune batches, queues, retries, and concurrency for traces and access logs. See [Tune export and retries]({{< link-hextra path="/documentation/observability/access-logs/export/#tune-export" >}}). <!-- ref: https://github.com/agentgateway/agentgateway/pull/4748 -->
- **Downstream connection gauge**: `agentgateway_downstream_connections_active` reports open client connections and UDP sessions. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5050 -->
- **Grafana dashboard filters**: The Grafana dashboard has **Bind** and **Listener** variables, so that you can separate ingress and egress traffic. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4898 -->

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

**MCP and A2A**

- On a virtual MCP server, a target that does not support a list method now contributes an empty list instead of failing the whole request. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4741 -->
- MCP requests that repeat the `Mcp-Method`, `Mcp-Name`, `MCP-Protocol-Version`, or `Mcp-Session-Id` header are rejected. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4940 -->
- MCP response transformations can read `mcpGuardrails` metadata from MCP guardrail processors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4634 -->
- Modern MCP clients can now connect to stdio and SSE targets that do not support `server/discover`, instead of getting `503` errors. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4453 -->
- Retry policies now retry MCP upstream connection failures. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4699 -->
- Well-known OAuth paths that agentgateway does not serve now return `404` before they reach an MCP backend. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4611 -->
- A2A agent cards keep correct addresses when the discovery URL or the agent's URL has query parameters. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5101 -->

**Traffic management**

- When an external processor fails, `FullDuplexStreamed` processing aborts the transfer instead of ending with a truncated body. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4900 -->
- If agentgateway cannot read a request body that it needs for routing, the client gets a `400` response instead of `404`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4783 -->
- Dynamic tunnel proxy targets now enforce the loopback destination block, and IPv6 backend addresses in brackets resolve. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4832 -->
- Host matching ignores a trailing dot, so that `example.com.` and `example.com` match the same listeners and routes. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5151 -->
- CEL expressions can read headers that are not valid UTF-8, instead of treating them as missing. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5176 -->

**Security**

- Basic authentication accepts htpasswd files with Windows line endings or trailing spaces. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4795 -->
- CEL expressions in backend authentication, authorization, and LLM routing can read all of the request variables that they use. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4852 -->
- JWT authentication skips keys that are unsupported or not meant for signing, instead of rejecting the whole key set. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4682 --> <!-- ref: https://github.com/agentgateway/agentgateway/pull/5028 -->
- Mismatched TLS versions and cipher suites now return a configuration error instead of causing a panic. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4794 -->
- OAuth token responses can encode `expires_in` as a numeric string. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4998 -->

**Operations and observability**

- Access logs that read `response.body` now record the body that external processing returned. <!-- ref: https://github.com/agentgateway/agentgateway/pull/5029 -->
- Lists of config resources from a file now include HTTP and TCP routes without names. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4685 -->
- Hybrid replicas reconnect to PostgreSQL and reload the configuration after an idle connection stops responding. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4172 -->
- OTLP export timeouts now include the time to read the response. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4972 -->
- Embedding requests record `gen_ai.request.encoding_formats` as an array, such as `["float"]`. <!-- ref: https://github.com/agentgateway/agentgateway/pull/4756 -->

For all fixes, see the [changelog](https://github.com/agentgateway/agentgateway/releases/tag/v1.9.0).
