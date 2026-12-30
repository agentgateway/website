Test your agentgateway Kubernetes deployment using curl.

## Before you begin

{{< reuse "agw-docs/snippets/agw-prereq-llm.md" >}}

## Get the gateway URL

{{< reuse "agw-docs/snippets/agw-get-gateway-url-k8s.md" >}}

## Send a request

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
> [!TIP]
> **Generate a curl command in the UI.** Use [Client Setup]({{< link-hextra path="/documentation/observability/ui/#client-setup" >}}) to generate a request for your gateway, or adapt the example below manually.
{{< /version >}}

Replace `<route-path>` with the path configured in your HTTPRoute (for example, `/openai`).

```sh
curl "http://$INGRESS_GW_ADDRESS/<route-path>" \
  -H "content-type: application/json" \
  -d '{
    "model": "gpt-4o-mini",
    "messages": [
      {"role": "user", "content": "Hello from Kubernetes!"}
    ]
  }' | jq
```

Example output:

```json
{
  "id": "chatcmpl-abc123",
  "object": "chat.completion",
  "created": 1677652288,
  "model": "gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Hello! How can I help you today?"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 11,
    "completion_tokens": 10,
    "total_tokens": 21
  }
}
```

## Authentication

If agentgateway requires authentication, include an `Authorization` header.

```sh
curl "http://$INGRESS_GW_ADDRESS/<route-path>" \
  -H "content-type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "Hello"}]
  }' | jq
```

## Streaming responses

Use the `-N` flag to disable output buffering for streaming.

```sh
curl "http://$INGRESS_GW_ADDRESS/<route-path>" \
  -N \
  -H "content-type: application/json" \
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "Write a haiku about the cloud"}],
    "stream": true
  }'
```
