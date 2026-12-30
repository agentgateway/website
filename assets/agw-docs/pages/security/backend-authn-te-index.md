Exchange the token that a client sends to the gateway for a token that the backend accepts, by calling an OAuth authorization server.

## About

Instead of attaching a fixed credential to backend requests, the `oauthTokenExchange` backend authentication method exchanges the incoming token for a new, backend-specific token at an OAuth authorization server, then forwards that token to the backend. Token exchange is useful when a client authenticates to the gateway with one identity, but the backend requires a different, narrowly scoped token.

The gateway attaches the backend token itself, so the AI models and agents that call through it never see a backend credential. The user's identity is preserved end-to-end, and the exchange can optionally carry an agent identity acting on behalf of the user (see `actorToken`), which keeps a consistent identity chain for auditing.

By default, the gateway reads the incoming token from the `Authorization: Bearer` header, exchanges it at the configured token endpoint, and attaches the returned token to the backend request in the `Authorization: Bearer` header.

{{< conditional-text include-if="standalone" >}}
Validation of the incoming token is the job of a route-level policy, such as {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/jwt-authn/" >}}){{< /version >}} or {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[MCP authentication]({{< link-hextra path="/documentation/configuration/security/mcp-authn/" >}}){{< /version >}}, not the exchange itself. The exchange only reads the token and presents it to the authorization server.
{{< /conditional-text >}}
{{< conditional-text exclude-if="standalone" >}}
Validation of the incoming token is the job of a route-level policy, such as {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/security/jwt/" >}}){{< /version >}}, not the exchange itself. The exchange only reads the token and presents it to the authorization server.
{{< /conditional-text >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
The exchange makes one local check. If the incoming token is a JWT whose `exp` claim is in the past, the gateway returns a `401` and does not call the token endpoint. The check applies to both `oauthTokenExchange` grants and to `crossAppAccess`. It does not verify the signature and has no clock-skew leeway, so it also rejects tokens that JWT authentication still accepts during its 60-second leeway. Opaque tokens and tokens without a numeric `exp` claim go to the authorization server unchanged. The `401` carries `WWW-Authenticate: Bearer error="invalid_token", error_description="The bearer token has expired"`. If MCP authentication also protects the route, the header adds `resource_metadata` with the protected resource metadata URL, so that MCP clients can refresh the token and retry.
{{< /version >}}

Authorization servers that implement these grants include Keycloak, Microsoft Entra ID, Okta, Auth0, and ZITADEL.

## Choose an exchange

The following backend authentication methods perform an exchange. Which one you need depends on how many authorization servers are involved, and on whose identity the request carries.

| Method | Authorization servers | Use it when |
| -- | -- | -- |
| `oauthTokenExchange` | One | One server can issue the backend token from the incoming token. |
| `crossAppAccess` | Two, across a trust boundary | The identity provider that authenticated the user and the authorization server that guards the resource are different parties. |{{< conditional-text include-if="standalone" >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| [`crossAppAccess` with `profile: identityChaining`]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/cross-app-access/#identity-chaining" >}}) | Two, across a trust boundary | The caller has an access token from its own domain, and that domain's authorization server issues plain JWT grants instead of ID-JAGs. |
| [`workloadAuthorizationGrant`]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/workload-authorization-grant/" >}}) | Two, across a trust boundary | A workload calls the API as itself, with no user. |{{< /version >}}{{< /conditional-text >}}

The `oauthTokenExchange` method supports two grants, and you choose between them with the `grantType` field.

{{< conditional-text include-if="standalone" >}}
| Grant | `grantType` | Standard | The incoming token is sent as |
| -- | -- | -- | -- |
| Token exchange (default) | `tokenExchange` | [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) | `subject_token` |
| JWT bearer | `jwtBearer` | [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) | `assertion` |
{{< /conditional-text >}}
{{< conditional-text exclude-if="standalone" >}}
| Grant | `grantType` | Standard | The incoming token is sent as |
| -- | -- | -- | -- |
| Token exchange (default) | `TokenExchange` | [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) | `subject_token` |
| JWT bearer | `JwtBearer` | [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) | `assertion` |
{{< /conditional-text >}}

Some identity providers need provider-specific settings, or have vendor-specific variants of a grant. For example, the Google Cloud Security Token Service requires specific token types and scopes, and Microsoft Entra's on-behalf-of flow is a variant of the JWT bearer grant. For provider-specific guides, see {{% conditional-text exclude-if="standalone" %}}[Identity providers]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/idps/" >}}){{% /conditional-text %}}{{% conditional-text include-if="standalone" %}}[Identity providers]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/idps/" >}}){{% /conditional-text %}}.

## Configuration

{{< conditional-text include-if="standalone" >}}
The token endpoint is configured as a backend reference: a `host` in `host:port` form and, optionally, connection `policies` such as `backendTLS`. A `host` port of `443` does not enable TLS by itself, so set `policies.backendTLS` for a token endpoint that serves HTTPS.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}} You can include the endpoint path in `host`, such as `https://idp.example.com/token`. If `host` includes a path, omit `path`. Setting both makes the configuration fail to load.{{< /version >}}

{{< reuse "agw-docs/snippets/oauth-te-fields-standalone.md" >}}
{{< /conditional-text >}}
{{< conditional-text exclude-if="standalone" >}}
The token endpoint (authorization server) is configured as its own {{< reuse "agw-docs/snippets/backend.md" >}}, which the {{< reuse "agw-docs/snippets/policy.md" >}} then references through `backendRef`. The gateway's OAuth client secret is read from a Kubernetes Secret through `clientAuth.secretRef`. The policy attaches to the backend workload with `targetRefs`, so the exchange runs whenever the gateway forwards a request to that backend.

{{< reuse "agw-docs/snippets/oauth-token-exchange-fields.md" >}}
{{< /conditional-text >}}
