---
title: About guardrails
weight: 5
description: How agentgateway's content safety controls, such as PII detection and DLP, layer to guard LLM requests and responses.
---

Protect LLM requests and responses from sensitive data exposure and harmful content using layered content safety controls.

## About

In agentgateway, you can use guardrails to help prevent sensitive information from reaching LLM providers and block harmful content in both requests and responses. Guardrails broadly cover a range of content safety techniques including personally identifiable information (PII) detection, PII sanitization, data loss prevention, prompt guards, and other guardrail features.

You can layer multiple protection mechanisms to create comprehensive guardrail protection:
- **Regex-based filters**: Fast, deterministic matching for known patterns like credit cards, SSNs, emails, and custom patterns
- **External moderation**: Leverage built-in model moderation endpoints and cloud provider-specific guardrails for advanced content filtering
- **Custom webhooks**: Integrate your own content safety logic for specialized requirements

## How guardrails works

Agentgateway checks for content safety in the request and response paths. You can configure multiple prompt guards that run in sequence, allowing you to combine different detection methods.

```mermaid
sequenceDiagram
    participant Client
    participant Gateway as Agentgateway
    participant Guard as Content Safety Layer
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

Every action is available on the request path and the response path. A response guard can reject a response as well as mask it. The exception is streamed traffic: the `mask` action does not apply to a streamed response or to OpenAI Realtime WebSocket traffic.

## Supported route types {#route-types}

Request and response guards run only on route types that carry an LLM conversation. Use this table to check whether your guardrails apply before you route traffic through a route type that skips them, such as embeddings or passthrough traffic.

| Route type | Request and response guards |
| -- | -- |
| `completions` | Yes |
| `messages` | Yes |
| `responses` | Yes |
| `generateContent` | Yes |
| `realtime` | Only when streaming guardrails are enabled. The `reject` action applies, but `mask` does not, because WebSocket frames cannot be rewritten. |
| `systemOne` | No |
| `embeddings` | No |
| `rerank` | No |
| `decisions` | No |
| `anthropicTokenCount` | No |
| `geminiCountTokens` | No |
| `models` | No |
| `passthrough` | No |
| `detect` | No. For example, Gemini and Vertex AI Interactions API requests use this route type. |

On the route types that run guards, a streamed response is checked only when streaming guardrails are enabled. For more information, see [Streaming guardrails](#streaming-guardrails). To configure route types, see [API types]({{< link-hextra path="/documentation/llm/api-types/" >}}).

## Possible actions {#actions}

The values that `action` takes depend on the guard, because a regex guard can mask content and an external guard cannot.

| Guard | `action` values | Default |
| -- | -- | -- |
| `regex` | `mask`, `reject`, `audit` | `mask` |
| `openAIModeration` | `reject`, `audit` | `reject` |
| `webhook` | `reject`, `audit` | `reject` |
| `bedrockGuardrails` | `reject`, `audit` | `reject` |
| `googleModelArmor` | `reject`, `audit` | `reject` |
| `azureContentSafety` | `reject`, `audit` | `reject` |

## Customize rejection responses

When a guard rejects content, agentgateway returns a `403` response with the body `The request was rejected due to inappropriate content` by default. Set the following fields in the `rejection` of a request or response guard to change that response.

| Field | Description |
| -- | -- |
| `rejection.body` | A fixed response body. |
| `rejection.bodyExpression` | A CEL expression that builds the response body. For more information, see [Build the body with CEL](#body-expression). You cannot set both `body` and `bodyExpression`. |
| `rejection.status` | The status code to return instead of `403`. |
| `rejection.headers` | Response headers to add, set, or remove. |

A `webhook` guard sets the status code and body of its own rejections, so it ignores `body` and `status`. To replace the body that a webhook returns, set `bodyExpression`. The status code from the webhook does not change. For more information, see [Reject content from a webhook]({{< link-hextra path="/documentation/llm/prompt-guards/webhooks/#reject" >}}).

For example, the following request guard returns a JSON `422` response when it detects a credit card number.

```yaml
llm:
  policies:
    guardrails:
      request:
      - regex:
          action: reject
          rules:
          - builtin: creditCard
        rejection:
          status: 422
          headers:
            set:
              content-type: "application/json"
          body: '{"error":"Request contains sensitive information."}'
