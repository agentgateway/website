## About

The `crossAppAccess` backend authentication method implements the [OAuth Identity Assertion Authorization Grant](https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/), also called "ID-JAG" or "Cross App Access" (XAA). With this method, agentgateway calls a downstream API as the authenticated end user, without requiring the user to interactively log in to that downstream app. This pattern is common in agentic scenarios where an agent calls other apps' APIs on behalf of the user, such as per-user access to MCP servers ([MCP enterprise-managed authorization](https://modelcontextprotocol.io/extensions/auth/enterprise-managed-authorization)).

The gateway acts as a confidential OAuth client and performs a two-leg exchange on each backend call:

1. **Authenticate the user.** The inbound request carries the user's OIDC ID token, validated by the {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[`jwtAuth` policy]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[`jwtAuth` policy]({{< link-hextra path="/documentation/configuration/security/jwt-authn/" >}}){{< /version >}}. The validated token is the subject of the exchange. The `jwtAuth` policy must validate an OIDC ID token, not an arbitrary access token, because the identity provider expects an ID token as the subject.
2. **Exchange the token.** The gateway performs two sequential exchanges:
   1. **RFC 8693 token exchange.** The gateway calls the user's identity provider (IdP) authorization server with an [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) token exchange and receives an ID-JAG assertion that is bound to the resource authorization server.
   2. **RFC 7523 JWT-bearer grant.** The gateway presents the ID-JAG to the resource's authorization server with an [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) JWT-bearer grant and receives a Bearer access token that is scoped to the downstream API.
3. **Attach and cache.** The Bearer token is added as `Authorization: Bearer <token>` to the upstream request and cached until shortly before it expires.

```mermaid
flowchart LR
    Client -- ID token --> AGW[Agentgateway]
    AGW -- "(a) token exchange" --> IdP[Identity provider]
    IdP -- ID-JAG --> AGW
    AGW -- "(b) jwt-bearer grant" --> RAS[Resource authorization server]
    RAS -- access token --> AGW
    AGW -- "Authorization: Bearer<br>access token" --> API[Downstream API]
```

Cross App Access differs from [OAuth token exchange]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/" >}}) in that it crosses a trust boundary: the IdP and the resource's authorization server are separate parties, so the gateway performs two exchanges and holds two client registrations, one at each token endpoint. For a single-leg exchange at one authorization server, use `oauthTokenExchange` instead.

## Before you begin

The following walkthrough runs a complete Cross App Access flow locally, with a Keycloak container that acts as both the IdP and the resource authorization server.

