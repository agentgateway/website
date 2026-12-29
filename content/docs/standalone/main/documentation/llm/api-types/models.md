---
title: Models
weight: 55
description: List available models through agentgateway using the OpenAI-compatible Models API.
---

The Models API (`/v1/models`) lists the models that clients can request through agentgateway. Clients can also use `/models` without the `/v1` prefix.

## About

Agentgateway supports the OpenAI-compatible Models API. Use this endpoint when clients need to discover available model IDs, such as web UIs, SDKs, or developer tools that populate model selectors from `/v1/models`.

Each listed model includes the OpenAI model object fields `id`, `object`, `created`, and `owned_by`. When the model catalog has metadata for a model, the entry also includes the following fields, and `created` is set to the model's release date from the catalog. Fields that the catalog does not record are left out.

- `name`: The display name.
- `context_window`, `context_length`, `max_input_tokens`, `max_tokens`, and `max_output_tokens`: The token limits.
- `reasoning.supported_efforts`: The supported reasoning effort values.
- `pricing`: The per-token prices from the model catalog. Prices are decimal strings in USD per token, and can include `prompt`, `completion`, `input_cache_read`, `input_cache_write`, `input_cache_write_1h`, `internal_reasoning`, `audio`, and `audio_output`.
- `architecture.input_modalities` and `architecture.output_modalities`: The accepted input and output types, such as `text`, `image`, and `file`.
- `capabilities`: Whether the model supports `reasoning`, `structured_outputs`, `tools`, and `temperature`.
- `supported_parameters`: The request parameters that the model accepts, derived from its limits and capabilities.

To include custom data with a model, set `metadata` on an `llm.models[]` or `llm.virtualModels[]` entry. The value must be a JSON object. Agentgateway returns a non-empty object unchanged in the `metadata` field of that model's `/v1/models` entry.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: support-premium
    provider: openAI
    metadata:
      tier: premium
      features:
        approved: true
    params:
      apiKey: "$OPENAI_API_KEY"
```

Agentgateway looks up catalog metadata by provider and model name. It uses the fixed model in `params.model` when you set one, and otherwise the model name that the client sends. An Azure deployment name that differs from the catalog ID, such as `agw-openai`, gets no metadata. To get metadata, name the deployment after the catalog ID, such as `gpt-4o`. If you do not set `params.model`, you can also add a `model` transformation that maps the catalog ID to the deployment name. This works only for a transformation that adds or strips a fixed prefix or suffix, such as `"prod-" + llmRequest.model` for a `prod-gpt-4o` deployment. Agentgateway cannot reverse any other expression, such as a conditional or a fixed name like `agw-openai`, so the model gets no metadata. In either case, you can instead add an `azure` entry for the deployment name, with the metadata fields that you want, such as `limits`, to your own [model catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/#configure-a-model-catalog" >}}).

Each entry also lists `preferred_endpoints`. This field holds the client endpoint paths that the gateway parses for the model, such as `/chat/completions`, `/responses`, or `/embeddings`. For most providers, the list holds the chat paths that the provider supports by default. For a `custom` provider, the list also includes the other paths in its `formats`. If the model's catalog entry sets [`endpoints`]({{< link-hextra path="/documentation/llm/cost-controls/costs/#catalog-endpoints" >}}), that list replaces the default, limited to the paths that the provider can serve. For example, the built-in catalog lists only `/embeddings` for `text-embedding-3-small`. For Bedrock models, the chat paths are listed only if the catalog entry records output `modalities`. A wildcard that stays unexpanded lists no endpoints. For a virtual model, the target-derived fields hold only values that every target shares. One target without endpoint metadata makes the list empty. Invalid targets, unresolved targets, and nested virtual models have no endpoint metadata.

## Route type configuration

In the simplified `llm` configuration, agentgateway automatically maps `/v1/models` requests to the `models` route type, so no explicit route configuration is required.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```

> [!NOTE]
> For detailed information about model routing and configuration modes, see [Model routing and aliases]({{< link-hextra path="/documentation/llm/about/" >}}).

## Wildcard expansion {#wildcard-expansion}

Wildcard names in `llm.models`, such as `*` or `openai/*`, expand to matching model IDs in the `/v1/models` response. Agentgateway gets these IDs from the [model catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/#configure-a-model-catalog" >}}) entries for the model's provider. The catalog combines the built-in catalog with any sources that you configure.

For example, the `*` model in the preceding configuration lists every `openai` model in the catalog, such as `gpt-4o` and `{{< reuse "agw-docs/snippets/openai-model.md" >}}`.

- **Model transformations**: Agentgateway reverses a `model` transformation to list the names that clients send. For example, `openai/*` with `llmRequest.model.stripPrefix("openai/")` lists names such as `openai/gpt-4o`. Agentgateway can reverse `stripPrefix`, `stripSuffix`, and transformations that add a fixed string before or after the model name.
- **API keys**: Agentgateway filters the list by `allowedModels` for the API key that sends the request.
- **Unexpanded patterns**: Agentgateway lists the pattern itself if the provider has no catalog entries, as with a typical `custom` provider. It also keeps the pattern if the model sets a fixed upstream model or uses a transformation that cannot be reversed.
- **No matches**: If the provider has catalog entries but none match the pattern, agentgateway leaves the model out of the list.

To list the configured names instead, set `llm.discovery: disabled`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  discovery: disabled
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```

## Using the API

Send a request to `/v1/models` to list the models that agentgateway serves. Agentgateway builds the list from your configuration and the model catalog. It does not call the provider.

To return only the first listed models, add the `limit` query parameter. To look up one model by ID, send a request to `/v1/models/<model-id>` or `/models/<model-id>`. If the model does not exist, the response is an OpenAI-compatible `model_not_found` error.

{{< tabs >}}
{{% tab name="Curl" %}}

```shell
curl 'http://localhost:4000/v1/models'
```

{{% /tab %}}
{{% tab name="Other" %}}

[View other LLM client integrations]({{< link-hextra path="/integrations/llm/clients/" >}}).

{{% /tab %}}
{{< /tabs >}}
