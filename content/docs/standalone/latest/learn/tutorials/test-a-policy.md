---
title: Test a policy before you use it
weight: 120
description: Check a CEL policy against a sample token before it affects anyone, all in your browser.
toc: false
test: skip
---

In this tutorial, you write a policy for a company called Acme and test it against three versions of one employee's token. It takes about three minutes.

The UI is the real agentgateway UI, but the gateway behind it is simulated in your browser. Nothing is sent to a provider, and you do not need a provider key.

{{< ui-tutorial "test-a-policy" >}}

## Run it on your own machine {#take-home}

{{< take-home "test-a-policy" >}}

To learn the language, see the [CEL reference]({{< link-hextra path="/reference/cel/" >}}). To validate tokens, see [JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}).
