Buffered requests to Gemini models follow different rules, because {{< reuse "agw-docs/snippets/agentgateway.md" >}} converts them to the native Gemini `generateContent` format.
- Images and files can be base64 data URLs, or `gs://`, `http://`, or `https://` URLs. Set the URL in `image_url` or `file_url`. A remote URL is sent as Gemini `fileData`.
- The MIME type of a remote URL comes from its file extension. An `http://` or `https://` image URL without a known extension is sent as `image/jpeg`. A `gs://` image or a file without a known extension returns a `400` error.
- An image or file that sets only `file_id` returns a `400` error.
- Custom tool call history returns a `400` error, because Gemini function calls take object arguments.
