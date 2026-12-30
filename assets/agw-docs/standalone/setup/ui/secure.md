## About

To require users to authenticate, apply a browser {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[OIDC]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[OIDC]({{< link-hextra path="/documentation/configuration/security/oidc/" >}}){{< /version >}} policy to the gateway that serves the UI. Users must log in with your identity provider (IdP), and only requests that pass the policies in `ui.policies` reach the UI.

The `ui.policies` section takes the same policies that a route takes, so you can also use {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[JWT]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[JWT]({{< link-hextra path="/documentation/configuration/security/jwt-authn/" >}}){{< /version >}}, {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[basic]({{< link-hextra path="/documentation/configuration/security/authentication/basic-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[basic]({{< link-hextra path="/documentation/configuration/security/basic-authn/" >}}){{< /version >}}, or {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[API key]({{< link-hextra path="/documentation/configuration/security/authentication/apikey-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[API key]({{< link-hextra path="/documentation/configuration/security/apikey-authn/" >}}){{< /version >}} authentication for programmatic access. To restrict which authenticated users get in, add an {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[authorization policy]({{< link-hextra path="/documentation/configuration/security/authorization/http-authz/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[authorization policy]({{< link-hextra path="/documentation/configuration/security/http-authz/" >}}){{< /version >}} alongside the authentication policy. To send the access decision to your own policy service, such as Open Policy Agent (OPA), use an {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[external authorization]({{< link-hextra path="/documentation/configuration/security/authorization/external-authz/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[external authorization]({{< link-hextra path="/documentation/configuration/security/external-authz/" >}}){{< /version >}} (`extAuthz`) policy. The `ui.policies` section also accepts [cross-origin resource sharing (CORS)]({{< link-hextra path="/documentation/configuration/security/cors/" >}}) and [cross-site request forgery (CSRF)]({{< link-hextra path="/documentation/configuration/security/csrf/" >}}) policies.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
The `oidc` policy in `ui.policies` also accepts bearer ID tokens, so CLI clients can call the UI's API without a browser session. The client sends an ID token from the same identity provider and client in the `Authorization: Bearer <token>` header. This default is `credentials: sessionOrBearer`. To accept only browser sessions, set `credentials: session`. For more information, see {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[Bearer tokens for API clients]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/#bearer-id-tokens" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[Bearer tokens for API clients]({{< link-hextra path="/documentation/configuration/security/oidc/#bearer-id-tokens" >}}){{< /version >}}.
{{< /version >}}
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
Bearer access tokens are also accepted when the issuer signs the token and its `aud` claim includes the client ID. To accept fewer tokens, add authorization rules that check specific claims such as `jwt.azp`.
{{< /version >}}

> [!NOTE]
> A policy in `ui.policies` applies only to the gateways that the `ui` section lists. It does not apply to the {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}copy of the UI on the admin interface, which stays{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}API on the admin interface, which is always{{< /version >}} unauthenticated. That is safe by default, because the admin address is loopback-only, but it is a reason not to move it. For more information, see [The UI and the admin interface are not the same thing]({{< link-hextra path="/documentation/setup/ui/#admin-interface" >}}).

## Before you begin

1. [Install standalone agentgateway]({{< link-hextra path="/documentation/setup/install/" >}}).
2. [Serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}). The examples on this page apply the OIDC policy to the `ui-gateway` on port `4001` that you created in that guide.
3. Set up an IdP, such as Keycloak or Microsoft Entra ID. Consider creating a client specifically for the UI, such as `agentgateway-ui`. For provider-specific setup instructions, see the [identity provider integrations]({{< link-hextra path="/integrations/auth/" >}}).

## Binary and Docker {#secure-binary-docker}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
You can add the policies in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}). UI access policies also require the UI to be on a gateway, such as the `ui-gateway` from [Serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}).

1. Set the environment variables for the session cookie key and the UI client that you created in your IdP.
   * `OIDC_COOKIE_SECRET` is an AES-256-GCM key that agentgateway uses to encrypt session cookies. Generate 32 random bytes, encoded as 64 hexadecimal characters. If this key is missing, agentgateway does not start with an `oidc` policy.
   * `REDIRECT_URI` must match the address that you serve the UI on, and it must be registered as a valid redirect URI in your IdP.

   ```sh
   export OIDC_COOKIE_SECRET="$(openssl rand -hex 32)"
   export ISSUER_URL=https://keycloak.example.com/realms/agentgateway
   export UI_CLIENT_ID=agentgateway-ui
   export UI_CLIENT_SECRET=<client-secret>
   export REDIRECT_URI=http://localhost:4001/oauth/callback
   ```

2. Restart agentgateway from the same shell. In `hybrid` mode, set only `OIDC_COOKIE_SECRET` from step 1. You enter the other values in the UI. In Docker, add `-e OIDC_COOKIE_SECRET -e ISSUER_URL -e UI_CLIENT_ID -e UI_CLIENT_SECRET -e REDIRECT_URI` to your `docker run` command. For the full command, see the **Docker** tab in the **Config file** tab.
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
3. Open the **Settings** > **UI** page on the admin interface, such as [http://localhost:15000/ui/settings/ui](http://localhost:15000/ui/settings/ui). The policies do not apply to the admin interface, so you keep access while you edit them. Confirm that the **Public gateway** dropdown shows `ui-gateway`.

4. In the **UI access policies** section, click the **OIDC** card, and configure the following fields. In `file` storage mode, you can enter environment variable references, which agentgateway expands when it loads the configuration. This way, the client secret is not written into the file.

   In `hybrid` storage mode, agentgateway stores the values as you enter them and does not expand environment variable references, so the screenshots and the following references do not apply. Enter the literal values instead, which also stores the client secret in the database. To keep the client secret out of the database, set the OIDC policy in your configuration file as shown in the **Config file** tab. A reference in the **Issuer** field fails the save with an error such as `invalid discovery uri derived from issuer '${ISSUER_URL}'`. For more information, see [`hybrid` mode]({{< link-hextra path="/documentation/setup/storage/#binary-hybrid" >}}).

   1. **Issuer**: `${ISSUER_URL}`, or in `hybrid` mode, your issuer URL
   2. **Client ID**: `${UI_CLIENT_ID}`, or in `hybrid` mode, your client ID
   3. **Client secret**: `${UI_CLIENT_SECRET}`, or in `hybrid` mode, your client secret
   4. **Redirect URI**: `${REDIRECT_URI}`, or in `hybrid` mode, your redirect URI
   5. **Additional scopes**: Click the `profile` and `email` suggestions.

   {{< reuse-image src="img/ui-settings-oidc.png" srcDark="img/ui-settings-oidc-dark.png" alt="UI OIDC settings drawer with the issuer URL from the ISSUER_URL environment variable" >}}

   {{< reuse-image src="img/ui-settings-oidc-client.png" srcDark="img/ui-settings-oidc-client-dark.png" alt="UI OIDC settings drawer scrolled to the client ID, client secret, and redirect URI environment variables and the profile and email scopes" >}}

5. Click **Save policy**. The save fails if agentgateway cannot fetch the OIDC discovery document from the issuer. In `file` storage mode, the save also fails if a referenced environment variable is not set.
6. Optional: Restrict access to users whose email address ends in `@example.com`.
   1. Click the **Authorization** card, and click **Add rule**.
   2. Keep **Allow** as the effect, and replace the example expression with `jwt.email.endsWith("@example.com")`.
   3. Click **Save policy**.
7. Open the UI at the gateway's address, such as [http://localhost:4001/ui/](http://localhost:4001/ui/). Instead of loading the UI, agentgateway shows a **Sign in** page. Click **Sign in with SSO** to log in with your OIDC provider. After you authenticate, you are returned to the UI.
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
3. Open [**Access** > **Authentication**](http://localhost:4001/ui/access/authentication) on the UI gateway.

4. Under `ui-gateway`, find **SSO** and click **Set up**.

   In `file` mode, use the following environment variable references to keep the secret out of the file. In [`hybrid` mode]({{< link-hextra path="/documentation/setup/storage/#binary-hybrid" >}}), enter the actual values. Agentgateway stores them in the database without expanding references. To keep the secret out of the database, follow the **Config file** tab instead.

   1. **Issuer**: `${ISSUER_URL}`. Then, click **Continue**.

      {{< reuse-image src="img/ui-sso-issuer.png" srcDark="img/ui-sso-issuer-dark.png" alt="SSO provider settings with the ISSUER_URL reference and discovery selected" >}}

   2. **Client ID**: `${UI_CLIENT_ID}`
   3. **Client secret**: `${UI_CLIENT_SECRET}`
   4. **Redirect URI**: `${REDIRECT_URI}`. Then, click **Continue**.

      {{< reuse-image src="img/ui-sso-client.png" srcDark="img/ui-sso-client-dark.png" alt="SSO client settings with the client ID, masked secret, and redirect URI" >}}

   5. **Additional scopes**: Click the `profile` and `email` suggestions.

      {{< reuse-image src="img/ui-sso-scopes.png" srcDark="img/ui-sso-scopes-dark.png" alt="SSO scopes with profile and email added" >}}

5. Click **Save policy**. The save fails if agentgateway cannot fetch the OIDC discovery document from the issuer. In `file` storage mode, the save also fails if a referenced environment variable is not set.
6. Require sign-in for the UI. Until you finish this step, the UI stays open to anyone who can reach the gateway.
   1. For **SSO**, find **Accepted by**, and select **UI**.

      {{< reuse-image src="img/ui-sso-accepted.png" srcDark="img/ui-sso-accepted-dark.png" alt="Authentication page with UI selected under Accepted by for SSO" >}}

   2. Click **Save**. In the **Require sign-in for the UI?** dialog, click **Save** again.

      {{< reuse-image src="img/ui-sso-confirm.png" srcDark="img/ui-sso-confirm-dark.png" alt="Confirmation dialog for requiring users to sign in to the UI" >}}

7. On the sign-in page that opens, click **Sign in with SSO**, and sign in with your OIDC provider. Verify that you return to the **Authentication** page.

   {{< reuse-image src="img/ui-sign-in.png" srcDark="img/ui-sign-in-dark.png" alt="Agentgateway sign-in page with the Sign in with SSO button" >}}

8. Optional: Restrict access to users whose email address ends in `@example.com`. The rule applies to you as soon as you save it, so make sure that it matches your own email address.
   1. Open **Settings** > **UI**, click the **Authorization** card, and click **Add rule**.
   2. Keep **Allow** as the effect, and replace the example expression with `jwt.email.endsWith("@example.com")`.

      {{< reuse-image src="img/ui-settings-authorization-email.png" srcDark="img/ui-settings-authorization-email-dark.png" alt="UI Authorization drawer with one allow rule for email addresses that end in @example.com" >}}

   3. Click **Save policy**.
9. Verify that the UI API rejects a request that has no session.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4001/api/runtime
   ```

   Example output:

   ```txt
   401
   ```

The UI saves these settings in two places. The SSO settings are in the `oidc` policy of the `ui-gateway`, and `ui.policies.requireAuthentication` lists `oidc`. The **Config file** tab sets `ui.policies.oidc` instead, which also requires sign-in. To use the same SSO client for LLM, MCP, or your routes, see [Shared sign-in]({{< link-hextra path="/documentation/configuration/security/authentication/shared-sign-in/" >}}).

<span id="recover-access"></span>

If you cannot sign in, first restrict network access to the UI gateway. The following steps disable the sign-in requirement.

* In `file` mode, remove `ui.policies.requireAuthentication` from your configuration file.
* In `hybrid` mode, run the following command on the agentgateway host.

  ```sh
  curl -X DELETE http://localhost:15000/api/config/resources/ui.policy/requireAuthentication
  ```

If an authorization rule blocks you after you sign in, remove `ui.policies.authorization` from your configuration file. In `hybrid` mode, run the following command.

```sh
curl -X DELETE http://localhost:15000/api/config/resources/ui.policy/authorization
```
{{% /version %}}
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/standalone/setup/ui/secure-config.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{% /version %}}
{{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
{{< reuse "agw-docs/standalone/setup/ui/secure-config.md" >}}
{{% /version %}}

## Helm {#secure-helm}

1. Save the details of the UI client that you created in your IdP as environment variables. The redirect URI must match the address that you expose the UI on, and it must be registered as a valid redirect URI in your IdP. If you plan to [expose the UI]({{< link-hextra path="/documentation/setup/ui/expose-ui/" >}}) on a hostname, use that hostname now so that you do not have to register a second redirect URI later.

   ```sh
   export ISSUER_URL=https://keycloak.example.com/realms/agentgateway
   export UI_CLIENT_ID=agentgateway-ui
   export UI_CLIENT_SECRET=<client-secret>
   export REDIRECT_URI=https://agentgateway.example.com/oauth/callback
   ```

2. Create a Secret that holds the session cookie encryption key and the OIDC client secret.

   After a user logs in, agentgateway keeps the session in a browser cookie that it encrypts with the session cookie encryption key. The key is a random value that you generate, not a value that your IdP gives you. Agentgateway requires an AES-256-GCM key, which is 32 random bytes that are encoded as 64 hexadecimal characters. Agentgateway refuses to start when an `oidc` policy is set and this key is missing or is not that length.

   ```sh
   kubectl create secret generic agentgateway-ui-secrets \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-literal=OIDC_COOKIE_SECRET="$(openssl rand -hex 32)" \
     --from-literal=UI_CLIENT_SECRET="${UI_CLIENT_SECRET}"
   ```

   > [!NOTE]
   > You choose the Secret's name, and you pass it to the chart in the `oidc.cookieSecretName` value in the next step. However, the key within the Secret must be named `OIDC_COOKIE_SECRET`, because the chart reads that exact key. The client secret key can have any name, as long as the `extraEnv` entry that you add in the next step refers to the same name. This example keeps both values in one Secret, but you can also keep them in separate Secrets. In that case, set `oidc.cookieSecretName` to the Secret that holds the cookie key, and point the `extraEnv` entry at the Secret that holds the client secret.

3. Add the OIDC policy to the `ui` section, point the chart at the Secret, and pass the client secret to the pod as an environment variable.

   {{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   {{< version include-if="1.6.x,1.7.x,1.8.x" >}}
   Set the chart value `oidc.enabled: true` to inject `OIDC_COOKIE_SECRET` from the named Secret. Setting only `oidc.cookieSecretName` does not inject the key, and agentgateway cannot start with an OIDC policy without it.
   {{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
   Set the chart value `oidc.enabled: true` to mount the `OIDC_COOKIE_SECRET` key of the named Secret as a file at `/var/run/secrets/agentgateway/oidc-cookie-key/key`. Setting only `oidc.cookieSecretName` does not mount the key, and agentgateway cannot start with an OIDC policy without a cookie key.
   {{< /version >}}
   {{< /version >}}

   The heredoc in this step is unquoted, so your shell substitutes the issuer, client ID, and redirect URI as it writes the file. The `\$UI_CLIENT_SECRET` reference is escaped, so it stays in the file as a literal `$UI_CLIENT_SECRET` that agentgateway resolves from the pod environment at startup. This way, the client secret stays in the Secret instead of the ConfigMap.

   ```yaml
   cat <<EOF > values.yaml
   config:
     gateways:
       default:
         port: 4000
       ui-gateway:
         port: 4001
     ui:
       gateways: [ui-gateway]
       policies:
         oidc:
           issuer: ${ISSUER_URL}
           clientId: ${UI_CLIENT_ID}
           clientSecret: \$UI_CLIENT_SECRET
           redirectURI: ${REDIRECT_URI}
           scopes:
           - profile
           - email
     routes:
     - matches:
       - path:
           pathPrefix: /
       backends:
       - host: httpbin.httpbin.svc.cluster.local:8000
   oidc:{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
     enabled: true{{< /version >}}
     cookieSecretName: agentgateway-ui-secrets
   extraEnv:
   - name: UI_CLIENT_SECRET
     valueFrom:
       secretKeyRef:
         name: agentgateway-ui-secrets
         key: UI_CLIENT_SECRET
   EOF
   ```

4. Upgrade the release with your values file.

   {{< reuse "agw-docs/standalone/helm-upgrade-command.md" >}}

5. Confirm that the pod is running.

   ```sh
   kubectl get pods -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -l app.kubernetes.io/name={{< reuse "agw-docs/standalone/helm-standalone-chart-name.md" >}}
   ```

6. Port-forward the UI port again, and confirm that an unauthenticated request is redirected to {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}your IdP{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}the sign-in page{{< /version >}}.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 4001:4001
   ```

   ```sh
   curl -s -o /dev/null -D- http://localhost:4001/ui | grep -i location
   ```

   Example output:

   {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
   ```txt
   location: https://keycloak.example.com/realms/agentgateway/protocol/openid-connect/auth?response_type=code&client_id=agentgateway-ui&...
   ```
   {{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
   ```txt
   location: /ui/login?returnTo=%2Fui
   ```
   {{< /version >}}

> [!IMPORTANT]
> Agentgateway fetches the OIDC discovery document at startup, so the issuer must be reachable from the pod. When the fetch fails, the pod does not start, and the logs report `failed to decode oidc discovery response from uri`. If the pod enters `CrashLoopBackOff` after you add the policy, check the issuer URL and any egress restrictions.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
## Choose what users can do {#access-model}

The policies in `ui.policies` decide what users can do after they log in, so you can match UI access to the teams in your IdP. Each request to a UI page or the UI API passes through the policies. By default, a user who logs in gets full access, which suits a small team of administrators. Full access includes saving configuration changes, managing all virtual keys, and editing `ui.policies`.

To give different users different access, choose one of the following options.

| Option | Effect |
| -- | -- |
| Authorization rules | Define your own roles from IdP claims, the request method, and the request path. For example, one group can save changes, and every other user can view. For more information, see [Set up an admin group](#admin-group). |
| `extAuthz` policy | Your own authorization service, such as OPA, decides each UI request with any per-user rules that you write. For more information, see {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[External authorization]({{< link-hextra path="/documentation/configuration/security/authorization/external-authz/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}[External authorization]({{< link-hextra path="/documentation/configuration/security/external-authz/" >}}){{< /version >}}. |
| `readOnly` storage mode | Every user can view the UI and all configuration changes go through your configuration file. For more information, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/#binary-readonly" >}}). |

### Set up an admin group {#admin-group}

Add `allow` rules to the `authorization` policy in `ui.policies` to let one group of users save changes while every other user can view. The following example gives members of the `agentgateway-admins` group full access. Before you add the rules, check that your IdP adds a `groups` claim to the ID token. Without the claim, the group rule does not match, and saves from the UI on the gateway return a `403` response. The claim name and the group names depend on your IdP configuration.

The example uses the following rules.

| Rule | Effect |
| -- | -- |
| `"agentgateway-admins" in jwt.groups` | Members of the group have full access, including saving changes. |
| `request.method == "GET"` | Every other user can open the UI pages and read the configuration, including any secrets that the configuration file stores inline, such as virtual keys, provider API keys, and OIDC client secrets. To hide secrets, narrow this rule to the paths that users need, or use an `extAuthz` policy. |
| `request.path.startsWith("/api/logs/") \|\| request.path == "/api/cel"` | Every other user can also search and stream request logs, view analytics, and use the Common Expression Language (CEL) playground. These pages query data with `POST` requests, so this rule includes them in view access. |

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
{{< tabs >}}
{{% tab name="UI" %}}
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
1. In a Helm installation, port-forward the admin port.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 15000:15000
   ```

2. Open the **Settings** > **UI** page on the admin interface, such as [http://localhost:15000/ui/settings/ui](http://localhost:15000/ui/settings/ui).
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
1. Make sure that you are a member of the admin group. The rules apply to you as soon as you save them, and only members can change them in the UI.

2. Open the **Settings** > **UI** page on the UI gateway, such as [http://localhost:4001/ui/settings/ui](http://localhost:4001/ui/settings/ui), and sign in. In a Helm installation that you did not expose yet, port-forward port `4001` first. The redirect URI in your OIDC policy must match the address that you open.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 4001:4001
   ```
{{% /version %}}

3. In the **UI access policies** section, click the **Authorization** card.
4. For each rule in the table, click **Add rule**, keep **Allow** as the effect, and enter the expression.
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}

   {{< reuse-image src="img/ui-settings-authorization-group.png" srcDark="img/ui-settings-authorization-group-dark.png" alt="UI Authorization drawer with three allow rules, for the agentgateway-admins group, GET requests, and the logs and CEL paths" >}}
{{% /version %}}
5. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/standalone/setup/ui/secure-admin-group-config.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{% /version %}}
{{% version include-if="1.6.x" %}}
{{< reuse "agw-docs/standalone/setup/ui/secure-admin-group-config.md" >}}
{{% /version %}}

#### Verify the rules

1. Log in to the UI on the gateway as a member of the `agentgateway-admins` group, and save a change to verify that the group rule matches. If the save returns a `403` response, check the name and values of the `groups` claim in your IdP, and update the rule.
2. Log in to the UI as a user outside the group, and verify that you can browse the UI. When you save a change, the gateway returns a `403` response, because only members of the group can save changes, including changes to `ui.policies`.{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} The UI shows a **Save failed** message.{{< /version >}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}

   {{< reuse-image src="img/ui-save-denied.png" srcDark="img/ui-save-denied-dark.png" alt="Client Setup settings with a Save failed message for a signed-in user who is not in the admin group" >}}
{{% /version %}}

## Choose how users are identified {#signed-in-user}

Agentgateway identifies the user of each request with the `agentgateway.user` attribute. Request logs, analytics, and [virtual key owners]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/#key-owners" >}}) record this value. By default, the value comes from the first of the following sources that has a value:

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
1. The `email` claim, then the `sub` claim, of a JWT or an OIDC session
2. The metadata of a virtual key, in this order: `agentgateway.dev/owner`, `user`, then `owner`
3. The username of a basic authentication request
4. The client identity of a mutual TLS (mTLS) connection, such as the workload identity or the common name of the client certificate
{{< /version >}}
{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
1. The metadata of a virtual key, in this order: `agentgateway.dev/owner`, `user`, `name`, then `owner`
2. The `sub` claim, then the `email` claim, of a JWT or an OIDC session
3. The username of a basic authentication request
4. The client identity of a mutual TLS (mTLS) connection, such as the workload identity or the common name of the client certificate
{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
You choose which value identifies your users. The default records the `email` claim, which is easy to read in logs and analytics. Many IdPs set the `sub` claim to a stable ID, such as the UUID `1ed4bac1-9a81-4867-a81f-04cfc58bf0b2` in Keycloak. To record that ID instead, set the user attribute to the following CEL expression.

Your expression replaces the whole default order, not only the JWT part. For example, if you set the attribute to `jwt.sub` alone, requests that use a virtual key no longer record a user. Key owners then stop appearing in request logs. The following expression keeps the default order and checks the `sub` claim before the `email` claim.

```txt
coalesce(jwt.sub, jwt.email, apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.owner, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)
```

> [!NOTE]
> To keep the order that earlier releases used, set the user attribute to the following expression. The expression checks the virtual key metadata, including the key `name`, before the JWT, and checks the `sub` claim before the `email` claim. Keys that users already created in the UI keep their `sub`-based owner. Request log history for each user splits where the recorded value changes from the `sub` claim to the `email` claim.
>
> ```txt
> coalesce(apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.name, apiKey.owner, jwt.sub, jwt.email, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)
> ```
{{< /version >}}
{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
You choose which value identifies your users. Many IdPs set the `sub` claim to a stable ID, such as the UUID `1ed4bac1-9a81-4867-a81f-04cfc58bf0b2` in Keycloak. To record email addresses instead, set the user attribute to the following CEL expression.

Your expression replaces the whole default order, not only the JWT part. For example, if you set the attribute to `jwt.email` alone, requests that use a virtual key no longer record a user. Key owners then stop appearing in request logs. The following expression keeps the default order and checks the `email` claim before the `sub` claim.

```txt
coalesce(apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.name, apiKey.owner, jwt.email, jwt.sub, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)
```
{{< /version >}}

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **Logs** page, and click **Settings**.
2. In the **Request log identity** section of the **Log settings** drawer, enter the expression in the **User attribute** field.
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}

   {{< reuse-image src="img/ui-log-settings-user.png" srcDark="img/ui-log-settings-user-dark.png" alt="Log settings drawer with a CEL expression in the User attribute field" >}}
{{% /version %}}
3. Click **Save settings**.
{{% /tab %}}
{{% tab name="Config file" %}}
Set the `standardAttributes.user` field in the `config` section of your configuration file to the expression. In a Helm installation, the field is `config.config.standardAttributes.user` in your values file, because the `config` value holds the whole configuration file.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
```yaml
config:
  standardAttributes:
    user: 'coalesce(jwt.sub, jwt.email, apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.owner, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)'
```
{{< /version >}}
{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
```yaml
config:
  standardAttributes:
    user: 'coalesce(apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.name, apiKey.owner, jwt.email, jwt.sub, basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)'
```
{{< /version >}}
{{% /tab %}}
{{< /tabs >}}

You can set the field to any CEL expression that returns a string. The account menu shows the user's name and email address from the `name` (or `preferred_username`) and `email` claims, so your expression changes the menu only when the token has neither. For an OIDC session, if your expression returns no value, agentgateway uses the `sub` claim instead, so the account menu and **Sign out** stay available.

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}

{{< reuse-image src="img/ui-account-menu.png" srcDark="img/ui-account-menu-dark.png" alt="Account menu with the name and email address of the signed-in user, and the Sign out button" >}}
{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
The user, group, and session values also appear on stdout and OTLP access log lines, and on trace spans, as `agentgateway.user`, `agentgateway.group`, and `agentgateway.session`. To keep them out of the logs that you ship elsewhere, see [Keep user identity out of shipped logs]({{< link-hextra path="/documentation/observability/access-logs/view/#identity-in-logs" >}}).
{{< /version >}}


#### Verify the changes
Open the `/api/runtime` endpoint in the browser where you are logged in to the UI, such as [http://localhost:4001/api/runtime](http://localhost:4001/api/runtime). The `subject` field of the `user` object shows the value that agentgateway records for your requests.

```json
"user": {
  "subject": "alice@example.com",
  "name": "Alice Admin",
  "email": "alice@example.com",
  "canLogout": true
}
```

{{< /version >}}

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
## Authenticate CLI access {#agctl}

To call the resource API of the UI from the command line, configure an [agctl connection profile]({{< link-hextra path="/documentation/operations/config-resources/#save-connection-profiles" >}}) with an exec credential plugin. The authentication policy of the API must accept the credential that the plugin returns, such as a JWT bearer token. A browser OIDC session does not authenticate CLI requests.

To verify the connection, run `agctl standalone --gateway <profile-name> get all`. Set the URL of the profile to the authenticated gateway, without `/ui` or `/api`. The admin address remains a separate access path without authentication, as described earlier on this page.
{{< /version >}}

## Next steps

* [Expose the UI]({{< link-hextra path="/documentation/setup/ui/expose-ui/" >}}) on your own HTTPS hostname, now that a login is required.
* [Choose where configuration is stored]({{< link-hextra path="/documentation/setup/storage/" >}}) so that the UI can save your changes.
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
* [See who owns each virtual key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/#key-owners" >}}) and how the owner affects request logs.
{{< /version >}}
