---
title: "What's new for MCP in agentgateway 1.8"
category: "Tutorial"
toc: true
publishDate: 2026-12-01
author: "Sebastian Maniak"
description: "A hands-on tour of the four MCP changes in agentgateway 1.8: several MCP endpoints in the simplified config, the Skills extension across multiplexed servers, an outcome label on MCP metrics, and guardrails for long-running tasks. Every config and output in this post comes from a real run."
---

agentgateway 1.8 has four changes for anyone running MCP servers behind the gateway. Instead of listing them, this post sets up a small lab and tries each one, so you can see what it does and copy the config.

Quick stats for the release:

- **49 contributors**, 19 of them first-time (308 all time)
- **232 commits**
- **6.5k stars** (+800 since v1.7)
- **97M Docker pulls** (+21M since v1.7)

Here are the four changes in plain terms:

| Change | What it means for you |
|---|---|
| **Several MCP endpoints in the simplified config** | One `mcp` block can serve different MCP servers on different paths, each with its own rules. |
| **The Skills extension** | Agents can discover and download Agent Skills through the gateway, even when the skills come from several servers. |
| **An `outcome` label on MCP metrics** | A tool that fails with HTTP `200` now shows up as a failure in Prometheus. |
| **`mcpGuardrails` for `tasks/*`** | Guardrails also check requests about long-running tasks, such as cancelling one. |

Every config and output below comes from a real run. Where we didn't test something, we say so.

## The lab

The lab is one agentgateway 1.8.0 binary in front of three small MCP servers. No Kubernetes is needed.

```mermaid
flowchart LR
  C[MCP client<br/>curl or FastMCP] --> G[agentgateway 1.8.0<br/>:3000]
  G -->|/mcp| P[platform<br/>skills + tools]
  G -->|/mcp| D[docs<br/>skills + task tool]
  G -->|/sales/mcp| R[crm<br/>tools]
```

Each server stands in for a team:

| Server | Reached at | Skills | Tools |
|---|---|---|---|
| `platform` | `/mcp` | `code-review`, `deploy-checklist` | `get_service_status` (fails for unknown services), `delete_db` |
| `docs` | `/mcp` | `code-review`, `release-notes` | `build_site` (long-running, runs as an MCP task) |
| `crm` | `/sales/mcp` | none | `list_accounts`, `update_account`, `delete_db` |

Two things in this setup are deliberate:

- **Both teams have a skill named `code-review`.** That lets us see how the gateway keeps two skills with the same name apart.
- **`delete_db` exists on two servers.** That gives us something dangerous to block.

