## About

An upgrade replaces the agentgateway binary or image. It does not change your configuration, which lives in a file, a mounted volume, or a ConfigMap that the upgrade leaves alone. To change the configuration itself, see [Update your configuration]({{< link-hextra path="/documentation/setup/update/" >}}).

Every method requires a restart of the agentgateway process, because a new binary cannot replace a running one in place. Plan for a brief interruption in proxy traffic, or run more than one instance behind a load balancer.

{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
> [!WARNING]
> If you upgrade from an earlier version, agentgateway generates an MCP session key at the first start, unless you set `SESSION_KEY` or `config.session.key`. MCP sessions that clients established before the upgrade are rejected, so clients must start new sessions. Where agentgateway saves the key depends on the storage mode. In `file` mode, agentgateway writes the key into your configuration file, which is a change to the file that you might keep in version control. In `hybrid` mode, agentgateway stores the key in the database. To prevent the write, set your own key in `SESSION_KEY` before you upgrade, or set `SESSION_KEY` or `config.session.key` to `disabled` to keep session IDs unencrypted. For more information, see [Session key]({{< link-hextra path="/integrations/mcp/servers/http/#session-key" >}}).
{{% /version %}}

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
## Before you upgrade to 1.9 {#upgrade-19}

Some 1.9 changes can weaken access control without an error, or stop agentgateway from starting. If you upgrade from 1.8 or earlier, check your configuration for the following items first.

| If you use | Do this before you upgrade |
| -- | -- |
| Unnamed listeners under `binds`, or policies that target `listener0` | Give each listener a unique `name`, and use that name in your policies. Otherwise, [the policies no longer apply]({{< link-hextra path="/release-notes/release-notes/#v19-default-listener-names" >}}). |
| htpasswd files | Remove duplicate lines for each user, because [the first line now wins]({{< link-hextra path="/release-notes/release-notes/#v19-htpasswd-first-entry" >}}). Delete lines that you commented out to revoke a user. |
| MCP servers that return different lists per user | Set `cacheScope: private` in the server's list responses. Otherwise, [users can see each other's lists]({{< link-hextra path="/release-notes/release-notes/#v19-mcp-shared-lists" >}}). |
| `isGlobalUnicast()` in CEL rules | [Check the private IPv6 range]({{< link-hextra path="/release-notes/release-notes/#v19-isglobalunicast-returns-true-for-private-ipv6-addresses" >}}) instead. |
| `authorization` on models | Add every allowed caller to the most specific model, because [a denied request no longer falls through]({{< link-hextra path="/release-notes/release-notes/#v19-model-authorization-final" >}}) to a wildcard model. |
| Azure Content Safety guards | Set [at least one supported check]({{< link-hextra path="/release-notes/release-notes/#v19-azure-content-safety-validation" >}}) on each guard. Otherwise, the configuration does not load. |
| USD budgets on older models | Check whether [the cost catalog still has a price]({{< link-hextra path="/release-notes/release-notes/#v19-behavior-changes" >}}) for each model. Without a price, the budget does not block requests. |
| The UI on the admin port | [Serve the UI on a gateway, or turn on the admin port UI]({{< link-hextra path="/release-notes/release-notes/#v19-admin-port-ui" >}}). |
| Scripts that call `/api/config/effective` or `agctl standalone keys create --budget` | Update the scripts, because [both were removed]({{< link-hextra path="/release-notes/release-notes/#v19-removed" >}}). |

For all changes, see the [1.9 breaking changes]({{< link-hextra path="/release-notes/release-notes/#v19-breaking-changes" >}}).
{{% /version %}}

## Before you begin

1. {{< reuse "agw-docs/standalone/operations/upgrade-release-notes.md" >}}

2. **Optional**: Set the old version that you are on so that you can roll back to it, such as {{< reuse "agw-docs/versions/patch_n-1.md" >}} in the following example.

   ```sh
   agentgateway --version
   ```

   ```json
   {
     "version": "{{< reuse "agw-docs/versions/patch_n-1.md" >}}",
     ...
   }
   ```

   ```sh
   export OLD_VERSION={{< reuse "agw-docs/versions/patch_n-1.md" >}}
   ```

3. Set the new version that you want to upgrade to as an environment variable, such as {{< reuse "agw-docs/versions/patch_n+1.md" >}} in the following example.

   ```sh
   export NEW_VERSION={{< reuse "agw-docs/versions/patch_n+1.md" >}}
   ```

## Upgrade

The steps differ by installation method, because each method delivers the agentgateway binary in a different way.

### Binary {#binary}

Run the installation script again with the version that you want. The script detects the installed binary, replaces it, and leaves your configuration file untouched.

1. Check the version that you run today.

   ```sh
   agentgateway --version
   ```

   Example output:

   ```json
   {
     "version": "{{< reuse "agw-docs/versions/patch_n-1.md" >}}",
     "git_revision": "90f7b25855fb5f5fbefcc16855206040cba9b77d",
     "rust_version": "1.89.0",
     "build_profile": "release",
     "build_target": "x86_64-unknown-linux-musl"
   }
   ```

2. Stop the running agentgateway process.

{{< reuse "agw-docs/standalone/operations/upgrade-binary-install.md" >}}

4. Verify the new version.

   ```sh
   agentgateway --version
   ```

5. Start agentgateway again with your configuration file.

   ```sh
   agentgateway -f config.yaml
   ```

### Docker {#docker}

