[LangWatch](https://langwatch.ai/) is an LLM observability and evaluation platform that accepts OpenTelemetry traces. An agentgateway proxy that runs in Kubernetes can export traces directly to LangWatch over OpenTelemetry Protocol (OTLP) HTTP, without an OpenTelemetry Collector. LangWatch does not accept OTLP over gRPC.

## Before you begin

1. [Install agentgateway]({{< link-hextra path="/documentation/quickstart/install/" >}}) in your Kubernetes cluster.
2. [Set up an agentgateway proxy]({{< link-hextra path="/documentation/setup/gateway/" >}}).
3. Set up an [LLM provider]({{< link-hextra path="/integrations/llm/providers/" >}}) and route in agentgateway.
4. Install the `kubectl` and `curl` command-line tools.
5. Sign up for a [LangWatch account](https://app.langwatch.ai/), or set up a [self-hosted LangWatch instance](https://langwatch.ai/docs/self-hosting/overview).

## Store your LangWatch API key

LangWatch uses the API key to authenticate the export request and to select the project that receives the traces. Store the key in a Kubernetes Secret so that agentgateway can send it in the `Authorization` header.

1. Log in to [LangWatch](https://app.langwatch.ai/).
2. Select your project from the project picker at the top of the page, and go to **Settings** > **API Keys**. Copy the **Project API Key** from the **Legacy** row.

   You can also click **Create new secret key** to create a secret key. Scope the key to exactly one project. A key that can access more than one project requires a project ID, which this configuration does not send.

3. Save the API key in an environment variable. Do not commit this value to source control.

   ```sh
   export LANGWATCH_API_KEY="<your-api-key>"
   ```

4. Create a Kubernetes Secret in the same namespace as the agentgateway proxy. The `authorization` value includes the `Bearer` prefix that LangWatch requires.

   ```sh
   kubectl create secret generic langwatch-credentials \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-literal=authorization="Bearer ${LANGWATCH_API_KEY}" \
     --dry-run=client -o yaml | kubectl apply -f-
   ```

## Export traces

Create an {{< reuse "agw-docs/snippets/backend.md" >}} that points to LangWatch, enables TLS, and reads the `Authorization` header from the Secret. Then, attach an {{< reuse "agw-docs/snippets/policy.md" >}} that exports traces from the `agentgateway-proxy` Gateway to that backend.

> [!IMPORTANT]
> Before you continue, remove or update any existing `{{< reuse "agw-docs/snippets/policy.md" >}}` that configures tracing for the same Gateway. Multiple policies might report `ATTACHED=True`, but only one tracing configuration takes effect.

```yaml
kubectl apply -f- <<'EOF'
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/backend.md" >}}
metadata:
  name: langwatch
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  static:
    host: app.langwatch.ai
    port: 443
  policies:
    tls: {}
    auth:
      credentials:
      - location:
          header:
            name: Authorization
        secretRef:
          name: langwatch-credentials
          key: authorization
---
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: langwatch-tracing
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
  frontend:
    tracing:
      backendRef:
        group: {{< reuse "agw-docs/snippets/group.md" >}}
        kind: {{< reuse "agw-docs/snippets/backend.md" >}}
        name: langwatch
        port: 443
      protocol: HTTP
      path: /api/otel/v1/traces
      randomSampling: "true"
      resources:
      - name: service.name
        expression: '"agentgateway"'
      attributes:
        add:
        - name: llm.input_messages
          expression: 'flattenRecursive(llm.prompt.map(c, {"message": c}))'
        - name: llm.output_messages
          expression: 'flattenRecursive(llm.completion.map(c, {"role": "assistant", "content": c}))'
EOF
```

Review the following fields before you apply the resources.

| Field | Description |
|-------|-------------|
| `static.host` and `static.port` | LangWatch host and port. LangWatch Cloud uses `app.langwatch.ai` on port `443`. |
| `policies.tls` | Enables TLS for the connection to LangWatch. An empty object uses the default settings. |
| `policies.auth.credentials` | Headers that agentgateway reads from the Secret and sends with each export request. LangWatch requires an `Authorization` header with your API key as a bearer token. |
| `protocol` | OTLP protocol variant. Set this field to `HTTP`, because LangWatch does not accept OTLP over gRPC. The default is `GRPC`. |
| `path` | Trace ingestion path. LangWatch expects `/api/otel/v1/traces`, not the default OTLP/HTTP path `/v1/traces`. |
| `randomSampling` | Common Expression Language (CEL) expression that determines how often agentgateway starts a new trace. The value `"true"` traces every request, which is useful while you verify the integration. Lower this value for production traffic. |
| `resources` | Resource attributes that apply to every exported span, such as `service.name`. Each value is a CEL expression, so a literal string is quoted twice. |
| `attributes.add` | Extra key-value pairs to include in each span. Each value is a CEL expression. |

The `llm.input_messages` and `llm.output_messages` attributes export the prompt and the completion, and LangWatch displays them as the **Input** and **Output** of the trace. Reading `llm.prompt` and `llm.completion` causes agentgateway to inspect the request and response bodies, so omit these attributes if you do not want to export message content.

### Self-hosted LangWatch

For a self-hosted LangWatch instance, set `static.host` and `static.port` in the {{< reuse "agw-docs/snippets/backend.md" >}} to the hostname and port of your instance. Keep the `/api/otel/v1/traces` path in the policy and the `Authorization` header in the backend. Remove `policies.tls` only if your instance serves plain HTTP, such as an in-cluster Service address.

## Get the gateway address

{{< reuse "agw-docs/snippets/agw-get-gateway-url-k8s.md" >}}

## Verify the integration

1. Verify that Kubernetes accepted the backend and attached the policy to the Gateway.

   ```sh
   kubectl get agentgatewaybackend langwatch \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   kubectl get agentgatewaypolicy langwatch-tracing \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   The backend reports `ACCEPTED=True`. The policy reports `ACCEPTED=True` and `ATTACHED=True`.

2. Send an LLM request through agentgateway. The following example assumes that you configured an OpenAI-compatible provider and the `{{< reuse "agw-docs/snippets/openai-model.md" >}}` model on the `/v1/chat/completions` route. If you use another provider, such as Amazon Bedrock, change the `model` value to a model that your backend serves.

   ```sh
   curl http://$INGRESS_GW_ADDRESS/v1/chat/completions \
     -H 'content-type: application/json' \
     -d '{
       "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
       "messages": [
         {
           "role": "user",
           "content": "Reply with exactly: LangWatch observability works"
         }
       ]
     }'
   ```

3. Find the request in the proxy logs and copy the `trace.id` value that the log line reports.

   ```sh
   kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     | grep 'protocol=llm' \
     | tail -1
   ```

4. In LangWatch, select your project, and go to **Observe** > **Trace Explorer**. Find the `POST /v1/chat/completions/*` trace. The trace name includes the path match from the HTTPRoute, so a route that matches a different path prefix produces a different name. The row shows the prompt as the **Input** and the model reply as the **Output**, along with the duration, cost, token count, number of spans, and model.

   {{< reuse-image src="img/langwatch-agentgateway-k8s-traces.png" srcDark="img/langwatch-agentgateway-k8s-traces.png" alt="LangWatch Trace Explorer showing a POST /v1/chat/completions/* trace from agentgateway in Kubernetes with the prompt as input, the model reply as output, and the duration, cost, tokens, and span count" caption="An agentgateway LLM trace from Kubernetes in the LangWatch Trace Explorer." >}}

5. Click the trace to open its details. Verify that the trace ID matches the `trace.id` value from the proxy logs, and that the details show the model, the input and output token counts, the cost, and the `agentgateway` service name from the `resources` setting. The **Waterfall** view shows two spans: the request to agentgateway, and the request from agentgateway to the LLM provider.

   {{< reuse-image src="img/langwatch-agentgateway-k8s-trace-details.png" srcDark="img/langwatch-agentgateway-k8s-trace-details.png" alt="LangWatch trace details showing the agentgateway service, model, token usage, and cost, with a waterfall of the chat completions request span and the LLM provider request span" caption="Trace details for an agentgateway LLM request from Kubernetes in LangWatch." >}}

Agentgateway batches its trace exports, so allow several seconds for new traces to appear in LangWatch.

## Troubleshoot the integration

- Confirm that the policy sets `protocol: HTTP`. LangWatch does not accept OTLP over gRPC, which is the default.
- Confirm that the policy sets `path: /api/otel/v1/traces`. LangWatch does not accept traces on the default `/v1/traces` path.
- Confirm that the `authorization` value in the `langwatch-credentials` Secret uses the `Bearer <api-key>` format, and that the API key belongs to the project that you view in LangWatch.

  ```sh
  kubectl get secret langwatch-credentials -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
    -o jsonpath='{.data.authorization}' | base64 -d | cut -c1-7
  ```

  The command prints `Bearer ` if the prefix is present, without printing the key.

- Confirm that no other policy configures tracing on the Gateway.

  ```sh
  kubectl get agentgatewaypolicy -n {{< reuse "agw-docs/snippets/namespace.md" >}}
  ```

  A LangWatch policy and a previous tracing policy can both report `ATTACHED=True`, even though only one tracing configuration takes effect. Remove the previous policy, or combine the required settings into one policy.
- Check the `ACCEPTED` and `ATTACHED` status columns for the backend and the policy.
- Set `randomSampling: "true"` while testing so that agentgateway starts a trace for every request.
- Check the proxy logs for OTLP trace exporter errors, such as an authentication error from LangWatch.

  ```sh
  kubectl logs deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
    | grep -Ei 'opentelemetry|otlp|export'
  ```

For more information, see the [LangWatch OpenTelemetry documentation](https://langwatch.ai/docs/integration/opentelemetry/guide).

## Cleanup

```sh
kubectl delete agentgatewaypolicy langwatch-tracing -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete agentgatewaybackend langwatch -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret langwatch-credentials -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
