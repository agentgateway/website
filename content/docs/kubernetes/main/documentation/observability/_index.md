---
title: Observability
weight: 700
description: Review access logs, metrics, and traces for your agentgateway deployment and monitor resources in the agentgateway UI. 
next: /operations
prev: /integrations
---

Review access logs, metrics, and traces for your agentgateway proxies. Use when you need to audit who called which model or tool, report LLM spend, or find the cause of a failed request.

## Common use cases {#use-cases}

| Use case | Start here |
|---|---|
| **Audit who called which model or tool.** Log every request with the caller, the model, and the token counts. | [View access logs]({{< link-hextra path="/documentation/observability/access-logs/view/" >}}) |
| **Track token usage per model.** Review LLM metrics and logs for token counts and request volume. | [Observe LLM traffic]({{< link-hextra path="/documentation/llm/observability/" >}}) |
| **Report LLM spend.** View spend and token usage over time by user, model, and provider. | [Cost dashboard]({{< link-hextra path="/documentation/llm/cost-controls/dashboard/" >}}) |
| **Watch traffic health.** Chart request rates, errors, and latency. Alert when a value crosses a threshold. | [Metrics]({{< link-hextra path="/documentation/observability/metrics/" >}}) |
| **Follow one request across services.** Send traces to the tracing backend that you already run. | [Traces]({{< link-hextra path="/documentation/observability/traces/" >}}) |
| **Check what configuration a proxy runs.** Inspect listeners, routes, policies, and models in the built-in UI. | [UI]({{< link-hextra path="/documentation/observability/ui/" >}}) |
| **Use a specialized LLM observability platform.** Send prompt logs, cost data, and evaluations to a platform such as Langfuse or LangSmith. | [LLM observability integrations]({{< link-hextra path="/integrations/llm/observability/" >}}) |

## Guides {#guides}
