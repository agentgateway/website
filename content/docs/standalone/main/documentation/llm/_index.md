---
title: LLM consumption
weight: 30
description: Overview of LLM provider integration and consumption patterns
prev: /configuration/security
next: /docs/observability
---

Route requests from your apps, agents, and coding assistants to LLM providers through one endpoint. Use when you need to control who can call which model, cap what each caller spends, and keep a record of every request.

## Common use cases {#use-cases}

| Use case | Start here |
|---|---|
| **Reach several providers through one endpoint.** A developer wants both Claude and GPT models without pasting provider keys into every tool. Add each provider to the gateway once, then point every client at the same gateway URL. | [LLM providers]({{< link-hextra path="/integrations/llm/providers/" >}}) |
| **Keep provider keys on the gateway.** Give each client a virtual key that you can revoke without affecting other clients. The provider key never leaves the gateway. | [Virtual keys]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}) |
| **Connect a coding assistant or app.** Point Claude Code, Codex, Cursor, or an OpenAI SDK app at the gateway instead of at the provider. | [LLM clients]({{< link-hextra path="/integrations/llm/clients/" >}}) |
| **Give an agent its own key, model list, and spend cap.** An on-call agent gets one key that can reach one model with a monthly dollar budget. | [Per-key budgets]({{< link-hextra path="/documentation/llm/cost-controls/budget-limits/per-key/" >}}) |
| **Answer who spent what.** A finance team asks for last month's LLM spend. View spend and token usage over time by user, model, and provider. | [Cost dashboard]({{< link-hextra path="/documentation/llm/cost-controls/dashboard/" >}}) |
| **Review what an agent did.** Open a logged request to replay the prompt, the model reply, and each tool call in order. | [View access logs in the UI]({{< link-hextra path="/documentation/observability/access-logs/view/#view-access-logs-in-the-ui" >}}) |
| **Block harmful or sensitive content.** Screen prompts and responses before the content reaches the model or the caller. | [Prompt guards]({{< link-hextra path="/documentation/llm/prompt-guards/" >}}) |
| **Stay available when a model fails.** Fail over to another model or provider when the first choice returns errors or is rate limited. | [Virtual models]({{< link-hextra path="/documentation/llm/virtual-models/" >}}) |
| **Test a model before an app uses the model.** Send a chat request through the gateway from the UI to confirm that the provider, model, and policies work. | [LLM playground]({{< link-hextra path="/documentation/llm/playground/" >}}) |

## Guides {#guides}
