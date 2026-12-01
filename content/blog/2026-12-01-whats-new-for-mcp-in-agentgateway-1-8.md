---
title: "What's new for MCP in agentgateway 1.8"
category: "Tutorial"
toc: true
publishDate: 2026-12-01
author: "Sebastian Maniak"
description: "The four MCP changes in agentgateway 1.8, told as four problems: one gateway for many teams, sharing Agent Skills without name clashes, tool failures hidden behind HTTP 200, and guardrails for long-running tasks. For each one: what the problem is, why it matters, and how 1.8 solves it."
---

agentgateway 1.8 is out, and a lot of people made it happen:

- **49 contributors**, 19 of them first-time (308 all time)
- **232 commits**
- **6.5k stars** (+800 since v1.7)
- **97M Docker pulls** (+21M since v1.7)

This post is about what the release does for MCP. A year ago, most MCP setups were one agent talking to one server. Today a gateway usually sits in front of many servers, owned by different teams, used by agents that run for minutes instead of seconds. That growth creates four problems, and 1.8 has an answer for each:

1. Different teams need different MCP servers and different rules.
2. Teams want to share Agent Skills, and their skills have the same names.
3. A tool can fail while your dashboard says everything is fine.
4. Long-running tasks have their own requests, and nothing was checking them.

For each one we cover what the problem is, why it matters, and how 1.8 handles it. We ran everything in this post on a real gateway, and the outputs are from that run.

## The setup we used

One agentgateway 1.8.0 binary sits in front of three small MCP servers, each standing in for a team:

```mermaid
flowchart LR
  C[MCP client<br/>curl or FastMCP] --> G[agentgateway 1.8.0<br/>:3000]
  G -->|/mcp| P[platform<br/>skills + tools]
  G -->|/mcp| D[docs<br/>skills + task tool]
  G -->|/sales/mcp| R[crm<br/>tools]
```

- **`platform`** has two skills (`code-review`, `deploy-checklist`) and two tools: `get_service_status` and a dangerous `delete_db`.
- **`docs`** has two skills (`code-review`, `release-notes`) and `build_site`, a slow tool that runs as a task.
- **`crm`** has three tools: `list_accounts`, `update_account` and its own `delete_db`.

