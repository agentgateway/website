Set up listeners on your agentgateway proxy. A listener configures how your proxy accepts and processes incoming requests.

In the Kubernetes Gateway API, you can create listeners in two main ways:

* Inline as part of the Gateway resource.
* As a separate resource called a ListenerSet.

## Inline on the Gateway {#inline}

A common, simple approach is to write the listener inline on the Gateway resource. You have the flexibility to write different protocols, ports, and even TLS certificates. Each listener can specify its own hostname, or inherit the hostname of the Gateway. Gateways support up to 64 listeners.

Most examples in both the {{< reuse "agw-docs/snippets/kgateway.md" >}} and Kubernetes Gateway API docs use the inline approach.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
## UDP listeners {#udp-listeners}

Use a Gateway listener with `protocol: UDP` to attach UDPRoute resources. A Gateway can expose TCP and UDP listeners on the same port. The controller creates separate UDP and TCP binds for that port, and the generated Service exposes the UDP listener port with `protocol: UDP`.

The controller rejects a second UDP listener on the same port with a `ProtocolConflict` status reason.
{{< /version >}}

## ListenerSets {#listenersets}

With ListenerSets, you can group together listeners that have their own unique configuration, such as different protocols, ports, hostnames, or TLS settings. Then, the ListenerSet refers to a Gateway, which can be in a different namespace than the ListenerSet. The same Gateway can also have multiple ListenerSets.

Similar to Gateways, ListenerSets can have a maximum of 64 listeners. However, because you can attach multiple ListenerSets to a single Gateway, now a single Gateway can have more than 64 listeners. Keep in mind that more listeners can impact how long it takes to propagate configuration changes on the Gateway. If you have more than 1,000 listeners, consider attaching ListenerSets to multiple Gateways.

### ListenerSet use cases {#listenerset-use-cases}

As such, you might use ListenerSets for the following advantages:

- **Multitenancy**: You can let different teams create their own ListenerSets, but share the same Gateway and backing load balancing infrastructure.
- **Inheritance**: Because ListenerSets inherit routes and policies from the Gateway, you can standardize the configuration of listeners across a multitenant environment. Teams still have the flexibility to overwrite settings in the ListenerSet.
- **Large scale deployments**: By using ListenerSets, Gateways can have more than 64 listeners attached. Teams can also share the same ListenerSet configuration to avoid duplication.
- **Certificates for more listeners per gateway**: Because you can now have more than 64 listeners per Gateway, a single Gateway can forward secured traffic to more backends that might have their own certificates. This approach aligns with projects that might require service-level certificates, such as Istio Ambient Mesh or Knative.

The following diagram presents a simple illustration of how ListenerSets can help you decentralize route configuration in a multitenant environment at scale.

* Team 1 and Team 2 each manage their own Service and HTTPRoute resources within their respective namespaces.
* Each HTTPRoute refers to a namespace-local ListenerSet. This way, each team controls how their routes are exposed, such as the protocol, port, and TLS certificate settings.
* The ListenerSets from both teams share a common Gateway in a separate namespace. A separate Gateway team can setup and manage centralized infrastructure or enforce policies as appropriate.


```mermaid
flowchart TD

  subgraph team1 namespace
    SVC1[Services]
    HR1[HTTPRoutes]
    LS1[ListenerSet]
  end

  subgraph team2 namespace
    SVC2[Services]
    HR2[HTTPRoutes]
    LS2[ListenerSet]
  end

  subgraph shared namespace
    GW[Gateway]
  end

  HR1 -- "parentRef" --> LS1
  LS1 -- "parentRef" --> GW
  HR1 -- "backendRef" --> SVC1

  HR2 -- "parentRef" --> LS2
  LS2 -- "parentRef" --> GW
  HR2 -- "backendRef" --> SVC2
```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}
### Listener precedence {#listener-precedence}

