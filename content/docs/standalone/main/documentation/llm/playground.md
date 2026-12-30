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

   {{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}

   ```sh
   ADMIN_UI_ENABLED=true agentgateway -f config.yaml
   ```

2. Open the [LLM playground](http://localhost:15000/ui/llm/playground/).

3. If you see a **Browser access is not allowed** notice, click **Apply CORS** so the playground can call the LLM listener from the UI.

4. In the **Model** list, select a model. If several models share a match pattern, such as `*`, the list shows the label and details that distinguish each model. If your configuration uses a wildcard model, enter a specific model name in the **Specific model** field, such as `gpt-4o-mini`. If the selected model uses exact header matches, the playground sends those headers with the test request.

5. Optional: Expand **System prompt** to review or change the system prompt.

6. Optional: To send the request to a different address, expand **Advanced** and change the **Gateway base URL**. The default is the address where the gateway serves LLM traffic. The playground sends requests to the `/v1/chat/completions` path under this URL.

7. In the **User message** box, enter a prompt, such as `Say hello to agentgateway`, and click **Send**.

8. Verify that the gateway forwards the request to your provider and returns a response in the chat panel. Each response also shows the provider, model, latency, and token usage.

   {{< reuse-image-light src="img/ui-llm-playground.png" >}}
   {{< reuse-image-dark srcDark="img/ui-llm-playground-dark.png" >}}

## Let the model call MCP tools {#mcp-tools}

If your configuration has MCP servers, the LLM playground shows the **Include MCP tools** checkbox. Select it to let the model call the tools that your MCP gateway serves.

The playground calls each tool that the model asks for, and sends the result back to the model. It repeats these steps until the model returns a final answer, or until it reaches 50 rounds of tool calls.

To list and call tools yourself without a model, open **MCP** > **MCP Playground** and click **Initialize**. If you select another endpoint or change the **MCP endpoint URL** under **Advanced**, the playground clears the tools and the result. Click **Initialize** again to start a new session.

## Authentication behavior

To test a gateway that requires authentication, select an option from the **Authentication** dropdown.

* **LLM playground**: Select a saved API key. Alternatively, select **Raw value**, and enter the token in the **Raw API key** field.
* **MCP playground**: Select a saved API key. Alternatively, select **Bearer token**, and enter the token in the **Bearer token** field that opens.

Both playgrounds send the key or token in an `Authorization: Bearer` header. The dropdown lists a saved key only if agentgateway stores the original value. If agentgateway stores only a hash of the key, enter the key yourself.

If you sign in to the UI, the dropdown can also show **Signed-in session**. This option sends your UI session cookie instead of a token, and is selected by default. It is available only when the UI and the LLM or MCP traffic share an address, and the gateway accepts the session.

## Next steps

- [Observe LLM traffic]({{< link-hextra path="/documentation/llm/observability/" >}}) with metrics, logs, and traces.
- Try out CEL expressions in the [CEL playground]({{< link-hextra path="/reference/cel/playground/" >}}).
