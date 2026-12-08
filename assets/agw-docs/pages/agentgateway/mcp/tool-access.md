Control access or route traffic based on verified claims in a JSON web token (JWT).

## About tool access

In this guide, you learn how to apply CEL-based RBAC rules to your MCP server backend to control access to MCP tools.

The following diagram shows the components that are involved when performing JWT validation and MCP tool authorization with MCP servers: 

```mermaid
sequenceDiagram
    autonumber
    Client->>+Agentgateway: Send request with JWT
    Agentgateway->>Agentgateway: Validate JWT token
    Agentgateway->>Agentgateway: Authorize access to MCP server
    Agentgateway->>+MCP: Forward request
    MCP-->>-Agentgateway: Return all tools
    Agentgateway->>Agentgateway: Filter tools
    Agentgateway-->>-Client: Show authorized tools
```

1. The MCP client, such as the MCP inspector tool, sends a request to the agentgateway proxy with the JWT token in the `Authorization` header. 
2. The agentgateway proxy validates the JWT with the JWKS server that you define in the {{< reuse "agw-docs/snippets/policy.md" >}} resource. This policy is applied to the agentgateway proxy. 
3. If the {{< reuse "agw-docs/snippets/policy.md" >}} further defines RBAC rules, such as to only grant access for JWT tokens with certain claims, agentgateway validates these claims and either grants or denies access. 
4. If successfully validated and authorized, the agentgateway proxy forwards the request to the MCP backend. 
5. The MCP server returns all of its tools to the agentgateway proxy.
6. The agentgateway proxy authorizes access to the tools. By default, all tool access is allowed. To limit tool access, you create another {{< reuse "agw-docs/snippets/policy.md" >}} with a CEL expression that must be matched to view a specific tool. The proxy filters the tools in the list response and rejects calls to tools that the client is not authorized to use.
7. The client sees only the authorized tools.

The following sample CEL expressions show how to limit tool access:
* `'mcp.tool.name == "add_issue_comment"'`: Users can only view the `add_issue_comment` tool. All other tools are hidden.
* `'jwt.sub == "alice"'`: Only JWT tokens with a `sub=alice` claim can access tools. Because no CEL expression is provided for the type of tool, the JWT token with this claim can see all the tools that are exposed on the MCP server.
* `'jwt.sub == "alice" && mcp.tool.name == "add_issue_comment"'`: JWT tokens with the `sub=alice` claim can access the `add_issue_comment` tool. Access to all other tools is denied. 

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
> [!NOTE]
> MCP authorization filters tool lists after each target responds. Agentgateway still contacts targets whose tools are all hidden. Use a [target condition]({{< link-hextra path="/documentation/mcp/virtual/#target-conditions" >}}) to exclude a target before contacting it. See [About MCP guardrails]({{< link-hextra path="/documentation/mcp/guardrails/about" >}}) to compare the options.
{{< /version >}}

## Before you begin

1. Set up an [agentgateway proxy]({{< link-hextra path="/documentation/setup" >}}).
2. Follow the steps to connect to the [remote GitHub MCP server via HTTPS]({{< link-hextra path="/documentation/mcp/https/" >}}). 

## View MCP tools

1. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with your JWT validation rules and apply it to the agentgateway proxy that you created before you began. To learn more about how JWT validation works in the agentgateway proxy and the details of this policy, see the [secure access to an MCP server]({{< link-hextra path="/documentation/mcp/mcp-access/" >}}) guide.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: jwt
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: agentgateway-proxy
     traffic:
       jwtAuthentication:
         mode: Strict
         providers:
           - issuer: solo.io
             jwks:
               inline: '{"keys":[{"use":"sig","kty":"RSA","kid":"5891645032159894383","n":"5Zb1l_vtAp7DhKPNbY5qLzHIxDEIm3lpFYhBTiZyGBcnre8Y8RtNAnHpVPKdWohqhbihbVdb6U7m1E0VhLq7CS7k2Ng1LcQtVN3ekaNyk09NHuhl9LCgqXT4pATt6fYTKtZ__tEw4XKt3QqVcw7hV0YaNVC5xXGYVBh5_2-K5aW9u2LQ7FSax0jPhWdoUB3KbOQfWNOA3RwOqYn4gmc9wVToVLv6bXCVhIYWKnAVcX89C00eM7uBHENvOydD14-ZnLb4pzz2VGbU6U65odpw_i4r_mWXvoUgwogXAXp80TsYwMzLHcFo4GVDNkaH0hjuLJCeISPfYtbUJK6fFaZGBw","e":"AQAB","x5c":["MIIC3jCCAcagAwIBAgIBJTANBgkqhkiG9w0BAQsFADAXMRUwEwYDVQQKEwxrZ2F0ZXdheS5kZXYwHhcNMjUxMjE4MTkzNDQyWhcNMjUxMjE4MjEzNDQyWjAXMRUwEwYDVQQKEwxrZ2F0ZXdheS5kZXYwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDllvWX++0CnsOEo81tjmovMcjEMQibeWkViEFOJnIYFyet7xjxG00CcelU8p1aiGqFuKFtV1vpTubUTRWEursJLuTY2DUtxC1U3d6Ro3KTT00e6GX0sKCpdPikBO3p9hMq1n/+0TDhcq3dCpVzDuFXRho1ULnFcZhUGHn/b4rlpb27YtDsVJrHSM+FZ2hQHcps5B9Y04DdHA6pifiCZz3BVOhUu/ptcJWEhhYqcBVxfz0LTR4zu4EcQ287J0PXj5mctvinPPZUZtTpTrmh2nD+Liv+ZZe+hSDCiBcBenzROxjAzMsdwWjgZUM2RofSGO4skJ4hI99i1tQkrp8VpkYHAgMBAAGjNTAzMA4GA1UdDwEB/wQEAwIFoDATBgNVHSUEDDAKBggrBgEFBQcDATAMBgNVHRMBAf8EAjAAMA0GCSqGSIb3DQEBCwUAA4IBAQBeA8lKrnfRjo18RkLBqVKuO441nZLFGKrJwpJu+G5cVOJ06txKsZEXE3qu2Yh9abeOJkC+SsWMELWHYNJlip4JGE0Oby7chol+ahrwBILUixBG/qvhwJG6YntoDZi0wbNFqQiQ6FZt89awcs2pdxL5thYR/Pqx4QXN8oKd4DNkcX5vWdz9P6nstLUmrEBV4EFs7fY0L/n3ssDvyZ3xfpM1Q/CQFz4OqB4U20+Qt6x7eap6qhTSBZt8rZWIiy57BsSww12gLYYU1x+Klg1AdPsVrcuvVdiZM1ru232Ihip0rYH7Mf7vcN+HLUrjpXvMoeyWRwbB61GPsXz+BTksqoql"]}]}'
   EOF
   ```

2. Save the JWT tokens for the users Alice and Bob. You can optionally create other JWT tokens by using the [JWT generator tool](https://github.com/solo-io/solo-cop/blob/main/tools/jwt-generator/README.md). Note that to use JWTs with agentgateway proxies, make sure that the JWTs return Key ID (`kid`) and expiration date (`exp`) values in the JWT header.
   
   1. Save the JWT token for Alice. Alice works in the `dev` team.  
      ```sh
      export ALICE_JWT="eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYWxpY2UiLCJleHAiOjIwNzM2NzA0ODIsIm5iZiI6MTc2NjA4NjQ4MiwiaWF0IjoxNzY2MDg2NDgyfQ.C-KYZsfWwlwRw4cKHXWmjN5bwWD80P0CVYP6-mT5sX6BH3AR1xNrOApPF9X0plwVD4_AsWzVo435j1AmgBzPwIjhHPKtxXycaKEwSEHYFesyi-XCEJtaQZZVcjOJOs-12L2ZJeM_csk9EqKKSx0oj3jj6BciqBnLn6_hK9sEtoGenEVWEdOpkjRQBxk1m-rVZNY2IvxXMuj9C7jGXv_Sn3cU5w6arXWUsdoQtYTl5tmuF15nkD3DnQfLjDyz59FTKXUR_QkhXV81amejrDSTroJ42_RLC9ABXqdMORCe-Hus-f1utLURfAYGvmnEVeYJO8BFhedTR6lFLnVS0u2Fpw"
      ```
      
   2. Save the JWT token for Bob. Bob works in the `ops` team. 
      
      ```sh
      export BOB_JWT="eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYm9iIiwiZXhwIjoyMDczNjcwNDgyLCJuYmYiOjE3NjYwODY0ODIsImlhdCI6MTc2NjA4NjQ4Mn0.ZHAw7nbANhnYvBBknN9_ORCQZ934Vv_vAelx8odC3bsC5Yesif7ZSsnEp9zFjGG6wBvvV3LrtuBuWx9mTYUZS6rwWUKsvDXyheZXYRmXndOqpY0gcJJaulGGqXncQDkmqDA7ZeJLG1s0a6shMXRs6BbV370mYpu8-1dZdtikyVL3pC27QNei35JhfqdYuMw1fMptTVzypx437l9j2htxqtIVgdWUc1iKD9kNKpkJ5O6SNbi6xm267jZ3V_Ns75p_UjLq7krQIUl1W0mB0ywzosFkrRcyXsBsljXec468hgHEARW2lec8FEe-i6uqRuVkFD-AeXMfPhXzqdwysjG_og"
      ``` 

3. Send a request to the MCP server. Provide the JWT token for Alice in your request.
   {{< tabs >}}
   {{% tab name="CLI" %}}
   Send the request with the MCP Inspector CLI. {{< reuse "agw-docs/snippets/mcp-inspector-node.md" >}}
   ```sh
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp-github \
   --transport http \
   --method tools/call \
   --tool-name get_me \
   --header "Authorization: Bearer $ALICE_JWT"
   ```

   Verify that the connection succeeds and that you can successfully access the `get_me` tool. 
   ```console
   {
     "content": [
       {
         "type": "text",
         "text": "{\"login\":\"MyUser\",\"id\":11234567,\"profile_url\":\"https://github.com/MyUser\",\"avatar_url\":\"https://avatars.githubusercontent.com/u/11234567?v=4\",\"details\":{\"name\":\"My User\",\"company\":\"Solo.io\",\"public_repos\":11,\"public_gists\":1,\"followers\":1,\"following\":0,\"created_at\":\"2016-03-07T18:33:49Z\",\"updated_at\":\"2025-12-08T19:38:04Z\"}}"
       }
     ]
   }
   ```
   {{% /tab %}}
   {{% tab name="UI" %}}
   1. In the MCP Inspector, add your agentgateway address as a server. If you already added it, skip to the next step.
      1. Click **Add Servers** > **+ Add manually**.
      2. Enter the following details, and click **Add**.
         * **Server ID**: Enter a name for the server, such as `agentgateway`.
         * **Transport**: Select `streamable-http`.
         * **URL**: Enter the agentgateway address, port, and the `/mcp-github` path, such as `http://localhost:8080/mcp-github`.
   2. On the `agentgateway` server card, click **Settings**. Expand **Custom Headers**, and click **+ Add Header**. If the card already has an `Authorization` header, update its value instead.
      * **Header name**: Enter `Authorization`. 
      * **Header value**: Enter `Bearer` and the JWT token for Alice, separated by a space.
        ```sh
        Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYWxpY2UiLCJleHAiOjIwNzM2NzA0ODIsIm5iZiI6MTc2NjA4NjQ4MiwiaWF0IjoxNzY2MDg2NDgyfQ.C-KYZsfWwlwRw4cKHXWmjN5bwWD80P0CVYP6-mT5sX6BH3AR1xNrOApPF9X0plwVD4_AsWzVo435j1AmgBzPwIjhHPKtxXycaKEwSEHYFesyi-XCEJtaQZZVcjOJOs-12L2ZJeM_csk9EqKKSx0oj3jj6BciqBnLn6_hK9sEtoGenEVWEdOpkjRQBxk1m-rVZNY2IvxXMuj9C7jGXv_Sn3cU5w6arXWUsdoQtYTl5tmuF15nkD3DnQfLjDyz59FTKXUR_QkhXV81amejrDSTroJ42_RLC9ABXqdMORCe-Hus-f1utLURfAYGvmnEVeYJO8BFhedTR6lFLnVS0u2Fpw
        ```
   3. Close the **Server Settings** window. On the `agentgateway` server card, click the toggle to connect.

   4. Verify that the card shows **Connected**, because a valid token was provided in an `Authorization` header to your agentgateway proxy.
      {{< reuse-image-light src="img/mcp-github-success.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-success-dark.png" >}}

   {{% /tab %}}
   {{< /tabs >}}
   

