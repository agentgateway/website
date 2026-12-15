[LangWatch](https://langwatch.ai/) is an LLM observability and evaluation platform that accepts OpenTelemetry traces. Agentgateway can export traces directly to LangWatch over OpenTelemetry Protocol (OTLP) HTTP, without an OpenTelemetry Collector. LangWatch does not accept OTLP over gRPC.

## Before you begin

1. [Complete the LLM quickstart]({{< link-hextra path="/documentation/quickstart/llm/" >}}).
2. Sign up for a [LangWatch account](https://app.langwatch.ai/), or set up a [self-hosted LangWatch instance](https://langwatch.ai/docs/self-hosting/overview).

## Get your LangWatch API key

LangWatch uses the API key to authenticate the export request and to select the project that receives the traces.

1. Log in to [LangWatch](https://app.langwatch.ai/).
2. Select your project from the project picker at the top of the page, and go to **Settings** > **API Keys**. Copy the **Project API Key** from the **Legacy** row.

   You can also click **Create new secret key** to create a secret key. Scope the key to exactly one project. A key that can access more than one project requires a project ID, which this configuration does not send.

3. Save the API key in an environment variable. Do not commit this value to source control.

   ```sh
   export LANGWATCH_API_KEY="<your-api-key>"
   ```

> [!IMPORTANT]
> Agentgateway resolves `${...}` references in the configuration file from its own environment when the process starts, and it exits with an error if a referenced variable is unset. Export `LANGWATCH_API_KEY` in the same terminal that you start agentgateway from, or set it another way, such as in a systemd unit or a Docker `--env-file`.

## Export traces

Add the following `frontendPolicies` section to the configuration file from the LLM quickstart. The tracing policy sends spans to the LangWatch trace ingestion endpoint and passes your API key in the `Authorization` header.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
frontendPolicies:
  tracing:
    host: app.langwatch.ai:443
    protocol: http
    path: /api/otel/v1/traces
    randomSampling: true
    policies:
      backendTLS: {}
      requestHeaderModifier:
        set:
          Authorization: Bearer ${LANGWATCH_API_KEY}
    resources:
      service.name: '"agentgateway"'
    attributes:
      llm.input_messages: >-
        flattenRecursive(llm.prompt.map(c, {"message": c}))
      llm.output_messages: >-
        flattenRecursive(llm.completion.map(c, {
          "role": "assistant",
          "content": c
        }))
```

| Field | Description |
|-------|-------------|
| `host` | LangWatch host and port, in `hostname:port` format. LangWatch Cloud uses `app.langwatch.ai:443`. |
| `protocol` | OTLP protocol variant. Set this field to `http`, because LangWatch does not accept OTLP over gRPC. |
| `path` | Trace ingestion path. LangWatch expects `/api/otel/v1/traces`, not the default OTLP/HTTP path `/v1/traces`. |
| `randomSampling` | Determines how often agentgateway starts a new trace. The value `true` traces every request, which is useful while you verify the integration. Lower this value for production traffic. |
| `policies.backendTLS` | Enables TLS for the connection to LangWatch. An empty object uses the default settings. |
| `policies.requestHeaderModifier.set` | Headers that agentgateway sends with each export request. LangWatch requires an `Authorization` header with your API key as a bearer token. |
| `resources` | Resource attributes that apply to every exported span, such as `service.name`. Each value is a Common Expression Language (CEL) expression, so a literal string is quoted twice. |
| `attributes` | Extra key-value pairs to include in each span. Each value is a CEL expression. |

The `llm.input_messages` and `llm.output_messages` attributes export the prompt and the completion, and LangWatch displays them as the **Input** and **Output** of the trace. Reading `llm.prompt` and `llm.completion` causes agentgateway to inspect the request and response bodies, so omit these attributes if you do not want to export message content.

### Self-hosted LangWatch

For a self-hosted LangWatch instance, set `host` to the hostname and port of your instance. Keep the `/api/otel/v1/traces` path and the `Authorization` header. Remove `backendTLS` only if your instance serves plain HTTP.

```yaml
frontendPolicies:
  tracing:
    host: langwatch.example.com:443
    protocol: http
    path: /api/otel/v1/traces
```

## Verify the integration

1. Start agentgateway with the updated configuration, in a terminal where `LANGWATCH_API_KEY` and your LLM provider credentials are exported.

   ```sh
   agentgateway -f config.yaml
   ```

2. Send an LLM request through agentgateway. The following example assumes that agentgateway runs locally on port `4000`, as in the LLM quickstart, and that you configured an OpenAI-compatible provider and the `{{< reuse "agw-docs/snippets/openai-model.md" >}}` model. If you use another provider, such as Amazon Bedrock, change the `model` value to a model that your configuration serves.

   ```sh
   curl http://localhost:4000/v1/chat/completions \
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

3. Find the request in the agentgateway logs and copy its `trace.id` value. A successful request resembles the following example.

   ```text
   info request gateway=default/default route=internal/llm:request http.status=200 trace.id=4d50f6d1cb4099a1a22e50b6d339d5f2 span.id=a3f2ae9119406264 protocol=llm gen_ai.provider.name=openai
   ```

4. In LangWatch, select your project, and go to **Observe** > **Trace Explorer**. Find the `POST /v1/chat/completions` trace. The row shows the prompt as the **Input** and the model reply as the **Output**, along with the duration, cost, token count, number of spans, and model.

   {{< reuse-image src="img/langwatch-agentgateway-traces.png" srcDark="img/langwatch-agentgateway-traces.png" alt="LangWatch Trace Explorer showing a POST /v1/chat/completions trace from agentgateway with the prompt as input, the model reply as output, and the duration, cost, tokens, and span count" caption="An agentgateway LLM trace in the LangWatch Trace Explorer." >}}

5. Click the trace to open its details. Verify that the trace ID matches the `trace.id` value from the agentgateway logs, and that the details show the model, the input and output token counts, the cost, and the `agentgateway` service name from the `resources` setting. The **Waterfall** view shows two spans: the request to agentgateway, and the request from agentgateway to the LLM provider.

   {{< reuse-image src="img/langwatch-agentgateway-trace-details.png" srcDark="img/langwatch-agentgateway-trace-details.png" alt="LangWatch trace details showing the agentgateway service, model, token usage, and cost, with a waterfall of the chat completions request span and the LLM provider request span" caption="Trace details for an agentgateway LLM request in LangWatch." >}}

Agentgateway batches its trace exports, so allow several seconds for new traces to appear in LangWatch.

## Troubleshoot the integration

- Confirm that `protocol` is set to `http`. LangWatch does not accept OTLP over gRPC.
- Confirm that `path` is set to `/api/otel/v1/traces`. LangWatch does not accept traces on the default `/v1/traces` path.
- Confirm that the `Authorization` header uses the `Bearer <api-key>` format, and that the API key belongs to the project that you view in LangWatch.
- Confirm that `LANGWATCH_API_KEY` is exported in the environment that agentgateway starts in. Agentgateway resolves the `${...}` references in the configuration file at startup, and it exits with an error if a variable is unset.
- Set `randomSampling: true` while testing so that agentgateway starts a trace for every request.
- Check the agentgateway output for OTLP trace exporter errors, such as an authentication error from LangWatch.

For more information, see the [LangWatch OpenTelemetry documentation](https://langwatch.ai/docs/integration/opentelemetry/guide).

## Cleanup

1. Remove the `frontendPolicies.tracing` section from your agentgateway configuration file, and restart agentgateway.
2. Unset the LangWatch environment variable.

   ```sh
   unset LANGWATCH_API_KEY
   ```