```

The `rejection` settings apply only when the guard rejects content. They do not apply to a guard in `audit` mode or to a regex guard that masks content. This syntax applies to the standalone configuration. Kubernetes resources use `response.message`, `response.bodyExpression`, `response.statusCode`, and `response.headers`, which is a list of `name` and `value` entries that are added to the response. Kubernetes has no `set` or `remove`.

### Build the body with CEL {#body-expression}

Use `bodyExpression` to include details about the rejection in the response body. The expression can read the following variables.

* `guardrails[0]`: The guard that rejected the content. The `guard`, `phase`, and `action` fields are always set. The `actionReason` field is set only for `webhook` and `bedrockGuardrails` guards, so check it with `has()` first.
* `llmRequest` and the request attributes, such as `request.headers`.

A string result is returned as is. A map is returned as JSON. If the expression fails, the client gets the original rejection, and the proxy logs a warning.

The following request guard returns the name of the guard and the phase as JSON.

```yaml
llm:
  policies:
    guardrails:
      request:
      - regex:
          action: reject
          rules:
          - builtin: creditCard
        rejection:
          status: 422
          headers:
            set:
              content-type: "application/json"
          bodyExpression: '{"error": {"message": "Request blocked by guardrail", "guard": guardrails[0].guard, "phase": guardrails[0].phase}}'
```

A blocked request returns a `422` response with the following body.

```json
{"error":{"message":"Request blocked by guardrail","guard":"regex","phase":"request"}}
```

## Audit mode {#audit}

By default, a guard enforces the verdict that it reaches. A regex guard masks the content that matches, and an external guard rejects the request that its provider flags. Set `action: audit` to make a guard observe instead. The guard still runs, and it still records what it detected in metrics and in the structured access log, but the content always passes through unchanged.

Audit mode is how you measure a guard before you enforce it. Start a new guard in audit mode, review what it flags in real traffic, tune the patterns or the provider policy, then change the action to enforce the verdict.

The following guardrail runs a credit card detector and OpenAI moderation, both in audit mode, so that the gateway logs what each guard finds and then forwards the request.

> [!NOTE]
> Audit mode changes only whether the gateway acts on the verdict. The guard still calls its provider, so an external guard in audit mode adds the same latency and the same provider cost as an enforcing guard.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: gpt-4o
    provider: openai
  providers:
  - name: openai
    provider: openai
  policies:
    guardrails:
      request:
      - regex:
          action: audit
          rules:
          - builtin: creditCard
      - openAIModeration:
          action: audit
```

## Provider failures

Set `failureMode` on a `webhook`, `openAIModeration`, `bedrockGuardrails`, `googleModelArmor`, or `azureContentSafety` guard to choose what happens when the provider is unreachable or returns an error. The default, `failClosed`, rejects the request or response. Set `failureMode: failOpen` to let the content continue unchanged instead.

A provider error is not a verdict, so `action: audit` does not change how an error is handled. An audit guard with the default `failureMode` still rejects traffic when the provider call fails.

A guard that fails closed returns a `503 Service Unavailable` response instead of the `403` that a rejection returns. A client can therefore tell a provider failure from a verdict. The body is `failed to process LLM request` for a request guard. For a response guard, the body is `failed to process LLM response`. A guard that fails open records a `failOpen` action in the guardrail decisions of the access log, such as `agw.ai.guardrails=[{"phase": "request", "guard": "webhook", "action": "failOpen"}]`.

The following steps show both failure modes with a webhook guard whose webhook is not running.

