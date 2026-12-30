---
title: About guardrails
weight: 5
description: Protect LLM requests and responses from sensitive data exposure and harmful content using layered content safety and guardrail controls (PII detection, DLP).
---

Protect LLM requests and responses from sensitive data exposure and harmful content using layered content safety controls.

## About

In agentgateway, you can use guardrails to help prevent sensitive information from reaching LLM providers and block harmful content in both requests and responses. Guardrails broadly cover a range of content safety techniques including personally identifiable information (PII) detection, PII sanitization, data loss prevention, prompt guards, and other guardrail features.

You can layer multiple protection mechanisms to create comprehensive guardrail protection:
- **Regex-based filters**: Fast, deterministic matching for known patterns like credit cards, SSNs, emails, and custom patterns
- **External moderation**: Leverage built-in model moderation endpoints and cloud provider-specific guardrails for advanced content filtering
- **Custom webhooks**: Integrate your own guardrail logic for specialized requirements

## How guardrails works

Agentgateway checks for content safety in the request and response paths. You can configure multiple prompt guards that run in sequence, allowing you to combine different detection methods.

```mermaid
sequenceDiagram
    participant Client
    participant Gateway as Agentgateway
    participant Guard as Guardrail
    participant LLM

    Client->>Gateway: Send prompt
    Gateway->>Guard: 1. Regex check (fast)
    Guard-->>Gateway: Pass/Reject/Mask

    alt Passed Regex
        Gateway->>Guard: 2. External moderation (if configured)
        Guard-->>Gateway: Pass/Reject/Mask

        alt Passed Moderation
            Gateway->>Guard: 3. Custom webhook (if configured)
            Guard-->>Gateway: Pass/Reject/Mask

            alt Passed All Guards
                Gateway->>LLM: Forward sanitized request
                LLM-->>Gateway: Generate response
                Gateway->>Guard: Response guards
                Guard-->>Gateway: Pass/Reject/Mask
                Gateway-->>Client: Return sanitized response
            end
        end
    else Rejected
        Gateway-->>Client: Return rejection message
    end
```

The diagram shows content flowing through multiple guard layers. Each layer can:
- **Pass**: Allow content to proceed to the next layer
- **Reject**: Block the request and return an error message
- **Mask**: Replace sensitive patterns with placeholders and continue
- **Audit**: Record what the guard detected, and let the content continue unchanged

Every action is available on the request path and the response path. A response guard can reject a response as well as mask it. The exception is streamed traffic: the `Mask` action does not apply to a streamed response or to OpenAI Realtime WebSocket traffic.

## Supported route types {#route-types}

Request and response guards run only on route types that carry an LLM conversation. Use this table to check whether your guardrails apply before you route traffic through a route type that skips them, such as embeddings or passthrough traffic.

| Route type | Request and response guards |
| -- | -- |
| `Completions` | Yes |
| `Messages` | Yes |
| `Responses` | Yes |
| `GenerateContent` | Yes |
| `Realtime` | Only when streaming guardrails are enabled. The `Reject` action applies, but `Mask` does not, because WebSocket frames cannot be rewritten. |
| `SystemOne` | No |
| `Embeddings` | No |
| `Rerank` | No |
| `Decisions` | No |
| `AnthropicTokenCount` | No |
| `GeminiCountTokens` | No |
| `Models` | No |
| `Passthrough` | No |
| `Detect` | No. For example, Gemini and Vertex AI Interactions API requests use this route type. |

