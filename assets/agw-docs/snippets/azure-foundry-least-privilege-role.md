When the gateway authenticates to Azure AI Foundry with a Microsoft Entra ID token, such as with implicit authentication, a managed identity, or workload identity, Azure checks the roles of that identity on the Foundry resource. API keys are not checked against Azure roles. Built-in roles such as `Foundry User` (previously `Azure AI User`) and `Cognitive Services User` grant every data action on the resource, including agents, fine-tuning, files, and evaluations. To limit the identity to the requests that the gateway sends, create a custom role.

The custom role in the following steps allows chat completions and Claude requests. It does not allow other request types, such as Responses or embeddings requests.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x" >}}
The custom role also does not allow Decisions and SystemOne requests. For Azure AI Foundry, the gateway sends these requests to `https://{resourceName}.cognitiveservices.azure.com` with a token for the `https://cognitiveservices.azure.com/.default` scope, which these steps do not describe.
{{< /version >}}

1. Save the following custom role definition to a file, such as `foundry-inference-role.json`. Replace `<subscription-id>` with the ID of your Azure subscription.

   ```json
   {
     "Name": "agentgateway Foundry Inference",
     "IsCustom": true,
     "Description": "Least-privilege inference for agentgateway against an Azure AI Foundry resource",
     "Actions": [],
     "NotActions": [],
     "DataActions": [
       "Microsoft.CognitiveServices/accounts/AIServices/providers/action",
       "Microsoft.CognitiveServices/accounts/OpenAI/deployments/chat/completions/action"
     ],
     "NotDataActions": [],
     "AssignableScopes": ["/subscriptions/<subscription-id>"]
   }
   ```

   The role has no control plane permissions (`Actions`), because the gateway does not call Azure Resource Manager to list deployments, read keys, or read the resource. The gateway sends requests to `https://{resourceName}.services.ai.azure.com` with a token for the `https://ai.azure.com/.default` scope. The following table shows the data plane permission (`DataActions`) that each request type requires.

   | Request type | Upstream path | Data action | Evidence |
   | -- | -- | -- | -- |
   | Chat completions | `/api/projects/{projectName}/openai/v1/chat/completions` | `Microsoft.CognitiveServices/accounts/OpenAI/deployments/chat/completions/action` | Named in the Azure permission error |
   | Claude token counting | `/anthropic/v1/messages/count_tokens` | `Microsoft.CognitiveServices/accounts/AIServices/providers/action` | Named in the Azure permission error |
   | Claude Messages | `/anthropic/v1/messages` | `Microsoft.CognitiveServices/accounts/AIServices/providers/action` | Not tested |

   If `projectName` is not set, the gateway uses the resource name as the project name in the chat completions path. For Claude Messages requests, the Azure error does not name a data action. However, Azure reports one permission check for all `POST /anthropic/v1/*` requests, so the same data action is expected to apply.

2. Create the custom role.

   ```sh
   az role definition create --role-definition foundry-inference-role.json
   ```

3. Assign the custom role to the identity that the gateway uses. Assign the role at the scope of the Foundry resource, not a Foundry project. The Claude paths are resource-level paths with no project in the URL, so a role that is assigned only to a project might not authorize Claude requests. For a managed identity, use the principal ID, also called the object ID, of the identity.

   ```sh
   az role assignment create \
     --assignee-object-id <identity-principal-id> \
     --assignee-principal-type ServicePrincipal \
     --role "agentgateway Foundry Inference" \
     --scope "/subscriptions/<subscription-id>/resourceGroups/<resource-group>/providers/Microsoft.CognitiveServices/accounts/<resource-name>"
   ```

   Role assignments can take several minutes to take effect.

4. Send a request through the gateway for each request type that you use, including Claude Messages requests. If a request fails with a `401` error, check the error message. In many cases, the message names the data action that the identity is missing, which you can add to the role.

For more information, see [Role-based access control for Microsoft Foundry](https://learn.microsoft.com/azure/foundry/concepts/rbac-foundry) and [Azure custom roles](https://learn.microsoft.com/azure/role-based-access-control/custom-roles).
