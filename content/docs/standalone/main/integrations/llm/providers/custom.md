---
title: Custom
weight: 99
description: Configure agentgateway for providers without built-in support that use an LLM API format.
aliases:
  - ../../../llm/providers/openai-compatible
  - ../../../documentation/llm/providers/openai-compatible
---

Use this page for providers that use an LLM API format but do not have first-class `provider:` support. For built-in providers such as [Baseten]({{< link-hextra path="/integrations/llm/providers/baseten/" >}}), [Cerebras]({{< link-hextra path="/integrations/llm/providers/cerebras/" >}}), [Cloudflare Workers AI]({{< link-hextra path="/integrations/llm/providers/workersai/" >}}), [Cohere]({{< link-hextra path="/integrations/llm/providers/cohere/" >}}), [CoreWeave Serverless Inference]({{< link-hextra path="/integrations/llm/providers/coreweave/" >}}), [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}), [DeepInfra]({{< link-hextra path="/integrations/llm/providers/deepinfra/" >}}), [DeepSeek]({{< link-hextra path="/integrations/llm/providers/deepseek/" >}}), [Fireworks AI]({{< link-hextra path="/integrations/llm/providers/fireworks/" >}}), [GitHub Copilot]({{< link-hextra path="/integrations/llm/providers/copilot/" >}}), [Groq]({{< link-hextra path="/integrations/llm/providers/groq/" >}}), [Hugging Face]({{< link-hextra path="/integrations/llm/providers/huggingface/" >}}), [Meta]({{< link-hextra path="/integrations/llm/providers/meta/" >}}), [Mistral]({{< link-hextra path="/integrations/llm/providers/mistral/" >}}), [Nebius Token Factory]({{< link-hextra path="/integrations/llm/providers/nebius/" >}}), [OpenRouter]({{< link-hextra path="/integrations/llm/providers/openrouter/" >}}), [Perplexity]({{< link-hextra path="/integrations/llm/providers/perplexity/" >}}), [Together AI]({{< link-hextra path="/integrations/llm/providers/togetherai/" >}}), [TypeSafe]({{< link-hextra path="/integrations/llm/providers/typesafe/" >}}), [xAI]({{< link-hextra path="/integrations/llm/providers/xai/" >}}), and [Ollama]({{< link-hextra path="/integrations/llm/providers/ollama/" >}}), use the dedicated provider pages instead.

> [!NOTE]
> Many providers provide "OpenAI compatible" or "Anthropic compatible" endpoints.
> While these _can_ be used with `provider: openai`/`provider: anthropic` and a customized `baseUrl`, prefer to use `provider: custom`.
>
> Using a specific vendor's provider may introduce semantics specific to that provider.

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

You also need the following prerequisites.

- An API key for your chosen provider, unless you are pointing to a local endpoint such as vLLM or LM Studio.

## Configuring a custom provider

With a custom provider, you provide the API endpoint and a list of formats it supports.
Agentgateway will automatically handle mapping between the incoming format and the supported formats.

The `formats` list controls request conversion. When a Messages request is converted to Responses, extended-thinking history is dropped without an error. To preserve it across turns, declare `completions` and omit `responses`.

Declare only the formats that the upstream server supports. For example, include `responses` only if the server supports `/v1/responses`. Include `decisions` only if the server supports `/v1/decisions`. For the conversion that each `formats` combination uses, see [Provider format conversion]({{< link-hextra path="/documentation/llm/api-types/messages/#provider-format-conversion" >}}).

Audio, image, and OCR requests are forwarded to the provider without conversion, even if you do not declare their formats. To set a custom `path` for one of these request types, declare its format, such as `transcription`, `speech`, `audioTranslation`, `imageGeneration`, `imageEdit`, `imageVariation`, or `ocr`.

Chat Completions requests can also use a provider that declares `responses`. In the conversion order, this format comes after native Chat Completions and Messages formats. For the fields and features that the conversion supports, see [Chat Completions clients on Responses providers]({{< link-hextra path="/documentation/llm/api-types/responses/#chat-completions-clients-on-responses-providers" >}}).

When a provider declares `messages` and omits `responses` and `completions`, agentgateway converts an OpenAI Responses request to Messages. For the supported fields, see [Requests converted to the Messages format]({{< link-hextra path="/documentation/llm/api-types/responses/#requests-converted-to-messages" >}}).

When a provider declares `completions` and omits `responses`, agentgateway converts an OpenAI Responses request to Chat Completions. The conversion sends user message media as Chat Completions content parts. An `input_image` part becomes an `image_url` part and keeps `detail` and `prompt_cache_breakpoint`. An `input_file` part becomes a `file` part when the request sets `file_data`, `file_id`, or a data URL in `file_url`. The `file` part keeps `filename` and `prompt_cache_breakpoint`. If the Responses request does not have function tools after conversion, including when it has an empty `tools` list, the converted request omits `tools`, `tool_choice`, and `parallel_tool_calls`.

{{< reuse "agw-docs/snippets/responses-to-completions-request.md" >}}

