## About

With the `workloadAuthorizationGrant` backend authentication method, a workload calls an API as itself. The workload sends the credential that its platform already gives it, such as a Kubernetes service account token or a SPIFFE JWT-SVID. The gateway exchanges that credential for an access token that the API accepts. The workload needs no API key and no OAuth client at the API.

The method implements the [Workload Authorization Grant](https://datatracker.ietf.org/doc/draft-carleton-workload-authz-grant/) (WAG), version 02 of the draft.

> [!NOTE]
> WAG is an early, individual IETF draft. The specification and the `workloadAuthorizationGrant` fields can change.

### How it works {#how-it-works}

The following diagram shows the two exchanges that the gateway runs before it calls the API.

```mermaid
flowchart LR
    Workload -- workload credential --> AGW[Agentgateway]
    AGW -- "(a) token exchange" --> WIP[Workload Identity Provider]
    WIP -- WAG --> AGW
    AGW -- "(b) jwt-bearer grant" --> AS[Authorization server]
    AS -- access token --> AGW
    AGW -- "Authorization: Bearer<br>access token" --> API
```

1. The workload sends a request with its own credential in the `Authorization` header.
2. The gateway sends the credential to the Workload Identity Provider (WIP) of your platform in an [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) token exchange. The WIP returns a WAG, a short-lived JWT that names the workload and the authorization server.
3. The gateway sends the WAG to the authorization server of the API with an [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523) JWT bearer grant. The authorization server returns an access token for the API.
4. The gateway replaces the workload credential with the access token, and calls the API. The gateway caches the access token for later requests that use the same credential.

An administrator registers the WIP one time at the authorization server. After that, the authorization server accepts new workloads from the WIP without more setup.

The gateway does not sign WAGs. You need a WIP that issues WAGs through token exchange, and an authorization server that accepts WAGs.

### When to use WAG {#when-to-use}

Choose a method based on whose identity the API needs, and on how many authorization servers are involved.

| Your setup | Use |
| -- | -- |
| A workload acts on its own, with no user, and calls an API that accepts WAGs. | `workloadAuthorizationGrant` |
| A request carries a user's identity to an API in another trust domain. | [Cross App Access]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/cross-app-access/" >}}) |
| One authorization server can issue the API token from the incoming token. | [Token exchange]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/" >}}) |
| The workload already has a WAG for the authorization server. | [JWT bearer grant]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/jwt-bearer/" >}}). The gateway presents the WAG without verifying it. |

## Before you begin

The following example runs the whole flow on your machine. The example services in the agentgateway repository act as the WIP, the authorization server, and the API.

1. Install the following tools.

   - [agentgateway binary]({{< link-hextra path="/documentation/setup/install/binary/" >}})
   - [Bun](https://bun.sh), to run the example services
   - `curl` and `jq`

2. Clone the [agentgateway repository](https://github.com/agentgateway/agentgateway), and open the example directory.

   ```sh
   git clone https://github.com/agentgateway/agentgateway.git
   cd agentgateway
   {{< version exclude-if="main" >}}git checkout "v{{< reuse "agw-docs/versions/n-patch.md" >}}"{{< /version >}}
   cd examples/traffic-workload-authz-grant/local
   ```

3. Start the example services.

   ```sh
   bun run --install=force start.ts
   ```

   Example output:

   ```txt
   Workload Identity Provider listening on http://localhost:8701
   Authorization server listening on http://localhost:8702
   API listening on http://localhost:8703
   ```

## Call an API with a workload credential {#call-api}

Configure the gateway to run both exchanges. Then, call the API with a credential for a workload named `report-builder`.

1. In another terminal, create the gateway configuration.

   ```yaml
   cat <<'EOF' > wag.yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 3000
   routes:
   - name: tickets
     policies:
       backendAuth:
         workloadAuthorizationGrant:
           workloadIdentityProvider:
             host: http://localhost:8701/token
           authorizationServer:
             host: http://localhost:8702/token
           audience: http://localhost:8702
           resources:
           - http://localhost:8703
           scopes:
           - tickets:read
     backends:
     - host: localhost:8703
   EOF
   ```

   For a description of each field, see the [configuration reference](#configuration-reference).

2. Start agentgateway.

   ```sh
   agentgateway -f wag.yaml
   ```

3. In another terminal, get a credential for the workload. In this example, the WIP also takes the role of the platform that gives workloads their credentials.

   ```sh
   CRED=$(curl -s http://localhost:8701/workload-credential -d workload=report-builder)
   ```

4. Call the API through the gateway. The API returns the claims of the access token that it received.

   ```sh
   curl -s http://localhost:3000/tickets -H "Authorization: Bearer $CRED" | jq .token
   ```

   In the example output, the authorization server issued the token (`iss`) for the API (`aud`). The `sub` claim names the workload.

   ```json
   {
     "iss": "http://localhost:8702",
     "sub": "acme-platform:spiffe%3A%2F%2Facme.example%2Fns%2Fagents%2Fsa%2Freport-builder",
     "aud": "http://localhost:8703",
     "iat": 1798644751,
     "exp": 1798645051,
     "jti": "295f8e00-7953-4ab6-b0e1-9c24d5284c96",
     "scope": "tickets:read"
   }
   ```

5. Call the API as a workload that the authorization server has not seen before. Verify that the request succeeds.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/tickets \
     -H "Authorization: Bearer $(curl -s http://localhost:8701/workload-credential -d workload=ticket-triager)"
   ```

   Example output:

   ```txt
   200
   ```

6. Send a credential that the platform did not sign. Verify that the gateway rejects the request.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/tickets \
     -H "Authorization: Bearer $(curl -s http://localhost:8701/workload-credential -d workload=report-builder -d forge=1)"
   ```

   Example output:

   ```txt
   400
   ```

7. When you finish, press `Ctrl+C` in the terminals that run agentgateway and the example services.

## Verify the workload credential first {#verify-credential}

The WIP verifies the credential during the exchange. To also apply gateway policies to each workload, such as authorization rules, verify the credential with a [`jwtAuth` policy]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}).

The `jwtAuth` policy removes the `Authorization` header after it verifies the token. Set `subjectToken.source.expression` to read the verified token instead.

```yaml
policies:
  jwtAuth:
    mode: strict
    issuer: https://cluster.example.com
    audiences: [https://wip.example.com]
    jwks:
      url: https://cluster.example.com/openid/v1/jwks
  backendAuth:
    workloadAuthorizationGrant:
      subjectToken:
        source:
          expression: jwt.rawToken.unredacted()
      workloadIdentityProvider:
        host: https://wip.example.com/token
      authorizationServer:
        host: https://as.example.com/token
      audience: https://as.example.com
      resources:
      - https://api.example.com
```

## Errors {#errors}

If an exchange fails, the gateway does not call the API. The status code shows where the request failed.

| Status | Cause |
| -- | -- |
| `400` | The request has no credential, or the WIP rejected the credential. |
| `401` | The credential is a JWT that has expired. The gateway does not call the WIP. |
| `502` | The authorization server rejected the WAG, or the gateway cannot reach one of the token endpoints. |

To see the reason that the server returned, start agentgateway with debug logs for OAuth.

```sh
RUST_LOG=info,agentgateway::http::auth::oauth=debug agentgateway -f wag.yaml
```

## Configuration reference

The following table describes the `workloadAuthorizationGrant` fields. For the full set of fields, see the [configuration reference]({{< link-hextra path="/reference/configuration/" >}}).

| Field | Description |
| -- | -- |
| `workloadIdentityProvider` | Required. Token endpoint of the WIP. Set `host` to a URL that includes the path, or set `host` and `path` separately. |
| `authorizationServer` | Required. Token endpoint of the API's authorization server, in the same form as `workloadIdentityProvider`. |
| `audience` | Required. Issuer of the authorization server. The WIP binds the WAG to this value. |
| `resources` | Optional. APIs that the access token is for ([RFC 8707](https://datatracker.ietf.org/doc/html/rfc8707)). The gateway sends the list to the authorization server, not to the WIP. |
| `scopes` | Optional. Scopes to request from the WIP. The WAG lists the scopes that the WIP allows. |
| `accessTokenScopes` | Optional. Scopes to request from the authorization server. By default, the gateway sends no scope, because the WAG already lists the scopes. |
| `subjectToken` | Optional. `source` sets where the gateway reads the workload credential. The default is the `Authorization` header with the `Bearer` prefix. `tokenType` is the token type URI, and defaults to a JWT. |
| `clientAuth` | Optional, on each endpoint. Set the field only if the server also authenticates the gateway. Supported methods are `clientSecretBasic`, `clientSecretPost`, and `privateKeyJwt`. |
| `additionalParams` | Optional, on each endpoint. Extra form parameters for the token request. Each value is a CEL expression. |
| `cache` | Optional. The default is an in-memory cache with 8192 entries. `cache.defaultTtl` applies when the token response has no `expires_in`, and defaults to `300s`. To turn off caching, set `cache.maxEntries: 0`. |