## Limit tool access

1. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with your RBAC rules for the MCP tools. In the following example, you only want to allow access to the `get_me` tool if the JWT has a `sub` of `alice`. 
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: jwt-rbac
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
       - group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         name: github-mcp-backend
     backend:
       mcp:
         authorization:
           action: Allow
           policy:
             # Any of these conditions will allow access (OR logic)
             matchExpressions:
               - 'jwt.sub == "alice" && mcp.tool.name == "get_me"'
   EOF
   ```
   
2. Try to access tools on the MCP server. 
   {{< tabs >}}
   {{% tab name="CLI" %}}
   1. Try to access the `get_me` tool with Alice's JWT token. Verify that the request succeeds and you can access the tool. 
      ```sh
      npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
      --cli http://localhost:8080/mcp-github \
      --transport http \
      --method tools/call \
      --tool-name get_me \
      --header "Authorization: Bearer $ALICE_JWT"
      ```

      Example output: 
      ```console
      {
         "content": [
          {
            "type": "text",
            "text": "{\"login\":\"MyUser\",\"id\":11234567,\"profile_url\":\"https://github.com/MyUser\",\"avatar_url\":\"https://avatars.githubusercontent.com/u/11234567?v=4\",\"details\":{\"name\":\"My User\",\"company\":\"Solo.io\",\"public_repos\":11,\"public_gists\":1,\"followers\":1,\"following\":0,\"created_at\":\"2016-03-07T18:33:49Z\",\"updated_at\":\"2025-12-08T19:38:04Z\"}}"
          }
        ]
      }
      ```
   2. Try to access a different tool, such as `search_repositories`. Verify that the request fails, because this tool is not allowed in your {{< reuse "agw-docs/snippets/policy.md" >}}. 
      ```sh
      npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
      --cli http://localhost:8080/mcp-github \
      --transport http \
      --method tools/call \
      --tool-name search_repositories \
      --header "Authorization: Bearer $ALICE_JWT" \
      --tool-arg query="user:facebook"
      ```

      Example output: 
      ```console
      {"error":{"code":"tool_not_found","message":"Tool 'search_repositories' not found on server."}}
      ```

      The command exits with code `5`. The MCP Inspector lists the tools before it calls one, and agentgateway removes the tools that the policy denies from the `tools/list` response. So the Inspector reports the denied tool as not found and does not send the `tools/call` request.
   
   3. Try to access the `get_me` tool with Bob's JWT token. Verify that the request fails, because the token does not have the `sub=alice` claim. 
      ```sh
      npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
      --cli http://localhost:8080/mcp-github \
      --transport http \
      --method tools/call \
      --tool-name get_me \
      --header "Authorization: Bearer $BOB_JWT"
      ```

      Example output: 
      ```console
      {"error":{"code":"tool_not_found","message":"Tool 'get_me' not found on server."}}
      ```

      The command exits with code `5`. Because Bob's JWT token does not have the `sub=alice` claim, agentgateway removes the `get_me` tool from the `tools/list` response.
   {{% /tab %}}
   {{% tab name="UI" %}}
   1. Go to the MCP Inspector. On the `agentgateway` server card, click the toggle to disconnect, and then click it again to reconnect with Alice's token. From the menu bar, click **Tools**. Verify that you can now only see the `get_me` tool that you authorized in your {{< reuse "agw-docs/snippets/policy.md" >}}. 
   
      {{< reuse-image-light src="img/mcp-github-tool.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-tool-dark.png" >}}

   2. From the menu bar, click **Servers**. On the `agentgateway` server card, click the toggle to disconnect. Then, click **Settings**, expand **Custom Headers**, and replace the `Authorization` header value with `Bearer` and the JWT token for Bob, separated by a space.
      ```sh
      Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYm9iIiwiZXhwIjoyMDczNjcwNDgyLCJuYmYiOjE3NjYwODY0ODIsImlhdCI6MTc2NjA4NjQ4Mn0.ZHAw7nbANhnYvBBknN9_ORCQZ934Vv_vAelx8odC3bsC5Yesif7ZSsnEp9zFjGG6wBvvV3LrtuBuWx9mTYUZS6rwWUKsvDXyheZXYRmXndOqpY0gcJJaulGGqXncQDkmqDA7ZeJLG1s0a6shMXRs6BbV370mYpu8-1dZdtikyVL3pC27QNei35JhfqdYuMw1fMptTVzypx437l9j2htxqtIVgdWUc1iKD9kNKpkJ5O6SNbi6xm267jZ3V_Ns75p_UjLq7krQIUl1W0mB0ywzosFkrRcyXsBsljXec468hgHEARW2lec8FEe-i6uqRuVkFD-AeXMfPhXzqdwysjG_og
      ``` 
  
   3. Close the **Server Settings** window, and click the toggle to connect. From the menu bar, click **Tools**. 

      Verify that you cannot see any tools. Bob's JWT token does not contain the `sub=alice` claim that is required to access the `get_me` tool. Because no other matching condition is found in the RBAC rules that you defined in the {{< reuse "agw-docs/snippets/policy.md" >}}, access to all tools is denied.  
   
      {{< reuse-image-light src="img/mcp-github-no-tool.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-no-tool-dark.png" >}}

   {{% /tab %}}
   {{< /tabs >}}

## Control access to prompts and resources {#prompts-resources}

MCP authorization rules also apply to the prompts and resources of an MCP server. In your CEL expressions, use the following variables.

| Variable | Description |
| -------- | ----------- |
| `mcp.prompt.name` | The name of the prompt, as the MCP server names it. The name does not include the target-name prefix. |
| `mcp.prompt.target` | The name of the target that serves the prompt. |
| `mcp.resource.name` | The URI of the resource, such as `demo://resource/static/document/architecture.md`. |
| `mcp.resource.target` | The name of the target that serves the resource. |

