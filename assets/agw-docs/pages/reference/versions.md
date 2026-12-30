Review the following information about supported release versions for the [agentgateway project](https://github.com/agentgateway/agentgateway).

## Supported versions

| agentgateway | Release date | Kubernetes | Gateway API`*` | MCP spec`†` | Helm | Istio`‡` |
|--------------|--------------|------------|----------------|----------|------|----------|
| 1.10.x | TBD | 1.32 - 1.37 | 1.5 - 1.7 | 2026-07-28 | >= 3.12 | 1.23 - 1.32 |
| 1.9.x | 30 Dec 2026 | 1.32 - 1.37 | 1.5 - 1.7 | 2026-07-28 | >= 3.12 | 1.23 - 1.32 |
| 1.8.x | 30 Nov 2026 | 1.32 - 1.37 | 1.5 - 1.7 | 2026-07-28 | >= 3.12 | 1.23 - 1.32 |
| 1.7.x | 27 Oct 2026 | 1.32 - 1.37 | 1.4 - 1.6 | 2026-07-28 | >= 3.12 | 1.23 - 1.31 |
| 1.6.x | 02 Oct 2026 | 1.32 - 1.37 | 1.4 - 1.6 | 2026-07-28 | >= 3.12 | 1.23 - 1.31 |
| 1.5.x | 27 Aug 2026 | 1.32 - 1.37 | 1.4 - 1.6 | 2026-07-28 | >= 3.12 | 1.23 - 1.30 |
| 1.4.x | 27 Jul 2026 | 1.31 - 1.36 | 1.4 - 1.6 | 2026-07-28 | >= 3.12 | 1.23 - 1.30 |
| 1.3.x | 18 Jun 2026 | 1.31 - 1.36 | 1.3 - 1.5 | 2025-11-25 | >= 3.12 | 1.23 - 1.30 |
| 1.2.x | 14 May 2026 | 1.31 - 1.36 | 1.3 - 1.5 | 2025-11-25 | >= 3.12 | 1.23 - 1.29 |
| 1.1.x | 09 Apr 2026 | 1.31 - 1.35 | 1.3 - 1.5 | 2025-06-18 | >= 3.12 | 1.23 - 1.29 |
| 1.0.x | 16 Mar 2026 | 1.31 - 1.35 | 1.3 - 1.5 | 2025-06-18 | >= 3.12 | 1.23 - 1.29 |
| 2.2.x | 09 Feb 2026 | 1.31 - 1.35 | 1.2 - 1.4 | 2025-06-18 | >= 3.12 | 1.23 - 1.27 |

`*` Gateway API versions: The agentgateway project is conformant to the Kubernetes Gateway API specification. For more details, see the [Gateway API docs](https://gateway-api.sigs.k8s.io/docs/implementations/list/#agentgateway) and agentgateway conformance report per version, such as Gateway API [v1.7](https://github.com/kubernetes-sigs/gateway-api/tree/main/conformance/reports/v1.7/agentgateway-agentgateway). {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}On Azure Kubernetes Service (AKS) with [managed Gateway API](https://learn.microsoft.com/azure/aks/managed-gateway-api), AKS installs and manages the standard channel Gateway API CRD bundle. The bundle version follows the Kubernetes version of the cluster: Kubernetes 1.35 installs Gateway API v1.4.1, 1.36 installs v1.5.1, and 1.37 or later installs v1.6.1. Choose a Kubernetes version whose bundle is in the Gateway API range in the table for your agentgateway version.{{< /version >}}

`†` Agentgateway supports the MCP spec at the listed version. {{< version include-if="1.3.x,1.2.x,1.1.x" >}}Earlier versions might also work, but are not guaranteed. Make sure that your MCP clients are not running at a more recent version than your MCP servers.{{< /version >}}{{< version exclude-if="1.3.x,1.2.x,1.1.x" >}}For more information, see [MCP spec compatibility]({{< link-hextra path="/documentation/mcp/spec-compatibility/" >}}).{{< /version >}}

`‡` Istio versions: Istio must run on a compatible version of Kubernetes. For example, Istio 1.29 is tested, but not supported, on Kubernetes 1.30. For more information, see the [Istio docs](https://istio.io/latest/docs/releases/supported-releases/).

## Release development {#release}

New features for agentgateway are developed on `main` before being part of a release. Tags are created off of `main` for each release, such as `v1.0.0`.

### Release process {#release-process}

Development of a quality stable release on `main` typically follows this process:

1. New feature development is suspended on `main`.
2. Release candidates are created, such as `{{< reuse "/agw-docs/versions/short.md" >}}.0-rc.1`, `{{< reuse "/agw-docs/versions/short.md" >}}.0-rc.2`, and so on.
3. A full suite of tests is performed for each release candidate. Testing includes all documented workflows, a test matrix of all supported platforms, and more.
4. Documentation for that release is prepared, vetted, and staged.
5. The stable minor version is released as part of a tag, such as `v1.0.0`.
6. Feature development on `main` is resumed.

### Feature development on main branch {#release-main}

Feature development is performed on the `main` branch. Merges to `main` trigger CI tests and linting, but do not automatically produce published development builds. Releases are tag-driven: a build is published only when a version tag (such as `v1.0.0`) is pushed or a release is triggered manually.

### Backports {#release-backport}

New features are neither developed nor backported to long-term support branches. However, critical patches, bug fixes, and documentation updates are released as needed.

## Experimental features in Gateway API {#experimental-features}

{{< reuse "/agw-docs/snippets/k8sgwapi-exp.md" >}}
