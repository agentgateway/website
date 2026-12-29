To federate multiple MCP servers on the same gateway, you can use a label selector in the MCP Backend.

This approach, also referred to as multiplexing, makes it easier for you to add more MCP servers by adding labels. It also lets your clients access tools from multiple MCP servers through a single endpoint and MCP connection.

> [!NOTE]
> Label selectors select only Service ports that set `appProtocol: agentgateway.dev/mcp` for streamable HTTP or `appProtocol: agentgateway.dev/mcp-sse` for SSE. Ports without one of these values are ignored. You can also use a [static MCP Backend]({{< link-hextra path="/documentation/mcp/static-mcp/">}}).

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

## Step 1: Deploy the MCP servers {#mcp-server-everythings}

Deploy multiple Model Context Protocol (MCP) servers that you want agentgateway to proxy traffic to. The following example sets up two MCP servers with different tools: one `npx` based MCP server that provides various utility tools and an MCP server with a website `fetch` tool.

1. Create an MCP server (`mcp-server-everything`) that provides various utility tools. Notice that the Service uses the `appProtocol: agentgateway.dev/mcp` setting. This way, {{< reuse "agw-docs/snippets/kgateway.md" >}} configures the agentgateway proxy to look for an equivalent {{< reuse "agw-docs/snippets/backend.md" >}} resource.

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
             args: ["-y", "@modelcontextprotocol/server-everything@2.5.0", "streamableHttp"]
             env:
               - name: HOST
                 value: "0.0.0.0"
             ports:
               - containerPort: 3001
             readinessProbe:
               tcpSocket:
                 port: 3001
               initialDelaySeconds: 2
               periodSeconds: 2
               failureThreshold: 30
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

2. Create another MCP server workload with a website fetcher tool.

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

