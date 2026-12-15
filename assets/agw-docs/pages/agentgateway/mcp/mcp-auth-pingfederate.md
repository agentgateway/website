Secure your Model Context Protocol (MCP) servers with OAuth 2.0 authentication by using agentgateway and [PingFederate](https://docs.pingidentity.com/pingfederate/) as the authorization server.

## About this guide

In this guide, you register a public client for MCP clients in PingFederate, and protect a static MCP server with that client. Then, you verify that agentgateway rejects unauthenticated requests and sends MCP clients to PingFederate to sign in.

PingFederate needs no native provider in agentgateway, because it serves standard OAuth metadata and supports the resource indicators that the [MCP authorization specification](https://modelcontextprotocol.io/specification/draft/basic/authorization) relies on. However, MCP clients cannot register themselves with PingFederate. MCP clients expect to get a client ID through Dynamic Client Registration (DCR, [RFC 7591](https://www.rfc-editor.org/rfc/rfc7591.html)), which is an optional feature in PingFederate. When DCR is off, PingFederate still lists a `registration_endpoint` in its metadata. MCP clients send their registration request to that endpoint, PingFederate returns `404`, and the client stops.

When you set `clientId` without a `provider`, agentgateway does the following:

- Answers registration requests itself with the client that you pre-register in PingFederate. PingFederate receives no registration request.
- Lists itself as the authorization server in the metadata that MCP clients discover, and points `registration_endpoint` at the gateway.
- Keeps PingFederate's `authorization_endpoint` and `token_endpoint`. Users sign in at PingFederate, and PingFederate issues the tokens that agentgateway validates.

You can use the same setup for other identity providers that have no native provider in agentgateway and do not let MCP clients register themselves. The identity provider must meet the following requirements.

- Serve OAuth or OpenID Connect discovery metadata.
- Accept the `resource` parameter.
- Issue JSON Web Token (JWT) access tokens.
- Allow redirect URIs with a wildcard port.

For more information about MCP auth, see the [About MCP auth]({{< link-hextra path="/documentation/mcp/auth/about/" >}}) page.

## Before you begin

1. Set up an [agentgateway proxy]({{< link-hextra path="/documentation/setup/gateway/" >}}).
2. Follow the steps to set up an [MCP server with a fetch tool]({{< link-hextra path="/documentation/mcp/static-mcp/" >}}).
3. Install [jq](https://jqlang.org/) to read values out of PingFederate's API responses.
4. Have a PingFederate environment with the following setup. This guide was tested with PingFederate 12.3.
   - An administrator account that can call the PingFederate administrative API.
   - An authentication flow that signs users in for OAuth clients, such as an HTML Form Adapter with an IdP adapter grant mapping.
   - A JWT access token manager that is mapped to that flow. Agentgateway validates JWT access tokens locally, so reference tokens do not work. The token manager must sign with PingFederate's centralized signing key, which you check in the next section.
   - The `openid` and `profile` scopes defined in PingFederate. PingFederate rejects a request for a scope that it does not define with `invalid_scope`.
   - A runtime endpoint that the agentgateway proxy can reach. The proxy fetches PingFederate's metadata and signing keys from that endpoint.

## Set up PingFederate {#pingfederate}

Look up the token settings that agentgateway validates, create the client that agentgateway returns to MCP clients, and allow the MCP server URL as a resource. The examples use `https://pingfederate.example.com:9031` for the PingFederate runtime and `https://pingfederate.example.com:9999` for the administrative API.

1. Save your PingFederate details and administrator credentials as environment variables.

   ```sh
   export PF_HOST=pingfederate.example.com
   export PF_RUNTIME_PORT=9031
   export PF_ADMIN_API=https://pingfederate.example.com:9999/pf-admin-api/v1
   export PF_ADMIN_AUTH='administrator:<YOUR_PASSWORD>'
   ```

   | Variable | Description |
   | -- | -- |
   | `PF_HOST` | The hostname of the PingFederate runtime, without a scheme or port. |
   | `PF_RUNTIME_PORT` | The port of the PingFederate runtime. The default port is `9031`. |
   | `PF_ADMIN_API` | The base URL of the PingFederate administrative API. |
   | `PF_ADMIN_AUTH` | The user name and password of a PingFederate administrator, separated by a colon. |

2. List the access token managers, and save the ID of the JWT access token manager that you want MCP clients to use. JWT access token managers have a plug-in ID that ends in `JwtBearerAccessTokenManagementPlugin`.

   ```sh
   curl -s -u "${PF_ADMIN_AUTH}" -H 'X-XSRF-Header: PingFederate' \
     "${PF_ADMIN_API}/oauth/accessTokenManagers" \
     | jq -r '.items[] | "\(.id)\t\(.pluginDescriptorRef.id)"'

   export PF_ATM_ID='<YOUR_TOKEN_MANAGER_ID>'
   ```

3. Read the issuer, audience, and signing settings of that token manager.

   ```sh
   curl -s -u "${PF_ADMIN_AUTH}" -H 'X-XSRF-Header: PingFederate' \
     "${PF_ADMIN_API}/oauth/accessTokenManagers/${PF_ATM_ID}" \
     | jq '[.configuration.fields[] | select(.name == "Issuer Claim Value" or .name == "Audience Claim Value" or .name == "Use Centralized Signing Key")] | map({(.name): .value}) | add'
   ```

   Example output:

   ```json
   {
     "Use Centralized Signing Key": "true",
     "Issuer Claim Value": "https://pingfederate.example.com:9031",
     "Audience Claim Value": "mcp-gateway"
   }
   ```

   | Setting | Description |
   | ------- | ----------- |
   | `Issuer Claim Value` | The `iss` claim of the access token. It must be set to the PingFederate base URL, which is also the `issuer` in PingFederate's metadata. Agentgateway fetches the metadata from this URL. |
   | `Audience Claim Value` | The `aud` claim of the access token. You list this value under `audiences` in the policy. |
   | `Use Centralized Signing Key` | Must be `true` for this guide. PingFederate then publishes the signing keys at `/pf/JWKS` on the runtime port. |

4. Save the audience as an environment variable.

   ```sh
   export PF_AUDIENCE=mcp-gateway
   ```

5. Create a public client for MCP clients. MCP clients use Proof Key for Code Exchange (PKCE), because they cannot keep a client secret. In the PingFederate administrative console, you find the same settings under **Applications > OAuth > Clients**.

   ```sh
   curl -s -u "${PF_ADMIN_AUTH}" -H 'X-XSRF-Header: PingFederate' \
     -H 'Content-Type: application/json' -X POST "${PF_ADMIN_API}/oauth/clients" -d "{
       \"clientId\": \"agentgateway-mcp\",
       \"name\": \"agentgateway MCP clients\",
       \"enabled\": true,
       \"clientAuth\": {\"type\": \"NONE\"},
       \"requireProofKeyForCodeExchange\": true,
       \"grantTypes\": [\"AUTHORIZATION_CODE\", \"REFRESH_TOKEN\"],
       \"redirectUris\": [
         \"http://localhost:*/callback\",
         \"http://127.0.0.1:*/callback\",
         \"http://localhost:*/oauth/callback\",
         \"http://127.0.0.1:*/oauth/callback\",
         \"http://localhost:*/oauth/callback/debug\",
         \"http://127.0.0.1:*/oauth/callback/debug\"
       ],
       \"defaultAccessTokenManagerRef\": {\"id\": \"${PF_ATM_ID}\"},
       \"bypassApprovalPage\": true
     }" | jq '{clientId, redirectUris}'
   ```

   Example output:

   ```json
   {
     "clientId": "agentgateway-mcp",
     "redirectUris": [
       "http://localhost:*/callback",
       "http://127.0.0.1:*/callback",
       "http://localhost:*/oauth/callback",
       "http://127.0.0.1:*/oauth/callback",
       "http://localhost:*/oauth/callback/debug",
       "http://127.0.0.1:*/oauth/callback/debug"
     ]
   }
   ```

   If `clientId` prints as `null`, PingFederate did not create the client. Run the request again without the `| jq` filter to see the validation error.

   | Setting | Description |
   | ------- | ----------- |
   | `clientAuth` | Must be `NONE`. MCP clients do not authenticate at the token endpoint. PKCE ties the authorization code to the client that requested it. |
   | `requireProofKeyForCodeExchange` | Requires PKCE on every authorization request. |
   | `grantTypes` | MCP clients use `AUTHORIZATION_CODE`. `REFRESH_TOKEN` lets them renew the access token without another sign-in. |
   | `redirectUris` | The callback URLs that MCP clients can use. The `*` in the port position accepts any port. MCP Inspector uses `/oauth/callback` and `/oauth/callback/debug`. Claude Code uses `/callback` on a port that it picks at run time. All MCP clients share this one client, so this list controls which clients can sign in. Use the port wildcard on loopback addresses only. For a web-hosted MCP client, add its exact callback URL. |
   | `defaultAccessTokenManagerRef` | The JWT access token manager from step 2. |
   | `bypassApprovalPage` | Skips PingFederate's Request for Approval page. Set it to `false` if you want users to approve each client. |

6. Add the MCP server URL to the resource URIs of the access token manager. MCP clients send this URL in the `resource` parameter ([RFC 8707](https://www.rfc-editor.org/rfc/rfc8707.html)), and PingFederate rejects the request with `invalid_target` unless an access token manager lists it. This guide uses `http://localhost:8080/mcp`, which is the gateway address when you port-forward. The value must equal the `resourceMetadata.resource` in the policy that you create later. In the PingFederate administrative console, you find this setting under **Applications > OAuth > Access Token Management**, on the **Resource URIs** tab of the access token manager.

   ```sh
   export MCP_RESOURCE=http://localhost:8080/mcp

   curl -s -u "${PF_ADMIN_AUTH}" -H 'X-XSRF-Header: PingFederate' \
     "${PF_ADMIN_API}/oauth/accessTokenManagers/${PF_ATM_ID}" \
     | jq --arg r "${MCP_RESOURCE}" \
       '.selectionSettings.resourceUris = ((.selectionSettings.resourceUris // []) + [$r] | unique)' \
     | curl -s -u "${PF_ADMIN_AUTH}" -H 'X-XSRF-Header: PingFederate' \
       -H 'Content-Type: application/json' -X PUT \
       "${PF_ADMIN_API}/oauth/accessTokenManagers/${PF_ATM_ID}" -d @- \
     | jq '.selectionSettings'
   ```

   Example output:

   ```json
   {
     "resourceUris": [
       "http://localhost:8080/mcp"
     ]
   }
   ```

## Create the JWKS backend {#jwks}

Create an {{< reuse "agw-docs/snippets/backend.md" >}} that points to the PingFederate runtime, and a BackendTLSPolicy that originates a TLS connection to it. The JWT authentication policy uses this backend to fetch PingFederate's public keys for token signature validation.

1. Create an {{< reuse "agw-docs/snippets/backend.md" >}} for the PingFederate runtime.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: pingfederate-jwks
   spec:
     static:
       host: ${PF_HOST}
       port: ${PF_RUNTIME_PORT}
   EOF
   ```

2. Create a BackendTLSPolicy that originates a TLS connection to the `pingfederate-jwks` backend. The following example trusts the well-known public certificate authorities (CAs). If a private CA signs PingFederate's runtime certificate, see [Trust a private certificate authority](#private-ca) instead.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: BackendTLSPolicy
   metadata:
     name: pingfederate-jwks
   spec:
     targetRefs:
       - name: pingfederate-jwks
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
     validation:
       hostname: ${PF_HOST}
       wellKnownCACertificates: System
   EOF
   ```

### Trust a private certificate authority {#private-ca}

Skip this section if a public CA signs PingFederate's runtime certificate. The agentgateway proxy connects to PingFederate in two ways, and each way needs to trust your private CA.

- The proxy fetches signing keys through the `pingfederate-jwks` backend, which trusts the CAs in its BackendTLSPolicy.
- The proxy fetches PingFederate's authorization server metadata directly from the issuer URL. This connection trusts only the system CAs of the proxy. If the proxy does not trust PingFederate's certificate, the metadata request fails with `500`, and the proxy logs `invalid peer certificate: UnknownIssuer`.

1. Save the certificate of your private CA in a local `pingfederate-ca.crt` file, in PEM format.

2. Store the CA in a ConfigMap, and create the BackendTLSPolicy with a reference to that ConfigMap instead of `wellKnownCACertificates`.

   ```yaml
   kubectl create configmap pingfederate-ca --from-file=ca.crt=pingfederate-ca.crt

   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: BackendTLSPolicy
   metadata:
     name: pingfederate-jwks
   spec:
     targetRefs:
       - name: pingfederate-jwks
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
     validation:
       hostname: ${PF_HOST}
       caCertificateRefs:
       - group: ""
         kind: ConfigMap
         name: pingfederate-ca
   EOF
   ```

3. Create a CA bundle for the proxy that contains the public CAs and your private CA. The proxy uses the bundle instead of its system CAs, so the bundle must also contain the public CAs that the proxy needs for other connections, such as to LLM providers. The following example uses the Mozilla CA bundle that the curl project publishes.

   ```sh
   curl -sL https://curl.se/ca/cacert.pem -o ca-bundle.crt
   cat pingfederate-ca.crt >> ca-bundle.crt

   kubectl create configmap pingfederate-ca-bundle \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-file=ca-bundle.crt=ca-bundle.crt
   ```

4. Create an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource that mounts the bundle into the proxy, and points the `SSL_CERT_FILE` environment variable at it. If the gateway already refers to an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource, add the `env` and `deployment` settings to that resource instead, and skip the next step.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
   metadata:
     name: pingfederate-ca
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     env:
     - name: SSL_CERT_FILE
       value: /etc/pingfederate-ca/ca-bundle.crt
     deployment:
       spec:
         template:
           spec:
             volumes:
             - name: pingfederate-ca
               configMap:
                 name: pingfederate-ca-bundle
             containers:
             - name: agentgateway
               volumeMounts:
               - name: pingfederate-ca
                 mountPath: /etc/pingfederate-ca
                 readOnly: true
   EOF
   ```

5. Attach the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource to the gateway. The proxy reads the CA bundle when it starts, so the change takes effect when the proxy pods restart.

   ```sh
   kubectl patch gateway agentgateway-proxy \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --type merge \
     --patch '{"spec":{"infrastructure":{"parametersRef":{"group":"{{< reuse "agw-docs/snippets/group.md" >}}","kind":"{{< reuse "agw-docs/snippets/gatewayparameters.md" >}}","name":"pingfederate-ca"}}}}'
   ```

   Example output:

   ```
   gateway.gateway.networking.k8s.io/agentgateway-proxy patched
   ```

6. Confirm that the proxy deployment sets the variable.

   ```sh
   kubectl get deployment agentgateway-proxy \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.spec.template.spec.containers[?(@.name=="agentgateway")].env[?(@.name=="SSL_CERT_FILE")].value}'
   ```

   Example output:

   ```
   /etc/pingfederate-ca/ca-bundle.crt
   ```

## Configure MCP auth {#configure}

Create an {{< reuse "agw-docs/snippets/policy.md" >}} that validates PingFederate tokens for the MCP route, and answers registration requests with the client that you created. Then, update the route so that the gateway serves the OAuth discovery paths.

1. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with `clientId` and no `provider`.

   ```yaml
   kubectl apply -f - <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: mcp-pingfederate-authn
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: mcp
     traffic:
       jwtAuthentication:
         mode: Strict
         providers:
         - issuer: "https://${PF_HOST}:${PF_RUNTIME_PORT}"
           audiences:
           - "${PF_AUDIENCE}"
           jwks:
             remote:
               backendRef:
                 name: pingfederate-jwks
                 kind: {{< reuse "agw-docs/snippets/backend.md" >}}
                 group: {{< reuse "agw-docs/snippets/group.md" >}}
                 port: ${PF_RUNTIME_PORT}
               jwksPath: /pf/JWKS
         mcp:
           clientId: agentgateway-mcp
           resourceMetadata:
             resource: http://localhost:8080/mcp
             scopesSupported:
             - openid
             - profile
             bearerMethodsSupported:
             - header
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}} For more information about the `traffic.jwtAuthentication` field, see the [API docs]({{< link-hextra path="/reference/api/#jwtauthentication" >}}).

   | Setting | Description |
   | -- | -- |
   | `providers[].issuer` | The PingFederate base URL. This value must match the `iss` claim in the token. Agentgateway also fetches PingFederate's metadata from `{issuer}/.well-known/oauth-authorization-server`. |
   | `providers[].audiences` | The `Audience Claim Value` of the access token manager. |
   | `providers[].jwks.remote.backendRef` | The `pingfederate-jwks` backend that points to the PingFederate runtime. |
   | `providers[].jwks.remote.jwksPath` | The path of PingFederate's signing keys, `/pf/JWKS`. |
   | `mcp.clientId` | The client ID of the public client that you created in PingFederate. Agentgateway returns this client to MCP clients that attempt Dynamic Client Registration. Without `clientId`, MCP clients register at PingFederate, and registration fails. |
   | `mcp.resourceMetadata.resource` | The URL that MCP clients use to reach the MCP server. MCP clients send this value to PingFederate as the `resource` parameter, so it must match the resource URI that you added in PingFederate. If you expose the gateway on another address, use that address here and in PingFederate. |
   | `mcp.resourceMetadata.scopesSupported` | The scopes that MCP clients can request. List only scopes that PingFederate defines. |

2. Verify that the policy is accepted.

   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} mcp-pingfederate-authn \
     -o jsonpath='{range .status.ancestors[*].conditions[*]}{.type}={.status}{"\n"}{end}'
   ```

   Example output:

   ```
   Accepted=True
   Attached=True
   ```

   The control plane fetches the signing keys when it translates the policy. If the control plane cannot reach PingFederate, the policy is accepted, but the control plane logs `jwks keyset ... isn't available` and the policy does not take effect.

3. Update the HTTPRoute that routes traffic to the MCP server to include the OAuth discovery paths. The agentgateway proxy serves the resource metadata, the authorization server metadata, and the registration endpoint on these paths.

   ```yaml
   kubectl apply -f - <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: mcp
   spec:
     parentRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - filters:
       # Enable CORS for browser-based MCP clients
       - type: CORS
         cors:
           allowCredentials: true
           allowHeaders:
           - Origin
           - Authorization
           - Content-Type
           allowMethods:
           - "*"
           allowOrigins:
           - "*"
           exposeHeaders:
           - Origin
           - Mcp-Session-Id
           maxAge: 86400
       backendRefs:
       - group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         name: mcp-backend
       matches:
       # Main MCP endpoint to connect to the MCP server
       - path:
           type: PathPrefix
           value: /mcp
       # Path to access resource server metadata
       - path:
           type: PathPrefix
           value: /.well-known/oauth-protected-resource/mcp
       # Path to access authorization server metadata, including the
       # gateway's client registration endpoint
       - path:
           type: PathPrefix
           value: /.well-known/oauth-authorization-server/mcp
   EOF
   ```

## Verify MCP discovery {#verify}

Check each discovery response that an MCP client reads before it opens the PingFederate sign-in page.

1. Port-forward the agentgateway proxy on port 8080, so that the gateway address matches the resource URI in PingFederate.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} svc/agentgateway-proxy 8080:80
   ```

2. In another terminal, send an MCP `initialize` request without a token. Verify that the request is rejected with a 401 HTTP response code and a `WWW-Authenticate` header that points MCP clients to the protected resource metadata.

   ```sh
   curl -i http://localhost:8080/mcp -X POST \
     -H "Content-Type: application/json" \
     -d '{"jsonrpc":"2.0","method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{}},"id":1}'
   ```

   Example output:

   ```
   HTTP/1.1 401 Unauthorized
   www-authenticate: Bearer resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource/mcp"
   ```

3. Inspect the protected resource metadata. Verify that the authorization server is the gateway, not PingFederate.

   ```sh
   curl -s http://localhost:8080/.well-known/oauth-protected-resource/mcp \
     | jq '{resource, authorization_servers}'
   ```

   Example output:

   ```json
   {
     "resource": "http://localhost:8080/mcp",
     "authorization_servers": [
       "http://localhost:8080/mcp"
     ]
   }
   ```

4. Inspect the gateway's authorization server metadata. Verify that the `issuer` matches the authorization server from the previous step, and that `registration_endpoint` points at the gateway. The authorization and token endpoints are PingFederate's.

   ```sh
   curl -s http://localhost:8080/.well-known/oauth-authorization-server/mcp \
     | jq '{issuer, authorization_endpoint, token_endpoint, registration_endpoint}'
   ```

   Example output:

   ```json
   {
     "issuer": "http://localhost:8080/mcp",
     "authorization_endpoint": "https://pingfederate.example.com:9031/as/authorization.oauth2",
     "token_endpoint": "https://pingfederate.example.com:9031/as/token.oauth2",
     "registration_endpoint": "http://localhost:8080/.well-known/oauth-authorization-server/mcp/client-registration"
   }
   ```

5. Register a client at the gateway's registration endpoint. Verify that the gateway answers with the client that you configured in `clientId`. The gateway creates nothing in PingFederate.

   ```sh
   curl -s -X POST http://localhost:8080/.well-known/oauth-authorization-server/mcp/client-registration \
     -H 'content-type: application/json' \
     -d '{"client_name":"mcp-inspector","redirect_uris":["http://localhost:6274/oauth/callback"],"grant_types":["authorization_code"],"response_types":["code"],"token_endpoint_auth_method":"none"}' \
     | jq '{client_id, token_endpoint_auth_method}'
   ```

   Example output:

   ```json
   {
     "client_id": "agentgateway-mcp",
     "token_endpoint_auth_method": "none"
   }
   ```

## Connect an MCP client {#connect}

Sign in through PingFederate with an MCP client, such as MCP Inspector or Claude Code, and call a tool on the MCP server.

1. Point your MCP client at `http://localhost:8080/mcp`. The client registers at the gateway and opens PingFederate's sign-in page in your browser. The authorization request includes the `agentgateway-mcp` client ID, a PKCE challenge, and the MCP server URL as the `resource` parameter.
2. Sign in at PingFederate. The client exchanges the authorization code for an access token and a refresh token at PingFederate's token endpoint.
3. List the tools of the MCP server, and call the `fetch` tool. The call succeeds, which confirms that agentgateway accepts PingFederate's token and forwards the request to the MCP server.

