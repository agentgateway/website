---
title: OIDC browser authentication
weight: 60
description: Enable browser-based OpenID Connect authentication with encrypted session cookies.
aliases:
  - ../oidc/
---

Attaches to: {{< badge content="Route" path="/documentation/configuration/routes/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

OIDC browser authentication provides built-in OpenID Connect login for browser-based clients. By default, unauthenticated browser navigation requests are redirected to the identity provider's login page, and unauthenticated fetch requests receive a `401 Unauthorized` response. Additionally, you can send browser navigation requests to a local login page before the identity provider flow starts, and add a local logout endpoint that clears the gateway session. After successful authentication, the user's session is maintained with encrypted cookies. To let non-browser clients call the same routes, the policy can also accept bearer tokens.

The OIDC policy uses the OAuth 2.0 Authorization Code Flow with PKCE (Proof Key for Code Exchange) for secure browser-based authentication without requiring a separate proxy like oauth2-proxy.

## About

The following diagram shows the OIDC browser authentication flow between the browser, agentgateway, and identity provider.

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant AGW as Agentgateway
    participant IdP as Identity Provider

    Browser->>AGW: Request protected resource
    AGW->>AGW: No valid session cookie found
    AGW->>Browser: 302 Redirect to IdP login<br/>(with PKCE code_challenge)
    Browser->>IdP: Follow redirect to login page
    IdP->>Browser: Display login form
    Browser->>IdP: Submit credentials
    IdP->>Browser: 302 Redirect to redirectURI<br/>(with authorization code)
    Browser->>AGW: GET /oauth/callback?code=...
    AGW->>IdP: Exchange code for ID token<br/>(with PKCE code_verifier)
    IdP->>AGW: Return ID token
    AGW->>AGW: Validate ID token with JWKS
    AGW->>Browser: Set encrypted session cookie<br/>and redirect to original resource
    Browser->>AGW: Request with session cookie
    AGW->>AGW: Decrypt and validate cookie
    AGW->>Browser: Return protected resource
```

* **Steps 1-3: Unauthenticated request**. When a browser navigation arrives without a valid session cookie, the gateway redirects the user to the identity provider's login page.
* **Steps 4-6: Login**. The user authenticates with the identity provider.
* **Steps 7-8: Callback**. After login, the identity provider redirects back to the `redirectURI` with an authorization code.
* **Steps 9-11: Token exchange**. The gateway exchanges the authorization code for an ID token using PKCE.
* **Steps 12-15: Session cookie**. The gateway sets an encrypted session cookie containing the ID token claims. Subsequent requests use this cookie.

### Navigation and fetch requests {#navigation-and-fetch-requests}

The gateway reads the `Sec-Fetch-Mode` request header that browsers send to tell a page navigation apart from a script request.

- Requests with `Sec-Fetch-Mode` set to `cors`, `no-cors`, `same-origin`, or `websocket`, such as `fetch()` calls, receive `401 Unauthorized` instead of a redirect to the identity provider.
- If you set `login.redirect`, the `401` response also includes a `Location` header with that page, so that your application can send the user there. For more information, see [Custom login page and logout](#custom-login-page-and-logout).
- Requests without a `Sec-Fetch-Mode` header, such as `curl` requests, are treated as navigation requests and redirected.
- CORS preflight requests are not authenticated because browsers send preflight requests without cookies. A preflight request is an `OPTIONS` request with an `Origin` header and an `Access-Control-Request-Method` header. The gateway forwards a preflight request to the backend instead of redirecting the request or returning `401`. If the route also has a `cors` policy, the `cors` policy answers the preflight request instead.

The `permissive` value of the `credentials` field changes these rules. Unauthenticated requests that are not navigations continue to the next policies instead of receiving a `401` response. A request without a `Sec-Fetch-Mode` header counts as a navigation only when its `Accept` header includes `text/html`. For more information, see [Bearer tokens for API clients](#bearer-id-tokens).

### Session cookies {#session-cookies}

Review the following details about session cookies.

- Session cookies are encrypted and tamper-proof.
- Session cookie payloads are compressed only when the result is smaller. Compression helps ID tokens with large claim sets fit in browser cookie limits.
- Session cookies written before compression continue to decode.
- A protected response can include its own cookies and the OIDC session cookie.
- The gateway always requests the `openid` scope to obtain an ID token.
- A session cookie lasts 7 days by default. To change the lifetime, set `sessionTtl` to a duration such as `12h`. The session never outlives the expiry of the ID token.
- If the identity provider returns a refresh token, a separate encrypted cookie stores it. The browser session refreshes when the ID token expires. Add the `offline_access` scope when your provider requires that scope to issue refresh tokens.
- The refresh response must include a new ID token for the same `sub` claim. If the provider omits the ID token, the user must sign in again. If the provider returns an ID token for a different subject, the user must sign in again.
- The gateway uses PKCE automatically to protect against authorization code interception.

## Configuration

Add the `oidc` policy to a route to protect it with browser-based OIDC authentication.

Agentgateway requires the `OIDC_COOKIE_SECRET` environment variable to encrypt session cookies when an `oidc` policy is configured. The value is an AES-256 key, written as exactly 64 hexadecimal characters. The gateway does not start with any other value, such as a shorter key or a base64 string. Generate the key before you start the gateway, such as in the following example.

```bash
export OIDC_COOKIE_SECRET="$(python3 -c 'import os; print(os.urandom(32).hex())')"
```

Keep the key. A session cookie can be read only with the key that encrypted the cookie. If the gateway restarts with a different key, every user must sign in to the identity provider again. Generate the key once, store the key as a secret, and give the same key to every gateway replica that serves the same users.

You can configure the `oidc` policy in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `oidc` policy as the **Simplified (LLM)** example in the **Config file** tab.

1. Create a configuration with an LLM model, but no OIDC policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   llm:
     models:
     - name: "*"
       provider: openAI
       params:
         apiKey: "$OPENAI_API_KEY"
   ```
2. Start agentgateway with this configuration, in a shell where `OIDC_COOKIE_SECRET` is set. Otherwise, the save fails with an `OIDC_COOKIE_SECRET is required` error.
3. Open [http://localhost:15000/ui/llm/policies](http://localhost:15000/ui/llm/policies) (**LLM** > **Policies**), and click the **OIDC** tile.
4. In the **Provider** section, fill out the following fields.
   1. In the **Issuer** suggestions, click **Keycloak**. The UI fills in `http://localhost:7080/realms/{realm}`. Replace `{realm}` with `agentgateway`.
   2. Keep **Discovery** for the **Provider metadata**, and keep the default **Discovery override** of **None**.
5. In the **Client** section, enter the following values.
   1. **Client ID**: `agentgateway-browser`
   2. **Client secret**: `agentgateway-secret`
   3. **Redirect URI**: `http://localhost:3000/oauth/callback`
6. In the **Scopes** section, click the `profile` and `email` suggestions.

   {{< reuse-image src="img/ui-llm-policy-oidc.png" srcDark="img/ui-llm-policy-oidc-dark.png" alt="OIDC policy drawer scrolled to the client ID, client secret, redirect URI, and the profile and email scopes" >}}

7. Click **Save policy**. The identity provider must be running, because agentgateway fetches the discovery document when it loads the policy. If the issuer is unreachable, the save fails with a `failed to decode oidc discovery response` error.

The UI writes the client secret to the configuration as plain text, the same as the **Config file** tab. You can also add an OIDC policy in the **Route policies** section of a route in **Traffic** > **Routes**. The **MCP** > **Policies** page does not list the OIDC policy, so use the **Config file** tab for the **Simplified (MCP)** example.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    oidc:
      issuer: http://localhost:7080/realms/agentgateway
      clientId: agentgateway-browser
      clientSecret: agentgateway-secret
      redirectURI: http://localhost:3000/oauth/callback
      scopes:
      - profile
      - email
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    oidc:
      issuer: http://localhost:7080/realms/agentgateway
      clientId: agentgateway-browser
      clientSecret: agentgateway-secret
      redirectURI: http://localhost:3000/oauth/callback
      scopes:
      - profile
      - email
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:18080
  matches:
  - path:
      pathPrefix: /
  policies:
    oidc:
      issuer: http://localhost:7080/realms/agentgateway
      clientId: agentgateway-browser
      clientSecret: agentgateway-secret
      redirectURI: http://localhost:3000/oauth/callback
      scopes:
      - profile
      - email
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

### Keycloak example

Review the following example for a Keycloak IdP.

{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    oidc:
      issuer: http://keycloak.example.com/realms/myrealm
      clientId: agentgateway-browser
      clientSecret: my-client-secret
      redirectURI: http://localhost:3000/oauth/callback
      scopes:
      - profile
      - email
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    oidc:
      issuer: http://keycloak.example.com/realms/myrealm
      clientId: agentgateway-browser
      clientSecret: my-client-secret
      redirectURI: http://localhost:3000/oauth/callback
      scopes:
      - profile
      - email
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:18080
  matches:
  - path:
      pathPrefix: /
  policies:
    oidc:
      issuer: http://keycloak.example.com/realms/myrealm
      clientId: agentgateway-browser
      clientSecret: my-client-secret
      redirectURI: http://localhost:3000/oauth/callback
      scopes:
      - profile
      - email
```
{{< /tab >}}
{{< tab name="traffic-oidc example" >}}
For a complete runnable setup, including a Compose file that starts a preconfigured local Keycloak instance, see the [`traffic-oidc` example](https://github.com/agentgateway/agentgateway/tree/main/examples/traffic-oidc) in the agentgateway repository.

{{% github-yaml url="https://agentgateway.dev/examples/traffic-oidc/config.yaml" %}}
{{< /tab >}}
{{< /tabs >}}

## Custom login page and logout {#custom-login-page-and-logout}

Use `login` to show your application's sign-in page before the identity provider flow, and `logout` to add a sign-out control that clears the gateway session. You can configure either block independently. The following example enables both; see [Fields](#fields) for defaults and path requirements.

```yaml
policies:
  oidc:
    issuer: http://localhost:7080/realms/agentgateway
    clientId: agentgateway-browser
    clientSecret: agentgateway-secret
    redirectURI: http://localhost:3000/oauth/callback
    login:
      path: /auth/login
      redirect: /login
    logout:
      path: /auth/logout
      redirect: /login
```

For this example, serve `/login` and its assets on public routes that bypass OIDC. On that page, link to `/auth/login` and preserve the `returnTo` query parameter. For example, `/login?returnTo=%2Fapp` uses `/auth/login?returnTo=%2Fapp` as its sign-in link.

Use a same-origin `POST` form for logout, such as the following example.

```html
<form method="post" action="/auth/logout">
  <button type="submit">Sign out</button>
</form>
```

> [!IMPORTANT]
> Make the logout destination public through a route or a policy that bypasses OIDC. If the destination is protected, the next request starts a new login. The user's identity provider session is still active, so the user can be signed back in without a prompt and logout appears to do nothing.

## Bearer tokens for API clients {#bearer-id-tokens}

By default, an OIDC policy accepts only the browser session that its login flow creates. Set the `credentials` field to let non-browser clients, such as a CLI or a script, call the same routes. Use one of the following values.

| Value | Behavior |
|-------|----------|
| `session` | Default, except for `ui.policies.oidc`. The policy accepts only browser sessions. An `Authorization` header is ignored. |
| `sessionOrBearer` | Default for `ui.policies.oidc`. The policy also accepts a bearer JWT from its own identity provider in the `Authorization: Bearer <token>` header. An invalid bearer token is rejected with `401 Unauthorized`. |
| `permissive` | Like `sessionOrBearer`, but requests that the OIDC policy cannot authenticate continue to the next policies, unless they are browser navigations. Use this value when API clients authenticate with another policy, such as `jwtAuth` or `mcpAuthentication`. |

### Accept bearer JWTs from the OIDC provider {#accept-id-tokens}

Use `sessionOrBearer` when your API clients can get a JWT from the same identity provider and client as your browser users. The policy accepts an issuer-signed token whose `aud` claim includes the `clientId`. The JWT can be an ID token or an access token.

1. Add `credentials: sessionOrBearer` to the `oidc` policy.

   ```yaml
   policies:
     oidc:
       issuer: http://localhost:7080/realms/agentgateway
       clientId: agentgateway-browser
       clientSecret: agentgateway-secret
       redirectURI: http://localhost:3000/oauth/callback
       credentials: sessionOrBearer
   ```

2. Send a JWT from your identity provider in the `Authorization` header. The policy checks the token signature against its JWKS and checks that the token is not expired. The `iss` claim must match `issuer`, and the `aud` claim must include `clientId`.

   ```sh
   curl -i http://localhost:3000/ -H "Authorization: Bearer $TOKEN"
   ```

3. Optional: Add an `authorization` rule to require a claim that narrows which bearer tokens the policy accepts. For example, require the `azp` claim to match the OIDC client, or let the request through when the claim is absent.

   ```yaml
   policies:
     oidc:
       issuer: http://localhost:7080/realms/agentgateway
       clientId: agentgateway-browser
       clientSecret: agentgateway-secret
       redirectURI: http://localhost:3000/oauth/callback
       credentials: sessionOrBearer
     authorization:
       rules:
       - allow: '!has(jwt.azp) || jwt.azp == "agentgateway-browser"'
   ```

The policy handles each request according to its `Authorization` header.

| Request | Behavior |
|---------|----------|
| Valid token | The request is authenticated without the browser login flow. The token claims are available as `jwt` in authorization rules and access logs, as they are for a browser session. The gateway removes the `Authorization` header before it forwards the request. |
| Invalid token | The request gets a `401 Unauthorized` response, even if it also carries a valid session cookie. The gateway does not redirect the request to log in. |
| No `Authorization` header | The request uses the browser session flow. |
| Any request to the `login.path` endpoint | The policy ignores the `Authorization` header. |

### Pass API clients to other authentication policies {#permissive-credentials}

Use `permissive` when browsers log in with OIDC, but API clients use other credentials. Examples are tokens from another issuer, API keys, and MCP authentication. In `permissive` mode, the OIDC policy handles requests as follows.

- A browser session or a valid bearer JWT authenticates the request, as with `sessionOrBearer`.
- An invalid or unrecognized bearer token is not rejected. The policy leaves the `Authorization` header in place for a later policy to validate.
- A browser navigation without a session starts the login flow, as with the other values. A request is a navigation when its `Sec-Fetch-Mode` header is `navigate`. If the request has no `Sec-Fetch-Mode` header, the `Accept` header decides: a request that accepts `text/html` is a navigation.
- Any other request without a session continues to the next policies unauthenticated. The OIDC policy does not send a `401` response, so `curl` requests without an `Accept: text/html` header are not redirected to log in.

> [!WARNING]
> The `permissive` value does not reject unauthenticated requests by itself. Add an `authorization` policy or another policy that rejects them. Otherwise, a request without credentials reaches your backend.

The following example accepts browser sessions through OIDC and CLI tokens from a second issuer through `jwtAuth`. The `jwtAuth` policy uses its default `optional` mode, which validates a token when one is present. The `authorization` rule rejects requests that neither policy authenticated with a `403 Forbidden` response.

```yaml
policies:
  oidc:
    issuer: http://localhost:7080/realms/agentgateway
    clientId: agentgateway-browser
    clientSecret: agentgateway-secret
    redirectURI: http://localhost:3000/oauth/callback
    credentials: permissive
  jwtAuth:
    issuer: https://cli.example.com
    audiences: [my-app-cli]
    jwks:
      url: https://cli.example.com/.well-known/jwks.json
  authorization:
    rules:
    - allow: has(jwt.sub)
```

## Fields

{{< reuse "agw-docs/snippets/review-table.md" >}}

All `login` and `logout` endpoint and redirect values must be safe local paths. The built-in UI manages its own `/ui/login`, `/api/auth/login`, and `/api/auth/logout` endpoints and rejects `login` or `logout` under `ui.policies.oidc`.

| Field | Required | Description |
|-------|----------|-------------|
| `issuer` | Yes | OIDC provider issuer URL. Used for discovery and ID token validation. |
| `clientId` | Yes | OAuth2 client identifier registered with your identity provider. |
| `clientSecret` | Yes, unless `privateKeyJwt` is set | OAuth2 client secret for token exchange. Mutually exclusive with `privateKeyJwt`. |
| `privateKeyJwt` | Yes, unless `clientSecret` is set | RFC 7523 `private_key_jwt` client authentication for token exchange. Mutually exclusive with `clientSecret`. Omit `tokenEndpointAuth` when you use this method. |
| `privateKeyJwt.signingKey` | Yes, when `privateKeyJwt` is set | PEM-encoded RSA or EC private signing key. Use `file` to read the key from a path, or set the field to the PEM text itself. |
| `privateKeyJwt.alg` | No | JWS signing algorithm: `RS256`, `RS384`, `RS512`, `PS256`, `ES256`, or `ES384`. |
| `privateKeyJwt.kid` | No | Optional `kid` header for the signed client assertion. |
| `privateKeyJwt.certificate` | No | PEM-encoded X.509 certificate chain, leaf first. The leaf public key must match `signingKey`. |
| `privateKeyJwt.certificateHeader` | No | JWS certificate header emitted from `certificate`: `x5c` or `x5t#S256`. Required when `certificate` is set. |
| `privateKeyJwt.assertionAudience` | No | Audience for the client assertion. Defaults to the provider's token endpoint URL when omitted. |
| `redirectURI` | Yes | Absolute callback URI handled by the gateway, such as `http://localhost:3000/oauth/callback`. |
| `scopes` | No | Additional OAuth2 scopes to request. `openid` is always included automatically. Add `offline_access` when your identity provider requires that scope to issue refresh tokens. Returned refresh tokens are used automatically. |
| `authorizationParams` | No | Additional query parameters for the authorization request. Use this field for provider-specific options, such as `access_type: offline` and `prompt: consent`. The gateway rejects attempts to set parameters that it controls, such as `response_type`, `client_id`, `redirect_uri`, `scope`, `state`, `nonce`, `code_challenge`, or `code_challenge_method`. |
| `discovery` | No | Override the OIDC discovery document location. If omitted, uses `${issuer}/.well-known/openid-configuration`. |
| `authorizationEndpoint` | No | Explicit authorization endpoint. Overrides the value from discovery. |
| `tokenEndpoint` | No | Explicit token endpoint. Overrides the value from discovery. |
| `tokenEndpointAuth` | No | Client authentication method for the token endpoint. Discovery mode derives this from provider metadata. Explicit mode defaults to `clientSecretBasic`. |
| `jwks` | No | JWKS source for ID token validation. If omitted, uses the `jwks_uri` from discovery. |
| `credentials` | No | Credentials that the policy accepts: `session`, `sessionOrBearer`, or `permissive`. Defaults to `session`, or to `sessionOrBearer` for `ui.policies.oidc`. For the behavior of each value, see [Bearer tokens for API clients](#bearer-id-tokens). |
| `sessionTtl` | No | Lifetime of the browser session cookie, as a duration such as `12h`. Defaults to 7 days. The effective expiry is capped at the `exp` claim of the ID token. |
| `login` | No | Optional explicit login endpoint and pre-login redirect block. Omit to keep automatic redirects to the identity provider. |
| `login.path` | Yes, when `login` is set | Endpoint that starts the OIDC flow, handled by the policy without forwarding to your application. The configured path must have no query string and differ from `logout.path` and the callback path. Requests can include `returnTo` to select the destination after login; missing or unsafe values default to `/`. |
| `login.redirect` | No | Application page shown before authentication, separate from the callback and the destination after login. Serve it and its assets on public routes; this setting does not make them public. Must differ from the login, logout, and callback paths. The gateway appends `returnTo` with the original path and query. Omit to start the identity provider flow directly. For fetch behavior, see [Navigation and fetch requests](#navigation-and-fetch-requests). |
| `logout` | No | Optional local logout endpoint block. Omit to disable local logout. Does not sign the user out of the identity provider or revoke tokens. |
| `logout.path` | Yes, when `logout` is set | Endpoint that clears the policy's session and login transaction cookies. Requires a `POST` request with an `Origin` header matching the origin of `redirectURI`. Other methods receive `405 Method Not Allowed`. A `POST` request with a missing or different `Origin` header receives `403 Forbidden`. The session stays valid. The configured path must have no query string and differ from `login.path` and the callback path. |
| `logout.redirect` | No | Local destination for the `303` redirect after logout. Defaults to `login.redirect` when set, or `/` when `login.redirect` is omitted. Make this destination public, or the next request starts a new login. |

### Customize the authorization request {#customize-the-authorization-request}

Use `authorizationParams` when your identity provider requires extra query parameters on the authorization request. For example, Google issues a refresh token only when the authorization request includes `access_type: offline` and usually `prompt: consent`.

```yaml
policies:
  oidc:
    issuer: https://accounts.google.com
    clientId: agentgateway-browser
    clientSecret: agentgateway-secret
    redirectURI: http://localhost:3000/oauth/callback
    scopes:
    - profile
    - email
    authorizationParams:
      access_type: offline
      prompt: consent
```

The gateway sets the core OAuth and PKCE parameters itself. The configuration is rejected if `authorizationParams` includes one of those parameters, such as `scope` or `redirect_uri`.

### Authenticate to the token endpoint with private_key_jwt {#authenticate-with-private-key-jwt}

Use `privateKeyJwt` when your identity provider registers the OIDC client with a public key. Register the matching public key or certificate with the identity provider, then configure the private key that the gateway uses to sign the client assertion.

```yaml
policies:
  oidc:
    issuer: https://idp.example.com
    clientId: agentgateway-browser
    privateKeyJwt:
      signingKey:
        file: /etc/agentgateway/oidc-client-key.pem
      alg: RS256
      kid: key-1
    redirectURI: http://localhost:3000/oauth/callback
```

Do not set `clientSecret` or `tokenEndpointAuth` with `privateKeyJwt`. When discovery is used, the provider metadata must allow `private_key_jwt` if it advertises supported token endpoint authentication methods.

## Access log enrichment

After setting up OIDC browser authentication, you can use JWT claims from the OIDC session in access logs. Add a frontend policy such as the following example.

```yaml
frontendPolicies:
  accessLog:
    add:
      user.id: jwt.sub
      user.email: jwt.email
```

## Learn more

- [Keycloak integration]({{< link-hextra path="/integrations/auth/keycloak" >}})
- [Auth0 integration]({{< link-hextra path="/integrations/auth/auth0" >}})
- [PingFederate integration]({{< link-hextra path="/integrations/auth/pingfederate/#oidc" >}})
- [MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn" >}}) for MCP-specific OAuth flows
