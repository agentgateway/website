---
title: Inference routing
weight: 50
description: Configure Kubernetes Gateway API or standalone inference routing for AI workloads.
aliases:
  - ../inference/
---

Agentgateway supports the Kubernetes Gateway API Inference Extension in two
deployment modes.

## Kubernetes Gateway API mode

In Kubernetes Gateway API mode, agentgateway runs as the gateway data plane for
Gateway API resources. You install the Inference Extension CRDs, create an
`InferencePool`, and route to that pool from an `HTTPRoute`. The Endpoint Picker
Extension (EPP) acts as an extension service that selects the best model server
endpoint for each inference request.

Use this mode when you want Gateway API integration, `InferencePool` resources,
traffic splitting, route matching, and other Kubernetes networking features.

{{% upstream %}}[Set up Kubernetes inference routing](/docs/kubernetes/latest/documentation/llm/inference/).{{% /upstream %}}{{% downstream %}}[Set up Kubernetes inference routing](/docs/kubernetes/latest/documentation/llm/inference/).{{% /downstream %}}

## Standalone request scheduler mode

In standalone request scheduler mode, agentgateway runs as a sidecar proxy with
the EPP. The proxy and EPP communicate over localhost, and agentgateway uses its
standalone `inferenceRouting` local configuration to route requests to a
synthetic service before consulting the EPP for endpoint selection.

Use this mode for single-tenant or job-scoped workloads where deploying a full
Gateway API stack would add unnecessary operational overhead. In this mode, the
[upstream standalone Helm chart](https://github.com/llm-d/llm-d-router/tree/main/config/charts)
can deploy agentgateway as the sidecar proxy with `proxyType: agentgateway`.

Standalone request scheduler mode does not support `InferencePool`. The
standalone configuration must define a top-level synthetic service, such as a
`services` entry, and the route backend must reference that service. When EPP
owns endpoint discovery, set `destinationMode: passthrough` so EPP-selected
destinations can be forwarded to directly without matching local workload
endpoint data.

For example, the standalone agentgateway configuration defines the synthetic
service in `services`, and the route backend references it as
`default/my-model`.


{{% github-yaml url="https://raw.githubusercontent.com/agentgateway/agentgateway/v1.8.0/examples/llm-standalone-epp/config.yaml" %}}

See the [agentgateway llm-standalone-epp example](https://github.com/agentgateway/agentgateway/blob/v1.8.0/examples/llm-standalone-epp/README.md).

### Hostname destinations {#hostname-destinations}

The EPP returns the selected endpoint as `host:port` in the `x-gateway-destination-endpoint` header. The host can be an IP address or a DNS hostname, such as `model-east.example.com:443`.

A hostname lets a global EPP route requests to a shared gateway or cloud load balancer in another cluster.

Set `destinationMode` to control which destinations agentgateway accepts.

| `destinationMode` | IP address | DNS hostname |
|-------------------|------------|--------------|
| `validated` (default) | Accepted when the address matches an endpoint of the local service. | Rejected with `503`: hostnames cannot match local endpoints. The log indicates that `passthrough` mode is required. |
| `passthrough` | Accepted. | Accepted. Agentgateway resolves the hostname through DNS. |

Both modes reject `unix:` socket paths. An EPP cannot route requests to a local socket.

The following configuration accepts hostname destinations. The EPP itself is also reached by hostname.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
services:
- name: my-model
  namespace: default
  hostname: my-model
  vips: []
  ports:
    "8000": 8000
gateways:
  default:
    port: 4000
routes:
- name: standalone-epp
  matches:
  - path:
      pathPrefix: /v1/chat/completions
  backends:
  - service:
      name: default/my-model
      port: 8000
    policies:
      inferenceRouting:
        endpointPicker:
          host: epp.example.internal:9002
        destinationMode: passthrough
```

| Setting | Description |
|---------|-------------|
| `services` | The synthetic service that the route backend references. The EPP picks the real endpoint, so the service lists no addresses. |
| `inferenceRouting.endpointPicker.host` | The address of the EPP, as `host:port`. |
| `inferenceRouting.destinationMode` | Set to `passthrough` (lowercase) to accept hostname destinations. |

Check the configuration before you start agentgateway.

```sh
agentgateway --validate-only -f config.yaml
```

Example output:

```console
Configuration is valid!
```
