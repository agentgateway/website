Configure [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) as an LLM provider in {{< reuse "agw-docs/snippets/agentgateway.md" >}}. Workers AI serves models through OpenAI-compatible endpoints in your Cloudflare account.

You can connect to Workers AI with an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} or an {{< reuse "agw-docs/snippets/backend.md" >}}. The `WorkersAI` model preset sends Chat Completions and Embeddings requests, and converts Messages and Responses requests to Chat Completions. Workers AI model names start with `@cf/`, such as `@cf/meta/llama-3.1-8b-instruct`.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. To use the {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} approach, allow the `{{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}` route kind on the `http` listener of the `agentgateway-proxy` Gateway. For the steps, see [Enable LLM serving on a listener]({{< link-hextra path="/documentation/llm/models/serve/#enable-llm-serving-on-a-listener" >}}).

## Set up provider credentials

Store your Cloudflare API token in a Secret. The model and backend examples both reference this Secret.

1. Get your Cloudflare account ID and an API token that can use Workers AI. For steps, see the [Cloudflare docs](https://developers.cloudflare.com/workers-ai/get-started/rest-api/).

2. Save the values in environment variables.

   ```sh
   export CLOUDFLARE_API_TOKEN='<your-api-token>'
   export CLOUDFLARE_ACCOUNT_ID='<your-account-id>'
   ```

3. Create a Kubernetes Secret to store the token.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: v1
   kind: Secret
   metadata:
     name: workersai-secret
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   type: Opaque
   stringData:
     Authorization: $CLOUDFLARE_API_TOKEN
   EOF
   ```

## Send requests with an {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} {#workersai-model}

The model attaches directly to the Gateway listener, so you do not create an {{< reuse "agw-docs/snippets/backend.md" >}} or an HTTPRoute.

1. Create the following {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} resource.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/agentgatewaymodel-api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}}
   metadata:
     name: workersai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
       sectionName: http
     match:
       model: "@cf/*"
     provider: WorkersAI
     baseURL: https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/ai/v1
     policies:
       auth:
         secretRef:
           name: workersai-secret
   EOF
   ```

   {{% reuse "agw-docs/snippets/review-table.md" %}} For more information, see the [API docs]({{< link-hextra path="/reference/api/#agentgatewaymodelspec" >}}).

   | Setting | Description |
   |---------|-------------|
   | `spec.match.model` | The model names that clients send in requests. The gateway forwards the same name to Workers AI. |
   | `spec.provider` | The LLM provider, set to `WorkersAI`. |
   | `spec.baseURL` | Required. The OpenAI-compatible base URL of your Cloudflare account. The URL includes your account ID, so the provider has no default. Without this field, the `ResolvedRefs` condition of the model is `False`, with the message `workersai requires baseURL`. |
   | `spec.policies.auth.secretRef` | The Secret that holds your Cloudflare API token. |

2. Send a Chat Completions request.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl "http://$INGRESS_GW_ADDRESS/v1/chat/completions" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "@cf/meta/llama-3.1-8b-instruct",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl "localhost:8080/v1/chat/completions" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "@cf/meta/llama-3.1-8b-instruct",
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
     -d '{"model": "@cf/baai/bge-base-en-v1.5", "input": "Retrieval-augmented generation"}' | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl "localhost:8080/v1/embeddings" \
     -H 'Content-Type: application/json' \
     -d '{"model": "@cf/baai/bge-base-en-v1.5", "input": "Retrieval-augmented generation"}' | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Send requests with an {{< reuse "agw-docs/snippets/backend.md" >}} {#workersai-backend}

Use this approach to select the backend with an HTTPRoute.

1. Create an {{< reuse "agw-docs/snippets/backend.md" >}}. The {{< reuse "agw-docs/snippets/backend.md" >}} API has no Workers AI type, so point the `openai` provider at your Cloudflare account. This approach sends Chat Completions requests only.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   metadata:
     name: workersai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ai:
       provider:
         openai:
           model: "@cf/meta/llama-3.1-8b-instruct"
         host: api.cloudflare.com
         port: 443
         path: /client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/ai/v1/chat/completions
     policies:
       auth:
         secretRef:
           name: workersai-secret
       tls:
         sni: api.cloudflare.com
   EOF
   ```

2. Create an HTTPRoute that routes requests on the `/workersai` path to the {{< reuse "agw-docs/snippets/backend.md" >}}.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: workersai
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     parentRefs:
     - name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /workersai
       backendRefs:
       - name: workersai
         namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
         group: {{< reuse "agw-docs/snippets/group.md" >}}
         kind: {{< reuse "agw-docs/snippets/backend.md" >}}
   EOF
   ```

3. Send a Chat Completions request to the route.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl "http://$INGRESS_GW_ADDRESS/workersai" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "@cf/meta/llama-3.1-8b-instruct",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl "localhost:8080/workersai" \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "@cf/meta/llama-3.1-8b-instruct",
       "messages": [{"role": "user", "content": "Explain retrieval-augmented generation in one sentence."}]
     }' | jq
   ```
   {{% /tab %}}
   {{< /tabs >}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/agentgatewaymodel.md" >}} workersai -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete HTTPRoute workersai -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete {{< reuse "agw-docs/snippets/backend.md" >}} workersai -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret workersai-secret -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
