Control LLM costs with token-based rate limiting and request-based limits.

## About

Rate limiting for LLM traffic helps you control costs and prevent runaway token consumption. Agentgateway supports both traditional request-based limits and LLM-specific token-based budgets. Token limits let you cap spending on expensive prompts and prevent unexpected bills from prompt injection or misconfigured applications.

Agentgateway offers two modes of rate limiting:

- **Local rate limiting**: Runs in-process on each agentgateway proxy replica. Each replica maintains its own independent rate limit counters. This is simpler to configure and requires no external services, but limits are per-replica rather than shared across the entire gateway fleet.

- **Global rate limiting**: Uses an external rate limit service to coordinate limits across multiple proxy replicas. All replicas share the same counters, ensuring consistent enforcement regardless of which replica receives the request. This requires deploying and configuring an external rate limit service.

Both local and global rate limiting support both request-based and token-based limits.

### How token counting works

Agentgateway reads the `usage` field from every LLM response to accumulate token counts against the configured budget. Before applying limits, keep in mind the following:

**Streaming responses:** Token counts are only known after the full stream completes. For streamed Chat Completions requests, agentgateway sets `stream_options.include_usage: true` so that the LLM ends the stream with a usage chunk. {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}Agentgateway sets this value even if the client sets it to `false`.{{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}If the client sets `stream_options` itself, agentgateway keeps the client's value.{{< /version >}} The client receives the usage chunk too. The gateway cannot interrupt a response mid-stream. Token-based limits apply to *future* requests — the request that pushes you over the budget completes successfully, and the *next* request gets a 429.

**Counting happens after the fact:** This means token budgets are approximate. With a 1000-token-per-minute limit and a single request that returns 1200 tokens, that request succeeds, you're 200 tokens over budget, and subsequent requests are blocked until the window resets.

{{< version exclude-if="1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
**Cached tokens count against the budget:** A request debits the input count *including* the tokens that the provider read from or wrote to its prompt cache, plus the output count. Providers disagree about whether their own input count includes cached tokens, so agentgateway normalizes the number first. For providers that exclude cached tokens, such as Anthropic and Amazon Bedrock, a cache-heavy request therefore debits more than the provider's reported input count. For more information, see [Token usage fields]({{< link-hextra path="/documentation/llm/observability/#token-usage-fields" >}}).
{{< /version >}}

Token budgets degrade gracefully: requests that exceed the budget fail fast with a 429 and are not forwarded to the backend. After the window resets, the token budget is restored and requests succeed again. No manual intervention is required.

This behavior is intentional and matches how real LLM providers implement soft quotas.

### Response headers

{{< reuse "agw-docs/snippets/ratelimit-headers.md" >}}

### Common use cases

Review the following table for example use cases and configuration guidance.

| What you want | How to configure it |
|--------------|---------------------|
| Cap token spend on an LLM route | {{< reuse "agw-docs/snippets/policy.md" >}} targeting `HTTPRoute`, `local[].tokens`. |
| Limit requests independently of tokens | Add a second `local[]` entry with `requests`. |
| Streaming-safe token limits | No special config — token limits are always applied post-stream. |
| Hard token ceiling across the gateway | {{< reuse "agw-docs/snippets/policy.md" >}} targeting `Gateway`, `local[].tokens`. |
| Per-minute vs per-hour budget | Change `unit` — use `Minutes` for tighter windows, `Hours` for daily-style quotas. |{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" %}}
| Give each user or team its own budget | Add `local[].key`, such as `jwt.sub` or `jwt.team`. See [Claim-level budget limits](#claim-level). |
| Separate budget per model | Add `local[].key` with `llm.requestModel` on a `tokens` limit. |{{% /version %}}

Also, check out the rate limiting guides for other use cases:

- {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[Request-based rate limiting on HTTP routes]({{< link-hextra path="/documentation/security/rate-limit/local" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[Request-based rate limiting on HTTP routes]({{< link-hextra path="/documentation/security/rate-limit-http" >}}){{< /version >}}.
- [MCP tool call limiting]({{< link-hextra path="/documentation/mcp/rate-limit" >}}).

## Before you begin

{{< reuse "agw-docs/snippets/agw-prereq-llm.md" >}}

## Local token rate limiting {#local-token}

Local token rate limiting runs in-process on each agentgateway proxy replica. The following steps show how to apply a per-route token budget and test it with streaming and non-streaming requests.

1. Apply a token budget to your LLM HTTPRoute. The following example limits total token consumption to 100 tokens per minute across all requests hitting this route.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: llm-token-budget
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: httpbun-llm
     traffic:
       rateLimit:
         local:
         - tokens: 100
           unit: Minutes
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Field | Required | Description |
   |-------|----------|-------------|
   | `tokens` | Yes (or `requests`) | Number of tokens allowed per `unit`. |
   | `unit` | Yes | `Seconds`, `Minutes`, or `Hours`. |

2. Verify the policy attached.

   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} llm-token-budget -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.status.ancestors[0].conditions}' | jq .
   ```

   Example output:

   ```json
   [
     { "type": "Accepted", "status": "True", "message": "Policy accepted" },
     { "type": "Attached", "status": "True", "message": "Attached to all targets" }
   ]
   ```

3. Send repeated requests and watch the budget drain.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   for i in $(seq 1 10); do
     RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" \
       http://$INGRESS_GW_ADDRESS/openai \
       -H "Content-Type: application/json" \
       -d '{
         "model": "gpt-4",
         "messages": [{"role": "user", "content": "Say hello in exactly 10 words."}]
       }')
     STATUS=$(echo "$RESPONSE" | grep "HTTP_STATUS" | cut -d: -f2)
     TOKENS=$(echo "$RESPONSE" | jq -r '.usage.total_tokens // "blocked"' 2>/dev/null)
     echo "Request $i: HTTP $STATUS — tokens: $TOKENS"
   done
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   for i in $(seq 1 10); do
     RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" \
       localhost:8080/openai \
       -H "Content-Type: application/json" \
       -d '{
         "model": "gpt-4",
         "messages": [{"role": "user", "content": "Say hello in exactly 10 words."}]
       }')
     STATUS=$(echo "$RESPONSE" | grep "HTTP_STATUS" | cut -d: -f2)
     TOKENS=$(echo "$RESPONSE" | jq -r '.usage.total_tokens // "blocked"' 2>/dev/null)
     echo "Request $i: HTTP $STATUS — tokens: $TOKENS"
   done
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:

   ```
   Request 1:  HTTP 200 — tokens: 39
   Request 2:  HTTP 200 — tokens: 39
   Request 3:  HTTP 200 — tokens: 39
   Request 4:  HTTP 429 — tokens: blocked
   ...
   ```

   After the token budget is exhausted, subsequent requests return a 429 HTTP response until the minute window resets.

4. Test with streaming to verify that token limits work the same way with streaming responses.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -N http://$INGRESS_GW_ADDRESS/openai \
     -H "Content-Type: application/json" \
     -d '{
       "model": "gpt-4",
       "messages": [{"role": "user", "content": "Count from 1 to 20."}],
       "stream": true
     }'
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -N localhost:8080/openai \
     -H "Content-Type: application/json" \
     -d '{
       "model": "gpt-4",
       "messages": [{"role": "user", "content": "Count from 1 to 20."}],
       "stream": true
     }'
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Notice the SSE chunks arrive in full:

   ```
   data: {"id":"chatcmpl-...","object":"chat.completion.chunk","choices":[{"delta":{"content":"1"},...}]}
   data: {"id":"chatcmpl-...","object":"chat.completion.chunk","choices":[{"delta":{"content":", 2"},...}]}
   ...
   data: {"id":"chatcmpl-...","object":"chat.completion.chunk","choices":[],"usage":{"prompt_tokens":...,"completion_tokens":...,"total_tokens":...}}
   data: [DONE]
   ```

   After the stream ends, agentgateway reads the token count from the `usage` field of the final chunk and updates the budget. The request does not set `stream_options`, but the stream still ends with this usage chunk.
   
   Repeat the request a couple times. The request is rejected if the budget is exhausted.

   ```
   rate limit exceeded
   ```

## Other configurations

The following examples show additional configuration patterns for LLM rate limiting.

### Combine request and token limits {#combined}

You can apply both request-based and token-based limits to the same route. Both limits are evaluated independently. A request must pass both checks to succeed.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: llm-combined-limit
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: openai
  traffic:
    rateLimit:
      local:
      - requests: 10
        unit: Minutes
        burst: 5
      - tokens: 1000
        unit: Minutes
EOF
```

This configuration enforces:
- Maximum 10 requests per minute (with up to 5 burst)
- Maximum 1000 tokens per minute

Both limits apply to the same traffic. If either limit is exceeded, the request is rejected with a 429 response.

## Gateway-level budget limits {#gateway}

Apply a token budget across all LLM routes by targeting the Gateway resource.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: gateway-token-limit
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
  traffic:
    rateLimit:
      local:
      - tokens: 10000
        unit: Hours
EOF
```

This policy acts as a hard ceiling on total token consumption across the entire gateway, regardless of which route is hit.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
## Claim-level budget limits {#claim-level}

Create claim-level budget limits with JWT authentication and CEL expressions.

A token budget without a `key` field is shared by every request on the target, so a single caller can spend the budget for everyone. Set `key` to a CEL expression to give each distinct value its own token bucket with the limits of that rule. The CEL expression checks against claims in a JWT. This way, per-user, per-team, and per-model budgets do not require an external rate limit service.

Before you begin, create a {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication policy]({{< link-hextra path="/documentation/security/extauth/jwt/" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[JWT authentication policy]({{< link-hextra path="/documentation/security/jwt/" >}}){{< /version >}} that targets the same backend that you want to rate limit, such as an OpenAI HTTPRoute in the following example. To key on a virtual key instead, use `apiKey.user_id`, as described in the [virtual keys guide]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}).

The following policy sets up these budgets:

* Each authenticated user 60 requests per minute.
* Each team 100,000 tokens per hour.
* Each user a separate allowance of 20,000 tokens per hour for each model that they call.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: llm-claim-level-budget
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: openai
  traffic:
    rateLimit:
      local:
      - requests: 60
        unit: Minutes
        key: jwt.sub
      - tokens: 100000
        unit: Hours
        key: jwt.team
      - tokens: 20000
        unit: Hours
        key: jwt.sub + "/" + llm.requestModel
EOF
```

Review the following behavior before you rely on claim-level budget limits.

{{% version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" %}}
* **When a key is evaluated**: A `requests` limit is checked before the LLM request body is parsed, so its key cannot read `llm` fields such as `llm.requestModel`. A `tokens` limit is checked after the body is parsed, so its key can read the body tokens. A key that reads a value that is not in its context falls back to the shared bucket.
{{% /version %}}
{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" %}}
* **What a key can read**: Both `requests` and `tokens` keys can read `llm.requestModel` and `llmRequest` (the parsed request body). To count requests per model, set a `requests` limit's key to `llm.requestModel`.
{{% /version %}}
* **How usage is settled**: A `tokens` limit charges an estimate when the request is admitted. After the response, the limit settles the real input and output counts against the same per-key bucket, exactly as it does for a single shared bucket.
* **Requests without a value**: Requests whose key is empty, or whose expression cannot be evaluated, such as an unauthenticated request, all share one bucket. An empty key does not exempt a request from the limit. To apply a budget to only some requests, use [conditional policies]({{< link-hextra path="/documentation/about/policies/conditional-policies" >}}).
* **How many buckets are kept, and where they live**: {{< reuse "agw-docs/snippets/ratelimit-key-buckets.md" >}} For a budget that is shared across replicas, use [global rate limiting](#global).
{{< /version >}}

## Global rate limiting for LLMs {#global}

Local rate limiting runs independently on each proxy replica. For shared token budgets across multiple agentgateway replicas, use global rate limiting with an external rate limit service.

For detailed instructions on setting up global rate limiting with descriptors and an external rate limit service, see the {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[Global rate limiting guide]({{< link-hextra path="/documentation/security/rate-limit/global" >}}){{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" >}}[Global rate limiting guide]({{< link-hextra path="/documentation/security/rate-limit-global" >}}){{< /version >}}.

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} llm-token-budget -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
