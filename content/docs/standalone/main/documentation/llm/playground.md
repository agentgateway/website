---
title: LLM playground
weight: 85
description: Send a test chat completion through the gateway in the agentgateway UI.
---

Use the built-in LLM playground in the agentgateway UI to send a chat completion request through your configured LLM provider. The playground sends a real request through the gateway, so you can confirm that your provider, model, and policies work before you point an application at agentgateway.

> [!NOTE]
> The LLM playground is available in the agentgateway UI in version 1.3 and later.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Configure at least one LLM provider. For an example, see [OpenAI]({{< link-hextra path="/integrations/llm/providers/openai/" >}}) or any [OpenAI-compatible provider]({{< link-hextra path="/integrations/llm/providers/custom/" >}}).

## Send a test request

1. Run agentgateway with your LLM configuration.

   ```sh
   agentgateway -f config.yaml
   ```

2. Open the [LLM playground](http://localhost:15000/ui/llm/playground/).

3. If you see a **Browser access is not allowed** notice, click **Apply CORS** so the playground can call the LLM listener from the UI.

4. In the **Model** list, select a model. If several models share a match pattern, such as `*`, the list shows the label and details that distinguish each model. If your configuration uses a wildcard model, enter a specific model name in the **Specific model** field, such as `gpt-4o-mini`. If the selected model uses exact header matches, the playground sends those headers with the test request.

5. Optional: Expand **System prompt** to review or change the system prompt.

6. In the **User message** box, enter a prompt, such as `Say hello to agentgateway`, and click **Send**.

7. Verify that the gateway forwards the request to your provider and returns a response in the chat panel. Each response also shows the provider, model, latency, and token usage.

   {{< reuse-image-light src="img/ui-llm-playground.png" >}}
   {{< reuse-image-dark srcDark="img/ui-llm-playground-dark.png" >}}

## Let the model call MCP tools {#mcp-tools}

If your configuration has MCP servers, the LLM playground shows the **Include MCP tools** checkbox. Select it to let the model call the tools that your MCP gateway serves.

The playground calls each tool that the model asks for, and sends the result back to the model. It repeats these steps until the model returns a final answer, or until it reaches 50 rounds of tool calls.

To list and call tools yourself without a model, open **MCP** > **MCP Playground** and click **Initialize**. If you select another endpoint or change the **MCP endpoint URL** under **Advanced**, the playground clears the tools and the result. Click **Initialize** again to start a new session.

## Authentication behavior

The LLM and MCP playgrounds omit browser credentials, including cookies and HTTP basic authentication, when sending requests to the gateway.

For a bearer token in the LLM playground, select a saved key from **Virtual API key**. Alternatively, select **Raw value** and enter the token in **Raw API key**. The playground sends it in an `Authorization: Bearer` header.

In the MCP playground, expand **Authorization header** and enter the token in **Bearer token**.

## Next steps

- [Observe LLM traffic]({{< link-hextra path="/documentation/llm/observability/" >}}) with metrics, logs, and traces.
- Try out CEL expressions in the [CEL playground]({{< link-hextra path="/reference/cel/playground/" >}}).