{{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
Listeners that share a port must use the same protocol and the same bind mode. Each listener must also claim a hostname that no earlier listener on that port already claimed.
{{< /version >}}
{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
Listeners sharing a port must use the same bind mode. Protocols must also match, except that an HTTPS listener and a TLS listener can share a port.

The proxy selects between them by the connection's Server Name Indication (SNI) hostname. For an example, see [Share the HTTPS port with a TLS passthrough listener]({{< link-hextra path="/documentation/setup/listeners/https/#tls-passthrough-shared-port" >}}).

Each listener must claim a unique hostname on its port, even if the listeners allow routes from different namespaces. A listener without a hostname claims `*`, so only one is allowed per port.
{{< /version >}}

Several listeners can share a port, which is how one port serves more than one hostname. Each listener is checked against the listeners that are already accepted on its port, so precedence decides which listener keeps a contested setting.

{{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
The losing listener reports `Conflicted: True` and `Accepted: False` in its status, with a reason of `HostnameConflict`, `ProtocolConflict`, or `BindModeConflict`.
{{< /version >}}
{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
The losing listener reports `Conflicted: True`, `Accepted: False`, and `Programmed: False`. The reason is `HostnameConflict`, `ProtocolConflict`, or `BindModeConflict`.

The controller excludes the conflicted listener from the proxy configuration. It receives no traffic. The winning listener continues serving its hostname.

Example status for a TLS listener that claims `https.example.com` on port 443 after an earlier HTTPS listener already claimed it:

```yaml
listeners:
- name: tls-duplicate
  attachedRoutes: 0
  conditions:
  - type: Accepted
    status: "False"
    reason: HostnameConflict
    message: Found conflicting hostnames on listeners, all listeners on a single port must have unique hostnames
  - type: Conflicted
    status: "True"
    reason: HostnameConflict
  - type: Programmed
    status: "False"
    reason: HostnameConflict
  - type: ResolvedRefs
    status: "True"
    reason: ResolvedRefs
```

The parent resource reports `ListenersNotValid`:

- **Gateway**: Stays `Accepted: True`. Its message names each conflicted listener.
- **ListenerSet with at least one valid listener**: Stays `Accepted: True`.
- **ListenerSet whose listeners all conflict**: Reports `Accepted: False` and `Programmed: False`.
{{< /version >}}

Precedence follows the order that [GEP-1713](https://gateway-api.sigs.k8s.io/geps/gep-1713/#listener-precedence) defines:

1. Listeners written inline on the Gateway come before any listener that a ListenerSet contributes.
2. ListenerSets are ordered by `metadata.creationTimestamp`, oldest first.
3. ListenerSets that share a creation timestamp are ordered alphabetically, first by namespace and then by name.
4. Within a single ListenerSet, listeners keep the order that they appear in `spec.listeners`.

Precedence starts from the creation timestamp, so deleting and re-creating a ListenerSet gives that ListenerSet a later timestamp and sorts it behind every other ListenerSet on the same Gateway. Listeners that previously won a contested port then report a conflict instead.

### Listener status conditions {#listener-status}

The agentgateway controller manages only the standard `Accepted`, `Programmed`, `Conflicted`, and `ResolvedRefs` listener conditions. If another controller adds a listener condition, that condition stays in status. The added condition's `observedGeneration` and `lastTransitionTime` values stay unchanged during a status rebuild.

When an HTTPS listener refers to a certificate Secret in another namespace, the referenced namespace must contain a ReferenceGrant. The ReferenceGrant must permit the Gateway to read the Secret. Without that ReferenceGrant, the listener reports `ResolvedRefs: False` with `RefNotPermitted`, even when the Secret is also missing.
{{< /version >}}

### More information {#more-info}

The listener setup guides in this section include tabs for examples of using both the inline and ListenerSet approaches.

For more information about ListenerSets, see the [Kubernetes Gateway API docs](https://gateway-api.sigs.k8s.io/geps/gep-1713/).






