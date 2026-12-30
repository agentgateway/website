---
title: Serve a model
weight: 20
description: Expose an LLM model to clients with an AgentgatewayModel resource, including wildcard matching and provider credentials.
---

Expose an LLM model to clients with an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` resource.

## About

An `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` declares one client-facing model and attaches it to a Gateway listener. Agentgateway derives the LLM routing from the models that attach to a listener, so you do not create an {{< reuse "agw-docs/snippets/backend.md" >}} or an `HTTPRoute`.

In this guide, you turn on LLM serving for a listener and expose three kinds of models: an exact match, a wildcard match, and a model that authenticates to its provider with a Kubernetes Secret.

For more information, see [About models]({{< link-hextra path="/documentation/llm/models/about/" >}}).

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}

## Before you begin

1. Set up an [agentgateway proxy]({{< link-hextra path="/documentation/setup/gateway/" >}}).
2. Deploy the [httpbun mock LLM]({{< link-hextra path="/integrations/llm/providers/httpbun/" >}}). This guide routes to httpbun so that you do not need a provider API key. To use a real provider instead, remove the `baseURL` field from each model and follow [API keys]({{< link-hextra path="/documentation/llm/api-keys/" >}}).

## Enable LLM serving on a listener

A listener serves LLM traffic only when it allows the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` route kind. In this guide, you add the route kind to the `http` listener on the `agentgateway-proxy` Gateway that you created during setup. The gateway then serves both LLM models and ordinary `HTTPRoute` traffic on the same port.

1. Update the listener to allow both `HTTPRoute` and `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` resources.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: Gateway
   metadata:
     name: agentgateway-proxy
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     gatewayClassName: {{< reuse "agw-docs/snippets/agw-gatewayclass.md" >}}
     listeners:
     - name: http
       port: 80
       protocol: HTTP
       allowedRoutes:
         namespaces:
           from: All
         kinds:
         - group: gateway.networking.k8s.io
           kind: HTTPRoute
         - group: {{< reuse "agw-docs/snippets/group.md" >}}
           kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}}

   | Field | Value | Description |
   |-------|-------|-------------|
   | `allowedRoutes.kinds` | `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` and `HTTPRoute` | Adding `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` enables the listener's built-in LLM paths, such as `/v1/chat/completions` and `/v1/models`. Keeping `HTTPRoute` lets your existing routes continue to work. After you set `allowedRoutes.kinds`, the listener accepts only the kinds that you list, so include every kind that you need. |
   | `listeners[0].name` | `http` | Models reference this name in `parentRefs.sectionName`. |

2. Verify that the listener now supports both kinds.

   ```sh
   kubectl get gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.status.listeners[0].supportedKinds}'
   ```

   Example output:

   ```json
   [{"group":"gateway.networking.k8s.io","kind":"HTTPRoute"},{"group":"{{< reuse "agw-docs/snippets/group.md" >}}","kind":"{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}"}]
   ```

3. Save the gateway address in an environment variable, if you have not already.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   export INGRESS_GW_ADDRESS=$(kubectl get svc -n {{< reuse "agw-docs/snippets/namespace.md" >}} agentgateway-proxy -o=jsonpath="{.status.loadBalancer.ingress[0]['hostname','ip']}")
   echo $INGRESS_GW_ADDRESS
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   Use this option if your cluster does not assign an external IP to `LoadBalancer` services, such as a default Kind cluster.

   ```sh
   kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 8080:80
   ```

   In a separate terminal, point the requests in this guide at the forwarded port.

   ```sh
   export INGRESS_GW_ADDRESS=localhost:8080
   ```
   {{% /tab %}}
   {{< /tabs >}}

The listener now serves LLM traffic, but it has no models yet, so every LLM request returns a `model_not_found` error.

## Serve an exact model

When you omit `spec.match`, the model matches `metadata.name` exactly. Clients request this model as `gpt-4`.

