---
title: Block prompt injection
weight: 100
description: Reject prompts that try to override your instructions before they reach a model, all in your browser.
toc: false
test: skip
---

In this tutorial, you add a guardrail that rejects a known attack phrase, then try the attack. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need an API key.

{{< ui-tutorial "block-prompt-injection" >}}

## Run it on your own machine {#take-home}

{{< take-home "block-prompt-injection" >}}

To learn more, see [Multi-layered guardrails]({{< link-hextra path="/documentation/llm/prompt-guards/multi-layer/" >}}).
