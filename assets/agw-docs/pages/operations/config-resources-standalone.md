Manage agentgateway resources such as API keys at runtime through the config resource API, without restarting the proxy.{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}} Use `agctl standalone` to manage the resources from the command line, or call the API directly.{{< /version >}}

## About

Agentgateway serves a config resource API for reading and writing config resources at runtime, such as virtual API keys, models, routes, and policies. The UI calls this same API, so you can create, update, and revoke API keys from a script instead of the browser. For more information about where the UI and its API are served, see [Launch the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}).

The config resource API is served wherever the UI is served, and the admin address always keeps a copy of it.

What `config.storage.mode` changes is where a write is stored, and whether the API lists the resource afterward. {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}In `file` mode, agentgateway writes the resource into your config file, and a list request returns an empty array. In `hybrid` mode, agentgateway stores the resource in the database and the API lists it.{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}In `file` mode, agentgateway writes the resource into your config file, and a list request returns the resources from that file. In `hybrid` mode, agentgateway stores the resource in the database, and a list request returns {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}the resources from the database only, not from the baseline file.{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}the resources from both the baseline file and the database.{{< /version >}}{{< /version >}} For each mode, what the database holds, and how the modes differ per installation method, see [Storage modes]({{< link-hextra path="/documentation/setup/storage/" >}}).

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
{{< reuse "agw-docs/snippets/standalone-hybrid-env-expansion.md" >}}
{{< /version >}}

The rest of this guide uses `hybrid` mode, which supports the full set of operations.

> [!WARNING]
> The admin address (`127.0.0.1:15000` by default) has **no authentication**. Anyone who can reach it can list, create, update, or delete keys. Keep the admin address bound to localhost, which is the default, and never expose it externally.

> [!NOTE]
> Serving the UI on a gateway and applying an `oidc` policy, as described in [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), protects the UI on that gateway's port only. The admin address continues to serve this API with no authentication. Network isolation remains the control for the admin address.

## Before you begin

