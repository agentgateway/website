---
title: Block prompt injection
weight: 90
description: Reject prompts that try to override your instructions before they reach a model, all in your browser.
toc: false
test: skip
---

In this tutorial, you add a guardrail that rejects a known attack phrase, then try the attack. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need an API key.

{{< ui-tutorial "block-prompt-injection" >}}

## Do it on your own gateway

To set this up on your own gateway, see [Multi-layered guardrails]({{< link-hextra path="/documentation/llm/prompt-guards/multi-layer/" >}}).
