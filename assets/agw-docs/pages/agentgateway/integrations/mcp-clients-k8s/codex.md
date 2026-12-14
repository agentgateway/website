## Before you begin

{{< reuse "agw-docs/snippets/prereq-mcp-clients-k8s.md" >}}

## Configuration

1. Add agentgateway to your Codex configuration.

   {{< tabs >}}
   {{% tab name="CLI" %}}
   ```bash
   codex mcp add agentgateway --url <MCP_URL>
   ```
   {{% /tab %}}
   {{% tab name="config.toml file" %}}
   Add the server to `~/.codex/config.toml`.

   ```toml
   [mcp_servers.agentgateway]
   url = "<MCP_URL>"
   ```
   {{% /tab %}}
   {{< /tabs >}}

2. Start a new Codex session and run `/mcp` to confirm that `agentgateway` lists tools.
