---
title: Give contractors read-only tools
weight: 150
description: Show each person only the MCP tools for their role with one CEL rule, all in your browser.
toc: false
test: skip
---

In this tutorial, you give contractors at a company called Acme two read-only tools, and employees the full set, on the same MCP server. It takes about four minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need a provider key.

{{< ui-tutorial "contractor-tools" >}}

## Run it on your own machine {#take-home}

{{< take-home "contractor-tools" >}}

For rules per server and rules that use token claims, see [MCP authorization]({{< link-hextra path="/documentation/configuration/security/authorization/mcp-authz/" >}}).