1. Make sure that you have the following tools installed.

   - [agentgateway binary]({{< link-hextra path="/documentation/setup/install/binary/" >}})
   - [Docker](https://docs.docker.com/get-docker/)
   - `python3` and `curl`

2. Clone the [agentgateway repository](https://github.com/agentgateway/agentgateway) and navigate to the example setup scripts.

   ```sh
   git clone https://github.com/agentgateway/agentgateway.git
   cd agentgateway
   {{< version exclude-if="main" >}}git checkout "v{{< reuse "agw-docs/versions/n-patch.md" >}}"{{< /version >}}
   cd examples/traffic-cross-app-access/keycloak
   {{< version include-if="1.8.x" >}}python3 - <<'PY'
   from pathlib import Path
   p = Path("gateway.yaml")
   p.write_text(p.read_text().replace(
       "host: http://localhost:8480/realms/idjag-demo/protocol/openid-connect/token",
       "host: localhost:8480\n                path: /realms/idjag-demo/protocol/openid-connect/token",
   ))
   PY
   {{< /version >}}
   ```

## Local example

In this example, you deploy Keycloak to act as the IdP that authenticates the user as well as the authorization server for the token exchange.

### Set up Keycloak as the IdP

Run and configure a local Keycloak that supports ID-JAG issuance. The demo uses a Keycloak build with the experimental `identity-assertion-jwt` feature, packaged as the `ceposta/keycloak:id-jag` container image.

1. Start Keycloak on port `8480`. The same port is mapped inside and outside the container so that the token issuer URL is consistent everywhere, which the self-referential demo setup requires.

   ```sh
   docker run --name kc-idjag --rm -d -p 8480:8480 \
     -e KC_BOOTSTRAP_ADMIN_USERNAME=admin -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin \
     ceposta/keycloak:id-jag start-dev --http-port=8480
   ```

2. Wait for Keycloak to be ready. Startup can take a few minutes, such as when the image platform does not match your machine and runs emulated.

   ```sh
   until [ "$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8480/realms/master)" = "200" ]; do sleep 5; done; echo "Keycloak ready"
   ```

3. Configure Keycloak with the demo realm. The script creates the `idjag-demo` realm, the `alice`/`alice` user, an `agent-client` (the gateway's requesting client, which mints the ID-JAG through token exchange), and a `resource-client` (the resource authorization server client, which consumes the ID-JAG through the JWT-bearer grant).

   ```sh
   KCADM="$PWD/docker/kcadm.sh" ./configure-keycloak.sh
   ```

   Example output:

   ```
   Keycloak configured:
     realm         : idjag-demo
     user          : alice / alice
     agent-client  : agent-secret     (requesting app; mints ID-JAG via token exchange)
     resource-client: resource-secret (resource AS; consumes ID-JAG via jwt-bearer)
     IdP           : self-idjag       (self-referential JWT_AUTHORIZATION_GRANT)
   ```

4. Allow HTTP access to the realm. When Keycloak runs in Docker, requests that arrive through the port mapping can be treated as external, and Keycloak then rejects them with an `HTTPS required` error.

   ```sh
   ./docker/kcadm.sh update realms/idjag-demo -s sslRequired=NONE
   ```

5. Start the echo backend, which acts as the downstream API and reflects the request headers that it receives, so that you can inspect the token the gateway forwards.

   ```sh
   python3 echo-backend.py &
   ```

### Configure the gateway

Run agentgateway with the Cross App Access policy.

1. Review the gateway configuration.
   
   - `jwtAuth` validates the inbound OIDC ID token.
   - `crossAppAccess` configures the two token endpoints: 
     - `identityProvider` authenticates as `agent-client`.
     - `resourceAuthorizationServer` authenticates as `resource-client`. 
   - `audience` must equal the resource identifier that the resource client is registered with.

   {{< version include-if="main" >}}
   {{% github-yaml url="https://agentgateway.dev/examples/traffic-cross-app-access/keycloak/gateway.yaml" %}}
   {{< /version >}}
   {{< version include-if="1.5.x" >}}
   {{% github-yaml url="https://raw.githubusercontent.com/agentgateway/agentgateway/v1.5.0/examples/traffic-cross-app-access/keycloak/gateway.yaml" %}}
   {{< /version >}}
   {{< version include-if="1.6.x" >}}
   {{% github-yaml url="https://raw.githubusercontent.com/agentgateway/agentgateway/v1.6.0/examples/traffic-cross-app-access/keycloak/gateway.yaml" %}}
   {{< /version >}}
   {{< version include-if="1.7.x" >}}
   {{% github-yaml url="https://raw.githubusercontent.com/agentgateway/agentgateway/v1.7.0/examples/traffic-cross-app-access/keycloak/gateway.yaml" %}}
   {{< /version >}}
   {{< version include-if="1.8.x" >}}
   {{% github-yaml url="https://raw.githubusercontent.com/agentgateway/agentgateway/v1.8.1/examples/traffic-cross-app-access/keycloak/gateway.yaml" %}}
   {{< /version >}}

2. Export the client secrets that the configuration reads as environment variables, and start the gateway. The gateway fetches the realm's JWKS at startup, so configure Keycloak before you start the gateway.

   ```sh
   export KC_AGENT_SECRET=agent-secret KC_RESOURCE_SECRET=resource-secret
   agentgateway -f ./gateway.yaml
   ```

### Verify the exchange

Send a request through the gateway as the demo user and confirm that the downstream API receives a different, backend-scoped access token.

1. In another terminal, mint alice's OIDC ID token from Keycloak. This token is the inbound credential and the subject of the exchange.

   ```sh
   ID_TOKEN=$(curl -s -X POST "http://localhost:8480/realms/idjag-demo/protocol/openid-connect/token" \
     -d grant_type=password -d client_id=agent-client -d client_secret=agent-secret \
     -d username=alice -d password=alice -d scope=openid \
     | python3 -c 'import sys,json;print(json.load(sys.stdin)["id_token"])')
   echo "${ID_TOKEN:0:40}..."
   ```

2. Send a request to the gateway with the ID token. The gateway validates the token, performs the two-leg exchange at Keycloak, and forwards the request to the echo backend with the resulting access token. The command decodes the token that the backend received.

   ```sh
   curl -s http://localhost:3030/todos -H "Authorization: Bearer $ID_TOKEN" | python3 -c '
   import sys,json,base64
   d=json.load(sys.stdin)
   tok=(d["headers"].get("authorization") or d["headers"].get("Authorization")).split()[1]
   p=json.loads(base64.urlsafe_b64decode(tok.split(".")[1]+"=="))
   print("backend received a", p["typ"], "token for", p["preferred_username"],
         "| azp:", p["azp"], "| scope:", p["scope"])'
   ```

   In the example output, the backend received a Bearer access token for `alice` that is authorized for the `resource-client` party with the `todos.read` scope. The inbound ID token was stripped and never reached the backend.

   ```
   backend received a Bearer token for alice | azp: resource-client | scope: email todos.read profile
   ```

3. Confirm that the gateway rejects requests without a valid ID token before any exchange happens.

   ```sh
   curl -s -o /dev/null -w "no token   -> %{http_code}\n" http://localhost:3030/todos
   curl -s -o /dev/null -w "bad token  -> %{http_code}\n" http://localhost:3030/todos -H "Authorization: Bearer not.a.jwt"
   ```

   Example output:

   ```
   no token   -> 400
   bad token  -> 401
   ```

   The exchange fails closed. If agentgateway cannot reach a token endpoint, or the endpoint does not answer within 10 seconds by default, the request fails and the downstream API is not called.{{< version include-if="1.5.x" >}} The response status is `500 Internal Server Error`.{{< /version >}}{{< version exclude-if="1.5.x" >}} The response status is `502 Bad Gateway`.{{< /version >}}

4. Clean up the demo when you are done. The `lsof` command stops the echo backend that runs in the background on port `9000` and the gateway on port `3030`.

   ```sh
   docker rm -f kc-idjag
   lsof -ti tcp:9000,3030 | xargs kill
   ```

## Try it against hosted providers

The [`traffic-cross-app-access` examples](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-cross-app-access) in the agentgateway repository include two more demos of the same policy against real, separate trust domains.

### xaa.dev

The [`xaa-dev`](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-cross-app-access/xaa-dev) example uses the public [xaa.dev](https://xaa.dev) playground, with the hosted IdenX IdP issuing the ID-JAG and a hosted resource authorization server protecting a Todo API. Registration is free, and the interactive login mints the inbound ID token. Note that the exchange endpoints use the `https://` host form, while the route backend uses `host:port` with an explicit `backendTLS` policy.

### Okta and Auth0

The [`okta-auth0`](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-cross-app-access/okta-auth0) example uses an enterprise topology with Okta as the IdP (Cross App Access early access) and Auth0 as the resource authorization server (XAA beta).

## Configuration reference

The following table describes the most common `crossAppAccess` fields. For the full set of fields, see the [configuration reference]({{< link-hextra path="/reference/configuration/" >}}).

| Field | Description |
| -- | -- |
| `identityProvider` | The user's IdP authorization server token endpoint. Agentgateway sends the authenticated ID token as the RFC 8693 `subject_token`. Set the endpoint as a `host` in `host:port` form, or in `https://host` form to automatically enable TLS, and set the token endpoint `path`, which defaults to `/`.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}} You can include the endpoint path in `host`. If `host` includes the endpoint path, omit `path`.{{< /version >}} Optional connection `policies` such as `backendTLS` can be attached. |
| `resourceAuthorizationServer` | The resource authorization server token endpoint, in the same shape as `identityProvider`. This leg uses the RFC 7523 JWT-bearer grant, with the ID-JAG from the IdP leg sent as the assertion. This is a separate client registration from the IdP one. |
| `clientAuth` | Client authentication for each token endpoint. Supported methods are `clientSecretBasic`, `clientSecretPost`, and `privateKeyJwt`. |{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| `additionalParams` | Optional, on each endpoint. Extra form parameters for the token request. Each value is a CEL expression that is evaluated against the incoming request. |
| `profile` | Optional. The type of grant to request, either `idJag` (default) or `identityChaining`. For more information, see [Identity chaining](#identity-chaining). |{{< /version >}}
| `subjectToken` | Optional. `source` sets where agentgateway reads the subject credential. The default is the `Authorization` header with the `Bearer` prefix. A `jwtAuth` policy on the same route removes the `Authorization` header after the policy validates the token. To read the validated token instead, set `source.expression` to `jwt.rawToken.unredacted()`. `tokenType` is the RFC 8693 token type URI of the credential, such as `urn:ietf:params:oauth:token-type:access_token`. The default is an OpenID Connect ID token. |
| `audience` | Required identifier of the resource authorization server. The issued ID-JAG is bound to this value. |
| `resources` | Optional protected resource or API identifiers ([RFC 8707](https://datatracker.ietf.org/doc/html/rfc8707)), sent on the token exchange leg. Configure these explicitly when the authorization server expects them. |
| `scopes` | Optional scopes to request on the IdP leg. The authorization server might grant a subset. These scopes are the ceiling for the ID-JAG. |
| `accessTokenScopes` | Optional scopes to request on the resource authorization server leg, when the ID-JAG is exchanged for the access token. Omit the field to send `scopes` on both legs. Set it to an empty list to send no `scope` parameter on this leg. Naming a scope that is not in `scopes` is likely to be rejected as `invalid_scope`, because the ID-JAG is granted only the scopes in `scopes`. For more information, see [Scope the access token separately](#access-token-scopes). |
| `cache` | Optional token cache configuration. Defaults to an in-memory cache with 8192 entries. Set `cache.defaultTtl` as a fallback for when the token response omits `expires_in` (defaults to `300s`), and `cache.maxEntries: 0` to disable caching. The cache duration is capped by the subject token's JWT `exp` claim when present. |

## Scope the access token separately {#access-token-scopes}

Cross App Access sends `scope` on both exchanges by default: to the IdP when it asks for the ID-JAG, and to the resource authorization server when it redeems that ID-JAG for an access token. Authorization servers disagree about whether the second `scope` is welcome. Keycloak uses it to request optional client scopes, as in the local example on this page. Others, including Okta Custom Authorization Server, reject a redemption request that carries a `scope` parameter at all, because the ID-JAG's own scope claim is already authoritative.

Set `accessTokenScopes` to control the second leg on its own.

| `accessTokenScopes` | Agentgateway sends |
| -- | -- |
| Omitted | `scopes` on both legs. This is the default. |
| `[]` | No `scope` parameter on the redemption leg. Use this form with an authorization server that rejects the parameter. |
| A list of scopes | Those scopes on the redemption leg, and `scopes` on the IdP leg. |

In the following example, the gateway requests `todos.read` from the IdP and sends no `scope` when it redeems the ID-JAG.

```yaml
crossAppAccess:
  audience: https://resource.idjag.demo
  scopes:
  - todos.read
  accessTokenScopes: []
```

The ID-JAG is granted only the scopes that the IdP approved from `scopes`, and that set is the ceiling for the redemption leg. Asking for more is likely to fail with `invalid_scope`. Agentgateway logs a warning at startup when `accessTokenScopes` names a scope that is absent from `scopes`, but it does not reject the configuration, because the IdP is free to grant more than was requested.

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
## Identity chaining {#identity-chaining}

By default, `crossAppAccess` requests an ID-JAG, which requires an identity provider that issues ID-JAGs. Some authorization servers instead follow the broader [OAuth Identity and Authorization Chaining Across Domains](https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-chaining/) draft, and return a plain JWT grant. For these servers, set `profile: identityChaining`.

Use identity chaining when the caller has an access token from domain A, and calls an API in domain B. The authorization server in domain B must trust grants from the authorization server in domain A.

Both profiles run the same two exchanges, but the requests and responses differ as follows.

| | `idJag` (default) | `identityChaining` |
| -- | -- | -- |
| `requested_token_type` in the first exchange | `urn:ietf:params:oauth:token-type:id-jag` | Not sent |
| `issued_token_type` that the first response must have | `urn:ietf:params:oauth:token-type:id-jag` | `urn:ietf:params:oauth:token-type:jwt` |
| `token_type` that the first response must have | `N_A`, or none | `N_A` |
| Exchange that sends `resources` | First, to `identityProvider` | Second, to `resourceAuthorizationServer` |

In the following example, the gateway verifies the caller's access token from domain A. Then, the gateway exchanges the token for an access token from domain B.

```yaml
policies:
  jwtAuth:
    mode: strict
    issuer: https://as-a.example.com
    audiences: [gateway]
    jwks:
      url: https://as-a.example.com/jwks
  backendAuth:
    crossAppAccess:
      profile: identityChaining
      subjectToken:
        source:
          expression: jwt.rawToken.unredacted()
        tokenType: urn:ietf:params:oauth:token-type:access_token
      identityProvider:
        host: https://as-a.example.com/token
        clientAuth:
          method: clientSecretPost
          clientId: gateway-at-a
          clientSecret: $AS_A_CLIENT_SECRET
      resourceAuthorizationServer:
        host: https://as-b.example.com/token
        clientAuth:
          method: clientSecretPost
          clientId: gateway-at-b
          clientSecret: $AS_B_CLIENT_SECRET
      audience: https://as-b.example.com
      resources:
      - https://api.example.com
      scopes:
      - tickets.read
```

| Field | Description |
| -- | -- |
| `subjectToken.source.expression` | Reads the token that `jwtAuth` verified. The `jwtAuth` policy removes the `Authorization` header, so the default source finds no token. |
| `subjectToken.tokenType` | Set to the access token type. The default is an ID token, which authorization servers usually reject for identity chaining. Agentgateway logs a warning at startup if you keep the default. |
| `identityProvider` | Token endpoint of the authorization server in domain A, which issues the grant. |
| `resourceAuthorizationServer` | Token endpoint of the authorization server in domain B, which exchanges the grant for an access token. |
| `audience` | Issuer of the authorization server in domain B. The grant is bound to this value. |

If domain A returns another token type, or domain B rejects the grant, the gateway returns a `502` response and does not call the API.
{{< /version >}}

## Private key JWT client authentication

Enterprise IdPs such as Okta commonly require the `privateKeyJwt` client authentication method, in which the gateway authenticates with a signed JWT assertion instead of a client secret. Because token endpoints are configured as backend references rather than raw URLs, `privateKeyJwt` requires an explicit `assertionAudience`.

```yaml
clientAuth:
  clientId: gateway-at-chat
  method: privateKeyJwt
  signingKey:
    file: /path/to/signing-key.pem
  alg: RS256  # one of RS256/RS384/RS512/ES256/ES384
  kid: my-signing-key  # optional `kid` header
  assertionAudience: https://chat.example.com/oauth2/token
```

## Limitations

The following parts of the Identity Assertion Authorization Grant draft are not yet supported:

- DPoP sender-constrained tokens (RFC 9449).
- `.well-known` endpoint discovery (RFC 8414, endpoints must be configured explicitly).{{% upstream %}}
- SAML or refresh-token subject types (only OIDC ID tokens are used as the subject).{{% /upstream %}}

## Next steps

- Exchange the incoming credential for a per-backend token at a single authorization server with [OAuth token exchange]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/" >}}).
- Validate incoming JWTs with the {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/jwt-authn/" >}}){{< /version >}} policy.