1. Set `config.storage.mode` to `hybrid` and give agentgateway a database in `config.database.url`. A `sqlite://` URL creates the file for you, and a `postgres://` URL is also supported. For more information, see [Database]({{< link-hextra path="/documentation/setup/database/" >}}).
2. Add an `apiKey` policy to `llm.policies`. Agentgateway merges database-backed keys into this policy, so the policy must exist before you create a key. Set `keys` to an empty array to start with no keys in the file. Without the policy, a create returns `409` with the message `DB-backed API keys require llm.policies.apiKey`.

   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   config:
     adminAddr: "127.0.0.1:15000"
     storage:
       mode: hybrid
     database:
       url: "sqlite://./agentgateway.db"
   llm:
     policies:
       apiKey:
         mode: strict
         keys: []
     models:
     - name: "*"
       provider: openAI
       params:
         apiKey: "$OPENAI_API_KEY"
   ```

3. Verify the config and start agentgateway.

   ```sh
   agentgateway --validate-only -f config.yaml
   agentgateway -f config.yaml
   ```

For more information about API key authentication and the `apiKey` policy fields, see [Virtual keys]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys" >}}).

## Resource kinds

A resource kind is written with dots, such as `llm.apiKey`. A bare name such as `apiKey` returns `unsupported config resource kind: apiKey`.

Agentgateway supports the following resource kinds. No other kind is accepted.

| Config section | Resource kinds |
| -- | -- |
| Model catalog | `modelCatalog` |
| LLM | `llm.provider`, `llm.model`, `llm.virtualModel`, `llm.apiKey`, `llm.policy`{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}, `llm.settings`{{< /version >}} |
| MCP | `mcp.target`, `mcp.policy`, `mcp.settings` |
| Traffic | `traffic.gateway`, `traffic.route`, `traffic.tcpRoute` |
| UI | `ui.policy` |{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
| Frontend | `frontend.policy` |{{< /version >}}

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
Each kind maps to a top-level config section. For example, the `mcp.target` kind manages the entries in `mcp.targets`. An MCP target that you define inline in `routes[].backends` belongs to its `traffic.route` resource instead. Likewise, inline model and route policies belong to the resource that contains them.

{{< version exclude-if="1.5.x,1.6.x,1.7.x" >}}
In `hybrid` mode, an `llm.policy` resource can create `llm.policies` in the merged configuration even when the baseline file does not have an `llm` section or `llm.settings` resource.
{{< /version >}}

The `llm.settings` and `mcp.settings` kinds each hold one resource, with the ID `default`, that sets the top-level fields of its section. Each kind accepts the following fields:

* `llm.settings`: `gateways`, `port`, and `tls`.
* `mcp.settings`: `gateways`, `port`, `statefulMode`, `prefixMode`, `failureMode`, `sseKeepAlive`, `dnsRebindingProtection`, and `server`.

A write that includes any other field returns `400` with a message such as `mcp.settings/default contains unsupported field: <field>`.

In `hybrid` mode, a settings field that the config file sets is file-owned. A write that changes a file-owned field returns `409`, for example `file-owned mcp.settings/default field cannot be updated in hybrid mode: statefulMode`. A write that repeats the value from the file succeeds, and agentgateway drops that field from the stored resource.

The conflict can also happen in the other order. If you save a field through the UI or API and later add the same field to the config file, agentgateway reports `config resource mcp.settings/default field <field> conflicts with file-owned configuration` when it combines the file and the stored resources. To resolve the conflict, remove the field from either the config file or the stored resource.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
### Config resource schema {#config-resource-schema}

To find the JSON shape that each resource kind accepts, open the [configuration schema]({{< reuse "agw-docs/snippets/schema.md" >}}). The schema defines each kind under `$defs`, with the kind as the name, such as `$defs/mcp.target`. For policy resources, choose the schema option whose title matches the resource ID, such as `cors` or `mcpAuthorization`.

### MCP endpoint resources {#mcp-endpoint-resources}

The `mcp.endpoints` list serves MCP targets on more than one path. Each endpoint has its own `path`, `targets`, and `policies`, and can override the top-level MCP settings. The top-level `mcp.targets` stay on the default `/mcp` endpoint. Endpoints share the gateway binding of the `mcp` section, so `mcp.endpoints` requires `mcp.gateways` and cannot be used with `mcp.port`. If you omit both fields and a gateway named `default` exists, the `mcp` section attaches to that gateway.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
mcp:
  gateways: [default]
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
  endpoints:
  - path: /sales/mcp
    statefulMode: stateless
    targets:
    - name: crm
      stdio:
        cmd: npx
        args: ["@modelcontextprotocol/server-everything"]
```

| Field | Description |
| -- | -- |
| `mcp.gateways` | The gateways that serve the default `/mcp` endpoint and every endpoint in `mcp.endpoints`. |
| `mcp.endpoints[].path` | The path that the endpoint is served under. |
| `mcp.endpoints[].targets` | The MCP targets of the endpoint. |
| `mcp.endpoints[].statefulMode` | An endpoint setting that overrides the top-level `mcp.statefulMode`. Endpoints also accept `prefixMode`, `failureMode`, `sseKeepAlive`, `dnsRebindingProtection`, `server`, and `policies`. |

An endpoint path must start with `/`, cannot be `/` alone, and must not contain `?` or `#`. In the config file, a trailing `/` is removed, so `/sales/mcp/` serves `/sales/mcp`. A path must not overlap another endpoint, `/.well-known`, `/sse`, or the UI and LLM paths on the same listener.

You manage endpoint-scoped targets, policies, and settings through the config resource API. Use the top-level ID for the default `/mcp` endpoint. Use `<endpoint-path>:<name>` for an endpoint target or policy. Use the endpoint path as the ID for `mcp.settings`.

| Resource | ID | Value |
| -- | -- | -- |
| Top-level MCP target | `<name>` | The target under `mcp.targets[]`. |
| Endpoint MCP target | `<endpoint-path>:<name>` | The target under `mcp.endpoints[].targets[]`, with `endpoint: <endpoint-path>`. |
| Top-level MCP policy | `<policy-name>` | The policy under `mcp.policies`. |
| Endpoint MCP policy | `<endpoint-path>:<policy-name>` | The policy under `mcp.endpoints[].policies`. |
| Top-level MCP settings | `default` | The top-level fields that the `mcp.settings` kind accepts. |
| Endpoint MCP settings | `<endpoint-path>` | The endpoint `statefulMode`, `prefixMode`, `failureMode`, `sseKeepAlive`, `dnsRebindingProtection`, and `server` fields, with `endpoint: <endpoint-path>`. An endpoint cannot set `gateways` or `port`. |

