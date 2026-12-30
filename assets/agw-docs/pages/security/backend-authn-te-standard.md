Exchange the incoming token for a backend-scoped token with the [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) token exchange grant, configured on an {{< reuse "agw-docs/snippets/policy.md" >}}.

## About

The `TokenExchange` grant is the default grant of the `oauthTokenExchange` backend authentication method. The gateway sends the incoming token to the authorization server as the `subject_token` and forwards the exchanged token to the backend.

In this guide, one Keycloak instance plays both roles: the authorization server that mints the exchanged token, and, after you add [edge validation](#edge-validation), the issuer that the gateway validates the incoming token against.

```mermaid
flowchart LR
    Client -- "1. Keycloak JWT" --> AGW[Agentgateway]
    AGW -- "2. validate against JWKS" --> KC["Keycloak<br>(validator + token endpoint)"]
    AGW -- "3. exchange (RFC 8693 subject_token)" --> KC
    KC -- "exchanged token" --> AGW
    AGW -- "4. Authorization: Bearer<br>exchanged token" --> Backend[httpbin]
```

For the JWT bearer grant, which sends the incoming token as an `assertion` instead, see [JWT bearer grant]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/jwt-bearer/" >}}). For an exchange that crosses a trust boundary between two authorization servers, see [Cross App Access]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/cross-app-access/" >}}).

## Before you begin

{{< reuse "agw-docs/snippets/prereq.md" >}}

## Deploy Keycloak

{{< reuse "agw-docs/snippets/keycloak-token-exchange.md" >}}

## Configure token exchange

Configure agentgateway to exchange tokens.

1. Create an {{< reuse "agw-docs/snippets/backend.md" >}} for the token endpoint, pointing at the in-cluster Keycloak Service.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: keycloak-token-endpoint
     namespace: httpbin
   spec:
     static:
       host: keycloak.httpbin.svc.cluster.local
       port: 8080
   EOF
   ```

2. Create a Kubernetes Secret with the gateway client's secret. This matches the `requester-client` secret from the imported realm.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: v1
   kind: Secret
   metadata:
     name: oauth-client
     namespace: httpbin
   type: Opaque
   stringData:
     clientSecret: requester-secret
   EOF
   ```

3. Create an {{< reuse "agw-docs/snippets/policy.md" >}} that attaches the `oauthTokenExchange` method to the `httpbin` Service. The `backendRef` field references the {{< reuse "agw-docs/snippets/backend.md" >}}, `path` sets the token endpoint path, and `grantType` selects the RFC 8693 exchange.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: backend-token-exchange
     namespace: httpbin
   spec:
     targetRefs:
     - group: ""
       kind: Service
       name: httpbin
     backend:
       auth:
         oauthTokenExchange:
           backendRef:
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
             name: keycloak-token-endpoint
           path: /realms/backend-oauth/protocol/openid-connect/token
           grantType: TokenExchange
           audiences:
           - target-client
           clientAuth:
             clientId: requester-client
             method: ClientSecretBasic
             secretRef:
               name: oauth-client
   EOF
   ```

   {{< reuse "agw-docs/snippets/oauth-token-exchange-fields.md" >}}

4. Confirm that the policy is accepted and attached.

   ```sh
   kubectl -n httpbin get {{< reuse "agw-docs/snippets/policy.md" >}} backend-token-exchange -o jsonpath='{.status.ancestors[0].conditions[*].type}={.status.ancestors[0].conditions[*].status}{"\n"}'
   ```

   Example output:

   ```
   Accepted Attached=True True
   ```

## Verify the exchange

Mint the incoming token, send a request through agentgateway with it, and verify that the token the gateway forwards is a different one: it is issued for the `target-client` audience with `requester-client` as the authorized party (`azp`), not the client that minted the incoming token.

1. Port-forward the Keycloak Service so that you can reach its token endpoint locally.

   ```sh
   kubectl port-forward -n httpbin svc/keycloak 8080:8080
   ```

2. In another terminal, mint the incoming token. Mint a user token from the `backend-oauth` realm as `initial-client`; the gateway sends this as the `subject_token`. Tokens expire, so re-mint if you come back later.

   ```sh
   export INBOUND_TOKEN="$(curl -s http://localhost:8080/realms/backend-oauth/protocol/openid-connect/token \
     -u initial-client:initial-secret -d grant_type=password \
     -d username=testuser -d password=testpass | jq -r .access_token)"
   echo $INBOUND_TOKEN
   ```

3. Send a request to the httpbin `/headers` endpoint through the gateway, with the incoming token. The gateway exchanges the token at Keycloak and forwards the request to httpbin with the *exchanged* token. Because httpbin reflects the request headers, you can see the token that the gateway forwarded.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS:80/headers \
     -H "host: www.example.com" \
     -H "authorization: Bearer $INBOUND_TOKEN"
   ```

   In the response, note that the `Authorization` header reflected by httpbin contains a *different* token than the one you sent.