1. Create the model.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
   metadata:
     name: gpt-4
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
       sectionName: http
     provider: OpenAI
     baseURL: http://httpbun.default.svc.cluster.local:3090/llm
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}} For more information, see the [API docs]({{< link-hextra path="/reference/api/#agentgatewaymodelspec" >}}).

   | Field | Value | Description |
   |-------|-------|-------------|
   | `parentRefs` | Gateway | Attaches the model to the `http` listener. Omit `sectionName` to attach to every eligible listener on the Gateway. |
   | `provider` | `OpenAI` | The provider that serves this model. httpbun implements the OpenAI-compatible API. |
   | `baseURL` | `http://httpbun.default.svc.cluster.local:3090/llm` | Overrides the provider address and base path prefix, so requests go to httpbun's `/llm/chat/completions` endpoint instead of OpenAI. Remove this field to use the real provider. |

2. Send a request for the model.

   ```sh
   curl -X POST http://$INGRESS_GW_ADDRESS/v1/chat/completions \
     -H "Content-Type: application/json" \
     -d '{
       "model": "gpt-4",
       "messages": [{"role": "user", "content": "Hello!"}],
       "httpbun": {"content": "Hello from the mock LLM"}
     }'
   ```

   Example output:

   ```json
   {"model":"gpt-4","usage":{"prompt_tokens":3,"completion_tokens":4,"total_tokens":7},"choices":[{"message":{"content":"Hello from the mock LLM","role":"assistant"},"finish_reason":"stop","index":0}],"object":"chat.completion"}
   ```

3. Request a model that does not exist. Agentgateway returns an OpenAI-compatible error.

   ```sh
   curl -X POST http://$INGRESS_GW_ADDRESS/v1/chat/completions \
     -H "Content-Type: application/json" \
     -d '{"model": "does-not-exist", "messages": []}'
   ```

   Example output:

   ```json
   {"error":{"message":"Model not found","type":"invalid_request_error","code":"model_not_found"}}
   ```

## Serve a family of models with a wildcard

Use `spec.match.model` to match more than one model name. The provider does not recognize the client-facing prefix, so pair the wildcard with a `model` transformation that rewrites the name before the request leaves the gateway.

