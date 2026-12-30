Backend authentication is how the gateway proves its own identity to an upstream service. Client authentication is the opposite direction: how a client proves its identity to the gateway. The two are separate settings, and most routes need both.

A request therefore carries up to two credentials at different points in its life. The client sends one to the gateway, and the gateway sends a different one to the backend. What connects them is that the client credential is often what the gateway uses to get the backend credential.

## Choose a method

Start from what the upstream expects, not from what the client sends.

| The upstream expects | Use | Where the credential comes from |
| -- | -- | -- |
| A fixed API key or token | **Static key** | A value that you configure, or a Secret or file that you control |
| The JWT that the client already sent | **Passthrough** | The token that a JWT authentication policy on the route validated |
| A token issued by AWS, Azure, or Google Cloud | **Cloud provider credentials** | The cloud provider, in exchange for the gateway's own identity |
| A GitHub Copilot token | **Cloud provider credentials** | {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x" >}}A Kubernetes Secret, or local token discovery in standalone mode{{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x" >}}Local token discovery in standalone mode{{< /version >}} |
| A JWT signed by your private key, fresh on every request | **Signed JWT** | The gateway signs one per request from a key that you supply |
| A narrower token, derived from the client's credential at one authorization server | **OAuth token exchange** | An authorization server, in exchange for the client credential |
| A token from an authorization server that did not authenticate the user | **Cross App Access** | Two authorization servers, across a trust boundary |{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| An OAuth token for the gateway itself, with no user involved | **OAuth client credentials** | An authorization server, in exchange for the gateway's own client ID and credential |{{< /version >}}

The families in more detail:

* **Static key.** The simplest case, and the right one whenever the backend issues you a long-lived credential. Prefer a Secret or a file over an inline value, so that the credential is not stored in the configuration.
* **Passthrough.** Sends the client JWT on to the backend unchanged. Use it when the backend validates the same JWT that the gateway validated, such as two services that trust the same issuer.
* **Cloud provider credentials.** The gateway authenticates as itself, using the identity of the workload it runs as. This is the method to reach for on a managed cluster, because it needs no stored secret: the cloud supplies the identity and the gateway exchanges it for a token. Each provider also accepts an explicit credential when the ambient identity is not the one you want.
* **Signed JWT.** For an upstream that rejects durable credentials outright and wants a fresh keypair-signed JWT on each call. The Snowflake SQL API is the common example.
* **OAuth token exchange.** Narrows or re-scopes the client's credential. Use it when the client identity should reach the backend, but not the client's original token, and when one authorization server can issue the new token.
* **Cross App Access.** Token exchange across a trust boundary, using the OAuth Identity Assertion Authorization Grant. The identity provider that authenticated the user and the authorization server that guards the resource are different parties, so the gateway performs two exchanges and holds a client registration at each. For a single-leg exchange, use OAuth token exchange instead.{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
* **OAuth client credentials.** The gateway requests a token with its own OAuth client, so every user reaches the backend as the same identity. Use it when the backend accepts OAuth tokens but the client identity does not matter, or when the client sends no token. For an example, see {{< conditional-text include-if="kubernetes" >}}[Use client credentials without an incoming token]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/standard/#client-credentials" >}}){{< /conditional-text >}}{{< conditional-text include-if="standalone" >}}[Client credentials grant]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/#client-credentials" >}}){{< /conditional-text >}}.{{< /version >}}

Availability and configuration vary by mode and version. For example, Signed JWT arrived in 1.5.x. For the full matrix, see [Method availability](#method-availability-and-field-differences).

{{% conditional-text include-if="kubernetes" %}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x" >}}To use [GitHub Copilot]({{< link-hextra path="/documentation/security/backend-authn/providers/copilot/" >}}) in Kubernetes, store the token in a Secret and reference it from the backend with `policies.auth.secretRef`.{{< /version >}}{{% /conditional-text %}}

## Combine methods

A policy sets **at most one** of the methods above. They are alternatives, not layers, and configuring two is rejected rather than applied in some order.

One mechanism is additive. A `credentials` list injects extra credentials, each to its own location, and it works either on its own or alongside a primary method. Use it for an upstream that wants two credentials on the same request, such as a bearer token and a subscription key.

## Backend authentication and client authentication

The two directions interact in one way that is easy to miss: **a client authentication policy removes the credential it validates.**

A JWT, API key, or basic auth policy reads the client credential from a location, validates it, and then strips it from the request so that the backend does not see it. A credential that the policy reads with a CEL expression is the exception, as described in [Credentials that a CEL expression reads](#expression-location). Stripping the credential is usually what you want. It also means the credential is gone by the time backend authentication runs, which matters for two of the methods:

* **Passthrough puts a JWT back.** The method re-sends the token that a JWT authentication policy on the route validated. An API key or basic auth credential stays stripped. On a route with no client authentication policy, passthrough does nothing because nothing removed the credential in the first place.
* **Token exchange and Cross App Access read the request.** Both take the subject token from a location on the incoming request, defaulting to the `Authorization` header with a `Bearer ` prefix. If a client authentication policy on the same route has already stripped that header, the exchange finds nothing to exchange.

> [!WARNING]
> Do not point a client authentication policy and a token exchange at the same location. The JWT policy validates the token and strips it, the exchange then has no subject token, and the request fails with a `400` and a body of `invalid request`. The policy status looks healthy, and the reason appears only in the gateway log at debug level.
>
> ```
> debug http::auth::oauth oauth token exchange subject token missing source=Header { name: "authorization", prefix: Some("Bearer ") }
> ```
>
> Any of the following fixes it.
>
> * **Read the validated token instead of the header.** Set the exchange's `subjectToken.source.expression` to the `jwt.rawToken.unredacted()` CEL expression, which reads the token from the JWT policy's own result rather than from the request.
> * **Move one of the two locations.** Read the client credential from a different header in the client authentication policy, or point `subjectToken.source` at wherever the credential actually is.{{< version exclude-if="2026.7.1" >}}
> * **Keep the credential in place.** Set `preserveToken: true` on the client authentication policy so that it leaves the validated token where it found it, and the exchange reads it as usual. The token then stays in the request for every policy that runs later, so prefer one of the other two options when only the exchange needs it.{{< /version >}}

The other methods do not read the client credential at all, so they compose with any client authentication policy without further thought.

### Credentials that a CEL expression reads {#expression-location}

The gateway strips a validated credential only from a `header`, `queryParameter`, or `cookie` location. When a JWT, API key, or basic auth policy reads the credential with a CEL `expression` location, an expression can read any part of the request, so the location to remove is not known. The credential stays in the request, and the backend receives the credential. The same is true for an `expression` source in the `subjectToken` of a token exchange or Cross App Access, and in the `actorToken` of a token exchange.

To keep a client authentication credential from the backend, read it from a `header` location if the expression reads only one header. Otherwise, remove the header with a request transformation, as in the following example. The client authentication policy validates the credential before the transformation removes the header, so a request with a missing or invalid credential still fails with a `401` response.

{{% conditional-text include-if="kubernetes" %}}
The following example updates the `apikey-auth` policy from the API key authentication guide, so that the policy reads the key with a CEL expression and removes the header.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: apikey-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
  traffic:
    apiKeyAuthentication:
      mode: Strict
      configMapSelector:
        matchLabels:
          app: httpbin
      location:
        expression: 'request.headers["x-api-key"]'
    transformation:
      request:
        remove:
        - x-api-key
```

| Field | Description |
| -- | -- |
| `traffic.apiKeyAuthentication.location.expression` | The CEL expression that reads the API key from the request. In this example, the expression reads the `x-api-key` header. The gateway validates the key, but does not remove it. |
| `traffic.transformation.request.remove` | The request headers that the gateway removes before it forwards the request. List each header that the expression reads. |
{{% /conditional-text %}}
{{% conditional-text include-if="standalone" %}}
```yaml
policies:
  apiKey:
    mode: strict
    keys:
    - key: my-key
    location:
      expression: 'request.headers["x-api-key"]'
  transformations:
    request:
      remove:
      - x-api-key
```

| Field | Description |
| -- | -- |
| `apiKey.location.expression` | The CEL expression that reads the API key from the request. In this example, the expression reads the `x-api-key` header. The gateway validates the key, but does not remove it. |
| `transformations.request.remove` | The request headers that the gateway removes before it forwards the request. List each header that the expression reads. |
{{% /conditional-text %}}

For a token exchange or Cross App Access, do not remove the header with a route or gateway transformation. Those transformations run before the exchange, so the exchange finds no token and the request fails with a `400` response. Instead, read the token from a `header` source, or remove the header with a backend transformation, which runs after the exchange. {{% conditional-text include-if="kubernetes" %}}To add a backend transformation, set `backend.transformation.request.remove` in an {{< reuse "agw-docs/snippets/policy.md" >}} that targets the backend.{{% /conditional-text %}}{{% conditional-text include-if="standalone" %}}To add a backend transformation, set `transformations.request.remove` in the `policies` of the backend.{{% /conditional-text %}}

## When the gateway cannot get a credential {#fail-closed}

Backend authentication fails closed. If the gateway cannot get or build the backend credential for a request, the gateway rejects the request. The gateway does not forward the request to the backend without the credential. Requests that use other backend authentication policies are not affected.

Many of these failures do not appear in the policy status. A policy can report `Valid` while every request that uses the policy fails. When requests fail on a route with backend authentication, check the proxy logs for the cause. For the failures of each method, see the troubleshooting section of the page for that method.
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
The status code of the response shows where the failure happened.

| Status | Cause | Examples |
| -- | -- | -- |
| `502` | The credential provider failed. The response body starts with `backend authentication failed`. | AWS STS, Azure, or Google Cloud did not return credentials within five seconds. STS refused the `AssumeRole` call. A token endpoint could not be reached, returned a `5xx`, or returned a response that the gateway cannot use. |
| `500` | The gateway could not build the credential from its own configuration. The response body starts with `backend authentication failed`. | A `jwtSign` private key that the gateway cannot parse. A token endpoint that rejects the client credentials of the gateway with a `401` or `403`. |
| `400` | The request does not carry the token that a token exchange needs. The response body is `invalid request`. | No subject token or actor token at the configured source. The gateway does not call the token endpoint. |
| `403` | The subject token does not authorize the actor of a token exchange. | A token exchange that requires the `may_act` claim, where the `may_act` claim of the subject token does not match the actor token. The gateway does not call the token endpoint. |
{{< /version >}}

## Backend authentication is not authorization

Backend authentication decides **what credential the gateway sends**. It does not decide **who is allowed through**. A route that attaches a static key to every backend request still forwards every request that reaches it.

To decide which callers are allowed, and which tools or models they may reach, use an authorization policy alongside backend authentication. The two are complementary: authorization runs on the way in, backend authentication on the way out.