The servers are built with [FastMCP](https://gofastmcp.com) 4.2.6. The full gateway config is at the [end of the post](#run-it-yourself).

## 1. One gateway, many teams

### The problem

The simplified `mcp` config block could serve one set of MCP servers on one path. As soon as a second team wanted its own endpoint, such as `/sales/mcp` for the sales tools, you had to leave the simplified config and rewrite everything in the full `binds` format.

### Why it matters

Teams don't share the same needs. The sales team should see the CRM tools and nothing else. The platform team's agents should never see customer accounts. Some rules, though, belong to everyone: no agent, on any endpoint, should be able to drop a database.

So you need two things at once: separate endpoints with their own rules, and a set of shared rules that no endpoint can switch off.

### How 1.8 does it

The `mcp` block now has an `endpoints` list. Each endpoint gets its own path, servers and policies, and inherits everything set at the top level:

```yaml
mcp:
  policies:                       # shared by every endpoint
    mcpAuthorization:
      rules:
      - deny: 'mcp.tool.name == "delete_db"'
  targets:                        # served at /mcp
  - name: platform
    mcp:
      host: http://127.0.0.1:9101/mcp
  - name: docs
    mcp:
      host: http://127.0.0.1:9102/mcp
  endpoints:
  - path: /sales/mcp
    targets:
    - name: crm
      mcp:
        host: http://127.0.0.1:9103/mcp
    policies:
      mcpAuthorization:
        rules:                    # added to the shared deny rule
        - allow: 'mcp.tool.name.startsWith("list_")'
```

Each path now shows only its own tools. `delete_db` is gone everywhere, and `/sales/mcp` shows only the tools that match its `allow` rule:

```text
# /mcp tools/list
["platform_get_service_status","docs_build_site"]
# /sales/mcp tools/list
["list_accounts"]
```

A blocked tool doesn't return "access denied". It looks like it doesn't exist, so an agent learns nothing about what is hidden:

```text
# /sales/mcp delete_db
{"code":-32602,"message":"unknown resource"}
```

The important detail is how the two levels combine. For most policies, an endpoint's version replaces the shared one. Authorization is different: rules from both levels apply together. We tested this by changing the sales rule to `allow: "true"`, which allows everything. `update_account` appeared, and `delete_db` stayed blocked:

```text
# tools/list
["list_accounts","update_account"]
# delete_db (endpoint allows everything, shared deny still applies)
{"code":-32602,"message":"unknown resource"}
```

A team can open up its own endpoint, but it can't remove a rule the platform owner set for everyone.

The same servers and rules are also in the agentgateway UI. These two screenshots are from a different 1.8.0 gateway, one with four public MCP servers on a single endpoint. The **MCP > Servers** page lists the servers:

{{< reuse-image src="img/blog/whats-new-mcp-agentgateway-1-8/ui-mcp-servers.png" alt="The MCP Servers page in the agentgateway 1.8.0 UI, listing four MCP servers with their transport and target URL" >}}

The **MCP > Policies** page has a card for each policy, including the MCP authorization and MCP guardrails policies used in this post:

{{< reuse-image src="img/blog/whats-new-mcp-agentgateway-1-8/ui-mcp-policies.png" alt="The MCP Policies page in the agentgateway 1.8.0 UI, with cards for MCP authentication, MCP authorization, MCP guardrails, CORS and other policies" >}}

According to the release notes, the UI also groups MCP servers by endpoint, and the MCP playground can pick which endpoint to use. The gateway in the screenshots has one endpoint, so we didn't see the grouping ourselves.

## 2. Sharing skills without name clashes

### The problem

Agent Skills are packaged instructions for an agent: a `SKILL.md` file plus supporting files such as checklists and templates. The [Skills extension](https://modelcontextprotocol.io/extensions/skills/overview) (SEP-2640) lets an MCP server hand them out, each at a `skill://` address.

That works well with one server. With several servers behind one endpoint, names clash. In our setup, the platform team and the docs team each wrote a skill called `code-review`, and both servers publish it at the same address:

```text
# direct to platform server (no gateway)
["skill://code-review/SKILL.md","skill://deploy-checklist/SKILL.md"]
# direct to docs server (no gateway)
["skill://code-review/SKILL.md","skill://release-notes/SKILL.md"]
```

### Why it matters

Skills are how teams pass their know-how to agents, so you want agents to find all of them in one place. But an agent that asks for `code-review` and gets the wrong team's version will follow the wrong instructions, and nothing will tell it so. Asking every team to pick globally unique names doesn't scale. And once skills are shared, you also need a way to decide which agents get which skills.

### How 1.8 does it

agentgateway 1.8 supports the Skills extension, including across several servers behind one endpoint. It merges the lists and puts the server name into every address:

```text
# through agentgateway /mcp
["skill://platform/code-review/SKILL.md","skill://platform/deploy-checklist/SKILL.md",
 "skill://docs/code-review/SKILL.md","skill://docs/release-notes/SKILL.md"]
```

Now there are two distinct skills, and when an agent reads a file from one of them, the gateway sends the request to the right server:

```text
# resources/read skill://platform/code-review/references/checklist.md
{"uri":"skill://platform/code-review/references/checklist.md",
 "text":"- [ ] Tests cover the new behavior\n- [ ] Config changes are documented\n- [ ] No secrets in logs\n"}
```

Neither team changed anything, and the agent doesn't need to know a gateway is involved. A standard FastMCP client pointed at the gateway lists all four skills and downloads one, with the file digests verified:

```text
skills/list -> 4 skills
read_skill skill://docs/release-notes/SKILL.md -> verified files: ['SKILL.md', 'templates/release.md']
```

Skills also go through the same authorization rules as tools. A rule can match on the server a skill comes from (`mcp.resource.target`) and on the skill's original address (`mcp.resource.name`). This one rule hides the docs team's `code-review` skill:

```yaml
- deny: 'mcp.resource.target == "docs" && mcp.resource.name.startsWith("skill://code-review/")'
```

After that, the docs version is gone from the list and can't be fetched, while the platform team's skill with the same name still works:

```text
# skills/list
["skill://platform/code-review/SKILL.md","skill://platform/deploy-checklist/SKILL.md","skill://docs/release-notes/SKILL.md"]
# skills/get skill://docs/code-review/SKILL.md
{"code":-32602,"message":"unknown resource"}
```

## 3. Failures that look like successes

### The problem

When an MCP tool fails, the HTTP response is usually still `200`. The failure is inside the body, as `isError: true`. Here we asked `get_service_status` about a service it doesn't know:

```text
HTTP 200
{"resultType":"complete","content":[{"type":"text","text":"unknown service: payments"}],"isError":true, ...}
```

### Why it matters

Most monitoring is built on HTTP status codes. To that monitoring, this call succeeded. A tool could fail on every call and the dashboard would stay green, with no alert. You would hear about it from the people whose agents stopped working.

There is a second gap. A call the gateway blocks on purpose and a call where the tool itself breaks are very different events, and you want to count them separately.

### How 1.8 does it

The `agentgateway_mcp_requests_total` metric now has an `outcome` label that says what really happened to each call. These are the values we saw:

| `outcome` | What happened |
|---|---|
| `success` | The tool ran and returned a result. |
| `tool_error` | The tool ran and returned `isError: true`. |
| `gateway_error` | The gateway stopped the call, for example with an authorization rule. |
| `unknown` | The call started a task, so there is no result yet. |

Here is what our session looked like in the metrics, trimmed to the labels that matter:

```text
agentgateway_mcp_requests_total{method="tools/call",outcome="success",server="platform",resource="get_service_status",...} 4
agentgateway_mcp_requests_total{method="tools/call",outcome="tool_error",server="platform",resource="get_service_status",...} 3
agentgateway_mcp_requests_total{method="tools/call",outcome="gateway_error",server="crm",resource="_OTHER",...} 6
agentgateway_mcp_requests_total{method="tools/call",outcome="success",server="crm",resource="list_accounts",...} 2
agentgateway_mcp_requests_total{method="tools/call",outcome="unknown",server="docs",resource="_OTHER",...} 3
```

The three failed `get_service_status` calls are now visible, and the six blocked `delete_db` and `update_account` attempts are counted on their own line. The error rate for each tool becomes one PromQL expression that you can alert on:

```promql
sum by (server, resource) (rate(agentgateway_mcp_requests_total{outcome="tool_error"}[5m]))
```

One thing to watch for: the values in the metrics are snake_case (`tool_error`), while the release notes spell them `ToolError` and so on. The release notes also list `ProtocolError`, for JSON-RPC errors from the server. We didn't trigger one in this run.

## 4. Guardrails for long-running tasks

### The problem

Some tool calls take minutes, such as building a site or running a report. MCP tasks (SEP-2663) handle this: the server answers right away with a task handle, and the client comes back later. It checks progress with `tasks/get`, and it can also send `tasks/update` or `tasks/cancel`.

Before 1.8, `mcpGuardrails` did not run on those follow-up requests. They went straight to the server.

### Why it matters

The follow-up requests are where the control is. `tasks/cancel` stops work that is already running. `tasks/update` sends new input into a running task. If your guardrails check the first call and skip everything after it, an agent can do through a follow-up request what it could never do in the call itself.

We confirmed the gap. On agentgateway 1.7.0, with a guardrail configured to reject cancellation, the gateway forwarded `tasks/cancel` anyway and the task was cancelled.

### How 1.8 does it

In 1.8, `mcpGuardrails` request processors also run on `tasks/*` methods. This guardrail rejects every attempt to cancel a task:

```yaml
mcpGuardrails:
  processors:
  - kind: expression
    methods: { "tasks/*": request }
    condition: 'mcp.methodName == "tasks/cancel"'
    reject: tasks cannot be cancelled through this gateway
```

It is a CEL expression that runs inside the gateway, so there is no extra service to deploy. We started a site build, checked on it, tried to cancel it, and waited:

```text
# tools/call docs_build_site -> task
{"resultType":"task","taskId":"docs+WcwYNciVoeQWkV9HUvD3-LmbRlv_x3SXUcoBT8DZDrQ","status":"working"}
# tasks/get (guardrail runs, passes)
{"resultType":"complete","taskId":"docs+WcwYNciVoeQWkV9HUvD3-LmbRlv_x3SXUcoBT8DZDrQ","status":"working"}
# tasks/cancel (rejected by the guardrail)
{"jsonrpc":"2.0","id":1,"error":{"code":-32001,"message":"tasks cannot be cancelled through this gateway"}}
# tasks/get after the task finishes
{"status":"completed","text":"site built in 15s"}
```

The cancel was rejected and the build finished. To be sure the guardrail was the reason, we removed `mcpGuardrails` from the config and tried again: the cancel went through and the task ended as `cancelled`.

Notice the task ID starts with `docs+`. When one endpoint combines several servers, the gateway adds the server name to each task ID, so follow-up requests go back to the server that owns the task.

The same matching works for `kind: remote` processors, which call your own guardrail service. agentgateway's own test suite uses one to screen `tasks/update` input before it reaches a running task. In this post we only tried the in-process `expression` processor, on `tasks/get` and `tasks/cancel`.

## Run it yourself

Download the release binary:

```bash
curl -sL -o agentgateway \
  https://github.com/agentgateway/agentgateway/releases/download/v1.8.0/agentgateway-linux-amd64
chmod +x agentgateway
./agentgateway --version   # "version": "1.8.0"
```

This is the full config we used. Point the three `host` values at your own MCP servers:

```yaml
gateways:
  default:
    port: 3000
mcp:
  policies:                       # shared by every endpoint
    mcpAuthorization:
      rules:
      - deny: 'mcp.tool.name == "delete_db"'
    mcpGuardrails:
      processors:
      - kind: expression
        methods: { "tasks/*": request }
        condition: 'mcp.methodName == "tasks/cancel"'
        reject: tasks cannot be cancelled through this gateway
  targets:                        # served at /mcp
  - name: platform
    mcp:
      host: http://127.0.0.1:9101/mcp
  - name: docs
    mcp:
      host: http://127.0.0.1:9102/mcp
  endpoints:
  - path: /sales/mcp
    targets:
    - name: crm
      mcp:
        host: http://127.0.0.1:9103/mcp
    policies:
      mcpAuthorization:
        rules:                    # added to the shared deny rule
        - allow: 'mcp.tool.name.startsWith("list_")'
```

```bash
./agentgateway -f config.yaml
```

The gateway serves MCP on `:3000`, metrics on `:15020/metrics`, and the UI on `localhost:15000/ui`. Our clients used MCP protocol revision `2026-07-28`.

To go further:

- [agentgateway 1.8.0 release notes](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.0)
- [Standalone quick start](/docs/standalone/latest/documentation/quickstart/)
- [MCP docs](/docs/standalone/latest/documentation/mcp/)
- [MCP observability and metrics, including the `outcome` label](/docs/standalone/main/documentation/mcp/mcp-observability/)
- [MCP Skills extension](https://modelcontextprotocol.io/extensions/skills/overview)
