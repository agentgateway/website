Configure [Databricks](https://docs.databricks.com/aws/en/ai-gateway/) as an LLM provider in {{< reuse "agw-docs/snippets/agentgateway.md" >}}. Requests go to the AI Gateway endpoints of your Databricks workspace.

You can connect to Databricks with an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} or an {{< reuse "agw-docs/snippets/backend.md" >}}. Databricks model names are Unity Catalog names, such as `system.ai.claude-sonnet-4-5`.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. To use the {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} approach, allow the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` route kind on the `http` listener of the `agentgateway-proxy` Gateway. For the steps, see [Enable LLM serving on a listener]({{< link-hextra path="/documentation/llm/models/serve/#enable-llm-serving-on-a-listener" >}}).

## Set up provider credentials

Store your Databricks access token in a Secret. The model and backend examples both reference this Secret.

1. Create a Databricks access token that can query the models.

2. Save the token and your workspace host in environment variables.

   ```sh
   export DATABRICKS_TOKEN='<your-access-token>'
   export DATABRICKS_WORKSPACE='my-workspace.cloud.databricks.com'
   ```

3. Create a Kubernetes Secret to store the token.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: v1
   kind: Secret
   metadata:
     name: databricks-secret
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   type: Opaque
   stringData:
     Authorization: $DATABRICKS_TOKEN
   EOF
   ```

## Send requests with an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} {#databricks-model}

The model attaches directly to the Gateway listener, so you do not create an {{< reuse "agw-docs/snippets/backend.md" >}} or an HTTPRoute.

1. Create the following {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} resource.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
   metadata:
     name: databricks
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
       sectionName: http
     match:
       model: "system.ai.*"
     provider: Databricks
     databricks:
       workspace: $DATABRICKS_WORKSPACE
     policies:
       auth:
         secretRef:
           name: databricks-secret
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}} For more information, see the [API docs]({{< link-hextra path="/reference/api/#agentgatewaymodelspec" >}}).

   | Setting | Description |
   |---------|-------------|
   | `spec.match.model` | The model names that clients send in requests. The gateway forwards the same name to Databricks. |
   | `spec.provider` | The LLM provider, set to `Databricks`. |
   | `spec.databricks.workspace` | Required. Your workspace host, or the workspace URL. |
   | `spec.policies.auth.secretRef` | The Secret that holds your Databricks access token. |

2. Send a Chat Completions request.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl "http://$INGRESS_GW_ADDRESS/v1/chat/completions" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "system.ai.claude-sonnet-4-5",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl "localhost:8080/v1/chat/completions" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "system.ai.claude-sonnet-4-5",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}

3. Send an Embeddings request.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl "http://$INGRESS_GW_ADDRESS/v1/embeddings" \
     -H 'Content-Type: application/json' \
     -d '{"model": "system.ai.gte-large-en", "input": "Retrieval-augmented generation"}' | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl "localhost:8080/v1/embeddings" \
     -H 'Content-Type: application/json' \
     -d '{"model": "system.ai.gte-large-en", "input": "Retrieval-augmented generation"}' | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Send requests with an {{< reuse "agw-docs/snippets/backend.md" >}} {#databricks-backend}

Use this approach to select the backend with an HTTPRoute.

1. Create an {{< reuse "agw-docs/snippets/backend.md" >}}. The optional `model` field sends every request to one model.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: databricks
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         databricks:
           workspace: $DATABRICKS_WORKSPACE
           model: system.ai.claude-sonnet-4-5
     policies:
       auth:
         secretRef:
           name: databricks-secret
   EOF
   ```

2. Create an HTTPRoute that routes requests on the `/databricks` path to the {{< reuse "agw-docs/snippets/backend.md" >}}.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: databricks
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /databricks
       backendRefs:
       - name: databricks
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

3. Send a Chat Completions request to the route.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl "http://$INGRESS_GW_ADDRESS/databricks" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "system.ai.claude-sonnet-4-5",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl "localhost:8080/databricks" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "system.ai.claude-sonnet-4-5",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Endpoints by model family {#model-families}

The gateway picks the Databricks endpoint from the client request format and the model family. It reads the family from the last part of the model name. A `databricks-` prefix on that part is ignored.

| Model family | Chat Completions | Messages | Responses |
| -- | -- | -- | -- |
| Claude, `claude*` | Converted to Messages | Sent as Messages | Sent as Responses |
| Gemini, `gemini*` | Converted to `generateContent` | Converted to `generateContent`, or to Responses when streamed | Sent as Responses |
| All others | Sent as Chat Completions | Converted to Responses | Sent as Responses |

Embeddings requests are sent to Databricks without conversion. Token counts are local estimates. Rerank requests are rejected with a `400` response.

If you create your own model service in Unity Catalog, its name might not start with the family. The gateway then handles the model as one of the other models.

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} databricks -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete HTTPRoute databricks -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} databricks -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret databricks-secret -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
