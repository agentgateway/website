---
title: Routes
weight: 30
description: Match HTTP, TCP, and UDP traffic and forward it to backends.
next: /configuration/traffic-management
---

{{< gloss "Route" >}}Routes{{< /gloss >}} are the entry points for traffic to your agentgateway. They attach to [gateways]({{< link-hextra path="/documentation/configuration/gateways/" >}}) and are used to route traffic to {{< gloss "Backend" >}}backends{{< /gloss >}}.

## Types of routes

You can configure three types of routes: HTTP routes (`routes`), TCP routes (`tcpRoutes`), and UDP routes (`udpRoutes`).

### HTTP routes

[HTTP or HTTPS gateways](../listeners/) use `routes` to configure HTTP routes. HTTP routes support all HTTP features such as path, header, method, or query {{< gloss "Matching" >}}matching{{< /gloss >}}, and HTTP-specific filters and {{< gloss "Policy" >}}policies{{< /gloss >}}.

{{< tabs >}}
{{% tab name="UI" %}}
To add an HTTP route in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same `http-backend` route as the **Config file** tab.

1. Add the `http-proxy` gateway, if you do not have one yet. The gateway must exist before you can select it in a route. Open **Traffic** > **Gateways**, click **Add gateway**, enter `http-proxy` and `8080` for the **Name** and **Port**, keep **HTTP** as the **Protocol**, and click **Save gateway**.
2. Open **Traffic** > **Routes**, and click **Add route**.
3. Select the `http-proxy` **Gateway**.
4. Enter `http-backend` for the **Name**, and `example.com` for the **Hostnames**.
5. Select **Prefix** as the **Path match**, and enter `/` for the **Path**.

   {{< reuse-image src="img/ui-add-route.png" srcDark="img/ui-add-route-dark.png" alt="Add route drawer for the http-backend route on the http-proxy gateway, showing the match fields" >}}

6. In the **Backends** section, click **Add backend**, and enter `http.example.com:8080` for the **Host**. Keep the **Weight** of `1`.

   {{< reuse-image src="img/ui-add-route-backend.png" srcDark="img/ui-add-route-backend-dark.png" alt="Add route drawer scrolled to the http.example.com:8080 host backend" >}}

7. Click **Save route**.

The UI leaves out the default `protocol: HTTP` on the gateway and the default `weight: 1` on the backend. The UI also writes `gateways` as a single value instead of a list.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
The following configuration creates the `http-backend` route.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  http-proxy:
    port: 8080
    protocol: HTTP
routes:
- name: http-backend
  gateways: [http-proxy]
  hostnames:
  - "example.com"
  matches:
  - path:
      pathPrefix: /
  backends:
  - host: http.example.com:8080
    weight: 1
```
{{% /tab %}}
{{< /tabs >}}

HTTP routes support various matching options for incoming requests. For more information, see the [Request matching]({{< link-hextra path="/documentation/configuration/traffic-management/matching/" >}}) guide.

### TCP routes

[TCP gateways](../listeners) use `tcpRoutes` instead of `routes`. TCP routes have a simpler structure than HTTP routes.

Keep in mind that TCP routes do not support HTTP features such as path, header, method, or query matching, and HTTP-specific filters and policies.

{{< tabs >}}
{{% tab name="UI" %}}
To add a TCP route in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same `postgres-backend` route as the **Config file** tab.

1. Add a TCP gateway, if you do not have one yet. Open **Traffic** > **Gateways**, click **Add gateway**, enter `postgres-proxy` and `5432` for the **Name** and **Port**, select **TCP** as the **Protocol**, and click **Save gateway**.
2. Open **Traffic** > **Routes**, and click **Add route**.
3. Select **TCP** as the **Kind**. The path, method, header, and query fields disappear.
4. Select the `postgres-proxy` **Gateway**, and enter `postgres-backend` for the **Name**.
5. In the **Backends** section, click **Add backend**, and enter `postgres.example.com:5432` for the **Host**. Keep the **Weight** of `1`.

   {{< reuse-image src="img/ui-routes-tcp.png" srcDark="img/ui-routes-tcp-dark.png" alt="Add route drawer with the TCP kind, the postgres-proxy gateway, the postgres-backend route name, and the postgres.example.com:5432 backend with weight 1" >}}

6. Click **Save route**.

The UI leaves out the default `weight: 1`, and writes `gateways` as a single value instead of a list.
{{% /tab %}}
{{% tab name="Config file" %}}
Example configuration:

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  postgres-proxy:
    port: 5432
    protocol: TCP
tcpRoutes:
- name: postgres-backend
  gateways: [postgres-proxy]
  backends:
  - host: postgres.example.com:5432
    weight: 1
```
{{% /tab %}}
{{< /tabs >}}

For more information, see [TCP route matching]({{< link-hextra path="/documentation/configuration/traffic-management/matching#tcp-routes" >}}).

### UDP routes

UDP routes forward traffic such as DNS requests. You configure `udpRoutes` on a UDP listener in the `binds` section, not at the top level. For more information, see [UDP routes]({{< link-hextra path="/documentation/configuration/udp-routes/" >}}).

## Route configuration

Routes are configured in the top-level `routes` or `tcpRoutes` section. The following fields are available for route configuration:

| Field | Description |
|-------|-------------|
| `gateways` | The gateways that the route attaches to, in the form `<gateway-name>` or `<gateway-name>/<listener-name>`. When omitted, the route attaches to the gateway named `default`. |
| `name` | An optional name for the route. |
| `hostnames` | A list of hostnames that the route serves traffic on. For HTTP routes, the request `Host` header is matched without regard to case and is forwarded with its original casing. |
| `matches` | Defines the matching rules for the route, including path, headers, methods, and query parameters. For more options, see the [Request matching]({{< link-hextra path="/documentation/configuration/traffic-management/matching/" >}}) guide. |
| `backends` | Specifies the {{< gloss "Backend" >}}backend{{< /gloss >}} services to route traffic to. |
| `policies` | Optional {{< gloss "Policy" >}}policies{{< /gloss >}} to apply to the route. |

### Backend configuration

Routes send traffic to backends, which can be configured with the following fields:

| Field | Description |
|-------|-------------|
| `host` | The hostname or IP address of the backend. |
| `weight` | The weight for load balancing across multiple backends. |

For more advanced backend configurations, such as MCP servers and LLM providers, see the [Backends]({{< link-hextra path="/documentation/configuration/backends" >}}) documentation.

### Example configuration with policies

The following example shows a route with CORS policy configuration:

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- policies:
    cors:
      allowOrigins:
      - "*"
      allowHeaders:
      - mcp-protocol-version
      - content-type
      - cache-control
      exposeHeaders:
      - "Mcp-Session-Id"
  backends:
  - mcp:
      targets:
      - name: everything
        stdio:
          cmd: npx
          args: ["@modelcontextprotocol/server-everything"]
```

## Next steps

After you configure routes, you might want to apply policies to them or learn more about traffic management options.

{{< cards >}}
  {{< card path="/documentation/configuration/traffic-management/matching/" title="Request matching" >}}
  {{< card path="/documentation/configuration/traffic-management/" title="Traffic management" >}}
  {{< card path="/documentation/configuration/resiliency/" title="Resiliency" >}}
  {{< card path="/documentation/configuration/security/" title="Security" >}}
  {{< card path="/documentation/operations/config-resources/" title="Manage routes with agctl" >}}
{{< /cards >}}
