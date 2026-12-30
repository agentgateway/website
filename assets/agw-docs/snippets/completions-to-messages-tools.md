Function tools keep their `strict` setting. A tool without `parameters` is sent with an empty object schema.
The Messages format requires an object as the input of each tool call. Tool calls in the message history are converted as follows.
- The free-form input of a custom tool call is sent in an `input` field.
- Function arguments that are not a JSON object, such as arguments that a token limit cut off, are sent as `{}`. The dropped arguments are recorded in the debug log.
