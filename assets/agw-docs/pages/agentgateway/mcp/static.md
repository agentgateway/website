Route to a Model Context Protocol (MCP) server through a static address. For more information, see the [About MCP]({{< link-hextra path="/documentation/mcp/about" >}}) topic.

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

### Static MCP server

{{% steps %}}

### Step 1: Deploy an MCP server {#mcp-server}

Deploy a Model Context Protocol (MCP) server that you want {{< reuse "agw-docs/snippets/agentgateway.md" >}} to proxy traffic to. The following example sets up a simple MCP server with one tool, `fetch`, that retrieves the content of a website URL that you pass in.

Notice the following details about the Service:
* `appProtocol: agentgateway.dev/mcp`: Only label-selector targets read this setting, so a static target does not require it. The example keeps it so that you can reuse the Service with label selectors. For more information, see [Multiplex MCP servers]({{< link-hextra path="/documentation/mcp/virtual/" >}}).
* `agentgateway.dev/mcp-path` annotation: Only label-selector targets read this annotation. A static target sets the transport and path in the `static.protocol` and `static.path` fields of the {{< reuse "agw-docs/snippets/backend.md" >}} instead.

```yaml
kubectl apply -f- <<EOF
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mcp-website-fetcher
spec:
  selector:
    matchLabels:
      app: mcp-website-fetcher
  template:
    metadata:
      labels:
        app: mcp-website-fetcher
    spec:
      containers:
      - name: mcp-website-fetcher
        image: ghcr.io/peterj/mcp-website-fetcher:main
        imagePullPolicy: Always
---
apiVersion: v1
kind: Service
metadata:
  name: mcp-website-fetcher
  labels:
    app: mcp-website-fetcher
spec:
  selector:
    app: mcp-website-fetcher
  ports:
  - port: 80
    targetPort: 8000
    appProtocol: agentgateway.dev/mcp
EOF
```

### Step 2: Create the backend for the MCP server

Create a {{< reuse "agw-docs/snippets/backend.md" >}} that sets up the {{< reuse "agw-docs/snippets/agentgateway.md" >}} target details for the MCP server.

{{< tabs >}}
{{% tab name="Static host" %}}
```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: mcp-backend
spec:
  mcp:
    targets:
    - name: mcp-target
      static:
        host: mcp-website-fetcher.default.svc.cluster.local
        port: 80
        protocol: SSE   
EOF
```
{{% /tab %}}
{{% tab name="Service" %}}
Instead of specifying the full hostname with `static.host`, you can use `backendRef` to reference a `Service` by name. The `backendRef` approach is simpler and avoids hardcoding the full cluster DNS name.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: mcp-backend
spec:
  mcp:
    targets:
    - name: mcp-target
      static:
        backendRef:
          name: mcp-website-fetcher
        port: 80
        protocol: SSE
```
{{% /tab %}}
{{< /tabs >}}

### Step 3: Route to the backend

Create an HTTPRoute resource that routes to the {{< reuse "agw-docs/snippets/backend.md" >}} that you created in the previous step. Use a path match so that requests to `/mcp` go to the MCP backend and are not routed to an LLM or other backend.

```yaml
kubectl apply -f- <<EOF
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: mcp
spec:
  parentRefs:
    - name: agentgateway-proxy
      namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
  rules:
    - matches:
      - path:
          type: PathPrefix
          value: /mcp
      backendRefs:
      - name: mcp-backend
        group: {{< reuse "agw-docs/snippets/group.md" >}}
        kind: {{< reuse "agw-docs/snippets/backend.md" >}}  
EOF
```

### Step 4: Verify the connection {#verify}

Use the [MCP Inspector tool](https://modelcontextprotocol.io/docs/tools/inspector) to verify that you can connect to your sample MCP server through agentgateway.

1. Get the agentgateway address.
   
   * **Cloud Provider LoadBalancer**:
     ```sh
     export INGRESS_GW_ADDRESS=$(kubectl get gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o=jsonpath="{.status.addresses[0].value}")
     echo $INGRESS_GW_ADDRESS
     ```
   * **Port-forward for local testing**:
     ```sh
     kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 8080:80
     ```

2. From the terminal, run the MCP Inspector. The MCP Inspector opens in your browser. If the browser does not open, open the URL that the command prints, including the `MCP_INSPECTOR_API_TOKEN` query parameter. {{< reuse "agw-docs/snippets/mcp-inspector-node.md" >}}
   ```sh
   npx @modelcontextprotocol/inspector@{{% reuse "agw-docs/versions/mcp-inspector.md" %}}
   ```
   
3. Add your agentgateway address as a server, and connect to it.
   1. Click **Add Servers** > **+ Add manually**.
   2. Enter the following details, and click **Add**.
      * **Server ID**: Enter a name for the server, such as `agentgateway`.
      * **Transport**: Select `streamable-http`.
      * **URL**: Enter the agentgateway address, port, and the `/mcp` path. If your agentgateway proxy is exposed with a LoadBalancer server, use `http://<lb-address>/mcp`. In local test setups where you port-forwarded the agentgateway proxy on your local machine, use `http://localhost:8080/mcp`.
   3. On the `agentgateway` server card, click the toggle. Verify that the card shows **Connected**.

   {{< reuse-image-light src="img/mcp-inspector-connected.png" >}}
   {{< reuse-image-dark srcDark="img/mcp-inspector-connected-dark.png" >}}

4. From the menu bar, click **Tools**. From the list of tools, select the `fetch` tool. 
5. In the **url** field, enter a website URL, such as `https://lipsum.com/`, and click **Execute Tool**.
6. Verify that the **Tool Response** pane shows the fetched URL content.

   {{< reuse-image-light src="img/mcp-inspector-fetch.png" >}}
   {{< reuse-image-dark srcDark="img/mcp-inspector-fetch-dark.png" >}}

{{% /steps %}}

{{% version exclude-if="1.2.x,1.1.x,1.0.x,2.2.x" %}}
{{< reuse "agw-docs/snippets/verify-admin-ui.md" >}}

{{% conditional-text include-if="kubernetes" %}}
   {{< reuse-image-light src="img/agentgateway-ui-kube-route-mcp.png" width="600px">}}
   {{< reuse-image-dark srcDark="img/agentgateway-ui-kube-route-mcp-dark.png" width="600px">}}
{{% /conditional-text %}}
{{% /version %}}

## Connect an IDE

After verifying connectivity with MCP Inspector, you can connect AI coding assistants such as Claude Code, Cursor, or VS Code to the MCP server through agentgateway.{{% conditional-text include-if="kubernetes" %}}{{< version exclude-if="1.1.x" >}} For configuration instructions, see [MCP clients]({{< link-hextra path="/integrations/mcp/clients/" >}}).{{< /version >}}{{% /conditional-text %}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete Deployment mcp-website-fetcher
kubectl delete Service mcp-website-fetcher
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} mcp-backend
kubectl delete HTTPRoute mcp
```

