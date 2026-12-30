---
title: Virtual models
weight: 47
description: Configure virtual models with weighted, failover, conditional, and callout routing in simplified LLM mode.
---

Virtual models let you publish one client-facing model name and route requests across one or more internal target models.

Use `llm.virtualModels[]` to define the virtual entrypoint and `llm.models[]` as the concrete upstream targets.

After a virtual model selects a target, agentgateway rewrites the request so that the provider receives the selected model. The rewrite applies to JSON request bodies, multipart form data such as `/v1/audio/transcriptions`, and provider URL paths that encode the model, such as Bedrock, Vertex AI, and Gemini requests. For URL-path requests, the rewrite changes the path and does not add `model` to the request body.

A multipart request must have exactly one `model` form field. If the field is missing or appears more than once, the request fails with a `400` error. The other form fields, such as the uploaded file, are forwarded unchanged.

To see which target served a request, check the access log or the trace span. The `agw.ai.original_model` attribute records the virtual model name that the client sent, and `gen_ai.request.model` records the model that the selected target sends to the provider. For more information, see [Generative AI attributes]({{< link-hextra path="/documentation/observability/traces/attribute-reference/#generative-ai-attributes-llm" >}}).

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}

## Public and internal models

Use `llm.models[].visibility` to control whether a model is directly exposed to clients or kept as an internal target.

- `public`: The model can be requested directly by clients and can also be used as a virtual model target.
- `internal`: The model is intended for internal routing targets and is not exposed as a direct client model.

The model drawer in the UI has no field for `visibility`. To set it in the UI, open the model, click the **Raw** icon (`<>`) in the drawer header, and add the `visibility` field to the YAML. When you edit a model in the form, the UI keeps the `visibility` value that the model already has.

## Route selection modes

Each virtual model defines its routing strategy under `routing`.
Weighted, conditional, and callout routing targets can point to concrete `llm.models[]` entries or to other virtual models. Failover targets must point to concrete `llm.models[]` entries. A virtual model that is a target must be `public` too, so clients can also request it directly.

Virtual models can nest up to 4 levels. Agentgateway rejects a cycle between virtual models when it loads the configuration. If a request resolves past the nesting limit, agentgateway returns a `404` response with the `virtual_model_not_resolved` error code.

In `/v1/models`, weighted, conditional, and failover virtual models combine catalog-derived fields from their targets. For more information, see the [Models API]({{< link-hextra path="/documentation/llm/api-types/models/" >}}). A nested virtual model has no target-derived fields, so any list that its parent shares across targets is empty, such as `preferred_endpoints`. Callout routing selects the target for each request, so `/v1/models` cannot derive target fields for callout virtual models. To include a custom JSON object with the virtual model, set `llm.virtualModels[].metadata`.

With weighted, conditional, and callout routing, the `passthrough` setting of the selected target model applies. If that target sets `passthrough`, the setting takes precedence over endpoint detection, so a `/v1/chat/completions` request is forwarded to the provider unchanged instead of being converted to the format of the provider. With failover routing, the request path decides how the request is handled, and the `passthrough` setting of the target models does not apply. For more information, see [Passthrough and endpoint detection]({{< link-hextra path="/documentation/configuration/traffic-management/llm/#llm-passthrough-precedence" >}}).

### Weighted routing

Use `routing.weighted.targets` to split traffic between targets with `weight`.

