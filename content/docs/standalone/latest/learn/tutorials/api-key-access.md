---
title: Give each app its own key
weight: 110
description: Create an API key that can use only one model, all in your browser.
toc: false
test: skip
---

In this tutorial, you create an API key for one app, limit it to one model, and watch the gateway refuse another. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need a provider key.

{{< ui-tutorial "api-key-access" >}}

## Do it on your own gateway

To set this up on your own gateway, see [Virtual keys for LLMs]({{< link-hextra path="/documentation/configuration/security/authentication/virtual-keys/" >}}).
