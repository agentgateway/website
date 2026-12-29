---
title: Custom webhooks
weight: 50
description: Integrate custom webhook servers to configure advanced content safety requirements.  
---

For advanced content safety requirements beyond regex and cloud provider services, you can integrate custom webhook servers. This allows you to use specialized ML models, proprietary detection logic, or integrate with existing security tools.

### Use cases for custom webhooks

- Named Entity Recognition (NER) for detecting person names, organizations, locations
- Industry-specific compliance rules (HIPAA, PCI-DSS, GDPR)
- Integration with existing DLP or security tools
- Custom ML models for domain-specific content detection
- Multi-step validation workflows
- Advanced contextual analysis

## Configuration

Configure a prompt guard to call your webhook service. You can use the [guardrail API](https://agentgateway.dev/docs/kubernetes/latest/documentation/llm/guardrails/) guide to create your own guardrail webhook in Kubernetes.  

> [!NOTE]
> To run this guard without blocking traffic, set `webhook.action: audit`. The guard records what it detects and forwards the content unchanged. For more information, see [Audit mode](../overview/#audit).

```yaml
cat <<EOF > config.yaml
# yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - webhook:
          target:
            host: content-safety-webhook.example.com:8000
      response:
      - webhook:
          target:
            host: content-safety-webhook.example.com:8000
EOF
```

By default, agentgateway calls `POST /request` and `POST /response` on the webhook target.

## Webhook response actions {#actions}

The webhook returns an `action` object whose fields determine how agentgateway handles the content.

The webhook response must have a 2xx HTTP status. A non-2xx response is a webhook error, even when the body contains an `action` object.

| Action | Fields in the `action` object | Result |
| -- | -- | -- |
| Pass | Empty object or `reason` only. | The content continues unchanged. |
| Mask | `body` and an optional `reason`. `body` contains masked request `messages` or response `choices`. | Agentgateway replaces the content with the masked version. |
| Reject | `status_code`, `body`, and an optional `reason`. | Agentgateway returns the status code and body to the client. |

Extra fields in a pass action, such as a score, cause a webhook error. For mask actions, message fields other than `role` and `content` also cause an error.

For request guards, a mask patches editable text in the original request when the reply returns the same number of messages in the same role order. Tool calls, tool call IDs, images, `name`, and metadata such as `cache_control` stay in the request. If the mask adds a message, drops a message, or changes a message role, the proxy rebuilds the request from the webhook reply. The rebuild removes non-text content that the reply does not include.

Do not return an empty string for a masked message. Some provider APIs reject empty text blocks. If you need to remove a message's text, return a placeholder such as `<removed by guardrail>`.

The webhook receives all text in a message as one string. If a mask changes text split around an image or another non-text part, the proxy keeps the non-text part and writes the full masked text into the last editable text block.

Return extra metadata outside the `action` object, where agentgateway ignores it.

The guard's `failureMode` determines how agentgateway handles webhook errors:

* With the default, `failClosed`, agentgateway rejects the request with a `503` status code and the body `failed to process LLM request`. For a response guard, the body is `failed to process LLM response`.
* With `failureMode: failOpen`, agentgateway forwards the content unchanged.

For a streamed response, `failClosed` ends the stream with an error event that contains `Content blocked by guardrail policy` instead of returning a `503` status code. `failOpen` lets the stream continue.

The agentgateway log explains the error. For example:

```console
warn	llm	failed to call prompt guard webhook: data did not match any variant of untagged enum RequestAction at line 1 column 51
```

### Pass content from a webhook {#pass}

To pass content unchanged, return an empty `action` object (`{"action": {}}`) or include only a `reason` field:

```json
{
  "action": {
    "reason": "No policy violations found."
  }
}
```

### Reject content from a webhook {#reject}

To reject a request or a response, the webhook replies with an `action` object that sets `status_code` and `body`. Agentgateway returns that status code and body to the client instead of the request or response. The guard's `rejection.body` and `rejection.status` settings do not apply to a webhook guard. To replace the body, set `rejection.bodyExpression`. For more information, see [Build the body with CEL]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#body-expression" >}}).

For example, the following webhook reply rejects the content with a `451` status code.

```json
{
  "action": {
    "status_code": 451,
    "body": "Request blocked by content policy.",
    "reason": "Prompt matched a restricted topic."
  }
}
```

| Field | Description |
| -- | -- |
| `action.status_code` | The HTTP status code that agentgateway returns to the client. |
| `action.body` | The response body that agentgateway returns to the client, as a string. Agentgateway does not set a `content-type` header on the rejection response. |
| `action.reason` | Optional. A human-readable explanation of the decision. Agentgateway does not return it to the client, but you can add it to the access logs. |

### Reject a streamed response {#reject-stream}

A response webhook checks a streamed response only when streaming guardrails are enabled. Without `streaming: Enabled`, agentgateway does not call the response webhook for a request that sets `"stream": true`. The streamed response reaches the client unchecked. The request webhook still runs.

The following configuration enables streaming guardrails and sends the response to a webhook on `localhost:8000`.

```yaml
cat <<EOF > config.yaml
# yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      model: gpt-4o-mini
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      streaming: Enabled
      response:
      - webhook:
          target:
            host: localhost:8000
EOF
```

| Field | Description |
| -- | -- |
| `guardrails.streaming` | Set to `Enabled` to run the response guards on streamed responses. The default, `Disabled`, sends a streamed response to the client without calling the response guards. |
| `guardrails.response[].webhook.target` | The webhook that checks the response. |

With streaming enabled, the webhook receives the streamed text in the same request shape as a buffered response.

```json
{"body":{"choices":[{"message":{"role":"assistant","content":"Paris"}}]}}
```

A reject reply ends the stream. Agentgateway cannot return the `status_code` from the webhook reply because the client already received a `200` status code. Instead, agentgateway sends a final error event with the webhook `body` as the message. The stream ends without `data: [DONE]`. The text that the webhook rejected does not reach the client.

```sh
curl -s -N localhost:4000/v1/chat/completions -H 'content-type: application/json' \
  -d '{"model":"gpt-4o-mini","stream":true,"messages":[{"role":"user","content":"What is the capital of France? Answer in one word."}]}'
```

Example output for a webhook that replies with a reject action whose `body` is `Response blocked by content policy.`:

```console
data: {"error":{"type":"guardrail_blocked","code":"guardrail_intervention","message":"Response blocked by content policy."}}
```

A mask reply does not apply to a streamed response. For more information, see [Streaming guardrails]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#streaming-guardrails" >}}).

## Configure webhook backend policies

Connect to a webhook target over TLS by authenticating or by tuning the connection with backend policies in the `target.policies` field. The following policies are supported: `backendTLS`, `backendAuth`, `backendTunnel`, `http` (such as `requestTimeout`), `tcp` (such as `connectTimeout`), `requestHeaderModifier`, `transformations`, and `retry`. To retry failed webhook calls, see [Retry provider calls]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#retry" >}}). For every field, see the [configuration schema]({{< link-hextra path="/reference/configuration/schema/" >}}).

A `host` value that starts with `https://` enables backend TLS with the system trust bundle on port 443, unless the URL sets another port. Set `target.policies.backendTLS` when the webhook target needs a custom trust bundle, mutual TLS, a server name override, or relaxed certificate checks.

```yaml
cat <<EOF > config.yaml
# yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - webhook:
          target:
            host: https://content-safety-webhook.example.com
            policies:
              backendTLS:
                root: ./certs/root-cert.pem
      response:
      - webhook:
          target:
            host: https://content-safety-webhook.example.com
            policies:
              backendTLS:
                root: ./certs/root-cert.pem
EOF
```

| Setting | Description |
| -- | -- |
| `target.host` | The webhook target as `host:port`, or as a URL with an `http://` or `https://` scheme and no path. |
| `target.policies` | Backend policies for the connection to the webhook target. |
| `target.policies.backendTLS` | TLS settings for the webhook connection. With an `https://` host, omit the field to use the system trust bundle. |

## Configure a webhook timeout

Webhook calls use a 10-second timeout by default. To change the timeout for an inline webhook target, set `target.policies.http.requestTimeout`.

```yaml
cat <<EOF > config.yaml
# yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - webhook:
          target:
            host: content-safety-webhook.example.com:8000
            policies:
              http:
                requestTimeout: "35s"
          failureMode: failClosed
      response:
      - webhook:
          target:
            host: content-safety-webhook.example.com:8000
            policies:
              http:
                requestTimeout: "35s"
          failureMode: failClosed
EOF
```

To share one timeout across several guards, you can instead define a named backend that sets `requestTimeout`, then reference that backend from the request and response guards.

```yaml
cat <<EOF > config.yaml
# yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
backends:
- name: content-safety-webhook
  host: content-safety-webhook.example.com:8000
  policies:
    http:
      requestTimeout: "35s"
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - webhook:
          target:
            backend: /content-safety-webhook
          failureMode: failClosed
      response:
      - webhook:
          target:
            backend: /content-safety-webhook
          failureMode: failClosed
EOF
```

Backends are referenced as `<namespace>/<name>`. Backends defined in local configuration have no namespace, so the reference starts with `/`.

The timeout applies separately to each webhook call. Request guards and response guards each receive a separate timeout. A timeout is treated as a webhook failure. By default, `failureMode` is `failClosed`, which rejects the request with a `503` status code, even when `action: audit` is set. Change `failureMode` to `failOpen` to allow the request when the webhook times out or otherwise fails.

> [!NOTE]
> A webhook `host` without an `http://` or `https://` scheme must include a port. With a scheme, the port defaults to 80 for `http://` and 443 for `https://`. The host must also be reachable from the proxy, such as `localhost:8000` for a webhook that runs alongside the proxy.

## DeepKeep

[DeepKeep](https://www.deepkeep.ai/) publishes a webhook adapter that connects agentgateway to its AI Firewall. For the setup steps, see [DeepKeep]({{< link-hextra path="/integrations/llm/guardrails/deepkeep/" >}}).

## Customize the request path and headers

Use the `headers` field to set headers on the outgoing webhook request from [CEL expressions]({{< link-hextra path="/reference/cel/" >}}). Set this field when your webhook service hosts other endpoints and cannot dedicate its root path to the guardrail API, or when you want to forward context such as JWT claims to the webhook.

Keys are either regular header names or the `:path`, `:method`, and `:authority` pseudo-headers. Setting `:path` overrides the default `/request` or `/response` path.

Expressions are evaluated against the original client request, not against the webhook request, so `request.*`, `jwt.*`, and `llmRequest.*` all refer to the request that the client sent to the gateway. Response webhook header expressions can also read request-side LLM fields. Use `llm.requestModel` to send the current model name. Use `llm.originalModel` to send the model that the client requested before rewrites. The `llmRequest.*` variables are available only on request-phase webhooks.

```yaml
cat <<EOF > config.yaml
# yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - webhook:
          target:
            host: content-safety-webhook.example.com:8000
          headers:
            ":path": '"/api/guardrails/request"'
            x-user: jwt.sub
            x-tenant: request.headers["x-tenant"]
            x-model: llmRequest.model
EOF
```

| Setting | Description |
| -- | -- |
| `headers` | A map of header names, or the `:path`, `:method`, and `:authority` pseudo-headers, to CEL expressions. Each expression is evaluated against the original client request. |
| `:path` | Replaces the default `/request` or `/response` path that agentgateway sends to the webhook target. Your webhook service must serve the path that you set. The value is a CEL expression, so a literal path is a quoted string within single quotes, such as `'"/api/guardrails/request"'`. |

> [!NOTE]
> An expression that cannot be evaluated, such as `jwt.sub` on a request with no JWT, omits that header instead of failing the request. A `:path` expression that cannot be evaluated leaves the default `/request` or `/response` path in place.
