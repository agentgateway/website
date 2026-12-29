Agentgateway is based on the [Kubernetes Gateway API](https://gateway-api.sigs.k8s.io/).
Gateway API is an official Kubernetes project that focuses on managing L4 and L7 traffic routing in Kubernetes environments.
Along with core functionality, Gateway API provides a rich set of extension points for advanced use cases.
Agentgateway uses these extension points to provide functionality beyond what is provided by the core Kubernetes API.

## Conformance

Unlike other implementations of Gateway API, agentgateway is the only data plane designed from the ground up for
Kubernetes.
As a result, agentgateway offers some of the most comprehensive support for the Gateway API.

You can review the conformance test results by version in the [Gateway API docs](https://gateway-api.sigs.k8s.io/docs/implementations/list/#conformance-levels). For example, see the [agentgateway report for Gateway API v1.7](https://github.com/kubernetes-sigs/gateway-api/tree/main/conformance/reports/v1.7/agentgateway-agentgateway).

Gateway API features can graduate from the experimental channel to the standard channel independently of agentgateway releases. The following table distinguishes agentgateway support from upstream channel status. Features marked standard still require experimental CRDs when used with Gateway API versions before their graduation.

| Feature                                                                   | GEP                                                       | Status                                  | Gateway API channel |
|---------------------------------------------------------------------------|-----------------------------------------------------------|-----------------------------------------| --- |
| Client Certificate Validation for TLS terminating at the Gateway Listener | [GEP-91](https://gateway-api.sigs.k8s.io/geps/gep-91)     | ✅ Supported                             | Standard since 1.5 |
| HTTP Auth                                                                 | [GEP-1494](https://gateway-api.sigs.k8s.io/geps/gep-1494) | ✅ Supported                             | Experimental |
| Session Persistence                                                       | [GEP-1619](https://gateway-api.sigs.k8s.io/geps/gep-1619) | ❌ Unsupported                           | Experimental |
| ListenerSets                                                              | [GEP-1713](https://gateway-api.sigs.k8s.io/geps/gep-1713/) | ✅ Supported                             | Standard since 1.5 |
| HTTPRoute Retries                                                         | [GEP-1731](https://gateway-api.sigs.k8s.io/geps/gep-1731) | ✅ Supported                             | Standard since 1.7 |
| Gateway API Interaction with Multi-Cluster Services                       | [GEP-1748](https://gateway-api.sigs.k8s.io/geps/gep-1748) | ❌ Unsupported                           | Experimental |
| CORS Filter                                                               | [GEP-1767](https://gateway-api.sigs.k8s.io/geps/gep-1767) | ✅ Supported                             | Standard since 1.5 |
| TLS based passthrough Route / TLSRoute                                    | [GEP-2643](https://gateway-api.sigs.k8s.io/geps/gep-2643) | ✅ Supported                             | Standard since 1.5 |{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
| UDPRoute                                                                  | [GEP-2645](https://gateway-api.sigs.k8s.io/geps/gep-2645) | ✅ Supported                             | Standard since 1.6 |{{< /version >}}
| Complete Backend mutual TLS Configuration                                 | [GEP-3155](https://gateway-api.sigs.k8s.io/geps/gep-3155) | ❌ Unsupported (supported via extension) | Standard since 1.5 |
| Retry Budgets                                                             | [GEP-3388](https://gateway-api.sigs.k8s.io/geps/gep-3388) | ❌ Unsupported                           | Experimental |
| Gateway TLS Updates for HTTP/2 Connection Coalescing                      | [GEP-3567](https://gateway-api.sigs.k8s.io/geps/gep-3567) | ✅ Supported                             | Standard since 1.5 |
| Telemetry API (`XTelemetryPolicy`)                                        | [GEP-4768](https://gateway-api.sigs.k8s.io/geps/gep-4768) | ❌ Unsupported                           | Experimental |
| Gateway Address Routability                                               | [GEP-5093](https://gateway-api.sigs.k8s.io/geps/gep-5093) | ✅ Supported (`Cluster` only)            | Experimental |
| Pre-Routing Filters (listener `filters`)                                  | [GEP-5224](https://gateway-api.sigs.k8s.io/geps/gep-5224) | ✅ Supported (`ExternalAuth` only)       | Experimental |

{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
Address routability and listener filters require the experimental channel of Gateway API 1.7 or later. For more information, see [Request a cluster-only address on the Gateway]({{< link-hextra path="/documentation/setup/customize/configs/#routability" >}}) and [Listener ExternalAuth filter]({{< link-hextra path="/documentation/security/extauth/byo-ext-auth-service/#listener-filter" >}}).
{{< /version >}}

## Extensions

To add functionality that is missing in the core Gateway API, agentgateway provides a number of extensions.
Some of these add completely novel functionality, such as support for the MCP protocol, while others provide more rich
functionality for existing features.

This section describes the extensions that overlap with the core Gateway API.
For a full list of extensions, refer to the rest of the documentation.

When a feature is implemented in both the core Gateway API and an extension, you have the choice to use either API.
- If you value building on the portable standard and do not require the additional functionality, then use the core Gateway API.
- If you require the additional functionality, or want the ability to expand to use additional functionality in the future without requiring a migration, then use the agentgateway extension.

| Feature                     | Gateway API                                                                                          | Agentgateway extension                         | Differences                                                                                                                                              |
|-----------------------------|------------------------------------------------------------------------------------------------------|------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------|
| Originating TLS to backends | [BackendTLSPolicy](https://gateway-api.sigs.k8s.io/reference/api-types/policy/backendtlspolicy/)                      | `AgentgatewayPolicy` `.backend.tls`            | Agentgateway supports mutual TLS (mTLS), automatic SNI and SAN validation, ALPN customization, and the ability to (optionally) disable TLS verification. |
| Header manipulation         | [HTTPRoute header modifier](https://gateway-api.sigs.k8s.io/reference/api-types/httproute/#filters-optional)   | `AgentgatewayPolicy` `.traffic.transformation` | Agentgateway supports setting headers based on CEL expressions, rather than just static values. |
| External Authorization      | [HTTPRoute ExternalAuth filter](https://gateway-api.sigs.k8s.io/geps/gep-1494/)                      | `AgentgatewayPolicy` `.traffic.extAuth`        | Agentgateway supports more advanced configuration, such as automatic redirects (to sign-in pages), and more control over request and response processing. |
| HTTP Filters                | [Filters inline in HTTPRoute](https://gateway-api.sigs.k8s.io/reference/api-types/httproute/#filters-optional) | `AgentgatewayPolicy` `.traffic`                | Agentgateway allows all policies to be either configured as inline HTTPRoute filters, or as standalone policies attached to objects like Gateway and HTTPRoute, allowing more flexibility and re-use. |

## Comparison with other implementations {#implementations}

The Kubernetes Gateway API has more than 40 [implementations](https://gateway-api.sigs.k8s.io/docs/implementations/list/) at the time of this writing.
If you are in the process of evaluating a Gateway API implementation, consider the following factors:



**Conformance level**: Is the implementation up to date? The Gateway API docs [set three levels of conformance](https://gateway-api.sigs.k8s.io/docs/implementations/list/#conformance-levels), depending on the level of commitment to the Gateway API by version.
- Prefer conformant implementations that pass tests for the past two releases of the Gateway API, such as kgateway with agentgateway.
- Review the release version-specific conformance reports. If an implementation is not listed, then it might be stale. Many implementations have not been updated for years, making them incompatible with the latest API.
- Confirm that the implementation is generally available. Some implementations might be in beta or alpha, and not yet ready for production use.

**Feature coverage**: Is the implementation correctly implementing the Gateway API specification for features that you use?
- Evaluate each implementation's conformance report for the version that you want to use. Unlike other conformance programs, Gateway API conformance **does not require passing all (or any) tests**, and instead lets implementations skip features.
- Confirm that basic functionality like HTTP Method matching, request timeouts, and so forth are supported by the implementation. Remember that because implementations can skip features, even a "passing" conformance report does not indicate basic functionality.

**Real-world performance**: Does the implementation behave well in real world scenarios?
- Consider that the conformance reports evaluate the correctness of an implementation in a simple environment. They do not test whether the implementation can scale up to thousands of routes, handle rapidly changing configuration, or gracefully handle changes without downtime.
- Review the unofficial [Gateway API Benchmarks](https://github.com/howardjohn/gateway-api-bench) as a starting point for evaluating the behavior of a Gateway API implementation. Agentgateway is featured in [Part 2](https://github.com/howardjohn/gateway-api-bench/blob/main/README-v2.md)!
