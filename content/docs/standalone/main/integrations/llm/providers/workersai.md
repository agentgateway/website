---
title: Cloudflare Workers AI
weight: 20
icon: /integrations/providers/bw/workersai.svg
description: Route agentgateway LLM traffic to models served by Cloudflare Workers AI.
---

Configure [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) as an LLM provider in agentgateway. The `workersai` provider sends Chat Completions and Embeddings requests to the OpenAI-compatible endpoints of your Cloudflare account. Agentgateway converts Messages and Responses requests to Chat Completions.

Workers AI model names start with `@cf/`, such as `@cf/meta/llama-3.1-8b-instruct`.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Get your Cloudflare account ID and an API token that can use Workers AI. For steps, see the [Cloudflare docs](https://developers.cloudflare.com/workers-ai/get-started/rest-api/).

## Configuration

The base URL includes your account ID, so the provider has no default. If you do not set `params.baseUrl`, the configuration fails to load.

{{< tabs >}}
{{% tab name="UI" %}}
To add the model in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same model as the **Config file** tab.

1. Set your API token in the `CLOUDFLARE_API_TOKEN` environment variable. The UI checks that the variable exists when you save the model.

   ```sh
   export CLOUDFLARE_API_TOKEN='<your-api-token>'
   ```

2. {{< reuse "agw-docs/standalone/llm/providers/ui-start-empty-llm.md" >}}
3. Open **LLM** > **Models**, such as [http://localhost:15000/ui/llm/models](http://localhost:15000/ui/llm/models), and click **Add model**.
4. Under **Provider**, click **Cloudflare Workers AI**.
5. Under **Connect**, select **Read from an environment variable** for the key, and enter `CLOUDFLARE_API_TOKEN`. {{< reuse "agw-docs/standalone/llm/providers/ui-connect-env-key.md" >}}
6. Click **Continue**.
7. Under **Models**, keep **All models**, which matches `workersai/*`.

   {{< reuse "agw-docs/standalone/llm/providers/ui-models-all.md" >}}

8. Click the **Raw** icon (`<>`) in the drawer header. The form has no field for the base URL, and the save fails without one. In `params`, set `baseUrl` to `https://api.cloudflare.com/client/v4/accounts/<account_id>/ai/v1`, and replace `<account_id>` with your account ID.
9. Click **Save model**.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
Replace `<account_id>` with your Cloudflare account ID.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "workersai/*"
    provider: workersai
    params:
      baseUrl: "https://api.cloudflare.com/client/v4/accounts/<account_id>/ai/v1"
      apiKey: "$CLOUDFLARE_API_TOKEN"
    transformation:
      model: llmRequest.model.stripPrefix("workersai/")
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `name` | The model name to match in incoming requests. The `workersai/*` pattern matches any model name that starts with `workersai/`. |
| `provider` | The LLM provider, set to `workersai`. |
| `params.baseUrl` | Required. The OpenAI-compatible base URL of your Cloudflare account. |
| `params.apiKey` | Your Cloudflare API token. You can reference environment variables using the `$VAR_NAME` syntax. |
| `params.model` | Optional. If set, this model is used for all requests. If not set, the request must include the model to use. |
| `transformation.model` | Removes the `workersai/` prefix from the model name before the request is forwarded. |
{{% /tab %}}
{{< /tabs >}}

## Example requests

After you run agentgateway with the configuration from the previous section, send an OpenAI-compatible request to the `/v1/chat/completions` endpoint.

```bash
curl -X POST http://localhost:4000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "workersai/@cf/meta/llama-3.1-8b-instruct",
    "messages": [{"role": "user", "content": "Hello from Workers AI!"}]
  }'
```

To create embeddings, send a request with an embedding model to the `/v1/embeddings` endpoint.

```bash
curl -X POST http://localhost:4000/v1/embeddings \
  -H "Content-Type: application/json" \
  -d '{
    "model": "workersai/@cf/baai/bge-base-en-v1.5",
    "input": "Hello from Workers AI!"
  }'
```
