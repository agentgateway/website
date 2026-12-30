---
title: "Agentgateway v1.9.0 and Our 2026 in Review"
category: "Release"
publishDate: 2026-12-30
author: "Sebastian Maniak"
image: "img/blog/v1.9-release-blog/hero.jpg"
description: "agentgateway v1.9.0 is here. It brings a revamped UI, browser sign-in for coding agents, OIDC on Kubernetes, four new LLM translation paths, MCP list caching, concurrency limits, and UDP routing. Plus a look back at 2026 in numbers."
---

{{< reuse-image src="img/blog/v1.9-release-blog/hero.jpg" alt="Agentgateway v1.9.0 and 2026 in review: 153M image pulls, 7.1k GitHub stars, 374 contributors, and 11 feature releases" >}}

Agentgateway v1.9.0 is out, and it closes a year in which the project went from 100,000 image pulls to 153 million.

We went through the UI page by page for this release, and adding a model or a policy now takes a few guided steps. Developers can sign in to Claude Code, Codex, or OpenCode through their browser instead of being handed an API key. On Kubernetes, you can put OIDC sign-in in front of an app with a single policy. The LLM translation code got an overhaul, MCP lists can be served from cache, and the gateway now routes UDP.

> [!WARNING]
> 1.9 has two breaking changes: where standalone serves the UI, and how MCP targets select Services in other namespaces. Read [Before you upgrade](#before-you-upgrade) first.

## Agentgateway in 2026

{{< reuse-image src="img/blog/v1.9-release-blog/2026-growth.jpg" alt="Agentgateway growth in 2026: image pulls from 100K to 153M, GitHub stars from 1,500 to 7.1k, contributors from 53 to 374, and contributing organizations from 14 to 76" >}}

More than a third of those pulls came in the last month: the count was 97 million at v1.8 and is 153 million now. The number of organizations contributing code grew more than fivefold, from 14 to 76.

We merged 2,571 pull requests over the year. January had 66, and December has had 352 so far.

{{< reuse-image src="img/blog/v1.9-release-blog/2026-prs-merged.png" alt="Column chart of agentgateway pull requests merged per month in 2026, rising from 66 in January to a high of 367 in October and 352 in December, 2,571 in total" >}}

That work went out in 11 feature releases, including [v1.0](/blog/2026-03-12-agentgateway-v1.0/) in March.

{{< reuse-image src="img/blog/v1.9-release-blog/2026-releases.png" alt="Timeline of the 11 agentgateway feature releases in 2026, from v0.12 on February 9 to v1.9 on December 30" >}}

In June, agentgateway [joined the Agentic AI Foundation](/blog/2026-06-04-agentgateway-joins-aaif/) as its fourth hosted project.

### The 1.9 release in numbers

- 49 contributors, 18 of them for the first time
- 350 commits
- 7.1k GitHub stars, 600 more than at v1.8
- 153M Docker pulls, 56M more than at v1.8

## What's new in 1.9

### Add and test a model from one screen

Pick a provider, connect it, and choose which models to expose. The routing preview shows the model name the client sends and the name the provider receives, so you can catch a bad match before you save. **Save and test** then sends a chat request without leaving the setup screen.

{{< reuse-image src="img/blog/v1.9-release-blog/add-model.gif" alt="Adding an OpenAI model in the agentgateway v1.9.0 UI: pick the provider, connect it with an environment variable, preview the route, then run Save and test" caption="Adding an OpenAI model, from picking the provider to a successful test request" >}}

The policy editors got similar treatment. There are more of them, and the complicated ones now have guided steps and presets. The JWT editor, for example, has presets for Google, Microsoft Entra, Okta, Auth0, and Keycloak.

{{< reuse-image src="img/blog/v1.9-release-blog/jwt-policy.png" alt="The JWT policy editor in agentgateway v1.9.0, with steps for issuer and audiences, signing keys, and advanced options" caption="The JWT policy editor, with presets for common identity providers" >}}

### Connect coding agents with browser sign-in

Under **Access** > **Client Setup**, pick your client and model to get instructions and a config file tailored to your gateway.

If you have OIDC configured, developers can connect Claude Code, Codex, or OpenCode with their own account. That leaves you with fewer API keys to issue, distribute, and rotate.

{{< reuse-image src="img/blog/v1.9-release-blog/client-setup.png" alt="The Client Setup page generating a Codex CLI configuration with browser sign-in selected" caption="Client Setup generates a Codex CLI profile that signs in through the browser" >}}

The LLM and MCP playgrounds can use your sign-in too. When the endpoint shares the UI's origin and accepts OIDC, choose **Signed-in session** under **Authentication** to try a model or call a tool as yourself.

### Set up authentication once

In standalone, you can now configure authentication on the gateway, then use `requireAuthentication` to choose which credentials each route accepts. The same API keys work for LLM and MCP traffic, and the same OIDC setup covers the UI as well.

Say your gateway has passive OIDC and permissive API key authentication. These policies require SSO for the UI and accept either SSO or an API key for model requests:

```yaml
ui:
  policies:
    requireAuthentication: [oidc]
llm:
  policies:
    requireAuthentication: [oidc, apiKey]
```

{{< reuse-image src="img/blog/v1.9-release-blog/authentication.png" alt="The Authentication page showing SSO accepted by LLM, MCP, and the UI, and API keys accepted by LLM and MCP only" caption="The Authentication page shows which credentials the LLM, MCP, and UI endpoints accept" >}}

The [shared sign-in guide](/docs/standalone/main/documentation/configuration/security/authentication/shared-sign-in/) walks through the full setup.

### OIDC on Kubernetes

You can add OpenID Connect sign-in to an application with an `AgentgatewayPolicy`. The controller discovers the provider's endpoints and signing keys from the issuer URL. Agentgateway handles the browser sign-in and can renew sessions automatically when the provider supports ID token refresh.

This policy protects the `app` `HTTPRoute`:

```yaml
apiVersion: agentgateway.dev/v1alpha1
kind: AgentgatewayPolicy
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

With `SessionOrBearer`, people sign in through their browser, and API clients can send a bearer JWT from the same issuer with `my-app` in its audience. See the [OIDC docs](/docs/kubernetes/main/documentation/security/extauth/oidc/) for more.

### Four new LLM translation paths

Agentgateway translates LLM requests into the format each provider expects, so you can switch providers without changing clients. We overhauled that code in 1.9 to make it more correct, more efficient, and easier to extend. It also adds four paths:

| Client API | New backend APIs in 1.9 |
| --- | --- |
| Chat Completions | Responses |
| Responses | Messages, Gemini `generateContent` |
| Messages | Gemini `generateContent` |

Chat Completions, Responses, and Messages clients can now each reach Chat Completions, Responses, Messages, Gemini `generateContent`, and Bedrock Converse backends.

**Databricks** and **Cloudflare Workers AI** are now built-in providers. Agentgateway also recognizes the Gemini and Vertex AI Interactions APIs and legacy OpenAI `/v1/completions` requests, which it passes along without translation.

### Prices in `/v1/models`

When the model catalog has them, `/v1/models` now returns per-token prices and supported reasoning effort levels. In standalone, you can also add `metadata` to a model to publish your own fields, such as the team that owns it. Here is part of a response:

```json
{
  "id": "openai/gpt-6-luna",
  "object": "model",
  "metadata": { "team": "platform" },
  "reasoning": {
    "supported_efforts": ["none", "low", "medium", "high", "xhigh", "max"]
  },
  "pricing": {
    "prompt": "0.0000001",
    "completion": "0.0000005",
    "input_cache_read": "0.00000001",
    "input_cache_write": "0.000000125"
  }
}
```

The redesigned **LLM Costs** page shows pricing tiers and lets you override individual rates.

{{< reuse-image src="img/blog/v1.9-release-blog/llm-costs.png" alt="The LLM Costs page listing input, output, cache read, and cache write prices for models from Anthropic, Databricks, Gemini, and OpenAI" caption="LLM Costs lists prices per million tokens for each model" >}}

### Cached MCP lists

When several agents call `tools/list`, agentgateway can answer from cache and save a round trip to the MCP server. This also works for prompts, resources, resource templates, and skills.

Public lists are cached automatically for as long as the server's `ttlMs` says. For private lists, or servers that don't send a cache lifetime, set `listCache` on the MCP target. This example caches results for up to five minutes per authenticated user:

```yaml
listCache:
  ttl: 5m
  key: jwt.sub
```

### Concurrency limits per user and model

A few long-running requests from one user can tie up a pool of GPUs. The new `concurrencyLimit` policy counts each request until its response finishes or the client disconnects, including while the model is streaming.

For users authenticated with a JWT, this example limits each proxy to 32 requests in total, four per user, and two per user for any one model:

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

Requests over any limit get a `429`. Each replica keeps its own counters, so take your replica count into account when you pick numbers. Requests with a missing or empty key share one counter. On Kubernetes, the setting is `AgentgatewayPolicy.spec.traffic.rateLimit.concurrency`.

### UDP routing

Agentgateway now proxies UDP, with Gateway API `UDPRoute` [on Kubernetes](/docs/kubernetes/main/documentation/setup/listeners/udp/) and `udpRoutes` [in standalone](/docs/standalone/main/documentation/configuration/udp-routes/). TCP and UDP listeners can share a port, so a DNS service can handle both on port 53.

The gateway checks network authorization when a session starts, records bytes and connections in metrics, and writes one access log entry per session.

### Agents that call APIs as themselves

1.9 supports the [Workload Authorization Grant (WAG) draft](https://datatracker.ietf.org/doc/html/draft-carleton-workload-authz-grant-02), which lets an agent call a third-party API with its own identity. You don't need a shared API key or an OAuth client for every agent, but the API's administrator does have to configure their authorization server to trust your platform's workload identity provider.

Take a support agent on Kubernetes that needs to read tickets. It sends its existing service account token to agentgateway. Agentgateway exchanges that for a short-lived grant from your workload identity provider, then redeems the grant with the ticketing service's authorization server for an access token scoped to `tickets:read`. In standalone, you configure this with `backendAuth.workloadAuthorizationGrant`. SPIFFE JWT-SVIDs work as the workload credential too.

Christian Posta's [post on WAG](/blog/2026-12-16-workload-authorization-grant-agentgateway/) explains the flow in detail, and you can [run the full exchange locally](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-workload-authz-grant/local).

### Post-quantum key exchange to backends

Agentgateway already supported hybrid post-quantum key exchange on incoming TLS connections. It now prefers it on TLS 1.3 connections to backends too, offering `X25519MLKEM768` first. This helps protect prompts and responses from being recorded today and decrypted later. Backends can still select a classical group.

To see what your clients negotiate before you tighten a listener policy, log `source.tls.version` and `source.tls.keyExchangeGroup`. If you are targeting CNSA 2.0, you can explicitly enable `MLKEM1024`. Certificate keys that agentgateway generates for Istio mTLS and TLS interception now use P-384 instead of P-256.

For a walkthrough, see [Post-quantum TLS on agentgateway](/blog/2026-12-03-post-quantum-tls-agentgateway/).

### Smaller changes

- Calls to prompt guards, webhooks, and external authorization services can be retried. You can give a moderation check up to three tries on `429` or `503` without retrying the whole model request.
- `oauthClientCredentials` lets agentgateway use its own credentials to get an OAuth access token for a backend.
- For backends that accept signed JWTs, `jwtSign.claimExpressions` derives claims from the request, and `requiredClaims` rejects requests with missing values.
- With SPIFFE federation, you can choose which federated trust domains each listener or backend accepts.
- With Agent Substrate, the egress gateway can serve its own `llm` and `mcp` configuration to actors. It also supports token exchange and client certificates for calls to external services.
- `config.otelAttributeNames` switches telemetry to standard OpenTelemetry names. Set it to `latest`, or to `duplicate` to emit both sets while you migrate dashboards. The default is still `legacy`.
- You can tune batch sizes, flush intervals, queue limits, and export concurrency for OTLP traces and access logs. Metrics count the records dropped when the queue fills.
- Standalone API clients can use `If-Match` to avoid overwriting someone else's edits, and `?waitForReload=true` to wait for a reload before reading changes back.

### Performance

In our [idle connection measurements](https://github.com/agentgateway/agentgateway/pull/5038), heap usage fell from 58 KB to 37 KB per connection. In a [500-route benchmark](https://github.com/agentgateway/agentgateway/pull/4746) that matches near the end of the list, throughput rose from 74,000 to 110,000 requests per second.

## Before you upgrade

1. **Standalone no longer serves the UI on the admin port by default.** If you normally open `http://localhost:15000/ui`, use `/ui` on the gateway that serves your `ui` configuration instead. With a default gateway on port 4000, that is `http://localhost:4000/ui`. Setting `ADMIN_UI_ENABLED=true` restores the 1.8 behavior, but we don't recommend it and may remove it later. The admin API is still available.
2. **MCP selectors honor ReferenceGrants across namespaces.** On Kubernetes, an MCP target that selects Services in other namespaces now follows the gateway's backend reference policy. With the default settings, a Service only appears in the target list if its namespace has a `ReferenceGrant` that allows the `AgentgatewayBackend` to reference it. Add the grants before you upgrade. Services in the backend's own namespace are unaffected.
3. **`/api/config/effective` is gone** from the standalone admin API. Use `/api/runtime` for a summary of what's running, or `/api/config/resources` to read configuration resources.

Existing AI backends keep working. For new configurations, use `AgentgatewayModel` on Kubernetes or `llm.models` in standalone, so clients can select models by name on a shared endpoint.

### Security fixes

Six security advisories, all rated moderate, were published with this release. We recommend that everyone upgrade.

- [GHSA-p599-486r-7964](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-p599-486r-7964): headers with invalid UTF-8 are hidden from CEL expressions
- [GHSA-4vgj-v936-6fc8](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-4vgj-v936-6fc8): memory exhaustion when translating LLM requests
- [GHSA-whx2-22m8-f79h](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-whx2-22m8-f79h): the localhost admin interface accepts requests from websites (DNS rebinding)
- [GHSA-63x3-fjm6-xf2h](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-63x3-fjm6-xf2h): CEL `map` and `filter` on large lists can cause excessive CPU usage
- [GHSA-8x46-3gfc-q3r7](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-8x46-3gfc-q3r7): duplicate multipart `model` fields can bypass model restrictions
- [GHSA-fxw6-5qrw-g5f9](https://github.com/agentgateway/agentgateway/security/advisories/GHSA-fxw6-5qrw-g5f9): GCP credentials in a Secret can read files from the gateway

## Get v1.9.0

- Docker images: `cr.agentgateway.dev/agentgateway:v1.9.0` and `cr.agentgateway.dev/controller:v1.9.0`
- Helm charts: `cr.agentgateway.dev/charts/agentgateway`, `agentgateway-crds`, and `agentgateway-standalone` at `v1.9.0`
- Binaries and the full changelog: the [GitHub release page](https://github.com/agentgateway/agentgateway/releases/tag/v1.9.0)

New to agentgateway? Start with the quick start for [Kubernetes](/docs/kubernetes/latest/documentation/quickstart/) or [standalone](/docs/standalone/latest/documentation/quickstart/).

## Thank you

Thank you to everyone who wrote code, filed bugs, or ran agentgateway this year, including the 18 people who made their first contribution in 1.9. If you'd like to join in, star the repo at [github.com/agentgateway/agentgateway](https://github.com/agentgateway/agentgateway), say hello on [Discord](https://discord.gg/BdJpzaPjHv), or come to a [community meeting](https://calendar.google.com/calendar/u/0?cid=Y18zZTAzNGE0OTFiMGUyYzU2OWI1Y2ZlOWNmOWM4NjYyZTljNTNjYzVlOTdmMjdkY2I5ZTZmNmM5ZDZhYzRkM2ZmQGdyb3VwLmNhbGVuZGFyLmdvb2dsZS5jb20).
