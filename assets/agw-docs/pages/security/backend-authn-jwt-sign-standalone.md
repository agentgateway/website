## About

Some upstreams do not accept a durable credential at all. The Snowflake SQL API, for example, requires a JWT that is signed with the caller's private key on each call. With `jwtSign`, agentgateway mints the token itself: it loads a PEM-encoded RSA or EC private key, signs a JWT that carries the claims you configure, and writes that token to each request that it forwards to the backend. Nothing is cached, so agentgateway signs every request afresh.

```yaml
backendAuth:
  jwtSign:
    signingKey:
      file: /path/to/signing-key.pem
    alg: ES256
    kid: my-signing-key
    claims:
      iss: MYACCOUNT.MYUSER.SHA256:my-public-key-fingerprint
      sub: MYACCOUNT.MYUSER
      aud: https://myaccount.snowflakecomputing.com
    ttl: 60s
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Field | Description |
| -- | -- |
| `signingKey` | Required PEM-encoded RSA or EC private key. Use `file` to read the key from a path, or set the field to the PEM text itself. |
| `alg` | JWS signing algorithm: `RS256` (default), `RS384`, `RS512`, `PS256`, `ES256`, or `ES384`. The algorithm must match the key family. The `RS` and `PS` algorithms need an RSA key, and the `ES` algorithms need an EC key. |
| `kid` | Optional `kid` header that agentgateway stamps on every token. Omit the field and no `kid` header is written. |
| `claims` | Optional static claims that agentgateway copies into every token, such as `iss`, `sub`, and `aud`. A value can be any JSON value, including a number or an array. |
| `ttl` | Optional token lifetime used for `exp`. Defaults to `300s`. |
| `location` | Optional location that the signed token is written to. Defaults to the `Authorization` header with a `Bearer` prefix. Set exactly one of `header`, `queryParameter`, or `cookie`, as described in [Change the credential location]({{< link-hextra path="/documentation/configuration/security/backend-authn/key/#change-the-credential-location" >}}). Do not set an `expression` location, which can only read a credential. A policy with an `expression` location loads, but every request on the route fails with the error `expression auth location is only supported for credential extraction`. |

Only `signingKey` is required. A policy that sets nothing else signs with `RS256` and a 300-second lifetime, and writes the token to the `Authorization` header.

The signed token replaces only the value at the configured location. With the default location, the signed token overwrites a credential that the client sent in the `Authorization` header. With a different `location`, the client's `Authorization` header reaches the backend unchanged, like any other request header. To keep the client's header from the backend, remove the header with a request transformation.

The signer owns the time claims. Agentgateway always sets `iat` and `exp`, and backdates `iat` by 10 seconds so that a validator whose clock trails the proxy still accepts a freshly minted token. A decoded token therefore spans the `ttl` plus 10 seconds, and never carries an `nbf` claim. Setting `iat`, `exp`, or `nbf` under `claims` is rejected when the configuration loads.

```
Error: jwtSign claim "iat" is reserved for the signer and cannot be configured
```

An `alg` that disagrees with the key family is rejected the same way, so a mismatch surfaces before the proxy serves traffic.

```
Error: failed to parse jwtSign signingKey: failed to load RSA signing key
```

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" %}}
### Add per-request claims {#add-per-request-claims}

Use CEL expressions in `claimExpressions` to compute JWT claims from each request. The expression result becomes the claim's JSON value. The value can be a string, number, boolean, list, or map.

```yaml
backendAuth:
  jwtSign:
    signingKey:
      file: /path/to/signing-key.pem
    alg: ES256
    kid: my-signing-key
    claims:
      iss: my-gateway
      aud: https://myaccount.snowflakecomputing.com
    claimExpressions:
      sub: jwt.sub
      groups: 'request.headers["user-groups"].split(",")'
    requiredClaims:
    - sub
    - iss
    ttl: 60s
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Field | Description |
| -- | -- |
| `claimExpressions` | Optional map of claim names to CEL expressions. Claim names must not be empty, must not overlap with names in `claims`, and must not be `iat`, `exp`, or `nbf`. |
| `requiredClaims` | Optional list of claims that must be present. Each entry must name a claim in `claims` or `claimExpressions`, and must not be `iat`, `exp`, or `nbf`. A required expression claim that fails or evaluates to null rejects the request. |

Static claims are always present, even when their value is null. Use `requiredClaims` for an expression claim when the backend must receive that claim on every request. For example, `jwt.sub` is available only after a frontend JWT or OIDC policy authenticates the request. Header-derived claims are safe only when a trusted intermediary sets or overwrites the source header before the request reaches agentgateway.
{{% /version %}}
