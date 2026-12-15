<!-- Install-path design (decided 2026-07, PR #702): channel-keyed bundles. Standard = released build (helm-version-flag) + standard Gateway API CRDs (k8s-gw-version). Experimental = nightly build (patch-dev) + experimental Gateway API CRDs at the newest version (k8s-gw-version-exp) + feature gate. As of the 1.5 release both channels watch TCPRoute at v1, so k8s-gw-version and k8s-gw-version-exp both resolve to Gateway API 1.6 and the only remaining difference is the build channel plus the feature gate. Revisit whether the two Gateway API conrefs still need to be separate. See get-started.md for the full rationale. ON THE MAIN TREE, "Standard = released build" does not hold, and cannot: main documents unreleased work, and the newest cut alpha does not contain it, so a released build fails the doc tests for anything merged after the cut. helm-version-flag therefore resolves to patch-dev on main, both channels install the nightly there, and the only difference left on main is the Gateway API channel plus the feature gate. That makes the build axis of these tabs near-vacuous on main, which is an argument for collapsing it there rather than gating the prose around it; not done here because it restructures the tabs the paths="standard"/paths="experimental" test labels hang off. Released trees are unaffected: latest still resolves to the released build. -->
1. Install the custom resources of the {{< reuse "agw-docs/snippets/k8s-gateway-api-name.md" >}}. The examples in this guide use Gateway API {{< reuse "agw-docs/versions/k8s-gw-version.md" >}} for the standard channel and {{< reuse "agw-docs/versions/k8s-gw-version-exp.md" >}} for the experimental channel, but you can use any version within the [supported range]({{< link-hextra path="/release-notes/versions/" >}}) by setting the variable accordingly.

   {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
   > [!NOTE]
   > **Azure Kubernetes Service (AKS) with managed Gateway API?** If you enabled [managed Gateway API](https://learn.microsoft.com/azure/aks/managed-gateway-api) on your cluster, skip this step. AKS installs the standard channel CRDs and manages their lifecycle. It does not allow experimental channel CRDs, so guides that require them do not work on these clusters. The CRD bundle version follows the Kubernetes version of the cluster. Make sure that it is in the Gateway API range in the [versions table]({{< link-hextra path="/release-notes/versions/" >}}). Features that became standard in a later Gateway API version than your bundle are also unavailable, as listed in [Experimental features in Gateway API]({{< link-hextra path="/release-notes/versions/#experimental-features" >}}).
   {{< /version >}}
   {{< tabs >}}
   {{% tab name="Standard" %}}
   ```sh
   export GWAPI_VERSION={{< reuse "agw-docs/versions/k8s-gw-version.md" >}}
   kubectl apply --server-side -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v$GWAPI_VERSION/standard-install.yaml
   ```
   {{% /tab %}}
   {{% tab name="Experimental" %}}
   CRDs in the experimental channel are required to use some experimental features in the Gateway API. Guides that require experimental CRDs note this requirement in their prerequisites.
   ```sh
   export GWAPI_VERSION={{< reuse "agw-docs/versions/k8s-gw-version-exp.md" >}}
   kubectl apply --server-side -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v$GWAPI_VERSION/experimental-install.yaml
   ```
   {{% /tab %}}
   {{< /tabs >}}
   Example output:
   ```console
   customresourcedefinition.apiextensions.k8s.io/gatewayclasses.gateway.networking.k8s.io created
   customresourcedefinition.apiextensions.k8s.io/gateways.gateway.networking.k8s.io created
   customresourcedefinition.apiextensions.k8s.io/httproutes.gateway.networking.k8s.io created
   customresourcedefinition.apiextensions.k8s.io/referencegrants.gateway.networking.k8s.io created
   customresourcedefinition.apiextensions.k8s.io/grpcroutes.gateway.networking.k8s.io created
   ```

2. Apply the {{< reuse "/agw-docs/snippets/kgateway.md" >}} CRDs for the upgrade version by using Helm.

   1. **Optional**: To check the CRDs locally, download the CRDs to a `helm` directory.

      ```sh
      helm template --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}} {{< reuse "agw-docs/snippets/helm-agentgateway-crds.md" >}} {{< reuse "agw-docs/snippets/helm-path-crds.md" >}} --output-dir ./helm
      ```

      {{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
      The command writes all CRDs to a single `./helm/agentgateway-crds/templates/crds.yaml` file as compact JSON. To read the CRDs as formatted YAML, pull and unpack the chart instead. The CRDs are in the `files/crds` directory.

      ```sh
      helm pull {{< reuse "agw-docs/snippets/helm-path-crds.md" >}} --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}} --untar --untardir ./helm-pull
      ls ./helm-pull/{{< reuse "agw-docs/snippets/helm-agentgateway-crds.md" >}}/files/crds
      ```

      Example output:

      ```txt
      agentgateway.dev_agentgatewaybackends.yaml
      agentgateway.dev_agentgatewaymodels.yaml
      agentgateway.dev_agentgatewayparameters.yaml
      agentgateway.dev_agentgatewaypolicies.yaml
      ```
      {{< /version >}}

   2. Deploy the {{< reuse "/agw-docs/snippets/kgateway.md" >}} CRDs by using Helm. This command creates the {{< reuse "agw-docs/snippets/namespace.md" >}} namespace and creates the {{< reuse "/agw-docs/snippets/kgateway.md" >}} CRDs in the cluster.

      {{< tabs >}}
 {{% tab name="Standard" %}}
 ```sh
 helm upgrade -i --create-namespace \
   --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
   --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway-crds.md" >}} {{< reuse "/agw-docs/snippets/helm-path-crds.md" >}}
 ```
 {{% /tab %}}
 {{% tab name="Experimental" %}}
 {{< version exclude-if="main" >}}The experimental path uses the nightly development build.{{< /version >}}{{< version include-if="main" >}}Both paths use the nightly development build on this version of the docs, because it is the only build that carries the unreleased features documented here. The experimental path differs in the Gateway API CRDs it applies, not in the build.{{< /version >}}
 ```sh
 helm upgrade -i --create-namespace \
   --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
   --version {{< reuse "agw-docs/versions/patch-dev.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway-crds.md" >}} {{< reuse "/agw-docs/snippets/helm-path-crds.md" >}}
 ```
 {{% /tab %}}
      {{< /tabs >}}

      > [!NOTE]
      > **Why does the CRD installation use a namespace?** CRDs are cluster-scoped resources, so the `--namespace` flag does not scope the CRDs themselves. Instead, Helm uses it to decide where to store the metadata of the release, which is kept in a Secret that is named `sh.helm.release.v1.<release-name>` and that is namespaced. Installing the CRD chart into the {{< reuse "agw-docs/snippets/namespace.md" >}} namespace keeps the release record for the CRDs next to the release record for the control plane, so that `helm list`, `helm upgrade`, and `helm uninstall` find both releases with the same `-n {{< reuse "agw-docs/snippets/namespace.md" >}}` flag. The CRDs themselves are registered cluster-wide and can be used from any namespace.

3. Install the {{< reuse "/agw-docs/snippets/kgateway.md" >}} Helm chart.

   1. **Optional**: Pull and inspect the {{< reuse "/agw-docs/snippets/kgateway.md" >}} Helm chart values before installation. You might want to update the Helm chart values files to customize the installation. For example, you might change the namespace, update the resource limits and requests, or enable extensions such as for AI.

      ```sh
      helm pull {{< reuse "agw-docs/snippets/helm-path.md" >}} --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}}

      tar -xvf {{< reuse "agw-docs/snippets/helm-agentgateway.md" >}}-{{< reuse "agw-docs/versions/helm-version-flag.md" >}}.tgz

      open {{< reuse "agw-docs/snippets/helm-agentgateway.md" >}}/values.yaml
      ```

   2. Install {{< reuse "/agw-docs/snippets/kgateway.md" >}} control plane by using Helm. If you modified the `values.yaml` file with custom installation values, add the `-f {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}/values.yaml` flag.

      {{< tabs >}}
{{% tab name="Basic installation" %}}
{{< version include-if="main" >}}This version of the docs covers unreleased work, so the version that this command installs is the nightly development build. The `--set controller.image.pullPolicy=Always` option is included so that you get the latest image rather than a cached one. For a production install, use a released version of the docs, or refer to the exact image digest instead. For more information, see [Development builds]({{< link-hextra path="/documentation/install/advanced/#development-builds" >}}).{{< /version >}}



```sh
helm upgrade -i -n {{< reuse "agw-docs/snippets/namespace.md" >}} {{< reuse "agw-docs/snippets/helm-agentgateway.md" >}} {{< reuse "/agw-docs/snippets/helm-path.md" >}} \
--version {{< reuse "agw-docs/versions/helm-version-flag.md" >}}{{< version include-if="main" >}} \
--set controller.image.pullPolicy=Always{{< /version >}}
```


{{% /tab %}}
{{% tab name="Custom values file" %}}




```sh
helm upgrade -i -n {{< reuse "agw-docs/snippets/namespace.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} {{< reuse "/agw-docs/snippets/helm-path.md" >}} \
--version {{< reuse "agw-docs/versions/helm-version-flag.md" >}} \
-f {{< reuse "agw-docs/snippets/helm-agentgateway.md" >}}/values.yaml
```


{{% /tab %}}
{{% tab name="Experimental" %}}
When using a development build {{< reuse "agw-docs/versions/patch-dev.md" >}}, add the `--set controller.image.pullPolicy=Always` option to ensure you get the latest image. Alternatively, you can specify the exact image digest.




```sh
helm upgrade -i -n {{< reuse "agw-docs/snippets/namespace.md" >}} {{< reuse "agw-docs/snippets/helm-agentgateway.md" >}} {{< reuse "/agw-docs/snippets/helm-path.md" >}} \
--version {{< reuse "agw-docs/versions/patch-dev.md" >}} \
--set controller.image.pullPolicy=Always
```


{{% /tab %}}
      {{< /tabs >}}

      Example output:
      ```txt
      NAME: {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}
      LAST DEPLOYED: Thu Feb 13 14:03:51 2025
      NAMESPACE: {{< reuse "agw-docs/snippets/namespace.md" >}}
      STATUS: deployed
      REVISION: 1
      TEST SUITE: None
      ```

1. Verify that the control plane is up and running.

   ```sh
   kubectl get pods -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   Example output:

   ```txt
   NAME                                      READY   STATUS    RESTARTS   AGE
   {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}-78658959cd-cz6jt             1/1     Running   0          12s
   ```

2. Verify that the `{{< reuse "/agw-docs/snippets/gatewayclass.md" >}}` GatewayClass is created. You can optionally take a look at how the GatewayClass is configured by adding the `-o yaml` option to your command.

   ```sh
   kubectl get gatewayclass {{< reuse "/agw-docs/snippets/gatewayclass.md" >}}
   ```

   Example output: 
   
   ```txt
   NAME             CONTROLLER                       ACCEPTED   AGE   
   {{< reuse "/agw-docs/snippets/gatewayclass.md" >}}     agentgateway.dev/{{< reuse "/agw-docs/snippets/gatewayclass.md" >}}    True       6m36s
   ```
