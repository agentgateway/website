---
title: Databricks
weight: 20
icon: /integrations/providers/bw/databricks.svg
description: Route agentgateway LLM traffic to models served by the Databricks AI Gateway.
---

Configure [Databricks](https://docs.databricks.com/aws/en/ai-gateway/) as an LLM provider in agentgateway. The `databricks` provider sends requests to the AI Gateway endpoints of your Databricks workspace.

Databricks model names are Unity Catalog names, such as `system.ai.claude-sonnet-4-5`.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Get the host of your Databricks workspace, such as `my-workspace.cloud.databricks.com`.
3. Create a Databricks access token that can query the models.

## Configuration

You can add the model in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
To add the model in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same model as the **Config file** tab.

1. Set your access token in the `DATABRICKS_TOKEN` environment variable. The UI checks that the variable exists when you save the model.

   ```sh
   export DATABRICKS_TOKEN='<your-access-token>'
   ```

2. {{< reuse "agw-docs/standalone/llm/providers/ui-start-empty-llm.md" >}}
3. Open **LLM** > **Models**, such as [http://localhost:15000/ui/llm/models](http://localhost:15000/ui/llm/models), and click **Add model**.
4. From the **Provider** dropdown, select **Databricks**.
5. Keep the default `databricks/*` in the **Incoming model match** field.
6. In the **Workspace** field, enter your workspace host, such as `my-workspace.cloud.databricks.com`.
7. For the **Databricks credentials**, keep **Access token**. Select **Env var**, and enter `DATABRICKS_TOKEN`.
8. For **Outgoing model**, keep **Strip databricks/**. This option removes the `databricks/` prefix before the request is forwarded. To send every request to one model instead, select **Explicit**, and enter the model name. This option sets `params.model`.
9. Click **Save model**.

{{< reuse "agw-docs/standalone/llm/providers/ui-add-model-notes.md" >}}
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "databricks/*"
    provider: databricks
    params:
      databricksWorkspace: my-workspace.cloud.databricks.com
      apiKey: "$DATABRICKS_TOKEN"
    transformation:
      model: llmRequest.model.stripPrefix("databricks/")
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `name` | The model name to match in incoming requests. The `databricks/*` pattern matches any model name that starts with `databricks/`. |
| `provider` | The LLM provider, set to `databricks`. |
| `params.databricksWorkspace` | Required. Your workspace host, or the workspace URL. |
| `params.apiKey` | Your Databricks access token. You can reference environment variables using the `$VAR_NAME` syntax. |
| `params.model` | Optional. If set, this model is used for all requests. If not set, the request must include the model to use. |
| `transformation.model` | Removes the `databricks/` prefix from the model name before the request is forwarded. |
{{% /tab %}}
{{< /tabs >}}

## Example requests

After you run agentgateway with the configuration from the previous section, send an OpenAI-compatible request to the `/v1/chat/completions` endpoint.

```bash
curl -X POST http://localhost:4000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "databricks/system.ai.claude-sonnet-4-5",
    "messages": [{"role": "user", "content": "Hello from Databricks!"}]
  }'
```

To create embeddings, send a request with an embedding model to the `/v1/embeddings` endpoint.

```bash
curl -X POST http://localhost:4000/v1/embeddings \
  -H "Content-Type: application/json" \
  -d '{
    "model": "databricks/system.ai.gte-large-en",
    "input": "Hello from Databricks!"
  }'
```

## Endpoints by model family {#model-families}

The gateway picks the Databricks endpoint from the client request format and the model family. It reads the family from the last part of the model name. A `databricks-` prefix on that part is ignored.

| Model family | Chat Completions | Messages | Responses |
| -- | -- | -- | -- |
| Claude, `claude*` | Converted to Messages | Sent as Messages | Sent as Responses |
| Gemini, `gemini*` | Converted to `generateContent` | Converted to `generateContent`, or to Responses when streamed | Sent as Responses |
| All others | Sent as Chat Completions | Converted to Responses | Sent as Responses |

Embeddings requests are sent to Databricks without conversion. Token counts are local estimates. Rerank requests are rejected with a `400` response.

If you create your own model service in Unity Catalog, its name might not start with the family. The gateway then handles the model as one of the other models.

## Use a service principal {#service-principal}

Instead of an access token, the gateway can request short-lived tokens as a Databricks [service principal](https://docs.databricks.com/aws/en/dev-tools/auth/oauth-m2m). Remove `params.apiKey`, and set the `oauthClientCredentials` method in `auth`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "databricks/*"
    provider: databricks
    params:
      databricksWorkspace: my-workspace.cloud.databricks.com
    auth:
      oauthClientCredentials:
        host: https://my-workspace.cloud.databricks.com/oidc/v1/token
        clientAuth:
          method: clientSecretBasic
          clientId: "$DATABRICKS_CLIENT_ID"
          clientSecret: "$DATABRICKS_CLIENT_SECRET"
        scopes:
        - ai-gateway
    transformation:
      model: llmRequest.model.stripPrefix("databricks/")
```

In the UI, select **Service principal** for the **Databricks credentials**. For all fields, see [Client credentials grant]({{< link-hextra path="/documentation/configuration/security/backend-authn/token-exchange/standard/#client-credentials" >}}).
