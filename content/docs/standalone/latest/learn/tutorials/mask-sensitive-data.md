---
title: Mask sensitive data in prompts
weight: 90
description: Mask email addresses and card numbers before a prompt leaves your network, all in your browser.
toc: false
test: skip
---

In this tutorial, you add a guardrail that masks personal data, then check what the provider would receive. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need an API key. Use made-up data, not real customer data.

{{< ui-tutorial "mask-sensitive-data" >}}

## Run it on your own machine {#take-home}

{{< take-home "mask-sensitive-data" >}}

To learn more, see [Regex filters]({{< link-hextra path="/documentation/llm/prompt-guards/regex/" >}}).
