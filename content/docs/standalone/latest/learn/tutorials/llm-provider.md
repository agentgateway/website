---
title: Configure your first LLM provider
weight: 10
description: Connect OpenAI to agentgateway, send a request, and find it in the logs, all in your browser.
toc: false
test: skip
---

In this tutorial, you start with an empty gateway, connect an LLM provider, send a request through it, and find that request in the logs. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to OpenAI, and you do not need an API key.

{{< ui-tutorial "llm-provider" >}}

## Do it on your own gateway

To repeat these steps with a real provider, [install agentgateway]({{< link-hextra path="/documentation/setup/install/" >}}), set the `OPENAI_API_KEY` environment variable, and [open the UI]({{< link-hextra path="/documentation/setup/ui/" >}}). For the configuration file version, see the [LLM quickstart]({{< link-hextra path="/documentation/quickstart/llm/" >}}).
