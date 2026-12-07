---
title: "Agentgateway v1.8.1: Native Bedrock, Decisions Everywhere, and MCP Skills"
category: "Release"
publishDate: 2026-12-01
author: "Sebastian Maniak"
description: "agentgateway v1.8.1 is here. It brings native Bedrock endpoints, Decisions and SystemOne on more backends, MCP Skills, response compression, and a fix for Flux users installing the CRD chart."
---

{{< reuse-image src="img/blog/v1.8-release-blog/hero.png" alt="agentgateway v1.8.1 release: native Bedrock, Decisions everywhere, MCP Skills, compression, and mTLS from files" >}}

Agentgateway v1.8.1 is out. It is the first patch on top of v1.8.0, which shipped yesterday, so this post covers both: what's new in the 1.8 line, and why you should go straight to 1.8.1.

**The short version:** 1.8 cuts out translation work. Bedrock requests now go to Bedrock's own Anthropic and OpenAI-style endpoints instead of being converted to Converse. `/v1/models` tells clients which API each model prefers. Decisions and SystemOne clients can now reach Gemini, Azure OpenAI, and Copilot. On the MCP side, agents can discover and load skills through the gateway. There are also a lot of smaller improvements to traffic handling, observability, and security.

**Why 1.8.1?** The v1.8.0 CRD Helm chart could not be deployed by Flux. 1.8.1 fixes that and includes a few other small fixes. If you haven't upgraded yet, skip 1.8.0 and install 1.8.1.

