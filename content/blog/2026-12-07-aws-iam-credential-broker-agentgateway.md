---
title: "AWS IAM Credential Broker, Without Giving an Agent the Keys"
category: "Deep Dive"
publishDate: 2026-12-07
author: "Christian Posta"
description: "AWS IAM Credential Broker takes the OAuth plumbing and secret sprawl off your agents, but by default it hands the OAuth token or API key right back to the agent. Put agentgateway in front of it and the agent never holds the credential. Two working patterns, with config."
toc: false
---

AWS has been doing some amazing work recently around AI agent identity and credential management. They've [added SPIFFE support to agent/Pod IAM](https://www.linkedin.com/posts/jubril-oyetunji-4a290a1a9_finops-share-7535741126360768513-KOtn/), added a [credential daemon for local workstations](https://www.linkedin.com/posts/jflombardo_credential-daemon-tokens-share-7535016883830312960-lWAt/), and (something near and dear to my heart) expanded the credential providers in [AgentCore Identity](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/identity.html) into a full-featured [IAM Credential Broker](https://docs.aws.amazon.com/IAM/latest/UserGuide/credential-broker.html), now in public preview. The broker takes the boilerplate of acquiring and refreshing credentials off your agents, which is great, but by default it hands the sensitive API keys/access tokens directly to the agent. That's the one thing I typically argue you should NOT do, so let's look at how to fix it.

Credential Broker "obtains, refreshes, and vaults the credentials that an agent or workload on AWS needs to call systems outside AWS". Commonly that's OAuth access tokens from the client credentials, authorization code (3LO), and token exchange (OBO) flows, but also things like [long-lived static API keys](https://www.linkedin.com/posts/ceposta_api-keys-are-the-worst-why-you-have-share-7534096647874756611-62qj/). Since it lives in IAM rather than AgentCore, it works from Lambda, ECS, EKS, EC2, etc. That's where it should be, since credential brokering belongs anywhere an agent (or any workload) calls a SaaS API.

So how does it hand out the credential? The agent calls the broker's `GetOAuthToken` or `GetApiKey` with its IAM role and gets the access token or API key back. In the docs' own words, "the agent receives a short-lived access token and doesn't handle the authorization server's client secret." That's a real improvement over a client secret in an environment variable, but the agent is still holding a bearer credential, which is exactly what the [Credential Injection Patterns for AI Agents series](/blog/2026-07-27-credential-injection-ai-agent-egress-cb4a/) argued against. So use Credential Broker, but don't let the agent call it. Put a gateway in front that calls the broker on the agent's behalf and injects the credential on the way out.

