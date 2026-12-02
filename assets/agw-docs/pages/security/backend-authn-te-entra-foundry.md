Call Claude models in Azure AI Foundry as the signed-in user. The gateway exchanges the user's Microsoft Entra ID token for a delegated Azure token with the Entra on-behalf-of (OBO) flow. Azure AI Foundry then checks the Azure role of the user, not a role of the gateway. Azure logs show the user for each request.

## About {#about}

In the other Azure authentication methods, such as a managed identity or workload identity, the gateway calls Azure AI Foundry with the identity of the gateway. Every user then gets the permissions of the gateway. With delegated access, the gateway has no Azure role. The gateway can call Azure AI Foundry only with the token of a signed-in user.

The following steps describe a request.

1. The client app signs in the user and gets an access token for the gateway app registration.
2. The client app sends the request with the token to the gateway.
3. A JWT authentication policy validates the token. The gateway rejects a request without a valid token.
4. The `oauthTokenExchange` backend authentication sends the token to Entra ID in an OBO request. Entra ID returns a delegated token for Azure Cognitive Services for the same user.
5. The gateway sends the request to Azure AI Foundry with the delegated token in the `Authorization` header.
6. Azure AI Foundry checks the role of the user and accepts or rejects the request.

The gateway caches each delegated token. A cached token expires shortly before the delegated token or the user's token expires, whichever is earlier. The gateway validates the user's token with the signing keys of your tenant, not with a call to Entra ID for each request. A user whose sign-in you block in Entra ID can continue to send requests until the user's token expires.

### Entra ID settings {#settings}

The Entra OBO flow is a variant of the JWT bearer grant (RFC 7523), so you configure the flow with the generic `oauthTokenExchange` method. The following settings are specific to Entra ID and Azure AI Foundry.

| Field | Value for Entra ID |
| -- | -- |
| `url` | `https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/token`, the token endpoint of your tenant. Because the scheme is `https`, the gateway originates TLS to Entra ID. |
| `grantType` | `JwtBearer`. The gateway sends the user's token as the `assertion` parameter. |
| `scopes` | `https://cognitiveservices.azure.com/user_impersonation`, the delegated permission for Azure Cognitive Services. |
| `clientAuth` | The client ID and the client secret of the gateway app. Set `method` to `ClientSecretPost`. |
| `additionalParams` | `requested_token_use: '"on_behalf_of"'`. Values in `additionalParams` are CEL expressions, so the literal string is quoted. |

{{< reuse "agw-docs/snippets/te-entra-foundry-preset-intro.md" >}}

### Limitations {#limitations}

| Item | Support |
| ---- | ------- |
| Claude models, with Messages requests, token count requests, and streaming | Supported. |
| OpenAI-format requests, such as chat completions for GPT models | Not supported. For Azure AI Foundry, the gateway sends OpenAI-format requests to the project endpoint. The project endpoint requires a token for a different audience than the Cognitive Services token that the exchange returns. |
| Foundry Agent Service | Not supported. |

## Before you begin {#prereqs}

{{< reuse "agw-docs/snippets/prereq.md" >}}

4. Deploy a Claude model in an Azure AI Foundry resource.

5. Make sure that you can manage app registrations in your Microsoft Entra tenant, such as with the Cloud Application Administrator role. To assign Azure roles on the Azure AI Foundry resource, you also need the Owner or User Access Administrator role.

6. Save the details of your Azure AI Foundry resource as environment variables. The name of the Claude deployment must start with `claude`. The gateway uses the Anthropic API paths of Azure AI Foundry only for a model name that starts with `claude`.

   ```sh
   export FOUNDRY_RESOURCE=<foundry-resource-name>
   export FOUNDRY_PROJECT=<foundry-project-name>
   export FOUNDRY_MODEL=<claude-deployment-name>
   ```

## Step 1: Register the gateway app in Entra ID {#gateway-app}

Register an app in Entra ID for the gateway. Clients request tokens for the gateway app. The gateway uses the credentials of the gateway app for the OBO request.

1. In the Azure portal, go to **Microsoft Entra ID** > **App registrations** > **New registration**. Enter a name such as `agentgateway`, select **Accounts in this organizational directory only**, and select **Register**.
2. Save the application (client) ID and the directory (tenant) ID as environment variables.

   ```sh
   export ENTRA_TENANT_ID=<directory-tenant-id>
   export ENTRA_CLIENT_ID=<application-client-id>
   ```