3. Create an {{< reuse "agw-docs/snippets/backend.md" >}} that selects both MCP servers that you created.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: mcp
   spec:
     mcp:
       targets:
         - name: mcp-server-everything
           selector:
             services:
               matchLabels:
                 app: mcp-server-everything
         - name: mcp-website-fetcher
           static:
             host: mcp-website-fetcher.default.svc.cluster.local
             port: 80
             protocol: SSE
   EOF
   ```

   > [!NOTE]
   > **Failure mode**: By default, agentgateway uses `FailClosed` behavior, which means that if any MCP target fails to initialize or becomes unavailable during a fanout, the entire session fails. To allow the gateway to skip failed targets and continue serving from the healthy ones, set the `failureMode` field to `FailOpen` on the {{< reuse "agw-docs/snippets/backend.md" >}}:
   > 
   > ```yaml
   > 
   > spec:
   >   mcp:
   >     failureMode: FailOpen
   >     targets:
   >       ...
   > ```
   >
   > With `FailOpen`, if one MCP server is down, the gateway still serves tools from the remaining healthy servers. If all targets fail, the gateway returns an error.
   > {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}`FailOpen` does not skip a target that rejects the client's token. If a target's [token exchange]({{< link-hextra path="/documentation/security/backend-authn/token-exchange/" >}}) rejects an expired token, any call that reaches that target, including `tools/list`, returns the `401` so that the client can refresh the token and retry.{{< /version >}}

   > [!NOTE]
   > **Tool name prefixing**: When multiplexing, agentgateway namespaces tool and prompt names with the target name so that identical names from different servers do not collide. Resource URIs always retain target routing information and are unaffected. Control this behavior with the `prefixMode` field on the {{< reuse "agw-docs/snippets/backend.md" >}}:
   > 
   > * `Conditional` (default): Prefix names only when the backend has more than one target.
   > * `Always`: Always prefix names, even with a single target.
   > * `Never`: Never prefix names. Calls are routed by looking up which target serves the name, so names must be unique across all targets. Use this mode when clients need plain tool names{{< version exclude-if="1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}, such as for [MCP Apps]({{< link-hextra path="/documentation/mcp/apps" >}}){{< /version >}}.
   >
   > ```yaml
   > spec:
   >   mcp:
   >     prefixMode: Never
   >     targets:
   >       ...
   > ```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
If two or more targets resolve to the same MCP target name, only one target is kept and the others are dropped with an error. The target to keep is chosen in the following order: a static target always wins over a selected Service. Among selected Services, a Service in the same namespace as the {{< reuse "agw-docs/snippets/backend.md" >}} wins, then a Service without the `agentgateway.dev/mcp-target-name` annotation, then the oldest Service. If the Services have the same age, the namespace and Service name break the tie. For how selector target names are generated, see [Target conditions]({{< link-hextra path="/documentation/mcp/virtual/#target-conditions" >}}).
{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
### Optional: Cache list responses {#list-response-caching}

Set `listCache` on a target to cache list responses from that target. The cache applies to `tools/list`, `prompts/list`, `resources/list`, `resources/templates/list`, and `skills/list` responses. The cache stores each page before MCP authorization and guardrails run. MCP authorization and guardrails still run on every request that uses the cached response.

A list response with a positive `ttlMs` is cached without `listCache`, and the cached response is shared by all callers, unless the upstream server sets `cacheScope` to `private`. To cache other responses, such as responses with a private cache scope, `ttlMs: 0`, or no `ttlMs`, set `listCache` on the target. If the upstream sends a positive `ttlMs` with a private cache scope, the shorter of the upstream TTL and `listCache.ttl` applies.

The following example updates the `mcp` backend to cache the list responses of the `mcp-server-everything` target for 5 minutes. Keep both targets in the configuration, because the list of targets replaces the existing one. The constant key shares cached entries across all requests. Use this pattern only when the target returns the same list to every caller.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: mcp
spec:
  mcp:
    targets:
    - name: mcp-server-everything
      selector:
        services:
          matchLabels:
            app: mcp-server-everything
      listCache:
        ttl: 5m
        key: "'all'"
    - name: mcp-website-fetcher
      static:
        host: mcp-website-fetcher.default.svc.cluster.local
        port: 80
        protocol: SSE
EOF
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `spec.mcp.targets[].listCache` | Optional cache settings for list responses from this target. With `selector`, the cache applies to each selected target. |
| `spec.mcp.targets[].listCache.ttl` | Required duration for entries that use this target cache. The duration must be greater than `0s`. |
| `spec.mcp.targets[].listCache.key` | Required CEL expression that identifies who can share a cached response. Use a verified identity value, such as `jwt.sub`, for user-specific lists. |

Keep these behaviors in mind:

* Use a client-controlled value, such as `request.headers["x-user"]`, only when the client is trusted to assert that value. Otherwise, a client can read another client's cached list by sending the same value.
* Use a constant value, such as `key: "'all'"`, only when the upstream returns the same list to every caller.
* A `notifications/tools/list_changed`, `notifications/prompts/list_changed`, or `notifications/resources/list_changed` notification from the target clears the cached lists of that type. The resources notification also clears cached resource templates. The gateway receives these notifications only while a client has a stream open to the target. Otherwise, cached entries expire by TTL. Cached `skills/list` responses always expire by TTL.
* Responses with `resultType: "input_required"` are not cached.
* Requests for a target with backend `authorization` or `extAuthz` policies bypass the cache, because those policies decide per request whether to call the upstream.
{{< /version >}}

### Optional: Limit the wait for a slow target {#target-timeout}

With `failureMode: FailOpen`, the gateway skips a target only after the call to that target fails. A target that accepts the call but is slow to respond has not failed yet, so the fanout waits for that target. By default, the gateway ends the call to a target after 10 seconds, counts the target as failed, and returns the tools from the healthy targets. To change how long the gateway waits, set a backend request timeout in an {{< reuse "agw-docs/snippets/policy.md" >}} that targets the {{< reuse "agw-docs/snippets/backend.md" >}}.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: mcp-target-timeout
spec:
  targetRefs:
  - group: {{< reuse "agw-docs/snippets/group.md" >}}
    kind: {{< reuse "agw-docs/snippets/backend.md" >}}
    name: mcp
  backend:
    http:
      requestTimeout: 5s
EOF
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Setting | Description |
|---------|-------------|
| `targetRefs` | The {{< reuse "agw-docs/snippets/backend.md" >}} that combines the MCP servers. |
| `backend.http.requestTimeout` | The time that the gateway waits for the response to a call to a target. When the time passes, the target counts as failed. The default is 10 seconds. |

A request timeout on the HTTPRoute works differently. If the route timeout passes before the targets respond, the whole call, such as `tools/list`, fails with a `504` HTTP response code, even with `FailOpen`. The client then gets no tools from the healthy targets either. Set the route request timeout to a longer time than the timeout for each target.
{{< /version >}}

## Step 2: Route with agentgateway {#agentgateway}

Route to the federated MCP servers with agentgateway.

1. Create an HTTPRoute resource that routes to the {{< reuse "agw-docs/snippets/backend.md" >}} that you created in the previous step.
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
       - backendRefs:
         - name: mcp
           group: {{< reuse "agw-docs/snippets/group.md" >}}
           kind: {{< reuse "agw-docs/snippets/backend.md" >}}
         matches:
         - path:
             type: PathPrefix
             value: /mcp
   EOF
   ```

