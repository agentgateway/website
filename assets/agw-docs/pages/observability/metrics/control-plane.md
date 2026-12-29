
The agentgateway control plane exposes Prometheus-compatible metrics on port `9092`. The metrics track resource reconciliation counts{{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}, reconciliation duration,{{< /version >}} and XDS synchronization with the proxy.

Control plane metrics cannot be customized. To set up automatic scraping of these metrics with Prometheus, see [Enable metrics scraping]({{< link path="/documentation/observability/metrics/overview/" >}}).

## View control plane metrics

1. Port-forward the control plane deployment.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} deployment/{{< reuse "agw-docs/snippets/pod-name.md" >}} 9092:9092
   ```

2. Query the metrics endpoint.

   ```sh
   curl http://localhost:9092/metrics
   ```

   {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
   Example output:

   ```console
   # HELP agentgateway_controller_reconciliations_total Total number of controller reconciliations
   # TYPE agentgateway_controller_reconciliations_total counter
   agentgateway_controller_reconciliations_total{controller="gateway",result="success"} 1
   agentgateway_controller_reconciliations_total{controller="gatewayclass",result="success"} 2
   agentgateway_controller_reconciliations_total{controller="gatewayclass-provisioner",result="success"} 2
   ```
   {{< /version >}}
   {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
   Example output:

   ```console
   # HELP agentgateway_controller_reconciliations_total Total number of controller reconciliations
   # TYPE agentgateway_controller_reconciliations_total counter
   agentgateway_controller_reconciliations_total{controller="gateway",result="error"} 14
   agentgateway_controller_reconciliations_total{controller="gateway",result="success"} 62
   agentgateway_controller_reconciliations_total{controller="gatewayclass",result="success"} 2
   ```
   {{< /version >}}

3. Enable metrics scraping for control plane metrics with the OTel stack so that you can export and visualize metrics in monitoring tools, such as Prometheus and Grafana. For more information, see [Scrape metrics for querying and visualization]({{< link path="/documentation/observability/metrics/overview/" >}}).

## Control plane metrics reference

Review the metrics that are emitted by the {{< reuse "agw-docs/snippets/agentgateway.md" >}} control plane. 
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}

The control plane also reports the following metrics about its requests to the Kubernetes API server. Use them to find out whether a slow or overloaded API server delays configuration updates.

| Metric | Type | Labels | Description |
| -- | -- | -- | -- |
| `rest_client_request_duration_seconds` | Histogram | `verb`, `host` | Latency of requests to the Kubernetes API server, in seconds. |
| `rest_client_request_retries_total` | Counter | `code`, `verb`, `host` | Number of retried requests, by HTTP status code. The metric appears after the first retry. |

{{< /version >}}
{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}

The `agentgateway_controller_reconciliations_total` counter has only the `controller` and `result` labels. For the `gateway` controller, the counter includes only Gateways whose GatewayClass the {{< reuse "agw-docs/snippets/agentgateway.md" >}} controller manages.

{{< /version >}}

