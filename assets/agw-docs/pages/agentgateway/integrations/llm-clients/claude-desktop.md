Configure [Claude Desktop](https://claude.com/download) to route requests through your agentgateway proxy.

## About third-party inference mode {#about}

{{< reuse "agw-docs/snippets/claude-desktop-3p.md" >}}

The steps in this guide run agentgateway on the same machine as Claude Desktop and use the loopback address `127.0.0.1`, so no certificate is needed. To point Claude Desktop at an agentgateway proxy on another host, serve the proxy over HTTPS. For more information, see [HTTPS listeners]({{< link-hextra path="/documentation/configuration/listeners/#https-listeners" >}}).

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Install [Claude Desktop](https://claude.com/download).
3. Choose how the proxy authenticates callers.

   | Method | When to use | Upstream billing |
   | -- | -- | -- |
   | **[Gateway API key](#gateway-api-key)** | Recommended starting point. Agentgateway validates a client key and adds a separately managed Anthropic API key upstream. | Anthropic API account |
   | **[Identity provider](#sso)** | Recommended for an enterprise rollout. Agentgateway validates each user's OIDC token and adds a separately managed Anthropic API key upstream. | Anthropic API account |
   | **[Claude subscription passthrough](#configure-agentgateway)** | Advanced option for preserving per-user Claude subscription usage. Agentgateway passes each user's token upstream and does not independently authenticate the caller. | User's Claude subscription |

   For a gateway API key, configure an LLM model and a [virtual API
   key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}) in
   agentgateway. For subscription passthrough, you need a Claude Pro, Max,
   Team, or Enterprise subscription and the [Claude Code
   CLI](https://code.claude.com/docs), which provides the `claude setup-token`
   command. For identity-provider authentication, you need an OIDC provider
   and an Anthropic API key for the proxy to send upstream.

## Use Client Setup with a gateway API key {#gateway-api-key}

{{< reuse "agw-docs/snippets/llm-client-setup-callout.md" >}}

Use the gateway URL and your gateway API key in Claude Desktop. The gateway must accept the key and route requests to the Anthropic Messages API at `/v1/messages`. An endpoint that serves only `/v1/chat/completions` cannot handle these requests.

Keep the upstream provider credential on the gateway.

For a managed rollout, see [Manage gateway API keys with Microsoft
Intune]({{< link-hextra
path="/integrations/llm/clients/microsoft-intune/#claude-gateway-api-key" >}}).

To preserve per-user subscription billing instead of using a gateway API key,
continue with the following advanced configuration.

## Optional: Use Claude subscription passthrough {#configure-agentgateway}

Start agentgateway with the Teams configuration. Agentgateway listens on port `4001` and routes requests to Anthropic.

1. Create a configuration file.

   ```yaml
   cat > config.yaml << 'EOF'
   gateways:
     default:
       port: 4001
       protocol: HTTP
   llm:
     models:
     - name: '*'
       provider: anthropic
   EOF
   ```

2. Start agentgateway.

   ```bash
   agentgateway -f config.yaml
   ```

The model deliberately has no `apiKey`. In subscription mode, the bearer token
that each user creates with `claude setup-token` must pass through agentgateway
to Anthropic. Do not add a provider API key or apply a virtual API key policy
to this model.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
Use `*` to forward Claude Desktop's requested model ID to Anthropic when the gateway serves only Anthropic.

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}
{{< /version >}}

> [!NOTE]
> Claude Code automatically sends the `anthropic-beta: oauth-2025-04-20` header required for OAuth-based authentication. Claude Desktop may require this header to be set as well depending on your client version. If requests fail with a 400 error, add the header to the model in your config:
>
> ```yaml
> llm:
>   models:
>   - name: '*'
>     provider: anthropic
>     requestHeaders:
>       add:
>         anthropic-beta: oauth-2025-04-20
> ```

## Configure Claude Desktop with a Claude subscription {#configure-claude-desktop}

1. Get a bearer token for your Claude account.

   ```bash
   claude setup-token
   ```

   Copy the token printed to the terminal.

2. Open Claude Desktop and enable developer mode: **Help → Troubleshooting → Enable Developer Mode**. Then fully quit and relaunch Claude Desktop. A new **Developer** menu appears in the menu bar.

3. In the menu bar, go to **Developer → Configure Third Party Inference → Gateway**.

4. Enter the gateway URL. Use `127.0.0.1` rather than `localhost`.

   ```
   http://127.0.0.1:4001
   ```

5. For **Credential kind**, select **Static API key**. For **Gateway auth
   scheme**, select **Bearer**, and enter the token from step 1 in **Gateway
   API key**. Each user must use their own subscription token. To authenticate
   users with your identity provider and use a centrally managed provider
   credential instead, see [Authenticate users with your identity
   provider](#sso).

6. Open **Models** and add at least one full model ID that the subscription can
   use, such as `claude-opus-5`. Do not use an alias such as `opus`. The
   first entry is the default. Turn off **Model discovery**, or leave it unset;
   an explicit model list makes discovery unnecessary.

7. Click **Test connection**. Claude Desktop tests inference with the first
   configured model. If no explicit model is configured, the test first calls
   `<base-url>/v1/models`.
   {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}Agentgateway returns the model names in its configuration, such as `*`.{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}Agentgateway returns model IDs from its configuration and catalog. A `*` model for Anthropic lists every Anthropic model in the catalog.{{< /version >}}
   The list does not reflect which models your subscription can use. Configure
   an explicit model for the test.

   > [!NOTE]
   > With subscription passthrough, the connection test might return HTTP 429
   > with `rate_limit_error` even when normal Cowork inference works. Apply the
   > configuration, send a harmless prompt, and check the agentgateway request
   > log. If the actual `/v1/messages` request returns HTTP 200, treat the
   > connection-test result as a false negative.

8. Click **Apply Changes**, then fully quit Claude Desktop and reopen it. Claude Desktop reads its configuration only at launch.

   > [!NOTE]
   > On macOS, Claude Desktop might not enter third-party inference mode from the settings panel alone. If the app still signs in to Anthropic after you reopen it, set `deploymentMode` to `3p` in the third-party configuration file, then quit and reopen the app again.
   >
   > ```bash
   > python3 - <<'EOF'
   > import json, os
   > p = os.path.expanduser('~/Library/Application Support/Claude-3p/claude_desktop_config.json')
   > d = json.load(open(p))
   > d['deploymentMode'] = '3p'
   > open(p, 'w').write(json.dumps(d, indent=2))
   > EOF
   > ```

For a managed rollout of this subscription configuration, see [Manage Claude
subscriptions with Microsoft Intune]({{< link-hextra
path="/integrations/llm/clients/microsoft-intune/#claude-subscription" >}}).

## Authenticate users with your identity provider {#sso}

{{< reuse "agw-docs/snippets/claude-desktop-sso-overview.md" >}}

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
If you [generate the settings in Client Setup]({{< link-hextra path="/documentation/setup/ui/launch-ui/#browser-sign-in" >}}), use the suggested redirect port `53181`. The manual setup below lets Claude Desktop choose a port.
{{< /version >}}

The following steps use Microsoft Entra ID as the example identity provider. Any OpenID Connect (OIDC) provider works the same way. Substitute your own issuer URL, client ID, and JWKS URL.

1. Register a public-client application with your identity provider, and
   record the client ID and issuer URL. Do not create a client secret. The
   following values configure Claude Desktop's browser flow.

   | Setting | Value |
   | -- | -- |
   | Client type | Public client. Claude Desktop holds no client secret. |
   | Redirect URI | `http://127.0.0.1/callback` |
   | Scopes | `openid profile email offline_access` |

   > [!IMPORTANT]
   > Check the redirect URI before you continue.
   >
   > * Include the `/callback` path. Claude Desktop redirects to `http://127.0.0.1:<port>/callback`, and a registration of `http://127.0.0.1` alone does not match. On Entra ID, the mismatch returns `AADSTS50011`.
   > * Register the URI as a native or desktop client, not a web client. Claude Desktop picks an ephemeral port for each sign-in. A native client registration accepts any loopback port, as described in [RFC 8252](https://datatracker.ietf.org/doc/html/rfc8252#section-7.3), and a web client registration requires an exact port match. On Entra ID, select the **Mobile and desktop applications** platform. The browser and broker authorization-code flows do not require the legacy **Allow public client flows** toggle; leave it disabled.
   > * Do not register the agentgateway hostname as the redirect URI. Claude
   >   Desktop receives the authorization response, then sends the resulting
   >   token to the gateway URL on inference requests.

2. Save the identifiers from your registration and your Anthropic API key, so that agentgateway can resolve them. Agentgateway reads variable references in the configuration file from the environment at startup.

   ```bash
   export TENANT_ID=<your-tenant-id>
   export CLIENT_ID=<your-client-id>
   export ANTHROPIC_API_KEY=<your-anthropic-api-key>
   ```

3. Update your configuration file to validate the token and to send an Anthropic API key upstream. Interactive sign-in puts the identity provider token in the `Authorization` header, so the proxy must supply the provider credential itself rather than pass a user token upstream. Replace any client API key authentication instead of requiring both authentication methods.

   ```yaml
   cat > config.yaml << 'EOF'
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4001
       protocol: HTTP
   llm:
     policies:
       jwtAuth:
         mode: strict
         issuer: https://login.microsoftonline.com/$TENANT_ID/v2.0
         audiences:
         - $CLIENT_ID
         jwks:
           url: https://login.microsoftonline.com/$TENANT_ID/discovery/v2.0/keys
     models:
     - name: '*'
       provider: anthropic
       params:
         apiKey: "$ANTHROPIC_API_KEY"
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Setting | Description |
   | -- | -- |
   | `jwtAuth.mode` | Set to `strict` so that agentgateway rejects any request that has no valid token. The default value, `optional`, admits requests that carry no token at all. |
   | `jwtAuth.issuer` | The expected `iss` claim. Validating the issuer alongside the signature is what ties a token to your tenant. |
   | `jwtAuth.audiences` | The expected `aud` claim. For an ID token, the audience is the client ID of the application that you registered. |
   | `jwtAuth.jwks.url` | The JWKS endpoint that agentgateway fetches signing keys from. |
   | `params.apiKey` | The Anthropic API key that agentgateway sends upstream. Because the user token authenticates the caller, this credential no longer comes from the client. |

   Use the issuer base URL shown in the example. Do not use the OpenID
   discovery-document URL, which ends in `/.well-known/openid-configuration`,
   as the issuer.

   For more detail on JWT validation, see {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/jwt-authn/" >}}){{< /version >}}.

4. Restart agentgateway to load the new configuration.

   ```bash
   agentgateway -f config.yaml
   ```

5. In Claude Desktop, go to **Developer → Configure Third Party Inference → Gateway** and set the following fields.

   | Field | Value |
   | -- | -- |
   | Credential kind | **Interactive sign-in** |
   | Gateway base URL | `http://127.0.0.1:4001` |
   | Client ID | The client ID of the application that you registered |
   | Issuer URL | `https://login.microsoftonline.com/$TENANT_ID/v2.0` |
   | Bearer token | **ID token** |
   | Scopes | `openid profile email offline_access` |
   | Sign-in flow | **Browser** for this initial test; use the [Intune guide]({{< link-hextra path="/integrations/llm/clients/microsoft-intune/#claude-entra" >}}) to move managed devices to **Broker** |
   | Model discovery | **Off** when you use a fixed model list |
   | Models | One or more full model IDs that the backend exposes |

   {{< reuse "agw-docs/snippets/claude-desktop-id-token-warning.md" >}}

6. From Claude Desktop, click **Test connection**. Then click **Apply Changes**,
   fully quit Claude Desktop, and reopen it. A browser window opens to your
   identity provider. After you sign in, send a real prompt and confirm a
   successful `POST /v1/messages` request in the agentgateway logs. The request
   must return HTTP 200 and include `jwt.sub` for the signed-in user. This
   confirms that Claude Desktop sent the Entra ID token and that agentgateway
   validated it before forwarding the request.

## Send custom headers {#headers}

Use the **Custom inference headers** field to add a header to every inference request, such as a tenant identifier that a route or a policy matches on. Claude Desktop sends these headers on requests from Chat, Cowork, and Code alike.

To supply a header value that changes over time, set a credential helper instead. A credential helper is an executable that Claude Desktop runs with no arguments and that prints either a bare token or a JSON object in the form `{"token": "...", "headers": {"Name": "Value"}}`. Claude Desktop caches the result and re-runs the helper when the cache expires, with no prompt and no relaunch. Helper headers override custom inference headers of the same name, and a configured helper replaces any static API key. Use a helper to read a short-lived credential from a secret store.

## Roll out to your organization {#mdm}

Configure and test one machine in developer mode first. When the connection works, click **Export** in the **Configure Third Party Inference** panel to produce a profile for your device management system, and distribute it with the tool that you already use, such as Jamf, Intune, Workspace ONE, or Group Policy. Users then receive the configuration on first launch and do not configure anything by hand.

For an end-to-end Microsoft Intune rollout with Entra ID and managed-device
enforcement, see [Manage Claude Desktop with Microsoft Intune]({{< link-hextra
path="/integrations/llm/clients/microsoft-intune/#claude-entra" >}}).

Managed configuration takes precedence over local settings, so a user cannot point the app at a different endpoint. The delivery mechanism differs per operating system.

| Operating system | Managed configuration |
| -- | -- |
| macOS | A configuration profile that writes `/Library/Managed Preferences/<user>/com.anthropic.claudefordesktop.plist` |
| Windows | Registry values under `HKLM\SOFTWARE\Policies\Claude`, which override any values under `HKCU` |
| Linux | A root-owned `/etc/claude-desktop/managed-settings.json` file that is not writable by group or other |

The following example shows the Linux form. On macOS and Windows, write every value as a string, including numbers, booleans, and nested JSON.

```json
{
  "inferenceProvider": "gateway",
  "inferenceGatewayBaseUrl": "https://agentgateway.example.com",
  "inferenceCredentialKind": "interactive",
  "inferenceGatewayOidcAuthFlow": "browser",
  "inferenceGatewayOidc": {
    "issuer": "https://login.microsoftonline.com/$TENANT_ID/v2.0",
    "clientId": "$CLIENT_ID",
    "scopes": "openid profile email offline_access",
    "bearerTokenType": "id_token"
  },
  "modelDiscoveryEnabled": false,
  "inferenceModels": ["claude-opus-5"],
  "inferenceCustomHeaders": {
    "X-Tenant-Id": "acme"
  }
}
```

For every available key and for the per-region profiles that a multi-region deployment needs, see the [Claude Desktop configuration reference](https://claude.com/docs/third-party/claude-desktop/configuration).

## Verify the connection

Send a message in Claude Desktop. If the connection is successful, responses flow through your agentgateway proxy and appear in the terminal where agentgateway is already running.

Look for log entries like the following in your running agentgateway output:

```
info  request gateway=default/default listener=default route=internal/llm:request endpoint=api.anthropic.com:443 http.method=POST http.path=/v1/messages http.status=200 protocol=llm
```

If you configured gateway API key or OIDC authentication in strict mode, send a request without the `Authorization` header and confirm that agentgateway rejects it. This negative check verifies that the route does not admit unauthenticated requests.

## Troubleshoot the connection

| Symptom | Likely cause and action |
| -- | -- |
| The connection test calls an unexpected path such as `/v1/v1/models` | Set the base URL to the gateway address without a path. Claude Desktop appends `/v1/models` and `/v1/messages`. |
| The gateway API key connection returns HTTP 401 | Confirm that Claude Desktop sends the gateway API key and that the route is protected by the matching virtual-key policy. |
| Entra sign-in fails with HTTP `401`, and the agentgateway logs show `api key authentication failure` | The Claude Desktop route still requires its old virtual API key. Replace that authentication with JWT validation; do not require both. |
| Entra Test connection succeeds, but restart logs `InvalidToken` | An older managed profile restored a static key. Update the assigned profile to `interactive`, remove `inferenceGatewayApiKey`, sync the device, and fully restart Claude Desktop. |
| A subscription request logs `api key authentication failure` | A virtual API key policy is protecting the subscription route. Remove it from this route so that the subscription bearer token can pass upstream. |
| The test needs at least one model, or model discovery {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}returns only `*`{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}lists models that your subscription cannot use{{< /version >}} | Add a full model ID under **Models** and disable or skip model discovery. |
| Anthropic returns `authentication_error` in gateway API key or OIDC mode | Confirm that the backend holds a valid Anthropic API key. |
| Anthropic returns `authentication_error` in subscription mode | Generate a new token with `claude setup-token`, confirm that the auth scheme is **Bearer**, and make sure the backend does not inject a provider API key. |
| Anthropic returns HTTP 400 in subscription mode | Add or forward `anthropic-beta: oauth-2025-04-20` as described in [Configure agentgateway with a Claude subscription](#configure-agentgateway). |
| The subscription connection test returns HTTP 429, but a normal prompt succeeds | The connection test can produce a false negative with subscription passthrough. Confirm that the real `/v1/messages` request returns HTTP 200 in the agentgateway log, and use actual inference as the final validation. |
| Normal inference returns HTTP 429 with `rate_limit_error` | The request reached Anthropic, but the subscription or API account might be at a usage limit or temporarily throttled. Check the applicable Anthropic usage dashboard or Claude usage indicator, wait for the reset, or choose an available model. See the [Claude error reference](https://code.claude.com/docs/en/errors#usage-limits). |
| No request appears in the agentgateway output | Check the base URL, agentgateway process, certificate for a remote host, DNS, and network path. |

## Next steps

{{< cards >}}
  {{< card path="/integrations/llm/providers/anthropic" title="Anthropic provider" subtitle="Complete Anthropic provider configuration" >}}
  {{< card path="/documentation/llm/prompt-guards/" title="Prompt guards" subtitle="Set up guardrails for LLM requests and responses" >}}
{{< /cards >}}
