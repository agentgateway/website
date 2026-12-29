---
title: Request matching
weight: 9
description: Match incoming requests by path, headers, methods, and query parameters.
---

Based on the route schema (see the [configuration reference]({{< link-hextra path="/reference/configuration/" >}}) for the full field reference and [schema validation]({{< link-hextra path="/reference/configuration/validation/" >}}) for IDE integration), you can configure the following {{< gloss "Matching" >}}matching{{< /gloss >}} conditions for HTTP or TCP routes.

Request matching is a routing-based feature: routes and their match conditions are configured in the top-level `routes` section and attached to a gateway. The simplified `llm` configuration supports header-based model matching (`llm.models[].matches`), but path, method, and query matching require routing-based configuration. For more information about the configuration styles, see [Routing-based configuration]({{< link-hextra path="/documentation/llm/configuration-modes/" >}}).

## HTTP routes

For routes configured with [HTTP or HTTPS listeners]({{< link-hextra path="/documentation/configuration/listeners/" >}}), you can configure the following matching conditions. These matching conditions do not apply to [TLS listeners]({{< link-hextra path="/documentation/configuration/listeners#tls-listeners" >}}), which use TCP routes and only support hostname-based matching.

When a route sets `hostnames`, agentgateway compares the request host before any path, header, method, or query condition. Agentgateway checks exact hostnames first, then matching wildcard hostnames, and then routes without `hostnames`. Agentgateway ignores a trailing dot in the request host, so `Host: example.com.` matches the `example.com` hostname. Path specificity applies only among routes in the same hostname group.

### Path matching

Match incoming requests based on their path using one of the following strategies.

If no path match is specified, the default is to match all paths (`/`).

| Type        | Example                              | Description                                 |
|-------------|--------------------------------------|---------------------------------------------|
| Exact       | `{ "exact": "/foo/bar" }`            | Matches only the exact path `/foo/bar`      |
| Prefix      | `{ "pathPrefix": "/foo" }`           | Matches any path starting with `/foo`       |
| Regex       | `{ "regex": "/foo/[0-9]+" }`         | Matches the full path with a regular expression |

> [!NOTE]
> Only one of `exact`, `pathPrefix`, or `regex` can be specified per path matcher.

For regex path matching, the regular expression applies to the full request path. For example, `/foo/[0-9]+` matches `/foo/123`, but not `/foo/123/bar`.

You can configure path matching in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
To add a route with a path match in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same `api-exact` route as the **Exact path matching** example in the **Config file** tab.

1. Open **Traffic** > **Routes**, and click **Add route**.
2. Select the **Gateway**, such as `default`, and enter `api-exact` for the **Name**.
3. Select **Exact** as the **Path match** type. For the other examples, select **Prefix** or **Regex**.
4. Enter `/api/v1/users` for the **Path**.

   {{< reuse-image src="img/ui-matching-path.png" srcDark="img/ui-matching-path-dark.png" alt="Add route drawer for the api-exact route with an exact path match on /api/v1/users" >}}

5. In the **Backends** section, click **Add backend**, and enter `api.example.com:8080` for the **Host**.
6. Click **Save route**.

To add a path match to an existing route, click the **Edit route** icon for the route instead. The UI edits only the first entry in `matches`. To add more entries, click the **Raw** icon (`<>`) in the drawer header and edit the YAML, or use the **Config file** tab.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

