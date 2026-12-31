---
title: Block risky tool calls
weight: 100
description: Stop agents from calling MCP tools that delete things, all in your browser.
toc: false
test: skip
---

In this tutorial, you write one rule that stops agents from deleting anything through a Kubernetes MCP server, then try it. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a real cluster, and you do not need an API key.

{{< ui-tutorial "block-risky-tools" >}}

## Do it on your own gateway

To set this up on your own gateway, see [MCP guardrails]({{< link-hextra path="/documentation/mcp/guardrails/" >}}).
