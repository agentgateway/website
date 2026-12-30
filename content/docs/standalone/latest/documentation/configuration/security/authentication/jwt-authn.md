---
title: JWT authentication
weight: 40
description: Verify JWT tokens from incoming requests using JWKS and configured issuers.
aliases:
  - ../jwt-authn/
---

Attaches to: {{< badge content="Listener" path="/documentation/configuration/listeners/">}} {{< badge content="Route" path="/documentation/configuration/routes/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

{{< gloss "JWT (JSON Web Token)" >}}JWT tokens{{< /gloss >}} from incoming requests can be verified.

To accept JWTs on one feature and other credentials on another, see [Shared sign-in]({{< link-hextra path="/documentation/configuration/security/authentication/shared-sign-in/" >}}).

JWT authentication requires a few parameters:

* The **issuer** verifies that tokens come from the specified issuer (`iss`). Agentgateway rejects a token from another issuer, and it also rejects a token that has no `iss` claim.
* The **audiences** lists allowed audience values (`aud`). The token's `aud` claim must contain at least one of these values. Omit the field to accept any audience. An empty list also accepts any audience, and a non-empty list rejects a token that has no `aud` claim.
* The **jwks** defines the list of public keys to verify against. Set `jwks.file` for a local file or `jwks.url` to fetch the keys from a URL.

When a `jwtAuth` policy lists more than one entry under `providers`, agentgateway tries each provider whose `issuer` matches the token's `iss` claim and whose JWKS contains the token's `kid`, in the listed order. The first provider that validates the signature and claims accepts the token. As a result, multiple issuers can publish the same `kid` value, and several providers can share one issuer, such as providers with different `audiences`.

When a JWKS contains both usable and unusable keys, agentgateway uses the usable keys to validate tokens and skips the unusable keys. Skipped keys include keys that have a `use` value other than `sig`, because those keys are not published for signature verification. If a non-empty JWKS contains no usable keys, agentgateway rejects that JWKS.

If a token includes a not-before claim (`nbf`), agentgateway rejects the token when the `nbf` value is more than 60 seconds in the future. The `nbf` claim is optional by default. To require it, add `nbf` to `requiredClaims`.

> [!IMPORTANT]
> In version 1.4 and earlier, a configured issuer matched only when the `iss` claim was present, and a non-empty `audiences` list matched only when the `aud` claim was present. A token that omitted the claim passed. From version 1.5, each claim is required, so a token that omits it is rejected. Setting `requiredClaims: []` does not restore the earlier behavior, because it removes only the claim requirements that you add yourself, not the ones that the configured `issuer` and `audiences` imply. If a client sends tokens without an `aud` claim, remove the `audiences` field instead of emptying `requiredClaims`.

Additionally, authentication can run in three different modes:
* **Strict**: A valid token, issued by a configured issuer, must be present.
* **Optional** (default): If a token exists, validate it.  
  *Warning*: This allows requests without a JWT token!
* **Permissive**: Requests are never rejected. This is useful for usage of claims in later steps (authorization, logging, etc).  
  *Warning*: This allows requests without a JWT token!

After it validates a token, agentgateway removes the token from the location that it was read from, so that the backend does not receive the client's credential. Two settings change that.

* Set `preserveToken: true` on the `jwtAuth` policy to leave the validated token where it was found. Use this setting when another policy on the same route reads the token from the request, such as an [OAuth token exchange]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/" >}}) that takes it as the subject token. In an MCP route, this setting also lets `mcpAuthentication` validate the same token after `jwtAuth` validates the token.
* Set the `passthrough` [backend authentication]({{< link-hextra path="/documentation/configuration/security/backend-authn/" >}}) method to forward the validated token to one backend. Prefer this form when only the backend needs the token, because it does not expose the credential to every policy that runs later.

A token that the policy reads with a CEL `expression` location is the exception, as described in [Remove a token that a CEL expression reads](#expression-location).

You can configure JWT authentication in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `jwtAuth` policy as the **Simplified (LLM)** example in the **Config file** tab.

1. Save your JWKS to a file on the gateway host, such as `./manifests/jwt/pub-key`. The file must exist before you save the policy. Otherwise, the save fails with a `failed to load JWKS` error.
2. Create a configuration with an LLM model, but no JWT policy. You add the policy in the UI.
   ```yaml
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
   ```
3. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

4. Open [http://localhost:4000/ui/llm/policies](http://localhost:4000/ui/llm/policies) (**LLM** > **Policies**), and click **JWT auth**.
5. Select **Strict** for the **Validation mode**. The default mode, **Optional**, allows requests that have no token.
6. In the **Issuer and audiences** section, enter `agentgateway.dev` for the **Issuer** and `test.agentgateway.dev` for the **Audiences**. Click **Continue**.
7. In the **Signing keys** section, select **Local file** for the **JWKS source**. Then, enter `./manifests/jwt/pub-key` for the **JWKS file**. A relative path is resolved from the folder that agentgateway runs from.

   {{< reuse-image src="img/ui-llm-policy-jwt-auth.png" srcDark="img/ui-llm-policy-jwt-auth-dark.png" alt="JWT authentication drawer with a local JWKS file, the agentgateway.dev issuer, and the test.agentgateway.dev audience" >}}

8. Click **Save policy**.

To change which claims a token must have, expand **Advanced**, and select the **Required claims**. The default is `exp`.

The UI also writes an empty `jwtValidationOptions` field, which keeps the default required claims. The form supports one issuer. To configure more than one entry under `providers`, use the **Raw** icon (`<>`) in the drawer header or the **Config file** tab.

You can also add a JWT policy in **MCP** > **Policies**, or in the **Gateway policies** section of a gateway in **Traffic** > **Gateways**.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        # Relative to the folder the binary runs from, not the config file
        file: ./manifests/jwt/pub-key
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        # Relative to the folder the binary runs from, not the config file
        file: ./manifests/jwt/pub-key
  targets:
  - name: everything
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
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        # Relative to the folder the binary runs from, not the config file
        file: ./manifests/jwt/pub-key
routes:
- backends:
  - host: localhost:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

It is common to pair `jwtAuth` with `authorization`, using the `claims` from the verified JWT.
For example:

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the `authorization` policy from the **Simplified (LLM)** example in the **Config file** tab. First, add the `jwtAuth` policy with **JWT auth**. For the steps, see the **UI** tab that adds the `jwtAuth` policy on this page.

1. Open [http://localhost:4000/ui/llm/policies](http://localhost:4000/ui/llm/policies) (**LLM** > **Policies**), and click **Authorization**.
2. Click **Add rule**. Keep the **Allow** effect.
3. Replace the example expression with `request.path == "/admin" && jwt.groups.contains("admins")`.

   {{< reuse-image src="img/ui-llm-policy-jwt-authorization.png" srcDark="img/ui-llm-policy-jwt-authorization-dark.png" alt="Authorization policy drawer with one allow rule for the /admin path and the admins group" >}}

4. Click **Save policy**.

In **MCP** > **Policies**, add the same two policies. For the **Routing-based** example, add the **JWT auth** policy in the gateway's **Gateway policies** section. Then, add the **Authorization** policy in the **Route policies** section of a named route.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        file: ./manifests/jwt/pub-key
    authorization:
      rules:
      - allow: 'request.path == "/admin" && jwt.groups.contains("admins")'
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        file: ./manifests/jwt/pub-key
    authorization:
      rules:
      - allow: 'request.path == "/admin" && jwt.groups.contains("admins")'
  targets:
  - name: everything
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
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        file: ./manifests/jwt/pub-key
routes:
- policies:
    authorization:
      rules:
      - allow: 'request.path == "/admin" && jwt.groups.contains("admins")'
  backends:
  - host: localhost:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

## Fetch the keys from a URL {#jwks-url}

To use the key set that your identity provider publishes, set `jwks.url` instead of `jwks.file`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
    jwtAuth:
      mode: strict
      issuer: agentgateway.dev
      audiences: [test.agentgateway.dev]
      jwks:
        url: http://localhost:9000/.well-known/jwks.json
routes:
- backends:
  - host: localhost:8080
```

Review the following behavior of a JWKS URL.

* Agentgateway fetches the key set when the configuration loads. The request uses the URL as written, including the path and query string.
* Agentgateway fetches the key set again on a schedule. By default, the key set is refreshed every 15 minutes. A `Cache-Control: max-age` or `Expires` header in the JWKS response sets a different interval, with a minimum of 1 minute. If a refresh fails, agentgateway keeps the current keys and tries again after 15 seconds.
* If the URL cannot be fetched at startup, agentgateway does not start and logs `failed to load JWKS: fetch <url>`.
* A configuration reload that adds or changes a `jwks.url` value is rejected when the new URL cannot be fetched. The previous configuration keeps serving requests.

## Read the token from another location {#location}

By default, agentgateway reads the token from the `Authorization` header. The token is the part of the header value after the `Bearer ` prefix. After validating the token, agentgateway removes the whole `Authorization` header before forwarding the request, unless you set `preserveToken: true`. To read the token from another place, set the `location` field of the `jwtAuth` policy to exactly one of the following options.

| Option | Description |
| --- | --- |
| `header` | Read the token from the header that `name` sets. To remove a prefix from the header value, such as `Bearer `, set `prefix`. The prefix comparison is case-insensitive. If the header value does not start with the prefix, agentgateway treats the request as a request without a token. Without `prefix`, the whole header value is the token. |
| `queryParameter` | Read the token from the query parameter that `name` sets. |
| `cookie` | Read the token from the cookie that `name` sets. |
| `expression` | Read the token from the result of a CEL expression. Agentgateway does not remove a token that a CEL expression returns, as described in [Remove a token that a CEL expression reads](#expression-location). |

When you set `location`, agentgateway reads the token only from the configured location and ignores a token in the `Authorization` header. In `strict` mode, a request that sends the token only in the `Authorization` header is rejected with a `401` response. After validating the token, agentgateway removes the token from the configured location before forwarding the request, unless you set `preserveToken: true`. The following example reads the token from the `x-jwt-token` header.

```yaml
jwtAuth:
  mode: strict
  issuer: agentgateway.dev
  audiences: [test.agentgateway.dev]
  jwks:
    file: ./manifests/jwt/pub-key
  location:
    header:
      name: x-jwt-token
```

## Remove a token that a CEL expression reads {#expression-location}

If the `jwtAuth` policy reads the token with a CEL `expression` location, agentgateway does not remove the token, and the backend receives the token. To remove the token, read it from a `header` location, or remove the header with a request transformation. For an example, see [Credentials that a CEL expression reads]({{< link-hextra path="/documentation/configuration/security/backend-authn/#expression-location" >}}).
