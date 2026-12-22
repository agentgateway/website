---
title: Gemini
weight: 15
icon: /integrations/providers/bw/gemini.svg
description: Route agentgateway LLM traffic to Google Gemini models.
---

Configure Google Gemini as an LLM provider in agentgateway.

## Configuration

You can add the model in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
To add the model in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same model as the **Config file** tab.

1. Set your API key in the `GEMINI_API_KEY` environment variable. The UI checks that the variable exists when you save the model.

   ```sh
   export GEMINI_API_KEY='<your-api-key>'
   ```

2. {{< reuse "agw-docs/standalone/llm/providers/ui-start-empty-llm.md" >}}
3. Open **LLM** > **Models**, such as [http://localhost:15000/ui/llm/models](http://localhost:15000/ui/llm/models), and click **Add model**.
4. From the **Provider** dropdown, select **Gemini**.
5. Keep the default `gemini/*` in the **Incoming model match** field.
6. For the **Provider API key**, select **Env var**, and enter `GEMINI_API_KEY`.
7. For **Outgoing model**, keep **Strip gemini/**. This option removes the `gemini/` prefix before the request is forwarded. To send every request to one model instead, select **Explicit**, and enter the model name. This option sets `params.model`.

   {{< reuse-image src="img/ui-llm-add-model-gemini-prefix.png" srcDark="img/ui-llm-add-model-gemini-prefix-dark.png" alt="Add model drawer with Gemini selected as the provider, gemini/* as the incoming model match, and GEMINI_API_KEY as the environment variable for the provider API key" >}}

8. Click **Save model**.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "gemini/*"
    provider: gemini
    params:
      apiKey: "$GEMINI_API_KEY"
    transformation:
      model: llmRequest.model.stripPrefix("gemini/")
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `name` | The model name to match in incoming requests. When a client sends `"model": "<name>"`, the request is routed to this provider. The `gemini/*` pattern matches any model name that starts with `gemini/`. |
| `provider` | The LLM provider, set to `gemini` for Google Gemini models. |
| `params.model` | The specific Gemini model to use. If set, this model is used for all requests. If not set, the request must include the model to use. |
| `params.apiKey` | The Gemini API key for authentication. You can reference environment variables using the `$VAR_NAME` syntax. On native Gemini, Interactions API, and passthrough requests, agentgateway sends a Google API key, one that starts with `AIza` or `AQ.`, in the `x-goog-api-key` header instead of the `Authorization: Bearer` header. |
| `transformation.model` | Removes the `gemini/` prefix from the model name before the request is forwarded, so the provider receives its own model name. |
{{% /tab %}}
{{< /tabs >}}

{{< reuse "agw-docs/snippets/gemini-reasoning-effort.md" >}}

For Gemma 4 models, `none`, `minimal`, and `low` use `thinkingLevel: "minimal"`, and `medium`, `high`, `xhigh`, and `max` use `thinkingLevel: "high"`.

## Stream Chat Completions responses {#stream-chat-completions-responses}

When a Chat Completions request sets `"stream": true`, agentgateway sends the request to Gemini's native `streamGenerateContent` endpoint and returns OpenAI-compatible server-sent event chunks. Streamed replies can include text, `reasoning_content`, tool calls, and `service_tier`. When Gemini reports usage, the stream includes one final `usage` chunk before `data: [DONE]`.

## Use Decisions and SystemOne {#decisions}

Gemini decision models, such as `gemini-decision-1`, can answer OpenAI Decisions (`/v1/decisions`) and TypeSafe SystemOne (`/v1/systemone`) requests. Agentgateway converts both formats to the Gemini Decisions API (`/v1beta/decisions`) and converts the answers back to the client's format. The conversion is best effort.

With the `llm` configuration, both paths are mapped automatically. Add a model entry for the decision model.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: gemini-decision-1
    provider: gemini
    params:
      apiKey: "$GEMINI_API_KEY"
```

Send a Decisions request.

```sh
curl "localhost:4000/v1/decisions" -H content-type:application/json -d '{
  "model": "gemini-decision-1",
  "input": [{"role": "user", "content": [{"type": "input_text", "text": "The package was left in the rain and the box is soaked through."}]}],
  "questions": [{"type": "predicate", "name": "visible_damage", "instructions": "Does the customer report visible damage to the package?"}]
}' | jq
```

Example output:

```json
{
  "model": "gemini-decision-1",
  "answers": [
    {"type": "predicate", "name": "visible_damage", "probability": 0.64}
  ],
  "usage": {"input_tokens": 156, "output_tokens": 0, "total_tokens": 156, ...}
}
```

For the supported request content, see [Decisions]({{< link-hextra path="/documentation/llm/api-types/decisions/#supported-providers" >}}).

## Use structured outputs {#structured-outputs}

{{< reuse "agw-docs/snippets/gemini-structured-outputs.md" >}}

```sh
curl "localhost:4000/v1/chat/completions" -H content-type:application/json -d '{
  "model": "gemini/gemini-2.5-flash",
  "messages": [
    {
      "role": "user",
      "content": "Return one calendar event for tomorrow."
    }
  ],
  "response_format": {
    "type": "json_schema",
    "json_schema": {
      "name": "calendar_event",
      "strict": true,
      "schema": {
        "$defs": {
          "CalendarEvent": {
            "type": "object",
            "additionalProperties": false,
            "properties": {
              "name": { "type": "string" },
              "date": { "type": "string" }
            },
            "required": ["name", "date"]
          }
        },
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "event": { "$ref": "#/$defs/CalendarEvent" }
        },
        "required": ["event"]
      }
    }
  }
}' | jq
```

Example output, in which `content` is a JSON string that matches the schema:

```json
{
  "model": "gemini-2.5-flash",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "{\"event\":{\"name\":\"Team sync\",\"date\":\"2026-11-25\"}}"
      },
      "finish_reason": "stop"
    }
  ],
  ...
}
```

## Send images and files in Responses requests {#responses-images-files}

For Gemini, agentgateway converts an OpenAI Responses request to Chat Completions. Gemini has no Chat Completions `file` part, so the conversion sends both images and files as `image_url` parts.

- An `input_image` part must set `image_url`.
- An `input_file` part must carry the file as a base64 data URL, such as `data:application/pdf;base64,<base64>`, in `file_data` or `file_url`. The `filename` is not sent.

The conversion rejects a file that sets only `file_id`, a `file_data` value that is not a data URL, and a remote URL in `file_url`. It also rejects an image or file in a system, developer, or assistant message.
