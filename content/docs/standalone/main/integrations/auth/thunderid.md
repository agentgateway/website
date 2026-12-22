---
title: ThunderID
weight: 70
description: Protect MCP servers with ThunderID as the OAuth authorization server, using Client ID Metadata Documents or pre-registered clients.
---

[ThunderID](https://thunderid.dev/) is an open source identity and access management server. You can use it as the authorization server for your MCP servers without a `provider` setting. ThunderID serves the OAuth metadata, supports the resource indicators that the [MCP authorization specification](https://modelcontextprotocol.io/specification/draft/basic/authorization) relies on, and issues JSON Web Token (JWT) access tokens.

In this guide, you register a sample MCP server and its MCP clients in ThunderID, and protect the MCP server with agentgateway. Then, you verify that agentgateway rejects unauthenticated requests and that an MCP client signs in at ThunderID to call a tool.

## How agentgateway works with ThunderID {#why}

With ThunderID, an MCP client gets its client ID in one of the following ways.

- **Client ID Metadata Document (CIMD).** The client ID is the URL of a metadata document that the MCP client publishes, such as `https://vscode.dev/oauth/client-metadata.json` for Visual Studio Code. ThunderID advertises CIMD support in its metadata, and accepts a CIMD client only after an administrator registers its metadata document.
- **Pre-registered client.** For an MCP client without a metadata document, you register a client in ThunderID and set its client ID in the MCP client.

ThunderID also supports Dynamic Client Registration (DCR, [RFC 7591](https://www.rfc-editor.org/rfc/rfc7591.html)) and lists its registration endpoint in its metadata. By default, the endpoint requires an access token, so an MCP client that tries to register itself gets a `401` error. Give such a client the client ID of a pre-registered client instead.

Configure agentgateway without `clientId`. The protected resource metadata then lists ThunderID as the authorization server, and MCP clients sign in at ThunderID directly. With `clientId` set, agentgateway lists itself as the authorization server and issuer instead. ThunderID returns its own issuer in the `iss` parameter of each authorization response ([RFC 9207](https://www.rfc-editor.org/rfc/rfc9207.html)), so MCP clients that check `iss` reject the sign-in. For more information, see [agentgateway#3668](https://github.com/agentgateway/agentgateway/issues/3668).

ThunderID needs two settings for this flow, which you configure in [Step 1](#resource) and [Step 2](#register).

- **The MCP server URL as a resource server.** MCP clients send the MCP server URL in the `resource` parameter ([RFC 8707](https://www.rfc-editor.org/rfc/rfc8707.html)). ThunderID rejects the request with `invalid_target` unless a resource server has that URL as its identifier. ThunderID puts the identifier in the `aud` claim of the access token.
- **Exact redirect URIs.** ThunderID matches the redirect URI of each request exactly, including the port, and does not accept a wildcard port. The same rule applies to the redirect URIs in a metadata document. An MCP client that picks its callback port at run time therefore cannot sign in, whether you pre-register it or register its document. MCP Inspector uses a fixed callback URL.

For the underlying `mcpAuthentication` fields, see [MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn" >}}).

## Before you begin {#before-you-begin}

1. [Install the agentgateway binary]({{< link-hextra path="/documentation/setup/install/binary/" >}}). This guide was tested with version 1.8.1.
2. Install [Node.js](https://nodejs.org/) so that `npx` can run the sample MCP server and MCP Inspector. This guide was tested with MCP Inspector 2.20.0 and `@modelcontextprotocol/server-everything` 2.5.0. These versions support Node.js 24.22.1 or a later 24 release, or Node.js 26.12.1 or later.
3. Install [jq](https://jqlang.org/) to read the JSON responses in the verification steps.
4. Get ThunderID, version 2.0.0-m2 or later. This guide was tested with ThunderID 2.0.0-m2. To run ThunderID locally, download and extract the ThunderID quickstart, as described in [Get started](https://thunderid.dev/docs/next/getting-started/get-thunderid/) in the ThunderID documentation. Do not run `./setup.sh` yet.
5. Make sure that agentgateway can verify ThunderID's TLS certificate. Agentgateway fetches ThunderID's signing keys over HTTPS when it starts.

   If you run the ThunderID quickstart, replace the self-signed certificate that its setup script creates. That certificate is marked as a certificate authority (CA), and agentgateway refuses a CA certificate as a server certificate. Run the following commands in the extracted quickstart folder. The setup script keeps a certificate that already exists, and the loop copies the certificate to each ThunderID server in the quickstart.

   ```sh
   openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
     -keyout server.key -out server.cert -subj "/CN=localhost" \
     -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
     -addext "basicConstraints=critical,CA:FALSE"

   find . -maxdepth 2 -type d -name config | while read -r dir; do
     mkdir -p "${dir}/certs" && cp server.cert server.key "${dir}/certs/"
   done

   export THUNDERID_CERT="$(pwd)/server.cert"
   ```

   Later steps use `THUNDERID_CERT` so that agentgateway, `curl`, and MCP Inspector trust this certificate. The variable exists only in the current terminal, so set it again in each terminal that you open for later steps. If ThunderID uses a certificate from a private CA, set `THUNDERID_CERT` to a file that contains that CA. If the certificate is signed by a public CA, leave out `SSL_CERT_FILE`, `--cacert`, and `NODE_EXTRA_CA_CERTS` in later steps.

6. Set up and start ThunderID. For the quickstart, run `./setup.sh` and `./start.sh`, as described in [Get started](https://thunderid.dev/docs/next/getting-started/get-thunderid/). You need the following accounts.
   - An administrator account for the ThunderID Control Plane console, where you register resource servers and applications in a project. In the quickstart, this console is at `https://localhost:8095/console`. Changes that you make there reach the ThunderID server that MCP clients sign in to after a few seconds. That server, at `https://localhost:8090`, has its own Admin Console, which does not manage applications.
   - A user who can sign in at the ThunderID server that MCP clients use. In the quickstart, the Control Plane administrator signs in at a separate server, so use another account, such as the Service Desk Admin account that the quickstart setup creates.

The examples use `https://localhost:8090` for ThunderID, which is where the quickstart serves its OAuth endpoints. Replace this value with your ThunderID URL throughout.

## Step 1: Register the MCP server as a resource server {#resource}

Register the URL of the MCP server as a resource server in ThunderID. ThunderID accepts a `resource` parameter only for a registered resource server, and it uses the identifier as the audience of the access token.

1. In the ThunderID Control Plane console, open the project where you manage your applications, go to **Resource servers**, and click **Add resource server**. If prompted to choose an organization unit, select one, and click **Continue**.
2. On the **Type** step, select **MCP**, and click **Continue**.
3. On the **Details** step, enter an **MCP server name**, such as `agentgateway sample MCP server`. Set **Identifier** to `http://localhost:3000/mcp`, which is the URL of the MCP server behind agentgateway, and click **Continue**. ThunderID compares the identifier with the `resource` parameter exactly, so `http://localhost:3000/mcp` does not match a request for `http://127.0.0.1:3000/mcp`.
4. On the **Permission settings** step, keep the defaults, and click **Create MCP server**.

## Step 2: Register MCP clients {#register}

Register the MCP clients that connect to the MCP server. [Step 5](#connect) uses MCP Inspector with a pre-registered client, so create that client to follow this guide. Register a client from its metadata document only for an MCP client that publishes one, such as Visual Studio Code. You can use both kinds for the same MCP server.

### Register a client from its metadata document {#cimd}

ThunderID accepts only the CIMD clients whose metadata document you register. Web-hosted MCP clients, such as Claude and ChatGPT, reach the MCP server and ThunderID from the internet. To use them, serve agentgateway and ThunderID at public HTTPS URLs. Then, use the public MCP server URL as the resource server identifier in [Step 1](#resource), and as `audiences` and `resourceMetadata.resource` in [Step 3](#configure).

1. In the ThunderID Control Plane console, open the same project, go to **Applications**, and click **Add application**.
2. Select **MCP client**. If prompted to choose an organization unit, select one, and click **Continue**.
3. On **Which MCP client are you connecting?**, choose the client.
   - For Claude, ChatGPT, or Visual Studio Code, click its tile under **Known clients**. ThunderID fetches the client's metadata document and creates the application.
   - For another MCP client, select **Another client with a CIMD** under **Other clients**. Enter the URL of its metadata document in **Metadata document URL**, click **Fetch document**, review the preview, and click **Continue**. On the **Details** step, review the name from the document, and click **Finish**.

### Create a pre-registered client {#pre-registered}

Create a public client for MCP clients that have no metadata document. This guide uses MCP Inspector with the callback URL `http://localhost:6274/oauth/callback`.

1. In the ThunderID Control Plane console, open the same project, go to **Applications**, and click **Add application**.
2. Select **MCP client**. If prompted to choose an organization unit, select one, and click **Continue**.
3. On **Which MCP client are you connecting?**, select **I'll configure it myself**, and click **Continue**.
4. On the **Details** step, enter a name for the client, such as `MCP Inspector`, and click **Continue**. If the step lists user types, keep the types of the users who sign in to the MCP client.
5. On the **Client type** step, keep **On behalf of a user** selected and **Confidential client** turned off. Enter `http://localhost:6274/oauth/callback` in **Redirect URIs**, and click **Finish**.

   | Setting | Description |
   | ------- | ----------- |
   | **On behalf of a user** | The client gets tokens for a signed-in user through the authorization code flow with Proof Key for Code Exchange (PKCE), and gets refresh tokens. |
   | **Confidential client** | Leave turned off. The client is then a public client with no client secret, which is how MCP clients such as MCP Inspector connect. |
   | **Redirect URIs** | The callback URL of the MCP client. ThunderID matches it exactly, including the port, and does not accept a `*`. MCP clients that pick a callback port at run time cannot use a pre-registered client. |

6. On the application page, click the **General** tab. Copy the **Client ID** from the **Connection** card, and save it in an environment variable.

   ```sh
   export THUNDERID_CLIENT_ID='<YOUR_CLIENT_ID>'
   ```

## Step 3: Configure and start agentgateway {#configure}

Protect a sample MCP server with the resource server from [Step 1](#resource). The configuration has no `provider` and no `clientId` field.

1. Create a `config.yaml` file that exposes a sample MCP server on port 3000 and protects it with ThunderID.

   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   mcp:
     port: 3000
     policies:
       cors:
         allowOrigins: ["*"]
         allowHeaders: ["*"]
         exposeHeaders: ["Mcp-Session-Id"]
       mcpAuthentication:
         mode: strict
         issuer: https://localhost:8090
         audiences:
         - http://localhost:3000/mcp
         jwks:
           url: https://localhost:8090/oauth2/jwks
         resourceMetadata:
           resource: http://localhost:3000/mcp
           scopesSupported:
           - openid
           - profile
           bearerMethodsSupported:
           - header
     targets:
     - name: everything
       stdio:
         cmd: npx
         args: ["@modelcontextprotocol/server-everything"]
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Setting | Description |
   | ------- | ----------- |
   | `mcpAuthentication.issuer` | The `issuer` from ThunderID's metadata, which ThunderID also puts in the `iss` claim of its tokens. By default, it is the ThunderID base URL. Agentgateway lists this URL as the authorization server in the protected resource metadata. |
   | `mcpAuthentication.audiences` | The identifier of the resource server from [Step 1](#resource). ThunderID puts the identifier in the `aud` claim of the access token. |
   | `mcpAuthentication.jwks.url` | The `jwks_uri` from ThunderID's metadata, which is `/oauth2/jwks` on the ThunderID base URL. Without a `provider`, agentgateway looks for the JSON Web Key Set (JWKS) at `{issuer}/.well-known/jwks.json`. ThunderID does not serve keys at that path, so set this URL explicitly. |
   | `mcpAuthentication.resourceMetadata.resource` | The URL that MCP clients use to reach the MCP server. MCP clients send this value to ThunderID as the `resource` parameter, so it must equal the identifier of the resource server from [Step 1](#resource). |
   | `mcpAuthentication.resourceMetadata.scopesSupported` | The scopes that MCP clients request from ThunderID. `openid` and `profile` are standard OpenID Connect scopes. |

2. Start agentgateway. `SSL_CERT_FILE` makes agentgateway trust ThunderID's certificate from [Before you begin](#before-you-begin).

   ```sh
   SSL_CERT_FILE="${THUNDERID_CERT}" agentgateway -f config.yaml
   ```

## Step 4: Verify MCP discovery {#verify}

Agentgateway runs in the foreground, so run the following commands in another terminal. Set `THUNDERID_CERT` in that terminal first, as in [Before you begin](#before-you-begin).

1. Send an MCP `initialize` request without a token.

   ```sh
   curl -i -X POST http://localhost:3000/mcp \
     -H 'content-type: application/json' \
     -H 'accept: application/json, text/event-stream' \
     -d '{"jsonrpc":"2.0","method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1.0"}},"id":1}'
   ```

   Agentgateway returns `401` with a `WWW-Authenticate` header that points MCP clients at the protected resource metadata.

   ```
   HTTP/1.1 401 Unauthorized
   www-authenticate: Bearer resource_metadata="http://localhost:3000/.well-known/oauth-protected-resource/mcp"
   ```

2. Inspect the protected resource metadata.

   ```sh
   curl -s http://localhost:3000/.well-known/oauth-protected-resource/mcp \
     | jq '{resource, authorization_servers}'
   ```

   The authorization server is ThunderID.

   ```json
   {
     "resource": "http://localhost:3000/mcp",
     "authorization_servers": [
       "https://localhost:8090"
     ]
   }
   ```

3. Inspect ThunderID's authorization server metadata.

   ```sh
   curl -s --cacert "${THUNDERID_CERT}" https://localhost:8090/.well-known/oauth-authorization-server \
     | jq '{issuer, jwks_uri, client_id_metadata_document_supported, authorization_response_iss_parameter_supported}'
   ```

   The `issuer` matches the authorization server from the previous step, and `jwks_uri` matches `jwks.url` in agentgateway. `client_id_metadata_document_supported` tells MCP clients that they can use a metadata document URL as their client ID, and `authorization_response_iss_parameter_supported` shows that ThunderID returns `iss` in authorization responses.

   ```json
   {
     "issuer": "https://localhost:8090",
     "jwks_uri": "https://localhost:8090/oauth2/jwks",
     "client_id_metadata_document_supported": true,
     "authorization_response_iss_parameter_supported": true
   }
   ```

## Step 5: Connect an MCP client {#connect}

Connect MCP Inspector with the pre-registered client from [Step 2](#pre-registered). The command-line mode of MCP Inspector signs in, calls a tool of the sample MCP server, and prints the result.

1. Run MCP Inspector with the client ID of the pre-registered client. In a new terminal, set `THUNDERID_CERT` and `THUNDERID_CLIENT_ID` first. `NODE_EXTRA_CA_CERTS` makes MCP Inspector trust ThunderID's certificate, and `--callback-url` sets the redirect URI that you registered.

   ```sh
   NODE_EXTRA_CA_CERTS="${THUNDERID_CERT}" npx @modelcontextprotocol/inspector --cli \
     --server-url http://localhost:3000/mcp \
     --transport http \
     --client-id "${THUNDERID_CLIENT_ID}" \
     --callback-url http://localhost:6274/oauth/callback \
     --method tools/call --tool-name echo --tool-arg message=hello \
     --format json
   ```

   MCP Inspector discovers ThunderID from the protected resource metadata, prints the ThunderID sign-in URL, and opens it in your browser. The authorization request includes the client ID, a PKCE challenge, and the MCP server URL as the `resource` parameter. If ThunderID uses the self-signed certificate from [Before you begin](#before-you-begin), the browser warns about the certificate first.

2. Sign in at ThunderID. MCP Inspector exchanges the authorization code for an access token at ThunderID's token endpoint, and calls the `echo` tool through agentgateway.

   Example output:

   ```json
   {"result":{"content":[{"type":"text","text":"Echo: hello"}]}}
   ```

3. Optional: Connect a client that you registered from its metadata document. Point the client at `http://localhost:3000/mcp`. The client sends its metadata document URL as the client ID, and ThunderID accepts the redirect URIs that the document lists. With MCP Inspector, replace `--client-id` with `--client-metadata-url` and the URL of a document that you registered, and set `--callback-url` to a redirect URI from that document. The MCP client must also trust ThunderID's certificate.

## Troubleshooting {#troubleshooting}

### ThunderID returns `invalid_target` {#invalid-target}

**What's happening:**

Instead of showing the ThunderID sign-in page, the MCP client stops with an error that includes the following message.

```
The resource parameter does not match any registered resource server
```

**Why it's happening:**

ThunderID returned an `invalid_target` error, because no resource server has an identifier that equals the `resource` parameter of the authorization request. ThunderID compares the full URL. For example, if `resourceMetadata.resource` is `http://127.0.0.1:3000/mcp` and the identifier of the resource server is `http://localhost:3000/mcp`, the URLs do not match.

**How to fix it:**

Set the identifier of the resource server from [Step 1](#resource) to the `resourceMetadata.resource` value in agentgateway.

### ThunderID shows `The request is invalid` {#invalid-request}

**What's happening:**

Instead of the sign-in page, the browser shows a ThunderID error page with the message `The request is invalid. Please check and try again.`

**Why it's happening:**

ThunderID rejected the authorization request before sign-in. The `errorMessage` parameter in the address bar of the error page names the reason.

- `Invalid redirect URI`: The callback URL of the MCP client is not a redirect URI of the application in ThunderID. ThunderID matches redirect URIs exactly, so a different port or host, such as `127.0.0.1` instead of `localhost`, does not match.
- `Invalid client_id`: ThunderID has no application with that client ID. ThunderID accepts a CIMD client only after you register its metadata document.

**How to fix it:**

- For `Invalid redirect URI`, start the MCP client with a callback URL that the application lists. For MCP Inspector, set `--callback-url`. To allow another callback URL, add it to **Authorized redirect URIs** in the **Access** card on the **General** tab of the application, and click **Save**. A client registered from its metadata document uses the redirect URIs that its document lists.
- For `Invalid client_id`, register the client's metadata document, as described in [Step 2](#cimd). For a client without a metadata document, set the client ID of a [pre-registered client](#pre-registered) in the MCP client.

### The MCP client reports that registration was rejected {#registration-401}

**What's happening:**

Before the browser opens, the MCP client stops with an error such as the following.

```
Dynamic Client Registration rejected (HTTP 401): {"error":"unauthorized_client","error_description":"Authentication with sufficient permissions is required to register a client"}
```

**Why it's happening:**

The MCP client has no client ID, so it tried to register itself with DCR. ThunderID's registration endpoint requires an access token.

**How to fix it:**

Set the client ID of a [pre-registered client](#pre-registered) in the MCP client. For MCP Inspector, set `--client-id`. If the MCP client publishes a metadata document, register the document as described in [Step 2](#cimd).

### The MCP client reports an issuer mismatch {#issuer-mismatch}

**What's happening:**

After you sign in, the MCP client stops with an error such as the following.

```
Issuer mismatch in authorization response (RFC 9207): expected "http://localhost:3000/mcp", received "https://localhost:8090"
```

**Why it's happening:**

`clientId` is set in `mcpAuthentication`. Agentgateway then lists itself as the authorization server, but the authorization response from ThunderID carries ThunderID's issuer. For more information, see [agentgateway#3668](https://github.com/agentgateway/agentgateway/issues/3668).

**How to fix it:**

Remove `clientId` from `mcpAuthentication`. Set the client ID of the pre-registered client in the MCP client instead, as described in [Step 5](#connect).

### Agentgateway fails to load the JWKS {#jwks}

**What's happening:**

Agentgateway exits when it starts, with one of the following errors.

```
Error: failed to load JWKS: fetch https://localhost:8090/oauth2/jwks: upstream call failed: Connect: invalid peer certificate: UnknownIssuer
Error: failed to load JWKS: fetch https://localhost:8090/oauth2/jwks: upstream call failed: Connect: invalid peer certificate: Other(OtherError(CaUsedAsEndEntity))
Error: failed to load JWKS: missing field `keys` at line 1 column 222
```

**Why it's happening:**

- `UnknownIssuer`: Agentgateway does not trust ThunderID's certificate.
- `CaUsedAsEndEntity`: ThunderID's certificate is marked as a CA, like the certificate that the quickstart setup script creates.
- ``missing field `keys` ``: `jwks.url` is not set, so agentgateway fetched `{issuer}/.well-known/jwks.json`, and ThunderID answered with an error.

**How to fix it:**

- For `UnknownIssuer`, start agentgateway with `SSL_CERT_FILE` set to ThunderID's certificate, as described in [Step 3](#configure).
- For `CaUsedAsEndEntity`, create the certificate as described in [Before you begin](#before-you-begin). The quickstart keeps a copy of the certificate from its first setup, so replace the certificate in a newly extracted quickstart, before you run `./setup.sh`.
- For ``missing field `keys` ``, set `jwks.url` to the `jwks_uri` from ThunderID's metadata.

## Clean up {#cleanup}

Stop agentgateway. In the ThunderID Control Plane console, delete the applications that you created in [Step 2](#register) and the resource server that you created in [Step 1](#resource).

## Learn more

- [Secure your MCP server](https://thunderid.dev/docs/next/guides/mcp/mcp-server/secure-your-mcp-server/) in the ThunderID documentation
- [Register an MCP client from its metadata document](https://thunderid.dev/docs/next/guides/mcp/mcp-clients/client-id-metadata-document/) in the ThunderID documentation
- [MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn" >}})
- [MCP authorization]({{< link-hextra path="/documentation/configuration/security/authorization/mcp-authz" >}})
