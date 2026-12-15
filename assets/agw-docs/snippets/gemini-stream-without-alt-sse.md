Without `alt=sse`, the Gemini API streams a JSON array instead of server-sent events.

{{< version include-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
Because a JSON array cannot be parsed incrementally, {{< reuse "agw-docs/snippets/agentgateway.md" >}} rejects the request before it reaches the provider instead of failing partway through a response.

```json
{
  "error": {
    "code": 400,
    "message": "streamGenerateContent requires alt=sse; the JSON-array streaming variant is not supported",
    "status": "INVALID_ARGUMENT"
  }
}
```
{{< /version >}}
{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
For requests that omit `alt=sse`, usage tracking and guardrails can process the stream because the upstream request is still sent as server-sent events. The client still receives the response as a JSON array.
{{< /version >}}
