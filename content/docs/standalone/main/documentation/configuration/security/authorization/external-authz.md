---
title: External authorization
weight: 40
description: Delegate authorization decisions to external services like OPA.
aliases:
  - ../external-authz/
---

Attaches to: {{< badge content="Listener" path="/documentation/configuration/listeners/">}} {{< badge content="Route" path="/documentation/configuration/routes/">}} {{< badge content="Backend" path="/documentation/configuration/backends/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

When {{< gloss "Authorization (AuthZ)" >}}authorization{{< /gloss >}} decisions need to be made out-of-process, use an external authorization policy.
This policy has agentgateway send the request to an external server, such as [Open Policy Agent](https://www.openpolicyagent.org/docs/envoy) which decides whether the request is allowed or denied.
You can configure agentgateway to do this by using the [External Authorization gRPC service](https://www.envoyproxy.io/docs/envoy/latest/api-v3/service/auth/v3/external_auth.proto) or by using HTTP requests.

## gRPC External Authorization

The [Envoy External Authorization gRPC service](https://www.envoyproxy.io/docs/envoy/latest/api-v3/service/auth/v3/external_auth.proto) provides a standardized API to make authorization decisions.
Agentgateway is API-compatible with the Envoy External Authorization gRPC service.

> [!NOTE]
> gRPC refers to the protocol of the external authorization service. The service can authorize both gRPC and HTTP requests from the user.

When an ExtAuthz server returns header modifications, agentgateway uses `insert` instead of `append` for response headers. This ensures headers are properly set rather than potentially duplicated.

By default, gRPC external authorization calls time out after 2 seconds. To use a different timeout, set `policies.http.requestTimeout`.

You can configure gRPC external authorization in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `extAuthz` policy as the **Simplified (LLM)** example in the **Config file** tab.

1. Create a configuration with an LLM model, but no external authorization policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   llm:
     models:
     - name: "*"
       provider: openAI
       params:
         apiKey: "$OPENAI_API_KEY"
   ```
2. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}

   ```sh
   ADMIN_UI_ENABLED=true agentgateway -f config.yaml
   ```

3. Open [http://localhost:15000/ui/llm/policies](http://localhost:15000/ui/llm/policies) (**LLM** > **Policies**), and click the **External authz** tile.
4. In the **Target** section, replace the default **Host** with `localhost:9000`.
5. In the **Authorization behavior** section, keep **gRPC** for the **Protocol** and **Deny** for the **Failure mode**.
6. Optional: In the **gRPC details** section, add the metadata to send to the authorization service. In **Metadata**, enter `dev.agentgateway.jwt` as the key and `{"claims": jwt}` as the CEL expression, and click **Add**.

   {{< reuse-image src="img/ui-llm-policy-ext-authz-grpc.png" srcDark="img/ui-llm-policy-ext-authz-grpc-dark.png" alt="External authorization drawer with the gRPC details and the dev.agentgateway.jwt metadata entry" >}}

7. Click **Save policy**.

You can also add an external authorization policy in **MCP** > **Policies**, or in the **Route policies** section of a route in **Traffic** > **Routes**.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    extAuthz:
      host: localhost:9000
      protocol:
        grpc:
          # Optional: metadata to send to the external authorization service
          # The value is a CEL expression
          metadata:
            dev.agentgateway.jwt: '{"claims": jwt}'
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    extAuthz:
      host: localhost:9000
      protocol:
        grpc:
          # Optional: metadata to send to the external authorization service
          # The value is a CEL expression
          metadata:
            dev.agentgateway.jwt: '{"claims": jwt}'
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- policies:
    extAuthz:
      host: localhost:9000
      protocol:
        grpc:
          # Optional: metadata to send to the external authorization service
          # The value is a CEL expression
          metadata:
            dev.agentgateway.jwt: '{"claims": jwt}'
  backends:
  - host: localhost:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

The remaining examples in this section show only the `extAuthz` policy. Attach each one to a listener, route, or backend as needed.

### Cache authorization results

You can cache gRPC external authorization decisions with `extAuthz.cache`. Caching is supported only for `protocol.grpc`; HTTP external authorization requests are always sent to the authorization service.

> [!WARNING]
> The cache key must include every request property that your authorization service uses to make a decision. For example, if the service evaluates both the request path and the `Authorization` header, include both values in `cache.key`. Otherwise, agentgateway can incorrectly reuse one request's authorization result for another request.

If any `cache.key` expression fails to evaluate or returns an unsupported value, agentgateway still sends the request to the authorization service, but skips both the cache lookup and the cache write for that request.

Use the following fields to configure the cache:

| Field | Description |
|---|---|
| `cache.key` | Required ordered list of 1-16 CEL expressions used to build the cache key. |
| `cache.ttl` | Required expiration for cached results. Set this to a duration such as `"5m"`, to a CEL expression that returns a duration, or to a CEL expression that returns the timestamp when the cached result expires. The expression is evaluated after the authorization response has been applied to the request. |
| `cache.maxEntries` | Optional maximum number of cached authorization results. If unset, agentgateway defaults to `10000`. |

Example configuration:

```yaml
extAuthz:
  host: localhost:9000
  protocol:
    grpc:
      metadata:
        dev.agentgateway.jwt: '{"claims": jwt}'
  cache:
    key:
      - request.method
      - request.path
      - request.headers["authorization"]
    ttl: '"5m"'
    maxEntries: 20000
```

## HTTP External Authorization

HTTP External Authorization allows sending plain HTTP requests to an authorization service.
If the service returns a 2xx status code, the request is allowed. Otherwise, it is denied.

By default, HTTP external authorization calls time out after 2 seconds. To use a different timeout, set `policies.http.requestTimeout`.

Example configuration: For the full set of options, see the [configuration reference]({{< link-hextra path="/reference/configuration" >}}).

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **External authz** policy drawer, such as in **LLM** > **Policies**.
2. In the **Target** section, enter `localhost:9000` for the **Host**.
3. In the **Authorization behavior** section, select **HTTP** for the **Protocol**.
4. In **Include request headers**, enter `cookie`, and click **Add**. By default, only the `Authorization` header is included.

   {{< reuse-image src="img/ui-llm-policy-ext-authz-http.png" srcDark="img/ui-llm-policy-ext-authz-http-dark.png" alt="External authorization drawer with the HTTP protocol and the cookie request header" >}}

5. In the **HTTP details** section, enter `"/auth" + request.path` for the **Path expression**. This expression sends the authorization request to `/auth/<original request path>`.
6. In **Include response headers**, enter `x-auth-request-user`, and click **Add**. This step is optional. It passes the user from the authorization response to the upstream service.

   {{< reuse-image src="img/ui-llm-policy-ext-authz-http-details.png" srcDark="img/ui-llm-policy-ext-authz-http-details-dark.png" alt="External authorization drawer with the HTTP path expression and the x-auth-request-user response header" >}}

7. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
extAuthz:
  host: localhost:9000
  includeRequestHeaders:
    # By default, only the Authorization header is included.
    - cookie
  protocol:
    http:
      # We send to /auth/<original request path>.
      path: |
        "/auth" + request.path
      includeResponseHeaders:
      # Pass the user request to the upstream service.
      # This is not required, and is just an example
      - x-auth-request-user
```
{{% /tab %}}
{{< /tabs >}}

For advanced cases, configure settings for the request to the authorization service, as well as the response from the authorization service.
For example, configure `redirect` to redirect users to a sign-in page, and `metadata` to extract information from the authorization response to include in logs. Review the following table for more advanced options.

|Option|Description|
|---|---|
|`protocol.http.path`|CEL expression to construct the request path|
|`protocol.http.includeResponseHeaders`|Specific headers from the authorization response will be copied into the request to the backend.|
|`protocol.http.addRequestHeaders`|Specific headers to add in the authorization request, based on the CEL expression|
|`protocol.http.redirect`|When server returns "unauthorized", redirect to the URL resolved by the provided expression rather than directly returning the error.|
|`protocol.http.metadata`|Metadata to include under the `extauthz` variable, based on the authorization response. In metadata expressions, `response` is the authorization service response. Reading `response.body` does not buffer the proxied backend response body.|
|`includeRequestHeaders`|Headers to send to the authorization service. By default, gRPC sends all request headers and HTTP sends only `Authorization`.<br>Agentgateway joins repeated header values with a comma and a space (`red, blue`). For `Cookie`, it uses a semicolon and a space (`a=1; b=2`).|
|`includeRequestBody`|Options for including the request body in the authorization request|
|`includeRequestBody.maxRequestBytes`|Maximum size of request body to buffer (default: 8192)|
|`includeRequestBody.allowPartialMessage`|If true, send partial body when the body exceeds `maxRequestBytes`|

## Backend connection policies

You can configure connection policies on the `extAuthz` field to secure or tune how agentgateway connects to the external authorization service. This includes TLS, authentication, connection timeouts, and retries.

```yaml
extAuthz:
  host: authz-server:9001
  policies:
    backendTLS:
      root: /certs/ca.pem
      hostname: authz-server
    backendAuth:
      key:
        file: /secrets/api-key
    http:
      requestTimeout: "5s"
  protocol:
    grpc: {}
```

| Field | Description |
|-------|-------------|
| `policies.backendTLS` | TLS settings for the connection to the authorization service. Use `root` to specify a CA cert, `hostname` to override the SNI hostname, `insecure: true` to skip certificate verification (not recommended for production). |
| `policies.backendAuth` | Credentials to authenticate to the authorization service. Supports `key` (API key from file or inline), `gcp`, `aws`, and `azure` auth. |
| `policies.http.requestTimeout` | Request-level timeout as a duration string (for example, `"5s"`). If unset, external authorization calls time out after 2 seconds for both the gRPC and HTTP protocols. |
| `policies.tcp.connectTimeout` | Connection timeout as a duration string, such as `3s`. |
| `policies.retry` | Retries for failed calls to the authorization service. Supported only with the HTTP protocol. For more information, see [Retry authorization calls](#retry). |

### Retry authorization calls {#retry}

This HTTP authorization policy retries a `503` response up to twice. If the final response is still `503`, the gateway returns it to the client. The [failure mode](#failure-mode) applies only if the service returns no decision.

```yaml
extAuthz:
  host: authz-server:9000
  policies:
    http:
      requestTimeout: "1s"
    retry:
      attempts: 2
      backoff: 100ms
      codes: [503]
  protocol:
    http: {}
```

| Field | Description |
|-------|-------------|
| `attempts` | Maximum number of retries after the first call. Defaults to `1`. |
| `backoff` | Time to wait between calls. By default, agentgateway retries immediately. |
| `codes` | HTTP status codes to retry. Defaults to none. Retries also cover connection failures, DNS errors, and upstream timeouts. |

Each call gets its own request timeout. In this example, a request can wait up to 3 seconds for the authorization service, plus the backoff time.

Remove `retry` before you switch to gRPC. Otherwise, agentgateway rejects the configuration with `extAuthz retry is only supported with protocol.http`.

## Failure mode {#failure-mode}

If the authorization service does not return a decision, agentgateway denies the request with a `403` response by default. For example, the service might be unreachable, or the call might time out. To change this behavior, set the `failureMode` field. The field applies to both the gRPC and the HTTP protocols.

| `failureMode` | What happens to a request when no decision arrives |
| --- | --- |
| `deny` | Agentgateway denies the request with a `403` response. This value is the default. |
| `allow` | Agentgateway sends the request on to the backend, as if the authorization service allowed it. |
| `denyWithStatus: <code>` | Agentgateway denies the request with the HTTP status code that you set, such as `503`. |

The following example denies the request with a `503` response when no decision arrives.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **External authz** policy drawer, such as in **LLM** > **Policies**.
2. In the **Target** section, enter `localhost:9000` for the **Host**.
3. In the **Authorization behavior** section, select **HTTP** for the **Protocol** and **Deny with status** for the **Failure mode**.
4. Enter `503` for the **Deny status**.
5. In the **HTTP details** section, enter `"/authorize"` for the **Path expression**.
6. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
extAuthz:
  host: localhost:9000
  failureMode:
    denyWithStatus: 503
  protocol:
    http:
      path: '"/authorize"'
```
{{% /tab %}}
{{< /tabs >}}

The failure mode covers only the cases where no decision arrives. What counts as a decision depends on the protocol.

* **HTTP**: Any HTTP response from the authorization service is a decision, including an error status. For example, a `500` response from the authorization service denies the request, even when `failureMode` is set to `allow`. The client gets the `500` response, and the request does not reach the backend.
* **gRPC**: A `CheckResponse` message is a decision. A call that ends with a gRPC error status instead, such as `UNAVAILABLE`, is a failure, and the failure mode applies.

An authorization service that accepts the connection but does not respond counts as a failure after the call times out. The default timeout is 2 seconds. To change the timeout, set `policies.http.requestTimeout` on the `extAuthz` policy, as described in [Backend connection policies](#backend-connection-policies).

## Backend-level external authorization

You can also attach an `extAuthz` policy directly to a backend. Backend-level external authorization runs after agentgateway selects the backend, so the policy applies even when a route load-balances or fails over across multiple backends. Attach at the backend level when the authorization service shapes the outgoing request, for example by inserting a token, rather than only deciding whether the incoming request is allowed.

```yaml
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:8080
    policies:
      extAuthz:
        host: localhost:9000
        protocol:
          grpc: {}
```

## Conditional execution

To choose between multiple external authorization servers based on the request, use the `conditional` field. For example, you can send admin paths to a stricter authorization server and route every other request to a standard one. For details, see [Conditional policies]({{< link-hextra path="/documentation/configuration/policies/conditional-policies" >}}).

## Connection-level external authorization {#network-extauthz}

The `extAuthz` policy calls the authorization service once for each HTTP request. To call it once for each downstream connection instead, use the `networkExtAuthz` frontend policy.

Scoping external authorization to a downstream connection is useful in the following cases.

- The gateway carries TCP traffic that has no HTTP requests to authorize.
- The connection is long-lived, and a callout on every request costs more than the decision is worth.

Configure connection-level authorization under the `frontendPolicies.networkExtAuthz` section. The section takes the same fields as `extAuthz`, with one restriction.

> [!IMPORTANT]
> The `networkExtAuthz` policy calls the authorization service over HTTP only, so you must set `protocol.http` explicitly. The `protocol` field defaults to `grpc`, which means that a configuration that omits it fails to start with `frontendPolicies.networkExtAuthz only supports protocol.http`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  networkExtAuthz:
    host: localhost:9000
    protocol:
      http: {}

gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:8080
```

Because the policy runs before protocol handling, it also applies to a gateway that carries non-HTTP traffic.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  networkExtAuthz:
    host: localhost:9000
    protocol:
      http: {}

gateways:
  default:
    port: 3000
    protocol: TCP
tcpRoutes:
- gateways: [default]
  backends:
  - host: localhost:8080
```

### Choose between request-level and connection-level authorization {#network-extauthz-compare}

A gateway can carry an `extAuthz` policy, a `networkExtAuthz` policy, or both, so decide which policy a decision belongs in. The following table compares the request-level `extAuthz` policy that the rest of this page covers with the connection-level `networkExtAuthz` policy. The two policies differ in where they attach, in what the authorization service sees, and in what a denial affects.

| | `extAuthz` | `networkExtAuthz` |
| -- | -- | -- |
| Runs | Once per HTTP request | Once per downstream connection |
| Attaches to | Listener, route, or backend | Gateway or listener, under `frontendPolicies` |
| Gateway protocol | HTTP gateways only | Any gateway protocol, including `TCP` |
| Callout protocol | `grpc` (default) or `http` | `http` only |
| Request data available | Method, path, headers, and body | Connection attributes only, because no request has been read yet |
| A denial rejects | The single request | The whole connection, including every request that would have followed |

You can set both policies at once. Use `networkExtAuthz` for a coarse decision that the connection either passes or fails, and `extAuthz` for a per-request decision that needs the path or the headers.

For a CEL-based decision on the connection that does not call an external service, use [network authorization]({{< link-hextra path="/documentation/configuration/security/authorization/network-authz/" >}}) instead.
