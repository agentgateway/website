---
title: Route across models
weight: 40
description: Add a second provider to agentgateway and fail over to it in an outage, all in your browser.
toc: false
test: skip
---

In this tutorial, you add a second provider, put both behind one model name, and watch the gateway switch providers when one goes down. It takes about five minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need an API key.

{{< ui-tutorial "model-routing" >}}

## Run it on your own machine {#take-home}

{{< take-home "model-routing" >}}

To set up failover, weighted, or conditional routing with your own providers, see [Virtual models]({{< link-hextra path="/documentation/llm/virtual-models/" >}}).