Recreate the container from a new image tag, mounting the same configuration path. Your configuration file and any SQLite database in the mounted directory persist, because they live on the volume rather than in the container.

1. Pull the new image.

   ```sh
   docker pull {{< reuse "agw-docs/standalone/image-ref.md" >}}:{{< reuse "agw-docs/versions/image-tag.md" >}}
   ```

2. Stop and remove the running container. The configuration in your mounted directory is not affected.

   ```sh
   docker rm -f agentgateway
   ```

3. Start a container from the new tag, with the same mount and published ports that you used before.

   ```sh
   docker run -d --name agentgateway \
     --user "$(id -u):$(id -g)" \
     -v "$PWD/agentgateway-config:/config" \
     -p 4000:4000 \
     {{< reuse "agw-docs/standalone/image-ref.md" >}}:{{< reuse "agw-docs/versions/image-tag.md" >}}
   ```

4. Verify the version that the new container runs.

   ```sh
   docker exec agentgateway /app/agentgateway --version
   ```

{{% version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Confirm that your configuration came through, such as by checking the effective configuration.

   ```sh
   curl -s http://localhost:4000/api/config/effective | jq
   ```
{{% /version %}}
{{% version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Confirm that the new version loaded your configuration. The `configReload` field of the `/api/runtime` endpoint reports whether the last configuration load succeeded.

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
{{% /version %}}

In Docker Compose, change the `image` tag in your `compose.yaml` file and recreate the service instead.

```sh
docker compose pull
docker compose up -d
```

### Helm {#helm}

Upgrade the chart version. The chart re-renders the ConfigMap from your Helm values and rolls the Deployment.

1. Check the chart version and app version that you run today.

   ```sh
   helm list -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   Example output:

   ```txt
   NAME                    NAMESPACE           REVISION  STATUS    CHART                          APP VERSION
   {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} agentgateway-system 3         deployed  {{< reuse "agw-docs/standalone/helm-standalone-chart-name.md" >}}-{{< reuse "agw-docs/versions/patch_n-1.md" >}}  {{< reuse "agw-docs/versions/patch_n-1.md" >}}
   ```

2. Upgrade the release to the new chart version.

   {{< tabs >}}
   {{% tab name="Upgrade version, reuse values" %}}
   ```sh
   helm upgrade -i {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} \
     {{< reuse "agw-docs/standalone/helm-standalone-chart-ref.md" >}} \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --reuse-values \
     --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}}
   ```
   {{% /tab %}}
   {{% tab name="Upgrade version and values" %}}
   ```sh
   helm upgrade -i {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} \
     {{< reuse "agw-docs/standalone/helm-standalone-chart-ref.md" >}} \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}} \
     -f values.yaml
   ```
   {{% /tab %}}
   {{< /tabs >}}

3. Watch the rollout.

   ```sh
   kubectl rollout status deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

4. Verify the new version.

   ```sh
   helm list -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

> [!IMPORTANT]
> `--reuse-values` keeps the values from the previous revision, which is what you want for a version-only upgrade. If you pass `-f values.yaml` instead, pass your complete values file, because a value that you leave out returns to its chart default. That includes `mode`, so an incomplete file can send a release in `database` mode back to read-only storage. For more information, see [Update your configuration]({{< link-hextra path="/documentation/setup/update/#helm" >}}).

Because the default `replicaCount` is `1`, expect a brief interruption in traffic during the rollout. To keep a pod serving traffic while the new pod starts, set `replicaCount` to a value greater than `1`.

## Rollback

Roll back to an earlier version.

> [!WARNING]
> Rolling back to an older version after agentgateway has written to a database can fail if the newer version changed the database schema. If you use `hybrid` storage mode, back up the database before you upgrade. For more information, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}).{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} The same applies to the request log database that `config.logging.database` or `config.database` configures. After the upgrade migrates a PostgreSQL request log database, an earlier version does not start until you remove the new migration records. For more information, see [Schema migrations]({{< link-hextra path="/documentation/observability/access-logs/database/#schema-migrations" >}}).{{< /version >}}

{{< tabs >}}
{{% tab name="Binary" %}}
{{< reuse "agw-docs/standalone/operations/rollback-binary.md" >}}
{{% /tab %}}
{{% tab name="Docker" %}}
Recreate the container from the previous tag. Because the configuration lives on the volume, no restore step is needed.

```sh
docker rm -f agentgateway
docker run -d --name agentgateway \
  --user "$(id -u):$(id -g)" \
  -v "$PWD/agentgateway-config:/config" \
  -p 4000:4000 \
  {{< reuse "agw-docs/standalone/image-ref.md" >}}:{{< reuse "agw-docs/standalone/image-tag-prefix.md" >}}$OLD_VERSION
```
{{% /tab %}}
{{% tab name="Helm" %}}
Helm keeps the history of the release, so you can return to the previous revision.

1. Review the revision history.

   ```sh
   helm history {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

2. Roll back to the revision that you want.

   ```sh
   helm rollback {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} <$REVISION> \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```
{{% /tab %}}
{{< /tabs >}}

## Next steps

* [Update your configuration]({{< link-hextra path="/documentation/setup/update/" >}}) to change agentgateway settings rather than the agentgateway version.
* [Inspect agentgateway configuration]({{< link-hextra path="/documentation/operations/inspect-config/" >}}) to confirm what the upgraded instance loaded.
* [Debug agentgateway]({{< link-hextra path="/documentation/operations/debug/" >}}) if the instance does not start after an upgrade.
