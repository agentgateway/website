---
title: About models
weight: 10
description: Learn how the AgentgatewayModel API provides a model-centric way to serve LLMs in Kubernetes.
---

{{% upstream %}}

> [!WARNING]
> The `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` API is a `v1alpha1` API, so it is subject to change in a future release.

{{% /upstream %}}

## About

Clients talk to an LLM gateway in terms of models. They send a request with `"model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}"` in the body and expect the gateway to figure out the rest.

Historically in Kubernetes, you assembled that experience yourself from a listener, an `HTTPRoute` that matched on the request body, an {{< reuse "agw-docs/snippets/backend.md" >}} for each provider, and an {{< reuse "agw-docs/snippets/policy.md" >}} for the AI behavior. Every LLM deployment needed the same scaffolding, and that scaffolding stayed visible in your configuration.

The `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` API removes the scaffolding. Each resource declares one client-facing model and attaches to a parent, such as a Gateway listener. Agentgateway derives the routing, so you configure only what is specific to your setup.

Every model that attaches to the same parent is aggregated into a single model table, called a *model router*. From that table, agentgateway serves the following behavior.

- Model extraction from the request body.
- The standard LLM API paths, such as `/v1/chat/completions`, `/v1/decisions`, `/v1/systemone`, `/v1/audio/transcriptions`, `/v1/audio/translations`, and `/v1/audio/speech`. Transcription and translation requests record the audio duration and cost. For more information, see [Audio models]({{< link-hextra path="/integrations/llm/providers/audio/#usage-and-cost" >}}).
- Provider-specific paths that include a model, such as Vertex AI `:rawPredict` paths. The path model selects the model configuration and the request sent upstream, even if the request body also has a `model` field.
- Gemini and Vertex AI Interactions API requests on `/{version}/interactions` and `/{version}/projects/{project}/locations/{location}/interactions`. These requests use the `Detect` route type. The request and the response pass through without format conversion, and the model and token usage are read from them when present. For more information, see [Gemini]({{< link-hextra path="/documentation/llm/api-types/gemini/#interactions" >}}).
- Claude token-count requests on Vertex AI at `/{version}/projects/{project}/locations/{location}/publishers/anthropic/models/count-tokens:rawPredict`. The request body supplies the model.
- Model discovery on `/v1/models`.
- Per-model provider routing.
- OpenAI-compatible error responses for unknown models.
- Response usage fields use the API format that the client called. Messages responses use Anthropic usage conventions. Chat Completions and Responses replies use OpenAI usage conventions.

