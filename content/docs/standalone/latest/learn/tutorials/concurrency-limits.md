---
title: Set concurrency limits
weight: 60
description: Cap how many LLM requests each user can run at once in agentgateway, all in your browser.
toc: false
test: skip
---

In this tutorial, you limit how many requests each user can run at the same time, then go over the limit. It takes about two minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need an API key.

{{< ui-tutorial "concurrency-limits" >}}

## Run it on your own machine {#take-home}

{{< take-home "concurrency-limits" >}}

For more about this limit, see the [1.9 release notes]({{< link-hextra path="/release-notes/release-notes/#v19-traffic-management" >}}). To limit requests or tokens over time instead, see [Rate limits]({{< link-hextra path="/documentation/configuration/resiliency/rate-limits/" >}}).
