---
title: MCP observability
weight: 70
description: Track MCP tool calls with agentgateway metrics, logs, and distributed traces.
---

Review MCP-specific metrics, logs, and traces. 

## Before you begin

Complete an MCP guide, such as the [stdio]({{< link-hextra path="/integrations/mcp/servers/stdio/" >}}) guide. This guide uses the agentgateway playground to interact with an MCP tool server, which generates metrics, logs, and traces.  

## View MCP metrics

You can access the agentgateway metrics endpoint to view MCP-specific metrics, such as the number of tool calls that were performed. 

1. Open the agentgateway [metrics endpoint](http://localhost:15020/metrics). 
2. Look for the `agentgateway_mcp_requests_total` metric. This metric counts the MCP requests that agentgateway processed and includes labels that describe each request, such as:
   * `server`: The MCP server that was used for the request.
   * `method`: The MCP method that was invoked, such as `tools/call` or `tools/list`. A method that is not a standard MCP method is recorded as `_OTHER`.
   * `resource`: The name of the tool or prompt that was used. Unknown tools, and new names after the label reaches its limit of 1,000 distinct values, are recorded as `_OTHER`. The label does not record resource URIs or task IDs, so the value is `unknown` for those requests. To change the limit, set the `METRICS_LABEL_VALUE_LIMIT` environment variable.
   * `resource_type`: The type of resource, such as `tool`, `prompt`, or `resource`.
   * `outcome`: How the request ended. Agentgateway checks the following conditions in order and uses the first value that matches. For example, a response with a 5xx HTTP status that also carries a JSON-RPC error is counted as `gateway_error`, not `protocol_error`.
     1. `gateway_error`: Agentgateway returned an error for the request, or the response has a 4xx or 5xx HTTP status.
     2. `protocol_error`: The response is a JSON-RPC error.
     3. `tool_error`: The request is a `tools/call` request, and the tool result sets `isError: true`.
     4. `success`: The request is a `tools/call` request with a tool result that does not set `isError: true`, or the request uses any other method and the response has a 2xx HTTP status.
     5. `unknown`: The request does not match any of the previous conditions. For example, a `tools/call` request that has no tool result is counted as `unknown`, even if the response has a 2xx HTTP status.

   To count only tool calls, filter the metric on the `method` label. To find failing tools, filter on the `outcome` label, such as `outcome="tool_error"`.

## View traces

1. {{< reuse "agw-docs/snippets/jaeger.md" >}}

2. Configure your agentgateway proxy to emit traces and send them to the built-in OpenTelemetry collector agent. This example uses a frontend tracing policy. For sampling and exporter options, see [Configure tracing]({{< link-hextra path="/documentation/observability/traces/setup/" >}}). The example also sets a `cors` policy on the MCP listener. The playground runs in your browser on port 4000 and calls the MCP listener on port 3000, so the listener must allow that origin. The origin must match the address in your browser exactly. If you open `http://127.0.0.1:15000` instead of `localhost`, change `allowOrigins` to match.
   ```yaml
   cat <<EOF > config.yaml
   # yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
   frontendPolicies:
     tracing:
       host: localhost:4317
       protocol: grpc
       randomSampling: true
   gateways:
     default:
       port: 4000
   ui: {}
   mcp:
     port: 3000
     policies:
       cors:
         allowOrigins:
         - http://localhost:4000
         allowMethods:
         - GET
         - POST
         allowHeaders:
         - "*"
         exposeHeaders:
         - Mcp-Session-Id
     targets:
     - name: everything
       stdio:
         cmd: npx
         args: ["@modelcontextprotocol/server-everything"]
   EOF
   ```

3. Run your agentgateway proxy. 

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

4. Open the [agentgateway UI](http://localhost:4000/ui/), and go to **MCP** > **MCP Playground**. Click **Initialize**. Then, select a tool, such as `echo`, from the **Tool** list, enter any message, and click **Call tool**. 

5. Open the [Jaeger UI](http://localhost:16686/search) and select the `tools/call everything_echo` operation. Then, verify that you can see traces for your MCP tool call. Operation names use the `<method> <target>_<tool>` format.
   

## View logs

Agentgateway automatically logs information to stdout. When you run agentgateway on your local machine, you can view a log entry for each request that is sent to agentgateway in your CLI output. 

Example for a successful MCP tool call:
```
INFO request ... protocol=mcp mcp.method.name=tools/call mcp.target=everything gen_ai.tool.name=echo mcp.session.id=6b497ee9-3710-428a-96d2-31ebeab73dcd trace.id=286cb6c44380a45e1f77f29ce4d146fd span.id=f7f30629c29d9089
```

### MCP logging fields

Agentgateway includes the following MCP-specific fields in structured logs:

| Field | Description |
|-------|-------------|
| `mcp.method.name` | The MCP method being invoked, such as `initialize`, `tools/list`, or `tools/call`. |
| `mcp.session.id` | The unique session identifier for the MCP connection. |
| `mcp.target` | The target MCP server name. |
| `mcp.resource.type` | The type of resource, such as `tool`, `prompt`, `resource`, or `templates`. |
| `mcp.resource.uri` | The URI of the resource being accessed. Emitted for resource requests. |
| `gen_ai.tool.name` | The name of the tool being called. Emitted for tool-call requests. |

These fields are part of default structured logging and are emitted automatically for every MCP request. To customize access logs further, you can use [CEL expressions]({{< link-hextra path="/reference/cel/variables" >}}) to filter which requests are logged and add post-request fields that are not captured by default. For example, the following access log policy filters access log entries to only tool calls and adds the tool arguments and result to each log entry:

```yaml
frontendPolicies:
  accessLog:
    filter: 'mcp.methodName == "tools/call"'
    add:
      tool_args: 'mcp.tool.arguments'
      tool_result: 'mcp.tool.result'
      tool_error: 'mcp.tool.error'
```

The following CEL variables are available in access log policies but are **not** included in default structured logs:

| Variable | Availability | Description |
|----------|-------------|-------------|
| `mcp.methodName` | Request-time | The MCP JSON-RPC method name, such as `tools/call` or `tools/list`. |
| `mcp.sessionId` | Post-request | The MCP session ID. |
| `mcp.tool.name` | Request-time | The name of the tool being called. |
| `mcp.tool.target` | Request-time | The target backend handling the tool call. |
| `mcp.tool.arguments` | Post-request | The JSON arguments passed to the tool call. |
| `mcp.tool.result` | Post-request | The tool call result payload. |
| `mcp.tool.error` | Post-request | The tool call error payload. |
| `mcp.toolsList` | Post-request | The `tools/list` result returned to the client. |
| `mcp.promptsList` | Post-request | The `prompts/list` result returned to the client. |
| `mcp.resourcesList` | Post-request | The `resources/list` result returned to the client. |
| `mcp.resourceTemplatesList` | Post-request | The `resources/templates/list` result returned to the client. |

The list result variables hold the list that the client receives, not the raw response from each MCP server. Entries that MCP authorization policies deny are removed. For a backend with multiple targets, the list is merged across targets, and names can carry a target prefix. For example, the following access log policy adds the tool list to the log entry for each `tools/list` request:

```yaml
frontendPolicies:
  accessLog:
    filter: 'mcp.methodName == "tools/list"'
    add:
      tools: 'mcp.toolsList'
```

> [!CAUTION]
> List results can be large, and the whole payload is written to each matching log entry. Filter on the method name so that only the list requests you need are logged.

For the full list of CEL variables, see the [CEL variables reference]({{< link-hextra path="/reference/cel/variables" >}}).
