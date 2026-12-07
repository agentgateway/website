---
title: LLM consumption
weight: 20
description: Route and manage traffic to LLM providers through a unified AI gateway interface.
---

Route requests from your apps, agents, and coding assistants to LLM providers through one Gateway endpoint. Use when you need to control who can call which model, cap what each caller spends, and keep a record of every request.

## Common use cases {#use-cases}

| Use case | Start here |
|---|---|
| **Reach several providers through one endpoint.** A developer wants both Claude and GPT models without pasting provider keys into every tool. Add each provider to the gateway once, then point every client at the same gateway URL. | [LLM providers]({{< link-hextra path="/integrations/llm/providers/" >}}) |
| **Keep provider keys on the gateway.** Store provider keys in the cluster and give each client a virtual key that you can revoke without affecting other clients. | [Manage API keys]({{< link-hextra path="/documentation/llm/api-keys/" >}})<br>[Virtual keys]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}) |
| **Connect a coding assistant or app.** Point Claude Code, Codex, Cursor, or an OpenAI SDK app at the gateway instead of at the provider. | [LLM clients]({{< link-hextra path="/integrations/llm/clients/" >}}) |
| **Limit who can call which model.** Allow or deny requests based on the identity of the caller, such as a JWT claim. | [RBAC for LLMs]({{< link-hextra path="/documentation/llm/rbac/" >}}) |
| **Cap what a key, user, or route spends.** An on-call agent gets a token or dollar budget that resets on a schedule. | [Budget and spend limits]({{< link-hextra path="/documentation/llm/cost-controls/budget-limits/" >}}) |
| **Answer who spent what.** A finance team asks for last month's LLM spend. View spend and token usage over time by user, model, and provider. | [Cost dashboard]({{< link-hextra path="/documentation/llm/cost-controls/dashboard/" >}}) |
| **Block harmful or sensitive content.** Screen prompts and responses before the content reaches the model or the caller. | [Guardrails]({{< link-hextra path="/documentation/llm/guardrails/" >}}) |
| **Stay available when a model fails.** Fail over to another model or provider when the first choice returns errors or is rate limited. | [Failover]({{< link-hextra path="/documentation/llm/failover/" >}}) |

## Guides {#guides}
