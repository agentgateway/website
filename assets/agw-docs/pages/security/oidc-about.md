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
* **Steps 12-15: Session cookie**. The gateway sets an encrypted session cookie containing the ID token claims. Subsequent requests use this cookie. The gateway removes its session cookies from the request before it forwards the request to your backend.

### Navigation and fetch requests {#navigation-and-fetch-requests}

The gateway reads the `Sec-Fetch-Mode` request header that browsers send to tell a page navigation apart from a script request.

- Requests with `Sec-Fetch-Mode` set to `cors`, `no-cors`, `same-origin`, or `websocket`, such as `fetch()` calls, receive `401 Unauthorized` instead of a redirect to the identity provider.
- If you set `login.redirect`, the `401` response also includes a `Location` header with that page, so that your app can send the user there. For more information, see [Custom login page and logout](#custom-login-page-and-logout).
- Requests without a `Sec-Fetch-Mode` header, such as `curl` requests, are treated as navigation requests and redirected.
- CORS preflight requests are not authenticated because browsers send preflight requests without cookies. A preflight request is an `OPTIONS` request with an `Origin` header and an `Access-Control-Request-Method` header. The gateway forwards a preflight request to the backend instead of redirecting the request or returning `401`. If the route also has a `cors` policy, the `cors` policy answers the preflight request instead.

The {{% conditional-text include-if="standalone" %}}`permissive`{{% /conditional-text %}}{{% conditional-text include-if="kubernetes" %}}`Permissive`{{% /conditional-text %}} value of the `credentials` field changes these rules. Unauthenticated requests that are not navigations continue to the next policies instead of receiving a `401` response. A request without a `Sec-Fetch-Mode` header counts as a navigation only when its `Accept` header includes `text/html`. For more information, see [Bearer tokens for API clients](#bearer-id-tokens).

### Session cookies {#session-cookies}

Review the following details about session cookies.

- Session cookies are encrypted and tamper-proof.
- Session cookie payloads are compressed only when the result is smaller. Compression helps ID tokens with large claim sets fit in browser cookie limits.
- Session cookies written before compression continue to decode.
- A protected response can include its own cookies and the OIDC session cookie.
- The gateway always requests the `openid` scope to get an ID token.
- A session cookie lasts 7 days by default. To change the lifetime, set {{% conditional-text include-if="standalone" %}}`sessionTtl`{{% /conditional-text %}}{{% conditional-text include-if="kubernetes" %}}`sessionTTL`{{% /conditional-text %}} to a duration such as `12h`. The session never outlives the expiry of the ID token.
- If the identity provider returns a refresh token, a separate encrypted cookie stores it. The browser session refreshes when the ID token expires. Add the `offline_access` scope when your provider requires that scope to issue refresh tokens.
- The refresh response must include a new ID token for the same `sub` claim. If the provider omits the ID token, the user must sign in again. If the provider returns an ID token for a different subject, the user must sign in again.
- The gateway uses PKCE automatically to protect against authorization code interception.
