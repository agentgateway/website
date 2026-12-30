---
title: Shared sign-in for the UI, LLM, and MCP
linkTitle: Shared sign-in
weight: 5
description: Set up SSO and API keys once on a gateway, then choose which of them the UI, LLM, MCP, and each route accept.
---

Attaches to: {{< badge content="Gateway" path="/documentation/configuration/gateways/">}} {{< badge content="Route" path="/documentation/configuration/routes/">}}

Set up sign-in methods once on a gateway. Then, choose which methods the UI, LLM, MCP, and each of your routes accept.

## About

Shared sign-in splits authentication into two parts.

1. **The gateway identifies the caller.** Authentication policies on the gateway check the credentials that a request carries. The policies run in a mode that does not reject requests that have no credentials.
2. **Each feature decides who gets in.** The `ui`, `llm`, and `mcp` sections and your routes list the credentials that they accept in the `requireAuthentication` policy. A request needs one of the listed credentials. Otherwise, the gateway returns a `401` response.

The following table shows each sign-in method. Use the mode in the table, so that one method does not block callers that use another.

| Sign-in method | Policy on the gateway | Mode | Value in `requireAuthentication` |
| -- | -- | -- | -- |
| Single sign-on (SSO) | `oidc` | `credentials: passive` | `oidc` |
| API keys | `apiKey` | `mode: permissive` | `apiKey` |
| JWT | `jwtAuth` | `mode: permissive` | `jwtAuth` |
| MCP client sign-in | `mcpAuthentication`, in `mcp.policies` instead of on the gateway | `mode: permissive` | `jwtAuth` |
| Basic auth | `basicAuth` | `mode: optional` | `basicAuth` |

A passive `oidc` policy accepts a browser session or a bearer JWT from the same identity provider. Both count as `oidc`, not as `jwtAuth`.

### Shared API keys {#shared-keys}

The keys in the top-level `apiKeys` section work with every `apiKey` policy in the configuration. The section only defines keys. It does not turn on authentication.

These keys are the same ones that you create in the UI in **Access** > **API Keys**. To limit a key to LLM requests instead, list the key in `llm.policies.apiKey.keys`.

### When to use shared sign-in {#when-to-use}

Shared sign-in helps most when more than one feature needs authentication. For a single feature, a policy on that feature is simpler.

| Your setup | Use |
| -- | -- |
| Several features share a gateway, an identity provider, or a set of API keys. | Shared sign-in |
| A feature or route accepts more than one kind of credential. | Shared sign-in |
| One feature or route needs one sign-in method. | A policy on that section, such as `llm.policies.apiKey` or `ui.policies.oidc`. See the guide for that method, such as [API keys]({{< link-hextra path="/documentation/configuration/security/authentication/apikey-authn/" >}}). |
| Browsers must go straight to your identity provider when they open your app. | An [`oidc` policy on the route]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/" >}}). With shared sign-in, only the built-in UI redirects browsers to a sign-in page. |

Use one approach for each method on a gateway. The gateway removes a credential after it accepts the credential. A second policy for the same method in `llm.policies` or `ui.policies` then finds no credential. For example, `llm.policies.apiKey` with `mode: strict` rejects a shared key that the gateway already accepted.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Create a client for agentgateway in your identity provider, and register `http://localhost:4000/oauth/callback` as a redirect URI. For provider-specific steps, see the [identity provider integrations]({{< link-hextra path="/integrations/auth/" >}}).
3. Get an OpenAI API key, or change the example to use another [LLM provider]({{< link-hextra path="/integrations/llm/providers/" >}}).

## Set up SSO for the UI and API keys for LLM {#set-up}

In this example, one gateway serves the UI and LLM requests on port 4000. People sign in to the UI with SSO, and apps call LLMs with an API key.

1. Save the values that the configuration refers to as environment variables. The `OIDC_COOKIE_SECRET` key encrypts session cookies. Agentgateway does not load an `oidc` policy without it. For more information, see [OIDC configuration]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/#configuration" >}}).

   ```sh
   export OIDC_COOKIE_SECRET="$(openssl rand -hex 32)"
   export ISSUER_URL=https://keycloak.example.com/realms/agentgateway
   export CLIENT_ID=agentgateway
   export CLIENT_SECRET=<client-secret>
   export OPENAI_API_KEY=<openai-api-key>
   ```