The proxy removes the prompts and resources that the rules deny from `prompts/list` and `resources/list` responses. A `prompts/get` or `resources/read` request for a denied item fails with the JSON-RPC error code `-32602`.

The proxy checks each tool, prompt, and resource on its own. A rule that reads `mcp.tool` never matches a prompt or a resource. With `Allow` rules, the proxy denies every item that no rule allows. For example, the `jwt-rbac` policy in [Limit tool access](#limit-tool-access) allows only the `get_me` tool. The policy also hides every prompt and resource of the MCP server.

For a `selector` target, the target name is the generated name of the selected Service port, such as `mcp-server-everything-3001`. The `name` of the target entry is not the target name. For more information, see [Dynamic MCP]({{< link-hextra path="/documentation/mcp/dynamic-mcp/" >}}).

The following steps use the MCP server, backend, and route from the [Dynamic MCP]({{< link-hextra path="/documentation/mcp/dynamic-mcp/" >}}) guide. The `mcp-server-everything` server serves prompts and resources.

1. Follow the [Dynamic MCP]({{< link-hextra path="/documentation/mcp/dynamic-mcp/" >}}) guide to deploy the `mcp-server-everything` MCP server, the `mcp-backend` backend, and the `mcp` HTTPRoute.

2. Create an {{< reuse "agw-docs/snippets/policy.md" >}} that hides the `args-prompt` prompt and the `architecture.md` document. Each expression first checks with `has()` that the request is about a prompt or a resource. A `Deny` rule that fails to evaluate does not deny the request, so write `Deny` expressions that cannot fail.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: mcp-prompt-resource-rules
   spec:
     targetRefs:
       - group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         name: mcp-backend
     backend:
       mcp:
         authorization:
           action: Deny
           policy:
             matchExpressions:
               - 'has(mcp.prompt) && mcp.prompt.name == "args-prompt"'
               - 'has(mcp.resource) && mcp.resource.name == "demo://resource/static/document/architecture.md"'
   EOF
   ```

3. List the prompts of the MCP server.
   ```sh
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp \
   --transport http \
   --method prompts/list
   ```

   Verify that the response lists the `simple-prompt`, `completable-prompt`, and `resource-prompt` prompts, but not the `args-prompt` prompt.

4. Try to get the hidden prompt and to read the hidden document.
   ```sh
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp \
   --transport http \
   --method prompts/get \
   --prompt-name args-prompt \
   --prompt-args city=Paris
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp \
   --transport http \
   --method resources/read \
   --uri demo://resource/static/document/architecture.md
   ```

   Verify that both requests fail with the JSON-RPC error code `-32602`. Other documents, such as `demo://resource/static/document/features.md`, are still readable.

5. Delete the {{< reuse "agw-docs/snippets/policy.md" >}}.
   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} mcp-prompt-resource-rules
   ```

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} github-mcp-backend -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete HTTPRoute mcp-github -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} jwt -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} jwt-rbac -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```