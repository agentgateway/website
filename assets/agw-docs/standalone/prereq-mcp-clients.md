1. [Install and run agentgateway]({{< link-hextra path="/documentation/quickstart/mcp" >}}).
2. Confirm agentgateway is up by opening the [agentgateway UI](http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui).

   {{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}{{% reuse "agw-docs/snippets/ui-gateway-existing.md" %}}{{% /version %}}

3. Use the MCP endpoint `http://localhost:3000/mcp` to connect your client to agentgateway. If you run agentgateway on a different host or port, replace `localhost:3000` in the examples accordingly.
