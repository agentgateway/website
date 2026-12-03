Control access or route traffic based on verified claims in a JSON web token (JWT).

> [!NOTE]
> This guide shows how to enforce a standard JWT authentication policy on MCP servers. This policy is not specific to MCP, but can be used for basic service-to-service scenarios involving MCPs. However, for most MCP-specific authentication scenarios, see the MCP-native [MCP authentication guide]({{< link-hextra path="/documentation/mcp/auth/" >}}).{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,2.2.x" >}} For general authorization concepts, see the [Authorization guide]({{< link-hextra path="/documentation/security/authorization/" >}}).{{< /version >}}

## About JWT auth

In this guide, you learn how to configure your agentgateway proxy to validate JWT tokens that are provided in an `Authorization` header. You then authorize access to specific MCP tools based on specific claims in the JWT.

The following diagram shows the components that are involved when performing JWT validation and authorization with MCP servers: 

```mermaid
sequenceDiagram
    autonumber
    Client->>+Agentgateway: Send request with JWT
    Agentgateway->>Agentgateway: Validate JWT token
    Agentgateway->>Agentgateway: Authorize access to MCP server
    Agentgateway->>+MCP: Forward request
```

1. The MCP client, such as the MCP inspector tool, sends a request to the agentgateway proxy with the JWT token in the `Authorization` header. 
2. The agentgateway proxy validates the JWT with the JWKS server that you define in the {{< reuse "agw-docs/snippets/policy.md" >}} resource. This policy is applied to the agentgateway proxy. 
3. If the {{< reuse "agw-docs/snippets/policy.md" >}} further defines RBAC rules, such as to only grant access for JWT tokens with certain claims, the agentgateway proxy validates these claims and either grants or denies access. 
4. If successfully validated and authorized, the agentgateway proxy forwards the request to the MCP backend. 

{{< reuse "agw-docs/pages/agentgateway/mcp/mcp-auth-vs-jwt.md" >}}

For more information, see the [MCP auth docs]({{< link-hextra path="/documentation/mcp/auth/">}}).

## Before you begin

1. Set up an [agentgateway proxy]({{< link-hextra path="/documentation/setup" >}}).
2. Follow the steps to connect to the [remote GitHub MCP server via HTTPS]({{< link-hextra path="/documentation/mcp/https/" >}}). 

## Validate JWT tokens

You can configure your agentgateway proxy to validate JWT tokens that are sent by an MCP client in an `Authorization` header. 

1. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with your JWT validation rules and apply it to the agentgateway proxy that you created before you began. In this example, you use an inline, local JSON Web Key Set (JWKS) to verify the JWT. 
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

   {{< reuse "agw-docs/snippets/review-table.md" >}} For more information, see the [API docs]({{< link-hextra path="/reference/api/#jwtprovider" >}}).

   | Field | Description |
   | ----- | ----- |
   | `issuer` | The principal that issued the JWT, usually a URL or an email address. This field is required. The `iss` field in the JWT of the incoming request must match this field, or else the request is denied. |
   | `jwks` | The JSON Web Key Set (JWKS) to use to verify the JWT. In this example, a local JWKS is provided inline. To use JWTs with {{< reuse "agw-docs/snippets/agentgateway.md" >}}, make sure that the JWTs return Key ID (`kid`) and expiration date (`exp`) values in the JWT header.|

2. Save the JWT tokens for the users Alice and Bob. You can optionally create other JWT tokens by using the [JWT generator tool](https://github.com/kgateway-dev/kgateway/blob/main/hack/utils/jwt/jwt-generator.go). Note that to use JWTs with agentgateway proxies, make sure that the JWTs return Key ID (`kid`) and expiration date (`exp`) values in the JWT header.
   
   1. Save the JWT token for Alice. Alice works in the `dev` team.  
      ```sh
      export ALICE_JWT="eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYWxpY2UiLCJleHAiOjIwNzM2NzA0ODIsIm5iZiI6MTc2NjA4NjQ4MiwiaWF0IjoxNzY2MDg2NDgyfQ.C-KYZsfWwlwRw4cKHXWmjN5bwWD80P0CVYP6-mT5sX6BH3AR1xNrOApPF9X0plwVD4_AsWzVo435j1AmgBzPwIjhHPKtxXycaKEwSEHYFesyi-XCEJtaQZZVcjOJOs-12L2ZJeM_csk9EqKKSx0oj3jj6BciqBnLn6_hK9sEtoGenEVWEdOpkjRQBxk1m-rVZNY2IvxXMuj9C7jGXv_Sn3cU5w6arXWUsdoQtYTl5tmuF15nkD3DnQfLjDyz59FTKXUR_QkhXV81amejrDSTroJ42_RLC9ABXqdMORCe-Hus-f1utLURfAYGvmnEVeYJO8BFhedTR6lFLnVS0u2Fpw"
      ```
      
   2. Save the JWT token for Bob. Bob works in the `ops` team. 
      
      ```sh
      export BOB_JWT="eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYm9iIiwiZXhwIjoyMDczNjcwNDgyLCJuYmYiOjE3NjYwODY0ODIsImlhdCI6MTc2NjA4NjQ4Mn0.ZHAw7nbANhnYvBBknN9_ORCQZ934Vv_vAelx8odC3bsC5Yesif7ZSsnEp9zFjGG6wBvvV3LrtuBuWx9mTYUZS6rwWUKsvDXyheZXYRmXndOqpY0gcJJaulGGqXncQDkmqDA7ZeJLG1s0a6shMXRs6BbV370mYpu8-1dZdtikyVL3pC27QNei35JhfqdYuMw1fMptTVzypx437l9j2htxqtIVgdWUc1iKD9kNKpkJ5O6SNbi6xm267jZ3V_Ns75p_UjLq7krQIUl1W0mB0ywzosFkrRcyXsBsljXec468hgHEARW2lec8FEe-i6uqRuVkFD-AeXMfPhXzqdwysjG_og"
      ``` 

3. Send an unauthenticated request to the MCP server. 
   {{< tabs >}}
   {{% tab name="CLI" %}}
   1. Send a request to the MCP server with the MCP Inspector CLI. {{< reuse "agw-docs/snippets/mcp-inspector-node.md" >}}
      ```sh
      npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
      --cli http://localhost:8080/mcp-github \
      --transport http \
      --method tools/call \
      --tool-name get_me
      ```
   2. Verify that the request fails, because no JWT token was provided. {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The error names the reason, such as `authentication failure: no bearer token found`.{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The error says only `authentication failed`. The proxy logs record the reason, such as `authentication failure: no bearer token found`.{{< /version >}}
      ```console
      {"error":{"code":"auth_required","message":"Dynamic Client Registration rejected (HTTP 401): authentication failed","status":401}}
      ```

      The command exits with code `3`. Because agentgateway returns a `401` response, the MCP Inspector tries to start an OAuth flow, which fails because the JWT policy does not offer one.
   {{% /tab %}}
   {{% tab name="UI" %}}
   1. From the terminal, run the MCP Inspector. The MCP Inspector opens in your browser. If the browser does not open, open the URL that the command prints, including the `MCP_INSPECTOR_API_TOKEN` query parameter. {{< reuse "agw-docs/snippets/mcp-inspector-node.md" >}}
      ```sh
      npx @modelcontextprotocol/inspector@{{% reuse "agw-docs/versions/mcp-inspector.md" %}}
      ```
   
   2. Add your agentgateway address as a server.
      1. Click **Add Servers** > **+ Add manually**.
      2. Enter the following details, and click **Add**.
         * **Server ID**: Enter a name for the server, such as `agentgateway`.
         * **Transport**: Select `streamable-http`.
         * **URL**: Enter the agentgateway address, port, and the `/mcp-github` path. If your agentgateway proxy is exposed with a LoadBalancer server, use `http://<lb-address>:8080/mcp-github`. In local test setups where you port-forwarded the agentgateway proxy on your local machine, use `http://localhost:8080/mcp-github`.

   3. On the `agentgateway` server card, click the toggle to connect. Verify that the card shows **Failed** with an error message similar to the following, because no valid JWT was provided from the MCP inspector tool (MCP client) to the agentgateway proxy. 
   
      ```console
      Dynamic Client Registration rejected (HTTP 401): authentication failed
      ```
   
      {{< reuse-image-light src="img/mcp-github-error.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-error-dark.png" >}}
   {{% /tab %}}
   {{< /tabs >}}

4. Send another request to the MCP server. This time, you provide a valid JWT token for Alice in the `Authorization` header. 
   {{< tabs >}}
   {{% tab name="CLI" %}}
   ```sh
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp-github \
   --transport http \
   --method tools/call \
   --tool-name get_me \
   --header "Authorization: Bearer $ALICE_JWT"
   ```

   Verify that the connection succeeds and that you see the GitHub user output. 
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
   1. Go back to the MCP Inspector. On the `agentgateway` server card, click **Settings**.
   2. Expand **Custom Headers**, and click **+ Add Header**. If the card already has an `Authorization` header, update its value instead.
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

5. Repeat the same request with the JWT token for Bob. Verify that you can also connect to your MCP server successfully.  
   {{< tabs >}}
   {{% tab name="CLI" %}}
   ```sh
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp-github \
   --transport http \
   --method tools/call \
   --tool-name get_me \
   --header "Authorization: Bearer $BOB_JWT"
   ```

   Verify that the connection also succeeds and that you see the GitHub user output. 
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
   1. Go back to the MCP Inspector. On the `agentgateway` server card, click **Settings**.
   2. Expand **Custom Headers**, and click **+ Add Header**. If the card already has an `Authorization` header, update its value instead.
      * **Header name**: Enter `Authorization`. 
      * **Header value**: Enter `Bearer` and the JWT token for Bob, separated by a space.
        ```sh
        Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYm9iIiwiZXhwIjoyMDczNjcwNDgyLCJuYmYiOjE3NjYwODY0ODIsImlhdCI6MTc2NjA4NjQ4Mn0.ZHAw7nbANhnYvBBknN9_ORCQZ934Vv_vAelx8odC3bsC5Yesif7ZSsnEp9zFjGG6wBvvV3LrtuBuWx9mTYUZS6rwWUKsvDXyheZXYRmXndOqpY0gcJJaulGGqXncQDkmqDA7ZeJLG1s0a6shMXRs6BbV370mYpu8-1dZdtikyVL3pC27QNei35JhfqdYuMw1fMptTVzypx437l9j2htxqtIVgdWUc1iKD9kNKpkJ5O6SNbi6xm267jZ3V_Ns75p_UjLq7krQIUl1W0mB0ywzosFkrRcyXsBsljXec468hgHEARW2lec8FEe-i6uqRuVkFD-AeXMfPhXzqdwysjG_og
        ```
   3. Close the **Server Settings** window. On the `agentgateway` server card, click the toggle to connect.

   4. Verify that the card shows **Connected** for Bob too.
      {{< reuse-image-light src="img/mcp-github-success.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-success-dark.png" >}}

   {{% /tab %}}
   {{< /tabs >}}

6. Try to enter an invalid JWT token, such as `abcdefg`. Verify that access to the MCP server is denied, because the JWT token could not be validated by your agentgateway proxy. 
   {{< tabs >}}
   {{% tab name="CLI" %}}
   ```sh
   npx @modelcontextprotocol/inspector@{{< reuse "agw-docs/versions/mcp-inspector.md" >}} \
   --cli http://localhost:8080/mcp-github \
   --transport http \
   --method tools/call \
   --tool-name get_me \
   --header "Authorization: Bearer abcdefg"
   ```

   Verify that the connection fails, because no valid JWT token was provided. {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The error names the reason, such as `authentication failure: the token header is malformed: Error(InvalidToken)`.{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The error says only `authentication failed`. The proxy logs record the reason, such as `authentication failure: the token header is malformed: Error(InvalidToken)`.{{< /version >}}
   ```console
   {"error":{"code":"auth_required","message":"Dynamic Client Registration rejected (HTTP 401): authentication failed","status":401}}
   ```
   {{% /tab %}}
   {{% tab name="UI" %}}
   1. Go back to the MCP Inspector. On the `agentgateway` server card, click **Settings**.
   2. Expand **Custom Headers**, and click **+ Add Header**. If the card already has an `Authorization` header, update its value instead.
      * **Header name**: Enter `Authorization`. 
      * **Header value**: Enter `Bearer` and an invalid token, separated by a space.
        ```sh
        Bearer abcdefg
        ```
   3. Close the **Server Settings** window. On the `agentgateway` server card, click the toggle to connect.

   4. Verify that the card shows **Failed**, because the JWT token could not be validated by your agentgateway proxy.
      {{< reuse-image-light src="img/mcp-github-error.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-error-dark.png" >}}

   {{% /tab %}}
   {{< /tabs >}}

7. Optional: You can check the agentgateway proxy logs and verify that you see 403 authentication errors in your log entries.
   ```sh
   kubectl logs deploy/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 
   ```
   
   Example output:
   ```
   request gateway=default/agentgateway-proxy listener=http route=default/mcp src.addr=127.0.0.1:59068
   http.method=POST http.host=localhost http.path=/mcp http.version=HTTP/1.1 http.status=403
   error=authentication failure: no bearer token found duration=0ms
   ```

## Authorize access based on JWT claims

You can limit access to the MCP server based on specific JWT claims with CEL-based RBAC rules. 

1. Update the {{< reuse "agw-docs/snippets/policy.md" >}} to add your RBAC rules. In the following example, you use a CEL expression to only allow access to the MCP server if the JWT has the `sub=alice` claim. 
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
       authorization:
         action: Allow
         policy:
           # Any of these conditions will allow access (OR logic)
           matchExpressions:
             - 'jwt.sub == "alice"'
   EOF
   ```

2. Send a request to the MCP server with Alice's JWT token. Verify that the request succeeds, because the JWT contains the `sub=alice` claim. 
   {{< tabs >}}
   {{% tab name="CLI" %}}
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
   {{% /tab %}}
   {{% tab name="UI" %}}
   1. Go to the MCP Inspector. On the `agentgateway` server card, click the toggle to disconnect. Then, click **Settings**.
   2. Expand **Custom Headers**, and set the `Authorization` header value to `Bearer` and the JWT token for Alice, separated by a space.
      ```sh
      Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYWxpY2UiLCJleHAiOjIwNzM2NzA0ODIsIm5iZiI6MTc2NjA4NjQ4MiwiaWF0IjoxNzY2MDg2NDgyfQ.C-KYZsfWwlwRw4cKHXWmjN5bwWD80P0CVYP6-mT5sX6BH3AR1xNrOApPF9X0plwVD4_AsWzVo435j1AmgBzPwIjhHPKtxXycaKEwSEHYFesyi-XCEJtaQZZVcjOJOs-12L2ZJeM_csk9EqKKSx0oj3jj6BciqBnLn6_hK9sEtoGenEVWEdOpkjRQBxk1m-rVZNY2IvxXMuj9C7jGXv_Sn3cU5w6arXWUsdoQtYTl5tmuF15nkD3DnQfLjDyz59FTKXUR_QkhXV81amejrDSTroJ42_RLC9ABXqdMORCe-Hus-f1utLURfAYGvmnEVeYJO8BFhedTR6lFLnVS0u2Fpw
      ```
   3. Close the **Server Settings** window, and click the toggle to connect.

   4. Verify that the card shows **Connected**, because the JWT contains the `sub=alice` claim.
      {{< reuse-image-light src="img/mcp-github-success.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-success-dark.png" >}}

   {{% /tab %}}
   {{< /tabs >}}

3. Now send a request with Bob's JWT token. Verify that the connection fails, because Bob's JWT token does not have the `sub=alice` claim. 
   {{< tabs >}}
   {{% tab name="CLI" %}}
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
   {"error":{"code":"auth_required","message":"Error POSTing to endpoint: authorization failed","status":403}}
   ```
   {{% /tab %}}
   {{% tab name="UI" %}}
   1. Go to the MCP Inspector. On the `agentgateway` server card, click the toggle to disconnect. Then, click **Settings**.
   2. Expand **Custom Headers**, and set the `Authorization` header value to `Bearer` and the JWT token for Bob, separated by a space.
      ```sh
      Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6IjU4OTE2NDUwMzIxNTk4OTQzODMiLCJ0eXAiOiJKV1QifQ.eyJpc3MiOiJzb2xvLmlvIiwic3ViIjoiYm9iIiwiZXhwIjoyMDczNjcwNDgyLCJuYmYiOjE3NjYwODY0ODIsImlhdCI6MTc2NjA4NjQ4Mn0.ZHAw7nbANhnYvBBknN9_ORCQZ934Vv_vAelx8odC3bsC5Yesif7ZSsnEp9zFjGG6wBvvV3LrtuBuWx9mTYUZS6rwWUKsvDXyheZXYRmXndOqpY0gcJJaulGGqXncQDkmqDA7ZeJLG1s0a6shMXRs6BbV370mYpu8-1dZdtikyVL3pC27QNei35JhfqdYuMw1fMptTVzypx437l9j2htxqtIVgdWUc1iKD9kNKpkJ5O6SNbi6xm267jZ3V_Ns75p_UjLq7krQIUl1W0mB0ywzosFkrRcyXsBsljXec468hgHEARW2lec8FEe-i6uqRuVkFD-AeXMfPhXzqdwysjG_og
      ```
   3. Close the **Server Settings** window, and click the toggle to connect.

   4. Verify that the card shows **Failed**, because the JWT does not have the `sub=alice` claim.
      {{< reuse-image-light src="img/mcp-github-error.png" >}}
      {{< reuse-image-dark srcDark="img/mcp-github-error-dark.png" >}}

   {{% /tab %}}
   {{< /tabs >}}

   
## Next

Explore how to [control access to tools]({{< link-hextra path="/documentation/mcp/tool-access/" >}}) with RBAC policies. 
   
## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} github-mcp-backend -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete HTTPRoute mcp-github -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} jwt -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
   