1. Create a configuration with two models. Both models use a webhook guard on `localhost:9999`, where no webhook runs. The `fail-closed` model keeps the default `failureMode`. The `fail-open` model sets `failOpen`.

   ```yaml
   cat <<EOF > config.yaml
   # yaml-language-server: \$schema={{< reuse "agw-docs/snippets/schema.md" >}}
   llm:
     models:
     - name: fail-closed
       provider: openAI
       params:
         model: gpt-4o-mini
         apiKey: "$OPENAI_API_KEY"
       guardrails:
         request:
         - webhook:
             target:
               host: localhost:9999
     - name: fail-open
       provider: openAI
       params:
         model: gpt-4o-mini
         apiKey: "$OPENAI_API_KEY"
       guardrails:
         request:
         - webhook:
             target:
               host: localhost:9999
             failureMode: failOpen
   EOF
   ```

   | Field | Description |
   | -- | -- |
   | `webhook.target.host` | The webhook address. Nothing listens on `localhost:9999`. Every call to the webhook fails. |
   | `webhook.failureMode` | What happens when the webhook call fails. The default, `failClosed`, rejects the request with a `503` response. `failOpen` lets the request continue to the LLM. |

2. Start agentgateway with the configuration.

   ```sh
   agentgateway -f config.yaml
   ```

3. In a second terminal, send a request to the `fail-closed` model. The guard cannot reach the webhook and rejects the request with a `503` response.

   ```sh
   curl -s -w "\n%{http_code}\n" http://localhost:4000/v1/chat/completions \
     -H "content-type: application/json" \
     -d '{"model": "fail-closed", "messages": [{"role": "user", "content": "Hello!"}]}'
   ```

   Example output:

   ```console
   failed to process LLM request
   503
   ```

4. Send the same request to the `fail-open` model. The guard lets the request continue to OpenAI. The response has a `200` status code.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/v1/chat/completions \
     -H "content-type: application/json" \
     -d '{"model": "fail-open", "messages": [{"role": "user", "content": "Hello!"}]}'
   ```

   Example output:

   ```console
   200
   ```

   The access log line for the request records the `failOpen` action.

### Retry provider calls {#retry}

A single failed provider call can reject a request that is otherwise fine. To retry failed calls before the `failureMode` applies, set a `retry` policy on the guard. For a `webhook` guard, set the policy in `target.policies.retry`. For an `openAIModeration`, `bedrockGuardrails`, `googleModelArmor`, or `azureContentSafety` guard, set the policy in `policies.retry`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - webhook:
          target:
            host: localhost:9999
            policies:
              retry:
                attempts: 2
                backoff: 100ms
                codes: [503]
      - openAIModeration:
          policies:
            retry:
              attempts: 2
              codes: [429, 503]
```

| Field | Description |
| -- | -- |
| `attempts` | Maximum number of retries after the first call. Defaults to `1`. |
| `backoff` | Time to wait between calls. By default, the gateway retries immediately. |
| `codes` | Response codes to retry. By default, no response code is retried. Connection errors and timeouts are always retried. |

Each call gets its own request timeout. With a timeout of 5 seconds and 2 retries, a request can wait up to 15 seconds for the provider, plus the backoff time. If the route also has a retry policy, each route retry runs the guard again with its own set of retries.

## Guard scope {#scope}

By default, guards inspect the following content:

- **Request guards:** The system prompt, regular user and assistant message text, and tool call results.
- **Response guards:** Regular message text, including plaintext reasoning blocks.

Guards do not scan tool call arguments by default. Sensitive data in those arguments can pass through unmasked.

Set the `scope` field on a request or response guard to choose what the guard reads.

```yaml
llm:
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
    guardrails:
      request:
      - scope: [systemPrompt, messages, toolOutput, toolInput]
        regex:
          action: reject
          rules:
          - builtin: ssn
      response:
      - scope: [messages, toolInput]
        regex:
          action: reject
          rules:
          - pattern: "(?i)internal-only"
```

