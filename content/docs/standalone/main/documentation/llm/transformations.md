---
title: Transform requests
weight: 55
description: Dynamically compute and set LLM request fields using CEL expressions.
---

Use LLM request transformations to dynamically compute and set fields in LLM requests using {{< gloss "CEL (Common Expression Language)" >}}Common Expression Language (CEL){{< /gloss >}} expressions. Transformations let you enforce policies such as capping token usage or conditionally modifying request parameters, without changing client code.

Use the following table to choose the field for what you want to change.

| What you want to change | Setting to use | Guide |
| -- | -- | -- |
| Fields that the client sent in the LLM request body, or the model segment in a provider URL path | `transformation` | [Configure LLM request transformations](#configure-llm-request-transformations) |
| Fields in the LLM request body, by the names that the provider receives after agentgateway converts the request | `finalTransformation` | [Transform requests after provider conversion](#transform-requests-after-provider-conversion) |
| A header to a fixed value | `requestHeaders`, which needs no CEL | [Example: Set the Anthropic workspace header]({{< link-hextra path="/integrations/llm/providers/anthropic/#use-claude-platform-on-aws" >}}) |
| A header to a value that is computed from the incoming request | `requestTransformation` | [Modify the HTTP request to the provider](#llm-request-transformation) |
| The complete set of headers, the whole request body, or request metadata | `requestTransformation`, with `replace`, `body`, or `metadata` | [Modify the HTTP request to the provider](#llm-request-transformation) |

To learn more about CEL, see the following resources:

- [CEL expression reference]({{< link-hextra path="/reference/cel/" >}})
- [cel.dev tutorial](https://cel.dev/tutorials/cel-get-started-tutorial)

> [!NOTE]
> Try out CEL expressions in the built-in [CEL playground]({{< link-hextra path="/reference/cel/playground/" >}}) in the agentgateway UI before using them in your configuration.

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

## Configure LLM request transformations

1. Configure a transformation that caps the completion length at 10 tokens. OpenAI clients send the completion limit as `max_tokens` or as `max_completion_tokens`. Each `transformation` entry acts only on the field that it names. The example sets one entry for each field. When a request does not set the field that an entry names, the entry has no effect. A request that sets neither field reaches the provider without a limit. You can configure the transformation in the UI or in your configuration file.

   {{< tabs >}}
   {{% tab name="UI" %}}
   1. Start agentgateway with a model that has no transformation.

      {{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}

      ```sh
      cat <<'EOF' > config.yaml
      # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
      llm:
        models:
        - name: "*"
          provider: openAI
          params:
            apiKey: "$OPENAI_API_KEY"
      EOF
      ADMIN_UI_ENABLED=true agentgateway -f config.yaml
      ```

   2. Open **LLM** > **Models** in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), such as [http://localhost:15000/ui/llm/models](http://localhost:15000/ui/llm/models). Click the **Edit model** icon for the `*` model.
   3. Expand **Advanced** > **Model policies** > **Transformation**.
   4. In the **LLM request fields** section, add each of the following fields. For each field, enter the field name and the CEL expression. Then click **Add**.
      * `max_tokens`: `min(llmRequest.max_tokens, 10)`
      * `max_completion_tokens`: `min(llmRequest.max_completion_tokens, 10)`

      {{< reuse-image src="img/ui-llm-model-transformation.png" srcDark="img/ui-llm-model-transformation-dark.png" alt="Edit model drawer with the Transformation section expanded, showing the max_tokens field set to min(llmRequest.max_tokens, 10)" >}}

   5. Click **Save model**.

   The UI writes the `transformation` map that the **Config file** tab shows. Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
   {{% /tab %}}
   {{% tab name="Config file" %}}
   1. Create a configuration file with your LLM transformation settings.
      ```yaml
      cat <<'EOF' > config.yaml
      # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
      llm:
        models:
        - name: "*"
          provider: openAI
          params:
            apiKey: "$OPENAI_API_KEY"
          transformation:
            max_tokens: "min(llmRequest.max_tokens, 10)"
            max_completion_tokens: "min(llmRequest.max_completion_tokens, 10)"
      EOF
      ```

      | Setting | Description |
      | -- | -- |
      | `transformation` | A map of LLM request field names to CEL expressions. Each key is the field to set, and each value is a CEL expression evaluated against the original request. Use the `llmRequest` variable to access the original LLM request body. When the client sends the model in the URL path, such as in a native Bedrock, Vertex AI, or Gemini request, a transformation that changes `model` rewrites the model ID in the path instead of adding a `model` field to the request body. |

      > [!NOTE]
      > Transformations take priority over `overrides` for the same field. If an expression fails to evaluate, the field is silently removed from the request.

   2. Start agentgateway.
      ```sh
      agentgateway -f config.yaml
      ```
   {{% /tab %}}
   {{< /tabs >}}

2. Send a request with `max_tokens` set to a value greater than 10. The transformation caps the value at 10 before the request reaches the LLM provider.
   ```sh
   curl -s 'http://localhost:4000/v1/chat/completions' \
   --header 'Content-Type: application/json' \
   --data '{
     "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
     "max_tokens": 5000,
     "messages": [
       {
         "role": "user",
         "content": "Tell me a short story"
       }
     ]
   }' | jq .
   ```

3. Send the same request with `max_completion_tokens` instead of `max_tokens`. The `max_completion_tokens` entry caps the value at 10.
   ```sh
   curl -s 'http://localhost:4000/v1/chat/completions' \
   --header 'Content-Type: application/json' \
   --data '{
     "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
     "max_completion_tokens": 5000,
     "messages": [
       {
         "role": "user",
         "content": "Tell me a short story"
       }
     ]
   }' | jq .
   ```

   Example output for either request, trimmed to the main fields:
   ```console {hl_lines=[2]}
   {"model":"{{< reuse "agw-docs/snippets/openai-model-version.md" >}}","usage":
   {"prompt_tokens":11,"completion_tokens":10,"total_tokens":21},
   "choices":[{"message":{"content":"Mara found the key in the",
   "role":"assistant"},"index":0,"finish_reason":"length"}],
   "object":"chat.completion"}
   ```

   In both responses, the `completion_tokens` value reflects a completion capped at 10 tokens.

## Conditionally set fields based on headers

Use a CEL expression in the model-level `transformation` field to dynamically set `max_tokens` based on the caller's identity from a request header. This example gives admin users a higher token limit than regular users.

You can configure the transformation in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
1. If agentgateway is not running yet, start it with the configuration from step 1 of [Configure LLM request transformations](#configure-llm-request-transformations).
2. Open **LLM** > **Models**, and click the **Edit model** icon for the `*` model.
3. Expand **Advanced** > **Model policies** > **Transformation**.
4. In the **LLM request fields** section, set the `max_tokens` field.
   * If the field is already in the list, click **Remove** next to it.
   * Enter `max_tokens` as the field name and `request.headers['x-user-id'] == 'admin' ? 100 : 10` as the CEL expression, and click **Add**.
5. Click **Save model**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
cat <<'EOF' > config.yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
    transformation:
      max_tokens: "request.headers['x-user-id'] == 'admin' ? 100 : 10"
EOF
```

| Setting | Description |
| -- | -- |
| `transformation` | A map of LLM request field names to CEL expressions. Each key is the field to set, and each value is a CEL expression evaluated against the original request. Use `request.headers` to access incoming HTTP headers and `llmRequest` to access the original LLM request body. When the client sends the model in the URL path, such as in a native Bedrock, Vertex AI, or Gemini request, a transformation that changes `model` rewrites the model ID in the path. |

If agentgateway is still running from the previous section, it reloads `config.yaml` automatically when you save the file. Otherwise, start agentgateway.

```sh
agentgateway -f config.yaml
```
{{% /tab %}}
{{< /tabs >}}

Send a request as an admin user and verify the response uses the higher token limit.

```sh
curl -s http://localhost:4000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "x-user-id: admin" \
  -d '{
    "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
    "messages": [{"role": "user", "content": "Tell me a story"}]
  }' | jq .
```

Send a request as a regular user and verify the response is capped at the lower token limit.

```sh
curl -s http://localhost:4000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "x-user-id: alice" \
  -d '{
    "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
    "messages": [{"role": "user", "content": "Tell me a story"}]
  }' | jq .
```

In the responses, the admin user receives up to 100 completion tokens while the regular user is capped at 10.

## Transform requests after provider conversion

The `transformation` field runs before agentgateway converts the request into the format that the provider expects. To write one, you must know how the conversion works, and you cannot change a field that the conversion itself adds.

The `finalTransformation` field runs after the conversion instead. You only need to know the shape of the target API.

The difference shows in the field names. When a client sends `max_tokens` to an OpenAI provider for a model whose name starts with `gpt-`, the conversion renames the field to `max_completion_tokens`. The provider receives the following request body.

```json
{
  "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
  "max_completion_tokens": 5000,
  "messages": [{"role": "user", "content": "Tell me a short story"}]
}
```

A `transformation` entry must target `max_tokens`, the name that the client sent. A `finalTransformation` entry must target `max_completion_tokens`, the name that the provider receives. For a model whose name does not start with `gpt-`, such as `o4-mini`, the conversion keeps the `max_tokens` name. A `finalTransformation` entry for that model targets `max_tokens`.

1. Configure a final transformation that caps the converted field and removes a field from the provider request. The `min()` expression caps `max_completion_tokens` at 10. The `fail("remove")` expression always fails to evaluate, which deletes `reasoning_effort` from the request. You can configure the transformation in the UI or in your configuration file.

   {{< tabs >}}
   {{% tab name="UI" %}}
   1. If agentgateway is not running yet, start it with a model that has no transformation.

      {{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}

      ```sh
      cat <<'EOF' > config.yaml
      # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
      llm:
        models:
        - name: "*"
          provider: openAI
          params:
            apiKey: "$OPENAI_API_KEY"
      EOF
      ADMIN_UI_ENABLED=true agentgateway -f config.yaml
      ```

   2. Open **LLM** > **Models**, and click the **Edit model** icon for the `*` model.
   3. Expand **Advanced** > **Model policies**. If the **Transformation** section has entries from a previous section, click **Remove** next to each one.
   4. Expand **Final transformation**. In the **Provider request fields** section, add each of the following fields. For each field, enter the field name and the CEL expression, and click **Add**.
      * `max_completion_tokens`: `min(llmRequest.max_completion_tokens, 10)`
      * `reasoning_effort`: `fail("remove")`

      {{< reuse-image src="img/ui-llm-model-final-transformation.png" srcDark="img/ui-llm-model-final-transformation-dark.png" alt="Edit model drawer with the Final transformation section expanded, showing max_completion_tokens and reasoning_effort provider request fields" >}}

   5. Click **Save model**.

   The UI writes the `finalTransformation` map that the **Config file** tab shows.
   {{% /tab %}}
   {{% tab name="Config file" %}}
   1. Create a configuration file with the final transformation.

      ```yaml
      cat <<'EOF' > config.yaml
      # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
      llm:
        models:
        - name: "*"
          provider: openAI
          params:
            apiKey: "$OPENAI_API_KEY"
          finalTransformation:
            max_completion_tokens: "min(llmRequest.max_completion_tokens, 10)"
            reasoning_effort: 'fail("remove")'
      EOF
      ```

      | Setting | Description |
      | -- | -- |
      | `finalTransformation` | A map of provider request field names to CEL expressions. Each key is the field to set in the converted request; each value is a CEL expression. Entries take priority over `overrides` for the same field. |

      > [!WARNING]
      > In a `finalTransformation` expression, `llmRequest` is the **converted** request body, not the request that the client sent. An expression that reads a field which the converted body does not have, such as `llmRequest.max_tokens` for an OpenAI provider, fails to evaluate. A failed expression removes the target field, so a mistyped field name silently deletes the field that you meant to set. For more information about the expression language, see the [CEL reference]({{< link-hextra path="/reference/cel/" >}}).

   2. If agentgateway is still running from a previous section, it reloads `config.yaml` automatically when you save the file. Otherwise, start agentgateway.

      ```sh
      agentgateway -f config.yaml
      ```
   {{% /tab %}}
   {{< /tabs >}}

2. Send a request that sets `max_tokens` and `reasoning_effort`. The conversion renames `max_tokens` to `max_completion_tokens`, and the transformation then caps that field at 10 and drops `reasoning_effort`.

   ```sh
   curl -s 'http://localhost:4000/v1/chat/completions' \
   --header 'Content-Type: application/json' \
   --data '{
     "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
     "max_tokens": 5000,
     "reasoning_effort": "high",
     "messages": [
       {
         "role": "user",
         "content": "Tell me a short story"
       }
     ]
   }' | jq .
   ```

   Example output:

   ```console {hl_lines=[2]}
   {"model":"{{< reuse "agw-docs/snippets/openai-model-version.md" >}}","usage":
   {"prompt_tokens":12,"completion_tokens":10,
   "total_tokens":22},"choices":
   [{"message":{"content":"Once upon a time, in a quaint
   village nestled","role":"assistant"},"index":0,
   "finish_reason":"length"}],
   "id":"chatcmpl-DHyGUsdgf2P5FidTbZIZFxdVGRfpq",
   "object":"chat.completion","created":1773175606}%
   ```

   The `completion_tokens` value reflects a completion capped at 10 tokens, which confirms that the transformation reached the converted request.

## Modify the HTTP request to the provider {#llm-request-transformation}

Use `requestTransformation` to change the HTTP request that agentgateway sends to the provider, such as its headers or metadata. For a header with a fixed value, use `requestHeaders` instead, which needs no CEL. If both set the same header, the `requestHeaders` value is sent, because `requestHeaders` runs after `requestTransformation`.

The `requestTransformation` expressions can read the HTTP request, such as `request.headers`. For parsed JSON LLM request bodies, they can read fields such as `llmRequest.model`. They can also read `llm.requestModel`, the model from the incoming URL or body before provider overrides. To change individual fields in the LLM request body, use `transformation` or `finalTransformation`. You can set either one together with `requestTransformation` on the same provider or model.

The UI has no field for `requestTransformation`. Use your configuration file for the steps in this section.

1. Create a configuration file that selects an OpenAI project from a client header. The provider default sets the `openai-project` header based on the `x-team` request header, and removes `x-team` so that it is not sent to OpenAI. The `gpt-4o-batch` model sets its own `requestTransformation`, which replaces the provider default for that model.

   > [!WARNING]
   > Because a model-level `requestTransformation` replaces the provider default completely, the model loses every setting in the default, not only the ones it overrides. In the following example, `gpt-4o-batch` repeats `remove: [x-team]`. Without that line, requests to `gpt-4o-batch` would send the `x-team` header to OpenAI.

   ```yaml
   cat <<'EOF' > config.yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   llm:
     providers:
     - name: openai-prod
       provider: openAI
       params:
         apiKey: "$OPENAI_API_KEY"
       defaults:
         requestTransformation:
           set:
             openai-project: '"x-team" in request.headers && request.headers["x-team"] == "research" ? "proj_research" : "proj_default"'
           remove:
           - x-team
     models:
     - name: gpt-4o
       provider:
         reference: openai-prod
       params:
         model: gpt-4o
     - name: gpt-4o-batch
       provider:
         reference: openai-prod
       params:
         model: gpt-4o-mini
       requestTransformation:
         set:
           openai-project: '"proj_batch"'
         remove:
         - x-team
   EOF
   ```

   | Setting | Description |
   | -- | -- |
   | `llm.providers[].defaults.requestTransformation` | The HTTP request transformation for every model that references the provider and does not set its own `requestTransformation`. |
   | `llm.models[].requestTransformation` | The HTTP request transformation for one model. If set, it replaces the provider default completely. The two are not merged. |
   | `set` | Headers to set. Each value is a CEL expression. To set a fixed string, quote the string inside the expression, such as `'"proj_batch"'`. |
   | `add` | Headers to append. Each value is a CEL expression. |
   | `remove` | Header names to remove. |
   | `replace` | A CEL expression that returns the complete set of headers. It is applied before `add`, `set`, and `remove`. |
   | `body` | A CEL expression that returns a replacement request body. The replacement happens before agentgateway converts the request to the provider format, and before `transformation` and `finalTransformation` run, so the new body must be a valid request for the API that the client called. |
   | `metadata` | Metadata values to add. Each value is a CEL expression. |

2. If agentgateway is still running from a previous section, it reloads `config.yaml` automatically when you save the file. Otherwise, start agentgateway.

   ```sh
   agentgateway -f config.yaml
   ```

## Available CEL variables

You can use these variables in your CEL transformation expressions.

| Variable | Description | Example |
|----------|-------------|---------|
| `request.headers["name"]` | Request header values | `request.headers["x-user-id"]` |
| `request.path` | Request path | `request.path` returns `/` |
| `request.method` | HTTP method | `request.method` returns `POST` |
| `llmRequest.max_tokens` | Original max_tokens from the request | `min(llmRequest.max_tokens, 100)` |
| `llmRequest.model` | Requested model name | `llmRequest.model` |

> [!NOTE]
> What `llmRequest` refers to depends on which field holds the expression. In a `transformation` entry, `llmRequest` is the request that the client sent. In a `finalTransformation` entry, `llmRequest` is the request after agentgateway converts it into the provider's format.

For a complete list of available variables and functions, see the [CEL reference documentation]({{< link-hextra path="/reference/cel/" >}}).

## Common transformation patterns

### Cap token usage

Cap the completion length that a client requests in `max_tokens` or `max_completion_tokens`. A request that sets neither field reaches the provider without a limit.

{{< tabs >}}
{{% tab name="UI" %}}
1. In **LLM** > **Models**, click the **Edit model** icon for the model, and expand **Advanced** > **Model policies** > **Transformation**.
2. In the **LLM request fields** section, add each of the following fields. For each field, enter the field name and the CEL expression. Then click **Add**.
   * `max_tokens`: `min(llmRequest.max_tokens, 1024)`
   * `max_completion_tokens`: `min(llmRequest.max_completion_tokens, 1024)`
3. Click **Save model**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
    transformation:
      max_tokens: "min(llmRequest.max_tokens, 1024)"
      max_completion_tokens: "min(llmRequest.max_completion_tokens, 1024)"
```
{{% /tab %}}
{{< /tabs >}}

### Set temperature based on headers

Allow callers to control creativity through a header while enforcing bounds.

{{< tabs >}}
{{% tab name="UI" %}}
1. In **LLM** > **Models**, click the **Edit model** icon for the model, and expand **Advanced** > **Model policies** > **Transformation**.
2. In the **LLM request fields** section, enter the following field name and CEL expression, and click **Add**.
   * `temperature`: `request.headers['x-creativity'] == 'high' ? 0.9 : 0.1`
3. Click **Save model**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
    transformation:
      temperature: "request.headers['x-creativity'] == 'high' ? 0.9 : 0.1"
```
{{% /tab %}}
{{< /tabs >}}

### Combine multiple transformations

Apply several field-level transformations in a single configuration.

{{< tabs >}}
{{% tab name="UI" %}}
1. In **LLM** > **Models**, click the **Edit model** icon for the model, and expand **Advanced** > **Model policies** > **Transformation**.
2. In the **LLM request fields** section, add each of the following fields. For each field, enter the field name and the CEL expression, and click **Add**.
   * `max_tokens`: `request.headers['x-user-tier'] == 'premium' ? 4096 : 256`
   * `temperature`: `request.headers['x-user-tier'] == 'premium' ? 0.8 : 0.3`
3. Click **Save model**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
    transformation:
      max_tokens: "request.headers['x-user-tier'] == 'premium' ? 4096 : 256"
      temperature: "request.headers['x-user-tier'] == 'premium' ? 0.8 : 0.3"
```
{{% /tab %}}
{{< /tabs >}}

## Next steps

- Learn about [CEL expressions]({{< link-hextra path="/reference/cel/" >}}) for advanced expression logic.
- Set up [authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}) to use JWT claims in transformations.
