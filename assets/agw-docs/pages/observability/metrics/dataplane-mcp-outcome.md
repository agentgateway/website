The `outcome` label of the `agentgateway_mcp_requests_total` metric has one of the following values. Agentgateway checks the conditions in order and uses the first value that matches. For example, a response with a 5xx HTTP status that also carries a JSON-RPC error is counted as `gateway_error`, not `protocol_error`.

1. `gateway_error`: Agentgateway returned an error for the request, or the response has a 4xx or 5xx HTTP status.
2. `protocol_error`: The response is a JSON-RPC error.
3. `tool_error`: The request is a `tools/call` request, and the tool result sets `isError: true`.
4. `success`: The request is a `tools/call` request with a tool result that does not set `isError: true`, or the request uses any other method and the response has a 2xx HTTP status.
5. `unknown`: The request does not match any of the previous conditions. For example, a `tools/call` request that has no tool result is counted as `unknown`, even if the response has a 2xx HTTP status.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
Clients choose the values of the `method` and `resource` labels, so agentgateway limits what it records.

- `method`: The name of a standard MCP request or notification method. Any other method is recorded as `_OTHER`.
- `resource`: The name of a tool or prompt that the MCP server handled. A name that the server rejects, such as an unknown tool, is recorded as `_OTHER`. The label does not record resource URIs or task IDs. For those requests, and for requests that name no tool or prompt, the value is `unknown`.

The `resource` label records up to 1,000 distinct values for each proxy. After that, new values are recorded as `_OTHER`, and the proxy logs a warning. To change the limit, set the `METRICS_LABEL_VALUE_LIMIT` environment variable on the proxy. The same limit applies separately to the `gen_ai_request_model` and `gen_ai_response_model` labels of the LLM metrics.
{{< /version >}}