4. Extract the exchanged token from the reflected `Authorization` header and decode its payload, to confirm the exchange.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS:80/headers \
     -H "host: www.example.com" \
     -H "authorization: Bearer $INBOUND_TOKEN" \
     | jq -r '.headers.Authorization[0] | sub("^Bearer ";"")' \
     | cut -d. -f2 \
     | jq -R 'gsub("-";"+") | gsub("_";"/") | . + ("=" * ((4 - (length % 4)) % 4)) | @base64d | fromjson'
   ```

   The decoded token was issued for the target audience (`aud`), and its authorized party (`azp`) is the gateway's client (`requester-client`), not the client that minted the incoming token. The `sub` claim still identifies `testuser`, so the backend sees the same end user.

   ```json
   {
     "iss": "http://keycloak.httpbin.svc.cluster.local:8080/realms/backend-oauth",
     "aud": "target-client",
     "azp": "requester-client",
     "sub": "de07f63e-1e3e-4c17-ba99-882b1954fb04"
   }
   ```

## Validate the incoming token at the edge {#edge-validation}

The exchange presents the incoming token to the authorization server exactly as it arrived, and does not verify the signature first. Add a route-level `jwtAuthentication` policy so that an invalid or expired token is rejected at the gateway before any call to the token endpoint. The preceding steps leave it out so that the exchange is easy to follow on its own; add it before you use token exchange in production.

1. Create a second {{< reuse "agw-docs/snippets/policy.md" >}} that validates the incoming token against Keycloak's JWKS. This policy targets the `HTTPRoute`, not the Service, because validation belongs at the route.

   > [!IMPORTANT]
   > Set `preserveToken: true`. By default the gateway removes the JWT after it validates it, so the exchange finds no `subject_token` and every request fails with a `400` and the message `invalid request`. For more information, see {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[`preserveToken`]({{< link-hextra path="/documentation/security/extauth/jwt/setup/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[`preserveToken`]({{< link-hextra path="/documentation/security/jwt/setup/" >}}){{< /version >}}.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: jwt-edge
     namespace: httpbin
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: httpbin
     traffic:
       jwtAuthentication:
         preserveToken: true
         providers:
         - issuer: "http://keycloak.httpbin.svc.cluster.local:8080/realms/backend-oauth"
           jwks:
             remote:
               jwksPath: /realms/backend-oauth/protocol/openid-connect/certs
               backendRef:
                 group: ""
                 kind: Service
                 name: keycloak
                 port: 8080
   EOF
   ```

