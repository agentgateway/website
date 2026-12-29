A JSON Web Token (JWT) is an open standard for securely sharing information between a client and your apps. JWTs are commonly used to support stateless, simple, scalable, and interoperable authentication and authorization flows.

### Common use cases {#use-cases}

[JSON Web Tokens (JWT)](https://auth0.com/docs/secure/tokens/json-web-tokens) are commonly used to offload authentication and authorization code from your apps. 

* **Authentication**: Instead of storing user session information server-side which can lead to scalability issues, you set up a JWT issuer, such as an OpenID Connect (OIDC) or Single Sign-on (SSO) provider. After a user authenticates, the provider returns a JWT in the response that is stored client-side. Subsequent requests from the client include the JWT, which is faster to verify than performing the entire authentication and authorization process again.
* **Authorization**: JWTs can have custom claims that can define a user's scope, role, or other permissions. You can use these claims in combination with other policies to enforce fine-grained access control to your apps. By including the claim information within the JWT, the authorization process can happen faster and more scalably.
* **Secure information exchange**: Because the token is in JSON format, many otherwise incompatible systems and services can use the token to exchange information. The authentication and authorization features built into the token help these systems validate and trust the information. 

> [!WARNING]
> Keep in mind that JWT data is encoded but not encrypted. As such, consider using JWT policies with no personally identifiable information (PII) or sensitive data, and only on HTTPS traffic.

### JWT structure {#structure}

A JWT has three parts: header, payload, and signature. These three parts are base64 encoded, combined, and separated by the dot character (`.`) to form the final token. To review and decode JWTs, you can use a tool such as [the jwt.io debugger](https://www.jwt.io/).
JWT parts are structured as follows:
* A header with metadata, such as the signing algorithm.
* A payload of user information or "claims" that provide identity information, such as the following common claims:
  * The seven reserved claims per the [RFC 7519 spec](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1). The most common are:
    * `iss`: The entity that issued the token.
    * `sub`: The subject of the token, usually a user ID.
    * `aud`: The audience the token is issued for, important for security purposes so that the token is not used for other purposes.
  * Additional registered claims per the OpenID Connect Core to encourage interoperability, such as `email`, `scope`, or `client_id`. For more information, see [IANA JSON Web Token Claims](https://www.iana.org/assignments/jwt/jwt.xhtml#claims).
  * Additional custom claims that you or your OIDC provider create. For an example, see the [Auth0 docs](https://auth0.com/docs/get-started/apis/scopes/sample-use-cases-scopes-and-claims).
  * Nested claims are supported in the key name when you also include a `nestedClaimDelimiter`, such as a period (`.`). Then, JWTs that match the value you set for the child nested claim are allowed. For an example, see [Nested claims](https://docs.solo.io/gloo-mesh-gateway/main/security/jwt/jwt-authz/#nested-claims).
* A signature that signs the header and payload 

### How JWT verification works

JWT authentication uses asymmetric cryptography with public and private key pairs to sign and verify JWTs. Review the following phases during the JWT validation: 

1. **Token issuance**: The identity provider, such as Keycloak signs JWTs with its private key.
2. **Key distribution**: The identity provider publishes its public keys through a JWKS (JSON Web Key Set) endpoint. Each key has a key ID (`kid`) that is unique within its JWKS.
3. **Token validation**: Agentgateway reads the `kid` from the JWT header and fetches the matching public key from the configured JWKS endpoint. The JWKS endpoint can be added as an inline JWKS or a remote JWKS address in the {{< reuse "agw-docs/snippets/policy.md" >}}. After the agentgateway proxy fetched the public key, it uses the public key to verify the JWT signature.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}} If the JWT includes an `nbf` claim, the agentgateway proxy also rejects the token when the `nbf` value is more than 60 seconds in the future.{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}When multiple JWT providers are configured, the agentgateway proxy tries each provider whose `issuer` matches the token's `iss` claim and whose JWKS contains the token's `kid`, in the order that the providers are listed. The first provider that validates the signature and claims accepts the token. This matching is important for multi-tenant identity providers, because a `kid` is unique only within one issuer's JWKS. Several providers can also share one issuer, such as one provider for each audience.{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}When a JWKS contains both usable and unusable keys, the agentgateway proxy uses the usable keys to validate tokens and skips the unusable keys. Skipped keys include keys that have a `use` value other than `sig`, because those keys are not published for signature verification. If a non-empty JWKS contains no usable keys, the agentgateway proxy rejects the provider.{{< /version >}}

Review the following diagram to understand the JWT request flow: 
```mermaid
sequenceDiagram
    participant C as Client / Agent
    participant AGW as Agentgateway Proxy
    participant IdP as Identity Provider<br/>(e.g., Keycloak)
    participant Backend as Backend Service<br/>(LLM / MCP / Agent)

    Note over C,IdP: Phase 1: Token Issuance

    C->>IdP: Authenticate (username/password,<br/>OAuth flow, etc.)
    IdP->>IdP: Validate credentials
    IdP->>IdP: Sign JWT with private key
    IdP-->>C: JWT (signed token)

    Note over AGW,IdP: Phase 2: Key Distribution

    AGW->>IdP: GET /realms/master/protocol/<br/>openid-connect/certs (JWKS endpoint)
    IdP-->>AGW: JWKS response (public keys)<br/>Cached for cacheDuration (e.g., 5m)

    Note over C,Backend: Phase 3: Token Validation

    C->>AGW: POST /api<br/>Authorization: Bearer <JWT>

    AGW->>AGW: Extract JWT from Bearer header
    AGW->>AGW: Read kid from JWT header
    AGW->>AGW: Match kid → cached public key
    AGW->>AGW: Verify signature (RS256)
    AGW->>AGW: Validate claims:<br/>• issuer (iss)<br/>• audience (aud) [optional]<br/>• expiration (exp){{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}<br/>• not before (nbf){{< /version >}}

    alt mode: Strict — Valid JWT required
        AGW->>Backend: Forward request
        Backend-->>AGW: Response
        AGW-->>C: 200 OK

    else mode: Strict — No JWT or invalid
        AGW-->>C: 401 Unauthorized{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}<br/>"authentication failed"{{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}<br/>"no bearer token found"{{< /version >}}
    end

    Note over C,Backend: Optional & Permissive Modes

    opt
        Note over AGW: mode: Optional<br/>• Valid JWT → forward<br/>• Invalid JWT → 401 reject<br/>• No JWT → allow through

        Note over AGW: mode: Permissive<br/>• Valid JWT → forward<br/>• Invalid JWT → allow through<br/>• No JWT → allow through
    end
```

### Remote vs. inline JWKS

Using a remote JWKS endpoint is the recommended approach when using JWT authentication in product. Review the benefits that remote JWKS endpoints provide over inline JWKS: 
- **Automatic key rotation**: When the identity provider rotates keys, the agentgateway proxy automatically fetches the new keys
- **No manual key management**: You don't need to update policies when keys change
- **Multiple keys**: The JWKS endpoint can return multiple keys, supporting gradual key rotation

## What's next

After setting up JWT authentication, you can use the verified JWT claims in authorization policies to control which requests are allowed to reach your backends.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,2.2.x" >}}For more information, see [Authorization]({{< link-hextra path="/documentation/security/authorization/" >}}).{{< /version >}}

