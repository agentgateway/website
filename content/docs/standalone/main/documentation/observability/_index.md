---
title: Observability
weight: 67
description: Monitor agentgateway with metrics, distributed traces, and access logs.
prev: /docs/integrations
next: /docs/operations
disableCards: true
aliases:
  - ../integrations/observability/
  - ../reference/observability/
---

Three observability signals are available in agentgateway out of the box. The signals are **metrics**, **distributed traces**, and **access logs**. You can use these signals individually or together with tools like Prometheus and Grafana to monitor traffic health, LLM performance, and MCP tool usage.

{{< cards >}}
  {{< card path="/documentation/observability/metrics/" title="Metrics" subtitle="Prometheus-compatible endpoint for request, LLM, MCP, and connection metrics" >}}
  {{< card path="/documentation/observability/traces/" title="Traces" subtitle="OTLP distributed tracing with OpenTelemetry semantic conventions for LLM and MCP traffic" >}}
  {{< card path="/documentation/observability/access-logs/" title="Access logs" subtitle="Per-request structured logs with CEL-based filtering, enrichment, and OTLP export" >}}
{{< /cards >}}

## Common use cases {#use-cases}

| Use case | Start here |
|---|---|
| **Audit who called which model or tool.** Every request is logged with the caller, the model, the token counts, and the cost. | [View access logs]({{< link-hextra path="/documentation/observability/access-logs/view/" >}}) |
| **Replay an agent task step by step.** Open a logged request in the UI to see the prompt, the model reply, each tool call, and the tokens spent in each step. | [View access logs in the UI]({{< link-hextra path="/documentation/observability/access-logs/view/#view-access-logs-in-the-ui" >}}) |
| **Report LLM spend.** View spend and token usage over time by user, model, and provider. | [Cost dashboard]({{< link-hextra path="/documentation/llm/cost-controls/dashboard/" >}}) |
| **Watch traffic health.** Chart request rates, errors, latency, and token usage. Alert when a value crosses a threshold. | [Metrics]({{< link-hextra path="/documentation/observability/metrics/" >}})<br>[Grafana dashboard]({{< link-hextra path="/documentation/observability/metrics/grafana/" >}}) |
| **Follow one request across services.** Send traces to the tracing backend that you already run. | [Sample tracing configurations]({{< link-hextra path="/documentation/observability/traces/configs/" >}}) |
| **Keep user identity out of shipped logs.** Remove or rename fields before logs leave the gateway. | [Remove fields from logs]({{< link-hextra path="/documentation/observability/access-logs/view/#identity-in-logs" >}}) |

## Observability by traffic type

Different traffic types expose additional signal-specific fields.

- **LLM traffic**: token counts, model names, provider, cost, time to first token, and time per output token are available in all three signals. See [Observe LLM traffic]({{< link-hextra path="/documentation/llm/observability/" >}}).
- **MCP traffic**: session ID, method, server, and resource are available in traces and metrics. See [Observe MCP traffic]({{< link-hextra path="/documentation/mcp/mcp-observability/" >}}).

## External LLM observability platforms

For specialized LLM observability platforms with prompt logging, cost tracking, and evaluation capabilities, such as Langfuse, Langsmith, or Phoenix, see the [LLM Observability integrations]({{< link-hextra path="/integrations/llm/observability/" >}}).