For example, an `mcp.target` resource with the value `{"name": "crm", "endpoint": "/sales/mcp", ...}` has the ID `/sales/mcp:crm`, and writes a target named `crm` into the `/sales/mcp` endpoint. A write that creates endpoint-scoped resources also creates the matching `mcp.endpoints[]` entry when needed. In a resource, the `endpoint` value must start with `/` and must not end with `/`. Otherwise, the write returns `400`.
{{< /version >}}

{{< reuse "agw-docs/snippets/standalone-config-resource-labels.md" >}}

## Manage resources with agctl {#agctl}

Use `agctl standalone` to list, apply, and delete resources from the command line. The CLI calls the same config resource API as the `curl` examples in [Manage API keys](#manage-api-keys). Before you begin, [install agctl]({{< link-hextra path="/documentation/operations/agctl/" >}}) at the same version as your gateway.

### Connect to a gateway {#connect}

By default, `agctl standalone` connects to `http://localhost:15000`, which is the default admin address. To connect to another API address, use the `--address` flag. For example, the generated Docker configuration serves the UI and its API on the published gateway port `4000`.

```sh
agctl standalone --address http://localhost:4000 get all
```

Use the base URL of the server, without `/ui` or `/api`. For Helm installations, [port-forward the admin address]({{< link-hextra path="/documentation/setup/storage/#helm" >}}) before you run the CLI.

> [!TIP]
> To reuse an address across commands, set `AGCTL_STANDALONE_ADDRESS`.
>
> ```sh
> export AGCTL_STANDALONE_ADDRESS=http://localhost:15000
> agctl standalone get all
> ```

#### Save connection profiles

Use named profiles to manage several standalone gateways. The CLI reads the file in `$AGCTL_CONFIG`. If the variable is not set, the CLI reads `agctl/config.yaml` in the user configuration directory of your operating system. On Linux, this file is typically `~/.config/agctl/config.yaml`. On macOS, the file is `~/Library/Application Support/agctl/config.yaml`.

1. Create a CLI configuration file. This file is separate from the configuration file that agentgateway reads.

   ```sh
   cat <<'EOF' > agctl.yaml
   current: local
   gateways:
     local:
       url: http://localhost:15000
     container:
       url: http://localhost:4000
   EOF
   export AGCTL_CONFIG="$PWD/agctl.yaml"
   ```

2. Select a profile with the `--gateway` flag. The flag refers to a CLI connection profile, not to a traffic gateway resource or a Kubernetes Gateway.

   ```sh
   agctl standalone --gateway local get all
   ```

The CLI selects the address in the following order: `--gateway`, `--address`, `AGCTL_STANDALONE_ADDRESS`, the current profile, and then `http://localhost:15000`. You cannot combine the `--gateway` and `--address` flags.

For an authenticated API, configure an `exec` credential plugin in the profile. The plugin uses the Kubernetes exec credential schema and supplies the credentials for each HTTP request. The authentication policy of the API must accept those credentials. A browser login session does not authenticate the CLI. For a profile example, see the [`agctl standalone` reference]({{< link-hextra path="/reference/agctl/agctl-standalone/" >}}). For API authentication policies, see [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}).

### Storage behavior {#storage-behavior}

The CLI follows the `config.storage.mode` setting of the gateway.

| Mode | What `get` lists | Where `apply`, `delete`, and `keys create` write |
| -- | -- | -- |
| `file` | The resources in the local configuration file. | The configuration file, which must be writable. Agentgateway reloads the changes. |
| `hybrid` | {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}The resources in the database. The baseline file is not included.{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}The resources in the baseline file and in the database.{{< /version >}} | The database. File-owned resources stay in the baseline file, and agentgateway can reject a write that conflicts with them. |
| `readOnly` | The resources in the local configuration file. | Nowhere. Agentgateway rejects writes with a `403` status. |

