---
title: Budget and spend limits
weight: 40
description: Cap LLM spend per API key in dollars or tokens, with per-key budgets or with rate limiting.
---

Cap how much each API key can spend on LLM traffic, in US dollars or in tokens.

## About budget and spend limits

Agentgateway has several ways to cap LLM usage. They solve different problems, and you can use more than one at the same time.

| | Per-key budgets | Rate limit token budgets |
| -- | -- | -- |
| Where you configure it | Each entry in `apiKey.keys` | A `localRateLimit` or `remoteRateLimit` policy |
| Unit | US dollars or tokens | Tokens only, so a spend cap is an estimate that drifts when prices or the model mix change |
| Scope | One API key | A local limit without a `key` is gateway-wide. A local limit with a `key` has one bucket for each value of the `key` expression, such as one bucket for each API key. A remote limit uses the descriptors that you choose. |
| Window | A fixed window that is aligned to the Unix epoch | A token bucket that refills at an interval |
| Where the count lives | A database that agentgateway manages | Memory for a local limit, or a rate limit server for a remote limit |
| Action when the limit is reached | Reject the request, or record the overage and allow it | Reject the request |
| Extra components | A database | None for a local limit, with or without a `key`. A remote limit needs a rate limit server, which shares the counts across every agentgateway instance. |
| Modes | Standalone only | Standalone and Kubernetes |
| When to choose it | You want a true dollar cap, because a budget charges the realized cost of each request | You want to smooth burst traffic, because a token bucket refills continuously and a budget window does not, or you run in Kubernetes mode |

- [Per-key dollar or token budgets]({{< link-hextra path="/documentation/llm/cost-controls/budget-limits/per-key/" >}}) caps what one API key spends, in dollars or tokens, and limits which models it can reach.
- [Rate limit token budgets]({{< link-hextra path="/documentation/llm/cost-controls/budget-limits/rate-limit/" >}}) caps token usage with a token bucket, gateway-wide or per user, in agentgateway's memory or in a rate limit server.

> [!NOTE]
> Per-key budgets work in standalone mode only. The Kubernetes API does not carry the `budgets` or `allowedModels` fields, so a Kubernetes deployment uses [rate limit token budgets]({{< link-hextra path="/documentation/llm/cost-controls/budget-limits/rate-limit/" >}}).

## How per-key budgets work

A budget belongs to one entry in `apiKey.keys`. Each budget has a name, a limit, and an action to take when the key goes over the limit. A budget can also have an optional window.

Per-key budgets apply only to LLM requests that reach an AI backend. If the same API key protects non-LLM traffic, agentgateway authenticates that traffic but does not check, charge, or block it with the key's budgets.

Every budget needs a database. Agentgateway keeps the running count for each budget in the database that you set in `config.database`, and refuses to start when a key has a budget but that section is missing. To set up the database, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}).

Agentgateway charges usage to a budget **after** the LLM response returns, because the provider reports the token counts and the cost only in the response. This ordering has two consequences:

- The request that crosses the limit still completes. Agentgateway rejects the **next** request. A budget is therefore a cap on what a key can start, not a hard ceiling on what it spends.
- When the provider does not report the unit that the budget needs, agentgateway does not charge the request at all. Agentgateway logs the request, but cannot charge or reject the request after the fact.
- A streamed request is charged too. For a Chat Completions stream, agentgateway asks the provider to report usage at the end of the stream, even when the client did not ask for the usage. The client therefore also receives the final usage chunk.

Agentgateway holds the running count in memory and writes it to the database every five seconds, which keeps the database off the request path. The database also makes the count survive a restart.

## How budget windows work

A window is aligned to the Unix epoch, not to the first request that uses the key. A `1h` window follows UTC clock hours, a `24h` window starts at midnight UTC, and a `30d` window uses consecutive 30-day periods rather than calendar months. Every key with the same window length therefore resets at the same moment. If you omit `window`, the budget keeps accumulating usage and never resets. If you change the window length or the limit unit of an existing budget, including adding or removing `window`, the usage resets to zero. Counting starts again in the current window of the new length. If several agentgateway instances share the database, apply the change to all of them at the same time. Until every instance has the new configuration, each instance replaces the usage that the others store, so the budget undercounts usage.

## Guides
