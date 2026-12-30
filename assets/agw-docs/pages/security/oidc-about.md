Agentgateway uses the OAuth 2.0 authorization code flow with Proof Key for Code Exchange (PKCE). The browser signs in with the identity provider. The gateway exchanges the authorization code for tokens and validates the ID token.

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

The gateway removes its own cookies before it forwards requests to your app. Other cookies can still reach the app.

### Navigation and fetch requests {#navigation-and-fetch-requests}

By default, the gateway uses the `Sec-Fetch-Mode` header to decide how to respond to a request without a session.

| Request | Response |
|---------|----------|
| Page navigation or no `Sec-Fetch-Mode` header, as with curl | A `302` redirect to the identity provider or your [custom login page](#custom-login-page-and-logout). |
| `cors`, `no-cors`, `same-origin`, or `websocket` | A `401 Unauthorized` response. If you set `login.redirect`, the `Location` header points to that page. |

In [permissive mode](#bearer-id-tokens), only navigations start login. Without `Sec-Fetch-Mode`, the request must accept `text/html` to count as a navigation. Other unauthenticated requests continue to the next policy.

The OIDC policy skips CORS preflight requests. These are `OPTIONS` requests with both `Origin` and `Access-Control-Request-Method` headers. A CORS policy can answer the preflight request before it reaches the backend.

### Session cookies {#session-cookies}

The gateway stores the session in an encrypted cookie. It compresses the contents when compression saves space. The cookie expires after 7 days by default, or when the ID token expires, whichever comes first. To change the lifetime, set {{% conditional-text include-if="standalone" %}}`sessionTtl`{{% /conditional-text %}}{{% conditional-text include-if="kubernetes" %}}`sessionTTL`{{% /conditional-text %}} to a duration such as `12h`.

If the provider issues a refresh token, the gateway stores it in a separate encrypted cookie. When the ID token expires, the gateway can refresh the session without prompting the user. Some providers require the `offline_access` scope to issue refresh tokens.

The user must sign in again if the refresh response omits the ID token or changes the subject (`sub`).