The standalone Helm chart uses the `readonly` mode by default, which mounts a ConfigMap that the proxy cannot write. To manage resources with the CLI, use the `database` mode of the chart. For setup and ownership rules, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}).

The `get all` command lists resources. It is not a full configuration backup. In file mode, the list omits singleton settings and the model catalog.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}} The `llm.settings` and `mcp.settings` kinds are an exception. For each kind, `get all` lists the fields that are set in the configuration file. For `mcp.settings`, `get all` also lists each endpoint in `mcp.endpoints` that sets an endpoint setting, such as `statefulMode`.{{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}} In hybrid mode, the list omits the baseline file.{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}} In hybrid mode, the list includes the baseline file resources, with the same omissions as file mode.{{< /version >}} Startup settings and legacy `binds` configuration are not CLI resources. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}For the merged configuration, use the `/api/config/effective` endpoint.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}To read the configuration file, use the `/api/config/raw` endpoint. No endpoint returns the file and the database resources as one merged document.{{< /version >}} For the runtime configuration that the proxy loaded, see [Inspect config]({{< link-hextra path="/documentation/operations/inspect-config/" >}}).

### List resources

Use the `get` command to inspect the resources that the API manages. To narrow the result, add a resource kind, and then a resource name or ID. For structured output, add `-o yaml` or `-o json`. The CLI accepts both singular and plural kinds, such as `llm.model` and `llm.models`.

```sh
agctl standalone get all
agctl standalone get llm.apiKey
agctl standalone get llm.apiKey <name-or-id> -o yaml
```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
The JSON and YAML outputs include a server-managed `uid` for each resource that agentgateway stores. Use the `uid` value to identify the same resource across updates and renames. If you delete and recreate the resource, the new resource gets a different `uid`. A resource from the config file has no `uid`.

Each resource also has a `source` field. The value is `file` for a resource from the config file, and `database` for a resource that agentgateway stores. The table output shows the value in the `SOURCE` column. To list the resources from one source only, add `--source file` or `--source database`.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
File-backed HTTP and TCP routes that do not have a name use position IDs, such as `@index:0`.
{{< /version >}}

The `--no-metadata` flag omits the `uid` and the other server-managed fields, which are `source`, `revision`, `createdAt`, and `updatedAt`. It also omits the `id`, except for API keys and policies.
{{< /version >}}

### Apply resources {#apply}

Apply YAML or JSON resource documents to add or update configuration. Each document has a `kind` and a `value`. To update an existing API key or policy, also include its `id`.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}} The API rejects any other top-level field instead of ignoring it.{{< /version >}} This format differs from a complete agentgateway configuration file.

1. Create a model resource. This example uses Ollama on the gateway host. Before you send requests to the model, [install Ollama and pull the model]({{< link-hextra path="/integrations/llm/providers/ollama/" >}}).

   ```sh
   cat <<'EOF' > model.yaml
   kind: llm.model
   value:
     name: example-model
     provider: ollama
     params:
       model: llama3.2
   EOF
   ```

   | Field | Description |
   | -- | -- |
   | `kind` | The resource kind. |
   | `value.name` | The model name that clients request through agentgateway. |
   | `value.provider` | The provider type, or a reference to a configured provider. |
   | `value.params.model` | The model name that agentgateway sends to the provider. |

2. Apply the resource to the running gateway.

   ```sh
   agctl standalone apply -f model.yaml
   ```

   Example output:

   ```text
   llm.model/example-model created
   ```

3. Verify the resource.

   ```sh
   agctl standalone get llm.model
   ```

   Example output:

   ```text
   NAME           PROVIDER  MODEL     ID
   example-model  ollama    llama3.2  example-model
   ```

To apply several resources at once, separate the YAML documents with `---`. To read the documents from stdin, use `-f -`. The CLI applies providers before models, and API key policies before keys. Each write is separate, so an error can leave the earlier writes applied. Fix the failed resource and apply the file again.