2. Send the same request again with the valid token from the previous section. The exchange still runs, and httpbin still reflects the exchanged token.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS:80/headers \
     -H "host: www.example.com" \
     -H "authorization: Bearer $INBOUND_TOKEN"
   ```

3. Send a request with a token that does not validate. The gateway rejects it with a `401`, and never calls the token endpoint.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS:80/headers \
     -H "host: www.example.com" \
     -H "authorization: Bearer not-a-valid-token"
   ```

   Example output:

   {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   ```
   authentication failure: the token header is malformed: Error(InvalidToken)
   ```
   {{< /version >}}
   {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   ```
   authentication failed
   ```

   The proxy logs record the reason, such as `authentication failure: the token header is malformed: Error(InvalidToken)`.
   {{< /version >}}

4. Send a request with no token at all. The gateway rejects this case too.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS:80/headers -H "host: www.example.com"
   ```

   Example output:

   {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   ```
   authentication failure: no bearer token found
   ```
   {{< /version >}}
   {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   ```
   authentication failed
   ```

   The proxy logs record the reason, such as `authentication failure: no bearer token found`.
   {{< /version >}}

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
## Use client credentials without an incoming token {#client-credentials}

Use `oauthClientCredentials` when the backend needs a token for the gateway itself, not for the user. The gateway sends `grant_type=client_credentials` to the token endpoint and adds the issued token to the backend request. The client does not need to send a token.

The following example uses the same Keycloak, token endpoint backend, and Secret as the token exchange example.

1. If you followed the token exchange steps, delete that policy. A backend can use only one of the two methods, and both policies target the `httpbin` Service. If you also enabled edge validation, delete the `jwt-edge` policy so that requests without a token are allowed.

   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} backend-token-exchange jwt-edge -n httpbin --ignore-not-found
   ```

2. Create a policy with the `oauthClientCredentials` method.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: backend-client-credentials
     namespace: httpbin
   spec:
     targetRefs:
     - group: ""
       kind: Service
       name: httpbin
     backend:
       auth:
         oauthClientCredentials:
           backendRef:
             group: {{< reuse "agw-docs/snippets/group.md" >}}
             kind: {{< reuse "agw-docs/snippets/backend.md" >}}
             name: keycloak-token-endpoint
           path: /realms/backend-oauth/protocol/openid-connect/token
           clientAuth:
             clientId: requester-client
             method: ClientSecretBasic
             secretRef:
               name: oauth-client
           audiences:
           - target-client
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}} For more information about these fields, see the [API docs]({{< link-hextra path="/reference/api/#oauthclientcredentials" >}}).

   | Field | Description |
   | -- | -- |
   | `backendRef` | The {{< reuse "agw-docs/snippets/backend.md" >}} for the token endpoint. Set either `backendRef` or `url`. |
   | `url` | The full address of the token endpoint, including the path. Do not set `path` when you use `url`. |
   | `path` | The path of the token endpoint. The value must start with `/`. Defaults to `/`. |
   | `clientAuth` | Required. The gateway's own OAuth client. Set `clientId`, and use `secretRef` or `privateKeyJwt` for the client credential. |
   | `audiences`, `scopes`, `resources` | Optional. The `audience`, `scope`, and `resource` parameters of the token request. |
   | `additionalParams` | Optional. Extra form parameters for the token request. Values are CEL expressions. You cannot override OAuth parameters that the gateway sets, such as `grant_type`, `client_id`, or `audience`. |
   | `location` | Optional. Where to put the issued token in the backend request. By default, the gateway uses the `Authorization` header with a `Bearer ` prefix. |
   | `cache` | Optional. By default, the gateway caches up to 8192 tokens in memory. A token is cached for 300 seconds if the response has no `expires_in`. To turn off the cache, set `maxEntries` to `0`. |

3. Send a request without a token, and review the `Authorization` header that httpbin received.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS:80/headers -H "host: www.example.com" | jq '.headers.Authorization'
   ```

   Example output:

   ```json
   [
     "Bearer eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUI..."
   ]
   ```
{{% /version %}}

## Token types {#token-types}

The `subjectToken.tokenType` and `actorToken.tokenType` fields accept a built-in name (`AccessToken`, `Jwt`, or `IdToken`), or any absolute URI without a fragment for an authorization server that defines its own token exchange profile. The gateway expands a built-in name to its `urn:ietf:params:oauth:token-type:*` form, and passes a custom URI through unchanged.

For example, set `subjectToken.tokenType` to the type that your authorization server expects.

```yaml
subjectToken:
  source:
    header:
      name: authorization
      prefix: "Bearer "
  tokenType: "urn:company:domain:human"