1. Create a model that matches any name that starts with `openai/`.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
   metadata:
     name: openai-models
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
       sectionName: http
     match:
       model: openai/*
     provider: OpenAI
     baseURL: http://httpbun.default.svc.cluster.local:3090/llm
     policies:
       transformations:
       - field: model
         expression: 'llmRequest.model.stripPrefix("openai/")'
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}} For more information, see the [API docs]({{< link-hextra path="/reference/api/#agentgatewaymodelspec" >}}).

   | Field | Value | Description |
   |-------|-------|-------------|
   | `model` | `openai/*` | Matches any model name that starts with `openai/`. Wildcards must be `*`, a suffix such as `openai/*`, or a prefix such as `*-latest`. |
   | `field` | `model` | The field in the provider request body to rewrite, as part of a transformation policy. |
   | `expression` | `llmRequest.model.stripPrefix("openai/")` | Removes the client-facing prefix, so the provider receives `{{< reuse "agw-docs/snippets/openai-model.md" >}}` rather than `openai/{{< reuse "agw-docs/snippets/openai-model.md" >}}`. |

2. Request a model through the wildcard. The response shows the transformed model name.

   ```sh
   curl -X POST http://$INGRESS_GW_ADDRESS/v1/chat/completions \
     -H "Content-Type: application/json" \
     -d '{
       "model": "openai/{{< reuse "agw-docs/snippets/openai-model.md" >}}",
       "messages": [{"role": "user", "content": "Hello!"}],
       "httpbun": {"content": "Hello from the mock LLM"}
     }'
   ```

   Example output. Note that `model` is `{{< reuse "agw-docs/snippets/openai-model.md" >}}`, not `openai/{{< reuse "agw-docs/snippets/openai-model.md" >}}`.

   ```json
   {"model":"{{< reuse "agw-docs/snippets/openai-model.md" >}}","usage":{"prompt_tokens":3,"completion_tokens":4,"total_tokens":7},"choices":[{"message":{"content":"Hello from the mock LLM","role":"assistant"},"finish_reason":"stop","index":0}],"object":"chat.completion"}
   ```

## Authenticate to the provider

Real providers require credentials. Use `spec.policies.auth` to read them from a Kubernetes Secret.

1. Create a Secret that holds the provider API key. By default, agentgateway reads the `Authorization` key.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: v1
   kind: Secret
   metadata:
     name: openai-secret
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   type: Opaque
   stringData:
     Authorization: $OPENAI_API_KEY
   EOF
   ```

2. Create a model that references the Secret.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
   metadata:
     name: {{< reuse "agw-docs/snippets/openai-model.md" >}}
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
       sectionName: http
     provider: OpenAI
     policies:
       auth:
         secretRef:
           name: openai-secret
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}} For more information, see the [API docs]({{< link-hextra path="/reference/api/#agentgatewaymodelspec" >}}).

   | Field | Value | Description |
   |-------|-------|-------------|
   | `secretRef` | `openai-secret` | The Secret to read the credential from. Set `secretRef.key` to read a key other than `Authorization`. |

   Agentgateway writes the credential to the `Authorization` header with a `Bearer ` prefix. Use `policies.auth.location` to write it somewhere else, such as a custom header or query parameter.

## Verify model discovery

Every public model on a listener appears in the OpenAI-compatible discovery endpoint. The endpoint requires no configuration.

Each entry includes the OpenAI model object fields `id`, `object`, `created`, and `owned_by`. When the model catalog has metadata for a model, the entry also includes the following fields, and `created` is set to the model's release date from the catalog. Fields that the catalog does not record are left out.

- `name`: The display name.
- `context_window`, `context_length`, `max_input_tokens`, `max_tokens`, and `max_output_tokens`: The token limits.
- `reasoning.supported_efforts`: The supported reasoning effort values.
- `pricing`: The per-token prices from the model catalog. Prices are decimal strings in USD per token, and can include `prompt`, `completion`, `input_cache_read`, `input_cache_write`, `input_cache_write_1h`, `internal_reasoning`, `audio`, and `audio_output`.
- `architecture.input_modalities` and `architecture.output_modalities`: The accepted input and output types, such as `text`, `image`, and `file`.
- `capabilities`: Whether the model supports `reasoning`, `structured_outputs`, `tools`, and `temperature`.
- `supported_parameters`: The request parameters that the model accepts, derived from its limits and capabilities.

Agentgateway looks up catalog metadata by provider and model name. It uses the upstream model when the model overrides it, and otherwise the model name that the client sends. An Azure deployment name that differs from the catalog ID, such as `agw-openai`, gets no metadata. To get metadata, name the deployment after the catalog ID, such as `gpt-4o`. If the model does not override the upstream model, you can also add a `model` transformation that maps the catalog ID to the deployment name. This works only for a transformation that adds or strips a fixed prefix or suffix, such as `"prod-" + llmRequest.model` for a `prod-gpt-4o` deployment. Agentgateway cannot reverse any other expression, such as a conditional or a fixed name like `agw-openai`, so the model gets no metadata. In either case, you can instead add an `azure` entry for the deployment name, with the metadata fields that you want, such as `limits`, to your own [model catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}).

Each entry also lists `preferred_endpoints`. This field holds the client endpoint paths that the gateway parses for the model, such as `/chat/completions`, `/responses`, or `/embeddings`. For most providers, the list holds the chat paths that the provider supports by default. For a `custom` provider, the list also includes the other paths in its `formats`. If the model's catalog entry sets [`endpoints`]({{< link-hextra path="/documentation/llm/cost-controls/costs/#catalog-endpoints" >}}), that list replaces the default, limited to the paths that the provider can serve. For Bedrock models, the chat paths are listed only if the catalog entry records output `modalities`. A wildcard that stays unexpanded lists no endpoints.

To return only the first listed models, add the `limit` query parameter. To look up one model by ID, send a request to `/v1/models/<model-id>` or `/models/<model-id>`.

```sh
curl -s http://$INGRESS_GW_ADDRESS/v1/models
```

Example output:

```json
{
  "data": [
    {"id": "gpt-4", "object": "model", "created": 1785166485, "owned_by": "openai", "preferred_endpoints": ["/chat/completions", "/responses"]},
    {
      "id": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
      "object": "model",
      "created": 1773705600,
      "owned_by": "openai",
      "name": "GPT-5.4 nano",
      "context_window": 400000,
      "context_length": 400000,
      "max_input_tokens": 272000,
      "max_tokens": 128000,
      "max_output_tokens": 128000,
      "reasoning": {"supported_efforts": ["none", "low", "medium", "high", "xhigh"]},
      "pricing": {"prompt": "0.0000002", "completion": "0.00000125", "input_cache_read": "0.00000002"},
      "architecture": {"input_modalities": ["text", "image"], "output_modalities": ["text"]},
      "capabilities": {"reasoning": true, "structured_outputs": true, "tools": true, "temperature": true},
      "supported_parameters": ["max_tokens", "reasoning", "reasoning_effort", "response_format", "structured_outputs", "temperature", "tool_choice", "tools"],
      "preferred_endpoints": ["/chat/completions", "/responses"]
    },
    {"id": "openai/gpt-4.1", "object": "model", "created": 1744588800, "owned_by": "openai", "name": "GPT-4.1", ..., "preferred_endpoints": ["/chat/completions", "/responses"]},
    {"id": "openai/text-embedding-3-small", "object": "model", "created": 1706140800, "owned_by": "openai", "name": "text-embedding-3-small", ..., "preferred_endpoints": ["/embeddings"]},
    ...
  ],
  "object": "list"
}
```

The built-in catalog has no metadata for `gpt-4`, so that entry has only the four OpenAI fields and `preferred_endpoints`, and `created` is the time that the model was configured.

Wildcard models expand to matching IDs from the [model catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}) for their `provider`. For example, `openai/*` expands to IDs such as `openai/gpt-4o`. The catalog combines the built-in catalog with any catalogs that you configure. The discovery response uses catalog metadata for the extra fields.

- **Model transformations**: Agentgateway reverses transformations that strip or add a fixed string, such as `stripPrefix("openai/")`. The list then uses the model names that clients send.
- **Unexpanded patterns**: Agentgateway lists the pattern itself if the provider has no catalog entries. It also keeps the pattern if the model overrides the upstream model or uses a transformation that cannot be reversed.
- **Endpoint metadata**: The `endpoints` field of a catalog entry replaces the default `preferred_endpoints` list with the paths that the model serves. It can narrow the chat paths or add other paths. For example, the built-in catalog lists only `/embeddings` for `text-embedding-3-small`.
- **Custom providers**: To expand a wildcard, set `custom.providerOverride` to a catalog provider name, such as `openai`.
- **Internal models**: Models with `visibility: Internal` do not appear in the list.

## Troubleshooting

### Requests return `model_not_found`

**What's happening:**

Every request fails with the following error, even for a model you created.

```json
{"error":{"message":"Model not found","type":"invalid_request_error","code":"model_not_found"}}
```

**Why it's happening:**

The model did not attach to the listener, or it is not reachable by clients. Common causes include the following.

- The listener does not allow the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` route kind.
- The `parentRefs` field does not match the Gateway name or `sectionName`.
- The model is in a different namespace than the Gateway, and the listener restricts `allowedRoutes.namespaces`.
- The model sets `visibility: Internal`, so clients cannot request it directly.

**How to fix it:**

1. Check whether the parent accepted the model. An unaccepted model reports `Accepted: False` in `status.parents`.

   ```sh
   kubectl get {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} gpt-4 -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o yaml
   ```

   If the listener does not allow the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` route kind, the reason is `NotAllowedByListeners`. The message names the rejecting Gateway, the listener, and the allowed route kinds. For example, a listener named `http` on the `http-only` Gateway in the `default` namespace that allows only `HTTPRoute` reports the following message.

   ```text
   kind {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} is not allowed by Gateway default/http-only listener "http" (allowed kinds: HTTPRoute)
   ```

2. Check how many routes attached to the listener. This count includes every `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` that attached, whether public or internal.

   ```sh
   kubectl get gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.status.listeners[0].attachedRoutes}'
   ```

3. List the models that clients can reach. If a model is missing here but the `attachedRoutes` count includes it, the model is `Internal`.

   ```sh
   curl -s http://$INGRESS_GW_ADDRESS/v1/models
   ```

### Cleanup

> [!NOTE]
> Remove the resources you created in this guide only if you do not plan to continue to [Route across models with virtual models]({{< link-hextra path="/documentation/llm/models/virtual/" >}}).

```sh
kubectl delete {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} gpt-4 openai-models {{< reuse "agw-docs/snippets/openai-model.md" >}} -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret openai-secret -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```

To stop the listener from serving LLM traffic, remove the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` entry from `allowedRoutes.kinds`. Do not delete the `agentgateway-proxy` Gateway, because other guides use it.
