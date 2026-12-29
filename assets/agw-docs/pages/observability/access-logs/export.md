
OpenTelemetry Protocol (OTLP) is a vendor-neutral standard for exporting telemetry data, including logs, metrics, and traces, to any OTLP-compatible backend. When you configure OTLP log export, agentgateway formats each access log as an OTLP `LogRecord` and sends it to an OpenTelemetry Collector, which can forward the data to backends, such as Loki, Elasticsearch, Grafana Cloud, or any other OTLP-compatible store.

Log export happens in addition to the standard stdout output, so you can send logs to an OTLP collector without losing local visibility. You can also [filter which logs are exported](#filter-logs-before-export) independently of the stdout filter, and [customize the exported fields](#customize-exported-fields) independently of the stdout attributes.

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" %}}
To migrate dashboards, alerts, and queries to the latest OpenTelemetry names, set `config.otelAttributeNames` in the `rawConfig` section of your {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource. Set the field to `duplicate` to export each renamed built-in attribute under both names while you update downstream systems. Set the field to `latest` to export only the latest names. For the full mapping, see [Trace span attributes]({{< link path="/documentation/observability/traces/attribute-reference/#latest-attribute-names" >}}).
{{% /version %}}

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Set up an OpenTelemetry collector

{{< tabs >}}
{{% tab name="OTel stack (recommended)" %}}
[Set up the OTel stack]({{< link path="/documentation/observability/otel-stack/" >}}). It includes an `opentelemetry-collector-logs` deployment in the `telemetry` namespace that accepts OTLP logs on port 4317 and forwards them to Loki for persistent storage.

If the OTel stack is already installed, skip to [Configure OTLP log export](#configure-otlp-log-export).
{{% /tab %}}
{{% tab name="Standalone debug" %}}
Install a minimal OTel collector that receives OTLP and writes each log record to its own pod output. This is useful if you don't have the OTel stack installed and want to verify log export quickly without setting up Loki.

1. Install the OTel collector.
   ```sh
   helm upgrade --install opentelemetry-collector-logs opentelemetry-collector \
   --repo https://open-telemetry.github.io/opentelemetry-helm-charts \
   --version 0.185.0 \
   --set mode=deployment \
   --set image.repository="otel/opentelemetry-collector-contrib" \
   --set command.name="otelcol-contrib" \
   --namespace=telemetry \
   --create-namespace \
   -f -<<EOF
   config:
     receivers:
       otlp:
         protocols:
           grpc:
             endpoint: 0.0.0.0:4317
     exporters:
       debug:
         verbosity: detailed
     service:
       pipelines:
         logs:
           receivers: [otlp]
           processors: [batch]
           exporters: [debug]
   EOF
   ```

2. Verify that the collector is running.
   ```sh
   kubectl get pods -n telemetry
   ```

   Example output:
   ```console
   NAME                                            READY   STATUS    RESTARTS   AGE
   opentelemetry-collector-logs-7dd46cbb69-kpg7k   1/1     Running   0          30s
   ```
{{% /tab %}}
{{< /tabs >}}

## Configure OTLP log export

Create an {{< reuse "agw-docs/snippets/policy.md" >}} resource that points the agentgateway proxy at the OTel collector that you created.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: access-logs
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
  frontend:
    accessLog:
      otlp:
        backendRef:
          name: opentelemetry-collector-logs
          namespace: telemetry
          port: 4317
        protocol: GRPC
EOF
```

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" %}}
## Tune OTLP export throughput {#tune-otlp-export-throughput}

Use the `otlp.export` block to change how access log records are batched, queued, and sent to the collector. For example, larger batches help during traffic bursts, and a smaller queue limits how much memory the gateway proxy uses during a collector outage. Use the `otlp.retry` block to change which failed export requests are retried.

1. Update the {{< reuse "agw-docs/snippets/policy.md" >}} to add `otlp.export` settings.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: access-logs
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     frontend:
       accessLog:
         otlp:
           backendRef:
             name: opentelemetry-collector-logs
             namespace: telemetry
             port: 4317
           protocol: GRPC
           retry:
             attempts: 5
             backoff: 1s
             codes: [429, 503]
           export:
             batch:
               maxRecords: 256
               maxBytes: 2Mi
               interval: 2s
             queue:
               maxRecords: 10000
               maxBytes: 32Mi
             concurrency: 2
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Field | Description |
   | -- | -- |
   | `otlp.export.batch.maxRecords` | Maximum number of records in one export request. Defaults to `512`. |
   | `otlp.export.batch.maxBytes` | Maximum encoded size of one export request. Defaults to `4Mi`. A single larger record is sent alone. |
   | `otlp.export.batch.interval` | Maximum time that a record waits before a partial batch is sent. Defaults to `1s` for logs. |
   | `otlp.export.queue.maxRecords` | Maximum number of records waiting or being exported. Defaults to `65536`. Records over the queue limit are dropped. |
   | `otlp.export.queue.maxBytes` | Maximum encoded size of records waiting or being exported. Defaults to `64Mi`. Records over the queue limit are dropped. |
   | `otlp.export.concurrency` | Maximum number of export requests in flight. Defaults to `1`. The API server accepts values from `1` through `64`. |

   | `otlp.retry.attempts` | Maximum number of retries for a failed export request. If you omit the `retry` block, the proxy retries up to 3 times. |
   | `otlp.retry.backoff` | Time to wait between attempts. If you omit the `retry` block, the proxy waits `1s`. |
   | `otlp.retry.codes` | HTTP status codes to retry. Replaces the default codes `408`, `429`, `502`, `503`, and `504`. Connection errors and timeouts are always retried. |

   The `retry.precondition` and `retry.condition` fields are not supported for OTLP export. The API server rejects a policy that sets them.

2. Check the export metrics to see whether records are exported or dropped.

   ```sh
   kubectl -n {{< reuse "agw-docs/snippets/namespace.md" >}} port-forward deployment/agentgateway-proxy 15020:15020 &
   PF_PID=$!
   sleep 2
   curl -s localhost:15020/metrics | grep 'agentgateway_telemetry_export_records_total'
   kill $PF_PID
   ```

   Example output: The `outcome` label shows what happened to the records, such as `exported`. An outcome like `retries_exhausted` or `queue_full` means that records were lost.

   ```console
   agentgateway_telemetry_export_records_total{signal="logs",outcome="exported"} 5
   ```

To tune the export of traces, see [Tune trace export]({{< link-hextra path="/documentation/observability/traces/setup/#tune-trace-export" >}}).
{{% /version %}}

## Verify log export

1. Send a request to the httpbin app.
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/get -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -i localhost:8080/get -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}

2. Check for the access log record.

   {{< tabs >}}
   {{% tab name="OTel stack (recommended)" %}}
   1. Port-forward the Grafana service on port `3000`. 
      ```sh
      kubectl port-forward svc/kube-prometheus-stack-grafana -n telemetry 3000:80
      ```
   2. Open Grafana at [http://localhost:3000](http://localhost:3000). 
   3. Log in with the `admin` username and `prom-operator` password. 
   4. Go to **Explore**, select **Loki** as the data source, and browse recent log entries. Each proxied request is stored as a log entry with attributes such as {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}`gateway`, `http.method`, `http.path`, and `http.status`{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}`gateway`, `http.request.method`, `url.path`, and `http.response.status_code`{{< /version >}}.
      
      {{< reuse-image src="img/agw-grafana-loki.png" srcDark="img/agw-grafana-loki.png"  >}}
   {{% /tab %}}
   {{% tab name="Standalone debug" %}}
   {{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   Check the collector logs for the access log record. Each proxied request appears as a `LogRecord` entry with attributes, such as `gateway`, `http.method`, `http.path`, and `http.status`.
   ```sh
   kubectl logs deploy/opentelemetry-collector-logs -n telemetry | grep -A 20 "LogRecord"
   ```

   Example output: 
   ```console
   LogRecord #0
   ObservedTimestamp: 2026-08-26 21:58:24.804400673 +0000 UTC
   Timestamp: 1970-01-01 00:00:00 +0000 UTC
   SeverityText: INFO
   SeverityNumber: Info(9)
   Body: Empty()
   Attributes:
     -> gateway: Str(agentgateway-system/agentgateway-proxy)
     -> listener: Str(http)
     -> route: Str(httpbin/httpbin)
     -> endpoint: Str(10.244.0.7:8080)
     -> src.addr: Str(127.0.0.1:35054)
     -> http.method: Str(GET)
     -> http.host: Str(www.example.com)
     -> http.path: Str(/get)
     -> http.version: Str(HTTP/1.1)
     -> http.status: Int(200)
     -> protocol: Str(http)
     -> duration: Str(2ms)
   Trace ID: 
   Span ID: 
   ```
   {{% /version %}}

   {{% version include-if="1.6.x,1.7.x" %}}
   Check the collector logs for the access log record. Each proxied request appears as a `LogRecord` entry with attributes, such as `gateway`, `http.request.method`, `url.path`, and `http.response.status_code`. The HTTP attributes use the OpenTelemetry semantic convention names. The records belong to the `agentgateway.access` instrumentation scope, which the collector prints in the `InstrumentationScope` line of the `ScopeLogs` block that contains the record.
   ```sh
   kubectl logs deploy/opentelemetry-collector-logs -n telemetry | grep -A 20 "LogRecord"
   ```

   Example output: 
   ```console
   LogRecord #0
   ObservedTimestamp: 2026-10-01 11:10:53.937484594 +0000 UTC
   Timestamp: 1970-01-01 00:00:00 +0000 UTC
   SeverityText: INFO
   SeverityNumber: Info(9)
   Body: Empty()
   Attributes:
     -> gateway: Str(agentgateway-system/agentgateway-proxy)
     -> listener: Str(http)
     -> route: Str(httpbin/httpbin)
     -> endpoint: Str(10.244.0.7:8080)
     -> client.address: Str(127.0.0.1)
     -> http.request.method: Str(GET)
     -> server.address: Str(www.example.com)
     -> url.path: Str(/get)
     -> network.protocol.version: Str(1.1)
     -> http.response.status_code: Int(200)
     -> protocol: Str(http)
     -> duration: Str(2ms)
     -> url.scheme: Str(http)
   Trace ID: 
   Span ID: 
   ```
   {{% /version %}}

   {{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" %}}
   Check the collector logs for the access log record. Each proxied request appears as a `LogRecord` entry with a timestamp and a body. The timestamp is the time that agentgateway emits the record. The body combines the request method, path, and response status. The record includes attributes such as `gateway`, `http.request.method`, `url.path`, and `http.response.status_code`. The HTTP attributes use the OpenTelemetry semantic convention names. The records belong to the `agentgateway.access` instrumentation scope. The collector prints the scope in the `InstrumentationScope` line of the `ScopeLogs` block.
   ```sh
   kubectl logs deploy/opentelemetry-collector-logs -n telemetry | grep -A 20 "LogRecord"
   ```

   Example output:
   ```console
   LogRecord #0
   ObservedTimestamp: 2026-11-05 22:55:36.305374151 +0000 UTC
   Timestamp: 2026-11-05 22:55:36.305364307 +0000 UTC
   SeverityText: INFO
   SeverityNumber: Info(9)
   Body: Str(GET /get 200)
   Attributes:
     -> gateway: Str(agentgateway-system/agentgateway-proxy)
     -> listener: Str(http)
     -> route: Str(httpbin/httpbin)
     -> endpoint: Str(10.244.0.7:8080)
     -> client.address: Str(127.0.0.1)
     -> http.request.method: Str(GET)
     -> server.address: Str(www.example.com)
     -> url.path: Str(/get)
     -> network.protocol.version: Str(1.1)
     -> http.response.status_code: Int(200)
     -> protocol: Str(http)
     -> duration: Str(2ms)
     -> url.scheme: Str(http)
   Trace ID:
   Span ID:
   ```
   {{% /version %}}
   {{% /tab %}}
   {{< /tabs >}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
For LLM requests that an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` serves, OTLP logs include `agw.ai.original_model`. This attribute records the model name that the client sent, and `gen_ai.request.model` records the model that reaches the provider. For more information, see [Generative AI attributes]({{< link path="/documentation/observability/traces/attribute-reference/#generative-ai-attributes-llm" >}}).
{{% /version %}}

## Filter logs before export

You can filter which access logs are exported to the OTLP backend independently of what is written to stdout by using the `otlp.filter` field. When `otlp.filter` is not set, the [top-level `accessLog.filter`]({{< link path="/documentation/observability/access-logs/view/#filter-access-logs" >}}) setting is used as a fallback for the OTLP export as well. When `otlp.filter` is set, it takes precedence over the top-level filter for OTLP export only, so stdout and OTLP can each receive a different subset of logs.

1. Update the {{< reuse "agw-docs/snippets/policy.md" >}} to add an `otlp.filter` expression. In this example, you want to send only error responses to the OTLP collector. However, you continue to log all requests to stdout.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: access-logs
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     frontend:
       accessLog:
         otlp:
           backendRef:
             name: opentelemetry-collector-logs
             namespace: telemetry
             port: 4317
           protocol: GRPC
           filter: 'response.code >= 400'
   EOF
   ```

2. Send a successful request through agentgateway.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/get -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -i localhost:8080/get -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}

3. Check the collector logs for the last 10 seconds and verify that no `LogRecord` appears. Because the response code was `200`, the `otlp.filter` expression `response.code >= 400` does not match and nothing is exported.

   ```sh
   kubectl logs deploy/opentelemetry-collector-logs -n telemetry --since=10s | grep "LogRecord"
   ```

   The command returns no output if the filter is working correctly.

4. Send a request that returns an error response.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/status/500 -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -i localhost:8080/status/500 -H "host: www.example.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}

5. Check the collector logs again and verify that a `LogRecord` now appears for the error response.

   ```sh
   kubectl logs deploy/opentelemetry-collector-logs -n telemetry | grep -A 5 "LogRecord"
   ```

   Example output:
   {{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   ```console
   LogRecord #0
   ...
     -> http.path: Str(/status/500)
     -> http.status: Int(500)
   ```
   {{% /version %}}
   {{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   ```console
   LogRecord #0
   ...
     -> url.path: Str(/status/500)
     -> http.response.status_code: Int(500)
   ```
   {{% /version %}}

6. Check the proxy logs and verify that both requests appear in stdout. The `otlp.filter` expression only controls what is exported to the collector — stdout continues to receive all access log entries regardless of the filter.

   ```sh
   kubectl -n {{< reuse "agw-docs/snippets/namespace.md" >}} logs deployments/agentgateway-proxy | tail -2
   ```

   Example output:
   ```console
   info	request ... http.path=/get http.version=HTTP/1.1 http.status=200 protocol=http duration=0ms
   info	request ... http.path=/status/500 http.version=HTTP/1.1 http.status=500 protocol=http duration=0ms
   ```

> [!TIP]
> To send all requests to the OTLP collector while restricting stdout to errors only, set `otlp.filter: 'true'` and add a top-level `filter` for stdout:
> ```yaml
> frontend:
>   accessLog:
>     filter: 'response.code >= 400'
>     otlp:
>       backendRef:
>         name: opentelemetry-collector-logs
>         namespace: telemetry
>         port: 4317
>       protocol: GRPC
>       filter: 'true'
> ```

## Customize exported fields

You can customize which fields are exported over OTLP independently of what is written to stdout by using the `otlp.attributes` field. If the `otlp.attributes` section is set, it replaces any custom attributes that you set for the stdout stream in the `accessLog.attributes` section. This setup allows you to add specific fields to your stdout output, and to log a different set of fields when you export the access logs via OTLP.

> [!NOTE]
> If you do not set custom OTLP attributes, but you set custom fields via the top-level `accessLog.attributes` section, the `accessLog.attributes` are also applied to the OTLP export. If you do not want the top-level attributes to also apply in your OTLP export, overwrite them or remove them in the `otlp.attributes` section.

1. Update the {{< reuse "agw-docs/snippets/policy.md" >}} to add an `otlp.attributes` configuration. In this example, you add a `trace_id` field from the `x-trace-id` request header and remove the {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}`http.host`{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}`server.address`{{< /version >}} field from OTLP exports. Because no top-level `accessLog.attributes` are defined, the access log output for stdout remains unchanged.
   {{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   The `remove` list matches the attribute names in the OTLP record, which are the OpenTelemetry semantic convention names, such as `server.address`, `url.path`, and `http.response.status_code`. The stdout log keeps the `http.host`, `http.path`, and `http.status` names. A name that does not appear in the OTLP record, such as `http.host`, removes nothing.
   {{% /version %}}
   {{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: access-logs
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     frontend:
       accessLog:
         otlp:
           backendRef:
             name: opentelemetry-collector-logs
             namespace: telemetry
             port: 4317
           protocol: GRPC
           attributes:
             add:
             - name: trace_id
               expression: 'request.headers["x-trace-id"]'
             remove:
             - http.host
   EOF
   ```
   {{% /version %}}
   {{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: access-logs
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     frontend:
       accessLog:
         otlp:
           backendRef:
             name: opentelemetry-collector-logs
             namespace: telemetry
             port: 4317
           protocol: GRPC
           attributes:
             add:
             - name: trace_id
               expression: 'request.headers["x-trace-id"]'
             remove:
             - server.address
   EOF
   ```
   {{% /version %}}

2. Send a request through agentgateway with the `x-trace-id` header.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -i http://$INGRESS_GW_ADDRESS:80/get -H "host: www.example.com" -H "x-trace-id: abc123"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -i localhost:8080/get -H "host: www.example.com" -H "x-trace-id: abc123"
   ```
   {{% /tab %}}
   {{< /tabs >}}

3. Check the agentgateway proxy logs and verify that `http.host` still appears in stdout and that you do not see the `trace_id` field, because the `otlp.attributes` field only affects the OTLP export.

   ```sh
   kubectl logs deploy/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} | grep "http.host"
   ```

   Example output:
   ```console {hl_lines=[2]}
   2026-08-27T19:46:25.383591Z	info	request gateway=agentgateway-system/agentgateway-proxy listener=http route=httpbin/httpbin endpoint=10.244.0.7:8080 src.addr=127.0.0.1:52632 http.method=GET http.host=www.example.com http.path=/get http.version=HTTP/1.1 
   http.status=200 protocol=http duration=2ms
   ```

4. Check the collector logs. Verify that the `trace_id` field appears with the value from the request header and that the {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}`http.host`{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}`server.address`{{< /version >}} field is not present because it was removed by the `otlp.attributes.remove` configuration.

   ```sh
   kubectl logs deploy/opentelemetry-collector-logs -n telemetry | grep -A 20 "LogRecord"
   ```

   Example output:
   {{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   ```console {hl_lines=[16]}
   LogRecord #0
   ...
   Attributes:
     -> gateway: Str(agentgateway-system/agentgateway-proxy)
     -> listener: Str(http)
     -> route: Str(httpbin/httpbin)
     -> endpoint: Str(10.244.0.7:8080)
     -> client.address: Str(127.0.0.1)
     -> http.request.method: Str(GET)
     -> url.path: Str(/get)
     -> network.protocol.version: Str(1.1)
     -> http.response.status_code: Int(200)
     -> protocol: Str(http)
     -> duration: Str(0ms)
     -> url.scheme: Str(http)
     -> trace_id: Str(abc123)
   ```
   {{% /version %}}
   {{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" %}}
   ```console {hl_lines=[10]}
   LogRecord #0
   ...
   Attributes:
     -> gateway: Str(agentgateway-system/agentgateway-proxy)
     -> listener: Str(http)
     -> route: Str(httpbin/httpbin)
     -> http.method: Str(GET)
     -> http.path: Str(/get)
     -> http.status: Int(200)
     -> trace_id: Str(abc123)
   ```
   {{% /version %}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

{{< tabs >}}
{{% tab name="OTel stack (recommended)" %}}
Delete the {{< reuse "agw-docs/snippets/policy.md" >}} resource. The OTel stack collector stays in place.
```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} access-logs -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
{{% /tab %}}
{{% tab name="Standalone debug" %}}
1. Delete the {{< reuse "agw-docs/snippets/policy.md" >}} resource.
   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} access-logs -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

2. Uninstall the OpenTelemetry collector.
   ```sh
   helm uninstall opentelemetry-collector-logs -n telemetry
   ```

3. Remove the `telemetry` namespace.
   ```sh
   kubectl delete namespace telemetry
   ```
{{% /tab %}}
{{< /tabs >}}
