In this installation guide, you install {{< reuse "/agw-docs/snippets/kgateway.md" >}} in a Kubernetes cluster by using [Argo CD](https://argoproj.github.io/cd/). Argo CD is a declarative continuous delivery tool that is especially popular for large, production-level installations at scale. This approach incorporates Helm configuration files.

## Before you begin

1. Create or use an existing Kubernetes cluster. 
2. Install the following command-line tools.
   * [`kubectl`](https://kubernetes.io/docs/tasks/tools/#kubectl), the Kubernetes command line tool. Download the `kubectl` version that is within one minor version of the Kubernetes clusters you plan to use.
   * [`argo`](https://argo-cd.readthedocs.io/en/stable/cli_installation/), the Argo CD command line tool.
3. If you do not already have Argo CD installed in your cluster, install it.
   ```shell
   kubectl create namespace argocd
   until kubectl apply --server-side --force-conflicts -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/v3.6.3/manifests/install.yaml > /dev/null 2>&1; do sleep 2; done
   # wait for deployment to complete
   kubectl -n argocd rollout status deploy/argocd-applicationset-controller
   kubectl -n argocd rollout status deploy/argocd-dex-server
   kubectl -n argocd rollout status deploy/argocd-notifications-controller
   kubectl -n argocd rollout status deploy/argocd-redis
   kubectl -n argocd rollout status deploy/argocd-repo-server
   kubectl -n argocd rollout status deploy/argocd-server   
   ```
4. Update the default Argo CD password for the admin user to `gateway`.
   ```shell
   # bcrypt(password)=$2y$10$f6GlB5V/8OzCduEDEgBU.ugVn4vzxgT7cq7vuCebZAKoADaNve9Ve
   # password: gateway
   kubectl -n argocd patch secret argocd-secret \
    -p '{"stringData": {                         
    "admin.password": "$2y$10$f6GlB5V/8OzCduEDEgBU.ugVn4vzxgT7cq7vuCebZAKoADaNve9Ve",
    "admin.passwordMtime": "'$(date +%FT%T%Z)'"
    }}' 
   ```

## Install

Install {{< reuse "/agw-docs/snippets/kgateway.md" >}} by using Argo CD.

{{< reuse "agw-docs/snippets/argocd.md" >}}


## Next steps

Now that you have {{< reuse "/agw-docs/snippets/kgateway.md" >}} set up and running, check out the following guides to expand your gateway capabilities.




- [Set up your agentgateway proxy]({{< link-hextra path="/documentation/setup/gateway/" >}}). 
- Review the [LLM consumption]({{< link-hextra path="/documentation/llm/" >}}), [inference routing]({{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,2.2.x" >}}{{< link-hextra path="/documentation/inference/" >}}{{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,2.2.x" >}}{{< link-hextra path="/documentation/llm/inference/" >}}{{< /version >}}), [MCP]({{< link-hextra path="/documentation/mcp/" >}}), or [agent connectivity]({{< link-hextra path="/documentation/agent/" >}}) guides to learn more about common agentgateway use cases.
{{< version exclude-if="1.1.x" >}}- Deploy your apps in agentgateway by using [Argo Rollouts]({{< link-hextra path="/integrations/ci-cd/argo" >}}) {{< /version >}}


## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

Follow the [Uninstall with Argo CD guide]({{< link-hextra path="/documentation/operations/uninstall#argocd">}}).