2. Check that the HTTPRoute is `Accepted`, selects the Gateway, and includes backend rules for the {{< reuse "agw-docs/snippets/backend.md" >}} that you created.

   ```sh
   kubectl describe httproute mcp
   ```

   Example output:

   ```
   Name:         mcp
   Namespace:    default
   Labels:       <none>
   Annotations:  <none>
   API Version:  gateway.networking.k8s.io/v1
   Kind:         HTTPRoute
   Metadata:
     Creation Timestamp:  2025-08-11T16:16:16Z
     Generation:          1
     Resource Version:    13598
     UID:                    78f649b9-310e-4f21-ac0f-e516f06d8f22
   Spec:
     Parent Refs:
       Group:        gateway.networking.k8s.io
       Kind:         Gateway
       Name:         agentgateway-proxy 
       Namespace:    {{< reuse "agw-docs/snippets/namespace.md" >}}
     Rules:
       Backend Refs:
         Group:   agentgateway.dev
         Kind:    AgentgatewayBackend
         Name:    mcp
         Weight:  1
       Matches:
         Path:
           Type:   PathPrefix
           Value:  /mcp
   Status:
     Parents:
       Conditions:
         Last Transition Time:  2025-12-19T03:13:18Z
         Message:               
         Observed Generation:   2
         Reason:                Accepted
         Status:                True
         Type:                  Accepted
         Last Transition Time:  2025-12-19T14:24:01Z
         Message:               
         Observed Generation:   2
         Reason:                ResolvedRefs
         Status:                True
         Type:                  ResolvedRefs
       Controller Name:         agentgateway.dev/agentgateway
       Parent Ref:
         Group:      gateway.networking.k8s.io
         Kind:       Gateway
         Name:       agentgateway-proxy
         Namespace:  agentgateway-system
   ```


## Step 3: Verify the connection {#verify}

Use the [MCP Inspector tool](https://modelcontextprotocol.io/docs/tools/inspector) to verify that you can connect to your federated MCP servers through agentgateway.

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
      * **URL**: Enter the agentgateway address and the `/mcp` path, such as `${INGRESS_GW_ADDRESS}/mcp` or `http://localhost:8080/mcp`.
   3. On the `agentgateway` server card, click the toggle. Verify that the card shows **Connected**.

4. From the menu bar, click **Tools**. Verify that you see the tools from both servers. The names of the tools are prefixed with the names of the MCP targets that you set up in the {{< reuse "agw-docs/snippets/backend.md" >}}.
   * **`mcp-server-everything-3001_*`**: Tools from the `server-everything` MCP server, such as `echo` and `get-sum`.
   * **`mcp-website-fetcher_fetch`**: The `fetch` tool from the website fetcher MCP server.

   {{< reuse-image-light src="img/mcp-multiplex.png" >}}
   {{< reuse-image-dark srcDark="img/mcp-multiplex-dark.png" >}}

5. Test the federated tools. To find a tool in the list, enter its name in the **Search tools** field.
   * **Test the `mcp-server-everything-3001_echo` tool**: Select the tool. In the **message** field, enter any string, such as `Hello world`, and click **Execute Tool**. Verify that the **Results** pane shows your string. 
   * **Test the `mcp-website-fetcher_fetch` tool**: Select the tool. In the **url** field, enter a website URL, such as `https://lipsum.com/`, and click **Execute Tool**. Verify that the **Results** pane shows the fetched content.
   
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
{{< reuse "agw-docs/pages/agentgateway/mcp/virtual-target-conditions.md" >}}
{{< /version >}}

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
{{< reuse "agw-docs/pages/agentgateway/mcp/virtual-capabilities.md" >}}
{{< /version >}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete Deployment mcp-server-everything mcp-website-fetcher
kubectl delete Service mcp-server-everything mcp-website-fetcher
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} mcp
kubectl delete HTTPRoute mcp
```
