---
title: Export logs over OTLP
weight: 20
description: Export agentgateway access logs as OTLP LogRecord objects to an OpenTelemetry Collector or any compatible backend.
---

Log export happens in addition to stdout output, so you can send logs to a collector without losing local visibility.

This guide walks through setting up an OpenTelemetry Collector to receive access logs from agentgateway.

The way you set up the collector depends on how you installed agentgateway.

## Binary and Docker installations {#binary-docker}

Run the OTel Collector as a Docker container on the same host as agentgateway.

1. Create an `otel-collector-config.yaml` file that defines an OTLP receiver and a logs pipeline.
   ```sh
   cat > otel-collector-config.yaml << 'EOF'
   receivers:
     otlp:
       protocols:
         grpc:
           endpoint: 0.0.0.0:4317
   processors:
     batch:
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
   Replace the `debug` exporter with the exporter for your logging backend (for example, Loki, Elasticsearch, or an OTLP-compatible storage system).

2. Start the OTel Collector container and mount your config file.
   ```sh
   docker run -d --name otel-collector \
     -p 4317:4317 \
     -v $(pwd)/otel-collector-config.yaml:/etc/otelcol/config.yaml \
     otel/opentelemetry-collector:latest
   ```

3. Configure agentgateway to send access logs to the collector. You can make this change in the UI or in your configuration file.

   {{< tabs >}}
   {{% tab name="UI" %}}
   Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).

   1. Open the **Settings** > **Observability** page, such as [http://localhost:15000/ui/settings/observability](http://localhost:15000/ui/settings/observability), and click the **Access logs** card.
   2. In the **OTLP export** section, select **Export logs over OTLP**.
   3. Keep `localhost:4317` for the **Collector host** and **gRPC** for the **Protocol**.

      {{< reuse-image src="img/ui-access-logs-otlp.png" srcDark="img/ui-access-logs-otlp-dark.png" alt="Access logs drawer with Export logs over OTLP selected, the collector host localhost:4317, and the gRPC protocol" >}}

   4. Click **Save policy**. The UI saves the `frontendPolicies.accessLog.otlp` section in your configuration.
   {{% /tab %}}
   {{% tab name="Config file" %}}
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   frontendPolicies:
     accessLog:
       otlp:
         host: localhost:4317
   ```
   {{% /tab %}}
   {{< /tabs >}}

   > [!NOTE]
   > {{< reuse "agw-docs/standalone/observability/docker-collector-host.md" >}}

4. Send a request through agentgateway, then check the collector output to verify that log records are arriving.
   ```sh
   docker logs otel-collector
   ```
   Each proxied request appears as a `LogRecord` entry in the collector output. The record includes a timestamp and a body. The timestamp is the time that agentgateway emits the record. The body combines the request method, path, and response status. Look for a block that starts with `LogRecord #`. The block includes attributes such as `gateway`, `http.request.method`, `url.path`, and `http.response.status_code`. The HTTP attributes use the OpenTelemetry semantic convention names. The records belong to the `agentgateway.access` instrumentation scope. The collector prints the scope in the `InstrumentationScope` line of the `ScopeLogs` block.

5. When you are done, remove the OTel Collector container.
   ```sh
   docker rm -f otel-collector
   ```

## Helm installations {#helm}

Deploy the OTel Collector into your cluster by using the OpenTelemetry Helm chart and point agentgateway at its service.

1. Add the OpenTelemetry Helm repository.
   ```sh
   helm repo add open-telemetry https://open-telemetry.github.io/opentelemetry-helm-charts
   helm repo update
   ```

2. Create a `values.yaml` file that defines the collector pipeline.
   ```yaml
   mode: deployment
   config:
     receivers:
       otlp:
         protocols:
           grpc:
             endpoint: 0.0.0.0:4317
     processors:
       batch:
     exporters:
       debug:
         verbosity: detailed
     service:
       pipelines:
         logs:
           receivers: [otlp]
           processors: [batch]
           exporters: [debug]
   ```
   Replace the `debug` exporter with the exporter for your logging backend.

3. Install the OTel Collector chart.
   ```sh
   helm install otel-collector open-telemetry/opentelemetry-collector \
     -n monitoring --create-namespace \
     -f values.yaml
   ```

4. Verify that the collector pod is running.
   ```sh
   kubectl get pods -n monitoring
   ```

5. Update your agentgateway `values.yaml` to send access logs to the collector service. The chart takes the agentgateway configuration under the top-level `config` field.
   ```yaml
   config:
     frontendPolicies:
       accessLog:
         otlp:
           host: otel-collector.monitoring.svc.cluster.local:4317
   ```

6. Apply the change with a Helm upgrade.
   {{< reuse "agw-docs/standalone/helm-upgrade-command.md" >}}

7. Send a request through agentgateway, then check the collector logs to verify that log records are arriving.
   ```sh
   kubectl logs -n monitoring deployment/otel-collector
   ```
   Each proxied request appears as a `LogRecord` entry. The record includes a timestamp and a body. The timestamp is the time that agentgateway emits the record. The body combines the request method, path, and response status. Look for a block that starts with `LogRecord #`. The block includes attributes such as `gateway`, `http.request.method`, `url.path`, and `http.response.status_code`. The HTTP attributes use the OpenTelemetry semantic convention names. The records belong to the `agentgateway.access` instrumentation scope. The collector prints the scope in the `InstrumentationScope` line of the `ScopeLogs` block.

