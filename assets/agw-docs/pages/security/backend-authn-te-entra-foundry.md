Call Claude models in Azure AI Foundry with the permissions of the signed-in user. The gateway uses the Microsoft Entra ID on-behalf-of (OBO) flow to get a delegated access token for Azure Cognitive Services.

## About {#about}

The gateway app needs no Azure role on the Foundry resource. A request follows these steps.

1. The client signs in the user and sends the gateway an access token issued for the gateway app.
2. The gateway validates the token with the tenant's signing keys. If the gateway has no cached token for this exchange, it requests one from Entra ID.
3. The gateway forwards the request to Foundry with the delegated token in the `Authorization` header. Foundry checks the user's role on the resource.

The gateway reuses a cached token until shortly before either token expires. The gateway validates user tokens locally. A user whose sign-in you block in Entra ID might still be able to use an existing token.

### Entra ID settings {#settings}

Use the [JWT bearer grant]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/jwt-bearer/#entra-obo" >}}) with these Entra and Foundry settings.

| Field | Value for Entra ID |
| -- | -- |
| `url` | The HTTPS token endpoint for your tenant, `https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/token`. |
| `grantType` | `JwtBearer`. The gateway sends the user's token as the `assertion` parameter. |
| `scopes` | `https://cognitiveservices.azure.com/user_impersonation`, the delegated permission for Azure Cognitive Services. |
| `clientAuth` | The client ID and the client secret of the gateway app. Set `method` to `ClientSecretPost`. |
| `additionalParams` | `requested_token_use: '"on_behalf_of"'`. Values in `additionalParams` are CEL expressions, so the literal string is quoted. |

{{< reuse "agw-docs/snippets/te-entra-foundry-preset-intro.md" >}}

### Supported requests {#limitations}

Use this configuration for Claude Messages, including streaming, and token counting. The example uses the resource-level Anthropic endpoints. OpenAI-compatible inference and Foundry Agent Service are outside the scope of this guide.

## Before you begin {#prereqs}

{{< reuse "agw-docs/snippets/prereq.md" >}}

4. Deploy a Claude model in Azure AI Foundry. Choose a deployment name that starts with `claude` so the gateway selects the Anthropic API paths.

5. Sign in to the Azure CLI. You need permission to manage app registrations and grant tenant consent. To create the example role, you also need permission to create role definitions in the subscription and assign roles on the Foundry resource.

6. Set the resource, project, and deployment names.

   ```sh
   export FOUNDRY_RESOURCE=<foundry-resource-name>
   export FOUNDRY_PROJECT=<foundry-project-name>
   export FOUNDRY_MODEL=<claude-deployment-name>
   ```

## Step 1: Register the gateway and client apps in Entra ID {#gateway-app}

Register the gateway as an API that clients can call. Give the gateway app permission to request a delegated Cognitive Services token.

1. In the Azure portal, go to **Microsoft Entra ID** > **App registrations** > **New registration**. Enter a name such as `agentgateway`, select **Accounts in this organizational directory only**, and select **Register**.
2. Save the application (client) ID and the directory (tenant) ID as environment variables.

   ```sh
   export ENTRA_TENANT_ID=<directory-tenant-id>
   export ENTRA_CLIENT_ID=<application-client-id>
   ```