```

The gateway sends that value verbatim as the `subject_token_type` form parameter. An `actorToken.tokenType` value travels the same way, as `actor_token_type`.

An invalid value is rejected after you apply the policy, not by the API server. The policy reports `Accepted: True` with the reason `PartiallyValid` and the following message.

```
oauth subjectToken tokenType "not a uri" must be a built-in token type or an absolute URI without a fragment
```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
Every request that uses the policy fails with a `500` and the message `backend authentication failed`. The proxy logs record the cause, `oauthTokenExchange configuration is invalid`. The gateway does not call the token endpoint for these requests. Requests that do not use the policy are not affected.
{{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
The data plane refuses the policy, so every request on the route fails with a `400` and the message `invalid request`.
{{< /version >}}

### Request a token type {#requested-token-type}

Unlike the subject and actor token types, `requestedTokenType` is a closed set. Only `AccessToken`, `Jwt`, and `IdToken` can be requested, and the API server rejects the policy otherwise.

| Value | Result |
| -- | -- |
| A custom URI | `Unsupported value: "urn:company:domain:human": supported values: "AccessToken", "Jwt", "IdToken", "IdJag"` |
| `IdJag` | `requestedTokenType IdJag is only supported by crossAppAccess`. The value appears in the list because the type list is shared with [Cross App Access]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/cross-app-access/" >}}). |
| Any value, with the `JwtBearer` grant type | `requestedTokenType is only valid with TokenExchange grantType` |

When you set `requestedTokenType`, the gateway sends `requested_token_type` on the token request, then compares the `issued_token_type` of the response against it. A mismatch fails the exchange with {{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}`502`{{< /version >}}{{< version include-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}`500`{{< /version >}}. The request never reaches the backend.

{{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
```
backend authentication failed: token exchange returned issued_token_type urn:ietf:params:oauth:token-type:jwt, expected urn:ietf:params:oauth:token-type:access_token
```
{{< /version >}}
{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
```
backend authentication failed
```

The proxy logs record the cause, such as `token exchange returned issued_token_type urn:ietf:params:oauth:token-type:jwt, expected urn:ietf:params:oauth:token-type:access_token`.
{{< /version >}}

> [!NOTE]
> When you omit `requestedTokenType`, the gateway sends no `requested_token_type` parameter, and it does not check `issued_token_type` at all. The authorization server chooses the type, and the gateway accepts whatever the response returns. Set the field when the type of the issued token matters to the backend.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,2.2.x" >}}
### Require the subject to authorize the actor {#may-act}

In a delegation exchange, the request carries an actor token next to the subject token. By default, the gateway sends any actor token to the token endpoint. To exchange only for an actor that the subject token authorizes, set `actorToken.mayAct` to `Required`.

```yaml
actorToken:
  source:
    header:
      name: x-actor-token
  tokenType: Jwt
  mayAct: Required