The `apply` command creates and updates the resources in the file. It does not delete the resources that the file omits. Within a resource, send the complete `value` that you want to keep. To remove a resource, use the `delete` command.

### Update a resource {#update}

Export a resource, edit its value, and apply it again.

1. Export the model without the server-managed metadata fields.

   {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
   ```sh
   agctl standalone get llm.model example-model -o yaml --no-metadata > model.yaml
   ```
   {{< /version >}}
   {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
   In `hybrid` mode, also add `--source database` so that the export contains only the stored resource.

   ```sh
   agctl standalone get llm.model example-model -o yaml --no-metadata --source database > model.yaml
   ```
   {{< /version >}}

2. Edit `model.yaml`. For example, change `value.params.model` to another model that your Ollama instance serves. Keep `value.name` unchanged so that the CLI updates the same model.
3. Apply the edited resource.

   ```sh
   agctl standalone apply -f model.yaml
   ```

   Example output:

   ```text
   llm.model/example-model updated
   ```

The `--no-metadata` flag keeps the IDs of API keys and policies. For a hashed API key, also keep `value.keyHash`. You can send unchanged server-managed key metadata, such as `agentgateway.dev/id`, back in an update, but do not change these values. For a complete key workflow, see [Set up virtual keys (agctl)]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/#agctl" >}}).

Writes reach the traffic path asynchronously, as described in [Propagation timing](#propagation-timing). A resource listing confirms that agentgateway stored the resource, not that routing or inference works. To confirm the change, send a request through the gateway.

### Delete resources {#delete}

Delete a resource by name or ID. If a name matches several resources, use the ID from the `get` command. Delete dependent resources first, such as a virtual model before its target models, or a route before its gateway.

```sh
agctl standalone delete llm.model example-model
```

Example output:

```text
llm.model/example-model deleted
```

Deleting a resource that does not exist returns an error. In hybrid mode, to remove a resource that the baseline file owns, edit the file.
{{< /version >}}

## Manage API keys

The following steps use the `llm.apiKey` kind. The same endpoints work for every kind in the previous table.

1. List the keys that the API manages.

   ```sh
   curl -s http://127.0.0.1:15000/api/config/resources/llm.apiKey
   ```

   {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
   Example response in `hybrid` mode. In `file` mode, the response contains only `kind`, `id`, and `value`, and a list request returns an empty array.

   ```json
   {"resources": [{
     "kind": "llm.apiKey",
     "id": "03eafb4e-4c5d-480a-a870-cdf376976430",
     "value": {
       "key": "sk-agw-8a0b7a6a…",
       "metadata": {
         "id": "03eafb4e-4c5d-480a-a870-cdf376976430",
         "name": "my-service",
         "user": "alice"
       }
     },
     "revision": 1,
     "createdAt": "2026-08-13T11:22:44.357740Z",
     "updatedAt": "2026-08-13T11:22:44.357740Z"
   }]}
   ```
   {{< /version >}}
   {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
   Example response in `hybrid` mode. In `file` mode, the response contains only {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}`kind`, `id`, and `value`{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}`kind`, `id`, `value`, and `source`{{< /version >}}. A key in the file that has no `agentgateway.dev/id` metadata field gets an `id` from its position in the list, such as `@index:0`.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}} For the `uid` and `source` fields, see [List resources](#list-resources).{{< /version >}}

   {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
   ```json
   {"resources": [{
     "kind": "llm.apiKey",
     "id": "30cb4228-dd1f-402e-acc4-eeab18fc81fc",
     "value": {
       "key": "sk-agw-8a0b7a6a…",
       "metadata": {
         "agentgateway.dev/createdAt": 1792525913,
         "agentgateway.dev/id": "30cb4228-dd1f-402e-acc4-eeab18fc81fc",
         "group": "engineering",
         "name": "my-service",
         "user": "alice"
       }
     },
     "revision": 1,
     "createdAt": "2026-10-20T19:51:53.830801Z",
     "updatedAt": "2026-10-20T19:51:53.830801Z"
   }]}
   ```
   {{< /version >}}
   {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
   ```json
   {"resources": [{
     "kind": "llm.apiKey",
     "id": "12f1bdc8-1610-4542-9d2f-6d60c1a8c4b7",
     "uid": "943ef568-aa49-4637-9976-c16518f6a149",
     "value": {
       "key": "sk-agw-8a0b7a6a…",
       "metadata": {
         "agentgateway.dev/createdAt": 1796089349,
         "agentgateway.dev/id": "12f1bdc8-1610-4542-9d2f-6d60c1a8c4b7",
         "group": "engineering",
         "name": "my-service",
         "user": "alice"
       }
     },
     "source": "database",
     "revision": 1,
     "createdAt": "2026-12-01T01:42:29.614060Z",
     "updatedAt": "2026-12-01T01:42:29.614060Z"
   }]}
   ```
   {{< /version >}}
   {{< /version >}}

2. Create a key with a collection PUT. The body wraps one or more records in a `resources` array. Agentgateway generates the `id` and copies it into {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}`value.metadata.id`{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}the `agentgateway.dev/id` metadata field{{< /version >}}, so do not send an `id` yourself. The request is an upsert rather than a replace, so keys that already exist are kept.

   ```sh
   curl -X PUT http://127.0.0.1:15000/api/config/resources/llm.apiKey \
     -H 'Content-Type: application/json' \
     -d '{"resources":[{"value":{
           "key":"sk-agw-<hex>",
           "metadata":{"name":"my-service","user":"alice","group":"engineering"}
         }}]}'
   ```

   {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
   To have agentgateway generate the key, omit both `key` and `keyHash`. The response shows the generated `key` once, and agentgateway stores only its hash.

   ```sh
   curl -X PUT http://127.0.0.1:15000/api/config/resources/llm.apiKey \
     -H 'Content-Type: application/json' \
     -d '{"resources":[{"value":{
           "metadata":{"name":"my-service","user":"alice","group":"engineering"}
         }}]}'
   ```
   {{< /version >}}

3. Update a key with a single-resource PUT to `/api/config/resources/llm.apiKey/{id}`. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Send the record's existing `key` value with every update, so that the user keeps their key when other fields change.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}If you omit both `key` and `keyHash`, the user keeps their key. To replace the key, send a new `key` or `keyHash`.{{< /version >}} The following example changes the group.

   ```sh
   curl -X PUT http://127.0.0.1:15000/api/config/resources/llm.apiKey/<id> \
     -H 'Content-Type: application/json' \
     -d '{"value":{{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}"key":"<existing key>",{{< /version >}}"metadata":{"name":"my-service","user":"alice","group":"engineering"}}}'
   ```

4. Delete a key. A successful delete returns `200`. Deleting the same `id` again returns `404`.

   ```sh
   curl -X DELETE http://127.0.0.1:15000/api/config/resources/llm.apiKey/<id>
   ```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
## Prevent stale writes {#prevent-stale-writes}

If more than one user or script can edit the same stored resource, use `revision` as a write precondition. Each successful update increments the `revision`. When you send the `revision` that you read in the `If-Match` header on a single-resource `PUT` or `DELETE`, the API rejects the write with `412` if the resource changed or was deleted after you read it. The error message is similar to `llm.apiKey/<id> was modified concurrently`.

A valid `If-Match` header protects only database-stored resources. In `file` mode, resources have no `revision`. The header does not prevent writes in that mode. To make an unconditional write, omit `If-Match`.

1. Get the current `revision` of the resource. The API has no single-resource `GET`, so list the kind and select the resource by its ID. The following example uses `jq`.

   ```sh
   curl -s http://127.0.0.1:15000/api/config/resources/llm.apiKey \
     | jq '.resources[] | select(.id == "<id>") | .revision'
   ```

2. Update the resource. Send the `revision` from the previous step in the `If-Match` header.

   ```sh
   curl -X PUT http://127.0.0.1:15000/api/config/resources/llm.apiKey/<id> \
     -H 'Content-Type: application/json' \
     -H 'If-Match: <revision>' \
     -d '{"value":{"key":"<existing key>","metadata":{"name":"my-service","user":"alice","group":"engineering"}}}'
   ```

   If the request returns `412`, another writer changed the resource after you read it. Repeat the previous step to get the new `revision`, review the current value, and retry your update.

   The `If-Match` value must be a revision number, such as `3`. The API also accepts a quoted value such as `"3"` or a weak form such as `W/"3"`. Any other value returns `400`. To accept any revision, send `If-Match: *`. The write then has no precondition, which is the same as omitting the header.

3. Optional: Delete the resource with a precondition. A successful update increments the `revision`, so get the current value again before you delete.

   ```sh
   curl -X DELETE http://127.0.0.1:15000/api/config/resources/llm.apiKey/<id> \
     -H 'If-Match: <revision>'
   ```

A collection `PUT` creates or updates resources and ignores `If-Match`. To create resources without overwriting existing ones, send `If-None-Match: *` on the collection `PUT`. If any resource in the request already exists, the API rejects the whole request with `409` and a message such as `llm.model/<id> already exists`, and writes nothing. This check works in both `file` and database storage modes. In `hybrid` mode, a resource that is defined in the config file also counts as existing.

```sh
curl -X PUT http://127.0.0.1:15000/api/config/resources/<kind> \
  -H 'Content-Type: application/json' \
  -H 'If-None-Match: *' \
  -d '{"resources":[{"value":{...}}]}'
```

`If-None-Match` accepts only `*`. Any other value returns `400`.
{{< /version >}}

## Update rules for API keys

The update endpoint replaces the record rather than patching it, which leads to the following behavior.

| Behavior | Result |
| -- | -- |
| The record keeps its own format | Sending `keyHash` to a record that uses `key` replaces the value, and the original key no longer authenticates |{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| `key` or `keyHash` is required | Returns `422` in `hybrid` mode, and `500` in `file` mode, with the message `data did not match any variant of untagged enum LocalAPIKey` |{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| `key` and `keyHash` are optional | When you create a key without them, agentgateway generates the key. When you update a key without them, the existing key stays the same |{{< /version >}}{{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
| `value.metadata.id` must be omitted | Returns `400` with the message `llm.apiKey resources must not include value.metadata.id`. Strip this field from a list response before you send it back |{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
| Server-managed metadata is kept | Agentgateway keeps the metadata fields that start with `agentgateway.dev/` when you omit them. Changing `agentgateway.dev/id` returns `400` with the message `llm.apiKey metadata field agentgateway.dev/id cannot be changed` |{{< /version >}}
| `metadata` is replaced, not merged | Send every field that you want to keep. A field that you leave out is dropped |
| An unknown `id` | Returns `404`. This endpoint updates only, and it does not create |
| A successful update | `revision` increments and `createdAt` is preserved{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}, and `uid` is preserved{{< /version >}}, in `hybrid` mode |

## Propagation timing

Agentgateway applies a write asynchronously, so a change is not guaranteed to be visible on the traffic path the moment the API responds. In practice a new key is accepted on the next request, and a deleted key is rejected on the next request. A request that is already in flight when you delete a key can still complete.

Build a client that does not depend on the timing. If a script creates a key and uses it immediately, retry on `401`, which is the status that agentgateway returns for a key that it does not recognize.

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
To have the API respond only after the change takes effect, add `?waitForReload=true` to the request. The parameter works with every `POST`, `PUT`, and `DELETE` request that writes configuration.

```sh
curl -X PUT "http://127.0.0.1:15000/api/config/resources/llm.apiKey/<id>?waitForReload=true" \
  -H 'Content-Type: application/json' \
  -d '{"value":{"key":"<existing key>","metadata":{"name":"my-service","user":"alice","group":"engineering"}}}'
```

The following table shows how agentgateway responds.

| Response | Meaning |
| -- | -- |
| `200` | Agentgateway saved the change and loaded it. The body is the same as without the parameter. |
| `500` with an error that starts with `Configuration saved, but reload failed` | Agentgateway saved the change but could not load it, so the previous configuration keeps running. The `response` field has the saved resource. |
| `504` | Agentgateway did not finish the reload within 30 seconds. The change is saved, and might still take effect later. The `response` field has the saved resource. |

If the change is not valid, agentgateway returns an error and does not save it.
{{< /version >}}