{{< tabs >}}
{{% tab name="UI" %}}
1. Start agentgateway with the target models. The model drawer has no `visibility` field, so this configuration sets it for you.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   cat <<'EOF' > config.yaml
   gateways:
     default:
       port: 4000
   ui: {}
   llm:
     models:
     - name: gpt-4o-public
       visibility: public
       provider: openAI
       params:
         model: gpt-4o
         apiKey: "$OPENAI_API_KEY"
     - name: gpt-4o-primary
       visibility: internal
       provider: openAI
       params:
         model: gpt-4o
         apiKey: "$OPENAI_API_KEY"
     - name: gpt-4o-fallback
       visibility: internal
       provider: openAI
       params:
         model: gpt-4o-mini
         apiKey: "$OPENAI_API_KEY"
   EOF
   agentgateway -f config.yaml
   ```

2. Open **LLM** > **Models** in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), such as [http://localhost:4000/ui/llm/models](http://localhost:4000/ui/llm/models), and click **Add virtual model**.
3. Enter `smart` for the **Virtual model name**.
4. For the **Routing strategy**, keep **Weighted**.
5. In the **Weighted targets** section, configure the targets.
   1. In the target row that the UI adds, select `gpt-4o-primary` from the **Model** dropdown, and enter `90` for the **Weight**.
   2. Click **Add target**. In the new target row, select `gpt-4o-fallback` from the **Model** dropdown, and enter `10` for the **Weight**.

   {{< reuse-image src="img/ui-llm-virtual-model-weighted.png" srcDark="img/ui-llm-virtual-model-weighted-dark.png" alt="Add virtual model drawer for the smart virtual model with gpt-4o-primary weighted 90 and gpt-4o-fallback weighted 10" >}}

6. Click **Save virtual model**.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
llm:
  models:
  - name: gpt-4o-public
    visibility: public
    provider: openAI
    params:
      model: gpt-4o
      apiKey: "$OPENAI_API_KEY"
  - name: gpt-4o-primary
    visibility: internal
    provider: openAI
    params:
      model: gpt-4o
      apiKey: "$OPENAI_API_KEY"
  - name: gpt-4o-fallback
    visibility: internal
    provider: openAI
    params:
      model: gpt-4o-mini
      apiKey: "$OPENAI_API_KEY"
  virtualModels:
  - name: smart
    routing:
      weighted:
        targets:
        - model: gpt-4o-primary
          weight: 90
        - model: gpt-4o-fallback
          weight: 10
```
{{% /tab %}}
{{< /tabs >}}

### Failover routing

Use failover (also called automatic fallback) to keep serving when a primary model fails or becomes unavailable. Configure `routing.failover.targets` with `priority` on the virtual model. When a virtual model has more than one priority group, agentgateway enables default eviction for target models that do not set their own `health` policy, so unhealthy backends can leave the active set.

Failover has two levels of grouping:

- **Priority groups**: Targets with the same `priority` form one group. Lower priority values are preferred first. For example, priorities `0`, `0`, and `1` become `[[a, b], [c]]`.
- **Within a group**: Agentgateway load balances across targets by using a composite score of health and latency. Healthier, faster targets are favored.

Across priority groups, traffic moves to the next group only after every target in the current group is **evicted**. Lowering a health score alone is not enough to spill over to the next priority.

#### Health vs eviction

Configure health on the concrete `llm.models[]` entries that the virtual model targets (not on the virtual model itself).

| Setting | What it does |
| -- | -- |
| No `health` policy | The default unhealthy classifier covers `5xx` responses, server-side gRPC failures (`UNKNOWN`, `DEADLINE_EXCEEDED`, `INTERNAL`, `UNAVAILABLE`, and `DATA_LOSS`), and connection failures. When the virtual model has more than one priority group, these failures use default eviction: a single unhealthy response evicts the endpoint for `3s`, and each repeated eviction lasts longer. Traffic fails over to the next priority. |
| `health` without `eviction` | Setting `health` replaces the default eviction instead of adding to it. You can use `health.unhealthyExpression` to classify additional responses, such as `429`, as unhealthy. Without an `eviction` block, the endpoint is evicted only when a retry policy's `backoff`, or a `Retry-After` header on a response that is classified as unhealthy, supplies an eviction duration. To keep the default eviction settings, add `eviction: {}`. |
| `health.eviction` | Override how long an unhealthy endpoint leaves the active set, and which thresholds trigger eviction. When every endpoint in a priority group is evicted, later requests use the next priority. |

You do not need a `health` policy for basic failover on server errors or connection failures. To classify rate-limit responses, tune eviction timing, or change eviction thresholds, add a health policy that includes an `eviction` configuration.

Useful `health` fields:

