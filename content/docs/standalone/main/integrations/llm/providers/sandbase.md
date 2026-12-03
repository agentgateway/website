---
title: SandBase
weight: 20
description: Route agentgateway LLM traffic to models available through the SandBase OpenAI-compatible API.
---

Configure [SandBase](https://www.sandbase.ai) as an LLM provider in agentgateway. SandBase serves models from several vendors through an OpenAI-compatible Chat Completions API at `https://api.sandbase.ai/v1`. Agentgateway has no first-class `sandbase` provider, so this page uses a [custom provider]({{< link-hextra path="/integrations/llm/providers/custom/" >}}) with the `completions` format.

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

You also need a SandBase API key. You can create one in the [SandBase console](https://www.sandbase.ai/console/keys).

## Configuration

{{< reuse "agw-docs/snippets/review-configuration.md" >}}

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "sandbase/*"
    provider:
      custom:
        formats:
        - type: completions
    params:
      apiKey: "$SANDBASE_API_KEY"
      baseUrl: "https://api.sandbase.ai/v1"
    transformation:
      model: llmRequest.model.stripPrefix("sandbase/")
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `name` | The model name to match in incoming requests. When a client sends `"model": "<name>"`, the request is routed to this provider. The `sandbase/*` pattern matches any model name that starts with `sandbase/`. |
| `provider.custom.formats` | The API formats that the upstream supports. SandBase serves the Chat Completions API, so the list contains `completions`. With no `path` set, requests go to `<baseUrl>/chat/completions`. |
| `params.model` | Optional. If set, this model is used for all requests. If not set, the request must include the model to use. |
| `params.apiKey` | Your SandBase API key. You can reference environment variables using the `$VAR_NAME` syntax. Agentgateway sends the key as a bearer token in the `Authorization` header. |
| `params.baseUrl` | The SandBase API base URL, `https://api.sandbase.ai/v1`. Agentgateway uses TLS because the URL starts with `https://`. |
| `transformation.model` | Removes the `sandbase/` prefix from the model name before the request is forwarded, so SandBase receives its own model name. SandBase model names include the vendor, such as `openai/gpt-5.4-mini` or `anthropic/claude-sonnet-5`. |

For the list of model names, see [SandBase models](https://www.sandbase.ai/models).

## Example request

1. Set your API key in the `SANDBASE_API_KEY` environment variable before you start agentgateway.

   ```sh
   export SANDBASE_API_KEY='<your-api-key>'
   ```

2. After running agentgateway with the configuration from the previous section, send an OpenAI-compatible request to the `v1/chat/completions` endpoint.

   ```bash
   curl -X POST http://localhost:4000/v1/chat/completions \
     -H "Content-Type: application/json" \
     -d '{
       "model": "sandbase/openai/gpt-5.4-mini",
       "messages": [{"role": "user", "content": "Hello from SandBase!"}]
     }'
   ```
