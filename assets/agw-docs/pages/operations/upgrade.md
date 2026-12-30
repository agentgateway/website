You can use this guide to upgrade the {{< reuse "/agw-docs/snippets/agentgateway.md" >}} control plane and data plane components, or to apply changes to the components' configuration settings.

## Before you begin

Review the [release notes]({{< link-hextra path="/release-notes/release-notes/" >}}) for any breaking changes or new configuration that you want to use.

{{% version include-if="1.9.x" %}}
### Before you upgrade to 1.9 {#upgrade-19}

The table in the [1.9 breaking changes]({{< link-hextra path="/release-notes/release-notes/#v19-breaking-changes" >}}) lists who is affected by each change and what to do. Complete the actions that apply to you before you upgrade.

Check the following settings first:

* **`rbac.create: false`**: If your cluster serves UDPRoute, the 1.9 controller cannot become ready until you add access to `udproutes`.
* **Pinned proxy images**: The controller upgrade does not change a pinned image. A proxy that stays on a 1.8 image no longer encrypts MCP session IDs.
{{% /version %}}

## Upgrade {#upgrade-steps}

{{< version include-if="1.9.x" >}}
The 1.9 controller rolls out new pods for each managed Gateway proxy. To reduce the risk of a traffic interruption, run at least two replicas per proxy before you upgrade.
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

7. Upgrade the {{< reuse "agw-docs/snippets/agentgateway.md" >}} control plane Helm installation.
   * Make sure to include your Helm values when you upgrade either as a configuration file or with `--set` flags. Otherwise, any previous custom values that you set might be overwritten.{{< conditional-text include-if="kubernetes" >}}
   * When using the development build {{< reuse "agw-docs/versions/patch-dev.md" >}}, add the `--set controller.image.pullPolicy=Always` option to ensure you get the latest image. Alternatively, you can specify the exact image digest.{{< /conditional-text >}}
   
   ```sh
   helm upgrade -i -n {{< reuse "agw-docs/snippets/namespace.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} {{< reuse "/agw-docs/snippets/helm-path.md" >}} \
     -f values.yaml \
     --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}} 
   ```

## Verify the upgrade {#verify}

1. Wait for the control plane rollout to finish.

   ```sh
   kubectl -n {{< reuse "agw-docs/snippets/namespace.md" >}} rollout status deployment/{{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}
   ```

2. Verify that the control plane runs the upgraded version.
   
   ```sh
   kubectl -n {{< reuse "agw-docs/snippets/namespace.md" >}} get pod -l app.kubernetes.io/name={{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} -o jsonpath='{.items[0].spec.containers[0].image}'
   ```
   
   Example output:
   ```
   {{< reuse "agw-docs/snippets/helm-shortpath.md" >}}/controller:{{< reuse "agw-docs/versions/image-tag.md" >}}
   ```

3. Confirm that the control plane is up and running. 
   
   ```sh
   kubectl get pods -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

{{< version include-if="1.9.x" >}}
4. Check the image of each proxy pod. During the rollout, you might see both versions. Wait for the old pods to terminate, then run the command again. If you use a custom GatewayClass, replace `agentgateway` with its name.

   ```sh
   kubectl get pods -A -l gateway.networking.k8s.io/gateway-class-name=agentgateway,gateway.networking.k8s.io/gateway-name \
     -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,IMAGE:.spec.containers[*].image'
   ```

   By default, the proxy image tag matches the controller image tag. If you pinned an image, verify the tag or digest against your configuration.

   Example output:

   ```txt
   NAMESPACE             NAME                                  IMAGE
   agentgateway-system   agentgateway-proxy-57d56bd7d7-fd2fm   {{< reuse "agw-docs/snippets/helm-shortpath.md" >}}/agentgateway:{{< reuse "agw-docs/versions/image-tag.md" >}}
   ```
{{< /version >}}