- `unhealthyExpression`: Optional CEL expression; `true` marks the response unhealthy. When unset, any `5xx`, server-side gRPC failure, or connection failure is unhealthy.
- `eviction.duration`: Base time to keep an endpoint evicted. When you omit `duration`, agentgateway uses the `Retry-After` value from a 429 response, then the `backoff` from a retry policy, and then a default of `3s`. Repeated evictions use multiplicative backoff, with no upper bound.
- `eviction.consecutiveFailures`: Unhealthy responses required before eviction. When this and `healthThreshold` are both unset, a single unhealthy response can evict.
- `eviction.healthThreshold`: Evict when the endpoint health score (0.0–1.0) is below this value. Either this or `consecutiveFailures` can trigger eviction when both are set.
- `eviction.restoreHealth`: Optional health score (0.0–1.0) to apply when the endpoint returns from eviction.

Failover is driven by eviction of the active set, not by rewriting a single in-flight request to another target. The request that triggers eviction still fails unless you also configure retries so a later attempt can re-select a provider after eviction.

{{< tabs >}}
{{% tab name="UI" %}}
1. Start agentgateway with the target models and their health policies.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   cat <<'EOF' > config.yaml
   gateways:
     default:
       port: 4000
   ui: {}
   llm:
     models:
     - name: claude-primary
       visibility: internal
       provider: anthropic
       params:
         model: claude-sonnet-4-0
         apiKey: "$ANTHROPIC_API_KEY"
       health:
         eviction:
           consecutiveFailures: 1
           duration: 60s
     - name: claude-backup-a
       visibility: internal
       provider: anthropic
       params:
         model: claude-3-5-haiku-20241022
         apiKey: "$ANTHROPIC_API_KEY"
       health:
         eviction:
           consecutiveFailures: 1
           duration: 60s
     - name: claude-backup-b
       visibility: internal
       provider: anthropic
       params:
         model: claude-3-5-haiku-20241022
         apiKey: "$ANTHROPIC_API_KEY"
       health:
         eviction:
           consecutiveFailures: 1
           duration: 60s
   EOF
   agentgateway -f config.yaml
   ```

   To edit a health policy in the UI instead, open the model, and expand **Advanced** > **Health**. The section has fields for the **Unhealthy expression**, **Eviction duration**, **Consecutive failures**, **Health threshold**, and **Restore health**.

2. Open **LLM** > **Models**, and click **Add virtual model**.
3. Enter `resilient` for the **Virtual model name**.
4. For the **Routing strategy**, select **Failover**.
5. In the **Try first** step, select `claude-primary` from the **Model** dropdown. The UI writes this step as `priority: 0`.
6. Click **Add fallback**. In the **If that fails, try** step, select `claude-backup-a`.
7. In the same step, click **Add a model to this step**, and select `claude-backup-b`. Both models in this step get `priority: 1`.

   {{< reuse-image src="img/ui-llm-virtual-model-failover.png" srcDark="img/ui-llm-virtual-model-failover-dark.png" alt="Add virtual model drawer for the resilient virtual model with claude-primary as the first attempt and claude-backup-a and claude-backup-b as the fallback group" >}}

8. Click **Save virtual model**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
llm:
  models:
  - name: claude-primary
    visibility: internal
    provider: anthropic
    params:
      model: claude-sonnet-4-0
      apiKey: "$ANTHROPIC_API_KEY"
    health:
      eviction:
        consecutiveFailures: 1
        duration: 60s
  - name: claude-backup-a
    visibility: internal
    provider: anthropic
    params:
      model: claude-3-5-haiku-20241022
      apiKey: "$ANTHROPIC_API_KEY"
    health:
      eviction:
        consecutiveFailures: 1
        duration: 60s
  - name: claude-backup-b
    visibility: internal
    provider: anthropic
    params:
      model: claude-3-5-haiku-20241022
      apiKey: "$ANTHROPIC_API_KEY"
    health:
      eviction:
        consecutiveFailures: 1
        duration: 60s
  virtualModels:
  - name: resilient
    routing:
      failover:
        targets:
        - model: claude-primary
          priority: 0
        - model: claude-backup-a
          priority: 1
        - model: claude-backup-b
          priority: 1
```
{{% /tab %}}
{{< /tabs >}}

In this example:

1. Requests prefer `claude-primary` (`priority: 0`).
2. After an unhealthy response meets the eviction thresholds, `claude-primary` is removed from the active set for `duration`.
3. Later requests fail over to the `priority: 1` group and load balance between `claude-backup-a` and `claude-backup-b` by health and latency.
4. Within that backup group, a degraded target is weighted down; the other backup continues to receive more traffic until the degraded target recovers or is also evicted.

