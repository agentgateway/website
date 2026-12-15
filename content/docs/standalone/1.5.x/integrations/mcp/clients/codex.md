---
title: Codex
weight: 7
description: Connect OpenAI Codex to agentgateway
---

Configure OpenAI Codex to use agentgateway as an MCP server.

## Before you begin

{{< reuse "agw-docs/standalone/prereq-mcp-clients.md" >}}

## Configuration

1. Connect Codex to agentgateway.

   {{< tabs >}}
   {{% tab name="CLI" %}}
   ```bash
   codex mcp add agentgateway --url http://localhost:3000/mcp
   ```
   {{% /tab %}}
   {{% tab name="config.toml file" %}}
   Add the server to `~/.codex/config.toml`.

   ```toml
   [mcp_servers.agentgateway]
   url = "http://localhost:3000/mcp"
   ```
   {{% /tab %}}
   {{< /tabs >}}

2. Start a new Codex session and run `/mcp` to confirm that `agentgateway` lists tools.
