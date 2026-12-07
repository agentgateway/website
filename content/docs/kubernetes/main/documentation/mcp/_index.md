---
title: MCP connectivity
weight: 40
description: Route and secure traffic to Model Context Protocol (MCP) servers through agentgateway.
---

Route to Model Context Protocol (MCP) servers through  {{< reuse "agw-docs/snippets/agentgateway.md" >}}.

After you expose an MCP server through agentgateway, connect an AI client to the MCP server. See the [MCP clients]({{< link-hextra path="/integrations/mcp/clients/" >}}) guide for Claude Desktop, Claude Code, Cursor, VS Code, and Devin Desktop (formerly Windsurf).

## Common use cases {#use-cases}

| Use case | Start here |
|---|---|
| **Add a tool server once for every agent.** A release agent needs your Git history. Route to the Git MCP server through the gateway so that each agent reaches the Git tools without a custom integration. | [Static MCP]({{< link-hextra path="/documentation/mcp/static-mcp/" >}})<br>[Dynamic MCP]({{< link-hextra path="/documentation/mcp/dynamic-mcp/" >}}) |
| **Serve tools from several servers on one endpoint.** Federate the tools of multiple MCP servers so that a client configures a single URL. | [Virtual MCP]({{< link-hextra path="/documentation/mcp/virtual/" >}}) |
| **Require callers to sign in.** Authenticate MCP clients with OAuth 2.0 and your identity provider. | [MCP auth]({{< link-hextra path="/documentation/mcp/auth/" >}}) |
| **Decide which caller can use which tool.** Allow or deny each tool based on the identity of the caller, such as a JWT claim. | [Tool access]({{< link-hextra path="/documentation/mcp/tool-access/" >}})<br>[MCP server access]({{< link-hextra path="/documentation/mcp/mcp-access/" >}}) |
| **Protect expensive tools from overuse.** Limit how often a tool can be called. | [MCP rate limiting]({{< link-hextra path="/documentation/mcp/rate-limit/" >}}) |
| **Screen tool calls and results.** Filter MCP requests, targets, and tools with guardrails. | [MCP guardrails]({{< link-hextra path="/documentation/mcp/guardrails/" >}}) |

## Guides {#guides}