## Troubleshooting {#troubleshooting}

### PingFederate returns `invalid_target` {#invalid-target}

**What's happening:**

Instead of the sign-in page, the browser shows a PingFederate error page with the following message.

```
400 - invalid_target: The specified resource(s) did not match any access token manager for the selected client and authentication context
```

**Why it's happening:**

PingFederate does not recognize the `resource` parameter of the authorization request. PingFederate matches the `resource` parameter against the resource URIs of the access token manager. The scheme, host, and port must be identical. The path of the `resource` parameter must start with the path of the resource URI. For example, a resource URI of `http://localhost:8080/mcp` does not match a request for `http://127.0.0.1:8080/mcp`.

**How to fix it:**

Add the `resourceMetadata.resource` value to the resource URIs of the access token manager, as described in [Set up PingFederate](#pingfederate).

### The MCP client reports `Registration failed: 404` {#registration-404}

**What's happening:**

The MCP client stops before it opens a browser, and reports that registration failed with a `404` response.

**Why it's happening:**

The MCP client sent its registration request to PingFederate instead of the gateway.

**How to fix it:**

Check `authorization_servers` in the protected resource metadata, as described in [Verify MCP discovery](#verify). If it lists PingFederate instead of the gateway, confirm that `mcp.clientId` is set in the policy.

### The authorization server metadata returns `500` {#metadata-500}

**What's happening:**

The request to `/.well-known/oauth-authorization-server/mcp` returns a 500 HTTP response code, and the proxy logs show an error such as the following.

```
authorization_server_metadata error: upstream call failed: Connect: invalid peer certificate: UnknownIssuer
```

**Why it's happening:**

The proxy fetches PingFederate's metadata directly from the issuer URL, and does not trust the CA that signs PingFederate's runtime certificate. The BackendTLSPolicy of the JWKS backend does not apply to this connection.

**How to fix it:**

Add the CA to the trusted CAs of the proxy, as described in [Trust a private certificate authority](#private-ca).

## Clean up

{{< reuse "agw-docs/snippets/cleanup.md" >}}

1. Delete the agentgateway resources.

   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} mcp-pingfederate-authn
   kubectl delete backendtlspolicy pingfederate-jwks
   kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} pingfederate-jwks
   ```

2. If you trusted a private CA, remove the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} reference from the gateway, and delete the CA resources.

   ```sh
   kubectl patch gateway agentgateway-proxy \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --type json --patch '[{"op":"remove","path":"/spec/infrastructure/parametersRef"}]'
   kubectl delete {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} pingfederate-ca \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}}
   kubectl delete configmap pingfederate-ca-bundle \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}}
   kubectl delete configmap pingfederate-ca
   ```

3. Delete the client that you created in PingFederate.

   ```sh
   curl -s -u "${PF_ADMIN_AUTH}" -H 'X-XSRF-Header: PingFederate' \
     -X DELETE "${PF_ADMIN_API}/oauth/clients/agentgateway-mcp"
   ```

4. If you no longer need the resource URI, remove it from the access token manager in PingFederate.
