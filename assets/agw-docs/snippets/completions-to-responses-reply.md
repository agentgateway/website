When agentgateway converts a buffered Chat Completions reply to Responses, it preserves signed reasoning as a `reasoning` item with `encrypted_content`. It also keeps the service tier (`service_tier`) and total token count when the provider reports them.

If the reply stops early, check `incomplete_details.reason` when `status` is `"incomplete"`. A length limit sets the reason to `"max_output_tokens"`. Content filtering sets it to `"content_filter"`.

When a streamed Chat Completions reply ends with `finish_reason: "error"`, the converted Responses stream sends a `response.failed` event with `code: "server_error"`.