The conversion rejects an `input_image` without `image_url`, such as an image that sets only `file_id`. It also rejects an `input_file` that has no `file_data`, no `file_id`, and no data URL in `file_url`. A remote URL in `file_url` is not fetched. An image or file in a system, developer, or assistant message is rejected too. If the upstream is the OpenAI Chat Completions API, a user message that has both a file part and an image with a `prompt_cache_breakpoint` is rejected by OpenAI.

The built-in [Gemini]({{< link-hextra path="/integrations/llm/providers/gemini/#responses-images-files" >}}) and [Vertex AI]({{< link-hextra path="/integrations/llm/providers/vertex/#responses-images-files" >}}) providers also convert Responses requests, with different file rules.

Use `systemOne` for a TypeSafe SystemOne upstream that serves `/v1/systemone`. With `systemOne`, OpenAI Decisions requests from `/v1/decisions` go to `/v1/systemone` on the upstream. The conversion returns the upstream response in the Decisions format. The conversion also works in the other direction: SystemOne requests from `/v1/systemone` can go to a `decisions` upstream. When a provider declares both formats, agentgateway prefers `systemOne` for SystemOne requests and `decisions` for Decisions requests.

An error such as `failed to parse Messages request` names the route type that parsed the client request before provider conversion. Check that the request path maps to the expected route type and that the body matches that format.

Converted response usage follows the API format that the client called. Messages responses use Anthropic usage conventions. In that format, `usage.input_tokens` excludes prompt-cache tokens. Chat Completions and Responses replies use OpenAI usage conventions. In those formats, the main input count includes prompt-cache tokens. When a Gemini OpenAI-compatible response reports reasoning tokens separately from `usage.completion_tokens`, converted Messages and Responses replies include visible output and reasoning tokens in `usage.output_tokens`.

{{< reuse "agw-docs/snippets/completions-to-responses-reply.md" >}}

The `formats` list is optional. A model without it accepts only requests on paths that are forwarded to the provider without format conversion, such as `/v1/ocr`, `/v1/images/generations`, and `/v1/responses/compact`. A request in an LLM API format has no format to convert to and is rejected. Examples include chat completions, messages, and SystemOne requests.

The following example configures a provider that exposes a Chat Completions API at the standard path.

{{< tabs >}}
{{% tab name="UI" %}}
To add the model in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same model as the **Config file** tab.

1. Set your API key in the `PERPLEXITY_API_KEY` environment variable. The UI checks that the variable exists when you save the model.

   ```sh
   export PERPLEXITY_API_KEY='<your-api-key>'
   ```

2. {{< reuse "agw-docs/standalone/llm/providers/ui-start-empty-llm.md" >}}
3. Open **LLM** > **Models**, such as [http://localhost:15000/ui/llm/models](http://localhost:15000/ui/llm/models), and click **Add model**.
4. Under **Provider**, click **Custom**.
5. Under **Connect**, select **Read from an environment variable** for the key, and enter `PERPLEXITY_API_KEY`. {{< reuse "agw-docs/standalone/llm/providers/ui-connect-env-key.md" >}}
6. In the **Custom provider** section, enter `https://api.perplexity.ai` for the **Base URL**.
7. In the **Route formats** list, keep **Chat completions (/chat/completions)** selected. Select any other format that the upstream supports, and optionally enter a path override for it.
8. Click **Continue**.
9. Under **Models**, select **Custom**, and keep `custom/*` for the **Incoming model match**. For the **Outgoing model**, select **Explicit**, and enter `llama-3.1-sonar-large-128k-online`.

   {{< reuse-image src="img/ui-llm-add-model-custom-perplexity.png" srcDark="img/ui-llm-add-model-custom-perplexity-dark.png" alt="Connect step of the Add model drawer for a custom provider, with PERPLEXITY_API_KEY as the environment variable for the API key, https://api.perplexity.ai as the base URL, and the Chat completions route format selected" >}}

10. Click **Save model**.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
cat > /tmp/test-custom-provider.yaml << 'EOF'
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "custom/*"
    provider:
      custom:
        formats:
          # Indicate this provider supports the completions API. With no `path` specified, this defaults to <baseUrl>/chat/completions
          - type: completions
          # Indicate this provider supports the messages API, on a custom path /messages-api
          # - type: messages
          #   path: /messages-api
          # All possible APIs:
          # - type: embeddings
          # - type: responses
          # - type: realtime
          # - type: anthropicTokenCount
          # - type: generateContent
          # - type: geminiCountTokens
          # - type: rerank
          # - type: decisions
          # - type: systemOne
          # - type: transcription
          # - type: speech
          # - type: audioTranslation
          # - type: imageGeneration
          # - type: imageEdit
          # - type: imageVariation
          # - type: ocr
    params:
      apiKey: "$CUSTOM_PROVIDER_API_KEY"
      model: example-chat-model
      baseUrl: "https://api.example.com"
EOF
```
{{% /tab %}}
{{< /tabs >}}
