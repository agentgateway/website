The steps differ by installation method, because each method delivers the configuration file to the proxy in a different way.

## About

In standalone mode, one configuration file is the source of truth for the proxy. Agentgateway watches that file and reloads it when the contents change, so most changes take effect without restarting the process.{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} Agentgateway also watches the secret files that the configuration references, such as a `params.apiKey` file, a `basicAuth.htpasswd` file, a `backendAuth.gcp.credential` file, or an OAuth `clientAuth` secret or signing key file, and reloads when one of them changes.{{< /version >}}

```txt
INFO state_manager  Watching config file: /config/config.yaml
INFO state_manager  loaded config from File("/config/config.yaml")
```

Two things are worth knowing before you edit.

* **Not every field reloads.** The top-level `config` section holds startup settings, such as `adminAddr`, `storage`, `database`, `logging`, and `tracing`. Agentgateway applies those only when the process starts, with the exception of `config.modelCatalog`{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} and `config.standardAttributes`{{< /version >}}, which reload dynamically. Everything else, including `gateways`, `routes`, `llm`, `mcp`, and `ui`, reloads in place. For more information, see [Fields that require a restart](#restart-required).
* **The UI might write to this file.** In the default storage mode in binary and Docker deployments, agentgateway writes the resources that you manage in the UI back to the same file. Your file is an output as well as an input. To keep the file read-only, or to send UI edits to a database instead, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}).

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
To check that agentgateway applied a change, read the `configReload` field of the `/api/runtime` endpoint. Do not use the `/api/config/effective` endpoint for this check. That endpoint reads your configuration file from disk, and in `hybrid` storage mode merges the resources from the database, so it shows your edit even when agentgateway rejected it. To see what agentgateway runs, including the startup-only settings in the `config` section, use the `/config_dump` endpoint on the admin address. For more information, see [Inspect agentgateway configuration]({{< link-hextra path="/documentation/operations/inspect-config/" >}}).
{{< /version >}}

### Fields that require a restart {#restart-required}

The top-level `config` section is read at startup. If you change a field in it, agentgateway reloads the file but keeps running with the previous value, and the change takes effect only after the process restarts. For example, setting `config.storage.mode` on a running instance leaves the storage mode unchanged until you restart. Agentgateway reloads `config.modelCatalog` dynamically, so a catalog change does not need a restart.{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} The `config.standardAttributes` setting also reloads dynamically. Changes to the standard request-log user and group attributes take effect without restarting the process.{{< /version >}}

The steps for each installation method include the restart command for that method.

### Check a file before you apply it

At any point, you can check a configuration file for errors without starting the proxy. This check is useful before you edit a running instance, and before you render a file into a Helm values file.

```sh
agentgateway --validate-only -f config.yaml
```

### If a change has an error {#invalid-change}

If the new file does not load because of a syntax error or an unknown field, agentgateway rejects the whole change. Agentgateway keeps serving the previous configuration and logs the reason in a `Failed to reload config` error.

