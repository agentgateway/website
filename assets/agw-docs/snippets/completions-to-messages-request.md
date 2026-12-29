The conversion keeps the order of the conversation. Consecutive tool results and user messages are sent as one user turn, with the tool results first.
- **Tools**: Only function tools are sent. Custom tools and provider server tools are dropped. If `tool_choice` requires a dropped tool, the request fails with a `400` error before it reaches the provider.
- **Prompt caching**: A `prompt_cache_breakpoint` marker becomes a `cache_control` marker. OpenAI cache lifetimes, such as `30m`, are dropped.
- **Service tier**: The `service_tier` values `priority`, `fast`, and `ultrafast` are sent as `speed: "fast"`. Other values, such as `flex`, are dropped.
