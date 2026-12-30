---
title: MCP authentication
weight: 50
description: Configure OAuth 2.0 protection for MCP servers with JWT validation.
aliases:
  - ../mcp-authn/
---

Attaches to: {{< badge content="Route" path="/documentation/configuration/routes/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

MCP authentication enables OAuth 2.0 protection for MCP servers, helping to implement the [MCP Authorization specification](https://modelcontextprotocol.io/specification/draft/basic/authorization). Agentgateway can act as a resource server, validating JWT tokens and exposing protected resource metadata.

MCP authentication is configured at the route level under `policies.mcpAuthentication`. Because the policy runs at the route level, you can use JWT claims from MCP auth in other route-level policies, such as authorization, rate limiting, and transformations.

MCP authentication uses a connect-time model, sometimes called *eager auth*: the OAuth flow happens once when the client first connects, not on each tool call. After the initial authentication, the access token is reused for all subsequent requests within the session.

> [!NOTE]
> {{< reuse "agw-docs/snippets/mcp-policy-note.md" >}}

To also accept API keys or other credentials for MCP requests, see [Shared sign-in]({{< link-hextra path="/documentation/configuration/security/authentication/shared-sign-in/#mcp-routes" >}}).

There are three deployment scenarios.

## Authorization Server Proxy

Agentgateway can adapt traffic for authorization servers that don't fully comply with OAuth standards.
For example, Keycloak exposes certificates at a non-standard endpoint.

Set the `provider` field to adapt agentgateway's behavior to a specific authorization server.

In this mode, agentgateway:
- Exposes protected resource metadata on behalf of the MCP server
- Proxies authorization server metadata and client registration
- Validates tokens using the authorization server's JWKS
- Returns `401 Unauthorized` with appropriate `WWW-Authenticate` headers for unauthenticated requests

### Supported providers {#providers}

The `provider` field takes a map with a single provider key, such as `provider: {keycloak: {}}`. Each provider adapts agentgateway to the behavior of that authorization server, including where it publishes signing keys and how it handles Dynamic Client Registration (DCR).

Identity providers that follow the OAuth 2.0 specifications also work without a `provider`, as described in the **Not set** row of the following table. For an end-to-end setup guide for each tested identity provider, see the [Authentication & Identity]({{< link-hextra path="/integrations/auth/" >}}) section.

For derived JWKS URLs, normalization removes trailing slashes from `issuer` before appending the provider-specific path. This normalization keeps issuer values that must end in `/`, such as Auth0 and authentik, from producing URLs with `//` before `.well-known` or `jwks`.

| `provider` | Derived JWKS URL | Metadata source | Notable behavior |
|------------|------------------|-----------------|------------------|
| [`auth0`]({{< link-hextra path="/integrations/auth/auth0" >}})  | {issuer}/.well-known/jwks.json | RFC 8414, then OIDC discovery if that request returns an error | Appends the first audience to the authorization endpoint, because Auth0 does not support RFC 8707. |
| [`authentik`]({{< link-hextra path="/integrations/auth/authentik" >}}) | {issuer}/jwks/ | OIDC discovery | Injects a DCR endpoint, because open source authentik does not implement RFC 7591. Requires `clientId`. |
| [`descope`]({{< link-hextra path="/integrations/auth/descope" >}}) | https://api.descope.com/{project-id}/.well-known/jwks.json | OIDC discovery | Rewrites agentic issuers to the project-level JWKS URL. `clientId` recommended, because DCR requires a management key. |
| [`entra`]({{< link-hextra path="/integrations/auth/entra" >}}) | Derived from the tenant's v2.0 discovery document | Entra v2.0 discovery | Strips the RFC 8707 `resource` parameter and proxies `authorize` and `token`. Requires `clientId`. |
| [`keycloak`]({{< link-hextra path="/integrations/auth/keycloak" >}}) | {issuer}/protocol/openid-connect/certs | OIDC discovery | Proxies DCR, because Keycloak sends CORS headers on its registration endpoint only for origins that you allow in a realm policy. |
| [`okta`]({{< link-hextra path="/integrations/auth/okta" >}}) `*` | {issuer}/.well-known/jwks.json | OIDC discovery | Appends the first audience to the authorization endpoint and proxies DCR to the org-level endpoint. Set `jwks` explicitly. |
| Not set | {issuer}/.well-known/jwks.json | RFC 8414, then OIDC discovery if that request returns an error | Standards-compliant behavior with no provider-specific adaptations. Set `clientId` when DCR is turned off in your identity provider. For an example, see [PingFederate]({{< link-hextra path="/integrations/auth/pingfederate" >}}). |

`*` Okta publishes keys at `{issuer}/v1/keys`, not at the `{issuer}/.well-known/jwks.json` URL that agentgateway derives, so always set `jwks` explicitly. For more information, see the [Okta guide]({{< link-hextra path="/integrations/auth/okta" >}}).

### Configuration example

Review the following configuration example and descriptions. You can configure the policy in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `mcpAuthentication` policy as the **Simplified (MCP)** example in the **Config file** tab.

1. Create a configuration with an MCP target, but no authentication policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   ui: {}
   mcp:
     port: 3000
     targets:
     - name: tools
       stdio:
         cmd: npx
         args: ["@modelcontextprotocol/server-everything"]
   ```
2. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

3. Open [http://localhost:4000/ui/mcp/policies](http://localhost:4000/ui/mcp/policies) (**MCP** > **Policies**), and click **MCP authentication**.
4. Keep **Strict** for the **Validation mode**.
5. In the **Issuer and audiences** section, enter `http://localhost:7080/realms/mcp` for the **Issuer** and `http://localhost:3000/mcp` for the **Audiences**. Click **Continue**.
6. In the **Signing keys** section, keep **Remote URL** for the **JWKS source**. Then, enter `http://localhost:7080/realms/mcp/protocol/openid-connect/certs` for the **JWKS URL**, and click **Continue**.

   {{< reuse-image src="img/ui-mcp-policy-authn-keycloak.png" srcDark="img/ui-mcp-policy-authn-keycloak-dark.png" alt="MCP authentication drawer with the Keycloak JWKS URL, issuer, and audience" >}}

7. In the **Protected resource metadata** section, enter the following YAML in **Resource metadata YAML**.
   ```yaml
   resource: http://localhost:3000/mcp
   scopesSupported:
   - read:all
   bearerMethodsSupported:
   - header
   - body
   - query
   resourceDocumentation: http://localhost:3000/stdio/docs
   resourcePolicyUri: http://localhost:3000/stdio/policies
   ```

   {{< reuse-image src="img/ui-mcp-policy-authn-keycloak-metadata.png" srcDark="img/ui-mcp-policy-authn-keycloak-metadata-dark.png" alt="MCP authentication drawer scrolled to the resource metadata YAML for the Keycloak setup" >}}

8. The form has no field for `provider`. Click the **Raw** icon (`<>`) in the drawer header, and add the following lines at the end of the YAML.
   ```yaml
   provider:
     keycloak: {}
   ```
9. Click **Save policy**.

The authorization server must be running when you save, because agentgateway fetches the JWKS when it loads the policy. If the JWKS URL is unreachable, the save fails with a `failed to load JWKS` error.

The **Routing-based** example uses an inline `mcp` backend, which the UI edits only as raw YAML. For that example, use the **Config file** tab.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    mcpAuthentication:
      issuer: http://localhost:7080/realms/mcp
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:7080/realms/mcp/protocol/openid-connect/certs
      provider:
        keycloak: {}
      resourceMetadata:
        resource: http://localhost:3000/mcp
        scopesSupported:
        - read:all
        bearerMethodsSupported:
        - header
        - body
        - query
        resourceDocumentation: http://localhost:3000/stdio/docs
        resourcePolicyUri: http://localhost:3000/stdio/policies
  targets:
  - name: tools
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
  - mcp:
      targets:
      - name: tools
        stdio:
          cmd: npx
          args: ["@modelcontextprotocol/server-everything"]
  matches:
  - path:
      exact: /mcp
  - path:
      exact: /.well-known/oauth-protected-resource/mcp
  - path:
      exact: /.well-known/oauth-authorization-server/mcp
  - path:
      exact: /.well-known/oauth-authorization-server/mcp/client-registration
  policies:
    mcpAuthentication:
      issuer: http://localhost:7080/realms/mcp
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:7080/realms/mcp/protocol/openid-connect/certs
      provider:
        keycloak: {}
      resourceMetadata:
        resource: http://localhost:3000/mcp
        scopesSupported:
        - read:all
        bearerMethodsSupported:
        - header
        - body
        - query
        resourceDocumentation: http://localhost:3000/stdio/docs
        resourcePolicyUri: http://localhost:3000/stdio/policies
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

| Setting | Description |
| --- | --- |
| audiences | The accepted JWT `aud` values. When you set one or more values, the token must have an `aud` claim that matches one of them. Omit `audiences`, or set an empty list, to turn off audience validation. For clients that send tokens without a stable `aud` claim, omit this setting. For the `auth0` and `okta` providers, keep `audiences` set. These providers don't support RFC 8707 resource indicators, so the first `audiences` value is sent as the `audience` query parameter on the authorization request instead. For `authentik`, set `audiences` to the pre-registered client ID because authentik puts the client ID in the token's `aud` claim. |
| resourceMetadata | The metadata source is where agentgateway fetches the authorization server metadata that it serves to MCP clients. `RFC 8414` means the path-based `/.well-known/oauth-authorization-server/{path}` form. `OIDC discovery` means `{issuer}/.well-known/openid-configuration`, which these providers serve instead. Most of them do not implement the RFC 8414 path-based issuer format; Keycloak 26.4.0 and later do, but agentgateway keeps using OIDC discovery for it so that earlier versions work, too. |
| resourceMetadata.authorizationServers | By default, agentgateway builds the `issuer` of the metadata that it serves, and the endpoints that it proxies such as client registration, from the request URL. If clients reach the gateway through an external URL that differs from the request URL that the gateway sees, set this field to that one external URL, such as `https://mcp.example.com/mcp`. When the field holds exactly one URL, agentgateway uses it as the `issuer` and builds the proxied endpoints from it. |
| authorizationLocation | Where agentgateway reads the JWT from. By default, agentgateway reads the `Authorization` header and removes the `Bearer ` prefix. Set one of `header` (with `name` and an optional `prefix`), `queryParameter` (with `name`), `cookie` (with `name`), or `expression` (a CEL expression that returns the token string). For an example, see [Read the token from another location](#authorization-location). |
| jwks | Set `jwks` to override that URL with a different endpoint, a local file, or an inline key set. If you omit `jwks`, agentgateway fetches keys from the derived URL for your provider.  |
| clientId | Set `clientId` to a client that you pre-register in your identity provider. Agentgateway then answers registration requests with that client instead of proxying them, whether or not you set `provider`. In the metadata that MCP clients discover, agentgateway lists itself as the authorization server, so that clients register at the gateway. The authorization and token endpoints stay those of your identity provider, unless the provider proxies them, such as `entra`. For `authentik` and `entra`, `clientId` is the only way that registration can succeed, because Entra has no registration endpoint and open source authentik does not implement RFC 7591. |
| clientSecret | Set `clientSecret` when your pre-registered client is a confidential client that the authorization server requires to authenticate at the token endpoint, such as an Entra app registration under the **Web** platform. Omit it for public, PKCE-only clients. Agentgateway injects the secret server-side into proxied token requests; MCP clients never supply it.
| matches | In routing-based configuration, keep the well-known OAuth paths as separate matches. The route must match `/.well-known/oauth-protected-resource/<path>` for protected resource metadata. The route must match `/.well-known/oauth-authorization-server/<path>` for authorization server metadata, the `authorize` and `token` endpoints, and client registration. Do not rewrite these paths to the MCP endpoint. Rewritten requests return a `404` response and do not reach the MCP server. The simplified `mcp` form sets up these routes for you. |

If an MCP client runs in a browser, such as the MCP Inspector, add a `cors` policy to the route. A browser sends a CORS preflight request before the browser registers a client or calls `/mcp`. Without a `cors` policy, those preflight requests fail. The `cors` policy answers only the preflight requests. Requests without a valid token are still rejected.

```yaml
policies:
  cors:
    allowOrigins: ["http://localhost:6274"]
    allowHeaders: ["content-type", "authorization", "mcp-protocol-version"]
    allowMethods: ["GET", "POST", "OPTIONS"]
  mcpAuthentication:
    issuer: http://localhost:7080/realms/mcp
    # ...the rest of the mcpAuthentication policy as in the example above
```

### Read the token from another location {#authorization-location}

By default, agentgateway reads the JWT from the `Authorization: Bearer <token>` header. If your clients send the token somewhere else, set `authorizationLocation`. The following example reads the token from the `X-Mcp-Token` header and removes the `Token ` prefix.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    mcpAuthentication:
      issuer: http://localhost:7080/realms/mcp
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:7080/realms/mcp/protocol/openid-connect/certs
      resourceMetadata:
        resource: http://localhost:3000/mcp
      authorizationLocation:
        header:
          name: X-Mcp-Token
          prefix: "Token "
  targets:
  - name: tools
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```

The example uses the following fields.

| Field | Description |
|-------|-------------|
| `authorizationLocation.header.name` | The request header that carries the token. |
| `authorizationLocation.header.prefix` | The text that agentgateway removes from the header value before it validates the token. Include any trailing space. |

To read the token from a query parameter, a cookie, or a CEL expression, use one of the following forms instead of `header`.

```yaml
authorizationLocation:
  queryParameter:
    name: access_token
```

```yaml
authorizationLocation:
  cookie:
    name: mcp_token
```

```yaml
authorizationLocation:
  expression: 'request.headers["x-mcp-token"]'
```

| Field | Description |
|-------|-------------|
| `authorizationLocation.queryParameter.name` | The query parameter that carries the token. |
| `authorizationLocation.cookie.name` | The cookie that carries the token. |
| `authorizationLocation.expression` | A CEL expression that returns the token. Use this form for any other location. |

### Adding an IdP

Adding support for a new provider requires minimal code changes. To contribute support for your identity provider, see the [`McpIDP` enum in the agentgateway source](https://github.com/agentgateway/agentgateway/blob/v1.9.0/crates/agentgateway/src/types/agent.rs).

## Resource Server Only

Agentgateway acts solely as a resource server, validating tokens issued by an external authorization server.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `mcpAuthentication` policy as the **Simplified (MCP)** example in the **Config file** tab.

1. Create a configuration with an MCP target, but no authentication policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   ui: {}
   mcp:
     port: 3000
     targets:
     - name: tools
       stdio:
         cmd: npx
         args: ["@modelcontextprotocol/server-everything"]
   ```
2. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

3. Open [http://localhost:4000/ui/mcp/policies](http://localhost:4000/ui/mcp/policies) (**MCP** > **Policies**), and click **MCP authentication**.
4. Keep **Strict** for the **Validation mode**.
5. In the **Issuer and audiences** section, enter `http://localhost:9000` for the **Issuer** and `http://localhost:3000/mcp` for the **Audiences**. Click **Continue**.
6. In the **Signing keys** section, keep **Remote URL** for the **JWKS source**. Then, enter `http://localhost:9000/.well-known/jwks.json` for the **JWKS URL**, and click **Continue**.

   {{< reuse-image src="img/ui-mcp-policy-authn-resource-server.png" srcDark="img/ui-mcp-policy-authn-resource-server-dark.png" alt="MCP authentication drawer with the localhost:9000 JWKS URL, issuer, and audience" >}}

7. In the **Protected resource metadata** section, enter the following YAML in **Resource metadata YAML**.
   ```yaml
   resource: http://localhost:3000/mcp
   scopesSupported:
   - read:all
   bearerMethodsSupported:
   - header
   - body
   - query
   ```

   {{< reuse-image src="img/ui-mcp-policy-authn-resource-server-metadata.png" srcDark="img/ui-mcp-policy-authn-resource-server-metadata-dark.png" alt="MCP authentication drawer scrolled to the resource metadata YAML for the resource server setup" >}}

8. Click **Save policy**.

The authorization server must be running when you save, because agentgateway fetches the JWKS when it loads the policy. If the JWKS URL is unreachable, the save fails with a `failed to load JWKS` error.

The **Routing-based** example uses an inline `mcp` backend, which the UI edits only as raw YAML. For that example, use the **Config file** tab.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    mcpAuthentication:
      issuer: http://localhost:9000
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:9000/.well-known/jwks.json
      resourceMetadata:
        resource: http://localhost:3000/mcp
        scopesSupported:
        - read:all
        bearerMethodsSupported:
        - header
        - body
        - query
  targets:
  - name: tools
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
  - mcp:
      targets:
      - name: tools
        stdio:
          cmd: npx
          args: ["@modelcontextprotocol/server-everything"]
  matches:
  - path:
      exact: /mcp
  - path:
      exact: /.well-known/oauth-protected-resource/mcp
  policies:
    mcpAuthentication:
      issuer: http://localhost:9000
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:9000/.well-known/jwks.json
      resourceMetadata:
        resource: http://localhost:3000/mcp
        scopesSupported:
        - read:all
        bearerMethodsSupported:
        - header
        - body
        - query
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

## Authentication mode

You can control how agentgateway handles requests that lack valid credentials by setting the `mode` field. The following modes are supported:

| Mode | Behavior |
|------|----------|
| `strict` (default) | A valid token issued by a configured issuer must be present. Requests without a valid token are rejected with `401 Unauthorized`. |
| `optional` | If a token is present, it is validated. Requests without a token are permitted. |
| `permissive` | Requests are never rejected based on authentication. |

The following example sets the mode to `permissive`:

```yaml
policies:
  mcpAuthentication:
    mode: permissive
    issuer: http://localhost:9000
    audiences: ["http://localhost:3000/mcp"]
    jwks:
      url: http://localhost:9000/.well-known/jwks.json
    resourceMetadata:
      resource: http://localhost:3000/mcp
      scopesSupported:
      - read:all
```

## JWT claim validation

By default, agentgateway requires the `exp` (expiration) claim to be present in every JWT. To change which claims are required, set the `jwtValidationOptions.requiredClaims` field. The following RFC 7519 registered claims are supported: `exp`, `nbf`, `aud`, `iss`, and `sub`. Any other claim name that you list, such as `iat` or a custom claim, is ignored and logged as a warning.

> [!NOTE]
> The `requiredClaims` field controls only whether a claim must be present. It does not control whether the claim's value is checked. When the `exp` or `nbf` claim is present in a token, agentgateway validates its value. The `iss` claim is always required and must match `issuer`. If you set `audiences`, the `aud` claim is required and must match one of the values, whether or not you list `aud` in `requiredClaims`. If you omit `audiences`, the `aud` value is not checked, and listing `aud` in `requiredClaims` only requires the claim to be present. For example, an expired token is rejected because it carries an `exp` claim, even if you omit `exp` from `requiredClaims`. The `sub` claim is checked for presence only, and custom claims are never validated by this field. To enforce the value of a custom claim, use an [authorization policy]({{< link-hextra path="/documentation/configuration/security/authorization/mcp-authz" >}}) instead.

Some identity providers issue tokens without an `exp` claim. To accept those tokens, set `requiredClaims` to an empty list.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    mcpAuthentication:
      issuer: http://localhost:9000
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:9000/.well-known/jwks.json
      jwtValidationOptions:
        requiredClaims: []
      resourceMetadata:
        resource: http://localhost:3000/mcp
        scopesSupported:
        - read:all
  targets:
  - name: tools
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```

To require additional claims, such as `aud` and `sub` alongside `exp`, list each one.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    mcpAuthentication:
      issuer: http://localhost:9000
      audiences: ["http://localhost:3000/mcp"]
      jwks:
        url: http://localhost:9000/.well-known/jwks.json
      jwtValidationOptions:
        requiredClaims:
        - exp
        - aud
        - sub
      resourceMetadata:
        resource: http://localhost:3000/mcp
        scopesSupported:
        - read:all
  targets:
  - name: tools
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```

## Passthrough

When the MCP server already implements OAuth authentication, no additional configuration is needed. Agentgateway passes requests through without modification.