| Value | What the guard reads |
| -- | -- |
| `systemPrompt` | The system or developer prompt. |
| `messages` | Regular user and assistant message text, including plaintext reasoning blocks in responses. In Chat Completions requests, this scope also covers `prediction.content`, which holds the predicted output. |
| `toolInput` | Tool call arguments, which the model usually produces. |
| `toolOutput` | Tool call results that are fed back to the model, including results from server-side tools. |

> [!WARNING]
> Setting `scope` **replaces** the default. For example, `scope: [toolInput]` scans only tool call arguments. The guard no longer checks the system prompt, messages, or tool results. To include `toolInput` alongside the request defaults, list all four values as shown in the previous example.

These rules govern the field:

- **Omit `scope` to keep the default.** The request default is `systemPrompt`, `messages`, and `toolOutput`. The response default is `messages`. An empty list is rejected with `scope must not be empty; omit it to use the default (systemPrompt + messages + toolOutput)`.
- **Supported guards:** `regex`, `openAIModeration`, `bedrockGuardrails`, `googleModelArmor`, and `azureContentSafety` accept `scope`.
- **Provider calls use only text in scope.** If a request has no text in scope, the guard skips the provider call.
- **Streaming response guards support only message scope.** If `streaming: Enabled` and a response guard sets `scope`, every value must be `messages`.
- **Encrypted payloads are excluded.** Signed response payloads are scanned, but a `mask` action that would change signed content rejects the response instead.
- **toolInput scope changes tool-call telemetry.** When no response guard scans tool input, tool-call telemetry records the provider's original arguments, including calls that cannot be sent to the client after format conversion. When a response guard includes `toolInput`, telemetry records the client-visible tool calls after the guard runs, so masked values and omitted calls match the response.
- **Masking `toolInput` can produce invalid JSON.** In APIs that carry tool arguments as opaque JSON, such as chat completions, the whole argument string is treated as one piece of text. A rule that matches across the JSON punctuation rewrites the arguments into something the provider cannot parse. Prefer `toolOutput`, or write a `toolInput` pattern that matches only a value.

For a worked example, see [Regex filters]({{< link-hextra path="/documentation/llm/prompt-guards/regex/#scope" >}}).

### Webhook scope {#webhook-scope}

A webhook always receives the request messages or response choices. You cannot change this content with `scope`. The webhook does not receive `prediction.content`. See [Webhooks]({{< link-hextra path="/documentation/llm/prompt-guards/webhooks/" >}}).

- **Request webhook:** Omit `scope`, or set it to exactly `[systemPrompt, messages]` or `[systemPrompt, messages, toolOutput]`. Either value is accepted, and the webhook receives the same content.
- **Response webhook:** Omit `scope` or set only `[messages]`.

Other values prevent the configuration from loading.

> [!NOTE]
> For a buffered response, each choice that a webhook receives includes only the message text. Unlike the other response guards, a webhook does not receive the model's reasoning, such as `reasoning_content` or an Anthropic `thinking` block. When streaming guardrails are enabled, a webhook does receive the reasoning of a streamed response. To check reasoning in buffered responses, add a `regex` guard, or another guard that reads `messages`, next to the webhook.

## Shared and model-specific guardrails

Use `llm.policies.guardrails` to define a shared baseline for every LLM model. You can then add extra guardrails on an individual model with `llm.models[].guardrails`.

When both are configured, agentgateway merges the shared and model-specific guardrails for the selected model. In practice, that means a model can inherit organization-wide checks and still add stricter request or response filters for a specific use case.

## Streaming guardrails

By default, guardrails run only on buffered LLM traffic. When a client sets `"stream": true`, the LLM response is streamed to the client, and response guards do not run at all.

To run guardrails on streamed content, set the `streaming` field on the guardrails that you want to apply. Set `llm.policies.guardrails.streaming` for the shared baseline, or `llm.models[].guardrails.streaming` for a single model.

