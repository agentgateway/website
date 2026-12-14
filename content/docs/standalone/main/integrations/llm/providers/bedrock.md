---
title: Amazon Bedrock
weight: 15
icon: /integrations/providers/bw/bedrock.svg
description: Route agentgateway LLM traffic to foundation models on Amazon Bedrock.
---

Configure Amazon Bedrock as an LLM provider in agentgateway.

> [!NOTE]
> Bedrock excludes cached tokens from the input count that it reports. The CEL field `llm.inputTokens` adds them back, so telemetry, metrics, and token-based limits count a cache-heavy request higher than the number that Bedrock reports. To read the Bedrock number itself, use `llm.providerInputTokens`. For more information, see [Token usage fields]({{< link-hextra path="/documentation/llm/observability/#token-usage-fields" >}}).

> [!NOTE]
> Agentgateway accepts requests in one of the supported [API formats]({{< link-hextra path="/documentation/llm/api-types/" >}}) (such as the `/v1/chat/completions` request body shape) and returns responses in that format.
> The proxy translates between these formats and Bedrock formats internally by using the Runtime and Mantle endpoints.
> Directly sending `Converse` or `Invoke` request shapes are not directly supported; see [passthrough](#passthrough) for more information if you need these APIs.

When agentgateway converts a request for Bedrock, it turns the prompt-cache markers in the request into Bedrock cache points, including markers on content that the conversion does not send. The marker that the conversion reads depends on the request format as shown in the following table.

| Request format | Marker on a content part or block | Cache point TTL |
|---|---|---|
| `/v1/chat/completions` | OpenAI `prompt_cache_breakpoint`, such as `"prompt_cache_breakpoint": {"mode": "explicit"}` | 5 minutes, the Bedrock default |
| `/v1/responses` | OpenAI `prompt_cache_breakpoint`, such as `"prompt_cache_breakpoint": {"mode": "explicit"}` | 5 minutes, the Bedrock default |
| `/v1/messages` | Anthropic `cache_control`, such as `"cache_control": {"type": "ephemeral"}` | The `cache_control.ttl` value, or 5 minutes if you omit `ttl` |

Agentgateway converts every request that goes through the Bedrock Converse API, and every `/v1/chat/completions` request to an `anthropic.claude*` model. When a request already uses a native format that the model accepts, such as a `/v1/messages` request to a Claude model or a `/v1/chat/completions` request to an `openai.*` model, agentgateway forwards the request body unchanged, including any `cache_control` or `prompt_cache_breakpoint` markers. Bedrock then applies the markers that the model accepts. For more information about which endpoint and format a request uses, see [Bedrock Mantle](#bedrock-mantle).

For `/v1/responses` requests to Anthropic models on Bedrock Converse, the conversion sends `safety_identifier` as Anthropic `metadata.user_id`. The conversion does not send the Responses `metadata` object, because Anthropic accepts only `user_id` in that field.

When agentgateway converts a request to the Bedrock Converse format, see [Converting to the Bedrock Converse format]({{< link-hextra path="/documentation/llm/api-types/messages/#converting-to-the-bedrock-converse-format" >}}) for where a marker on dropped content goes. In converted `/v1/chat/completions` requests, a text part that contains only whitespace is not sent. With the Converse format, the marker on that text part moves to the end of the content before the text part in the same message. When agentgateway converts the request to the Anthropic Messages format instead, the marker is dropped.

Do not send Anthropic-style `cache_control` markers in `/v1/chat/completions` requests that agentgateway converts, such as requests to Claude models. The Chat Completions conversion ignores `cache_control`, so no cache marker reaches Bedrock and Bedrock does not cache the prompt. The request still succeeds, and agentgateway does not return an error or log a warning. To check that caching is active, send the same request twice and compare the `gen_ai.usage.cache_creation.input_tokens` and `gen_ai.usage.cache_read.input_tokens` fields in the agentgateway request log. The second request reports cache read tokens when Bedrock reuses the cached prompt.

If a request already has prompt-cache markers, the `promptCaching` policy adds no cache points. For more information, see [Prompt caching]({{< link-hextra path="/documentation/configuration/traffic-management/llm/#prompt-caching" >}}).

## Authentication

Before you can use Bedrock as an LLM provider, you must authenticate by using the standard [AWS authentication sources](https://docs.aws.amazon.com/sdkref/latest/guide/creds-config-files.html).
Agentgateway will automatically detect the local ambient credentials, but these can be explicitly configured with `auth.aws`.

## Configuration

You can add the model in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
To add the model in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same model as the **Config file** tab.

1. Set up AWS credentials in the terminal where you run agentgateway, such as an AWS profile or environment variables.
2. {{< reuse "agw-docs/standalone/llm/providers/ui-start-empty-llm.md" >}}
3. Open **LLM** > **Models**, such as [http://localhost:15000/ui/llm/models](http://localhost:15000/ui/llm/models), and click **Add model**.
4. From the **Provider** dropdown, select **Amazon Bedrock**.
5. Keep the default `bedrock/*` in the **Incoming model match** field.
6. Keep **Ambient** for the **AWS credentials**. To enter an access key instead, select **Static**. This option writes the key to an `auth.aws` block.
7. For the **AWS region**, enter or select `us-west-2`.
8. Keep **Prefer Runtime**, the default, in the **Bedrock endpoint** dropdown. The UI saves `params.bedrockEndpointPreference` only after you select a value. For more information, see [Bedrock Mantle](#bedrock-mantle).
9. For **Outgoing model**, keep **Strip bedrock/**. This option removes the `bedrock/` prefix before the request is forwarded. To send every request to one model instead, select **Explicit**, and enter the model ID. This option sets `params.model`.

   {{< reuse-image src="img/ui-llm-add-model-bedrock-runtime.png" srcDark="img/ui-llm-add-model-bedrock-runtime-dark.png" alt="Add model drawer with Amazon Bedrock selected as the provider, bedrock/* as the incoming model match, Ambient as the AWS credentials, us-west-2 as the AWS region, and Prefer Runtime as the Bedrock endpoint" >}}

10. Click **Save model**.

The UI writes `bedrockEndpointPreference: runtimePreferred` in addition to the fields in the **Config file** tab. Runtime is also the default when the field is not set, so both configurations behave the same.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "bedrock/*"
    provider: bedrock
    params:
      awsRegion: us-west-2
    transformation:
      model: llmRequest.model.stripPrefix("bedrock/")
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `name` | The model name to match in incoming requests. When a client sends `"model": "<name>"`, the request is routed to this provider. The `bedrock/*` pattern matches any model name that starts with `bedrock/`. |
| `provider` | The LLM provider, set to `bedrock` for Amazon Bedrock models. |
| `params.model` | The specific Bedrock model to use. If set, this model is used for all requests. If not set, the request must include the model to use. |
| `params.awsRegion` | The AWS region where the Bedrock model is hosted. |
| `transformation.model` | Removes the `bedrock/` prefix from the model name before the request is forwarded, so the provider receives its own model name. |
{{% /tab %}}
{{< /tabs >}}

## Passthrough

If your applications directly use the AWS `Converse` or `Invoke` APIs, Agentgateway cannot translate these APIs to other providers. However, it can pass the request through to Bedrock itself following the [passthrough]({{< link-hextra path="/documentation/llm/api-types/passthrough/" >}}) approach. This approach can also provide telemetry data for these requests.

> [!WARNING]
> Do not set `passthrough` on a Bedrock model that also serves requests in another format, such as `/v1/chat/completions` or `/v1/messages`. The `passthrough` setting takes precedence over endpoint detection. For example, with `passthrough: detect`, a `/v1/chat/completions` request is forwarded to Bedrock unchanged instead of being converted to a Converse request. For more information, see [Passthrough and endpoint detection]({{< link-hextra path="/documentation/configuration/traffic-management/llm/#llm-passthrough-precedence" >}}).

1. Configure the Bedrock model. Requests to the native Bedrock paths, such as `/model/{modelId}/converse` and `/model/{modelId}/invoke`, are passed through by default, and agentgateway still records token usage when it can read it from the response. You do not need to set `passthrough` on the model.

   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   llm:
     models:
     - name: us.anthropic*
       provider: bedrock
       params:
         awsRegion: us-west-2
   ```

2. Send native Converse or Invoke requests.

   {{< tabs >}}
   {{% tab name="Converse" %}}

   ```python
   import json

   import boto3

   client = boto3.client(
       'bedrock-runtime',
       region_name='us-west-2',
       endpoint_url='http://localhost:4000',
   )
   response = client.converse(
       modelId='us.anthropic.claude-sonnet-4-6',
       messages=[
           {
               'role': 'user',
               'content': [{'text': 'give 1 word answer'}]
           }
       ]
   )
   print('converse response:')
   print(response)
   ```

   {{% /tab %}}
   {{% tab name="Invoke" %}}

   ```python
   import json

   import boto3

   client = boto3.client(
       'bedrock-runtime',
       region_name='us-west-2',
       endpoint_url='http://localhost:4000',
   )
   response = client.invoke_model(
       modelId='us.anthropic.claude-sonnet-4-6',
       body=json.dumps({
           'anthropic_version': 'bedrock-2023-05-31',
           'max_tokens': 10,
           'messages': [
               {
                   'role': 'user',
                   'content': [{'type': 'text', 'text': 'give 1 word answer'}],
               }
           ],
       }),
   )
   body = json.loads(response['body'].read())

   print('invoke response:')
   print(body)
   ```

   {{% /tab %}}
   {{< /tabs >}}

### Use a different client-facing model name {#passthrough-model-name}

To let clients send a model name that differs from the Bedrock model ID, such as `aws/us.anthropic.claude-sonnet-4-6`, add a `transformation` that changes `model`. Agentgateway rewrites the model ID in the request path and does not add a `model` field to the request body. Use this configuration instead of the one in the previous steps.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: aws/*
    provider: bedrock
    params:
      awsRegion: us-west-2
    transformation:
      model: llmRequest.model.stripPrefix("aws/")
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `name` | The model name to match in incoming requests. The `aws/*` pattern matches any model ID that starts with `aws/`. |
| `transformation.model` | Removes the `aws/` prefix from the model ID in the request path, so that Bedrock receives its own model ID. |

In the Converse and Invoke scripts from the previous steps, set `modelId` to the prefixed name, such as `modelId='aws/us.anthropic.claude-sonnet-4-6'`. The request reaches Bedrock at the `/model/us.anthropic.claude-sonnet-4-6/converse` path.

## Claude Platform on AWS

See [here](../anthropic/#use-claude-platform-on-aws) for connect to [Claude Platform on AWS](https://docs.aws.amazon.com/claude-platform/latest/userguide/welcome.html).

## Bedrock Mantle

Bedrock serves models on two API surfaces: the Runtime endpoint, which carries the Converse and Invoke APIs, and the [Mantle](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-responses-api.html) endpoint, which carries the native OpenAI and Anthropic APIs. Some models are served on only one of the two.

For chat requests, the endpoint is chosen per model from the `runtime` and `mantle` tags in the [model cost catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}). The built-in catalog that ships with {{< reuse "agw-docs/snippets/agentgateway.md" >}} already tags the Amazon Bedrock models. To tag models that are newer than your agentgateway version, run `agctl catalog import`. Its default sources include `aws-bedrock-mantle`, which reads the tags from the AWS model cards. A model with neither tag falls back to the preference alone.

Set `params.bedrockEndpointPreference` to choose how the tags are applied. You can set the preference in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open **LLM** > **Models**, and click the **Edit model** icon for the Bedrock model. To create a model, click **Add model**, and select **Amazon Bedrock** from the **Provider** dropdown.
2. From the **Bedrock endpoint** dropdown, select an option. **Prefer Runtime** writes `runtimePreferred`, **Prefer Mantle** writes `mantlePreferred`, **Runtime only (advanced)** writes `runtimeOnly`, and **Mantle only (advanced)** writes `mantleOnly`.
3. Click **Save model**.

The **Bedrock endpoint** dropdown is also in the **Add provider** drawer on the **LLM** > **Providers** page.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: bedrock
    params:
      awsRegion: us-west-2
      bedrockEndpointPreference: runtimePreferred
```
{{% /tab %}}
{{< /tabs >}}

| Value | Endpoint selection |
|-------|--------------------|
| `runtimePreferred` | Use Runtime, except for a model tagged `mantle` but not `runtime`. This value is the default. |
| `mantlePreferred` | Use Mantle, except for a model tagged `runtime` but not `mantle`. |
| `runtimeOnly` | Always use Runtime, whatever the tags say. |
| `mantleOnly` | Always use Mantle, whatever the tags say. |

Inline Bedrock guardrails are available only on route and `backends` AI backends, through the `ai.provider.bedrock.guardrailIdentifier` and `guardrailVersion` fields. Those backends set the preference in `ai.provider.bedrock.endpointPreference`. `llm.models` and `llm.providers` have no inline guardrail fields, and a `params.guardrailIdentifier` setting fails to load with an unknown field error. An inline guardrail requires the Runtime endpoint:

- If either guardrail field is set together with `mantlePreferred` or `mantleOnly`, the configuration fails to load with `Bedrock guardrails cannot be used with MantlePreferred or MantleOnly`.
- With `runtimePreferred`, an inline guardrail keeps requests on Runtime even when the model tags would choose Mantle.

To apply Bedrock Guardrails with either endpoint, including on `llm.models`, use a [Bedrock Guardrails prompt guard]({{< link-hextra path="/documentation/llm/prompt-guards/bedrock-guardrails/" >}}) in `guardrails.request[].bedrockGuardrails` or `guardrails.response[].bedrockGuardrails`.

The Kubernetes API takes the same four values capitalized, such as `RuntimePreferred`, under `spec.ai.provider.bedrock.endpointPreference`. A value that you copy from one mode to the other fails to load.

In the agentgateway UI, the **LLM Models** and **LLM Providers** editors do not set `bedrockEndpointPreference` when you change an entry's provider to **Amazon Bedrock**. A Bedrock entry that does not set `bedrockEndpointPreference` shows **Prefer Runtime** in the **Bedrock endpoint** selector and keeps the `runtimePreferred` default. The UI writes the field only after you choose a value and save the entry.

The preference applies to chat completions, messages, and responses. Anthropic token counting follows the preference only when the preference selects Mantle. When the preference selects Runtime, the proxy returns a local estimate for `/v1/messages/count_tokens`. Every other route type ignores the preference and uses a fixed endpoint.

- Model listing always uses Mantle.
- Embeddings, realtime, Gemini token counting, detection, passthrough, and content generation always use Runtime.
- Reranking uses a separate Bedrock agent-runtime host rather than the Runtime or Mantle endpoint.

Whether the preference changes the request format that a model accepts depends on the endpoint that it selects. A model that resolves to Runtime uses native OpenAI or Anthropic request formats when native support is available. Runtime requests fall back to Bedrock Converse when native support is not available. Set `AGENTGATEWAY_BEDROCK_RUNTIME_CONVERSE=true` before you start the proxy to force all Runtime chat requests through Converse. A model that resolves to Mantle accepts the formats in its tags, except for `anthropic.claude*` models, which always take the Anthropic Messages format. For more information, see [Chat format tags]({{< link-hextra path="/documentation/llm/cost-controls/costs/#chat-format-tags" >}}).

When a `/v1/messages` or `/v1/messages/count_tokens` request reaches Bedrock Mantle in the Anthropic Messages format, the request keeps the client `anthropic-version` header. If the client sends no version header, the request uses the default `2023-06-01` version.

> [!NOTE]
> Requests to the Mantle endpoint are signed for the `bedrock-mantle` service rather than `bedrock`. If you scope an IAM policy by service name, grant both before you switch a route to Mantle.

## Filter Anthropic beta headers {#anthropic-beta-headers}

Bedrock rejects a Claude request if the `anthropic-beta` header contains a value that Bedrock does not support. Clients such as Claude Code send several of these values. How agentgateway handles the header depends on the format of the request that reaches Bedrock.

* **Bedrock Converse**: Agentgateway always removes the `anthropic-beta` values that are not on a built-in allowlist. The allowlist has the beta values that Bedrock accepts, such as `context-1m-2025-08-07` and `interleaved-thinking-2025-05-14`. Converse also rejects some values that the Anthropic Messages APIs accept, such as `compact-2026-01-12` and `tool-search-tool-2025-10-19`. These values are removed from Converse requests even when they are on the allowlist.
* **Anthropic Messages**: By default, the `anthropic-beta` values pass through to Bedrock. To remove the values that are not on the allowlist, set the `AGENTGATEWAY_BEDROCK_ANTHROPIC_BETA_HEADERS` environment variable.

Before it filters the header, agentgateway maps `advanced-tool-use-2025-11-20` to the two Bedrock beta values `tool-search-tool-2025-10-19` and `tool-examples-2025-10-29`, and removes duplicate values. For Anthropic Messages requests, agentgateway also removes `oauth-*` values, whether or not you set the environment variable.

To change the allowlist, set the `AGENTGATEWAY_BEDROCK_ANTHROPIC_BETA_HEADERS` environment variable to a comma-separated list of beta values before you start agentgateway. The list replaces the built-in allowlist for both request formats. Include the `default` value to keep the built-in allowlist and add to it. Setting the variable to `default` turns on filtering for Anthropic Messages requests with the built-in allowlist.

```sh
export AGENTGATEWAY_BEDROCK_ANTHROPIC_BETA_HEADERS="default"
agentgateway -f config.yaml
```

For example, a client sends `anthropic-beta: advanced-tool-use-2025-11-20,thinking-display-updates-2026-08-18,extended-cache-ttl-2025-04-11`, and the variable is set to `default` or to a list that includes the mapped values. An Anthropic Messages request reaches Bedrock with `anthropic-beta: tool-search-tool-2025-10-19,tool-examples-2025-10-29,thinking-display-updates-2026-08-18`. A Converse request also drops `tool-search-tool-2025-10-19`, because Converse rejects it.

## Tool choice

When a chat request goes to Bedrock Runtime, the `tool_choice` value from the client request is converted to the Bedrock Converse `toolChoice` field.

| Client `tool_choice` | Bedrock `toolChoice` |
|---|---|
| `auto` | `auto` |
| `required` (Chat Completions, Responses) or `any` (Messages) | `any` |
| A named function or tool | `tool`, with that name |
| `none`, or omitted | Omitted. Bedrock Converse has no `none` option. The tools are still sent, so the model can still call them. |

The Bedrock model decides which values it accepts. If the model rejects forced tool use, such as `any` or a named tool, the client receives the Bedrock error. For example, Anthropic models reject forced tool use when [extended thinking](https://platform.claude.com/docs/en/build-with-claude/thinking#thinking-with-tool-use) is enabled. The tool choice is not changed for requests that use extended thinking.

## Service tier {#service-tier}

For `/v1/chat/completions` and `/v1/responses` requests to Bedrock Runtime, agentgateway converts OpenAI `service_tier` to Converse `serviceTier`. This selects the Bedrock [service tier](https://docs.aws.amazon.com/bedrock/latest/userguide/service-tiers-inference.html).

| Client `service_tier` | Bedrock `serviceTier` |
|---|---|
| `priority` | `{"type": "priority"}` |
| `default` | `{"type": "default"}` |
| `flex` | `{"type": "flex"}` |
| `auto`, or omitted | Omitted. Bedrock uses its default tier. |
| `scale`, `fast`, or `ultrafast` | Omitted. Bedrock uses its default tier. For `/v1/chat/completions` requests, these values also trigger the warning `service tier is not supported by Bedrock`. |
| Any other value | For `/v1/chat/completions` requests, omitted with the same warning. For `/v1/responses` requests, the request fails with `400` before it reaches Bedrock. For example: ``unknown variant `bogus` ``. |

A `/v1/messages` request does not set a Bedrock service tier.

If the Bedrock model does not support the requested tier, the request fails with `400`. For example: `The provided service tier is not supported for this model`.

Earlier versions omitted the tier and used the standard tier. To keep that behavior, omit `service_tier` or set it to `auto`.

Bedrock reports the served tier in the `x-amzn-bedrock-service-tier` response header. Agentgateway normalizes it as `llm.serviceTier` to select model catalog rates. The built-in catalog has `ultrafast` rates for the Bedrock models `openai.gpt-6-astra` and `openai.gpt-6.1-sol`. It has no other Bedrock service-tier rates. To price other Bedrock tiers differently, add `serviceTier` tiers for your Bedrock models to your own catalog. For more information, see [Service tiers]({{< link-hextra path="/documentation/llm/cost-controls/costs/#service-tiers" >}}).

## Token counting

Bedrock Mantle supports token counting for Anthropic models via the `count_tokens` endpoint. When the Bedrock endpoint preference selects Mantle, the proxy forwards the request to Bedrock's native Anthropic endpoint. When the preference selects Runtime, the proxy returns a local estimate. Bedrock Runtime's CountTokens API does not cover current Claude models.

```bash
curl -X POST http://localhost:4000/v1/messages/count_tokens \
  -H "Content-Type: application/json" \
  -d '{
    "model": "bedrock/anthropic.claude-3-5-sonnet-20241022-v2:0",
    "messages": [{"role": "user", "content": "Hello!"}],
    "system": "You are a helpful assistant."
  }'
```

Example response:

```json
{
  "input_tokens": 15
}
```

## Extended thinking and reasoning

Extended thinking and reasoning lets models reason through complex problems before generating a response. To opt in, add the OpenAI `reasoning_effort` field to your request. The value is added to the `additionalModelRequestFields` of the Bedrock request, in a form that depends on the model family. The family is chosen by matching the model ID.

| Model ID contains | What the Bedrock request receives |
|---|---|
| `gpt-oss` or `deepseek` | `reasoning_effort`, with the value from your request unchanged. |
| `openai.`, other than `gpt-oss` models | `reasoning.effort`, with the value from your request unchanged. |
| `amazon.nova-2-` | `reasoningConfig` with `maxReasoningEffort` set to `low`, `medium`, or `high`. If you set `none` or omit `reasoning_effort`, no reasoning configuration is sent. Any other value is rejected. |
| Anything else | Claude thinking fields, as described in the rest of this section. |

For Claude models that support adaptive thinking, the request is sent with `thinking.type` set to `adaptive` and the effort level in `output_config.effort`, instead of a token budget. The value `minimal` is sent as `low`. Which models take this form depends on the `adaptive_thinking` tag in the [model cost catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}). The built-in catalog sets this tag for these models.

Other Claude models, such as `us.anthropic.claude-opus-4-20250514-v1:0`, receive a thinking budget.

| `reasoning_effort` value | Thinking budget |
|---|---|
| `minimal` or `low` | 1,024 tokens |
| `medium` | 2,048 tokens |
| `high` | 4,096 tokens |
| `xhigh` | 8,192 tokens |
| `max` | 16,384 tokens |

Note that `max_tokens` must be greater than the thinking budget, and the minimum thinking budget is 1,024 tokens.

```sh
curl "localhost:4000/v1/chat/completions" -H content-type:application/json -d '{
  "model": "bedrock/us.anthropic.claude-opus-4-20250514-v1:0",
  "max_tokens": 6000,
  "reasoning_effort": "high",
  "messages": [
    {
      "role": "user",
      "content": "Explain the trade-offs between consistency and availability in distributed systems."
    }
  ]
}' | jq
```

### Encrypted reasoning

Some Bedrock models return encrypted reasoning in a `reasoningContent.redactedContent` block instead of reasoning text. How agentgateway returns encrypted reasoning in a buffered reply depends on the API that the client sends.

| Client API | Encrypted reasoning in the reply | Replay on the next turn |
|---|---|---|
| `/v1/messages` | A `redacted_thinking` block. | Send the block back in the message history. The next Bedrock request includes it as `reasoningContent.redactedContent`. |
| `/v1/responses` | A reasoning item with `encrypted_content`. Treat the value as opaque. It holds the full reasoning block: the reasoning text and its signature, or Bedrock's encrypted payload. The reasoning text is not encrypted, and response guardrails do not mask it. | Send the reasoning item back in the input. The next Bedrock request includes signed reasoning as `reasoningContent.reasoningText` with its signature, and encrypted reasoning as `reasoningContent.redactedContent`. Agentgateway needs only `encrypted_content` to replay the item, so a client that sends back only `encrypted_content` still works. |
| `/v1/chat/completions` | Omitted, because the Chat Completions format has no field for encrypted reasoning. Signed reasoning text still arrives in `reasoning_content` and `reasoning_signature`. | Not possible. |

Replay streamed encrypted reasoning the same way as buffered reasoning. Stream events depend on the client API.

| Client API | Streamed reasoning |
|---|---|
| `/v1/messages` | Text uses `thinking_delta` events; the signature uses `signature_delta`. Encrypted reasoning arrives as one `redacted_thinking` block after Bedrock finishes the block. |
| `/v1/responses` | Each reasoning block becomes a `reasoning` output item before the `message` item. Text uses `response.reasoning_text.delta` events. The item's `response.output_item.done` event carries `encrypted_content`, the same opaque carrier of the full reasoning as in a buffered reply. |
| `/v1/chat/completions` | Text uses `reasoning_content`; the signature uses `reasoning_signature`. Encrypted reasoning is omitted. |

For `/v1/messages` streams, agentgateway buffers encrypted reasoning until the block ends. If the buffered fragments exceed the LLM buffer limit, the stream emits an `api_error` event with `Stream processing error` and stops. The limit is 32 MiB unless you set `frontendPolicies.http.maxBufferSize`. For more information, see [Body buffering]({{< link-hextra path="/documentation/configuration/traffic-management/buffer/" >}}).

## Structured outputs

Structured outputs constrain the model to respond with a specific JSON schema. Provide the schema definition in the OpenAI `response_format` field of your request. Agentgateway translates this to Bedrock's native format automatically.

```sh
curl "localhost:4000/v1/chat/completions" -H content-type:application/json -d '{
  "model": "bedrock/us.anthropic.claude-opus-4-20250514-v1:0",
  "max_tokens": 256,
  "response_format": {
    "type": "json_schema",
    "json_schema": {
      "name": "answer_schema",
      "schema": {
        "type": "object",
        "properties": {
          "answer": { "type": "string" },
          "confidence": { "type": "number" }
        },
        "required": ["answer", "confidence"],
        "additionalProperties": false
      }
    }
  },
  "messages": [
    {
      "role": "user",
      "content": "Is the sky blue? Respond with your answer and a confidence score between 0 and 1."
    }
  ]
}' | jq
```
