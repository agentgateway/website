---
title: "Agentgateway supports the Workload Authorization Grant (WAG)"
category: "Feature"
publishDate: 2026-12-15
author: "Christian Posta"
description: "agentgateway now supports the Workload Authorization Grant, the draft OAuth grant that lets an agent call an API or MCP server as itself, with no shared API key and no client registration per agent. What WAG is, how it compares to ID-JAG, how to configure it, and the rest of the chained OAuth options in agentgateway."
toc: false
image: "img/blog/wag/wag-feature.png"
summary: "Agentgateway now supports the Workload Authorization Grant (WAG), the OAuth grant that lets an agent call an API or MCP server as itself, with no shared API key and no OAuth client registered per agent."
---

{{< reuse-image src="img/blog/wag/wag-feature.gif" alt="Workload Authorization Grant with agentgateway: the agent sends its Kubernetes service account token, the gateway exchanges it at the Workload Identity Provider for a WAG, presents the WAG to the SaaS authorization server, and sends the access token to the API" >}}

Agentgateway now supports the [Workload Authorization Grant](https://datatracker.ietf.org/doc/draft-carleton-workload-authz-grant/) (WAG). WAG is an OAuth grant that lets an agent call an API or MCP server as itself, with its own short-lived identity, instead of a shared API key / PAT or an OAuth client registered for every agent. Anthropic [launched beta support for WAG](https://aaronparecki.com/2026/12/08/12/workload-authorization-grant) in Claude Managed Agents and Claude Tag on December 8, and early adopters include [PostHog](https://posthog.com/docs/api/oidc/claude-managed-agents), Datadog and CVS Health ([per Help Net Security](https://www.helpnetsecurity.com/2026/12/09/anthropic-workload-authorization-grant-ai-agents/)). If you run your own agents (on Kubernetes, ECS, a VM, etc), agentgateway can now do the WAG exchange for them, so the agent never holds a credential for the API it calls. WAG support lands in agentgateway 1.9.

## What is the Workload Authorization Grant?

If you've looked at [Cross App Access / ID-JAG](https://blog.christianposta.com/okta-saml-and-keycloak-for-id-jag-cross-app-access/), WAG will look familiar. ID-JAG carries a *user's* identity across a trust boundary, and WAG does the same for a *workload* when there's no user involved. WAG is for agents and jobs that run on their own, e.g. a nightly job, a Slack bot, or a background agent watching a queue, and need an identity of their own at every API or MCP tool they call.

What does an autonomous agent use to call Salesforce, GitHub, Snowflake or a remote MCP server today? Unfortunately, it's likely a shared API key or PAT sitting in an environment variable, or an OAuth client registered at the SaaS app with a client secret. I've argued that [API keys are a bad idea for agents](https://blog.christianposta.com/api-keys-are-a-bad-idea-for-enterprise-llm-agent-and-mcp-access/), but the client-per-agent option isn't great either. When agents are created and torn down by the hundreds (per customer, per task, per session), nobody is going to register each one at every API it needs to call. So in practice they share one client, and the API can't tell one agent from another.

WAG takes a different approach. It leverages the idea that the agent's platform can issue unique identity per agent. The WAG draft refers to the issuance from a **Workload Identity Provider** (WIP), and the WIP signs a short-lived JWT that names exactly one agent. That JWT is the grant (ie, the WAG). The decoded claims look something like this (illustrative, based on section 5.1 of the draft):

```json
{
  "typ": "oauth-wag+jwt",
  "alg": "ES256"
}
{
  "iss": "https://wip.platform.example",
  "sub": "agent-7f3c2a",
  "aud": "https://as.saas.example",
  "scope": "tickets:read",
  "iat": 1765800000,
  "exp": 1765800045,
  "jti": "b7e1c9..."
}
```

The `sub` is an opaque identifier for the agent and `aud` is the authorization server of the API (or MCP) the agent wants to call. The agent presents the grant to that authorization server with the [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) `jwt-bearer` grant, and names the API it wants with an [RFC 8707](https://datatracker.ietf.org/doc/html/rfc8707) `resource` parameter:

```http
POST /token HTTP/1.1
Host: as.saas.example
Content-Type: application/x-www-form-urlencoded

grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer
&assertion=eyJ0eXAiOiJvYXV0aC13YWcrand0Ii...
&resource=https://api.saas.example
&scope=tickets:read
```

The authorization server returns an access token that is audience-restricted to the specific resource/API and no refresh token. When the agent needs a new token, it starts over with a new WAG.

So how does the authorization server know to trust a grant from an agent (or client) it has never seen? The administrator of the SaaS app registers the WIP **once** (its issuer and signing keys). After that, the authorization server accepts any agent from that WIP and identifies each one by its (`iss`, `sub`) pair. The draft is explicit that the authorization server "MUST NOT require a client registration per Agent", and client authentication on the token request is optional. The trust is set up once per platform, and the identity is per agent.

{{< reuse-image src="img/blog/wag/wag-trust-once.png" alt="Three agents from one platform each trade a WAG with their own sub for an access token of their own; the SaaS authorization server registered the WIP once and identifies each agent by iss and sub" >}}

Anthropic's implementation gives a good sense of what a real WIP looks like. Each Claude organization gets an issuer like `https://identity.anthropic.com/issuers/iss_...`, grants are signed with ES256 and expire at most 45 seconds after they're issued, and the [docs](https://platform.claude.com/docs/en/managed-agents/accept-workload-authorization-grants) ask authorization servers to check `jti` so a grant can't be replayed. The grant also carries claims like `tenant`, `workspace` and `agent_id`, so the authorization server can write policy per tenant, workspace or agent instead of trusting "some agent from Anthropic".

How does an agent get a WAG in the first place? The draft leaves that out of scope, but it does register a token type (`urn:ietf:params:oauth:token-type:wag`) for platforms that issue WAGs with [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) token exchange. A workload presents a credential it already has (a Kubernetes service account token, a SPIFFE JWT-SVID, etc) to the WIP, and gets a WAG back. That's the hook agentgateway uses.

The spec is [draft-carleton-workload-authz-grant-02](https://datatracker.ietf.org/doc/draft-carleton-workload-authz-grant/), from November 2026, edited by Paul Carleton (Anthropic) with Nick Steele (OpenAI), Aaron Parecki (Okta), Arndt Schwenkschuster (Defakto Security) and Brian Campbell (Ping Identity). It's very early. The draft calls itself "an early, exploratory individual draft" and says "Every aspect of it is subject to change or withdrawal", and Aaron's post says it's now in the adoption call in the IETF WIMSE working group. If you have opinions on it, the [GitHub repo](https://github.com/pcarleton/draft-carleton-workload-authz-grant) is the place to share them.

## How agentgateway supports WAG

Claude Managed Agents presents its WAGs to the authorization server itself, so for agents running on Anthropic's platform there's nothing for a gateway to do. But a lot of agents don't run there. They run on your own Kubernetes clusters (built with kagent, LangGraph, the Claude Agent SDK, etc), and they already have a workload identity, e.g. a Kubernetes service account token or a SPIFFE JWT-SVID. Agentgateway takes that identity, exchanges it for a WAG at your platform's WIP, and presents the WAG to the API's authorization server for the agent.

{{< reuse-image src="img/blog/wag/hosted-vs-self.png" alt="Hosted: Claude Managed Agents presents its WAG to the resource authorization server itself. Your own agents: the agent sends its SA token to agentgateway, which gets a WAG from your WIP and the access token from the authorization server" >}}

So if the agent could get a WAG and present it itself, why put a gateway in the middle? Because then the agent is holding the access token for the API. I've written a [whole series](/blog/2026-07-27-credential-injection-ai-agent-egress-cb4a/) on why the agent shouldn't hold credentials. An agent does what the LLM tells it, and the LLM can be steered by a prompt injection or a poisoned tool result into sending whatever it has somewhere it shouldn't go. With the gateway doing the exchange, the agent only ever sends its own workload credential, which is no good at the SaaS API, and the access token stays in the gateway. You also don't have to wait for every agent framework to implement WAG, and you get one place to cache tokens, log every exchange, and decide which agents can reach which APIs.

If you've used agentgateway's `crossAppAccess` policy for ID-JAG, this is the same chain. For ID-JAG, the gateway takes the user's ID token, exchanges it at the enterprise IdP (Okta, Entra, etc) for an ID-JAG with RFC 8693, and redeems the ID-JAG at the resource authorization server with RFC 7523. For WAG, it takes the workload's credential, gets a WAG from the platform's WIP, and redeems it the same way. Both policies run on the same grant-chain code in the gateway, and the differences are in what goes on each leg.

| | `crossAppAccess` (ID-JAG) | `workloadAuthorizationGrant` (WAG) |
|---|---|---|
| Subject token the gateway sends | the user's ID token | the workload's credential (SA token, JWT-SVID) |
| Leg 1, RFC 8693 token exchange at | the user's enterprise IdP | the platform's WIP |
| Grant it gets back | ID-JAG (`oauth-id-jag+jwt`) | WAG (`oauth-wag+jwt`) |
| Leg 2, RFC 7523 jwt-bearer at | the resource authorization server | the resource authorization server |
| RFC 8707 `resources` sent to | the IdP | the authorization server |
| Gateway's client auth at the resource AS | required | optional (no registration per agent) |

## Try it: agentgateway 1.9 and nightlies

WAG support is in agentgateway 1.9. Until 1.9 is out, it's on `main` and in the [nightly builds](https://github.com/agentgateway/agentgateway/actions/workflows/nightly.yml). Pick a successful run from the Nightly Release workflow, copy the run ID from the URL, and download the binary with the [GitHub CLI](https://cli.github.com/):

<!-- TODO: add a known-good nightly run ID after #4934 merges. -->

```sh
gh run download <RUN_ID> \
  -R agentgateway/agentgateway \
  -n release-binary-mac

chmod +x agentgateway
./agentgateway --version
```

The other artifact names are `release-binary-linux`, `release-binary-linux-arm`, and `release-binary-windows`.

## Configuring WAG in agentgateway

The policy is `backendAuth.workloadAuthorizationGrant`. It takes the two token endpoints (your platform's WIP and the API's authorization server), and what to ask for:

```yaml
backendAuth:
  workloadAuthorizationGrant:
    workloadIdentityProvider:
      host: https://wip.platform.example/token
    authorizationServer:
      host: https://as.saas.example/token
    audience: https://as.saas.example   # the AS issuer; the WIP binds the WAG to it (aud)
    resources:
    - https://api.saas.example          # RFC 8707 resource, sent to the AS
    scopes: [tickets:read]              # asserted in the WAG's scope claim
```

The agent sends its own workload credential in the `Authorization` header (you can validate it with a `jwtAuth` policy first, and read it from somewhere else with `subjectToken.source`). For each backend call, agentgateway does two exchanges. First it calls the WIP with RFC 8693 token exchange:

```
grant_type=urn:ietf:params:oauth:grant-type:token-exchange
subject_token=<the agent's workload credential>
subject_token_type=urn:ietf:params:oauth:token-type:jwt
requested_token_type=urn:ietf:params:oauth:token-type:wag
audience=https://as.saas.example
scope=tickets:read
```

The WIP returns a WAG bound to the authorization server. Agentgateway then presents the WAG to the authorization server with the jwt-bearer grant and the `resource` parameter (the request shown above), gets the access token back, and attaches it as `Authorization: Bearer` on the upstream request. The agent's own credential is replaced, so the API never sees it, and the agent never sees the WAG or the access token.

{{< reuse-image src="img/blog/wag/wag-gateway-flow.png" alt="agentgateway does an RFC 8693 token exchange at the WIP for a WAG, then an RFC 7523 jwt-bearer request at the SaaS authorization server for the access token; a WIP rejection becomes 400 and an authorization server rejection becomes 502" >}}

- **Client authentication is optional on both endpoints.** WAG authorization servers identify the agent from the grant, so usually there's nothing to configure. If the WIP or the authorization server also authenticates the gateway, set `clientAuth` on that endpoint (`clientSecretBasic`, `clientSecretPost`, `privateKeyJwt`). Credentials configured for one endpoint are never sent to the other.
- **Scopes.** `scopes` is what the WIP asserts in the grant, and the authorization server grants all or a subset of them. The access token request doesn't send `scope` by default, since the WAG already carries it. Set `accessTokenScopes` to ask for specific scopes, and agentgateway warns at load time if they're outside `scopes`.
- **Caching.** The access token is cached, keyed on the agent's credential, and never outlives that credential. Each WAG is presented once.
- **Errors.** A rejection from the WIP becomes a `400` (the agent's credential is bad), and a rejection from the authorization server becomes a `502` (the credential was fine, so the problem is between the gateway and the API). The reason is logged.

Agentgateway never signs a WAG. That's the WIP's job, and the WIP is the thing the authorization server trusts.

What if the agent already has a WAG (say the platform hands one to it directly)? Then the gateway only needs to present it, and the existing `oauthTokenExchange` policy does that with the jwt-bearer grant:

```yaml
backendAuth:
  oauthTokenExchange:
    host: https://as.saas.example/token
    grantType: jwtBearer   # the WAG in the Authorization header is the assertion
    resources: [https://api.saas.example]
    scopes: [tickets:read]
```

The WAG is addressed to the authorization server, not to the gateway, so the gateway passes it along without verifying it, and the authorization server verifies it. That also means the gateway can't apply per-agent policy in this mode. If you need that, use `workloadAuthorizationGrant`, where the gateway verifies the agent's own credential.

There are two runnable examples in the [`traffic-workload-authz-grant`](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-workload-authz-grant) directory. [`local/`](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-workload-authz-grant/local) runs the whole flow on your laptop with a local WIP, and an authorization server and API built on [`@agentregistrar/wag`](https://github.com/agentregistrar/wag), an independent open-source WAG implementation. It covers the success path, caching, and the ways it gets rejected, with no accounts needed. [`relay/`](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-workload-authz-grant/relay) covers the case where the agent already holds the WAG.

## Chained OAuth in agentgateway

WAG is the newest of several ways agentgateway can turn the caller's credential into the right credential for the backend. Under the covers, `crossAppAccess` and `workloadAuthorizationGrant` share one implementation of the same chain (RFC 8693 to get a JWT grant, then RFC 7523 to redeem it), and each keeps its own config API so the fields match the spec you're reading.

{{< reuse-image src="img/blog/wag/chained-oauth.png" alt="One grant chain, two policies: crossAppAccess turns an ID token into an ID-JAG and workloadAuthorizationGrant turns a workload credential into a WAG; each is redeemed with RFC 7523 at the resource authorization server" >}}

| Policy | Acts for | What the gateway does | Spec |
|---|---|---|---|
| `oauthClientCredentials` | the gateway / app | client credentials grant | [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749#section-4.4) |
| `oauthTokenExchange` | the caller | one exchange: token exchange, jwt-bearer, or Entra OBO | [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693), [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) |
| `crossAppAccess` | a user | ID token → ID-JAG at the IdP → access token at the resource AS | [ID-JAG](https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/) |
| `workloadAuthorizationGrant` | the workload itself | workload credential → WAG at the WIP → access token at the resource AS | [WAG](https://datatracker.ietf.org/doc/draft-carleton-workload-authz-grant/) |

`oauthTokenExchange` is the general-purpose one (I covered it, with jwt-bearer and Entra OBO, in an [earlier post](/blog/2026-07-12-agentgateway-token-exchange-jwt-assertion-entra-obo/)). It does a single exchange, and it supports an actor token for RFC 8693 delegation. The other two do the full two-leg chain, and they're stricter about it. `crossAppAccess` requires the IdP to issue an `id-jag` and refuses to send an ID-JAG upstream as if it were an access token.

Real authorization servers rarely take exactly the parameters in the RFC, so the chained policies have a few knobs in common:

- **`subjectToken.source`** is where the subject token comes from: the `Authorization` header by default, or a CEL expression, e.g. `jwt.the_id_token` to pull an ID token out of a validated claim.
- **`clientAuth`** is set per endpoint, with `clientSecretBasic`, `clientSecretPost` or `privateKeyJwt`. The IdP leg and the resource leg are usually different clients in different trust domains, so each gets its own credentials.
- **`additionalParams`** adds form parameters to one endpoint's token request, and each value is a CEL expression evaluated against the incoming request. This is new for the chained policies in 1.9 (`oauthTokenExchange` already had it, which is how the Entra OBO `requested_token_use` parameter gets sent). Agentgateway rejects any parameter that would override a reserved OAuth one, like `assertion` or `subject_token`.
- **`resources`, `scopes`, `accessTokenScopes`** say what to ask for at each leg, and **`cache.defaultTtl`** is the fallback when a token response has no `expires_in`.

Here's `additionalParams` sending a tenant from the caller's token to the IdP, and the workload's identity to the resource authorization server:

```yaml
backendAuth:
  crossAppAccess:
    identityProvider:
      host: https://idp.example/token
      clientAuth: { method: clientSecretBasic, clientId: $IDP_CLIENT_ID, clientSecret: $IDP_CLIENT_SECRET }
      additionalParams:
        tenant: jwt.tenant_id
    resourceAuthorizationServer:
      host: https://as.saas.example/token
      clientAuth: { method: clientSecretBasic, clientId: $AS_CLIENT_ID, clientSecret: $AS_CLIENT_SECRET }
      additionalParams:
        workload: jwt.sub
    audience: https://as.saas.example
```

Each parameter goes only to the endpoint it's configured on, and the values are part of the token cache key, so two callers from different tenants never share a token. One thing that's not there yet is choosing scopes per request (for example, by which MCP tool is being called). That needs more thought about cache keys and failure modes across all three policies, so it's coming later.

## What's not there yet

I don't want this to come across as finished, and there are some real gaps today.

- **The draft is early.** It will change, and the agentgateway config may change with it.
- **A WAG is a bearer assertion.** There's no proof of possession yet, and the draft leaves replay protection to deployments (Anthropic's docs ask for a `jti` check). Short lifetimes help (Anthropic's expire within 45 seconds), but it's still a bearer credential until it expires.
- **The resource side has to support it.** Few authorization servers accept WAGs today, and fewer let you register your own WIP rather than Anthropic's.
- **You need a WIP.** Outside of hosted platforms like Claude Managed Agents, there aren't many WIPs you can run yet. Okta is building one, and the `local/` example ships a small one for testing.

## Wrapping up

WAG gives autonomous agents what ID-JAG gave users, an identity the API can see and trust without a shared API key or a client registered for every agent. Anthropic is shipping it, Okta is building it, and resource servers like PostHog accept it. With the gateway doing the exchange, your agents don't each have to implement it, and they never hold the credential for the API.

{{< callout type="success" >}}
For agents you run yourself, **let the gateway do the WAG exchange**. The agent sends only its own workload identity (a Kubernetes service account token, a SPIFFE JWT-SVID), and the WAG and the access token never reach it. Start with the [`local/` example](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-workload-authz-grant/local).
{{< /callout >}}

Links:

- The draft: [draft-carleton-workload-authz-grant](https://datatracker.ietf.org/doc/draft-carleton-workload-authz-grant/) and its [GitHub repo](https://github.com/pcarleton/draft-carleton-workload-authz-grant)
- Aaron Parecki: [The Workload Authorization Grant](https://aaronparecki.com/2026/12/08/12/workload-authorization-grant)
- Anthropic: [workload authorization grants](https://platform.claude.com/docs/en/managed-agents/workload-authorization-grants) and [accepting them on your authorization server](https://platform.claude.com/docs/en/managed-agents/accept-workload-authorization-grants)
- The agentgateway examples: [WAG](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-workload-authz-grant), [Cross App Access](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-cross-app-access), [token exchange](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-token-exchange)

If you disagree, have alternative view points, or want to share encouragement, I would love to know!! Please share in the comments or social: (My LinkedIn: [/in/ceposta](https://linkedin.com/in/ceposta))