### Conditional routing

Use `routing.conditional.targets` and `when` expressions to select targets by request context.

{{< tabs >}}
{{% tab name="UI" %}}
1. Start agentgateway with the target models.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   cat <<'EOF' > config.yaml
   gateways:
     default:
       port: 4000
   ui: {}
   llm:
     models:
     - name: openai-public
       visibility: public
       provider: openAI
       params:
         model: gpt-4o-mini
         apiKey: "$OPENAI_API_KEY"
     - name: openai-fast
       visibility: internal
       provider: openAI
       params:
         model: gpt-4o-mini
         apiKey: "$OPENAI_API_KEY"
     - name: openai-smart
       visibility: internal
       provider: openAI
       params:
         model: gpt-4o
         apiKey: "$OPENAI_API_KEY"
   EOF
   agentgateway -f config.yaml
   ```

2. Open **LLM** > **Models**, and click **Add virtual model**.
3. Enter `adaptive` for the **Virtual model name**.
4. For the **Routing strategy**, select **Conditional**.
5. In the first rule, enter `request.headers["x-tier"] == "free"` for **If**, and select `openai-fast` for **then use**.

   {{< reuse-image src="img/ui-llm-virtual-model-conditional.png" srcDark="img/ui-llm-virtual-model-conditional-dark.png" alt="Add virtual model drawer for the adaptive virtual model with rule 1 that sends x-tier free requests to openai-fast" >}}

6. Click **Add rule**. In the second rule, enter `request.headers["x-tier"] == "pro"` for **If**, and select `openai-smart` for **then use**.

   {{< reuse-image src="img/ui-llm-virtual-model-conditional-rule-2.png" srcDark="img/ui-llm-virtual-model-conditional-rule-2-dark.png" alt="Add virtual model drawer scrolled to rule 2, which sends x-tier pro requests to openai-smart" >}}

7. In the **Otherwise, use** row, click the **Remove fallback** icon. The example configuration has no default model.
8. Click **Save virtual model**.

To send requests that match no rule to a default model, keep the **Otherwise, use** row, and select a model. If you removed the row, click **Add otherwise**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
llm:
  models:
  - name: openai-public
    visibility: public
    provider: openAI
    params:
      model: gpt-4o-mini
      apiKey: "$OPENAI_API_KEY"
  - name: openai-fast
    visibility: internal
    provider: openAI
    params:
      model: gpt-4o-mini
      apiKey: "$OPENAI_API_KEY"
  - name: openai-smart
    visibility: internal
    provider: openAI
    params:
      model: gpt-4o
      apiKey: "$OPENAI_API_KEY"
  virtualModels:
  - name: adaptive
    routing:
      conditional:
        targets:
        - model: openai-fast
          when: request.headers["x-tier"] == "free"
        - model: openai-smart
          when: request.headers["x-tier"] == "pro"
```
{{% /tab %}}
{{< /tabs >}}

### Callout routing {#callout-routing}

Use `routing.callout` to send each request to an external HTTP service that selects the target model. Use callout routing when the routing decision depends on logic outside the configuration, such as a service that scores the complexity of the prompt or tracks the state of an agent session.

Each request to the virtual model triggers a `POST` request to the callout service, which must return a `2xx` response with a JSON body. The callout request carries a `content-type` header and only the headers that you set in `headers`. Client request headers, such as `Authorization` or a session header, are not forwarded. The `transformation` expressions read that response from the `callout` CEL variable. `callout.body` is the decoded JSON body and `callout.headers` holds the response headers. The `model` expression selects the target model. The other `transformation` keys set fields in a JSON request body before the request goes to the selected model.

```yaml
llm:
  models:
  - name: gpt-5.6-luna
    visibility: internal
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
  - name: gpt-5.6-terra
    visibility: internal
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"

  virtualModels:
  - name: auto
    routing:
      callout:
        host: http://127.0.0.1:8000/route
        body: '{"messages": llmRequest.messages}'
        transformation:
          model: callout.body.model
          reasoning_effort: callout.body.reasoning_effort
        failureMode:
          fallback: gpt-5.6-luna
        cache:
          key:
          - request.headers["x-session-id"]
          ttl: 10m
```

