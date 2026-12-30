You can use this guide to upgrade the {{< reuse "/agw-docs/snippets/kgateway.md" >}} control plane and data plane components, or to apply changes to the components' configuration settings.

## Before you begin

Review the [release notes]({{< link-hextra path="/release-notes/release-notes/" >}}) for any breaking changes or new configuration that you want to use.

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
### Before you upgrade to 1.9 {#upgrade-19}

If you upgrade from 1.8 or earlier, check your setup for the following items first.

| If you use | Do this before you upgrade |
| -- | -- |
| htpasswd data for basic authentication | Remove duplicate lines for each user, because [the first line now wins]({{< link-hextra path="/release-notes/release-notes/#v19-htpasswd-first-entry" >}}). Delete lines that you commented out to revoke a user. |
| MCP servers that return different lists per user | Set `cacheScope: private` in the server's list responses. Otherwise, [users can see each other's lists]({{< link-hextra path="/release-notes/release-notes/#v19-mcp-shared-lists" >}}). |
| `rbac.create: false` | [Add access to `udproutes`]({{< link-hextra path="/release-notes/release-notes/#v19-udproute-rbac" >}}) to your roles. Otherwise, the controller never becomes ready. |
| A pinned proxy image in {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} | [Update the image]({{< link-hextra path="/release-notes/release-notes/#v19-pinned-proxy-image" >}}) together with the controller. |
| MCP targets that select Services in other namespaces | [Add a `ReferenceGrant`]({{< link-hextra path="/release-notes/release-notes/#v19-mcp-selector-targets-require-referencegrant-for-cross-namespace-services" >}}) in each Service namespace. |
| Routes with the `IncompatibleFilters` reason in their status | Fix the filters, because [matching requests now get a `500` response]({{< link-hextra path="/release-notes/release-notes/#v19-incompatible-filters" >}}). |
| `isGlobalUnicast()` in CEL rules | [Check the private IPv6 range]({{< link-hextra path="/release-notes/release-notes/#v19-isglobalunicast-returns-true-for-private-ipv6-addresses" >}}) instead. |
| Authorization on models | Add every allowed caller to the most specific model, because [a denied request no longer falls through]({{< link-hextra path="/release-notes/release-notes/#v19-model-authorization-final" >}}) to a wildcard model. |
| `KGW_DEBOUNCE_AFTER` or `KGW_DEBOUNCE_MAX` | [Rename the variables]({{< link-hextra path="/release-notes/release-notes/#v19-removed" >}}) to `AGW_DEBOUNCE_AFTER` and `AGW_DEBOUNCE_MAX`. |

For all changes, see the [1.9 breaking changes]({{< link-hextra path="/release-notes/release-notes/#v19-breaking-changes" >}}).
{{% /version %}}

## Upgrade {#upgrade-steps}

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
When you upgrade the controller, it also restarts every Gateway proxy. To avoid an interruption in traffic, run more than one replica of each proxy.
{{< /version >}}


1. Set the version you want to upgrade to in an environment variable, such as the latest patch version (`{{< reuse "agw-docs/versions/n-patch.md" >}}`) .
   
   ```sh
   export NEW_VERSION={{< reuse "agw-docs/versions/n-patch.md" >}}
   ```

2. **Optional**: To check the new CRDs locally, download the CRDs to a `helm` directory.

   ```sh
   helm template --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway-crds.md" >}} {{< reuse "/agw-docs/snippets/helm-path-crds.md" >}}  --output-dir ./helm
   ```

{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   The command writes all CRDs to a single `./helm/agentgateway-crds/templates/crds.yaml` file as compact JSON. To read the CRDs as formatted YAML, pull and unpack the chart instead. The CRDs are in the `files/crds` directory.

   ```sh
   helm pull {{< reuse "/agw-docs/snippets/helm-path-crds.md" >}} --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}} --untar --untardir ./helm-pull
   ls ./helm-pull/{{< reuse "/agw-docs/snippets/helm-agentgateway-crds.md" >}}/files/crds
   ```

   Example output:

   ```txt
   agentgateway.dev_agentgatewaybackends.yaml
   agentgateway.dev_agentgatewaymodels.yaml
   agentgateway.dev_agentgatewayparameters.yaml
   agentgateway.dev_agentgatewaypolicies.yaml
   ```
{{< /version >}}

3. Upgrade the CRDs in your cluster.
   
   ```sh
   helm upgrade -i --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway-crds.md" >}} {{< reuse "/agw-docs/snippets/helm-path-crds.md" >}}
   ```

4. Get the Helm values file for your current version.
      
   ```sh
   helm get values {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o yaml > values.yaml
   open values.yaml
   ```

5. Compare your current Helm chart values with the version that you want to upgrade to. 
   
   * **Show all values**: 
      
     ```sh
     helm show values {{< reuse "/agw-docs/snippets/helm-path.md" >}} --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}}
     ```

   * **Get a file with all values**: You can get a `{{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}/values.yaml` file for the upgrade version by pulling and inspecting the Helm chart locally.
      
     ```sh
     helm pull {{< reuse "/agw-docs/snippets/helm-path.md" >}} --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}}
     tar -xvf {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}-{{< reuse "agw-docs/versions/helm-version-upgrade.md" >}}.tgz
     open {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}/values.yaml
     ```

6. Make any changes that you want by editing your `values.yaml` Helm values file or preparing the `--set` flags. For development {{< reuse "agw-docs/versions/patch-dev.md" >}} builds, include the `controller.image.pullPolicy=Always` setting or refer to the exact image digest to avoid using cached images.

7. Upgrade the {{< reuse "agw-docs/snippets/kgateway.md" >}} control plane Helm installation.
   * Make sure to include your Helm values when you upgrade either as a configuration file or with `--set` flags. Otherwise, any previous custom values that you set might be overwritten.{{< conditional-text include-if="kubernetes" >}}
   * When using the development build {{< reuse "agw-docs/versions/patch-dev.md" >}}, add the `--set controller.image.pullPolicy=Always` option to ensure you get the latest image. Alternatively, you can specify the exact image digest.{{< /conditional-text >}}
   
   ```sh
   helm upgrade -i -n {{< reuse "agw-docs/snippets/namespace.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} {{< reuse "/agw-docs/snippets/helm-path.md" >}} \
     -f values.yaml \
     --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}} 
   ```

## Verify the upgrade {#verify}

1. Verify that the control plane runs the upgraded version.
   
   ```sh
   kubectl -n {{< reuse "agw-docs/snippets/namespace.md" >}} get pod -l app.kubernetes.io/name={{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} -o jsonpath='{.items[0].spec.containers[0].image}'
   ```
   
   Example output:
   ```
   cr.{{< reuse "agw-docs/snippets/kgateway.md" >}}.dev/controller:{{< reuse "agw-docs/versions/n-patch.md" >}}
   ```

2. Confirm that the control plane is up and running. 
   
   ```sh
   kubectl get pods -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
3. Verify that each Gateway proxy restarted with the upgraded image. A proxy that pins its image keeps the pinned version.

   ```sh
   kubectl get pods -A -l app.kubernetes.io/managed-by=agentgateway,gateway.networking.k8s.io/gateway-name \
     -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,IMAGE:.spec.containers[0].image'
   ```

   Example output:

   ```txt
   NAMESPACE             NAME                                   IMAGE
   agentgateway-system   agentgateway-proxy-5d8f7c9b6d-x2k4q    cr.agentgateway.dev/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}}
   ```
{{< /version >}}
