Configure [Vertex AI](https://cloud.google.com/products/gemini-enterprise-agent-platform) as an LLM provider in {{< reuse "agw-docs/snippets/agentgateway.md" >}}.

## Before you begin

{{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}

## Set up access to Vertex AI

1. [Set up authentication for Vertex AI](https://docs.cloud.google.com/gemini-enterprise-agent-platform/machine-learning/authentication). Make sure to have your:
   
   - Google Cloud Project ID
   - Project location, such as `us-central1` (defaults to `global` if not specified)
   - API key or service account credentials

2. Save your Vertex AI API key as an environment variable.
   
   ```sh
   export VERTEX_AI_API_KEY=<insert your API key>
   ```

3. Create a Kubernetes secret to store your Vertex AI API key.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: v1
   kind: Secret
   metadata:
     name: vertex-ai-secret
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   type: Opaque
   stringData:
     Authorization: $VERTEX_AI_API_KEY
   EOF
   ```

4. Create an {{< reuse "agw-docs/snippets/backend.md" >}} resource to configure an LLM provider that references the AI API key secret.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: vertex-ai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         vertexai:
           model: gemini-pro
           projectId: "my-gcp-project"
           region: "us-central1"
     policies:
       auth:
         secretRef:
           name: vertex-ai-secret
   EOF
   ```
5. Create an HTTPRoute resource that routes incoming traffic to the {{< reuse "agw-docs/snippets/backend.md" >}}. The following example sets up a route. Note that {{< reuse "agw-docs/snippets/kgateway.md" >}} automatically rewrites the endpoint to the appropriate chat completion endpoint of the LLM provider for you, based on the LLM provider that you set up in the {{< reuse "agw-docs/snippets/backend.md" >}} resource.

   {{< tabs >}}
   {{% tab name="Vertex AI default" %}}
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: vertex-ai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - backendRefs:
       - name: vertex-ai
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```
   {{% /tab %}}
   {{% tab name="OpenAI-compatible v1/chat/completions" %}}
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: vertex-ai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /v1/chat/completions
       backendRefs:
       - name: vertex-ai
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```
   {{% /tab %}}
   {{% tab name="Custom route" %}}
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: vertex-ai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
       - name: agentgateway-proxy
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /vertex
       backendRefs:
       - name: vertex-ai
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```
   {{% /tab %}}
   {{< /tabs >}}
   

6. Send a request to the LLM provider API along the route that you previously created. Verify that the request succeeds and that you get back a response from the API.
   
   {{< tabs >}}
   {{% tab name="Vertex AI default" %}}
   **Cloud Provider LoadBalancer**:
   ```sh
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json  -d '{
      "model": "",
      "messages": [
        {
          "role": "user",
          "content": "Write me a short poem about Kubernetes and clouds."
        }
      ]
    }' | jq
   ```

   **Localhost**:
   ```sh
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json  -d '{
      "model": "",
      "messages": [
        {
          "role": "user",
          "content": "Write me a short poem about Kubernetes and clouds."
        }
      ]
    }' | jq
   ```
   {{% /tab %}}
   {{% tab name="OpenAI-compatible v1/chat/completions" %}}
   **Cloud Provider LoadBalancer**:
   ```sh
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json  -d '{
      "model": "",
      "messages": [
        {
          "role": "user",
          "content": "Write me a short poem about Kubernetes and clouds."
        }
      ]
    }' | jq
   ```

   **Localhost**:
   ```sh
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json  -d '{
      "model": "",
      "messages": [
        {
          "role": "user",
          "content": "Write me a short poem about Kubernetes and clouds."
        }
      ]
    }' | jq
   ```
   {{% /tab %}}
   {{% tab name="Custom route" %}}
   **Cloud Provider LoadBalancer**:
   ```sh
   curl "$INGRESS_GW_ADDRESS/vertex" -H content-type:application/json  -d '{
      "model": "",
      "messages": [
        {
          "role": "user",
          "content": "Write me a short poem about Kubernetes and clouds."
        }
      ]
    }' | jq
   ```

   **Localhost**:
   ```sh
   curl "localhost:8080/vertex" -H content-type:application/json  -d '{
      "model": "",
      "messages": [
        {
          "role": "user",
          "content": "Write me a short poem about Kubernetes and clouds."
        }
      ]
    }' | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}
   
   Example output: 
   ```json
   {
     "id": "chatcmpl-vertex-12345",
     "object": "chat.completion",
     "created": 1727967462,
     "model": "gemini-pro",
     "choices": [
       {
         "index": 0,
         "message": {
           "role": "assistant",
           "content": "In the cloud, Kubernetes reigns,\nOrchestrating pods with great care,\nContainers float like clouds,\nScaling up and down,\nAutomation everywhere."
         },
         "finish_reason": "stop"
       }
     ],
     "usage": {
       "prompt_tokens": 12,
       "completion_tokens": 28,
       "total_tokens": 40
     }
   }
   ```

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" %}}
For Vertex AI embedding models that use the native `embedContent` API, such as `gemini-embedding-2`, an OpenAI-compatible Embeddings request can set `input` to one string or an array of strings. If `input` has more than one string, the Vertex AI request uses `batchEmbedContents`. The response contains one embedding result for each input. An empty `input` array is rejected.
{{% /version %}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
## Send file content by URI {#send-file-content-by-uri}

In an OpenAI-compatible Chat Completions request, you can put a `gs://`, `http://`, or `https://` URI in a `file` content part's `file_data` or `file_id`. The request to Vertex AI uses `fileData`.

For HTTP(S) signed URLs, MIME type detection uses the extension before the query string or fragment. If the URI does not have a recognized extension, set `filename`, `mime_type`, or `content_type` on the file object.

Use the following request body with the route that you created.

```json
{
  "model": "",
  "messages": [
    {
      "role": "user",
      "content": [
        { "type": "text", "text": "Compare these documents." },
        {
          "type": "file",
          "file": {
            "file_id": "https://storage.googleapis.com/my-bucket/report.pdf?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Signature=abc"
          }
        },
        {
          "type": "file",
          "file": {
            "filename": "summary.pdf",
            "file_data": "https://example.com/download/123"
          }
        }
      ]
    }
  ]
}
```
{{% /version %}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" %}}
## Send images and files in Responses requests {#responses-images-files}

For models other than Claude, {{< reuse "agw-docs/snippets/agentgateway.md" >}} converts an OpenAI Responses request for Vertex AI to Chat Completions. Vertex AI has no Chat Completions `file` part, so the conversion sends both images and files as `image_url` parts.

- An `input_image` part must set `image_url`. Vertex AI does not accept the `original` image detail, so the conversion changes `detail: "original"` to `high`.
- An `input_file` part must carry the file as a base64 data URL, such as `data:application/pdf;base64,<base64>`, in `file_data` or `file_url`. The `filename` is not sent.

The conversion rejects a file that sets only `file_id`, a `file_data` value that is not a data URL, and a remote URL in `file_url`. It also rejects an image or file in a system, developer, or assistant message. To send a file by `gs://` or HTTPS URI, use a Chat Completions request instead, as described in [Send file content by URI](#send-file-content-by-uri).
{{% /version %}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" %}}
## Use structured outputs {#structured-outputs}

{{< reuse "agw-docs/snippets/gemini-structured-outputs.md" >}}

1. Save the request body to a file.

   ```sh
   cat > structured-request.json <<'EOF'
   {
     "model": "",
     "messages": [
       {
         "role": "user",
         "content": "Return one calendar event for tomorrow."
       }
     ],
     "response_format": {
       "type": "json_schema",
       "json_schema": {
         "name": "calendar_event",
         "strict": true,
         "schema": {
           "$defs": {
             "CalendarEvent": {
               "type": "object",
               "additionalProperties": false,
               "properties": {
                 "name": { "type": "string" },
                 "date": { "type": "string" }
               },
               "required": ["name", "date"]
             }
           },
           "type": "object",
           "additionalProperties": false,
           "properties": {
             "event": { "$ref": "#/$defs/CalendarEvent" }
           },
           "required": ["event"]
         }
       }
     }
   }
   EOF
   ```

2. Send the request. If you used the **Custom route** tab, change the path to `/vertex`.

   **Cloud Provider LoadBalancer**:
   ```sh
   curl "$INGRESS_GW_ADDRESS/v1/chat/completions" -H content-type:application/json -d @structured-request.json | jq
   ```

   **Localhost**:
   ```sh
   curl "localhost:8080/v1/chat/completions" -H content-type:application/json -d @structured-request.json | jq
   ```

   Example output, in which `content` is a JSON string that matches the schema:

   ```json
   {
     "model": "gemini-2.5-flash",
     "choices": [
       {
         "index": 0,
         "message": {
           "role": "assistant",
           "content": "{\"event\":{\"name\":\"Team sync\",\"date\":\"2026-11-25\"}}"
         },
         "finish_reason": "stop"
       }
     ],
     ...
   }
   ```
{{% /version %}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" %}}
{{< reuse "agw-docs/snippets/gemini-reasoning-effort.md" >}}
{{% /version %}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" %}}
## Filter Anthropic beta headers {#anthropic-beta-headers}

Vertex AI rejects a Claude request if the `anthropic-beta` header contains a value that Vertex AI does not support. Clients such as Claude Code send several of these values. When a `/v1/messages` or `/v1/messages/count_tokens` request reaches a Claude model on Vertex AI, {{< reuse "agw-docs/snippets/agentgateway.md" >}} removes the `anthropic-beta` values that are not on a built-in allowlist. The allowlist has the beta values that Vertex AI accepts, such as `context-1m-2025-08-07` and `interleaved-thinking-2025-05-14`.

To change the allowlist, set the `AGENTGATEWAY_VERTEX_ANTHROPIC_BETA_HEADERS` environment variable on the proxy to a comma-separated list of beta values. The list replaces the built-in allowlist. Include the `default` value to keep the built-in allowlist and add to it.

The following steps create an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource and attach it to the gateway. If the gateway already refers to an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource, add the `env` entry from step 1 to that resource instead, and skip to step 3.

1. Create an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource that sets the environment variable. The following example keeps the built-in allowlist and adds one beta value.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
   metadata:
     name: vertex-anthropic-beta
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     env:
     - name: AGENTGATEWAY_VERTEX_ANTHROPIC_BETA_HEADERS
       value: "default,my-new-beta-2026-12-01"
   EOF
   ```

2. Attach the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource to the gateway. The proxy reads the variable when it starts, so the change takes effect when the proxy pods restart with the new setting.

   ```sh
   kubectl patch gateway agentgateway-proxy \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --type merge \
     --patch '{"spec":{"infrastructure":{"parametersRef":{"group":"{{< reuse "agw-docs/snippets/group.md" >}}","kind":"{{< reuse "agw-docs/snippets/gatewayparameters.md" >}}","name":"vertex-anthropic-beta"}}}}'
   ```

   Example output:

   ```
   gateway.gateway.networking.k8s.io/agentgateway-proxy patched
   ```

3. Confirm that the proxy deployment sets the variable.

   ```sh
   kubectl get deployment agentgateway-proxy \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.spec.template.spec.containers[?(@.name=="agentgateway")].env[?(@.name=="AGENTGATEWAY_VERTEX_ANTHROPIC_BETA_HEADERS")].value}'
   ```

   Example output:

   ```
   default,my-new-beta-2026-12-01
   ```
{{% /version %}}

{{< reuse "agw-docs/snippets/agentgateway/llm-next.md" >}}
