---
title: OpenAPI
weight: 30
description: Expose OpenAPI endpoints as MCP tools in the agentgateway UI playground
---

Expose an {{< gloss "OpenAPI" >}}OpenAPI{{< /gloss >}} server on the agentgateway. Then, your OpenAPI endpoints become available as tools in the agentgateway UI playground.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. {{< reuse "agw-docs/snippets/prereq-uv.md" >}}
3. {{< reuse "agw-docs/snippets/prereq-docker.md" >}}
4. For ARM64 machines: [Install `maven`](https://maven.apache.org/install.html) to build the sample Petstore image from source.

## Set up your OpenAPI server {#openapi-server}

Start by setting up your OpenAPI server. You need an OpenAPI spec, such as a JSON or YAML file, as well as a running server instance that hosts the API. These steps use the [Swagger Petstore server](#petstore) as an example.

In your OpenAPI schema, make sure to set the URL of the server. If no URL is set, agentgateway defaults to `/`. Then, the paths in your OpenAPI schema get an extra slash concatenated, which can break requests. For example, `/api/v1/` becomes `//api/v1/`.

To avoid this issue, explicitly set the URL value to `/` in the OpenAPI schema, such as the following example.

```json
 "servers": [
    {
      "url": "/"
    }
  ]
```

### Sample Petstore server {#petstore}

Run the sample [Swagger Petstore server](https://github.com/swagger-api/swagger-petstore) locally. The following steps show use Docker and Maven as an example to pull, build, and run the Petstore server. You can also use your own OpenAPI server and update the steps accordingly.

{{< tabs >}}
{{% tab name="AMD64 machines" %}}

You can pull and run the sample Petstore server from Docker Hub.

1. Pull the Docker image for the Petstore server.

   ```sh
   docker pull swaggerapi/petstore3:unstable
   ```

2. Run the Petstore server on port 8080.

   ```sh
   docker run  --name swaggerapi-petstore3 -d -p 8080:8080 swaggerapi/petstore3:unstable
   ```

{{% /tab %}}
{{% tab name="ARM64 or other machines" %}}

Build the Docker image from the source code. The example builds the image for an ARM64 machine.

1. Clone the [Swagger Petstore repository](https://github.com/swagger-api/swagger-petstore).

   ```sh
   git clone https://github.com/swagger-api/swagger-petstore.git
   cd swagger-petstore
   ```

2. Package the project with Maven.

   ```sh
   mvn package
   ```

3. Build the Docker image for your platform.

   ```sh
   docker buildx build --platform=linux/arm64 -t swaggerapi/petstore3:arm64 .
   ```

4. Run the Petstore server on port 8080.

   ```sh
   docker run -d -p 8080:8080 swaggerapi/petstore3:arm64
   ```

{{% /tab %}}
{{< /tabs >}}

## Configure the agentgateway {#agentgateway}

From the directory where you plan to run agentgateway, download and review the OpenAPI schema for the Petstore server.

```sh
curl http://localhost:8080/api/v3/openapi.json > openapi.json
```

Then, connect agentgateway to the Petstore server. You can use the UI or a configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
1. From the directory with the `openapi.json` file, create a configuration with an empty `mcp` section, and start agentgateway. You add the OpenAPI server in the UI.
   ```sh
   cat <<'EOF' > config.yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   mcp:
     port: 3000
     targets: []
   EOF
   agentgateway -f config.yaml
   ```
2. Open [http://localhost:15000/ui/mcp/servers](http://localhost:15000/ui/mcp/servers) (**MCP** > **Servers**), and click **Add server**.
3. Enter `openapi` for the **Server name**, and select the **OpenAPI** transport.
4. Replace the **URL** with `localhost:8080`, the address of the Petstore server.
5. For **Schema source**, select **File**. Then, enter `openapi.json` for the **Schema**. A relative path resolves from the directory where you run agentgateway.

   {{< reuse-image src="img/ui-mcp-servers-add-openapi-file.png" srcDark="img/ui-mcp-servers-add-openapi-file-dark.png" alt="Add MCP server drawer for the openapi target with the OpenAPI transport, the localhost:8080 URL, and the openapi.json schema file" >}}

6. Click **Save server**.

The UI writes the same `openapi` target as the **Config file** tab. The **Config file** tab also adds a CORS policy for the UI playground. In the UI, you add that policy with **Apply CORS** when you verify the setup in the next section.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
1. Create an agentgateway configuration file that serves the Petstore API as MCP tools.

   ```sh
   cat <<'EOF' > config.yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   mcp:
     port: 3000
     policies:
       cors:
         allowOrigins:
           - "*"
         allowHeaders:
           - "*"
     targets:
     - name: openapi
       openapi:
         schema:
           file: openapi.json
         host: localhost:8080
   EOF
   ```

   * **Listener**: An HTTP listener is configured and exposed on port 3000.
   * **Backend**: An MCP backend sets up an OpenAPI server based on the Petstore sample app.
   * **OpenAPI schema**: The `openapi` target sets the schema source. You can provide the schema as a local file path, an inline string, or a remote URL. This example uses the local `openapi.json` file that you downloaded. A relative path resolves from the directory where you run agentgateway.
   * **CORS policy**: Lets the agentgateway UI playground call the MCP server later.

2. Run the agentgateway. 
   ```sh
   agentgateway -f config.yaml
   ```
{{% /tab %}}
{{< /tabs >}}

## Verify access to the Petstore APIs

1. Open the [agentgateway UI](http://localhost:15000/ui/) to view your listener and backend configuration.

2. From the navigation menu under **MCP**, click **Tool Playground**.

3. If you see a banner prompting you to allow browser access, click **Apply CORS**. This adds the UI's origin to the MCP CORS policy so the playground can open a session, and the configuration reloads automatically.

4. Click **Initialize**. The agentgateway UI opens an MCP session and lists the Petstore operations from the OpenAPI spec as tools.

5. Verify that the **Result** panel reports the discovered tools, such as `getPetById`, `findPetsByStatus`, and `addPet`. Each operation in the spec becomes one tool. An operation that sets `operationId` uses that value as the tool name. When `operationId` is omitted, the tool name comes from the HTTP method and path.

   {{< reuse-image-light src="img/agentgateway-ui-tools-openapi.png" >}}
   {{< reuse-image-dark srcDark="img/agentgateway-ui-tools-openapi-dark.png" >}}

6. Verify access to a Petstore API.
   1. From the **Tool** dropdown, select the `getInventory` tool, which returns the store's pet inventory by status and takes no parameters.
   2. Click **Call tool**.
   3. Verify that the **Result** panel returns `HTTP 200` and the inventory counts in the **Tool output**.

      {{< reuse-image-light src="img/agentgateway-ui-tools-openapi-success.png" >}}
      {{< reuse-image-dark srcDark="img/agentgateway-ui-tools-openapi-success-dark.png" >}}


## Tool names {#tool-names}

Each operation in the OpenAPI spec becomes one MCP tool. An operation that sets `operationId` uses that value as the tool name. For example, an operation with `operationId: addPet` becomes an MCP tool named `addPet`.

When an operation omits `operationId`, the tool name comes from the HTTP method and path. The derived name starts with the lowercase method. Each path segment follows with its first letter capitalized, without path parameter braces. For example, `GET /v1/products/{productId}` becomes `getV1ProductsProductId`, and `GET /files/{name}.json` becomes `getFilesName_json`. Characters outside letters, numbers, `_`, and `-` become `_`. The maximum tool-name length is 128 characters.

Two paths can produce the same tool name. For example, `GET /pet/petId` and `GET /pet/{petId}` both become `getPetPetId`. The configuration still loads, and the tool list shows the name twice. Tool calls with that name always go to the same one of the two operations, so clients cannot reach the other one. To avoid this problem, set a unique `operationId` for each operation.

Tool generation happens when the configuration loads or reloads. If an operation cannot become a tool, the configuration fails to load. For example, an operation-level cookie parameter prevents the operation from becoming a tool. The OpenAPI target ignores cookie parameters defined for a whole path. To keep tool names stable for clients, define explicit, unique `operationId` values in the OpenAPI document.

## Tool response content {#tool-response-content}

Agentgateway converts OpenAPI responses into MCP tool results or errors based on HTTP status. The `Content-Type` header and body determine the result content.

| Upstream response | MCP tool result |
| ----------------- | --------------- |
| JSON object or JSON `null` | Structured content in `structuredContent`. The `content` list also has a `text` block with the serialized JSON. |
| Other JSON value, such as an array or a string | Structured content that wraps the value in a `data` field, such as `{"data":["cat","dog"]}`. |
| Text that is not valid JSON | A `text` block with the body. |
| Binary body with an `image/*` type | An `image` block with the base64-encoded body and the response media type, such as `image/png`. |
| Binary body with an `audio/*` type | An `audio` block with the base64-encoded body and the response media type, such as `audio/wav`. |
| Any other binary body | A `resource` block with the base64-encoded body in `blob`, the response media type, and URI `tool://<tool name>`. |
| Empty body | A result with an empty `content` list. |

Binary responses without a `Content-Type` header use `application/octet-stream`.

Agentgateway treats a body as text if either condition holds:

* The `Content-Type` is `text/*`, has a `json`, `xml`, or `yaml` subtype or suffix, or is `application/javascript`, `application/x-www-form-urlencoded`, or `application/x-ndjson`.
* The body is valid UTF-8 and contains no NUL bytes, regardless of `Content-Type`.

For example, `image/svg+xml` is text because of its `xml` suffix. Agentgateway first tries to parse all text bodies as JSON, including those labeled `text/plain`.

### Error responses {#tool-response-errors}

The status code changes the result as follows:

* **`5xx` responses**: The client receives HTTP `500` with JSON-RPC error code `-32603` (internal error) and message `failed to send message`. Agentgateway logs the upstream status and body.
* **`4xx` responses**: The client receives a tool result with the same response content mapping. The result sets `isError` to `true` and omits the HTTP status code.
* **All other responses**: The client receives a tool result with the same response content mapping. The result sets `isError` to `false` and omits the HTTP status code.

To help a model handle a failed call, return an error body that describes the failure.

### Example tool results {#tool-response-examples}

These examples show how upstream responses map to MCP tool results.

* A `200` response with `Content-Type: application/json` and a JSON object body:

  ```json
  {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"{\"available\":7,\"pending\":2,\"sold\":1}"}],"structuredContent":{"available":7,"pending":2,"sold":1},"isError":false}}
  ```

* A `200` response with `Content-Type: application/json` and a JSON array body:

  ```json
  {"jsonrpc":"2.0","id":3,"result":{"content":[{"type":"text","text":"{\"data\":[\"cat\",\"dog\"]}"}],"structuredContent":{"data":["cat","dog"]},"isError":false}}
  ```

* A `200` response with `Content-Type: text/plain` and the body `OK`:

  ```json
  {"jsonrpc":"2.0","id":4,"result":{"content":[{"type":"text","text":"OK"}],"isError":false}}
  ```

* A `200` response with `Content-Type: image/png`:

  ```json
  {"jsonrpc":"2.0","id":5,"result":{"content":[{"type":"image","data":"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAA=","mimeType":"image/png"}],"isError":false}}
  ```

* A `200` response with `Content-Type: audio/wav`:

  ```json
  {"jsonrpc":"2.0","id":6,"result":{"content":[{"type":"audio","data":"UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=","mimeType":"audio/wav"}],"isError":false}}
  ```

* A `200` response with `Content-Type: application/pdf` from the `getReport` tool:

  ```json
  {"jsonrpc":"2.0","id":7,"result":{"content":[{"type":"resource","resource":{"uri":"tool://getReport","mimeType":"application/pdf","blob":"JVBERi0xLjQKJeLjz9MK"}}],"isError":false}}
  ```

* A `204` response with an empty body:

  ```json
  {"jsonrpc":"2.0","id":8,"result":{"content":[],"isError":false}}
  ```

* A `404` response with `Content-Type: text/plain` and the body `Pet not found`:

  ```json
  {"jsonrpc":"2.0","id":9,"result":{"content":[{"type":"text","text":"Pet not found"}],"isError":true}}
  ```

* A `500` response:

  ```json
  {"jsonrpc":"2.0","id":10,"error":{"code":-32603,"message":"failed to send message"}}
  ```

## Path parameters {#path-parameters}

OpenAPI path parameters are always required. In the MCP tool schema, each OpenAPI path parameter is required, even when the OpenAPI document omits `required` or sets it to `false`.

When a tool call fills a path parameter, the value must be a string or number. String values are percent-encoded before the request is forwarded to the upstream OpenAPI server.

Agentgateway rejects the tool call before it sends any request to the upstream server in the following cases:

- A required path parameter value is missing.
- A path parameter value is empty.
- A path parameter value is neither a string nor a number.
- A string value contains an empty, `.`, or `..` path segment when split on `/` or `\`.

The client receives HTTP `400` with JSON-RPC error code `-32602` (invalid params) and a message that names the parameter:

```json
{"jsonrpc":"2.0","id":2,"error":{"code":-32602,"message":"invalid request parameters: path parameter 'petId' is missing"}}
```

The agentgateway log has the same message. For example:

```console
error="mcp: invalid request parameters: path parameter 'petId' is missing"
```

## Query parameters {#query-parameters}

Agentgateway adds each operation's OpenAPI query parameters to the tool's input schema in a `query` object. Each parameter keeps its `schema` and `description` from the OpenAPI document, so MCP clients see constraints such as `enum`, `default`, and array item types. If the OpenAPI document marks a query parameter as required, the tool schema lists the parameter in `query.required` and also requires the `query` object.

For example, the Petstore `findPetsByStatus` tool has the following input schema.

```json
{
  "type": "object",
  "required": ["query"],
  "properties": {
    "query": {
      "type": "object",
      "required": ["status"],
      "properties": {
        "status": {
          "type": "string",
          "description": "Status values that need to be considered for filter",
          "default": "available",
          "enum": ["available", "pending", "sold"]
        }
      }
    }
  }
}
```

To set query parameters, pass them in the `query` object of the tool call arguments. For example, the following tool call sends `GET /api/v3/pet/findByStatus?status=available` to the Petstore server.

```json
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"findPetsByStatus","arguments":{"query":{"status":"available"}}}}
```

### Query parameter values {#query-parameter-values}

Agentgateway builds the upstream query string from the JSON type of each value in the `query` object.

| Value in `query` | Upstream query string |
| ---------------- | --------------------- |
| String | The percent-encoded value, such as `q=blue%20dog` for `"blue dog"`. An empty string sends the parameter with no value, such as `q=`. |
| Number | The number, such as `limit=0`. |
| Boolean | `true` or `false`, such as `active=false`. |
| `null` | Nothing. Agentgateway omits the parameter. |
| Array of strings, numbers, or booleans | One pair per element, such as `tags=tag1&tags=tag2` for `["tag1","tag2"]`. Agentgateway omits `null` elements. |
| Object, or an array element that is an object or array | Nothing. Agentgateway skips the value, logs a warning, and still sends the request. |

Agentgateway percent-encodes parameter names and string values. Every character except ASCII letters and numbers is encoded, including `-`, `.`, `_`, and `~`. For example, `"1.0"` becomes `1%2E0`.

A skipped value produces a warning in the agentgateway log, such as the following example.

```console
warn	mcp::upstream::openapi	Query parameter 'filter' for tool 'search' unsupported (value: Object {"color": String("red")}), skipping
```

### Limitations {#query-parameter-limitations}

* **Serialization style**: Agentgateway ignores the OpenAPI `style`, `explode`, and `allowReserved` fields, and always uses the `form` style with `explode: true`. For example, an array parameter that sets `explode: false` still becomes `ids=1&ids=2`, not `ids=1,2`, and a `deepObject` parameter is skipped. If your API expects another format, define the parameter as a string in the OpenAPI document that agentgateway loads, and describe the expected format in the parameter's `description`.
* **Validation**: Agentgateway does not validate query parameters against the tool schema. It does not reject a call that omits a required query parameter or sets a value outside an `enum`. It also forwards every key in the `query` object, including keys that the OpenAPI document does not define. Make sure that your upstream server validates its query parameters.

## Other configurations

### Schema URL

Fetch the OpenAPI schema from a remote URL. Agentgateway retrieves the schema at startup.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open [http://localhost:15000/ui/mcp/servers](http://localhost:15000/ui/mcp/servers) (**MCP** > **Servers**). For the `openapi` server that you added in [Configure the agentgateway](#agentgateway), click the **Edit server** icon.
2. For **Schema source**, select **URL**.
3. Replace the **Schema** value with the schema URL, such as `http://localhost:8080/api/v3/openapi.json`.

   {{< reuse-image src="img/ui-mcp-servers-edit-openapi-url.png" srcDark="img/ui-mcp-servers-edit-openapi-url-dark.png" alt="Edit MCP server drawer for the openapi target with the schema URL http://localhost:8080/api/v3/openapi.json" >}}

4. Click **Save server**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    cors:
      allowOrigins:
        - "*"
      allowHeaders:
        - "*"
  targets:
  - name: openapi
    openapi:
      schema:
        url: http://localhost:8080/api/v3/openapi.json
      host: localhost:8080
```
{{% /tab %}}
{{< /tabs >}}

### Inline schema

Embed the OpenAPI schema directly as an inline string.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open [http://localhost:15000/ui/mcp/servers](http://localhost:15000/ui/mcp/servers) (**MCP** > **Servers**). For the `openapi` server that you added in [Configure the agentgateway](#agentgateway), click the **Edit server** icon.
2. For **Schema source**, select **Inline**.
3. In the **Schema** editor, replace any existing value with your OpenAPI document, such as the JSON in the **Config file** tab. The editor keeps the previous schema path or URL until you replace it.

   {{< reuse-image src="img/ui-mcp-servers-edit-openapi-inline.png" srcDark="img/ui-mcp-servers-edit-openapi-inline-dark.png" alt="Edit MCP server drawer for the openapi target with an inline Petstore OpenAPI schema" >}}

4. Click **Save server**.

The UI saves the document as a multi-line string in the `schema` field, as in the **Config file** tab.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    cors:
      allowOrigins:
        - "*"
      allowHeaders:
        - "*"
  targets:
  - name: openapi
    openapi:
      schema: |
        {
          "openapi": "3.0.0",
          "info": { "title": "Petstore", "version": "1.0.0" },
          "servers": [{ "url": "/" }],
          "paths": {
            "/pet/{petId}": {
              "get": {
                "operationId": "getPetById",
                "summary": "Find pet by ID",
                "parameters": [
                  {
                    "name": "petId",
                    "in": "path",
                    "required": true,
                    "schema": { "type": "integer", "format": "int64" }
                  }
                ],
                "responses": { "200": { "description": "successful operation" } }
              }
            }
          }
        }
      host: localhost:8080
```
{{% /tab %}}
{{< /tabs >}}

### Override the schema server path {#override-schema-server-path}

By default, operation paths use the path from the OpenAPI schema's server URL. To replace that prefix without editing the schema, set a non-root path in the target's `host` URI. If the target uses `host`/`port`/`path` or `backend`, set `path` instead.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  targets:
  - name: openapi
    openapi:
      host: https://example.com/api
      schema:
        url: https://example.com/openapi.json
```

With this configuration, an operation at `/users` is forwarded to `https://example.com/api/users`. Config validation rejects paths that do not start with a single `/`. Validation also rejects paths that contain a query string, fragment, or backslash.

If the path is omitted, empty, or `/`, the target keeps using the schema's server path. To route to root when the schema has a server path, update the schema's server URL to `/`.

### Stateless sessions

OpenAPI backends are inherently stateless because they translate standard REST endpoints into MCP tools. You can set `statefulMode: stateless` on the MCP backend to skip session tracking. In stateless mode, the gateway automatically wraps each request with an initialization sequence so the upstream processes every request independently.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open [http://localhost:15000/ui/mcp/servers](http://localhost:15000/ui/mcp/servers) (**MCP** > **Servers**), and click **Settings**. Expand **MCP behavior**.
2. For **State mode**, select **Stateless**.

   {{< reuse-image src="img/ui-mcp-settings-stateless.png" srcDark="img/ui-mcp-settings-stateless-dark.png" alt="MCP servers settings drawer with the state mode set to Stateless" >}}

3. Click **Save settings**.

The UI sets `statefulMode` to `stateless`, as in the **Config file** tab. It also sets `failureMode` to `failClosed` and writes an empty `gateways` list.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
mcp:
  port: 3000
  statefulMode: stateless
  targets:
  - name: openapi
    openapi:
      schema:
        url: http://localhost:8080/api/v3/openapi.json
      host: localhost:8080
```
{{% /tab %}}
{{< /tabs >}}
