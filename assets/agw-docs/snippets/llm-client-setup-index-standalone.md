## Generate client settings in the UI {#client-setup}

{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The standalone UI includes **LLM > Client Setup**, which generates connection settings and snippets from your existing gateway URL, models, and virtual API keys. Open [http://localhost:15000/ui/llm/client-setup](http://localhost:15000/ui/llm/client-setup), select a model and key, and choose a client from the **Integration** dropdown.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The **Access** > **Client Setup** page of the UI generates settings that connect a client to your models and MCP servers. For the steps, see [Generate client settings]({{< link-hextra path="/documentation/setup/ui/launch-ui/#client-setup" >}}).{{< /version >}}

Client Setup has matching guides for [curl]({{< link-hextra path="/integrations/llm/clients/curl/" >}}), [Claude Code]({{< link-hextra path="/integrations/llm/clients/claude-code/" >}}), [Claude Desktop]({{< link-hextra path="/integrations/llm/clients/claude-desktop/" >}}), [Codex]({{< link-hextra path="/integrations/llm/clients/codex/" >}}),{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}} [OpenCode]({{< link-hextra path="/integrations/llm/clients/opencode/" >}}),{{< /version >}} [Cursor]({{< link-hextra path="/integrations/llm/clients/cursor/" >}}), [GitHub Copilot]({{< link-hextra path="/integrations/llm/clients/github-copilot/" >}}), and the [OpenAI SDKs]({{< link-hextra path="/integrations/llm/clients/openai-sdk/" >}}).

{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
Some Client Setup recipes lack guides, and some guides lack recipes. {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}OpenCode and {{< /version >}}Windsurf {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}have recipes but no guides{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}has a recipe but no guide{{< /version >}} ([agentgateway/website#890](https://github.com/agentgateway/website/issues/890)).{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}} Pi also has a UI recipe but no corresponding guide. The recipe writes `baseUrl` and `apiKey` values for the Pi provider.{{< /version >}}

Continue has a guide but no recipe. [agentgateway/agentgateway#2992](https://github.com/agentgateway/agentgateway/issues/2992) tracks adding one. It also tracks validating the Windsurf recipe against the Devin Desktop guide and adding checks to keep recipes and guides aligned.
{{< /version >}}
{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
Client Setup also covers the Claude Agent in [Devin Desktop]({{< link-hextra path="/integrations/llm/clients/devin/" >}}), [Continue]({{< link-hextra path="/integrations/llm/clients/continue/" >}}), Goose, Pi, and Windsurf. For Goose, Pi, and Windsurf, follow the instructions in the UI.
{{< /version >}}

Client Setup configures the client only. It does not create or modify the gateway resources and credentials that the selected client requires.
