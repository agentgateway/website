---
title: Providers
weight: 10
description: Configure agentgateway for first-class provider shortcuts and OpenAI-compatible fallbacks.
---

Learn how to configure agentgateway for a particular LLM.

## First-class providers

Prefer the dedicated provider pages when the {{< reuse "agw-docs/snippets/backend.md" >}} API has a first-class provider type for the upstream, with built-in host, path, and request-format defaults.

- [OpenAI]({{< link-hextra path="/integrations/llm/providers/openai/" >}})
- [Anthropic]({{< link-hextra path="/integrations/llm/providers/anthropic/" >}})
- [Azure OpenAI]({{< link-hextra path="/integrations/llm/providers/azure/" >}})
- [Bedrock]({{< link-hextra path="/integrations/llm/providers/bedrock/" >}})
- [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}})
- [Gemini]({{< link-hextra path="/integrations/llm/providers/gemini/" >}})
- [GitHub Copilot]({{< link-hextra path="/integrations/llm/providers/copilot/" >}})
- [Vertex AI]({{< link-hextra path="/integrations/llm/providers/vertex/" >}})
- [Ollama]({{< link-hextra path="/integrations/llm/providers/ollama/" >}})

## OpenAI-compatible providers

Many providers expose the OpenAI Chat Completions API but do not have a first-class type in the {{< reuse "agw-docs/snippets/backend.md" >}} API. Examples include [Cloudflare Workers AI]({{< link-hextra path="/integrations/llm/providers/workersai/" >}}), Cohere, [CoreWeave Serverless Inference]({{< link-hextra path="/integrations/llm/providers/coreweave/" >}}), DeepSeek, Groq, Mistral, [Nebius Token Factory]({{< link-hextra path="/integrations/llm/providers/nebius/" >}}), [Perplexity]({{< link-hextra path="/integrations/llm/providers/perplexity/" >}}), Together AI, and xAI. Configure these providers with an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} preset, or with an {{< reuse "agw-docs/snippets/backend.md" >}} that uses the `ai.provider.openai` shape. For the list of presets, hosts, and paths, see [OpenAI-compatible providers]({{< link-hextra path="/integrations/llm/providers/openai-compatible/" >}}).

## Custom providers

Use [custom providers]({{< link-hextra path="/integrations/llm/providers/custom/" >}}) for unsupported, non-standard, or self-hosted targets when you need to declare formats, upstream paths, or backend targets explicitly.

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}
