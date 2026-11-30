When the request format differs from the provider format, {{< reuse "agw-docs/snippets/agentgateway.md" >}} translates the request between the Decisions and SystemOne formats. The reply is translated back to the request format. Some fields have no match in the other format. Review the following tables to see how each field is translated.

### Decisions requests to a SystemOne provider {#decisions-to-systemone}

| Decisions request field | How the field is sent in SystemOne |
|---|---|
| `input` as a string | Sent as `state`, unchanged. |
| `input` as a list of messages | Sent as `state`, as a list of objects with the `role` and `content` of each message. If a message has a list of text parts, the parts are joined with newlines. |
| An image in `input` | Not supported. The request is rejected with a `400` error that contains `unsupported content`. |
| `questions` | Sent as an object keyed by question `name`. A question without a `name` is keyed by the question position in the list, starting at `0`. If another question has the position number as its `name`, underscores are appended to the position number until the key is unique, such as `1_`. Two questions with the same `name` are rejected with a `400` error. In the reply, the answer to a question without a `name` has no `name`. To match answers to questions, give every question a `name`. |
| `predicate` question | Sent as a `noul` question. |
| `choice` question | Sent as a `choice` question. Each value in `choices` becomes a key in `criteria`. The key holds the choice `description`. If the choice has no description, the key holds `null`. Two choices with the same value are rejected with a `400` error. The boolean values `true` and `false` come back as booleans in the answer. |
| `score` question | Sent as a `score` question. Each level becomes an entry in `criteria`, either the level label alone or an object with the level label and description. The `probabilities` in the answer include the labels from the request. |
| Other fields, such as `safety_identifier` | Dropped. |

The reply lists the answers in the order that the provider returns them, which might differ from the order of `questions`. The `usage` field reports the input and output tokens from the provider. The `total_tokens` field is the sum of the input and output tokens.

For example, the following Decisions request has two questions without a `name`.

```json
{
  "questions": [
    {"type": "predicate", "instructions": "Is the customer asking for a refund?"},
    {"type": "predicate", "instructions": "Is the customer angry?"}
  ]
}
```

The SystemOne provider receives the questions keyed by position, `0` and `1`.

```json
{
  "questions": {
    "0": {"type": "noul", "instructions": "Is the customer asking for a refund?"},
    "1": {"type": "noul", "instructions": "Is the customer angry?"}
  }
}
```

In the reply, neither answer has a `name`. If the provider returns the answers in a different order than the questions, the reply does not show which answer belongs to which question.

```json
{
  "answers": [
    {"type": "predicate", "probability": 0.81},
    {"type": "predicate", "probability": 0.93}
  ]
}
```

### SystemOne requests to a Decisions provider {#systemone-to-decisions}

| SystemOne request field | How the field is sent in Decisions |
|---|---|
| `state` as a string | Sent as `input`, unchanged. |
| `state` as another value, such as a list of messages | Sent as `input` text that contains the `state` value as JSON. |
| `questions` | Sent as a list. Each question key becomes the question `name`. |
| `noul` question | Sent as a `predicate` question. If the question has `criteria`, the `true` and `false` descriptions are appended to `instructions`. |
| `choice` question | Sent as a `choice` question. Each key in `criteria` becomes a choice value. The value of each key becomes the choice description. |
| `score` question | Sent as a `score` question. Each entry in `criteria` becomes a level. A string entry becomes the label. An object entry with a string `label` field uses the `label` value as the level label. If the object has no other field than `description`, the `description` value becomes the level description. If the object has more fields, all fields except `label` become the description as JSON. Any other entry becomes a label that contains the entry as JSON. |

The reply keys each answer by question name. Score answers include a `legend` that is built from the `criteria` in the request. The `usage` field reports the input and output tokens from the provider. SystemOne has no refusal answer. If the provider refuses to answer a question, the request fails with a `502` error.