In this example, a client requests the `auto` virtual model. The callout service at `http://127.0.0.1:8000/route` receives the request messages and returns a body such as `{"model": "gpt-5.6-terra", "reasoning_effort": "medium"}`. The request goes to `gpt-5.6-terra` with `reasoning_effort` set to `medium`. Requests with the same `x-session-id` header reuse the first response for 10 minutes, so the session stays on one model.

The request goes to the fallback model `gpt-5.6-luna` when one of the following happens:

- The callout service cannot be reached, or does not respond within the timeout.
- The response status is not `2xx`, or the response body is not JSON.
- The `model` expression fails or does not return a string.
- The selected model does not match an entry in `llm.models[]`.

The fallback model gets the request without the `transformation` changes.

Use the following fields to configure callout routing:

| Field | Description |
| -- | -- |
| `host` | The callout service, as a URL that can include the request path, such as `https://router.example.com/v1/route`. An `https` URL turns on TLS. Without a path, the request goes to `/`. |
| `backend` | Instead of `host`, a backend from the top-level `backends` list, written as `/<name>`, such as `/router`. A bare name such as `router` fails every callout with a `service not found` error. |
| `name` and `port` | Instead of `host`, a service from the top-level `services` list and the port to call, set directly on `callout`. |
| `policies` | Optional backend policies for the connection to the callout service, such as TLS, authentication, and timeouts. The default request timeout is 10 seconds. |
| `body` | Optional CEL expression that builds the callout request body. To read a JSON request body, use `llmRequest`. Multipart requests set `llm.requestModel`, but not `llmRequest`. A string or bytes value is sent as is. Any other value is sent as JSON. If you omit `body`, the callout service receives the original request body. |
| `headers` | Optional map of headers to set on the callout request. Each value is a CEL expression, so quote a literal string twice, such as `'"Bearer router-token"'`. To pass a client header to the callout service, read it from the request, such as `x-session-id: request.headers["x-session-id"]`. If an expression fails, such as when the client did not send that header, the header is left out. Keys can also be the `:path`, `:method`, and `:authority` pseudo-headers. A `backend` or service target has no path, so set `":path": '"/v1/route"'` to call a path other than `/`. |
| `transformation` | Required map of request fields to CEL expressions that read `callout`. The required `model` key can select a concrete or virtual model. For a Bedrock, Vertex AI, or Gemini request that carries the model in the URL path, `model` rewrites the path and is not added to the request body. The other keys override fields in the request body and apply only to requests that carry the model in a JSON body. If a key's expression fails, such as when the response does not contain the field, that field is removed from the request. |
| `failureMode` | Optional. The default, `failClosed`, rejects the request with a `503` response and the `virtual_model_callout_failed` error code. Set `fallback` to the name of an `llm.models[]` entry to route to that model instead. The configuration is rejected if the fallback model does not exist. |
| `cache` | Optional cache for callout responses. `key` is a list of CEL expressions that make up the cache key. If a key expression fails, such as when the header is missing, the response is not cached. `ttl` is a duration such as `10m`, or a CEL expression that can read `callout` and returns a duration or a timestamp. `maxEntries` sets the maximum number of cached responses. On a cache hit, `transformation` runs against the cached response. |

For complete examples that include a callout service, see [`llm-callout-jev`](https://github.com/agentgateway/agentgateway/tree/v1.9.0/examples/llm-callout-jev) and [`llm-callout-switchyard`](https://github.com/agentgateway/agentgateway/tree/v1.9.0/examples/llm-callout-switchyard) in the agentgateway repository.
The Switchyard example sets `body` to `{"input_format": "openai_chat", "request": llmRequest}` because its decision endpoint expects that request shape. The request model selects the Switchyard route.

> [!NOTE]
> For reusable provider defaults in simplified mode, see [Multiple LLM providers]({{< link-hextra path="/integrations/llm/providers/multiple-llms/" >}}).

To inspect or update virtual models and their target models on a running gateway from the command line, see [Manage config resources with agctl]({{< link-hextra path="/documentation/operations/config-resources/#agctl" >}}).
