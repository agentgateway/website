The [OpenAI Decisions API](https://developers.openai.com/api/reference/resources/decisions) (`/v1/decisions`) asks a model to answer a list of questions about an input. Each question has one of three types.

- A predicate returns the probability that a statement is true.
- A choice picks one option from a list that you define, and returns the probability of each option.
- A score rates the input on a scale of levels that you define, and returns the probability of each level.

Some providers use a different API for the same kind of request. The [TypeSafe SystemOne API](https://docs.typesafe.ai/api/system-one) (`/v1/systemone`) covers the same three question types, but it names and arranges the request and the reply differently. For example, SystemOne sends the input as `state` and keys the questions by name, where the OpenAI Decisions API uses `input` and a list of questions. TypeSafe accepts only requests in SystemOne API format, so a client that sends requests in OpenAI Decisions API format could not call it without a translation.

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" %}}
Gemini has a third API, the Gemini Decisions API (`/v1beta/decisions`), which is different from the OpenAI Decisions API. The Gemini provider accepts requests in Gemini Decisions API format only. Requests in OpenAI Decisions API or SystemOne API format are rejected.

{{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} translates requests and replies for all three APIs. Clients can send requests in Decisions or SystemOne API format and {{< reuse "agw-docs/snippets/agentgateway.md" >}} converts each request to the API that the LLM provider expects. Similarily, the reply is converted back into the format that the client expects. 
{{% /version %}}

{{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" %}}
{{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} translates requests and replies for both APIs. Clients send requests in Decisions or SystemOne format. {{< reuse "agw-docs/snippets/agentgateway.md" >}} converts each request to the API that the LLM provider expects, and converts the reply back to the format of the client. The following sections list the providers that accept each API and describe how the translation works.
{{% /version %}}
