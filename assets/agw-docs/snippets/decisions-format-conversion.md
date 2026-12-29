### How translation works {#how-translation-works}

{{< reuse "agw-docs/snippets/agentgateway-capital.md" >}} translates a request only when the request format differs from the format that the provider accepts. The request is converted before it reaches the provider, and the reply is converted back to the format of the client.

Some fields in one API format have no match in the other format. Review the following tables to see how each field is translated.

#### OpenAI Decisions API requests to SystemOne API {#decisions-to-systemone}

Review how {{< reuse "agw-docs/snippets/agentgateway.md" >}} translates the fields of an OpenAI Decisions API request to a SystemOne API request.

| OpenAI Decisions API request field | Translated SystemOne API field |
|---|---|
| `input` as a string | Sent as `state`, unchanged. |
| `input` as a list of messages | Sent as `state`, as a list of objects with the `role` and `content` of each message. If a message has a list of text parts, the parts are joined with newlines. {{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}JSON parts are sent as compact JSON text. A refusal is sent as text with the prefix `(refusal)`. Function and custom tool calls become objects with the `type`, `call_id`, `name`, and `arguments` or `input`. Their outputs become objects with the `type`, `call_id`, and `output`.{{< /version >}} |
| An image in `input` | Not supported. The request is rejected with a `400` error that contains `unsupported content`. |
| `questions` | Sent as an object keyed by question `name`. A question without a `name` is keyed by its position in the list, starting at `0`. If another question already uses that position number as its `name`, underscores are appended to the key until it is unique, such as `1_`. Two questions with the same `name` are rejected with a `400` error. |
| `type` of a question | `predicate` is sent as `noul`. `choice` and `score` keep their names. |
| `choices` in a `choice` question | Each choice value becomes a key in the `criteria` object of the SystemOne question. The value of that key is the choice `description`, or `null` if the choice has no description. Two choices with the same value are rejected with a `400` error. |
| `levels` in a `score` question | Each level becomes an entry in the `criteria` list of the SystemOne question, either the level label alone or an object with the level label and description. The `probabilities` in the answer include the labels from the request. |
| Other fields, such as `safety_identifier`{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} and `prompt_cache_key`{{< /version >}} | Dropped. |

{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The reply lists the answers in the order that the provider returns them, which might differ from the order of `questions`.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The reply lists the answers in the order of `questions`. If the provider does not answer a question, the reply has a `refusal` answer in its place.{{< /version >}} The `usage` field reports the input and output tokens from the provider. The `total_tokens` field is the sum of the input and output tokens.

A boolean choice value is sent as the string `true` or `false` and comes back as a boolean. A string value of `true` comes back as a string. A boolean and a string with the same text count as duplicate choice values.

The answer to a question without a `name` also has no `name`. To match answers to questions, give every question a `name`.

For example, the following Decisions request has two questions without a `name`.

```json
{
  "model": "<decisions-model>",
  "input": "I want my money back. This is the second time my order arrived broken.",
  "questions": [
    {"type": "predicate", "instructions": "Is the customer asking for a refund?"},
    {"type": "predicate", "instructions": "Is the customer angry?"}
  ]
}
```

The SystemOne provider receives the questions keyed by position, `0` and `1`.

```json
{
  "model": "<decisions-model>",
  "state": "I want my money back. This is the second time my order arrived broken.",
  "questions": {
    "0": {"type": "noul", "instructions": "Is the customer asking for a refund?"},
    "1": {"type": "noul", "instructions": "Is the customer angry?"}
  }
}
```

The following reply shows only the `answers` field. Neither answer has a `name`. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}If the provider returns the answers in a different order than the questions, the reply does not show which answer belongs to which question.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Because the answers are in the order of the questions, the first answer belongs to the first question.{{< /version >}}

```json
{
  "answers": [
    {"type": "predicate", "probability": 0.81},
    {"type": "predicate", "probability": 0.93}
  ]
}
```

#### SystemOne API requests to OpenAI Decisions API {#systemone-to-decisions}

Review how {{< reuse "agw-docs/snippets/agentgateway.md" >}} translates the fields of a SystemOne API request to an OpenAI Decisions API request.

| SystemOne API request field | Translated OpenAI Decisions API field |
|---|---|
| `state` as a string | Sent as `input`, unchanged. |
| `state` as another value, such as a list of messages | Sent as `input` text that contains the `state` value as JSON. |
| `questions` | Sent as a list. Each question key becomes the question `name`. |
| `type` of a question | `noul` is sent as `predicate`. `choice` and `score` keep their names. |
| `criteria` in a `noul` question | The `true` and `false` descriptions are appended to the `instructions` of the `predicate` question. |
| `criteria` in a `choice` question | Each key becomes a choice `value` in `choices`. The value of that key becomes the choice `description`. |
| `criteria` in a `score` question | Each entry becomes a level in `levels`, as follows.<ul><li>A string becomes the level label.</li><li>An object with a string `label` uses that value as the level label. If `label` is the only field, the level has no description. If `description` is the only other field, its value becomes the level description. If the object has any other field, all fields except `label` are sent as a JSON description.</li><li>Any other entry, such as a number or an object without a string `label`, becomes the level label, written as JSON.</li></ul> |

The reply keys each answer by question name. Score answers include a `legend` that is built from the `criteria` in the request. The `usage` field reports the input and output tokens from the provider. SystemOne has no refusal answer. If the provider refuses to answer a question, the request fails with a `502` error.

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x,2026.7.1,2.3.x" %}}
#### Requests to a Gemini provider {#requests-to-gemini}

{{< reuse "agw-docs/snippets/gemini-decisions-limits.md" >}}
{{% /version %}}