8. When you are done, remove the OTel Collector and the monitoring namespace.
   ```sh
   helm uninstall otel-collector -n monitoring
   kubectl delete namespace monitoring
   ```

## Other configurations

Review other common configurations when exporting access logs to an OTLP-compatible backend. 

### Filter logs before export

You can filter which access logs are exported to your OTLP backend by setting the `accessLog.otlp.filter` field. When `otlp.filter` is not set, the top-level `filter` (`frontendPolicies.accessLog.filter`) is used as a fallback for OTLP export as well. When `otlp.filter` is set, it takes precedence over the top-level filter for OTLP export only, so you can send a different subset of logs to your OTLP backend than to stdout and the database.

The following example sends only error responses to the OTLP collector while logging all requests to stdout.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open the **Settings** > **Observability** page, and click the **Access logs** card.
2. In the **OTLP export** section, select **Export logs over OTLP**, and keep `localhost:4317` for the **Collector host**.
3. Enter `response.code >= 400` in the **OTLP filter** field. To set the top-level filter instead, use the **Filter** field in the **Log fields** section.

   {{< reuse-image src="img/ui-access-logs-otlp-filter.png" srcDark="img/ui-access-logs-otlp-filter-dark.png" alt="Access logs drawer with Export logs over OTLP selected, the collector host localhost:4317, the gRPC protocol, and the OTLP filter response.code >= 400" >}}

4. Click **Save policy**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  accessLog:
    otlp:
      host: localhost:4317
      filter: 'response.code >= 400'
```
{{% /tab %}}
{{< /tabs >}}

The following example logs only error responses to stdout, the database, and the OTLP collector. Because no `otlp.filter` is set, the top-level filter applies to all three backends.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  accessLog:
    filter: 'response.code >= 400'
    otlp:
      host: localhost:4317
```

The following example logs only error responses to stdout and the database, but sends all requests to the OTLP collector. To override the top-level filter for OTLP, set `otlp.filter` explicitly.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  accessLog:
    filter: 'response.code >= 400'
    otlp:
      host: localhost:4317
      filter: 'true'
```

### Customize exported fields

You can add or remove fields to the log entry that you export to the OTLP endpoint. The following example adds a `trace_id` field from the `x-trace-id` request header and removes the `server.address` field.

The `remove` list matches the attribute names in the OTLP record, which are the OpenTelemetry semantic convention names, such as `server.address`, `url.path`, and `http.response.status_code`. The stdout log keeps the `http.host`, `http.path`, and `http.status` names, and the OTLP `fields` setting does not change it. A name that does not appear in the OTLP record, such as `http.host`, removes nothing.

The UI has no field for `otlp.fields`, so set it in your configuration file.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  accessLog:
    otlp:
      host: localhost:4317
      fields:
        add:
          trace_id: 'request.headers["x-trace-id"]'
        remove:
          - server.address
```

### Tune export and retries {#tune-export}

Use the `otlp.export` section to change how access log records are batched, queued, and sent to the collector. For example, larger batches help during traffic bursts, and a smaller queue limits how much memory agentgateway uses during a collector outage. Use the `otlp.policies.retry` section to change which failed export requests are retried.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  accessLog:
    otlp:
      host: localhost:4317
      policies:
        retry:
          attempts: 5
          backoff: 1s
          codes: [429, 503]
      export:
        batch:
          maxRecords: 256
          maxBytes: 2097152
          interval: 2s
        queue:
          maxRecords: 10000
          maxBytes: 33554432
        concurrency: 2
```

| Field | Description |
|-------|-------------|
| `export.batch.maxRecords` | Maximum number of records in one export request. Defaults to `512`. |
| `export.batch.maxBytes` | Maximum encoded size of one export request, in bytes. Defaults to `4194304` (4 MiB). A single larger record is sent alone. |
| `export.batch.interval` | Maximum time that a record waits before a partial batch is sent. Defaults to `1s` for access logs and `5s` for traces. |
| `export.queue.maxRecords` | Maximum number of records that are waiting or being exported. Defaults to `65536`. Agentgateway drops records over the limit. |
| `export.queue.maxBytes` | Maximum encoded size of the records that are waiting or being exported, in bytes. Defaults to `67108864` (64 MiB). Agentgateway drops records over the limit. |
| `export.concurrency` | Maximum number of export requests in flight. Defaults to `1`. |
| `policies.retry.attempts` | Maximum number of retries for a failed export request. If you omit the `retry` section, agentgateway retries up to 3 times. |
| `policies.retry.backoff` | Time to wait between attempts. If you omit the `retry` section, agentgateway waits `1s`. |
| `policies.retry.codes` | HTTP status codes to retry. Replaces the default codes `408`, `429`, `502`, `503`, and `504`. Connection errors and timeouts are always retried. |

To see whether records are exported or dropped, check the export metrics.

```sh
curl -s localhost:15020/metrics | grep agentgateway_telemetry_export_records_total
```

Example output: The `outcome` label shows what happened to the records, such as `exported`. An outcome like `retries_exhausted` or `queue_full` means that records were lost.

```console
agentgateway_telemetry_export_records_total{signal="logs",outcome="exported"} 12
agentgateway_telemetry_export_records_total{signal="logs",outcome="retries_exhausted"} 1
```