3. Go to **Manifest**. Set `requestedAccessTokenVersion` to `2` and select **Save**. Entra ID then issues v2.0 tokens, which the JWT authentication policy in [Step 4](#configure) expects.
4. Go to **Expose an API**. Add the application ID URI and keep the default value `api://<application-client-id>`. Then, add a scope that is named `access` and set **Who can consent** to **Admins and users**.
5. Go to **API permissions** > **Add a permission** > **APIs my organization uses**. Search for **Microsoft Cognitive Services** and select the **user_impersonation** delegated permission.
6. Select **Grant admin consent** for your organization. Verify that **user_impersonation** shows **Granted**.
7. Go to **Certificates & secrets** and add a client secret. Save the value as an environment variable. The portal shows the value only one time.

   ```sh
   export ENTRA_CLIENT_SECRET=<client-secret-value>
   ```

8. Open or register the client app your users sign in to. Under **API permissions**, add the gateway app's delegated `access` permission.
9. In the gateway app, open **Expose an API**. Add the client app's ID under **Authorized client applications** and select the `access` scope.

## Step 2: Give users access to Azure AI Foundry {#user-role}

Assign the following role to a group of users on the Foundry resource. The role grants the provider-model data action that Claude inference requires.

1. Save the following role definition to a `foundry-user-inference-role.json` file. Replace `<subscription-id>` with the ID of your Azure subscription.

   ```json
   {
     "Name": "Foundry Claude Inference",
     "IsCustom": true,
     "Description": "Claude inference on Azure AI Foundry with no control plane access.",
     "Actions": [],
     "NotActions": [],
     "DataActions": [
       "Microsoft.CognitiveServices/accounts/AIServices/providers/action"
     ],
     "NotDataActions": [],
     "AssignableScopes": ["/subscriptions/<subscription-id>"]
   }
   ```

   The role grants no control-plane permissions. For the data actions that other inference APIs require, see [Use a least-privilege role for Azure AI Foundry]({{< link-hextra path="/integrations/llm/providers/azure/#foundry-least-privilege-role" >}}).

2. Create the role and assign it to the group. Use the Foundry resource as the assignment scope because the Claude endpoints are resource-level paths.

   ```sh
   az role definition create --role-definition foundry-user-inference-role.json

   FOUNDRY_ID=$(az cognitiveservices account show \
     --name $FOUNDRY_RESOURCE --resource-group <resource-group> --query id -o tsv)
   az role assignment create \
     --assignee-object-id <user-group-object-id> --assignee-principal-type Group \
     --role "Foundry Claude Inference" --scope "$FOUNDRY_ID"
   ```

   A new role assignment can take a few minutes to take effect.

## Step 3: Restrict network access to Foundry {#network}

A user with the inference role can also call Foundry directly. To require access through the gateway, restrict which clients can reach the Foundry endpoint.

1. Turn off API key authentication on the resource. All requests must then use an Entra ID token.

   ```sh
   az resource update --ids "$FOUNDRY_ID" --set properties.disableLocalAuth=true
   ```

2. Choose a network configuration for the Foundry resource.

   - **Private endpoint.** Create a private endpoint reachable from the gateway, configure private DNS, and disable public network access. Restrict access to the private endpoint to the gateway. Other clients with network access to the endpoint can also reach Foundry.
   - **Public endpoint with an IP allowlist.** Deny traffic by default and allow the gateway's outbound IP addresses. Use dedicated addresses if only the gateway should have access.

   For setup instructions, see [Configure virtual networks for Azure AI services](https://learn.microsoft.com/azure/ai-services/cognitive-services-virtual-networks).

## Step 4: Configure agentgateway {#configure}

Create the backend with the token exchange, the route, and the policy that validates the user's token.

1. Create a Kubernetes Secret with the client secret of the gateway app. The backend reads the secret from the `clientSecret` key.

   ```sh
   kubectl create secret generic foundry-obo-client \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-literal=clientSecret="${ENTRA_CLIENT_SECRET}"
   ```

2. Create the Foundry backend and an HTTPRoute that forwards requests under `/foundry` to it.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: foundry
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         azure:
           resourceName: ${FOUNDRY_RESOURCE}
           resourceType: Foundry
           projectName: ${FOUNDRY_PROJECT}
           model: ${FOUNDRY_MODEL}
     policies:
       ai:
         routes:
           /v1/messages: Messages
           /v1/messages/count_tokens: AnthropicTokenCount
       auth:
         oauthTokenExchange:
           url: https://login.microsoftonline.com/${ENTRA_TENANT_ID}/oauth2/v2.0/token
           grantType: JwtBearer
           scopes:
           - https://cognitiveservices.azure.com/user_impersonation
           clientAuth:
             clientId: ${ENTRA_CLIENT_ID}
             method: ClientSecretPost
             secretRef:
               name: foundry-obo-client
           additionalParams:
             requested_token_use: '"on_behalf_of"'
   ---
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: foundry
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /foundry
       filters:
       - type: URLRewrite
         urlRewrite:
           path:
             type: ReplacePrefixMatch
             replacePrefixMatch: /
       backendRefs:
       - group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         name: foundry
   EOF
   ```

   | Setting | Description |
   | ------- | ----------- |
   | `azure.resourceType` | Set to `Foundry` for the `<resource-name>.services.ai.azure.com` endpoint. |
   | `azure.model` | Overrides the model in the request with the deployment name. |
   | `policies.ai.routes` | Selects the Anthropic Messages and token count APIs for the two request paths. |
   | `policies.auth.oauthTokenExchange` | Uses the delegated token for backend authentication. See [Entra ID settings](#settings). |
   | `URLRewrite` | Removes the `/foundry` prefix so that a request to `/foundry/v1/messages` matches the `/v1/messages` route. |

3. Create a JWT authentication policy on the route. The policy gets the signing keys of your tenant from Entra ID.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: foundry-jwt
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: foundry
     traffic:
       jwtAuthentication:
         mode: Strict
         preserveToken: true
         providers:
         - issuer: https://login.microsoftonline.com/${ENTRA_TENANT_ID}/v2.0
           audiences:
           - ${ENTRA_CLIENT_ID}
           jwks:
             remote:
               url: https://login.microsoftonline.com/${ENTRA_TENANT_ID}/discovery/v2.0/keys
   EOF
   ```

   | Setting | Description |
   | ------- | ----------- |
   | `mode: Strict` | Rejects a request without a valid token with a `401` response. |
   | `preserveToken` | Keeps the validated token in the `Authorization` header for the exchange. |
   | `issuer` | Matches v2.0 tokens issued by your Entra tenant for the gateway app. |
   | `audiences` | The client ID of the gateway app. |

4. Check the backend and policy status. Expect `Accepted` for the backend and `Valid` for the policy.

   ```sh
   kubectl get {{< reuse "agw-docs/snippets/backend.md" >}} foundry -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.status.conditions[0].reason}{"\n"}'
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} foundry-jwt -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.status.ancestors[0].conditions[0].reason}{"\n"}'
   ```

   Example output:

   ```
   Accepted
   Valid
   ```

{{< reuse "agw-docs/snippets/te-entra-foundry-preset.md" >}}

## Step 5: Verify the exchange {#test}

Test with a user who belongs to the group from [Step 2](#user-role).

1. Sign in to the client app. Request the `api://<gateway-app-client-id>/access` scope and save the access token. For client libraries, see the [Microsoft Authentication Library overview](https://learn.microsoft.com/entra/identity-platform/msal-overview).

   ```sh
   export USER_TOKEN=<user-access-token>
   ```

2. Set the URL for your gateway.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   Add an [HTTPS listener]({{< link-hextra path="/documentation/setup/listeners/https/" >}}) to the `agentgateway-proxy` Gateway used by the Foundry route. Set the URL to the listener's hostname and port. Use a certificate your client trusts.

   ```sh
   export GATEWAY_URL="https://<gateway-hostname>:<https-port>"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   With the port-forward from [Before you begin](#prereqs) running, use the local listener.

   ```sh
   export GATEWAY_URL="http://localhost:8080"
   ```
   {{% /tab %}}
   {{< /tabs >}}

3. Send a Messages request. Look for HTTP `200` and a Claude message in the response body.

   ```sh
   curl -si "$GATEWAY_URL/foundry/v1/messages" \
     -H "Authorization: Bearer ${USER_TOKEN}" \
     -H "Content-Type: application/json" \
     -d '{"model":"'"${FOUNDRY_MODEL}"'","max_tokens":256,"messages":[{"role":"user","content":"Hello"}]}'
   ```

4. Repeat the request without the `Authorization` header. The gateway returns HTTP `401` with the body `authentication failed` before attempting an exchange.

## Troubleshooting {#troubleshooting}

To see why Entra ID rejected an exchange, enable debug logging for the token exchange module on the proxy.

```sh
kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 15000 &
curl -X POST "http://localhost:15000/logging?level=info,agentgateway::http::auth::oauth=debug"
```

Repeat the request, then read the proxy logs. The debug entry includes the token endpoint's response.

```sh
kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep "oauth token exchange"
```

Use the response and the log entry to identify the next step.

| Symptom | Cause | Fix |
| ------- | ----- | --- |
| `401 authentication failed` from the gateway | The user token is missing or failed validation. | Request the gateway app's `access` scope. Check the issuer, audience, and expiration. |
| `400 invalid request` and `AADSTS65001` in the proxy log | Entra ID requires consent. | Check tenant consent for the delegated permission in [Step 1](#gateway-app). |
| `500 backend authentication failed` and a token endpoint `401` or `403` in the proxy log | Entra ID rejected the gateway's token request. | Check the client ID and the `clientSecret` key in the `foundry-obo-client` Secret. |
| `401` response with a `PermissionDenied` error from Azure AI Foundry | Either the user has no role on the Azure AI Foundry resource or the role assignment is new. | Assign the role, as described in [Step 2](#user-role). Wait a few minutes. |
| A Messages request returns an OpenAI-format response | The gateway used the default chat completions route. | Check the `policies.ai.routes` map and the `/foundry` prefix rewrite in [Step 4](#configure). |
| The backend shows `PartiallyValid` | The Secret is missing or has no `clientSecret` key. | Create or correct the Secret. The controller reconciles the backend automatically. |
| The gateway gets a `403` response from Azure AI Foundry | Either the gateway is not on an allowed network or the gateway resolves the resource to a public IP address. | Check the network rules and the private DNS setup from [Step 3](#network). |

## Cleanup {#cleanup}

{{< reuse "agw-docs/snippets/cleanup.md" >}}

1. Delete the Kubernetes resources.

   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} foundry-jwt -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   kubectl delete httproute foundry -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} foundry -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   kubectl delete secret foundry-obo-client -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   {{< reuse "agw-docs/snippets/te-entra-foundry-preset-cleanup.md" >}}

2. If you enabled debug logging, restore your previous proxy log level and stop the admin port-forward.
3. Remove the role assignment, custom role, client secret, and app registrations you created solely for this guide.
