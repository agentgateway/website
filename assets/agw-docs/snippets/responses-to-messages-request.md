The conversion keeps text, instructions, images, function tools, structured output, reasoning effort, prompt cache breakpoints, and function tool call history.
- **Files**: An `input_file` part can have a PDF or a UTF-8 text file as a data URL, or a remote URL in `file_url`. It is sent as a `document` block.
- **User ID**: The `safety_identifier` value is sent as `metadata.user_id`. The Responses `metadata` object is dropped.
- **Service tier**: The `service_tier` values `priority`, `fast`, and `ultrafast` are sent as `speed: "fast"`. Other values are dropped.
- **Rejected features**: Requests with `background: true`, `moderation` settings, custom tool call history, a built-in or `allowed_tools` tool choice, or [OpenAI stored state](#openai-stored-state) return a `400` error.
