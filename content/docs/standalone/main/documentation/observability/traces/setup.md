---
title: Set up and customize traces
weight: 10 
description: "Configure tracing in agentgateway: enable OTLP export, set up authentication and TLS, control the sampling rate, filter spans, and customize span attributes."
---

Agentgateway natively exports distributed traces over OTLP (OpenTelemetry Protocol). Traces include HTTP, MCP, and LLM spans with attributes that follow the [OpenTelemetry semantic conventions for generative AI](https://opentelemetry.io/docs/specs/semconv/gen-ai/).

## Enable tracing

To enable tracing in agentgateway, add a `tracing` block under the `frontendPolicies` section and point agentgateway to your OTLP-compatible backend. For sample tracing backend setups, see [Sample tracing configurations]({{< link-hextra path="/documentation/observability/traces/configs/" >}}).

You can enable tracing in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).

1. Open the **Settings** > **Observability** page, such as [http://localhost:15000/ui/settings/observability](http://localhost:15000/ui/settings/observability).
2. Click the **Tracing** card.
3. In the **Tracing** drawer, configure the following fields.
   1. **Host**: Enter the hostname and port of the OTLP receiver, such as `localhost:4317`.
   2. **Protocol**: Keep **gRPC**. The UI does not write the default `protocol: grpc` value to your configuration.
   3. **Random sampling**: Enter `true`.

   {{< reuse-image src="img/ui-tracing-enable.png" srcDark="img/ui-tracing-enable-dark.png" alt="Tracing drawer with the gRPC protocol in the Export section and random sampling set to true in the Sampling section" >}}

4. Click **Save policy**. The **Tracing** card shows **enabled**.

The UI saves the policy under `frontendPolicies.tracing` in your configuration.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: localhost:4317
    randomSampling: true
```
{{% /tab %}}
{{< /tabs >}}

| Field | Description |
|-------|-------------|
| `host` | Hostname and port of the OTLP receiver. The value depends on your agentgateway installation method. For more information, see [Sample tracing backend configurations]({{< link-hextra path="/documentation/observability/traces/configs/" >}}). |
| `randomSampling` | `true` to sample every request, or a decimal between `0` and `1` for a percentage (for example, `0.1` for 10%). Defaults to `false` (no new traces initiated). For more information, see [Control sampling rate](#sampling). |

## Set up authentication and TLS

When connecting to an OTLP backend that requires authentication, such as a SaaS observability platform, use the `policies.requestHeaderModifier` section to add required authentication headers and `policies.backendTLS` to enable TLS for the connection. You can set them in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).

1. Open the **Settings** > **Observability** page, such as [http://localhost:15000/ui/settings/observability](http://localhost:15000/ui/settings/observability), and click the **Tracing** card.
2. In the **Tracing** drawer, configure the following fields.
   1. **Host**: Enter the hostname and port of your OTLP backend, such as `<your-otlp-endpoint>.com:443`.
   2. **Backend policies**: Enter the following YAML to enable TLS and set the authentication header.
      ```yaml
      backendTLS: {}
      requestHeaderModifier:
        set:
          Authorization: "Basic <api-key>"
      ```
   3. **Protocol**: Select **HTTP**. If your backend uses a path other than the default, enter it in the **Path** field.
   4. **Random sampling**: Enter `true`.
3. Click **Save policy**.

For a complete example, see the [Langfuse integration]({{< link-hextra path="/integrations/llm/observability/langfuse/" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: <your-otlp-endpoint>.com:443
    protocol: http
    randomSampling: true
    policies:
      backendTLS: {}
      requestHeaderModifier:
        set:
          Authorization: "Basic <api-key>"
```
{{% /tab %}}
{{< /tabs >}}

| Field | Description |
|-------|-------------|
| `policies.requestHeaderModifier.set` | Headers to set on every OTLP export request. Use this to pass API keys or auth tokens to your backend. |
| `policies.backendTLS` | TLS settings for the backend connection. Set to `{}` to use TLS with system CAs (required for public HTTPS endpoints). |

## Control sampling rate {#sampling}

Use the `randomSampling` setting to control the fraction of requests for which spans are exported. Set `randomSampling: true` to sample 100% of requests, or provide a decimal between `0` and `1` for a percentage.

Three sampling settings decide whether a request is traced, and which one applies depends on the incoming request.

| Setting | Applies when | Default |
|---------|--------------|---------|
| `randomSampling` | The incoming request does not already carry a trace, so agentgateway must decide whether to start one. | `false` |
| `clientSampling` | The incoming request has a sampled `traceparent` (the sampled flag is `01`). | `true` |
| `parentNotSampled` | The incoming request has an unsampled `traceparent` (the sampled flag is `00`). | `false` |

Only one setting applies to each request. Because `clientSampling` defaults to `true`, agentgateway continues sampled client traces even when `randomSampling` is `false`. An unsampled parent is respected by default. Set `parentNotSampled: true` to trace those requests anyway and propagate a sampled flag (`01`) upstream. Each setting accepts `true`, `false`, or a sampling fraction between `0` and `1`.

In the following example, you want to sample 10% of requests.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **Settings** > **Observability** page, and click the **Tracing** card.
2. In the **Sampling** section, enter `0.1` for **Random sampling**.
3. Optional: Enter a value for **Client sampling** or **Parent not sampled**. Each field accepts `true`, `false`, or a sampling fraction.
4. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: localhost:4317
    randomSampling: 0.1   # sample 10% of requests
```
{{% /tab %}}
{{< /tabs >}}

## Filter spans

Use the `filter` field to write a [CEL]({{< link-hextra path="/reference/cel/" >}}) expression that controls which sampled spans are exported. A span is exported only when the expression evaluates to `true`. The filter runs after sampling, so it evaluates spans selected by any of the three sampling settings.

The following example exports only spans for requests with an HTTP response code of 400 or greater. 

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **Settings** > **Observability** page, and click the **Tracing** card.
2. In the **Sampling** section, enter `response.code >= 400` in the **Filter** field.

   {{< reuse-image src="img/ui-tracing-filter.png" srcDark="img/ui-tracing-filter-dark.png" alt="Tracing drawer with random sampling set to true and the filter response.code >= 400" >}}

3. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: localhost:4317
    randomSampling: true
    filter: 'response.code >= 400'
```
{{% /tab %}}
{{< /tabs >}}

You can combine conditions to export specific traffic. The following examples show common filter patterns:

| Goal | CEL expression |
|------|----------------|
| Export only errors | `response.code >= 400` |
| Export only LLM requests | `gen_ai.provider != ""` |
| Export by user | `request.headers["x-user-id"] == "user-123"` |
| Export errors or slow requests | `response.code >= 400 \|\| duration > 5000` |

For the full list of available CEL variables, see the [CEL variables reference]({{< link-hextra path="/reference/cel/variables/" >}}).


## Customize span attributes

Agentgateway emits standard OpenTelemetry attributes as shown in [Default span attributes]({{< link-hextra path="/documentation/observability/traces/attribute-reference/" >}}). You can [add custom attributes](#add-attributes) to your spans or [remove default ones](#remove-attributes). Note that customizing span attributes does not work on policy call child spans. For more information, see [Policy call child spans]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#policy-child-spans" >}}).

### Add span and resource attributes {#add-attributes}

Use the `attributes` field to add custom tags to individual spans. Attribute values are evaluated as CEL expressions on every request, so they can be dynamic. For example, you can use a CEL expression to add the user ID from a request header or the HTTP response code. 

Use the `resources` field to describe the agentgateway process itself. Resource values are static values that are added to every span. For example, you can add the name of the agentgateway process, the environment it runs in, what version it is. Your tracing backend uses resource attributes to label and group spans in its service list. The most common resource attribute is `service.name`, which sets the name that is displayed in your tracing backend. It defaults to `agentgateway` if not set.

The following example sets a custom service name and deployment environment in `resources`, and adds the user ID and request path to each individual span by using `attributes`. 

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **Settings** > **Observability** page, and click the **Tracing** card.
2. In the **Attributes** section, add the resource attributes.
   1. Under **Resource attributes**, click **service.name**, enter `"my-agentgateway"` as the value, and click **Add**. Keep the double quotes, because the value is a CEL string.
   2. Click **deployment.environment**, enter `"production"` as the value, and click **Add**.
3. Under **Span attributes**, add the span attributes.
   1. Enter `user.id` as the name and `request.headers["x-user-id"]` as the value, and click **Add**.
   2. Enter `request.path` as the name and `request.path` as the value, and click **Add**.

   {{< reuse-image src="img/ui-tracing-attributes.png" srcDark="img/ui-tracing-attributes-dark.png" alt="Tracing drawer Attributes section with user.id and request.path span attributes, and service.name and deployment.environment resource attributes" >}}

4. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: localhost:4317
    randomSampling: true
    resources:
      service.name: '"my-agentgateway"'
      deployment.environment: '"production"'
    attributes:
      user.id: 'request.headers["x-user-id"]'
      request.path: 'request.path'
```
{{% /tab %}}
{{< /tabs >}}

### Remove span attributes {#remove-attributes}

Use the `remove` field to drop attributes from spans before your `attributes` expressions are applied. This setting is useful for stripping default attributes that are redundant or that you do not want to export.

The following example removes the HTTP protocol version and client address from the span. The `remove` list matches the attribute names on the request span, as listed in [Default span attributes]({{< link-hextra path="/documentation/observability/traces/attribute-reference/" >}}). A name that is not on the span, such as the earlier `src.addr` or `http.version`, removes nothing.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **Settings** > **Observability** page, and click the **Tracing** card.
2. In the **Attributes** section, add each attribute to **Remove attributes**.
   1. Enter `client.address`, and click **Add**.
   2. Enter `network.protocol.version`, and click **Add**.

   {{< reuse-image src="img/ui-tracing-remove.png" srcDark="img/ui-tracing-remove-dark.png" alt="Tracing drawer Attributes section with client.address and network.protocol.version in the remove attributes list" >}}

3. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: localhost:4317
    randomSampling: true
    remove:
      - client.address
      - network.protocol.version
```
{{% /tab %}}
{{< /tabs >}}

## Tune trace export {#tune-trace-export}

Use the `tracing.export` section to change how spans are batched, queued, and sent to the collector, and the `tracing.policies.retry` section to change which failed export requests are retried.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: localhost:4317
    randomSampling: true
    policies:
      retry:
        attempts: 5
        backoff: 1s
    export:
      batch:
        maxRecords: 256
        interval: 2s
      queue:
        maxRecords: 10000
```

The fields work the same as for access logs. For a description of each field, and for the metrics that show dropped records, see [Tune export and retries]({{< link-hextra path="/documentation/observability/access-logs/export/#tune-export" >}}).
