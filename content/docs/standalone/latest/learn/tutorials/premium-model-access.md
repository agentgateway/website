---
title: Reserve a premium model for one team
weight: 130
description: Let only finance use the most expensive model with one CEL rule, all in your browser.
toc: false
test: skip
---

In this tutorial, you write one rule that lets only the finance team at a company called Acme use Claude Opus, and test it as two teams. It takes about four minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need a provider key.

{{< ui-tutorial "premium-model-access" >}}

## Run it on your own machine {#take-home}

{{< take-home "premium-model-access" >}}

For every rule type and how they combine, see [HTTP authorization]({{< link-hextra path="/documentation/configuration/security/authorization/http-authz/" >}}).
