## Configure backend authentication

In the standalone binary, backend authentication is the `backendAuth` policy. Attach it to one backend, or to a route so that it covers every backend on that route.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: backend.example.com:443
    policies:
      backendAuth:
        key:
          value: $MY_API_KEY
```

| Where you set it | Field |
| -- | -- |
| One backend | `routes[].backends[].policies.backendAuth` |
| Every backend on a route | `routes[].policies.backendAuth` |
| The simplified MCP style | `mcp.policies.backendAuth` |
| One model in the simplified LLM style | `llm.models[].auth` |

> [!NOTE]
> The simplified LLM style is the one exception to the field name. A model sets `auth`, not `backendAuth`, and it takes the same settings. There is no `llm.policies.backendAuth`: that policy list covers requests on the way in, before a model is selected, so agentgateway rejects a `backendAuth` entry in it.

For how agentgateway resolves a policy that is set at more than one level, see [Attachment points]({{< link-hextra path="/documentation/configuration/policies/attachment/" >}}).

## Next

Each method has its own page.

| Method | Page |
| -- | -- |
| Static keys, passthrough, and extra credentials | [Static keys and passthrough]({{< link-hextra path="/documentation/configuration/security/backend-authn/key/" >}}) |
| AWS, Azure, Google Cloud, and GitHub Copilot | [Cloud provider credentials]({{< link-hextra path="/documentation/configuration/security/backend-authn/providers/" >}}) |
| Signed JWT | [Signed JWT]({{< link-hextra path="/documentation/configuration/security/backend-authn/jwt-sign/" >}}) |
| OAuth token exchange | [OAuth token exchange]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/" >}}) |
| Cross App Access | [Cross App Access]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/cross-app-access/" >}}) |{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| Workload authorization grant | [Workload authorization grant]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/workload-authorization-grant/" >}}) |{{< /version >}}

For the client side of authentication, see {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication]({{< link-hextra path="/documentation/configuration/security/jwt-authn/" >}}){{< /version >}}, {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[API Key authentication]({{< link-hextra path="/documentation/configuration/security/authentication/apikey-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[API Key authentication]({{< link-hextra path="/documentation/configuration/security/apikey-authn/" >}}){{< /version >}}, and {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[Basic authentication]({{< link-hextra path="/documentation/configuration/security/authentication/basic-authn/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[Basic authentication]({{< link-hextra path="/documentation/configuration/security/basic-authn/" >}}){{< /version >}}. To control which callers are allowed through, see {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[HTTP authorization]({{< link-hextra path="/documentation/configuration/security/authorization/http-authz/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[HTTP authorization]({{< link-hextra path="/documentation/configuration/security/http-authz/" >}}){{< /version >}} and {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[MCP authorization]({{< link-hextra path="/documentation/configuration/security/authorization/mcp-authz/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[MCP authorization]({{< link-hextra path="/documentation/configuration/security/mcp-authz/" >}}){{< /version >}}.

{{< reuse "agw-docs/pages/security/backend-authn-mode-differences.md" >}}
