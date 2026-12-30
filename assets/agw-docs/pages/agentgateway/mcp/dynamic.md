Route to a Model Context Protocol (MCP) server dynamically by using a label selector. This way, unlike a static backend, you can update the backing MCP server without having to update the Backend resource. For more information, see the [About MCP]({{< link-hextra path="/documentation/mcp/about" >}}) topic.

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

## Step 1: Deploy an MCP server {#mcp-server}

Deploy an MCP server that you want {{< reuse "agw-docs/snippets/agentgateway.md" >}} to proxy traffic to. The following example sets up an MCP server that provides various utility tools.

1. Create an MCP server (`mcp-server`) that provides various utility tools. Notice the following details about the Service:
   * `appProtocol` (required): Configure your service to use the MCP protocol, so that the agentgateway proxy uses MCP when it connects to the service. Set `agentgateway.dev/mcp` for the Streamable HTTP transport, as in this example, or `agentgateway.dev/mcp-sse` for the SSE transport.
   * `agentgateway.dev/mcp-path` annotation (optional): The default values are `/sse` for the SSE protocol or `/mcp` for the Streamable HTTP protocol. If you need to change the path of the MCP target endpoint, set this annotation on the Service.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: apps/v1
   kind: Deployment
   metadata:
     name: mcp-server-everything
     labels:
       app: mcp-server-everything
   spec:
     replicas: 1
     selector:
       matchLabels:
         app: mcp-server-everything
     template:
       metadata:
         labels:
           app: mcp-server-everything
       spec:
         containers:
           - name: mcp-server-everything
             image: node:26-alpine
             command: ["npx"]
             args: ["-y", "@modelcontextprotocol/server-everything@2.5.1", "streamableHttp"]
             env:
               - name: HOST
                 value: "0.0.0.0"
             ports:
               - containerPort: 3001
   ---
   apiVersion: v1
   kind: Service
   metadata:
     name: mcp-server-everything
     labels:
       app: mcp-server-everything
   spec:
     selector:
       app: mcp-server-everything
     ports:
       - protocol: TCP
         port: 3001
         targetPort: 3001
         appProtocol: agentgateway.dev/mcp
     type: ClusterIP
   EOF
   ```

2. Create a {{< reuse "agw-docs/snippets/backend.md" >}} for your MCP server that uses label selectors to select the MCP server.
   
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: mcp-backend
   spec:
     mcp:
       targets:
         - name: mcp-server-everything
           selector:
             services:
               matchLabels:
                 app: mcp-server-everything
   EOF
   ```

   A `selector` target does not use its `name` field as the target name. Instead, agentgateway creates one target for each selected Service port and names it `<service>-<port name>`. If the port has no name, the target name is `<service>-<port>`, such as `mcp-server-everything-3001`.{{< version exclude-if="1.0.x,1.1.x,1.2.x,2.2.x" >}} To choose the name, add the `agentgateway.dev/mcp-target-name` annotation to the Service.{{< /version >}} Agentgateway uses this target name as the prefix of tool and prompt names when the backend has more than one target. Authorization rules match on this name too.
   

## Step 2: Route with agentgateway {#agentgateway}

Create an HTTPRoute resource that routes to the Backend that you created in the previous step.


```yaml
kubectl apply -f- <<EOF
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: mcp
  labels:
    example: mcp-route
spec:
  parentRefs:
  - name: agentgateway-proxy
    namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
  rules:
  - backendRefs:
      - name: mcp-backend
        group: {{< reuse "agw-docs/snippets/group.md" >}}
        kind: {{< reuse "agw-docs/snippets/backend.md" >}}
    matches:
    - path:
        type: PathPrefix
        value: /mcp
EOF
```


## Step 3: Verify the connection {#verify}

Use the [MCP Inspector tool](https://modelcontextprotocol.io/docs/tools/inspector) to verify that you can connect to your MCP server through {{< reuse "agw-docs/snippets/agentgateway.md" >}}.

1. Get the agentgateway address.
   
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   export INGRESS_GW_ADDRESS=$(kubectl get gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o=jsonpath="{.status.addresses[0].value}")
   echo $INGRESS_GW_ADDRESS
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 8080:80
   ```
   {{% /tab %}}
   {{< /tabs >}}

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

4. From the menu bar, click **Tools**. Verify that you see the tools of the MCP server.

   {{< reuse-image-light src="img/mcp-tools-everything.png" >}}
   {{< reuse-image-dark srcDark="img/mcp-tools-everything-dark.png" >}}

5. Test the tools: Select a tool, such as `echo`. In the **message** field, enter a message, such as `Hello, world!`, and click **Execute Tool**. Verify that the **Results** pane shows the echoed message.

   {{< reuse-image-light src="img/mcp-tool-echo.png" >}}
   {{< reuse-image-dark srcDark="img/mcp-tool-echo-dark.png" >}}

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
## Select MCP servers in other namespaces {#cross-namespace}

By default, a `selector` target finds only Services in the namespace of the {{< reuse "agw-docs/snippets/backend.md" >}}. To find Services in other namespaces, add a `namespaces` selector that matches the labels of those namespaces. Each namespace that you select must also have a ReferenceGrant that lets the {{< reuse "agw-docs/snippets/backend.md" >}} use its Services.

The following steps assume that the `team-a` namespace has an MCP server Service with the `app: mcp-server-everything` label.

1. Label the namespaces to select. The `namespaces` selector replaces the default, so also label the namespace of the {{< reuse "agw-docs/snippets/backend.md" >}} if you want to keep its local Services.

   ```sh
   kubectl label namespace default team-a mcp-tools=shared
   ```

   Example output:

   ```console
   namespace/default labeled
   namespace/team-a labeled
   ```

2. Create a ReferenceGrant in the `team-a` namespace. The grant lets {{< reuse "agw-docs/snippets/backend.md" >}} resources in the `default` namespace use the Services in `team-a`.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1beta1
   kind: ReferenceGrant
   metadata:
     name: allow-mcp-backend
     namespace: team-a
   spec:
     from:
     - group: {{< reuse "agw-docs/snippets/group.md" >}}
       kind: {{< reuse "agw-docs/snippets/backend.md" >}}
       namespace: default
     to:
     - group: ""
       kind: Service
   EOF
   ```

3. Update the {{< reuse "agw-docs/snippets/backend.md" >}} to select Services by namespace label and by Service label.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: mcp-backend
   spec:
     mcp:
       targets:
       - name: mcp-servers
         selector:
           namespaces:
             matchLabels:
               mcp-tools: shared
           services:
             matchLabels:
               app: mcp-server-everything
   EOF
   ```

4. In the MCP Inspector, reconnect to the server and list the tools again. Verify that you see tools from both namespaces. Because the backend now has more than one target, each tool name starts with its target name.

> [!WARNING]
> If a selected namespace has no matching ReferenceGrant, agentgateway leaves out the Services in that namespace without an error. The {{< reuse "agw-docs/snippets/backend.md" >}} still reports `Accepted: True`, and clients get only the tools from the remaining Services. If tools are missing, check the ReferenceGrant first.

To turn off the ReferenceGrant check, set the `AGW_BACKEND_REF_GRANT_MODE` environment variable to `none` on the controller. This setting also turns off the check for backend references in routes, so any namespace can then send traffic to Services in any other namespace. References to Secrets still need a ReferenceGrant.

```yaml
controller:
  extraEnv:
    AGW_BACKEND_REF_GRANT_MODE: none
```
{{< /version >}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete Deployment mcp-server-everything
kubectl delete Service mcp-server-everything
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} mcp-backend
kubectl delete HTTPRoute mcp
```