> [!WARNING]
> 1.8 has a few breaking and behavior changes, most importantly to Bedrock IAM permissions and how users are identified. Read [Before you upgrade](#before-you-upgrade) first.

## 1.8 by the numbers

- **49 contributors** this cycle, **19 of them first-timers** (308 all time)
- **232 commits**
- **6.5k GitHub stars**, 800 more than at v1.7
- **97M Docker pulls**, 21M more than at v1.7

Thank you to everyone who made that happen.

---

## What's new in 1.8

### Bedrock goes native

Before 1.8, agentgateway translated every Bedrock chat request into Bedrock's Converse API. That worked, but it meant converting formats on every request, and some details got lost along the way.

Now agentgateway sends requests to Bedrock Runtime's native **Anthropic Messages**, **OpenAI Chat Completions**, and **OpenAI Responses** endpoints. If you use Claude Code or Codex against Bedrock, requests pass through in the format the client already speaks. Agentgateway still uses Converse when the native APIs can't handle a request, for example a Responses request to a Claude model.

To go with this, `/v1/models` now lists `preferred_endpoints` for each model. Clients can use it to pick the API that needs no conversion:

```json
{
  "id": "claude-opus-5-5",
  "owned_by": "aws.bedrock",
  "preferred_endpoints": ["/messages"]
}
```

### Decisions and SystemOne on more backends

In 1.7, agentgateway learned to speak the OpenAI Decisions and TypeSafe SystemOne APIs. In 1.8 they work with **Gemini**, **Azure OpenAI**, and **GitHub Copilot** too. Clients keep using the API they already speak, and agentgateway translates the request, the response, and any errors for whichever backend serves the model.

| Backend | Decisions client | SystemOne client |
| --- | --- | --- |
| OpenAI | native | translated |
| TypeSafe | translated | native |
| Gemini (new) | translated | translated |
| Azure OpenAI (new) | native | native (Foundry) |
| GitHub Copilot (new) | translated | native |

For example, an existing Decisions client can use a Gemini model by changing only the model name:

```yaml
llm:
  models:
  - name: gemini-decision-1
    provider: gemini
```

### New providers and smarter model handling

- **CoreWeave and Nebius** are now built-in providers, with pricing in the model catalog.
- **Copilot embeddings:** `/v1/embeddings` works with GitHub Copilot.
- **Nested virtual models:** A virtual model can now point to another virtual model.
- **Failover models in `/v1/models`:** Failover virtual models show their targets' context window, token limits, and modalities.
- **Retries for LLM traffic** in the standalone `llm.policies` block.
- **Better translation:** Documents, images, and files are converted between APIs instead of being dropped. Mid-stream Anthropic errors reach Chat Completions clients as error chunks instead of a cut-off stream. Gemini and Vertex get structured-output schemas unchanged.

### More accurate cost tracking

- Anthropic **fast** mode and OpenAI **ultrafast** requests are priced at their own tier rates.
- Model names with a date suffix, such as `gpt-5.5-2026-10-01`, are matched to their catalog entries for pricing.
- `llm.originalModel` records the model the client asked for, before any virtual model, alias, or rewrite. You can see what was requested as well as what was served.

### MCP: Skills, endpoints, and better auth

- **Skills extension:** Agentgateway supports the MCP Skills extension, so agents can discover and load skills through the gateway, including across multiplexed targets.
- **Multiple MCP endpoints, simple config:** The standalone `mcp` block accepts `endpoints`. You can serve several MCP paths, each with its own servers and policies, without writing the full `binds` configuration:

  ```yaml
  mcp:
    targets: [time]               # served at /mcp
    endpoints:
    - path: /sales/mcp
      targets: [crm]
      policies:
        mcpAuthorization:
          rules: [{allow: 'jwt.team == "sales"'}]
  ```

  The UI groups MCP servers by endpoint too, and the playground can target a specific one.

- **Works with any IdP:** `clientId` works with every MCP authentication provider, so identity providers without dynamic client registration, such as Auth0 and PingFederate, now work.
- **Cleaner token refresh:** Expired OAuth subject tokens get a `401` before token exchange, so clients know to refresh and retry.
- **Tool failure metrics:** MCP metrics have an `outcome` label (`Success`, `ToolError`, `ProtocolError`, `GatewayError`), so you can alert on tool failures that come back as HTTP `200`.

### Traffic management

- **Response compression:** A new `compression` policy compresses responses with gzip, brotli, deflate, or zstd. It can also decompress request bodies before body-aware policies, like guardrails, inspect them.

  ```yaml
  policies:
    compression:
      response:
        compress:
          algorithms: [zstd, gzip]
      request:
        decompress: {}
  ```

- **Path normalization:** Merge duplicate slashes, resolve `..` segments, and handle escaped slashes before routing.
- **DNS refresh cap:** `config.dns.maxTtl` limits how long a resolved address is reused, for upstreams whose IPs change faster than their advertised TTL.

### Observability

- **Every upstream call in your access logs:** CEL can read `upstreamCalls`, which records each outbound call the gateway makes for a request. That includes MCP calls and policy calls like token exchange, each with its target, headers, status, and duration.
- **More LLM detail:** Spans and CEL include the response ID, finish reasons, and a normalized `reasoning_effort` across OpenAI, Anthropic, and Gemini.
- **In-flight metrics:** `agentgateway_requests_active` and `agentgateway_upstream_connections_active` show live load per backend.
- **Better OTLP logs:** OTLP log records now have a readable body, such as `POST /v1/messages 200`, and a timestamp.

### Security and identity

- **mTLS certificates from files:** On Kubernetes, `mtlsCertificateRef` can point to files mounted on the pod instead of a Secret. Agentgateway reloads them when they change.
- **File access restrictions:** `config.fileAccess` limits which files your configuration can reference. `/dev`, `/proc`, and `/sys` are blocked by default.
- **Delegation chains in CEL:** `recurse(field)` walks nested fields to any depth, so you can check every actor in an RFC 8693 delegation chain.
- **Azure Content Safety** prompt guards are now available in the Kubernetes CRDs.
- **Five security advisories fixed**, including cross-namespace backend references without a ReferenceGrant and MCP sessions that could keep backend credentials across routes. See the [release notes](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.0) for the full list.

### CLI and UI

- **UI behind a reverse proxy:** Set `config.uiBasePath` to serve the UI under a path prefix such as `/team/agentgateway`.
- **Native Windows install:** No Git Bash needed:

  ```powershell
  irm https://agentgateway.dev/install.ps1 | iex
  ```

- **Model display names:** Give models a `displayName` so models that share a pattern like `*` are easy to tell apart in the UI.
- Plus smaller UI improvements: editable CEL MCP guardrails, MCP tool errors in the playground, and errors shown right in the editor drawer.

---

## What's in 1.8.1

1.8.1 is a small patch release:

- **Flux fix:** The CRD Helm chart is now packaged with compact JSON CRDs, so Flux can deploy it again.
- **Webhook guardrails:** Replies from webhook guardrails are read with the LLM buffer limit, so larger replies are no longer cut off.
- **Telemetry during shutdown:** Telemetry now shuts down after the drain finishes, so requests served during the drain are still recorded.
- **Clearer errors:** A misleading conflict error message in the API was fixed.

---

## Before you upgrade

A few changes in 1.8 can affect existing setups. Check each of these before you roll out:

1. **Bedrock needs different IAM permissions.** The native endpoints are authorized as `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream`, not as Converse. A role scoped only for Converse may be denied. To keep the 1.7 behavior, set `AGENTGATEWAY_BEDROCK_RUNTIME_CONVERSE=true`.
2. **Users are identified by JWT email first.** If you haven't set `standardAttributes.user`, agentgateway now resolves the user from `jwt.email`, then `jwt.sub`, then API key metadata. As a result, request logs and analytics for the same person are split across the upgrade, from `sub` to email. You can pin the old behavior by setting `standardAttributes.user` explicitly. The [v1.8.0 release notes](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.0) include the exact expression.
3. **`passthrough` means passthrough again.** A model with `passthrough` set now passes *every* request through unparsed, as documented. Remove the setting if you want known APIs like `/v1/chat/completions` to be processed.
4. **Retries buffer larger bodies.** Retries now cover request bodies up to the buffer limit (2 MiB by default, 32 MiB for LLM), not just 64 KiB. This uses more memory on routes with retries. Lower `maxBufferSize` if that's a concern.
5. **Dashboards that filter on `DirectResponse`** need updating. Policy-generated responses now log a specific reason, such as `ExtAuth`, `Authorization`, or `ModelRouting`.

For everything else, see the full [release notes](https://agentgateway.dev/docs/kubernetes/latest/release-notes/release-notes/).

## Availability

Agentgateway v1.8.1 is available now:

- **Docker images:** `cr.agentgateway.dev/agentgateway:v1.8.1` and `cr.agentgateway.dev/controller:v1.8.1`
- **Helm charts:** `cr.agentgateway.dev/charts/agentgateway`, `agentgateway-crds`, and `agentgateway-standalone` at `v1.8.1`
- **Binaries** for `agentgateway` and the `agctl` CLI on the [GitHub release page](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.1)

New to agentgateway? Start with the quick start for [Kubernetes](https://agentgateway.dev/docs/kubernetes/latest/documentation/quickstart/) or [standalone](https://agentgateway.dev/docs/standalone/latest/documentation/quickstart/).

## Contributors

**49 people** contributed to agentgateway between v1.7 and v1.8, and **19 of them were contributing for the first time**. Welcome! That brings us to **308 contributors** all time. They wrote code, reviewed PRs, filed bugs, improved docs, and kept CI green.

Special thanks to the people who drove the most change this release:

- [@howardjohn](https://github.com/howardjohn)
- [@markuskobler](https://github.com/markuskobler)
- [@jamesilse](https://github.com/jamesilse)
- [@stevenctl](https://github.com/stevenctl)
- [@ymesika](https://github.com/ymesika)
- [@jenshu](https://github.com/jenshu)
- [@dongjiang1989](https://github.com/dongjiang1989)

…and to everyone else listed in the [v1.8.0](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.0) and [v1.8.1](https://github.com/agentgateway/agentgateway/releases/tag/v1.8.1) release notes.

## Get involved

Star the repo at [github.com/agentgateway/agentgateway](https://github.com/agentgateway/agentgateway), join us on [Discord](https://discord.gg/BdJpzaPjHv), and come hang out at our [community meetings](https://calendar.google.com/calendar/u/0?cid=Y18zZTAzNGE0OTFiMGUyYzU2OWI1Y2ZlOWNmOWM4NjYyZTljNTNjYzVlOTdmMjdkY2I5ZTZmNmM5ZDZhYzRkM2ZmQGdyb3VwLmNhbGVuZGFyLmdvb2dsZS5jb20).
