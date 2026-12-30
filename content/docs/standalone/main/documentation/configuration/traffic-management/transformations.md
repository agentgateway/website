---
title: Transformations
weight: 12
description: Modify header and body information for requests and responses. 
---

Attaches to: {{< badge content="Listener" path="/documentation/configuration/listeners/">}} {{< badge content="Route" path="/documentation/configuration/routes/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

Agentgateway uses {{< gloss "Transformation" >}}transformation{{< /gloss >}} templates that are written in {{< gloss "CEL (Common Expression Language)" >}}Common Expression Language (CEL){{< /gloss >}}. CEL is a fast, portable, and safely executable language that goes beyond declarative configurations. CEL lets you develop more complex expressions in a readable, developer-friendly syntax.

To learn more about how to use CEL, refer to the following resources:

- [cel.dev tutorial](https://cel.dev/tutorials/cel-get-started-tutorial)
- [Agentgateway reference docs](https://agentgateway.dev/docs/standalone/latest/reference/cel/)

> [!NOTE]
> Try out CEL expressions in the built-in [CEL playground]({{< link-hextra path="/reference/cel/playground/" >}}) in the agentgateway UI before using them in your configuration.

### Header transformation

You can add, set, or remove request and response headers with agentgateway's transformation policies. 

> [!NOTE]
> To provide a specific string value, add your string in single quotes `'` followed by double quotes `"`. This way, the string is interpreted as a string value. If you provide the value without quotes or with double quotes only, it is interpreted as a CEL expression. 

#### Route-level header transformation

Transform headers after route selection. You can configure the transformation in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `transformations` policy as the **Simplified (LLM)** example in the **Config file** tab.

1. Create a configuration with an LLM model, but no transformation policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   ui: {}
   llm:
     models:
     - name: "*"
       provider: openAI
       params:
         apiKey: "$OPEN_AI_APIKEY"
   ```
2. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

3. Open [http://localhost:4000/ui/llm/policies](http://localhost:4000/ui/llm/policies) (**LLM** > **Policies**), and click **Transformations**.
4. Expand **Request transformations**. In **Headers**, configure one row for each of the following headers. For each row, open the operation list, which shows **Set** by default, and select **Add another value**. Then, enter the header name and the CEL expression. For another row, click **Add header**.
   1. `x-request-path` with `request.path`
   2. `x-client-ip` with `source.address`

   {{< reuse-image src="img/ui-llm-policy-transformations.png" srcDark="img/ui-llm-policy-transformations-dark.png" alt="Transformations drawer with the request section setting the x-request-path and x-client-ip headers" >}}

5. Expand **Response transformations**. In **Headers**, configure the following rows in the same way.
   1. Select **Add another value**, and enter `x-response-code` and `string(response.code)`.
   2. Select **Remove**, and enter `server`.
   3. Select **Remove**, and enter `x-content-type-options`.

   {{< reuse-image src="img/ui-llm-policy-transformations-response.png" srcDark="img/ui-llm-policy-transformations-response-dark.png" alt="Transformations drawer with the response section setting the x-response-code header and removing two headers" >}}

6. Click **Save policy**.

You can also add a transformation policy in **MCP** > **Policies**, or in the **Route policies** section of a named route in **Traffic** > **Routes**. The **Routing-based** example uses an inline `ai` backend, which the UI edits only as raw YAML. For that example, use the **Config file** tab.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    transformations:
      request:
        add:
          x-request-path: request.path
          x-client-ip: source.address
      response:
        add:
          x-response-code: 'string(response.code)'
        remove:
        - server
        - x-content-type-options
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPEN_AI_APIKEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    transformations:
      request:
        add:
          x-request-path: request.path
          x-client-ip: source.address
      response:
        add:
          x-response-code: 'string(response.code)'
        remove:
        - server
        - x-content-type-options
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - ai:
     name: openai
     provider:
       openAI:
         # Optional; overrides the model in requests
         model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
  policies:
    backendAuth:
      key: "$OPEN_AI_APIKEY"
    cors:
      allowOrigins:
        - "*"
      allowHeaders:
        - "*"
    transformations:
      request:
        add:
          x-request-path: request.path
          x-client-ip: source.address
      response:
        add:
          x-response-code: 'string(response.code)'
        remove:
        - server
        - x-content-type-options
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

For streamed LLM responses, response transformations can read request-side LLM fields such as `llm.provider`, `llm.requestModel`, and `llm.streaming`. Response-derived fields such as `llm.responseModel` are unavailable until the stream is parsed.

#### Listener-level header transformation

Transform headers before route selection by attaching the policy at the listener level:

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `transformations` policy as the **Simplified (LLM)** example in the **Config file** tab.

1. Create a configuration with an LLM model, but no transformation policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   ui: {}
   llm:
     models:
     - name: "*"
       provider: openAI
       params:
         apiKey: "$OPEN_AI_APIKEY"
   ```
2. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

3. Open [http://localhost:4000/ui/llm/policies](http://localhost:4000/ui/llm/policies) (**LLM** > **Policies**), and click **Transformations**.
4. Expand **Request transformations**. In **Headers**, open the operation list, which shows **Set** by default, and select **Add another value**. Enter `x-gateway` for the header name and `"agentgateway"` for the CEL expression. The double quotes make the value a string. The UI saves the value as `'"agentgateway"'`.

   {{< reuse-image src="img/ui-llm-policy-transformations-listener.png" srcDark="img/ui-llm-policy-transformations-listener-dark.png" alt="Transformations drawer with the request section setting the x-gateway header" >}}

5. Click **Save policy**.

For the **Routing-based** example, add the policy at the gateway level instead.

1. Open **Traffic** > **Gateways**, and click the **Edit gateway** icon for the `default` gateway.
2. Click **Gateway policies**, and then click **Transformations**.
3. Expand **Request transformations**, and add the `x-gateway` header in the same way. Then, click **Save**.
4. Click the **Back** icon to return to the gateway, and click **Save gateway**.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    transformations:
      request:
        add:
          x-gateway: '"agentgateway"'
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPEN_AI_APIKEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    transformations:
      request:
        add:
          x-gateway: '"agentgateway"'
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
    transformations:
      request:
        add:
          x-gateway: '"agentgateway"'
routes:
- policies:
    backendAuth:
      key: "$OPEN_AI_APIKEY"
  backends:
  - ai:
     name: openai
     provider:
       openAI:
         model: {{< reuse "agw-docs/snippets/openai-model.md" >}}
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

### Body transformation

You can provide a custom body for a request or response. 

When the `body` CEL expression returns a string or bytes value, the result replaces the original body. When the expression returns `null`, the original body is left unchanged. To send JSON `null`, return the string `"null"`. To clear the body, return an empty string. If the expression fails, the transformation returns an error before the body is replaced.

> [!NOTE]
> To provide a specific string value, add your string in single quotes `'` followed by double quotes `"`. This way, the string is interpreted as a string value. If you provide the value without quotes or with double quotes only, it is interpreted as a CEL expression. 

{{< tabs >}}
{{% tab name="UI" %}}
The following steps add the same `transformations` policy as the **Simplified (LLM)** example in the **Config file** tab.

1. Create a configuration with an LLM model, but no transformation policy. You add the policy in the UI.
   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   ui: {}
   llm:
     models:
     - name: "*"
       provider: openAI
       params:
         apiKey: "$OPEN_AI_APIKEY"
   ```
2. Start agentgateway with this configuration.

   {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}

   ```sh
   agentgateway -f config.yaml
   ```

3. Open [http://localhost:4000/ui/llm/policies](http://localhost:4000/ui/llm/policies) (**LLM** > **Policies**), and click **Transformations**.
4. Expand **Request transformations**, and enter `"Hello " + default(request.headers["x-user-name"], "guest")` for the **Body expression**.
5. Expand **Response transformations**, and enter `"Response code: " + string(response.code)` for the **Body expression**.
6. Click **Save policy**.

The UI saves each body expression as a single-quoted string instead of a `|` block. Both forms set the same expression.
{{% /tab %}}
{{% tab name="Config file" %}}
{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    transformations:
      request:
        body: |
          "Hello " + default(request.headers["x-user-name"], "guest")
      response:
        body: |
          "Response code: " + string(response.code)
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPEN_AI_APIKEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    transformations:
      request:
        body: |
          "Hello " + default(request.headers["x-user-name"], "guest")
      response:
        body: |
          "Response code: " + string(response.code)
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- policies:
    transformations:
      request:
        body: |
          "Hello " + default(request.headers["x-user-name"], "guest")
      response:
        body: |
          "Response code: " + string(response.code)
  backends:
  - host: localhost:8080
```
{{< /tab >}}
{{< /tabs >}}
{{% /tab %}}
{{< /tabs >}}

## Conditional execution

To run a transformation only when a CEL expression matches, use the `conditional` field. For example, you can transform internal traffic only and leave external traffic untouched. For details, see [Conditional policies]({{< link-hextra path="/documentation/configuration/policies/conditional-policies" >}}).