I built a [reference architecture repo](https://github.com/christian-posta/aws-credential-broker-agw) that does this with stock [agentgateway](https://agentgateway.dev) v1.7.0 on ECS Fargate, config only, no custom code, and it has two working patterns.

- **Model 2:** the gateway calls the broker under its own role, with the agent's identity passed as an IAM session tag.
- **Model 5b:** the gateway has no AWS credentials at all, the agent signs the broker request, and the gateway sends it through a private endpoint only it can reach.

The repo also [walks through the models that don't work](https://github.com/christian-posta/aws-credential-broker-agw/blob/main/docs/trust-models.md) (or don't work with AWS-issued tokens), and why.

## What Credential Broker gives you

You create a [pool, add providers](https://docs.aws.amazon.com/IAM/latest/UserGuide/credential-broker-concepts.html) to it (an OAuth client for Cognito/Okta/Entra/Salesforce, an API key for some search API, etc), and grant IAM principals `credentialbroker:GetOAuthToken` or `credentialbroker:GetApiKey`. The broker reads the client secret from Secrets Manager as the caller, so you can lock the secret down with `aws:CalledVia = credentialbroker.amazonaws.com` and nobody reads it directly. It caches a token for up to an hour, refreshes 3LO tokens from the stored refresh token, and every call shows up in CloudTrail with the role session that made it. 

From the agent's side, the default usage looks like this (boto3, the client credentials flow against Cognito from the reference architecture):

```python
broker = boto3.client("credentialbroker", region_name="us-west-2")
resp = broker.get_o_auth_token(
    credentialProviderArn=ORDERS_PROVIDER_ARN,
    grantType="CLIENT_CREDENTIALS",
    scopes=["orders/read"],
)
token = resp["accessToken"]   # the Cognito access token, now in the agent's memory
requests.get(ORDERS_API, headers={"Authorization": f"Bearer {token}"})
```

For an API key provider it's `get_api_key(...)` and you get `apiKey` back. The reference architecture repo calls this ["model 0"](https://github.com/christian-posta/aws-credential-broker-agw/blob/main/docs/trust-models.md), the AWS default. Nothing about it is wrong from an IAM point of view. The agent's role is scoped to its providers, CloudTrail attributes the call, and the client secret never leaves Secrets Manager. The problem is the last two lines.

## Doesn't AWS already do short-lived and sender-constrained?

In [part 1](/blog/2026-07-27-credential-injection-ai-agent-egress-cb4a/) I laid out three options for agent credentials (from the [CB4A draft](https://datatracker.ietf.org/doc/html/draft-hartman-credential-broker-4-agents-00)): make them expire fast, make them non-transferable (sender constraints / proof of possession), or don't give the agent a credential at all. The first two shrink the blast radius of a leak. They work great when both ends of the connection support them, which for SaaS APIs is almost never.

AWS's own half of this flow actually does the first two well. The agent's role session credentials are temporary, and a [SigV4](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv.html) request is effectively proof of possession.

So what actually comes back from the credential broker? The Cognito access token in the reference architecture is a plain OAuth bearer token, and the broker has NO say in how long it lives. The authorization server that issued it (Cognito, Okta, Salesforce, etc) decides that, so if it hands out 24-hour tokens, your agent is holding a 24-hour token. The API key is worse, it's static and never expires. Neither one is sender-constrained, and there's no [DPoP (RFC 9449)](https://datatracker.ietf.org/doc/html/rfc9449) option on the broker, which wouldn't help much anyway since the SaaS on the other end would have to check the proof. So we're back to the world from [part 1](/blog/2026-07-27-credential-injection-ai-agent-egress-cb4a/), where GitHub PATs, API keys, and the overwhelming majority of SaaS OAuth tokens are bearer credentials, and anyone holding them can use them.

{{< reuse-image src="img/blog/aws-credbroker/aws-sigv4-vs-bearer.png" alt="SigV4 to the broker is signed and short-lived, the token that comes back is a bearer credential" >}}

_"But the docs say it's a short-lived token, and the agent never sees the client secret. Isn't that good enough?"_

It's better, and I'd take it over a client secret in an env var any day. But however long the token lives, it sits in the memory of a stochastic system that can be talked into putting it in a tool call, a log line, a model context, or a "hey can you run this for me" request. Kenneth Hartman's [CB4A draft](https://datatracker.ietf.org/doc/html/draft-hartman-credential-broker-4-agents-00) lists this as the weakness of its Model B ("the agent holds a real (if temporary) credential in memory"), and for the API key case the AWS default is closer to Model C. Model A, the proxy gateway, is what I argued for in part 1, and it fits Credential Broker well.

## Put agentgateway in front of the broker

{{< reuse-image src="img/blog/aws-credbroker/aws-default-vs-gateway.png" alt="The AWS default hands the token to the agent; with agentgateway in front, the agent never holds it" >}}

The reference architecture does this two ways, model 2 and model 5b (the numbers come from the repo's [trust-models.md](https://github.com/christian-posta/aws-credential-broker-agw/blob/main/docs/trust-models.md), which also covers the AWS default as model 0 and the variants I didn't build). Both have the same goal. The agent never holds the OAuth token or API key, agentgateway gets it from Credential Broker and injects it on the upstream request, and which credential the gateway can get depends on the agent's authenticated identity. AWS IAM should still enforce which providers each agent can use, and CloudTrail should still attribute each broker call to the agent.

But how does the gateway know who the agent is? The reference architecture uses an AWS-signed JWT from `sts:GetWebIdentityToken` ([outbound identity federation](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_outbound.html)). The agent's role asks STS for a token with `aud=agentgateway`, AWS sets `sub` to the role ARN that actually made the call, and agentgateway validates it against the account's JWKS. It grants no AWS access by itself, and the agent role's `sts:IdentityTokenAudience` condition means the agent can only mint tokens for the gateway.

```yaml
jwtAuth:
  mode: strict
  providers:
  - issuer: ${AGENT_JWT_ISSUER}
    audiences: [agentgateway]
    jwks:
      url: ${AGENT_JWT_ISSUER}/.well-known/jwks.json
```

So who gets to call the broker as agent A? That's where the two models differ.

## Model 2: the gateway calls the broker

{{< reuse-image src="img/blog/aws-credbroker/model2-flow.png" alt="Model 2: the gateway assumes a tagged role and calls the broker" >}}

In model 2 the gateway calls the broker itself. Credential Broker has no subject field in the request (whoever signs the SigV4 request is "who"), so the agent's identity has to get into the IAM session somehow. The gateway's own role (`agwcb-gateway`) can do exactly one thing, assume a broker access role with a [session tag](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_session-tags.html). The access role's permissions use [ABAC](https://docs.aws.amazon.com/IAM/latest/UserGuide/introduction_attribute-based-access-control.html) to compare that tag with a tag on the provider:

```json
{ "Effect": "Allow",
  "Action": ["credentialbroker:GetOAuthToken", "credentialbroker:GetApiKey"],
  "Resource": "*",
  "Condition": { "StringEquals": { "aws:ResourceTag/agent": "${aws:PrincipalTag/agent}" } } }
```

Each provider is tagged `agent=<the one agent allowed to use it>`. The trust policy on the access role only lets the gateway role assume it, requires an `agent` tag, and only accepts `agent` as a tag key. The agent roles themselves have no `credentialbroker:*` permissions at all.

In agentgateway this is an [`extAuthz`](/docs/standalone/latest/documentation/configuration/security/authorization/external-authz/) HTTP callout to the broker, signed by `backendAuth.aws` with `assumeRole`, followed by [`backendAuth.key`](/docs/standalone/latest/documentation/configuration/security/backend-authn/key/) to inject the result. Trimmed down to the orders route:

```yaml
extAuthz:
  conditional:
  - condition: &ordersAllowed 'jwt.sub == "arn:aws:iam::${ACCOUNT_ID}:role/agwcb-billing-agent"'
    host: credentialbroker.us-west-2.api.aws:443
    policies:
      backendTLS: {}
      backendAuth:
        aws:
          serviceName: credentialbroker
          region: us-west-2
          assumeRole:
            roleArn: arn:aws:iam::${ACCOUNT_ID}:role/agwcb-credbroker-access
            sessionName: { expression: 'request.headers["x-agwcb-agent"]' }
            tags:
            - key: agent
              expression: 'request.headers["x-agwcb-agent"]'
    includeRequestHeaders: [x-agwcb-none]
    cache:
      key: [ 'jwt.sub', '"orders"' ]
      ttl: 'duration("300s")'
    protocol:
      http:
        path: '"/oauth2/token"'
        addRequestHeaders:
          ":method": '"POST"'
          content-type: '"application/json"'
          user-agent: '"agentgateway/1.7.0 credential-proxy"'
          x-agwcb-agent: 'jwt.sub.regexReplace("^arn:aws:iam::[0-9]+:role/", "")'
        body: |
          {"credentialProviderArn": "${ORDERS_PROVIDER_ARN}",
           "grantType": "CLIENT_CREDENTIALS", "scopes": ["orders/read"]}
        metadata:
          token: 'json(response.body).accessToken'
authorization:
  rules:
  - require: *ordersAllowed
backendAuth:
  key:
    expression: '"Bearer " + extauthz.token'
    location: { header: { name: authorization } }
```

The callout request doesn't carry the agent's JWT claims, so the CEL in `assumeRole` can't read `jwt.sub` directly. The gateway derives the agent id from `sub` and sets it in a header itself (`x-agwcb-agent`), and `includeRequestHeaders` lists a header that's never present, so the agent can't slip in its own value. `authorization` runs after `extAuthz`, so the broker call is wrapped in `conditional` with the same expression as the allow list, otherwise a denied agent would still trigger a broker call. And Credential Broker rejects requests with no `User-Agent` with an HTML 403 page (not a JSON AWS error), which cost me more time than anything else when I was building this.

Before calling the gateway, the client retrieves its identity token and calls the gateway. The client code is about as simple as it gets. Get the JWT, call the API through the gateway:

```python
sts = boto3.client("sts", region_name="us-west-2")
jwt = sts.get_web_identity_token(Audience=["agentgateway"], SigningAlgorithm="ES384",
                                 DurationSeconds=300)["WebIdentityToken"]

req = urllib.request.Request(GATEWAY + "/orders", headers={"Authorization": "Bearer " + jwt})
print(urllib.request.urlopen(req).read().decode())
```

So what's the weakness? The gateway decides who the agent is. IAM believes whatever session tag the gateway sets, so a compromised (or badly misconfigured) gateway can tag itself as any agent, at any time, whether or not that agent is sending it traffic. If your threat model includes the gateway itself, model 2 doesn't cover it.

## Model 5b: the agent signs, the gateway sends

{{< reuse-image src="img/blog/aws-credbroker/model5b-flow.png" alt="Model 5b: the agent signs, the gateway sends through the broker VPC endpoint" >}}

Model 5b came out of asking whether the gateway could hold no AWS credentials at all. The idea is to let the agent's own IAM role make the broker call, while the request physically leaves from the gateway. The agent proves it wants this exact request (a SigV4 signature), the gateway is the only party that can deliver it (the network), and the response with the token goes to whoever sent the request, which is the gateway.

1. **A Credential Broker VPC endpoint** (`com.amazonaws.us-west-2.credentialbroker`, [PrivateLink](https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html)) whose security group admits port 443 only from the gateway's security group. Private DNS is off, so nothing else in the VPC changes how it reaches the broker.
2. **The agent's role gets broker permissions**, but only with [`aws:SourceVpce`](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-keys.html) equal to that endpoint. AWS sets that key from the endpoint the request actually came through, so the agent can't supply it. A call through the public endpoint has no `aws:SourceVpce` and gets denied.
3. **The gateway can't call without an agent.** It has no broker or STS permissions at all.

{{< reuse-image src="img/blog/aws-credbroker/model5b-network.png" alt="Model 5b network: only agentgateway-5b can reach the broker endpoint" >}}

The gateway config looks a lot like model 2, minus the `backendAuth.aws` block. The agent sends its signature in `x-agent-amz-*` headers along with the bytes it signed, and the gateway copies them onto the callout:

```yaml
extAuthz:
  conditional:
  - condition: &ordersAllowed >-
      jwt.sub == "arn:aws:iam::${ACCOUNT_ID}:role/agwcb-billing-agent"
      && "x-agent-amz-body" in request.headers
      && string(base64Decode(request.headers["x-agent-amz-body"])).with(raw, json(raw).with(b,
           b == {"credentialProviderArn": "${ORDERS_PROVIDER_ARN}",
                 "grantType": "CLIENT_CREDENTIALS", "scopes": ["orders/read"]}
           && size(raw.regexReplaceAll("\\s", "")) == size(toJson(b))))
    host: ${CB_VPCE_DNS}:443
    policies:
      backendTLS: {}
      http:
        requestTimeout: 10s
    includeRequestHeaders: [x-agwcb-none]
    protocol:
      http:
        path: '"/oauth2/token"'
        addRequestHeaders:
          ":method": '"POST"'
          content-type: '"application/json"'
          user-agent: '"agentgateway/1.7.0 credential-proxy"'
          x-amz-date: 'request.headers["x-agent-amz-date"]'
          x-amz-security-token: 'request.headers["x-agent-amz-security-token"]'
          authorization: 'request.headers["x-agent-amz-authorization"]'
        body: 'base64Decode(request.headers["x-agent-amz-body"])'
        metadata:
          token: 'json(response.body).accessToken'
authorization:
  rules:
  - require: *ordersAllowed
requestHeaderModifier:
  remove: [x-agent-amz-date, x-agent-amz-security-token, x-agent-amz-authorization, x-agent-amz-body]
backendAuth:
  key:
    expression: '"Bearer " + extauthz.token'
    location: { header: { name: authorization } }
```

The client is where model 5b costs a little more. The agent makes the normal SDK call it would make to call the broker directly, with `endpoint_url` set to the VPC endpoint, and a `before-send` hook stops it before anything goes out:

```python
broker = boto3.client("credentialbroker", region_name="us-west-2", endpoint_url=ENDPOINT)
signed = {}

def stop_before_send(request, **_):
    signed["headers"], signed["body"] = request.headers, request.body
    return AWSResponse(request.url, 200, {}, None)  # a fake response, nothing is sent

broker.meta.events.register("before-send", stop_before_send)
try:
    broker.get_o_auth_token(**ORDERS)   # the same request the /orders route allows
except Exception:
    pass  # the fake response doesn't parse, only the signed request matters

req = urllib.request.Request(GATEWAY + "/orders", headers={
    "Authorization": "Bearer " + jwt,
    "x-agent-amz-date": text(signed["headers"]["X-Amz-Date"]),
    "x-agent-amz-security-token": text(signed["headers"]["X-Amz-Security-Token"]),
    "x-agent-amz-authorization": text(signed["headers"]["Authorization"]),
    "x-agent-amz-body": base64.b64encode(body).decode(),
})
```

So the agent has to know the endpoint's DNS name and each route's provider and scopes, it signs on every call (a signature is good for about five minutes), and it sends four extra headers. Compare that to model 2's two lines. The gateway could publish the per-route requests to make this easier, but today the agent carries that knowledge.

What you get for it is the strongest attribution and the smallest gateway blast radius of anything I tried. CloudTrail shows each broker call as the agent's own role session (`assumed-role/agwcb-<agent>/<task id>`) with the `vpcEndpointId` set, and the gateway logs the same access key id from the signature. A compromised gateway can't request new credentials for anyone. It can resend a signed request it received, but only that exact request, and only until the signature expires (in the reference architecture, a signature was accepted at 0 to 4 minutes and rejected from 5 minutes on). A signature over `orders/write` sent with an `orders/read` body fails at the broker with a signature mismatch, and a valid signature over a body the route doesn't allow never leaves the gateway.

Model 5b only works if the network is locked down. The endpoint's security group is the trust boundary, so anyone who can change the network or IAM can get around it, even though the agent can't. Whoever can launch a task with an agent role (`ecs:RunTask` plus `iam:PassRole`) chooses its security groups, so they could start an agent task in the gateway's security group and get the raw token.

So how do you lock it down? The strongest option is to put agentgateway-5b and the broker endpoint in their own egress account/VPC, so the boundary is an account instead of a security group (I haven't tested the cross-account `aws:SourceVpce` part yet). Beyond that, limit who can launch agent tasks and change the endpoint with SCPs, and alert on any broker call in CloudTrail that doesn't match a gateway log line. The details, including what ECS IAM conditions can and can't restrict, are in the [reference architecture](https://github.com/christian-posta/aws-credential-broker-agw#locking-down-the-network-for-production).

## Comparing the two

{{< reuse-image src="img/blog/aws-credbroker/compromised-gateway-2-vs-5b.png" alt="What a compromised gateway can do in model 2 vs model 5b" >}}

| | Model 2 | Model 5b |
|---|---|---|
| Who signs the broker call | The gateway, as `agwcb-credbroker-access` | The agent, as its own task role |
| Where the agent's identity comes from | A session tag the gateway sets | A tag on the agent's own role |
| Why the agent can't call the broker itself | Its role has no broker permission | Its permission requires `aws:SourceVpce`, and only the gateway can reach the endpoint |
| Can the gateway act as agent A without A? | Yes, at any time | No, only replay A's exact signed request for ~5 min |
| CloudTrail shows | `assumed-role/agwcb-credbroker-access/<agent>` | The agent's own role session |
| Client work | Get a JWT | Get a JWT, sign the broker request on every call, send 4 extra headers |
| Gateway AWS credentials | Yes | None |

<div style="background-color: #e8f5e9; border-left: 4px solid #4caf50; padding: 1em 1.5em; margin: 1.5em 0; border-radius: 0 5px 5px 0; font-size: 1.1em; line-height: 1.6;">
Use AWS IAM Credential Broker as the vault for your agents' SaaS credentials, everywhere, not only on AgentCore. But <strong>don't let the agent call the broker</strong>. Put agentgateway in front of it, let IAM keep enforcing which providers each agent can use, and inject the credential on egress. <br><br>
Model 2 is the easier one to run and the client barely changes. Model 5b is the one to reach for when your security team's question is "what happens when the gateway is compromised?"
</div>

## What this still doesn't solve

I don't want this to come across as a panacea.

- **The gateway still sees the token, and the upstream still gets a plain bearer token.** The gateway injects it, so it sees plaintext on every request, the same as any TLS-intercepting egress proxy you already run. That's what [part 4](/blog/2026-11-22-eliminating-plaintext-credential-injection/) was about, and model 5b doesn't change it.
- **Tokens are per provider, not per agent.** The broker returned the same cached token to different IAM callers for the same provider and scopes. If you need per-agent tokens at the SaaS, you need per-agent providers.
- **Tagging is now an access grant.** In both models, which agent may use which provider comes down to who can write tags. Restrict `TagResource` / `UntagResource` on providers (and tags at create time) to an admin role with an SCP or permissions boundary. Also, a tag holds one value, so several agents per provider means a team tag or a delimited list with `StringLike`.
- **It's a preview.** Credential Broker needs AWS CLI 2.42.7 or later, the API may change, and I only exercised client credentials and API keys. The 3LO and OBO flows should fit the same gateway pattern, but I haven't tested them.
- **One IAM role per agent.** The reference architecture's agent identity is the role ARN, so two replicas sharing a role look identical. The [IAM agent and workload identity](https://docs.aws.amazon.com/IAM/latest/UserGuide/agent-workload-identity.html) preview announced at re:Invent gives each workload a SPIFFE ID (EKS and AgentCore only for now), which would let many agents share one role and still be told apart.

## Wrapping up

Credential Broker gets the OAuth plumbing and client secrets out of agent code and into something IAM governs and CloudTrail audits. Use it everywhere your agents run, not only on AgentCore. Just don't take the last step the docs show you and hand the token to the agent. Put a gateway in front of the broker, keep IAM enforcing who gets what, and pick model 2 or model 5b depending on how much you trust the gateway.

Links:

- AWS: [IAM Credential Broker (Preview) docs](https://docs.aws.amazon.com/IAM/latest/UserGuide/credential-broker.html), [product page](https://aws.amazon.com/iam/credential-broker/)
- The reference architecture repo: [christian-posta/aws-credential-broker-agw](https://github.com/christian-posta/aws-credential-broker-agw) (start with the README and [trust-models.md](https://github.com/christian-posta/aws-credential-broker-agw/blob/main/docs/trust-models.md), which covers models 0 through 5b, including the ones that don't work)
- The Credential Injection Patterns for AI Agents series:
  - Part 1: [Don't Give the Agent the Keys](/blog/2026-07-27-credential-injection-ai-agent-egress-cb4a/)
  - Part 2: [Protecting the Token Vault with AWS KMS](/blog/2026-08-03-protecting-token-vault-kms-credential-injection/)
  - Part 2.5: [Where KMS Grants Stop Scaling](/blog/2026-10-20-credential-brokering-mode-3-at-scale/)
  - Part 3: [Protecting the Token Vault with OpenBao](/blog/2026-11-02-protecting-token-vault-openbao-credential-injection/)
  - Part 4: [Eliminating Plaintext](/blog/2026-11-22-eliminating-plaintext-credential-injection/)

If you disagree, have alternative view points, or want to share encouragement, I would love to know!! Please share in the comments or social: (My LinkedIn: [/in/ceposta](https://linkedin.com/in/ceposta))
