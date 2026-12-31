---
title: Lock it down with sign-in
weight: 70
description: Require single sign-on for LLM requests in agentgateway and watch a request get refused, all in your browser.
toc: false
test: skip
---

In this tutorial, you start with a gateway that anyone can use, require single sign-on for its models, and watch a request without a sign-in get refused. It takes about four minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need an API key. Use the sample values, not your real credentials.

{{< ui-tutorial "require-sign-in" >}}

## Run it on your own machine {#take-home}

{{< take-home "require-sign-in" >}}

To set up sign-in with your own identity provider, see [Shared sign-in]({{< link-hextra path="/documentation/configuration/security/authentication/shared-sign-in/" >}}) and [OIDC]({{< link-hextra path="/documentation/configuration/security/authentication/oidc/" >}}).