{{< tabs >}}
{{< tab name="Exact path matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: api-exact
  matches:
  - path:
      exact: "/api/v1/users"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="Prefix path matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: api-prefix
  matches:
  - path:
      pathPrefix: "/api/v1"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="Regex path matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: api-regex
  matches:
  - path:
      regex: "/api/v[0-9]+/users"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

### Normalize paths before matching {#normalize-paths}

By default, route matching uses the request path as agentgateway receives it. To normalize request paths before route matching, policy evaluation, and forwarding to the backend, set `frontendPolicies.http.normalize`. The setting applies to every route. For all normalization rules, the order in which they run, and the paths that they reject, see [Path normalization]({{< link-hextra path="/documentation/configuration/security/path-normalization/" >}}).

The following example normalizes repeated slashes, dot segments, and percent-encoded unreserved characters. The `api-exact` route matches only the `/api/v1/users` exact path. The route returns a direct response with the `request.path` value, which is the normalized path that agentgateway matched.

```yaml
# yaml-language-server: $schema=https://agentgateway.dev/schema/config
frontendPolicies:
  http:
    normalize:
    - mergeSlash
    - dotSegment
    - decodeUnreserved
gateways:
  default:
    port: 3000
routes:
- name: api-exact
  matches:
  - path:
      exact: "/api/v1/users"
  policies:
    directResponse:
      status: 200
      bodyExpression: '"Matched path: " + request.path'
```

| Field | Description |
| -- | -- |
| `frontendPolicies.http.normalize` | The normalization rules to apply. `mergeSlash` collapses repeated slashes, `dotSegment` resolves `.` and `..` segments, and `decodeUnreserved` decodes percent-encoded unreserved characters. The `dotSegment` and `decodeUnreserved` rules also reject a path with malformed percent-encoding or `%00`. |

To try the example, run agentgateway with the example configuration. Then, send requests to paths that normalize to `/api/v1/users`. The `--path-as-is` option stops curl from resolving `.` and `..` segments before curl sends the request.

```sh
curl -i --path-as-is http://localhost:3000/api//v1/./users
curl -i --path-as-is http://localhost:3000/api/v2/../v1/users
curl -i --path-as-is http://localhost:3000/api/%76%31/users
```

Example output for each request:

```
HTTP/1.1 200 OK
content-length: 27

Matched path: /api/v1/users
```

Send a request with an escaped NUL character (`%00`) in the path. Agentgateway rejects the request.

```sh
curl -i --path-as-is http://localhost:3000/api/v1/users%00
```

Example output:

```
HTTP/1.1 400 Bad Request
content-type: text/plain
content-length: 15

invalid request
```

### Header matching

Match incoming requests based on HTTP headers included in the request.

- **Exact match:**  
  `{ "name": "Authorization", "value": { "exact": "Bearer token" } }`
- **Regex match:**  
  `{ "name": "Authorization", "value": { "regex": "^Bearer .*" } }`

You can configure header matching in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps create the same `multi-header` route as the **Multiple header matching** example in the **Config file** tab.

1. Open **Traffic** > **Routes**, and click **Add route**.
2. Select the **Gateway**, enter `multi-header` for the **Name**, and enter `/api` for the **Path**.
3. In the **Headers** section, click **Add header** for each header condition.
   1. Enter `Authorization` for the header name and `^Bearer .*` for the value. Then, click **Regex** to match the value as a regular expression.
   2. Enter `Content-Type` for the header name and `application/json` for the value. Leave **Regex** off for an exact match.

   {{< reuse-image src="img/ui-matching-headers.png" srcDark="img/ui-matching-headers-dark.png" alt="Add route drawer for the multi-header route with a regex Authorization header condition, an exact Content-Type header condition, and the backend" >}}

4. In the **Backends** section, click **Add backend**, and enter `api.example.com:8080` for the **Host**.
5. Click **Save route**.

A request must match every header condition in the list. The UI edits only the first entry in `matches`. To add more entries, click the **Raw** icon (`<>`) in the drawer header and edit the YAML, or use the **Config file** tab.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

{{< tabs >}}
{{< tab name="Exact header matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: auth-exact
  matches:
  - path:
      pathPrefix: "/api"
    headers:
    - name: "Authorization"
      value:
        exact: "Bearer abc123token"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="Regex header matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: auth-regex
  matches:
  - path:
      pathPrefix: "/api"
    headers:
    - name: "Authorization"
      value:
        regex: "^Bearer .*"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="Multiple header matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: multi-header
  matches:
  - path:
      pathPrefix: "/api"
    headers:
    - name: "Authorization"
      value:
        regex: "^Bearer .*"
    - name: "Content-Type"
      value:
        exact: "application/json"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

### Method matching

Optionally restrict matches to specific HTTP methods. The method comparison is exact and case-sensitive. Write standard methods in uppercase, such as `GET` and `POST`. A route with `method: get` does not match a `GET` request.

```json
{ "method": { "method": "GET" } }
```

You can configure method matching in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps create the same `get-only` route as the **GET method matching** example in the **Config file** tab.

1. Open **Traffic** > **Routes**, and click **Add route**.
2. Select the **Gateway**, enter `get-only` for the **Name**, and enter `/api` for the **Path**.
3. Enter `GET` for the **Method**.

   {{< reuse-image src="img/ui-matching-method.png" srcDark="img/ui-matching-method-dark.png" alt="Add route drawer for the get-only route with the /api path and the GET method" >}}

4. In the **Backends** section, click **Add backend**, and enter `api.example.com:8080` for the **Host**.
5. Click **Save route**.

To send different methods to different backends, add one route for each method. The UI edits only the first entry in `matches`. To add more entries, click the **Raw** icon (`<>`) in the drawer header and edit the YAML, or use the **Config file** tab.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

{{< tabs >}}
{{< tab name="GET method matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: get-only
  matches:
  - path:
      pathPrefix: "/api"
    method: "GET"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="POST method matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: post-only
  matches:
  - path:
      pathPrefix: "/api/users"
    method: "POST"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="Multiple methods with different backends" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: read-operations
  matches:
  - path:
      pathPrefix: "/api/users"
    method: "GET"
  backends:
  - host: read-api.example.com:8080
- name: write-operations
  matches:
  - path:
      pathPrefix: "/api/users"
    method: "POST"
  backends:
  - host: write-api.example.com:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

### Query parameter matching

Match on query parameters, either by exact value or regex.

- **Exact:**  
  `{ "name": "version", "value": { "exact": "v1" } }`
- **Regex:**  
  `{ "name": "version", "value": { "regex": "^v[0-9]+$" } }`

You can configure query parameter matching in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps create the same `multi-query` route as the **Multiple query parameters** example in the **Config file** tab.

1. Open **Traffic** > **Routes**, and click **Add route**.
2. Select the **Gateway**, enter `multi-query` for the **Name**, and enter `/api` for the **Path**.
3. In the **Query** section, click **Add query** for each query condition.
   1. Enter `version` for the query name and `v1` for the value. Leave **Regex** off for an exact match.
   2. Enter `format` for the query name and `^(json|xml)$` for the value. Then, click **Regex** to match the value as a regular expression.

   {{< reuse-image src="img/ui-matching-query.png" srcDark="img/ui-matching-query-dark.png" alt="Add route drawer for the multi-query route with an exact version query condition, a regex format query condition, and the backend" >}}

4. In the **Backends** section, click **Add backend**, and enter `api.example.com:8080` for the **Host**.
5. Click **Save route**.

A request must match every query condition in the list. The UI edits only the first entry in `matches`. To add more entries, click the **Raw** icon (`<>`) in the drawer header and edit the YAML, or use the **Config file** tab.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/snippets/review-configuration.md" >}}

{{< tabs >}}
{{< tab name="Exact query parameter matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: version-exact
  matches:
  - path:
      pathPrefix: "/api"
    query:
    - name: "version"
      value:
        exact: "v1"
  backends:
  - host: api-v1.example.com:8080
```
{{< /tab >}}
{{< tab name="Regex query parameter matching" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: version-regex
  matches:
  - path:
      pathPrefix: "/api"
    query:
    - name: "version"
      value:
        regex: "^v[0-9]+$"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< tab name="Multiple query parameters" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: multi-query
  matches:
  - path:
      pathPrefix: "/api"
    query:
    - name: "version"
      value:
        exact: "v1"
    - name: "format"
      value:
        regex: "^(json|xml)$"
  backends:
  - host: api.example.com:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

### Combined matching

You can combine multiple matching conditions to create a more specific route, such as the following example.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: comprehensive-match
  matches:
  - path:
      pathPrefix: "/api/v1"
    method: "GET"
    headers:
    - name: "Authorization"
      value:
        regex: "^Bearer .*"
    query:
    - name: "format"
      value:
        exact: "json"
  backends:
  - host: api.example.com:8080
```

### HTTP hostname matching {#http-hostname-matching}

Set `hostnames` on a route to serve the route only for requests whose `Host` header names one of the hosts. Agentgateway ignores the port in the `Host` header. A hostname that starts with `*.` covers every name under that domain at any depth, but not the domain itself. For example, `*.example.com` covers `shop.example.com` and `a.b.example.com`, but not `example.com`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- name: items-api
  hostnames:
  - api.example.com
  - api.example.org
  backends:
  - host: localhost:8080
- name: tenant-sites
  hostnames:
  - "*.example.com"
  backends:
  - host: localhost:8081
- name: health
  matches:
  - path:
      exact: /health
  policies:
    directResponse:
      body: ok
      status: 200
```

Agentgateway compares the hostname before any other match condition. In this example, a request to `api.example.com/health` goes to the `items-api` route, not to the `health` route, even though `/health` is the more specific path. A request for a host that no route lists, such as `example.com`, can match only the routes without `hostnames`. If none of those routes match, the request fails with a `404` response. For the full order of the match conditions, see [Route precedence](#route-precedence).

### Route precedence {#route-precedence}

When more than one route matches a request, the most specific match handles the request. Matches are compared in the following order.

1. The hostname. A route with an exact hostname match comes before a route with a wildcard hostname match, such as `*.example.com`. A longer wildcard, such as `*.api.example.com`, comes before a shorter wildcard, such as `*.example.com`. A wildcard hostname match comes before a route without `hostnames`.
2. The path match type. An `exact` match comes before a `pathPrefix` or `regex` match. A `pathPrefix` match and a `regex` match rank the same.
3. The path length. A longer path comes before a shorter path. For a `regex` match, the length is the length of the regular expression, not of the path that it matches. As a result, a `regex` match with a long expression can come before a `pathPrefix` match with a short path.
4. The method. A match with a `method` comes before a match without one.
5. The number of header matches. More header matches come first.
6. The number of query parameter matches. More query parameter matches come first.

A method match outranks a header match. For example, one route matches the `/headers` path prefix and the `x-version: beta` header. Another route matches the `/headers` path prefix and the `GET` method. A `GET` request with the `x-version: beta` header goes to the method route. Only requests with other methods reach the header route. To let the header decide for `GET` requests, add `method: GET` to the header route as well.

If two matches are equal in every step, do not rely on the order of the routes in the configuration file to pick the route. Make one of the matches more specific instead.

## TCP routes

For routes configured with [TCP listeners]({{< link-hextra path="/documentation/configuration/routes#tcp-routes" >}}), you can configure the following matching conditions.

### Hostname matching

Match incoming requests based on the hostname included in the request. This is primarily used for TLS termination scenarios.

Hostname matching is case-insensitive.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps assume that you have a TCP gateway named `database-proxy`. To add one, see [TCP listeners]({{< link-hextra path="/documentation/configuration/listeners/#tcp-listeners" >}}).

1. Open **Traffic** > **Routes**, and click **Add route**.
2. Select **TCP** as the **Kind**, and select the `database-proxy` **Gateway**.
3. Enter `database-backend` for the **Name** and `db.example.com` for the **Hostnames**. To match more than one hostname, separate them with commas.
4. In the **Backends** section, click **Add backend**, and enter `postgres.example.com:5432` for the **Host**.

   {{< reuse-image src="img/ui-matching-tcp-hostname.png" srcDark="img/ui-matching-tcp-hostname-dark.png" alt="Add route drawer with the TCP kind, the database-proxy gateway, the database-backend route name, the db.example.com hostname, and the postgres.example.com:5432 backend" >}}

5. Click **Save route**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  database-proxy:
    port: 5432
    protocol: TCP
tcpRoutes:
- name: database-backend
  gateways: [database-proxy]
  hostnames:
  - "db.example.com"
  backends:
  - host: postgres.example.com:5432
```
{{% /tab %}}
{{< /tabs >}}

### Backend routing

Route directly to backends. You can include multiple backends and weights to load balance across them.

Higher weights receive more traffic. Each new TCP connection is assigned to a backend proportionally based on the ratio of the weights.

In the following example, traffic is load balanced across the three backends in the ratio 1:2:1. The first backend receives 25% of the traffic, the second backend receives 50% of the traffic, and the third backend receives 25% of the traffic.

If no weight is specified, the default is 1. Backends with a weight of 0 receive no traffic. Each incoming TCP connection maintains a 1:1 mapping with an outgoing backend connection; once a connection is established, it remains bound to its assigned backend for the lifetime of that connection.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps assume that you have a TCP gateway named `redis-proxy`. To add one, see [TCP listeners]({{< link-hextra path="/documentation/configuration/listeners/#tcp-listeners" >}}).

1. Open **Traffic** > **Routes**, and click **Add route**.
2. Select **TCP** as the **Kind**, select the `redis-proxy` **Gateway**, and enter `redis-cluster` for the **Name**.
3. In the **Backends** section, click **Add backend** three times. Enter the **Host** and **Weight** of each backend.
   * `redis-1.example.com:6379` with a weight of `1`
   * `redis-2.example.com:6379` with a weight of `2`
   * `redis-3.example.com:6379` with a weight of `1`

   {{< reuse-image src="img/ui-matching-tcp-weights.png" srcDark="img/ui-matching-tcp-weights-dark.png" alt="Add route drawer for the redis-cluster TCP route on the redis-proxy gateway with three backends weighted 1, 2, and 1" >}}

4. Click **Save route**.

The UI leaves out `weight: 1`, because 1 is the default weight.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  redis-proxy:
    port: 6379
    protocol: TCP
tcpRoutes:
- name: redis-cluster
  gateways: [redis-proxy]
  backends:
  - host: redis-1.example.com:6379
    weight: 1
  - host: redis-2.example.com:6379
    weight: 2
  - host: redis-3.example.com:6379
    weight: 1
```
{{% /tab %}}
{{< /tabs >}}