```txt
ERROR state_manager  Failed to reload config: ...
```

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
The `configReload` field of the `/api/runtime` endpoint shows the same result, with the reason in its `lastError` field. You can also read the `agentgateway_config_synchronized` metric, such as from a monitoring system.
{{< /version >}}
{{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
To check whether the running configuration matches the file, read the `agentgateway_config_synchronized` metric.
{{< /version >}}

Agentgateway serves the metric on the metrics port, which is `15020` by default. The value is `0` after a rejected reload and `1` again after the next successful reload. In a Docker container or a Kubernetes pod, publish or port-forward the metrics port first.

```sh
curl -s http://localhost:15020/metrics | grep ^agentgateway_config_synchronized
```

Fix the error and apply the file again in the same way as the original change.

A gateway port that another process already uses behaves differently from other errors.

* **At startup**, agentgateway exits with a `failed to start bind listener(s)` error that names the port. Free the port, or change the gateway's port, and start agentgateway again.
* **During a reload**, a change that adds a gateway on a port in use logs the same error in a `Failed to reload config` message, and the metric is `0`. Agentgateway still applies the rest of the change. The port stays closed even after you free it and save the file again, although the metric returns to `1`. To open the port, restart agentgateway.

## Binary {#binary}

Edit the file that you passed to `agentgateway -f`, or the generated file in your user config directory if you started agentgateway with no arguments.

1. Find the file that the running process loaded. Agentgateway logs the path on startup.

   ```txt
   INFO state_manager  loaded config from File("/home/example/.config/agentgateway/config.yaml")
   ```

2. Edit the file in your editor. The following example adds a route to the `default` gateway.

   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   routes:
   - matches:
     - path:
         pathPrefix: /
     backends:
     - host: httpbin.org:80
   ```

3. Save the file. Agentgateway reloads it and logs the reload. If the file has an error, the log shows a `Failed to reload config` error instead and the previous configuration stays in place. For more information, see [If a change has an error](#invalid-change).

   ```txt
   INFO state_manager  loaded config from File("/home/example/.config/agentgateway/config.yaml")
   ```

4. **Optional**: If you changed a [startup-only field](#restart-required) in the top-level `config` section, restart the process. Stop the current process, such as with `ctrl+c`, then start it again.

   ```sh
   agentgateway -f config.yaml
   ```

{{% version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Confirm that the running configuration includes your change. Agentgateway serves the configuration that it loaded on the admin API, so this check also shows anything that a database overlay contributes in `hybrid` storage mode.

   ```sh
   curl -s http://localhost:15000/api/config/effective | jq
   ```

   Example output:

   ```json
   {
     "config": {
       "storage": {
         "mode": "file"
       }
     },
     "gateways": {
       "default": {
         "port": 4000
       }
     },
     "llm": {
       "models": []
     },
     "mcp": {
       "targets": []
     },
     "ui": {}
   }
   ```

   > [!NOTE]
   > This API is the one that the UI itself calls, so it is served wherever the UI is served: the admin interface at `localhost:15000` by default, and the port of any gateway that the `ui` section lists. It is not the same as the admin interface's debugging endpoints, such as `/config_dump`, which are served only on the admin address. For more information, see [The UI and the admin interface are not the same thing]({{< link-hextra path="/documentation/setup/ui/#admin-interface" >}}).
{{% /version %}}
{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Confirm that agentgateway applied your change. The `configReload` field of the `/api/runtime` endpoint reports whether the last reload succeeded.

   ```sh
   curl -s http://localhost:15000/api/runtime | jq .configReload
   ```

   Example output:

   ```json
   {
     "synchronized": true,
     "lastError": null
   }
   ```

   If agentgateway rejects the file, it keeps serving the previous configuration. The `synchronized` field is `false`, and `lastError` holds the reason. Fix the error, and save the file again.

   ```json
   {
     "synchronized": false,
     "lastError": "gateways.default: unknown field `bogusField` at line 10 column 5"
   }
   ```

   > [!NOTE]
   > The `/api/runtime` endpoint is served wherever the UI is served: the admin interface at `localhost:15000` by default, and the port of any gateway that the `ui` section lists.
{{% /version %}}

## Docker {#docker}

The container reads the configuration from the path that you mounted, so you edit the file on your host and the container picks it up.

1. Edit the file in the directory or at the path that you mounted. If you mounted a directory at `/config`, the file is `config.yaml` inside it.

   ```sh
   vi agentgateway-config/config.yaml
   ```

2. Save the file. Agentgateway reloads it inside the container. Check the container logs to confirm.

   ```sh
   docker logs <container-name> | tail -5
   ```

   Example output:

   ```txt
   INFO state_manager  loaded config from File("/config/config.yaml")
   ```

3. **Optional**: If you mounted the configuration read-only, or if the change is to a [startup-only field](#restart-required) in the top-level `config` section, restart the container instead.

   ```sh
   docker restart <container-name>
   ```

{{% version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
4. Confirm that the running configuration includes your change. Reach the admin API on a gateway port that you published, such as port 4000 in the generated configuration, because the admin address binds to the container's own loopback interface and is not reachable from your host. For more information, see [Reach the UI in a container]({{< link-hextra path="/documentation/operations/debug/#docker-admin-addr" >}}).

   ```sh
   curl -s http://localhost:4000/api/config/effective | jq
   ```
{{% /version %}}
{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
4. Confirm that agentgateway applied your change. Reach the admin API on a gateway port that you published, such as port 4000 in the generated configuration, because the admin address binds to the container's own loopback interface and is not reachable from your host. For more information, see [Reach the UI in a container]({{< link-hextra path="/documentation/operations/debug/#docker-admin-addr" >}}).

   ```sh
   curl -s http://localhost:4000/api/runtime | jq .configReload
   ```

   Example output:

   ```json
   {
     "synchronized": true,
     "lastError": null
   }
   ```

   If `synchronized` is `false`, agentgateway rejected the file and kept the previous configuration. The `lastError` field holds the reason.
{{% /version %}}

## Helm {#helm}

With the Helm chart, you do not edit a file on the proxy. The `config` Helm value holds the entire agentgateway configuration file, and the chart renders it into the ConfigMap that the pod mounts. To change the configuration, change your values and upgrade the release.

{{< version exclude-if="1.5.x" >}}
Whether the upgrade restarts the pods depends on what you changed. The chart hashes only the settings that agentgateway reads at startup, which is agentgateway's own nested `config` section apart from `config.modelCatalog`. A change to one of those settings changes the hash, and the pods roll. A change to anything else, such as `gateways`, `routes`, `llm`, `mcp`, `ui`, or `config.modelCatalog`, reaches the running pods through the mounted ConfigMap, and agentgateway reloads it without a restart. For the fields that fall on each side of this line, see [Fields that require a restart](#restart-required).

> [!WARNING]
> The default replicas for your agentgateway Deployment is `1`. To avoid a brief interruption in traffic when a change does roll the pods, increase the `replicaCount` setting to a value greater than `1`. This way, one of the pods can continue serving traffic while the new configuration is rolled out.
{{< /version >}}
{{< version include-if="1.5.x" >}}
> [!WARNING]
> The default replicas for your agentgateway Deployment is `1`. To avoid a brief interruption in traffic during the rollout, increase the `replicaCount` setting to a value greater than `1`. This way, one of the pods can continue serving traffic while the new configuration is rolled out.
{{< /version >}}

1. Create or edit a Helm values file, such as `values.yaml`. Agentgateway's own top-level fields include a section that is also named `config`. That section ends up nested inside the `config` Helm value. For possible agentgateway settings, check out the schema and interactive explorer tool in the [Configuration reference docs]({{< link-hextra path="/reference/configuration/" >}}).

   ```yaml
   cat <<'EOF' > values.yaml
   config:                    # Helm value: the whole agentgateway configuration file
     gateways:                # agentgateway field
       default:
         port: 4000
     routes:
     - matches:
       - path:
           pathPrefix: /
       backends:
       - host: httpbin.httpbin.svc.cluster.local:8000
     config:                  # agentgateway field: agentgateway's own 'config' section
       logging:
         level: info
   replicaCount: 2            # run multiple replicas of the agentgateway proxy
   EOF
   ```

2. Pass the file to Helm during the upgrade.

   {{< reuse "agw-docs/standalone/helm-upgrade-command.md" >}}

3. Confirm that the ConfigMap holds your change.

   ```sh
   kubectl get configmap {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}}-config \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o jsonpath='{.data.config\.yaml}'
   ```

4. **Optional**: To restart the pods without a configuration change, such as to pick up a change in a mounted Secret, roll out the Deployment.{{< version include-if="1.5.x" >}} The Helm upgrade in the previous step already restarts the pods when the ConfigMap changes.{{< /version >}}{{< version exclude-if="1.5.x" >}} The Helm upgrade in the previous step rolls the pods on its own only when you change a setting that agentgateway reads at startup.{{< /version >}}

   ```sh
   kubectl rollout restart deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

{{% version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Confirm that the running configuration includes your change.

   1. Port-forward the admin address.

      ```sh
      kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
        deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 15000:15000
      ```

   2. Check what the admin API serves. In `hybrid` storage mode, this check shows the ConfigMap baseline merged with the resources that the UI stored in the database.

      ```sh
      curl -s http://localhost:15000/api/config/effective | jq
      ```
{{% /version %}}
{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Confirm that agentgateway applied your change.

   1. Port-forward the admin address.

      ```sh
      kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
        deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 15000:15000
      ```

   2. Check whether the last reload succeeded. The ConfigMap change can take a minute to reach the pod.

      ```sh
      curl -s http://localhost:15000/api/runtime | jq .configReload
      ```

      Example output:

      ```json
      {
        "synchronized": true,
        "lastError": null
      }
      ```

      If `synchronized` is `false`, agentgateway rejected the configuration and kept the previous one. The `lastError` field holds the reason.

   3. Optional: Review the configuration that agentgateway runs, such as the startup settings in the `config` section.

      ```sh
      curl -s http://localhost:15000/config_dump | jq '.config.logging'
      ```

      Example output:

      ```json
      {
        "filter": null,
        "fields": {
          "remove": [],
          "add": {}
        },
        "level": "info",
        "format": "text",
        "database": null
      }
      ```
{{% /version %}}

> [!IMPORTANT]
> The upgrade replaces the whole configuration file, not just the fields that you changed. A value that you leave out of the values file returns to its chart default, so pass your complete values file on every upgrade, or use `--reuse-values` to keep the values from the previous revision. In the chart's `database` mode, which runs agentgateway in `hybrid` storage mode, the upgrade replaces only the ConfigMap baseline, and the resources that the UI stored in the database are unaffected.

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
## Update resources with agctl {#agctl}

To update individual resources through the API of the running gateway, use `agctl standalone apply`. For where the CLI writes in each storage mode, see [Storage behavior]({{< link-hextra path="/documentation/operations/config-resources/#storage-behavior" >}}).

1. [Install agctl and connect it to your gateway]({{< link-hextra path="/documentation/operations/config-resources/#connect" >}}).
2. Export the resource that you want to change. Replace `example-model` with a model from the output of `agctl standalone get llm.model`.

   ```sh
   agctl standalone get llm.model example-model -o yaml --no-metadata > model.yaml
   ```

3. Edit the `value` fields of the resource, and then apply the resource.

   ```sh
   agctl standalone apply -f model.yaml
   agctl standalone get llm.model example-model -o yaml
   ```

The `apply` command takes resource documents with a `kind` and a `value`, as shown in [Manage config resources]({{< link-hextra path="/documentation/operations/config-resources/#apply" >}}). It does not accept a complete `config.yaml` file. To change startup settings, such as `config.database` or `config.adminAddr`, edit the configuration file and restart agentgateway as described earlier on this page.
{{< /version >}}

## Next steps

* [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}) to change whether the UI can write to your configuration.
* [Upgrade agentgateway]({{< link-hextra path="/documentation/operations/upgrade/" >}}) to a new agentgateway version.
* [Inspect agentgateway configuration]({{< link-hextra path="/documentation/operations/inspect-config/" >}}) to see what a running instance loaded.