On the route types that run guards, a streamed response is checked only when streaming guardrails are enabled. For more information, see [Streaming guardrails](#streaming). To configure route types, see [Multiple endpoints]({{< link-hextra path="/integrations/llm/providers/multiple-endpoints/" >}}). For a description of each route type, see the [API reference]({{< link-hextra path="/reference/api/#routetype" >}}).

## Possible actions {#actions}

The values that `action` takes depend on the guard, because a regex guard can mask content and an external guard cannot.

| Guard | `action` values | Default |
| -- | -- | -- |
| `regex` | `Mask`, `Reject`, `Audit` | `Mask` |
| `openAIModeration` | `Reject`, `Audit` | `Reject` |
| `webhook` | `Reject`, `Audit` | `Reject` |
| `bedrockGuardrails` | `Reject`, `Audit` | `Reject` |
| `googleModelArmor` | `Reject`, `Audit` | `Reject` |
| [`azureContentSafety`](../azure-content-safety/) | `Reject`, `Audit` | `Reject` |

## Customize rejection responses

When a guard rejects content, {{< reuse "agw-docs/snippets/agentgateway.md" >}} returns a `403` response by default. Set the following fields in the `response` of a request or response guard to change that response.

| Field | Description |
| -- | -- |
| `response.message` | A fixed response body. |
| `response.bodyExpression` | A CEL expression that builds the response body. For more information, see [Build the body with CEL](#body-expression). You cannot set both `message` and `bodyExpression`. |
| `response.statusCode` | The status code to return instead of `403`. |
| `response.headers` | Headers to add to the response. |

A `webhook` guard sets the status code and body of its own rejections, so it ignores `message` and `statusCode`. To replace the body that a webhook returns, set `bodyExpression`. The status code from the webhook does not change. For more information, see [Custom webhooks]({{< link-hextra path="/documentation/llm/guardrails/webhook/" >}}).

For example, the following request guard returns a JSON `422` response when it detects a credit card number.

```yaml
spec:
  backend:
    ai:
      promptGuard:
        request:
        - regex:
            action: Reject
            builtins:
            - CreditCard
          response:
            message: '{"error":{"message":"Request contains sensitive information."}}'
            statusCode: 422
            headers:
            - name: x-guardrail
              value: regex
            - name: content-type
              value: application/json
```

The `response` settings apply only when the guard rejects content. They do not apply to a guard in `Audit` mode or to a regex guard that masks content.

A rejection response includes no headers unless you set them, including `content-type`. Set `content-type` when the message is JSON. Each `headers` entry is added to the response, so listing the same name twice sends two values. Kubernetes has no option to set or remove a header on a rejection.

### Build the body with CEL {#body-expression}

Use `bodyExpression` to include details about the rejection in the response body. The expression can read the following variables.

* `guardrails[0]`: The guard that rejected the content. The `guard`, `phase`, and `action` fields are always set. The `actionReason` field is set only for `webhook` and `bedrockGuardrails` guards, so check it with `has()` first.
* `llmRequest` and the request attributes, such as `request.headers`.

A string result is returned as is. A map is returned as JSON. If the expression fails, the client gets the original rejection, and the proxy logs a warning.

The following request guard returns the name of the guard and the phase as JSON.

```yaml
spec:
  backend:
    ai:
      promptGuard:
        request:
        - regex:
            action: Reject
            builtins:
            - CreditCard
          response:
            bodyExpression: '{"error": {"message": "Request blocked by guardrail", "guard": guardrails[0].guard, "phase": guardrails[0].phase}}'
            statusCode: 422
            headers:
            - name: content-type
              value: application/json
```

A blocked request returns a `422` response with the following body.

```json
{"error":{"message":"Request blocked by guardrail","guard":"regex","phase":"request"}}
```

## Audit mode {#audit}

By default, a guard enforces the verdict that it reaches. A regex guard masks the content that matches, and an external guard rejects the request that its provider flags. Set `action: Audit` to make a guard observe instead. The guard still runs, and it still records what it detected in metrics and in the structured access log, but the content always passes through unchanged.

Audit mode is how you measure a guard before you enforce it. Start a new guard in audit mode, review what it flags in real traffic, tune the patterns or the provider policy, then change the action to enforce the verdict.

The following policy runs a credit card detector and OpenAI moderation, both in audit mode, so that the gateway logs what each guard finds and then forwards the request.

```yaml
kubectl apply -f - <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: openai-guardrails-audit
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: openai
  backend:
    ai:
      promptGuard:
        request:
        - regex:
            action: Audit
            builtins:
            - CreditCard
        - openAIModeration:
            action: Audit
EOF
```

To record audit results in access logs, add the `guardrails` CEL variable to a frontend access log field. For the field shape and a Gateway-level logging policy, see [Log guardrail results]({{< link-hextra path="/documentation/observability/access-logs/view/#guardrails" >}}).

The proxy also counts guardrail checks in the `agentgateway_guardrail_checks_total` Prometheus counter. The `phase` label is `Request` or `Response`, and the `action` label records the result of the check. An audit guard that finds a match records `action="Audit"`. An audit guard that finds nothing records `action="Allow"`.

> [!NOTE]
> Audit mode changes only whether the gateway acts on the verdict. The guard still calls its provider, so an external guard in audit mode adds the same latency and the same provider cost as an enforcing guard.

## Provider failures

Set `failureMode` to choose what happens when a provider is unreachable or returns an error. The field works on `webhook`, `openAIModeration`, `bedrockGuardrails`, `googleModelArmor`, and `azureContentSafety` guards. The default, `FailClosed`, rejects the request or response. Set `failureMode: FailOpen` to let the content continue unchanged.

A rejection by a guard returns a `403` response by default. A provider failure returns a different response, so that a client can tell a provider failure from a rejection. When a request guard fails closed, the client gets a `503 Service Unavailable` response with the body `failed to process LLM request`. When a response guard fails closed on a response that is not streamed, the client gets a `503` response with the body `failed to process LLM response`. On a streamed response with [streaming guardrails](#streaming) enabled, `failureMode` applies to response guards too. A response guard that fails closed ends the stream with a `guardrail_blocked` error event and the message `Content blocked by guardrail policy`.

A provider error is not a verdict, so `action: Audit` does not change how an error is handled. An audit guard with the default `failureMode` still rejects traffic when the provider call fails.

### Retry provider calls {#retry}

Set `policies.retry` alongside the guard type (`webhook`, `openAIModeration`, `bedrockGuardrails`, `googleModelArmor`, or `azureContentSafety`). The following example retries a webhook call up to twice on a `503` response.

If the call still fails after all retries, the gateway applies `failureMode`.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: guardrail-retry
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: openai
  backend:
    ai:
      promptGuard:
        request:
        - webhook:
            backendRef:
              kind: Service
              name: ai-guardrail-webhook
              port: 8000
          policies:
            retry:
              attempts: 2
              backoff: 100ms
              codes:
              - 503
```

| Field | Description |
| -- | -- |
| `attempts` | Maximum number of retries after the first call. Defaults to `1`. |
| `backoff` | Time to wait between calls. By default, the gateway retries immediately. |
| `codes` | HTTP status codes to retry. Defaults to none. Retries also cover connection failures, DNS errors, and upstream timeouts. |

Each attempt has its own timeout. With a 5-second timeout and 2 retries, the provider calls can take up to 15 seconds plus the delays between attempts. Each route retry starts the guard retries again.

## Guard scope {#scope}

By default, guards inspect the following content:

- **Request guards:** The system prompt, regular user and assistant message text, and tool call results.
- **Response guards:** Regular message text, including plaintext reasoning blocks.

Guards do not scan tool call arguments by default. Sensitive data in those arguments can pass through unmasked.

Set the `scope` field on a request or response guard to choose what the guard reads.

```yaml
spec:
  backend:
    ai:
      promptGuard:
        request:
        - scope:
          - SystemPrompt
          - Messages
          - ToolOutput
          - ToolInput
          regex:
            action: Reject
            builtins:
            - Ssn
        response:
        - scope:
          - Messages
          - ToolInput
          regex:
            action: Reject
            builtins:
            - Email
```

| Value | What the guard reads |
| -- | -- |
| `SystemPrompt` | The system or developer prompt. |
| `Messages` | Regular user and assistant message text, including plaintext reasoning blocks in responses. In Chat Completions requests, this scope also covers `prediction.content`, which holds the predicted output. |
| `ToolInput` | Tool call arguments, which the model usually produces. |
| `ToolOutput` | Tool call results that are fed back to the model, including results from server-side tools. |

> [!WARNING]
> Setting `scope` **replaces** the default. For example, `scope: [ToolInput]` scans only tool call arguments. The guard no longer checks the system prompt, messages, or tool results. To include `ToolInput` alongside the request defaults, list all four values as shown in the previous example.

These rules govern the field:

- **Omit `scope` to keep the default.** The request default is `SystemPrompt`, `Messages`, and `ToolOutput`. The response default is `Messages`. The field takes 1 to 4 values, so an empty list is rejected.
- **Supported guards:** `regex`, `openAIModeration`, `bedrockGuardrails`, `googleModelArmor`, and `azureContentSafety` accept `scope`.
- **Provider calls use only text in scope.** If a request has no text in scope, the guard skips the provider call.
- **Streaming response guards support only message scope.** If `streaming: Enabled` and a response guard sets `scope`, every value must be `Messages`.
- **Encrypted payloads are excluded.** Signed response payloads are scanned, but a `Mask` action that would change signed content rejects the response instead.
- **ToolInput scope changes tool-call telemetry.** When no response guard scans tool input, tool-call telemetry records the provider's original arguments, including calls that cannot be sent to the client after format conversion. When a response guard includes `ToolInput`, telemetry records the client-visible tool calls after the guard runs, so masked values and omitted calls match the response.
- **Masking `ToolInput` can produce invalid JSON.** In APIs that carry tool arguments as opaque JSON, such as chat completions, the whole argument string is treated as one piece of text. A rule that matches across the JSON punctuation rewrites the arguments into something the provider cannot parse. Prefer `ToolOutput`, or write a `ToolInput` pattern that matches only a value.

For a worked example, see [Regex filters]({{< link-hextra path="/documentation/llm/guardrails/regex/#scope" >}}).

### Webhook scope {#webhook-scope}

A webhook always receives the request messages or response choices. You cannot change this content with `scope`. The webhook does not receive `prediction.content`. See [Custom webhooks]({{< link-hextra path="/documentation/llm/guardrails/webhook/" >}}).

- **Request webhook:** Omit `scope` or set exactly `[SystemPrompt, Messages]`.
- **Response webhook:** Omit `scope` or set only `[Messages]`.

Other values are rejected.

## Streaming guardrails {#streaming}

By default, guardrails run only on buffered LLM traffic. When a client sets `"stream": true`, the LLM response is streamed to the client, and response guards do not run at all.

To run guardrails on streamed content, set the `promptGuard.streaming` field to `Enabled`, as shown in the following example.

```yaml
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: openai-prompt-guard
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: openai
  backend:
    ai:
      promptGuard:
        streaming: Enabled
        response:
        - regex:
            builtins:
            - Email
            action: Reject
```

| Value | Description |
| -- | -- |
| `Disabled` | The default. Guardrails run only on buffered LLM traffic. |
| `Enabled` | Guardrails also run on streamed content, including server-sent events (SSE) responses and OpenAI Realtime WebSocket messages. |

> [!WARNING]
> **The `Mask` action does not apply to a streamed response.** {{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} can block a streamed response, but it cannot rewrite content that is already on its way to the client. A response guard that matches content and uses `action: Mask` passes that content through unmodified. The client receives no error, and the proxy records no guardrail event. The same limit applies to every response guard that modifies content, such as a webhook guard that returns a mask action, or AWS Bedrock Guardrails anonymization.
>
> To protect a streamed response, use `action: Reject`. When the guard matches, {{< reuse "agw-docs/snippets/agentgateway.md" >}} ends the stream and sends a `guardrail_blocked` error event to the client.

Request guards do not have this limit. A request is buffered before it reaches the LLM provider, so both `Mask` and `Reject` apply to requests whether or not the client asks for a streamed response.

### Streaming latency {#streaming-latency}

When you set `streaming: Enabled` and configure at least one response guard, {{< reuse "agw-docs/snippets/agentgateway.md" >}} does not forward each streamed chunk when it arrives. Instead, the proxy repeats the following cycle until the response ends:

1. The proxy holds chunks until it collects 1024 bytes of response text, including reasoning text, or until the response ends.
2. The response guards check that text.
3. If the guards pass, the proxy sends the held chunks to the client. If a guard blocks the text, the proxy drops the held chunks and ends the stream. Text that the proxy sent in an earlier cycle already reached the client.

This behavior applies to SSE responses and to the text deltas of OpenAI Realtime WebSocket traffic.

If one server-sent event is larger than the body buffer limit, the response guards do not check that event. The proxy forwards the event to the client unchecked, so its content bypasses the response guards. The guards still check the events that follow. For LLM traffic, the buffer limit is 32 MiB by default. To raise it, set `frontend.http.maxBufferSize` in an {{< reuse "agw-docs/snippets/policy.md" >}} that targets the Gateway. This value replaces the 32 MiB default, so a value under 32 MiB lowers the limit for LLM traffic. For more information, see [Buffer limits]({{< link-hextra path="/documentation/traffic-management/buffering/" >}}).

Response guards change how a streamed response reaches the client in the following ways:

- **A short response arrives as one chunk.** If the response has less than 1024 bytes of text, the client receives the full response at once when the response ends. This is expected behavior, not a bug.
- **The time to first byte increases, and the rest of the response arrives in bursts.** The client gets the first chunk only after the LLM generates 1024 bytes of text and the guards check it. After that, the response arrives in bursts of about 1024 bytes of text. Each check adds the latency of the guard, such as a call to an external moderation service or a webhook.
- **You cannot change the threshold.** No setting or environment variable changes the 1024-byte value. If your clients need the first tokens immediately, leave `streaming` unset or set it to `Disabled`. Streamed responses then reach the client without delay, but the response guards do not check them. The guards still check buffered responses.

## Choosing the right approach

Use this table to decide which guardrail layer to use for your requirements:

| Requirement | Recommended Approach | Reason |
|-------------|---------------------|--------|
| Detect known PII formats (SSN, credit cards, emails) | Regex with builtins | Fast, deterministic, no external dependencies |
| Block hate speech, violence, harmful content | External moderation (OpenAI, Bedrock) | ML-based detection trained for content safety |
| Organization-specific restricted terms | Regex with custom patterns | Simple pattern matching for known strings |
| Named entity recognition (people, orgs, places) | Custom webhook | Requires NER models not available in built-in options |
| HIPAA, PCI-DSS, or other compliance requirements | Layered approach | Combine regex + external moderation + custom validation |
| Jailbreak - DAN & Role Hijacking | Regex with custom patterns | Pattern-match known jailbreak phrases and role-injection strings before they reach the LLM |
| Credentials & Secrets (API keys, tokens, passwords) | Regex with custom patterns | Deterministic pattern matching for structured credential formats with no external dependencies |
| System prompt extraction | Regex with custom patterns | Detect phrases that attempt to reveal or override system instructions before the request is forwarded |
| Encoding Evasion & Delimiter Injection | Regex with custom patterns | Match encoded or delimiter-based bypass patterns to block evasion attempts early in the pipeline |
| Integration with existing DLP tools | Custom webhook | Allows reuse of existing security infrastructure |
| Fastest performance with minimal latency | Regex only | No external API calls |
| Most comprehensive protection | All three layers | Defense-in-depth with multiple detection methods |

## Performance considerations

Each content safety layer adds latency to requests. Plan your configuration accordingly:

- **Regex guards**: < 1ms per check, negligible latency impact
- **External moderation**: 50-200ms depending on provider and network latency
- **Custom webhooks**: Varies based on webhook implementation and location

To optimize performance:
- Use regex for fast, deterministic checks before slower external checks
- Deploy webhook servers in the same region as agentgateway
- Configure appropriate timeouts for external moderation endpoints
- Consider request size limits to avoid processing very large prompts

## Next steps

Check out the following guides to build your guardrail system. 

{{< cards >}}
  {{< card link="../regex" title="Regex filters" description="Use custom regex patterns and built-in PII detectors to filter LLM requests and responses." >}}
  {{< card link="../moderation" title="OpenAI moderation" description="Use the OpenAI Moderation API to detect harmful content across categories including hate, harassment, and violence." >}}
  {{< card link="../bedrock-guardrails" title="AWS Bedrock Guardrails" description="Apply AWS Bedrock Guardrails to filter LLM requests and responses for policy-violating content." >}}
  {{< card link="../google-model-armor" title="Google Model Armor" description="Apply Google Cloud Model Armor templates to sanitize LLM requests and responses." >}}
  {{< card link="../azure-content-safety" title="Azure AI Content Safety" description="Apply Azure AI Content Safety to detect harmful content and jailbreak attempts in LLM requests and responses." >}}
  {{< card path="/documentation/llm/guardrails/webhook/" title="Custom webhooks" description="Integrate your own content safety logic by forwarding requests and responses to a custom webhook." >}}
  {{< card link="../multi-layer" title="Multi-layered guardrails" description="Run prompt guards in sequence, creating defense-in-depth protection." >}}
{{< /cards >}}

To track guardrails and content safety, see the following guide. 

{{< cards >}}
  {{< card link="../../observability" title="Observe LLM traffic" description="Track content safety metrics and blocked requests." >}}
{{< /cards >}}