All three servers use [FastMCP](https://gofastmcp.com) 4.2.6, which implements the Skills extension and the SEP-2663 tasks extension (through `fastmcp-tasks`). Clients talk to the gateway with MCP protocol revision `2026-07-28`.

## Set it up

### 1. Download agentgateway

```bash
curl -sL -o agentgateway \
  https://github.com/agentgateway/agentgateway/releases/download/v1.8.0/agentgateway-linux-amd64
chmod +x agentgateway
./agentgateway --version   # "version": "1.8.0"
```

### 2. Create the MCP servers

Install FastMCP:

```bash
uv venv .venv
uv pip install --python .venv/bin/python "fastmcp==4.2.6" "fastmcp-tasks==4.2.6"
```

The `platform` server is short. `SkillsDirectoryProvider` serves every Agent Skills folder under a directory, and the two tools are plain Python functions:

```python
# platform_server.py
from fastmcp import FastMCP
from fastmcp.exceptions import ToolError
from fastmcp.skills.provider import SkillsDirectoryProvider

mcp = FastMCP("platform", providers=[SkillsDirectoryProvider("skills/platform")])

@mcp.tool
def get_service_status(service: str) -> str:
    """Return the status of a platform service."""
    known = {"gateway": "healthy", "billing": "degraded"}
    if service not in known:
        raise ToolError(f"unknown service: {service}")   # returned as isError: true
    return f"{service}: {known[service]}"

@mcp.tool
def delete_db(name: str) -> str:
    """Drop a database (dangerous)."""
    return f"dropped {name}"

mcp.run(transport="http", host="127.0.0.1", port=9101)
```

The `docs` server does the same with `skills/docs`. It also registers the tasks extension and marks one tool with `task=True`, which makes it run as a long-running task:

```python
from fastmcp_tasks import TasksExtension

mcp.add_extension(TasksExtension(url="memory://"))

@mcp.tool(task=True)
async def build_site(seconds: int = 30) -> str:
    """Build the docs site. Long-running, so it runs as a task."""
    await asyncio.sleep(seconds)
    return f"site built in {seconds}s"
```

### 3. Write the gateway config

This is the whole config. The comments mark the three parts we come back to later.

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

In words, the config says:

- Nobody can call `delete_db`, on any endpoint.
- Nobody can cancel a task through the gateway.
- `/mcp` serves the `platform` and `docs` servers together.
- `/sales/mcp` serves the `crm` server, and only tools whose names start with `list_` are allowed there.

### 4. Start the gateway

```bash
./agentgateway -f config.yaml
```

The gateway now listens on three ports:

| Port | What it serves |
|---|---|
| `:3000` | MCP traffic |
| `:15020/metrics` | Prometheus metrics |
| `localhost:15000/ui` | The agentgateway UI |

### A note on the examples

The examples below send single JSON-RPC requests with curl. For the `2026-07-28` protocol revision, each request carries the protocol `_meta` block and the `Mcp-Method` and `Mcp-Name` headers. We used a small `rpc.sh <url> <method> '<params>' [name]` wrapper to add them, and the outputs show only the part of each response that matters.

## 1. Several MCP endpoints in the simplified config

**The problem.** Before 1.8, the simplified `mcp` block could serve one set of MCP servers. If you wanted a second set on another path, for example a separate endpoint for the sales team, you had to switch to the full `binds` configuration.

**What changed.** The `mcp` block now has an `endpoints` list. The rules are short:

- Each endpoint has its own `path`, `targets` and `policies`.
- Endpoints inherit the top-level settings and policies.
- If an endpoint sets a policy that also exists at the top level, the endpoint's version replaces it.
- Authorization is the exception. `authorization` and `mcpAuthorization` rules from both levels apply together.

**Try it.** List the tools on each path. Each path sees only its own servers:

```text
# /mcp tools/list
["platform_get_service_status","docs_build_site"]
# /sales/mcp tools/list
["list_accounts"]
```

Three things explain this output:

- `/mcp` combines two servers, so each tool name gets its server's name as a prefix (`platform_`, `docs_`).
- `delete_db` is missing from both lists because the shared rule denies it.
- `update_account` is missing from `/sales/mcp` because it doesn't match the endpoint's `allow` rule.

Calling the tools gives the same result. A blocked tool looks like a tool that doesn't exist:

```text
# /sales/mcp list_accounts (endpoint allow matches)
{"result":["acme","globex","initech"]}
# /sales/mcp update_account (no allow rule matches)
{"code":-32602,"message":"unknown resource"}
# /sales/mcp delete_db (shared deny)
{"code":-32602,"message":"unknown resource"}
# /mcp platform_get_service_status (the /sales allow rule does not apply here)
[{"type":"text","text":"gateway: healthy"}]
```

**Checking that the rules really combine.** An endpoint that could override the shared deny rule would be a security hole, so we tested it. We changed the `/sales/mcp` rule to `allow: "true"`, which allows everything. `update_account` appeared, but `delete_db` stayed blocked by the shared rule:

```text
# tools/list
["list_accounts","update_account"]
# delete_db (endpoint allows everything, shared deny still applies)
{"code":-32602,"message":"unknown resource"}
```

According to the release notes, the UI also groups MCP servers by endpoint, and the MCP playground can pick which endpoint to use. We didn't test the UI for this post.

## 2. Skills across multiplexed servers

**What Skills are.** The [Skills extension](https://modelcontextprotocol.io/extensions/skills/overview) (`io.modelcontextprotocol/skills`, SEP-2640) lets an MCP server hand out Agent Skills. It works like this:

- Each skill is a set of `skill://` resources: a `SKILL.md` file plus any supporting files.
- `skills/list` and `skills/get` return each skill's frontmatter and a list of its files, with sizes and SHA-256 digests.
- The files themselves are read with `resources/read`.

**What changed.** agentgateway 1.8 supports the extension, including the harder case where one endpoint combines several servers. The gateway advertises the extension in `server/discover`:

```json
"extensions": {
  "io.modelcontextprotocol/skills": {},
  "io.modelcontextprotocol/tasks": {},
  "io.modelcontextprotocol/ui": {}
}
```

**The name collision.** Ask each server directly, without the gateway, and both return a skill at the same address, `skill://code-review/SKILL.md`:

```text
# direct to platform server (no gateway)
["skill://code-review/SKILL.md","skill://deploy-checklist/SKILL.md"]
# direct to docs server (no gateway)
["skill://code-review/SKILL.md","skill://release-notes/SKILL.md"]
```

**How the gateway solves it.** Through `/mcp`, the gateway merges both lists and puts the server name into every address. That includes the addresses inside each skill's file list. Now the two `code-review` skills are different:

```text
# through agentgateway /mcp
["skill://platform/code-review/SKILL.md","skill://platform/deploy-checklist/SKILL.md",
 "skill://docs/code-review/SKILL.md","skill://docs/release-notes/SKILL.md"]
```

When a client reads one of these addresses, the gateway sends the request to the right server:

```text
# resources/read skill://platform/code-review/references/checklist.md
{"uri":"skill://platform/code-review/references/checklist.md",
 "text":"- [ ] Tests cover the new behavior\n- [ ] Config changes are documented\n- [ ] No secrets in logs\n"}
```

**What an agent sees.** An agent doesn't need to know a gateway is involved. This FastMCP client turns on the skills client extension, lists the skills, and downloads one with digest verification:

```python
from fastmcp import Client
from fastmcp.skills import SkillsClientExtension

client = Client("http://localhost:3000/mcp", extensions=[SkillsClientExtension()])
async with client:
    for s in await client.list_skills():
        print(s.uri, s.frontmatter.name, [r.uri for r in s.resources])
    skill = await client.read_skill("skill://docs/release-notes/SKILL.md")
    print(sorted(skill.files))
```

```text
skills/list -> 4 skills
  skill://platform/code-review/SKILL.md  name='code-review'  files=['skill://platform/code-review/SKILL.md', 'skill://platform/code-review/references/checklist.md']
  skill://platform/deploy-checklist/SKILL.md  name='deploy-checklist'  files=['skill://platform/deploy-checklist/SKILL.md']
  skill://docs/code-review/SKILL.md  name='code-review'  files=['skill://docs/code-review/SKILL.md']
  skill://docs/release-notes/SKILL.md  name='release-notes'  files=['skill://docs/release-notes/SKILL.md', 'skill://docs/release-notes/templates/release.md']
skills/get skill://docs/release-notes/SKILL.md -> description="Draft release notes from merged pull requests in the docs team's format."
read_skill skill://docs/release-notes/SKILL.md -> verified files: ['SKILL.md', 'templates/release.md']
```

### Controlling which skills an agent sees

Skills go through `mcpAuthorization` the same way tools do. A rule can use two fields:

| Field | What it holds | Example |
|---|---|---|
| `mcp.resource.target` | The server the skill comes from | `docs` |
| `mcp.resource.name` | The skill's address on that server, without the gateway's prefix | `skill://code-review/SKILL.md` |

To hide the docs team's `code-review` skill, add one shared rule:

```yaml
- deny: 'mcp.resource.target == "docs" && mcp.resource.name.startsWith("skill://code-review/")'
```

The skill disappears from the list and can't be fetched directly either. The platform team's skill with the same name is not affected:

```text
# skills/list
["skill://platform/code-review/SKILL.md","skill://platform/deploy-checklist/SKILL.md","skill://docs/release-notes/SKILL.md"]
# skills/get skill://docs/code-review/SKILL.md
{"code":-32602,"message":"unknown resource"}
# resources/read skill://docs/code-review/SKILL.md
{"code":-32602,"message":"unknown resource"}
# skills/get skill://platform/code-review/SKILL.md
"skill://platform/code-review/SKILL.md"
```

## 3. An outcome label on MCP metrics

**The problem.** When an MCP tool fails, the HTTP response is usually still `200`. The failure is inside the body, as `isError: true`. A dashboard built on HTTP status codes shows these calls as healthy.

Here is a call to `get_service_status` with a service the tool doesn't know:

```text
HTTP 200
{"resultType":"complete","content":[{"type":"text","text":"unknown service: payments"}],"isError":true, ...}
```

**What changed.** In 1.8, the `agentgateway_mcp_requests_total` metric has an `outcome` label, so you can count these failures. These are the values we saw:

| `outcome` | Meaning | Where it came from in our run |
|---|---|---|
| `success` | The tool ran and returned a result. | `get_service_status` for a known service, `list_accounts` |
| `tool_error` | The tool ran and returned `isError: true`. | `get_service_status` for an unknown service |
| `gateway_error` | The gateway stopped the call. | The `delete_db` and `update_account` attempts blocked by `mcpAuthorization` |
| `unknown` | The result doesn't exist yet when the call returns. | The `tools/call` that started the `build_site` task |

Here is the `tools/call` series from `:15020/metrics`, trimmed to the labels that matter. The counts are cumulative for the whole session:

```text
agentgateway_mcp_requests_total{method="tools/call",outcome="success",resource_type="tool",server="platform",resource="get_service_status",...,route="internal//mcp"} 4
agentgateway_mcp_requests_total{method="tools/call",outcome="tool_error",resource_type="tool",server="platform",resource="get_service_status",...,route="internal//mcp"} 3
agentgateway_mcp_requests_total{method="tools/call",outcome="gateway_error",resource_type="tool",server="crm",resource="_OTHER",...,route="internal//sales/mcp"} 6
agentgateway_mcp_requests_total{method="tools/call",outcome="success",resource_type="tool",server="crm",resource="list_accounts",...,route="internal//sales/mcp"} 2
agentgateway_mcp_requests_total{method="tools/call",outcome="unknown",resource_type="tool",server="docs",resource="_OTHER",...,route="internal//mcp"} 3
```

**Why it's useful.** The error rate for each tool is now a single PromQL expression:

```promql
sum by (server, resource) (rate(agentgateway_mcp_requests_total{outcome="tool_error"}[5m]))
```

Blocked calls are counted as `gateway_error`, so they don't inflate a tool's error rate.

**One thing to watch for.** The values in the metrics output are snake_case (`success`, `tool_error`, `gateway_error`, `unknown`). The release notes spell them `Success`, `ToolError` and so on. Use the snake_case spelling in your queries. The release notes also list `ProtocolError`, for JSON-RPC errors from the server. We didn't trigger one in this run.

## 4. Guardrails for long-running tasks

**What tasks are.** Some tool calls take a long time. With MCP tasks (SEP-2663, `io.modelcontextprotocol/tasks`), the server answers a long `tools/call` right away with a task handle instead of the result. The client then checks on the task with `tasks/get`. It can also send `tasks/update` or `tasks/cancel`.

**The problem.** Those follow-up requests can change or stop work that is already running, so you may want rules for them too.

**What changed.** In 1.8, `mcpGuardrails` request processors also run on `tasks/*` methods. When one endpoint combines several servers, the gateway also adds the server name to each task ID (`docs+...`), so follow-up requests go back to the right server.

Our config has one guardrail. It looks at every `tasks/*` request before it is forwarded and rejects cancellation:

```yaml
mcpGuardrails:
  processors:
  - kind: expression
    methods: { "tasks/*": request }
    condition: 'mcp.methodName == "tasks/cancel"'
    reject: tasks cannot be cancelled through this gateway
```

Line by line:

- `kind: expression` means the check is a CEL expression that runs inside the gateway. No extra service is needed.
- `methods: { "tasks/*": request }` applies the check to the request phase of every `tasks/*` method.
- `condition` is what to look for. Here it is a `tasks/cancel` request.
- `reject` is the error message the client gets back.

**Try it.** Start the site build, check on it, try to cancel it, and then wait for it to finish:

```text
# tools/call docs_build_site -> task
{"resultType":"task","taskId":"docs+WcwYNciVoeQWkV9HUvD3-LmbRlv_x3SXUcoBT8DZDrQ","status":"working"}
# tasks/get (guardrail runs, passes)
{"resultType":"complete","taskId":"docs+WcwYNciVoeQWkV9HUvD3-LmbRlv_x3SXUcoBT8DZDrQ","status":"working"}
# tasks/cancel (rejected by the guardrail in the request phase)
{"jsonrpc":"2.0","id":1,"error":{"code":-32001,"message":"tasks cannot be cancelled through this gateway"}}
# tasks/get after the task finishes
{"status":"completed","text":"site built in 15s"}
```

The cancel was rejected and the build finished. The gateway log records the rejection:

```text
... mcp.method.name=tasks/cancel mcp.target=docs mcp.resource.type=task error="mcp: mcpGuardrails rejected: tasks cannot be cancelled through this gateway" reason=MCP
```

**Checking that the guardrail is what stopped it.** We ran two controls:

| Setup | What happened to `tasks/cancel` |
|---|---|
| 1.8.0 with the guardrail | Rejected. The task finished. |
| 1.8.0 with `mcpGuardrails` removed | Went through. The task ended as `cancelled`. |
| 1.7.0 with the same guardrail config | Forwarded. The task was cancelled. |

So the guardrail does the blocking, and it only covers `tasks/*` from 1.8.0 on.

**Remote guardrails.** The same `methods` matching applies to `kind: remote` processors, which call your own guardrail service. agentgateway's own test suite uses a remote processor to screen `tasks/update` input before it reaches a running task. In this post we only tried the in-process `expression` processor, on `tasks/get` and `tasks/cancel`.

## Recap

| Change | What we saw |
|---|---|
| Several MCP endpoints | `/mcp` and `/sales/mcp` each served only their own servers. Endpoint `allow` rules were added to the shared `deny` rule and could not override it. |
| Skills extension | Four skills from two servers appeared behind one endpoint. The server name in each address kept the two `code-review` skills apart, and one authorization rule hid a single skill. |
| `outcome` label | Tool failures returned with HTTP `200` were counted as `tool_error`, separate from calls the gateway blocked. |
| Guardrails for tasks | A CEL guardrail rejected `tasks/cancel` on 1.8.0. The same config did not stop it on 1.7.0. |

## Try it

- [agentgateway 1.8.0 release notes](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.0)
- [Standalone quick start](/docs/standalone/latest/documentation/quickstart/)
- [MCP docs](/docs/standalone/latest/documentation/mcp/)
- [MCP observability and metrics, including the `outcome` label](/docs/standalone/main/documentation/mcp/mcp-observability/)
- [MCP Skills extension](https://modelcontextprotocol.io/extensions/skills/overview)
