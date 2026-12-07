---
title: MCP connectivity
weight: 50 
description: Connect agentgateway to MCP tool servers for unified tool access
---

Connect agentgateway proxies to MCP tool servers so that agents and AI clients reach every tool through one endpoint. Use when you want to add a tool server once for all agents and control which caller can use which tool.

After you connect a tool server, connect an AI client to the tool server. See the [MCP clients]({{< link-hextra path="/integrations/mcp/clients/" >}}) guide to configure your client.

## Common use cases {#use-cases}

| Use case | Start here |
|---|---|
| **Add a tool server once for every agent.** A release agent needs your Git history. Connect the Git MCP server to the gateway so that each agent reaches the Git tools without a custom integration. | [MCP servers]({{< link-hextra path="/integrations/mcp/servers/" >}}) |
| **Serve tools from several servers on one endpoint.** Federate the tools of multiple MCP servers so that a client configures a single URL. | [Virtual MCP]({{< link-hextra path="/integrations/mcp/servers/virtual/" >}}) |
| **Turn an existing REST API into tools.** Expose the operations of an OpenAPI spec as MCP tools without writing an MCP server. | [OpenAPI]({{< link-hextra path="/integrations/mcp/servers/openapi/" >}}) |
| **Decide which caller can use which tool.** Allow or deny each tool based on the identity of the caller, such as a JWT claim. A tool that the caller cannot use is hidden from the tool list. | [MCP authentication]({{< link-hextra path="/documentation/mcp/mcp-authn/" >}})<br>[MCP authorization]({{< link-hextra path="/documentation/mcp/mcp-authz/" >}}) |
| **Try a tool before an agent uses the tool.** Run a tool from the Tool Playground in the UI to check the input and result of the tool. | [MCP quickstart]({{< link-hextra path="/documentation/quickstart/mcp/" >}}) |
| **Screen tool calls and results.** Filter MCP requests, targets, and tools with guardrails. | [MCP guardrails]({{< link-hextra path="/documentation/mcp/guardrails/" >}}) |
| **See which tools are called.** Review metrics, traces, and logs for MCP sessions and tool calls. | [Observe MCP traffic]({{< link-hextra path="/documentation/mcp/mcp-observability/" >}}) |

## Guides {#guides}