```

With `mayAct: Required`, the gateway compares the `may_act` claim of the subject token with the claims of the actor token. Each member of `may_act` must match the claim of the same name in the actor token. For example, `"may_act": {"sub": "my-agent"}` authorizes only an actor token whose `sub` claim is `my-agent`. A member with an array value matches any of the listed values.

The gateway rejects the request with a `403` and does not call the token endpoint in the following cases.

* The subject token has no `may_act` claim or has a `may_act` claim that is not a JSON object.
* The `may_act` claim is an empty object.
* A member of the `may_act` claim does not match the actor token.

The gateway decodes the actor token to read the token claims but does not verify the signature. The token endpoint still validates both tokens.

The API server rejects `mayAct: Required` without `tokenType: Jwt`, with the message `mayAct Required requires tokenType Jwt`.
{{< /version >}}

### Support for non-compliant providers {#oauth-warnings}

The gateway accepts the following three settings for compatibility with providers that do not accept the standards-compliant forms. Each one logs a warning in the proxy and still forwards traffic. A future release might reject them, so prefer [RFC 8707](https://datatracker.ietf.org/doc/html/rfc8707) resource URIs, valid scope tokens, and header or cookie placement where your provider allows it.

| Setting | Warning in the proxy log |
| -- | -- |
| A `resources` entry that is not an absolute URI without a fragment | `oauth token exchange resource is not an absolute URI without a fragment` |
| A `scopes` entry with characters outside the [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749) scope-token grammar, such as a space, a quotation mark, a backslash, a control character, or a non-ASCII character | `oauth token exchange scopes contains an invalid OAuth scope-token` |
| `location.queryParameter`, which carries the exchanged token in a URI query parameter | `oauth token exchange is configured to forward the exchanged bearer token in a URI query parameter` |

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
The gateway also accepts a token endpoint response that sends `expires_in` as a numeric string, such as `"3599"`, instead of a JSON number. This form does not log a warning. A non-numeric string fails the exchange.
{{< /version >}}

## Troubleshooting

{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
Failures contacting the token endpoint or processing its response return `502`. Gateway-local configuration or credential insertion failures return `500`. Caller-caused OAuth errors retain their existing `4xx` status codes. A `502` does not automatically make the authentication flow retryable.

A token response whose `token_type` is not `Bearer`, such as `N_A`, is one of the failures that return `502`. The gateway does not forward the exchanged token to the backend.
{{< /version >}}

### subject_token validation failure

**What's happening:**

The token endpoint returns an `invalid_token` or `invalid_request` error, and the gateway responds with `HTTP 400`. The authorization server logs a `subject_token validation failure`.

**Why it's happening:**

The authorization server cannot validate the incoming token, often because the token's issuer (`iss`) does not match the issuer that the authorization server expects when the gateway reaches it. With Keycloak, this happens when the token is minted through one hostname (for example, a port-forward) but the gateway calls the token endpoint through a different in-cluster hostname.

**How to fix it:**

Make sure the incoming token's issuer matches the token endpoint's issuer as the gateway reaches it. For Keycloak in a cluster, pin the issuer with the `KC_HOSTNAME` environment variable so it is stable regardless of how Keycloak is reached.

## Next steps

This guide uses a demo Keycloak and the httpbin sample app. To use token exchange in production:

* **Point at your own authorization server.** Create an {{< reuse "agw-docs/snippets/backend.md" >}} for your IdP (such as Keycloak, Microsoft Entra, Okta, Auth0, or ZITADEL). Use port `443` for automatic backend TLS. Replace the demo realm, client IDs, audiences, and Kubernetes Secret with your own.
* **Attach the policy to the backends that need scoped tokens.** Target the {{< reuse "agw-docs/snippets/policy.md" >}} at the Services or {{< reuse "agw-docs/snippets/backend.md" >}}s that require their own credential, such as MCP servers, upstream APIs, or LLM providers. Pair it with route-level {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/security/jwt/" >}}){{< /version >}} to validate the incoming token first.
* **Use token exchange to preserve agent and user identity.** Token exchange lets the gateway hand each backend a narrowly scoped, per-backend token while preserving the caller's identity end-to-end. In agentic flows, the exchange can carry an agent acting on behalf of a user, so every downstream call keeps an auditable, least-privilege identity chain instead of sharing one broad credential.

## Cleanup

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} backend-token-exchange{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} backend-client-credentials{{< /version >}} jwt-edge -n httpbin --ignore-not-found
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} keycloak-token-endpoint -n httpbin
kubectl delete secret oauth-client -n httpbin
kubectl delete deployment keycloak -n httpbin
kubectl delete service keycloak -n httpbin
kubectl delete configmap backend-oauth-realm -n httpbin
```
