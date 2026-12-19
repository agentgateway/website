{{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} translates both Decisions and SystemOne requests to the Gemini Decisions API (`/v1beta/decisions`), and translates the answers back to the format of the client. The translation is best effort, with the following limits:
- Decisions input can contain only `user` messages. Requests with assistant or tool messages return a `400` error. Text, image, and `input_json` content are supported. The `input_json` content is sent to Gemini as text.
- An image in Decisions input must be an `http` or `https` URL or a base64 data URL. Any other image value returns a `400` error.
- The Decisions `safety_identifier` field is dropped, because Gemini has no equivalent.
{{< version exclude-if="1.7.x,1.8.x" >}}
- Decisions input can include conversation history. Developer, system, user, and assistant messages become labeled text. Function calls, custom tool calls, and their outputs are labeled with their `call_id`. The `input_json` content is sent to Gemini as compact JSON text.
- Images in user messages and tool outputs are kept as media parts. An image must be an `http` or `https` URL or a base64 data URL. Any other image value returns a `400` error. A PDF data URL is sent as document content.
- Prompt cache breakpoints in Decisions input are accepted and dropped, because the Gemini Decisions API has no prompt caching control. The Decisions `safety_identifier` field is also dropped, because Gemini has no equivalent.
{{< /version >}}
- SystemOne requests with image `assets` return a `400` error. The SystemOne `state` is sent to Gemini as one text input.
- Choice questions need at least two choices, and score questions need at least two levels. Otherwise, the request returns a `400` error.
- The response leaves out any question that Gemini does not answer or answers with a different question type. The request does not fail, so the response can have fewer answers than the request has questions.
{{< version exclude-if="1.7.x,1.8.x" >}}
- If Gemini omits an answer or answers with a different question type, the converted response returns a `refusal` answer for that question. The request does not fail, and the answers stay in the same order as the questions.
{{< /version >}}