```yaml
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
      - regex:
          action: reject
          rules:
          - builtin: email
```

| Value | Description |
| -- | -- |
| `Disabled` | The default. Guardrails run only on buffered LLM traffic. |
| `Enabled` | Guardrails also run on streamed content, including server-sent events (SSE) responses and OpenAI Realtime WebSocket traffic. |

> [!WARNING]
> **The `mask` action does not apply to a streamed response.** Agentgateway can block a streamed response, but it cannot rewrite content that is already on its way to the client. A response guard that matches content and uses `action: mask` passes that content through unmodified. The client receives no error, and the proxy records no guardrail event. The same limit applies to every response guard that modifies content, such as a webhook guard that returns a mask action, or AWS Bedrock Guardrails anonymization.
>
> To protect a streamed response, use `action: reject`. When the guard matches, agentgateway ends the stream and sends a `guardrail_blocked` error event to the client.

Request guards do not have this limit. A request is buffered before it reaches the LLM provider, so both `mask` and `reject` apply to requests whether or not the client asks for a streamed response.

### Streaming latency {#streaming-latency}

When you set `streaming: Enabled` and configure at least one response guard, agentgateway does not forward each streamed chunk when it arrives. Instead, the proxy repeats the following cycle until the response ends:

1. The proxy holds chunks until it collects 1024 bytes of response text, including reasoning text, or until the response ends.
2. The response guards check that text.
3. If the guards pass, the proxy sends the held chunks to the client. If a guard blocks the text, the proxy drops the held chunks and ends the stream. Text that the proxy sent in an earlier cycle already reached the client.

This behavior applies to SSE responses and to the text deltas of OpenAI Realtime WebSocket traffic.

If one server-sent event is larger than the body buffer limit, the response guards do not check that event. The proxy forwards the event to the client unchecked, so its content bypasses the response guards. The guards still check the events that follow. For LLM traffic, the buffer limit is 32 MiB by default. To raise it, set `frontendPolicies.http.maxBufferSize`. This value replaces the 32 MiB default, so a value under 32 MiB lowers the limit for LLM traffic. For more information, see [Body buffering]({{< link-hextra path="/documentation/configuration/traffic-management/buffer/" >}}).

Response guards change how a streamed response reaches the client in the following ways:

- **A short response arrives as one chunk.** If the response has less than 1024 bytes of text, the client receives the full response at once when the response ends. This is expected behavior, not a bug.
- **The time to first byte increases, and the rest of the response arrives in bursts.** The client gets the first chunk only after the LLM generates 1024 bytes of text and the guards check it. After that, the response arrives in bursts of about 1024 bytes of text. Each check adds the latency of the guard, such as a call to an external moderation service or a webhook.
- **You cannot change the threshold.** No setting or environment variable changes the 1024-byte value. If your clients need the first tokens immediately, leave `streaming` unset or set it to `Disabled`. Streamed responses then reach the client without delay, but the response guards do not check them. The guards still check buffered responses.

## Choosing the right approach

Use this table to decide which content safety layer to use for your requirements:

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
  {{< card path="/integrations/llm/guardrails/deepkeep/" title="DeepKeep" description="Use DeepKeep AI Firewall as an external guardrail through the Guardrail Webhook API." >}}
  {{< card path="/documentation/llm/prompt-guards/webhooks/" title="Custom webhooks" description="Integrate your own content safety logic by forwarding requests and responses to a custom webhook." >}}
  {{< card link="../multi-layer" title="Multi-layered guardrails" description="Run prompt guards in sequence, creating defense-in-depth protection." >}}
{{< /cards >}}

To track guardrails and content safety, see the following guide. 

{{< cards >}}
  {{< card link="../../observability" title="Observe LLM traffic" description="Track content safety metrics and blocked requests." >}}
{{< /cards >}}