The parent that you choose decides which model router a model joins, and where that router is served. For more information, see [Parent types](#parent-types).

### Model-centric vs. route-centric configuration

Both approaches are supported. For new configurations, use the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` API where it fits your use case. The `spec.ai` field of the {{< reuse "agw-docs/snippets/backend.md" >}} resource is discouraged for new configurations, but existing resources continue to work. Use this table to choose.

| Question | Answer | Recommendation |
|----------|--------|----------------|
| Are you exposing LLM models to clients through the standard OpenAI-compatible paths? | Yes | `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` |
| Do you want `/v1/models` discovery without configuring it? | Yes | `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` |
| Do you want to serve LLM paths under a path prefix, such as `/tenant-a/v1/chat/completions`? | Yes | `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` on an [`HTTPRoute` parent](#path-scoped-models-on-an-httproute) |
| Do you need to route on methods, query parameters, or headers? | Yes | {{< reuse "agw-docs/snippets/backend.md" >}} and `HTTPRoute` |
| Do you need to attach an {{< reuse "agw-docs/snippets/policy.md" >}} to an individual model? | Yes | {{< reuse "agw-docs/snippets/backend.md" >}} and `HTTPRoute` |
| Do you need to route to non-LLM backends on the same listener? | Either | Both can share one listener |

> [!NOTE]
> An {{< reuse "agw-docs/snippets/policy.md" >}} cannot target an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}`. Policies that you attach to the Gateway apply to every model on that listener. To scope a policy to a smaller set of models, you have three options: the inline `spec.policies` field on the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` for one model, an {{< reuse "agw-docs/snippets/policy.md" >}} that targets an [`HTTPRoute` rule](#path-scoped-models-on-an-httproute) for a group of models, or the {{< reuse "agw-docs/snippets/backend.md" >}} and `HTTPRoute` approach. For the policies that the inline field supports, see [Model policies](#model-policies).

## Parent types

Each `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` lists one or more parents in `spec.parentRefs`. The parent kind decides which model router the model joins, and which paths serve that router.

| Parent kind | Model router | Paths |
|-------------|--------------|-------|
| `Gateway` | The listener's default router, shared by every model that attaches to the same listener. | The standard LLM paths at the listener root, such as `/v1/chat/completions`, `/v1/decisions`, and `/v1/models`. |
| `ListenerSet` | The same as a `Gateway` parent, for a listener that a `ListenerSet` contributes. | The standard LLM paths at the listener root. |
| `HTTPRoute` | A separate router for the referenced route rule, with its own model table. | The standard LLM paths under the rule's path prefix, such as `/tenant-a/v1/chat/completions`. |

A `Gateway` parent is the default choice. Use an `HTTPRoute` parent when one listener needs more than one independent set of models, or when a group of models needs its own policies. For more information, see [Path-scoped models on an HTTPRoute](#path-scoped-models-on-an-httproute).

Models on different routers are isolated from each other. A request to one router's paths can select only the models on that router, and `/v1/models` on that router lists only those models.

How a router matches paths depends on its parent.

* **Listener root** (`Gateway` or `ListenerSet` parent): The router serves only the standard LLM paths, and each path must match exactly. A request to another path, such as `/other/v1/messages` or `/v1/messages/extra`, does not reach the router, and returns a `404` error unless another route on the listener matches it.
* **`HTTPRoute` parent**: The router receives every request under the rule's `PathPrefix`. A request under the prefix that is not a standard LLM path, such as `/tenant-a/v1/messages/extra`, is not rejected. Agentgateway still selects the model from the request body, but forwards the request to the provider as passthrough, without format conversion.

To serve the standard LLM paths under a prefix, attach the models to an `HTTPRoute` parent.

## Listener opt-in

A listener serves LLM traffic only when it explicitly allows the route kinds that its models attach through, in `allowedRoutes.kinds`. Allow the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` kind for models that attach directly to the listener, and the `HTTPRoute` kind for models that attach through a route.

The following example allows models to attach directly to the listener.

```yaml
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
      # Enables the listener's built-in LLM paths
      kinds:
      - group: {{< reuse "agw-docs/snippets/group.md" >}}
        kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
```

Adding the route kind turns on the listener's built-in LLM paths. At first the listener has zero models, so every request returns a `model_not_found` error. Models become available as they attach.

A listener can allow both `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` and `HTTPRoute`, so LLM endpoints and ordinary HTTP routes coexist on the same port. When you set `allowedRoutes.kinds`, the listener accepts only the kinds that you list, so include every kind that you need. Models that attach through an `HTTPRoute` parent need only the `HTTPRoute` kind, because the route is what attaches to the listener.

```yaml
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
      - group: {{< reuse "agw-docs/snippets/group.md" >}}
        kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
      - group: gateway.networking.k8s.io
        kind: HTTPRoute
```

## Path-scoped models on an HTTPRoute

A Gateway parent gives a listener one model router at the listener root. That setup is enough for a single set of models, but not when one listener must serve several independent sets. To create additional routers on the same listener, declare each one with an HTTPRoute and attach models to the route instead of the Gateway. If the route attaches to more than one listener, each listener serves the route's model router.

Use an `HTTPRoute` parent for the following cases.

- Serve the LLM paths under a path prefix, such as `/tenant-a/v1/chat/completions`.
- Give one listener several model tables, so that `/v1/models` returns a different list per path.
- Apply an {{< reuse "agw-docs/snippets/policy.md" >}} to a group of models rather than to one model or to the whole listener.

### Route requirements

An `HTTPRoute` is a valid parent for an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` only when it meets the following requirements. A route that does not opt in with an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` backend stays an ordinary route, and a route that opts in but breaks one of the other requirements is rejected.

| Requirement | Detail |
|-------------|--------|
| Parent kind is `HTTPRoute` | Set `kind: HTTPRoute` and `group: gateway.networking.k8s.io` in the model's `spec.parentRefs` entry. |
| The route is in the model's namespace | Cross-namespace references from a model to a route are not supported. |
| One rule is selected | Set `sectionName` on the model's `parentRefs` entry to the `name` of the route rule. You can omit `sectionName` only when the route has exactly one rule. |
| The rule has exactly one `backendRef` | The `backendRef` must set `group: agentgateway.dev`, `kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}`, and `name: "*"`. This backend is what opts the rule in as a model router. A rule cannot mix it with other backends. |
| The `backendRef` sets no port, weight other than 1, or filters | Omit `port`. Omit `weight`, or set it to `1`. Omit `filters`. If you set `namespace`, it must be the route's own namespace. |
| Path matches use `PathPrefix` | An `Exact` or `RegularExpression` path match is rejected, because the router serves a set of paths under the prefix. A rule can have several matches as long as every path match uses `PathPrefix`. |
| No `URLRewrite` or `RequestRedirect` filter on the rule | Agentgateway rewrites the prefix itself so that the provider receives the standard LLM path. Other rule-level filters, such as `RequestHeaderModifier`, and rule-level `timeouts` and `retry` are supported. |

Requirements are checked per model and per parent reference. When a parent reference fails a requirement, the model reports `Accepted: False` with the reason in the condition message. Parent references that select different route rules with `sectionName` report separate conditions, even when they name the same HTTPRoute. To check, run `kubectl get {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} <name> -n <namespace> -o yaml` and read `status.parents`.

### Example

The following `HTTPRoute` declares a model router under `/tenant-a`, and the model attaches to that route's `models` rule. The {{< reuse "agw-docs/snippets/policy.md" >}} targets the same rule, so it applies to every model on that router and to nothing else on the listener.

The listener that the route attaches to must allow the `HTTPRoute` kind, as shown in [Listener opt-in](#listener-opt-in).

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: tenant-a-models
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  parentRefs:
  - name: agentgateway-proxy
    sectionName: http
  rules:
  # Name the rule so that models and policies can select it
  - name: models
    matches:
    - path:
        type: PathPrefix
        value: /tenant-a
    # The wildcard model backend is what turns this rule into a model router
    backendRefs:
    - group: {{< reuse "agw-docs/snippets/group.md" >}}
      kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
      name: "*"
---
apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
metadata:
  name: {{< reuse "agw-docs/snippets/openai-model.md" >}}
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  parentRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: tenant-a-models
    sectionName: models
  provider: OpenAI
  policies:
    auth:
      secretRef:
        name: openai-secret
---
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: tenant-a-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: tenant-a-models
    sectionName: models
  traffic:
    basicAuthentication:
      secretRef:
        name: tenant-a-users
```

With this configuration, clients reach the router under the route's prefix.

- `GET /tenant-a/v1/models` lists `{{< reuse "agw-docs/snippets/openai-model.md" >}}` and no other models.
- `POST /tenant-a/v1/chat/completions` with `"model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}"` serves the request.
- Both paths require the basic authentication credentials that the policy sets.

Agentgateway strips the `/tenant-a` prefix before it forwards the request, so the provider receives the standard `/v1/chat/completions` path.

### Router scoping constraints

- **A virtual model and the concrete models it selects must share one router.** A `weighted`, `conditional`, or `callout` virtual model resolves its targets by model name inside its own router's table. Attach the virtual model and its targets to the same parent. Otherwise, the request fails with a `404` error and the `virtual_model_target_not_found` code. For a `callout` virtual model, the request counts as a failed callout instead. The virtual model still reports `Accepted: True`, so the model status does not show this problem.
- **A root-path model route cannot share a listener with directly attached models.** If a model-serving rule matches `/`, has no matches at all, or has a match with no path, then no `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` can attach directly to the same listener through a `Gateway` parent. Both would claim the same paths, so the model on the route is rejected with a conflict message. Give the route a distinct prefix, or move the directly attached models onto routes.
- **The rule name is part of the router identity.** Renaming a route rule moves its models to a new router. If you omit the rule name, the rule's index in the list identifies the router instead, so reordering rules has the same effect.

## Concrete and virtual models

Every model is an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` resource. A model either names a particular language model the provider that serves it ("concrete" model), or routes across other models ("virtual" model). The two fields are mutually exclusive.

| Kind | Sets | Role |
|------|------|------|
| [Concrete model](#concrete-models) | `spec.provider` | A particular model from an LLM provider that serves as the destination. The provider that is named in the spec serves the request. |
| [Virtual model](#virtual-models) | `spec.virtualModel` | A client-facing name that resolves to a concrete model at request time. It has no provider of its own. |

The following diagram shows a client requesting the `balanced` virtual model, which splits traffic 80/20 across two internal concrete models. Each concrete model forwards to its provider.

```mermaid
flowchart LR
  C[Client requests 'balanced'] --> V["Virtual model: balanced<br/>(weighted 80/20)"]
  V -->|80| F["Concrete model: fast<br/>Internal"]
  V -->|20| P["Concrete model: premium<br/>Internal"]
  F --> FP[Provider]
  P --> PP[Provider]
  style V fill:#7734be,color:#fff
```

> [!NOTE]
> Publishing a friendly name is not what makes a model virtual. A concrete model can publish any client-facing name and rewrite it for the provider with a `model` transformation, which is [aliasing](#model-aliasing). That model is still concrete, because a single provider serves it. A model is virtual only when it routes across several other models.

## Concrete models

A model that names its provider is a concrete model. It is an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` that sets `spec.provider`, so the gateway knows which provider serves the request.

The following example shows the pieces that a concrete model configures. Only `parentRefs` and `provider` are required.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
metadata:
  name: {{< reuse "agw-docs/snippets/openai-model.md" >}}
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  # The parent that serves this model, here a Gateway listener
  parentRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
    sectionName: http
  # The model name that clients request; defaults to metadata.name
  match:
    model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
  # Whether clients can request this model directly
  visibility: Public
  # The provider that serves this model
  provider: OpenAI
  # Optional: override the provider address and base path
  baseURL: https://api.openai.com/v1
  # Optional: policies that apply to this model only
  policies:
    auth:
      secretRef:
        name: openai-secret
```

{{% reuse "agw-docs/snippets/review-table.md" %}}

| Field | Description |
|-------|-------------|
| [`parentRefs`](#parent-types) | The parents that serve this model. A `Gateway` or `ListenerSet` parent attaches the model to that parent's listeners, and `sectionName` selects one listener. An `HTTPRoute` parent attaches the model to one rule on that route, and `sectionName` selects the rule. |
| [`match.model`](#model-matching) | The model name that selects this resource in a client request. Defaults to `metadata.name`. |
| [`visibility`](#visibility) | Whether clients can request the model directly. Defaults to `Public`. |
| [`provider`](#providers) | The provider that serves the model, such as `OpenAI`. |
| [`baseURL`](#providers) | Overrides the provider address and base path prefix. The path in the URL is the base path that provider endpoint paths are appended to, so include the path that the provider serves its API under. |
| [`policies`](#model-policies) | Credentials, authorization, transformations, and other settings that apply to this model only. |

### Model matching

Use `spec.match.model` to control which model name in a request selects this resource. When you omit `spec.match`, the model matches `metadata.name` exactly.

For example, a model named `{{< reuse "agw-docs/snippets/openai-model.md" >}}` with no `spec.match` serves requests that send `"model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}"` in the body. To publish a different name, set `spec.match.model` explicitly.

A match must use one of the following forms. Wildcards in any other position are rejected.

| Form | Example | Matches |
|------|---------|---------|
| Exact | `{{< reuse "agw-docs/snippets/openai-model.md" >}}` | Only `{{< reuse "agw-docs/snippets/openai-model.md" >}}`. |
| Suffix wildcard | `openai/*` | Any model name that starts with `openai/`. |
| Prefix wildcard | `*-latest` | Any model name that ends with `-latest`. |
| Catch-all | `*` | Any model name. |

When multiple concrete models match one request, the model router uses the most specific match. For example, `openai/gpt-5.5` takes precedence over `openai/*`. The `openai/*` match takes precedence over `*`.

A wildcard model usually pairs with a `model` transformation, because the provider expects its own model name rather than the client-facing one. For an example, see [Serve a model]({{< link-hextra path="/documentation/llm/models/serve/" >}}).

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}

### Model aliasing

A model resource is an alias by construction. The name that clients request is `metadata.name` or `match.model`, and the name that the provider receives comes from a `model` transformation. To publish `fast` as an alias for `{{< reuse "agw-docs/snippets/openai-model.md" >}}`, create a model named `fast` that rewrites the field.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
metadata:
  name: fast
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  parentRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
    sectionName: http
  provider: OpenAI
  policies:
    transformations:
    - field: model
      expression: '"{{< reuse "agw-docs/snippets/openai-model.md" >}}"'
```

Each alias is a separate resource, so it can carry its own credentials, authorization rules, and guardrails. For the {{< reuse "agw-docs/snippets/backend.md" >}} equivalent, see [Model aliasing]({{< link-hextra path="/documentation/llm/alias/" >}}).

### Visibility

Use `spec.visibility` to control whether clients can request a model directly.

| Value | Behavior |
|-------|----------|
| `Public` (default) | Clients can request the model directly, and it appears in `/v1/models`. |
| `Internal` | Only virtual models can select the model. Direct requests return `model_not_found`, and the model is excluded from `/v1/models`. |

Set `Internal` on concrete models that exist only as virtual model targets.

### Model policies

Concrete models accept an inline `spec.policies` block that supports the following policies. Each policy applies only to the model that declares it.

| Policy | Purpose |
|--------|---------|
| `auth` | Credentials for authenticating to the provider. |
| `authorization` | Rules that clients must satisfy to use the model. If access is denied, the gateway returns HTTP `403` (`model_authorization_denied`) without trying broader matches such as `*`. |
| `transformations` | CEL transformations on fields in the provider request body. When the client sends the model in the URL path, such as in a native Bedrock, Vertex AI, or Gemini request, a transformation that changes `model` rewrites the model ID in the path instead. |
| `promptGuard` | Guardrails on requests and responses. Guardrails run only on some route types. For example, they do not run on Gemini and Vertex AI Interactions API requests. For the route types that run guardrails, see [Supported route types]({{< link-hextra path="/documentation/llm/guardrails/overview/#route-types" >}}). |
| `health` | What counts as an unhealthy response, and when to evict. |
| `tls` | TLS settings for connections to the provider. |
| `tunnel` | Proxy tunnel used to reach the provider. |
| `headers` | Request and response header changes. |

Setting `spec.policies`, such as `transformations`, does not change which API formats the model serves. Requests to `/v1/messages`, `/v1/responses`, and the other standard serving paths keep their format.

Virtual models cannot set `spec.policies`, because a virtual model has no provider of its own to authenticate to, transform for, or health check. Configure these policies on the concrete models that the virtual model targets.

{{< reuse "agw-docs/snippets/model-policies-extra.md" >}}

### Providers

Set `spec.provider` to one of the supported provider names, such as `OpenAI`. For a full list of providers, see the [model provider API docs]({{< link-hextra path="/reference/api/#modelprovider" >}}).

Some providers require a matching settings field.

- `Azure` requires `spec.azure`.
- `VertexAI` requires `spec.vertexai`.
- `Bedrock` requires `spec.bedrock`.
- `Custom` requires `spec.custom`.
- `Databricks` requires `spec.databricks.workspace`.
- `Ollama` requires `spec.baseURL`.
- `WorkersAI` requires `spec.baseURL`.

For examples, see [Databricks]({{< link-hextra path="/integrations/llm/providers/databricks/" >}}) and [Cloudflare Workers AI]({{< link-hextra path="/integrations/llm/providers/workersai/" >}}).

Use `spec.custom.backendRef` to serve a model from a Kubernetes backend, such as an `InferencePool`.

Use `spec.baseURL` to override the provider address and base path prefix. It must be an absolute `http` or `https` URL with a host, and it cannot target localhost, loopback, or link-local addresses. Query parameters, fragments, and user info are not supported.

The path in the URL is the base path for the upstream request, and the endpoint path for each route is appended to it. A URL with no path has a base path of `/`, so include the path that the provider serves its API under.

| `spec.baseURL` | Base path | Completions request goes to |
| --- | --- | --- |
| `https://api.openai.com/v1` | `/v1` | `https://api.openai.com/v1/chat/completions` |
| `https://api.openai.com` | `/` | `https://api.openai.com/chat/completions` |

The OpenAI provider serves its API under `/v1`, so a `spec.baseURL` of `https://api.openai.com` results in requests to a path that the provider does not serve. You can omit `spec.baseURL` to use the default address and base path of `https://api.openai.com/v1`, or set it to `https://api.openai.com/v1`.

Ollama also serves its OpenAI-compatible API under `/v1`. Add `/v1` to the in-cluster address, such as `http://ollama.default.svc.cluster.local:11434/v1`.

A `Custom` provider behaves differently. When you set `spec.custom.formats[].path`, that path is sent as written. Any base path from `spec.baseURL` is not added to the path.

## Virtual models

A model that routes across other models is a virtual model. It is an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` that sets `spec.virtualModel` instead of `spec.provider`, so it has no provider of its own. It publishes one client-facing name and selects another model to serve each request.

The following example splits traffic across two concrete models by weight.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
metadata:
  name: balanced
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  # The Gateway listener that serves this model
  parentRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
    sectionName: http
  # Routing strategy across other {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} resources
  virtualModel:
    weighted:
      targets:
      - modelRef:
          name: internal-fast
        weight: 80
      - modelRef:
          name: internal-premium
        weight: 20
```

### Routing strategies

Each virtual model uses exactly one strategy.

| Strategy | Selects a target by | Use it for |
|----------|---------------------|------------|
| `weighted` | Relative weight. | Traffic splitting, canary rollouts, and A/B tests. |
| `failover` | Priority group, then health and latency. | Resiliency when a provider degrades. |
| `conditional` | The first CEL expression that evaluates to `true`. | Tiering by header, body, or other request context. |
| `callout` | The model name returned by an HTTP service. | Centralized routing logic, tenant-aware model selection, and sticky routing decisions. |

For examples of each strategy, see [Virtual models]({{< link-hextra path="/documentation/llm/models/virtual/" >}}).

### Constraints

- Model targets must be `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` resources in the same namespace. Cross-namespace model references are not supported.
- Weighted, conditional, and callout virtual models can target other virtual models. Failover targets must be concrete provider models.
- Virtual models must be `Public`. A nested virtual model is a target and must be `Public` too, so clients can also request it directly.
- Nesting is limited to 4 levels. Past that limit, requests fail with a `404` response and the `virtual_model_not_resolved` error code. Kubernetes does not check for cycles when you apply the models, so this limit is the only guard.
- Virtual models cannot set `spec.policies`. Configure policies on the concrete target models instead.

## Model resolution order {#agentgatewaymodel-resolution}

The model value is resolved before provider-specific routing, request conversion, token-count behavior, and response conversion. First, the request model selects an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} from `spec.match.model`. For requests whose provider path includes a model, such as Vertex AI `:rawPredict`, the path value is the request model even when the body has a `model` field. A virtual model can then select a concrete target model, and `spec.policies.transformations` on the concrete model can rewrite the `model` field. On a `Detect` route with a JSON request body, the resolved model replaces the client model before transformations run. Transformations can still change `model`. When the client sends the model in the URL path, such as in a native Bedrock, Vertex AI, or Gemini request, the transformation rewrites the model ID in the path. For a Claude token-count request on Vertex AI, the model comes from the request body, not from the `count-tokens:rawPredict` path. The final resolved model is used for provider-specific behavior, such as Azure Foundry Claude routing, Bedrock endpoint selection, and Vertex Gemini path selection.

The following diagram shows how the request model resolves to the model that the provider receives.

```mermaid
flowchart LR
  R["Request sets model"] --> M["Match spec.match.model"]
  M -->|Virtual model| S["Select a target and<br/>rewrite model"]
  M -->|Concrete model| T["Apply model<br/>transformations"]
  S --> T
  T --> P["Provider receives<br/>the resolved model"]
  style P fill:#7734be,color:#fff
```

The request must include `model`, because the model router uses it to select an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}. A request without `model` fails with a `400` and the `missing_model` error code before any transformation runs.

## Verify that a model attached

Each `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` reports one entry in `status.parents` per parent reference, with an `Accepted` condition for the attachment and a `ResolvedRefs` condition for the references in the spec, such as virtual model targets and Secrets. Parent status includes the selected `sectionName` or `port`, so one rejected parent reference does not hide another accepted reference to the same parent resource.

```sh
kubectl get {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} {{< reuse "agw-docs/snippets/openai-model.md" >}} -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o yaml
```

`Accepted: False` means the parent did not accept the model, and the condition message states why. For an `HTTPRoute` parent, the message names the requirement that the route or the rule broke. For more information, see [Route requirements](#route-requirements).

You can also confirm attachment from the data plane by listing the models on the router's `/v1/models` path, or by reading the `attachedRoutes` count on the Gateway listener.

## Known limitations

- The API is `v1alpha1` and is subject to change in a future release.
- An {{< reuse "agw-docs/snippets/policy.md" >}} cannot target an `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` directly. To scope a policy to a group of models, target the `HTTPRoute` rule that the models attach to. For more information, see [Path-scoped models on an HTTPRoute](#path-scoped-models-on-an-httproute).
