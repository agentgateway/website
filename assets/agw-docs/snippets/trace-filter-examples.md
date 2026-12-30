| Goal | CEL expression |
| --- | --- |
| Export only errors | `response.code >= 400` |
| Export only LLM requests | `has(llm.provider)` |
| Export by user | `request.headers["x-user-id"] == "user-123"` |
| Export errors or requests that take more than 5 seconds. The start and end times are timestamps, so subtracting them returns a duration. | `response.code >= 400 \|\| request.endTime - request.startTime > duration("5s")` |