3. Go to **Manifest**. Set `requestedAccessTokenVersion` to `2` and select **Save**. Entra ID then issues v2.0 tokens, which the JWT authentication policy in [Step 4](#configure) expects.
4. Go to **Expose an API**. Add the application ID URI and keep the default value `api://<application-client-id>`. Then, add a scope that is named `access` and set **Who can consent** to **Admins and users**.
5. Go to **API permissions** > **Add a permission** > **APIs my organization uses**. Search for **Microsoft Cognitive Services** and select the **user_impersonation** delegated permission.
6. Select **Grant admin consent** for your organization. Make sure that the status of the **user_impersonation** permission is **Granted**. Without administrator consent, the OBO request fails with the Entra error `AADSTS65001`.
7. Go to **Certificates & secrets** and add a client secret. Save the value as an environment variable. The portal shows the value only one time.

   ```sh
   export ENTRA_CLIENT_SECRET=<client-secret-value>
   ```

## Step 2: Give users access to Azure AI Foundry {#user-role}

Assign an Azure role on the Azure AI Foundry resource to the users or to a group of users. Do not assign a role to the gateway app. The following custom role allows Claude requests only.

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

   | Setting | Description |
   | ------- | ----------- |
   | `Actions` | Empty. Users get no control plane access. For example, users cannot read keys or deployments. |
   | `DataActions` | `AIServices/providers/action` allows Claude Messages requests and token count requests. |

2. Create the role and assign the role to a group of users at the scope of the Azure AI Foundry resource. Assign the role on the resource, not on a project. The Claude API paths have no project in the URL.

   ```sh
   az role definition create --role-definition foundry-user-inference-role.json

   FOUNDRY_ID=$(az cognitiveservices account show \
     --name $FOUNDRY_RESOURCE --resource-group <resource-group> --query id -o tsv)
   az role assignment create \
     --assignee-object-id <user-group-object-id> --assignee-principal-type Group \
     --role "Foundry Claude Inference" --scope "$FOUNDRY_ID"
   ```

   A new role assignment can take a few minutes to take effect.

## Step 3: Limit Azure AI Foundry to the gateway network {#network}

The role from Step 2 also lets a user call Azure AI Foundry directly with the user's own token, without the gateway. To require that every request goes through the gateway, limit the network access of the Azure AI Foundry resource.

1. Turn off API key authentication on the resource. All requests must then use an Entra ID token.

   ```sh
   az resource update --ids "$FOUNDRY_ID" --set properties.disableLocalAuth=true
   ```

2. Allow network access from the gateway only. If the gateway runs in an Azure virtual network, create a private endpoint for the resource in that network. Then, turn off public network access. If the gateway runs outside Azure, deny all traffic by default and allow the outbound IP addresses of the gateway. An IP allow list is weaker than a private endpoint because every system that shares the IP addresses of the gateway can reach the resource. For more information, see [Configure virtual networks for Azure AI services](https://learn.microsoft.com/azure/ai-services/cognitive-services-virtual-networks).

## Step 4: Configure agentgateway {#configure}

Create the backend with the token exchange, the route, and the policy that validates the user's token.

1. Create a Kubernetes Secret with the client secret of the gateway app. The backend reads the secret from the `clientSecret` key.

   ```sh
   kubectl create secret generic foundry-obo-client \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-literal=clientSecret="${ENTRA_CLIENT_SECRET}"
   ```

2. Create an {{< reuse "agw-docs/snippets/backend.md" >}} for Azure AI Foundry with the token exchange. Also create a route to the backend. The shell fills in your Azure AI Foundry details, tenant ID, and client ID.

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
   | `azure.model` | The name of the Claude deployment. The gateway sends the deployment name instead of the model in the request. To use another deployment, create another backend. |
   | `policies.ai.routes` | Maps the request paths to Anthropic request types. Without the routes map, the gateway treats a Messages request as a chat completions request and returns the response in the OpenAI format. |
   | `policies.auth.oauthTokenExchange` | The OBO request to Entra ID. For a description of each field, see [Entra ID settings](#settings). The backend authentication replaces the default Azure authentication of the provider, so the gateway does not need an Azure identity. |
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
   | `preserveToken` | Keeps the user's token in the `Authorization` header after validation. The token exchange reads the token from the header. Without `preserveToken`, the exchange finds no token. |
   | `issuer` | The v2.0 issuer of your tenant. The issuer matches only if the gateway app issues v2.0 tokens, as set in [Step 1](#gateway-app). |
   | `audiences` | The client ID of the gateway app. |

4. Make sure that the backend shows the `Accepted` reason and that the policy shows the `Valid` reason. If the backend shows the `PartiallyValid` reason, check that the `foundry-obo-client` Secret exists. The backend becomes `Accepted` after you create the Secret. You do not need to apply the backend again.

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

## Step 5: Send a request as a user {#test}

1. Register the client app in Entra ID, such as the app that your users sign in to. In the client app, go to **API permissions** > **Add a permission** > **APIs my organization uses** and select the `access` scope of the gateway app. Then, in the gateway app, go to **Expose an API** and add the client ID of the client app as an authorized client application.
2. In the client app, get a token for a user for the `api://<gateway-app-client-id>/access` scope, such as with the [Microsoft Authentication Library (MSAL)](https://learn.microsoft.com/entra/identity-platform/msal-overview). Save the token as an environment variable.

   ```sh
   export USER_TOKEN=<user-access-token>
   ```

3. Send a Messages request through the gateway. Verify that you get back a `200` response with a Claude response.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -s "$INGRESS_GW_ADDRESS/foundry/v1/messages" \
     -H "Authorization: Bearer ${USER_TOKEN}" \
     -H "Content-Type: application/json" \
     -d '{"model":"'"${FOUNDRY_MODEL}"'","max_tokens":256,"messages":[{"role":"user","content":"Hello"}]}'
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -s "localhost:8080/foundry/v1/messages" \
     -H "Authorization: Bearer ${USER_TOKEN}" \
     -H "Content-Type: application/json" \
     -d '{"model":"'"${FOUNDRY_MODEL}"'","max_tokens":256,"messages":[{"role":"user","content":"Hello"}]}'
   ```
   {{% /tab %}}
   {{< /tabs >}}

4. Send the request without the `Authorization` header. Verify that the gateway returns a `401` response with the body `authentication failed`. The gateway rejects the request before the gateway calls Entra ID.

## Troubleshooting {#troubleshooting}

When Entra ID rejects the OBO request, the gateway returns `400` with the body `invalid request`. When Entra ID rejects the client credentials of the gateway app, the gateway returns `500` with the body `backend authentication failed`. The response from Entra ID is logged at debug level. To see the response, raise the log level of the token exchange module on the proxy, send the request again, and check the proxy logs.

```sh
kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 15000 &
curl -X POST "http://localhost:15000/logging?level=info,agentgateway::http::auth::oauth=debug"
kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep "oauth token exchange"
```

The change lasts until the proxy restarts. Look for a message such as `oauth token exchange rejected by authorization server` or `oauth token exchange rejected gateway credentials`, which includes the error from Entra ID.

| Symptom | Cause | Fix |
| ------- | ----- | --- |
| `401` response with the body `authentication failed` from the gateway | Either the request has no token or the token is for a different audience or issuer. | Get a token for the `api://<gateway-app-client-id>/access` scope. Check that the gateway app issues v2.0 tokens. |
| `400` response with the body `invalid request` and the Entra error `AADSTS65001` in the proxy logs | The gateway app has no administrator consent for the Cognitive Services permission. | Grant administrator consent, as described in [Step 1](#gateway-app). |
| `500` response with the body `backend authentication failed` | Entra ID rejects the client ID or the client secret of the gateway app. | Check that the `foundry-obo-client` Secret has the current client secret in the `clientSecret` key. |
| `401` response with a `PermissionDenied` error from Azure AI Foundry | Either the user has no role on the Azure AI Foundry resource or the role assignment is new. | Assign the role, as described in [Step 2](#user-role). Wait a few minutes. |
| The response is in the OpenAI format | Either the backend has no `policies.ai.routes` map or the deployment name does not start with `claude`. | Add the routes map from [Step 4](#configure). Use a deployment name that starts with `claude`. |
| The backend shows the `PartiallyValid` reason | Either the Secret with the client secret does not exist or the Secret has no `clientSecret` key. | Create the Secret, as described in [Step 4](#configure). |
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

2. If you ran the admin port-forward in the troubleshooting section, stop it.

   ```sh
   pkill -f "port-forward deployment/agentgateway-proxy" || true
   ```