2. Set up the sign-in methods, and choose what accepts them.

   {{< tabs >}}
   {{% tab name="UI" %}}
   1. Create a configuration that serves the UI and an LLM model on the `default` gateway. Do not add authentication yet.

      ```yaml
      cat <<'EOF' > config.yaml
      # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
      gateways:
        default:
          port: 4000
      ui: {}
      llm:
        models:
        - name: "*"
          provider: openAI
          params:
            apiKey: "$OPENAI_API_KEY"
      EOF
      ```

   2. Start agentgateway. {{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}

      ```sh
      ADMIN_UI_ENABLED=true agentgateway -f config.yaml
      ```

   3. Open [**Access** > **API Keys**](http://localhost:15000/ui/access/api-keys), and click **New key**.
      1. Enter `alice` for the **Name**.
      2. From the **Key value** dropdown, select **Use custom key**, and enter `sk-alice-4f9c2a`.
      3. Click **Save key**. In the **Copy your new API key** dialog, click **Done**.

   4. Open [**Access** > **Authentication**](http://localhost:15000/ui/access/authentication). For **SSO**, click **Set up**, and enter the following values. For screenshots of each step, see [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/#secure-binary-docker" >}}).
      1. **Issuer**: `${ISSUER_URL}`. Then, click **Continue**.
      2. **Client ID**: `${CLIENT_ID}`
      3. **Client secret**: `${CLIENT_SECRET}`
      4. **Redirect URI**: `http://localhost:4000/oauth/callback`. Then, click **Continue**.
      5. **Additional scopes**: Click the `profile` and `email` suggestions.
      6. Click **Save policy**.

   5. For **API keys**, click **Set up**. In the drawer, click **Save policy**.
   6. Choose what accepts each method. Until you finish this step, the UI and LLM accept requests that have no credentials.
      1. For **SSO**, find **Accepted by**, and select **UI**.
      2. For **API keys**, find **Accepted by**, and select **LLM**.

         {{< reuse-image src="img/ui-auth-accepted-by.png" srcDark="img/ui-auth-accepted-by-dark.png" alt="Authentication page with UI selected under Accepted by for SSO and LLM selected for API keys" >}}

      3. Click **Save**. In the **Require sign-in for the UI?** dialog, click **Save** again. The **Access summary** shows **Needs API keys** for LLM and **Needs SSO** for the UI.
   {{% /tab %}}
   {{% tab name="Config file" %}}
   1. Create the configuration.

      ```yaml
      cat <<'EOF' > config.yaml
      # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
      apiKeys:
      - key: sk-alice-4f9c2a
        metadata:
          name: alice
      gateways:
        default:
          port: 4000
          oidc:
            issuer: ${ISSUER_URL}
            clientId: ${CLIENT_ID}
            clientSecret: ${CLIENT_SECRET}
            redirectURI: http://localhost:4000/oauth/callback
            scopes:
            - profile
            - email
            credentials: passive
          apiKey:
            mode: permissive
      ui:
        policies:
          requireAuthentication: [oidc]
      llm:
        policies:
          requireAuthentication: [apiKey]
        models:
        - name: "*"
          provider: openAI
          params:
            apiKey: "$OPENAI_API_KEY"
      EOF
      ```

      | Field | Description |
      | -- | -- |
      | `apiKeys` | Keys that every `apiKey` policy accepts. To keep raw keys out of the file, use [`keyHash`]({{< link-hextra path="/documentation/configuration/security/authentication/apikey-authn/#key-hash" >}}) instead of `key`. |
      | `gateways.default.oidc` | The SSO client. Set the policy directly on the gateway, not under a `policies` field. If the UI accepts `oidc`, omit `login` and `logout`, because the UI manages both paths. |
      | `gateways.default.oidc.credentials` | Set to `passive`, so that the policy identifies callers but never rejects or redirects them. |
      | `gateways.default.apiKey.mode` | Set to `permissive`. A `strict` policy blocks the UI sign-in page, and an `optional` policy rejects every request that has an unrecognized bearer token, even on public routes. |
      | `ui.policies.requireAuthentication` | Credentials that open the UI. If the list includes `oidc`, every gateway that serves the UI needs an `oidc` policy, and you cannot set `ui.basePath`. |
      | `llm.policies.requireAuthentication` | Credentials that LLM requests need. |

   2. Start agentgateway.

      ```sh
      agentgateway -f config.yaml
      ```
   {{% /tab %}}
   {{< /tabs >}}

3. Send an LLM request without a key. Verify that the gateway rejects the request.

   ```sh
   curl -s -w "\n%{http_code}\n" http://localhost:4000/v1/chat/completions \
     -H "Content-Type: application/json" \
     -d '{"model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}", "messages": [{"role": "user", "content": "Hello!"}]}'
   ```

   Example output:

   ```txt
   authentication failed
   401
   ```

4. Send the request again with Alice's key. Verify that the request succeeds.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/v1/chat/completions \
     -H "Authorization: Bearer sk-alice-4f9c2a" \
     -H "Content-Type: application/json" \
     -d '{"model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}", "messages": [{"role": "user", "content": "Hello!"}]}'
   ```

   Example output:

   ```txt
   200
   ```

5. Verify that Alice's key does not open the UI API.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/api/runtime \
     -H "Authorization: Bearer sk-alice-4f9c2a"
   ```

   Example output:

   ```txt
   401
   ```

6. Open the [UI on the gateway](http://localhost:4000/ui/). Click **Sign in with SSO**, and sign in with your identity provider. Verify that you return to the UI.

## Check for open routes {#open-routes}

The gateway policies in the previous section never reject a request on their own, so check each feature and route before you expose the gateway.

> [!WARNING]
> Behind a gateway that only identifies callers, a route, `llm`, `mcp`, or `ui` section is open to anyone if `requireAuthentication` is missing or empty.

The following cases are easy to miss.

| Configuration | Result |
| -- | -- |
| `requireAuthentication` is missing or `[]`. | Anyone can send requests. The gateway also forwards an `Authorization` header that it does not recognize to your backend. |
| `apiKeys` is set, but nothing requires `apiKey`. | Anyone can send requests, with or without a key. |
| `requireAuthentication` lists a method that is not set up. | The UI does not load with `oidc`. For other cases, every request gets a `401` response, even with a valid credential. |
| `ui.policies.requireAuthentication` includes `apiKey`, or `ui.policies.apiKey` is set. | Every shared key opens the UI and its configuration API. Anyone who has a key for LLM requests can then change your gateway. To limit access, add [authorization rules]({{< link-hextra path="/documentation/setup/ui/secure-ui/#access-model" >}}). |

In the UI, the **Access summary** in **Access** > **Authentication** shows **No sign-in required** for each open feature. The summary does not include your routes.

## Set up MCP and your own routes {#mcp-routes}

The `mcp` section and routes use the same policy. Add the following example to the end of the configuration file from [Set up SSO for the UI and API keys for LLM](#set-up).

```yaml
mcp:
  policies:
    requireAuthentication: [jwtAuth, apiKey]
    mcpAuthentication:
      mode: permissive
      issuer: ${ISSUER_URL}
      audiences: [http://localhost:4000/mcp]
      jwks:
        url: ${ISSUER_URL}/protocol/openid-connect/certs
      resourceMetadata:
        resource: http://localhost:4000/mcp
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
routes:
- name: reports
  matches:
  - path:
      pathPrefix: /reports
  policies:
    requireAuthentication: [oidc, apiKey]
  backends:
  - host: localhost:8080
- name: health
  matches:
  - path:
      pathPrefix: /health
  policies:
    requireAuthentication: []
  backends:
  - host: localhost:8080
```

* **MCP**: MCP clients sign in through your identity provider, and scripts use an API key. Without a credential, the `401` response points MCP clients to the sign-in metadata. For the `mcpAuthentication` fields, see [MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn/" >}}).
* **`/reports`**: The route accepts an SSO session or an API key. A browser that has no session gets a `401` response, not a redirect. Because the UI is on the same gateway, link users to `/api/auth/login?returnTo=/reports` to sign in. If the UI does not use SSO on the gateway, set `login.path` in the `oidc` policy, and link to that path instead.
* **`/health`**: The empty list keeps the route public, and shows that this choice is deliberate.

You can set `requireAuthentication` on routes, but not on a policy that targets a backend.

## Accept tokens for other clients {#bearer-audiences}

A passive `oidc` policy also accepts bearer JWTs. By default, the `aud` claim of the token must include the `clientId`. To accept tokens that your identity provider issues for other clients, such as a CLI, set `bearer.audiences`.

```yaml
gateways:
  default:
    port: 4000
    oidc:
      issuer: ${ISSUER_URL}
      clientId: ${CLIENT_ID}
      clientSecret: ${CLIENT_SECRET}
      redirectURI: http://localhost:4000/oauth/callback
      credentials: passive
      bearer:
        audiences:
        - agentgateway
        - agentgateway-cli
```

The list replaces the default. To keep accepting tokens for the `clientId`, include that value in the list. Browser sessions do not change.

## Next steps

* [Choose what users can do in the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/#access-model" >}}) after they sign in.
* [Add budgets and model limits to API keys]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}).
