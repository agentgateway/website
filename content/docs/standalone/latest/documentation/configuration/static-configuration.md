---
title: Static configuration
weight: 10
description: Configure static settings that are applied at startup time.
---

Most agentgateway configurations dynamically update as you make changes to the gateways, routes, policies, backends, and so on. 

However, a few configurations are statically configured at startup. These static configurations are under the `config` section.

For example, use `config.customFunctions` to define reusable CEL expressions.
Agentgateway registers these functions at startup, so you must restart the
process after changing them. For syntax and examples, see
[Custom CEL functions]({{< link-hextra path="/reference/cel/custom-functions/" >}}).

## Choose the generated key curve {#generated-key-curve}

Use `config.eccCurve` to choose the elliptic curve for generated keys at
startup. The setting applies to the certificate authority (CA) client
certificate signing request (CSR) and dynamic CA leaf certificates. The default
is `P384`. To use the smaller P-256 keys instead, set the curve to `P256`.

```yaml
config:
  eccCurve: P256
```

| Field | Description |
| ----- | ----------- |
| `config.eccCurve` | Elliptic curve for generated keys in CA client CSRs and dynamic CA leaf certificates. Supported values are `P256` and `P384`. The default is `P384`. |
| `ECC_CURVE` | Environment variable that overrides `config.eccCurve`. Supported values are `P256` and `P384`. |

## Shutdown timing {#shutdown-drain}

Use `config.connectionMinTerminationDeadline` and
`config.connectionTerminationDeadline` to control graceful shutdown when the
process receives SIGTERM. During the minimum deadline, the gateway keeps
accepting new connections and asks clients on existing connections to close them
after the current request. After the minimum
deadline, the gateway closes the listener, refuses new connections, and lets
existing connections finish until all tracked connections close or the maximum
deadline passes.

```yaml
config:
  connectionMinTerminationDeadline: 10s
  connectionTerminationDeadline: 55s
```

| Field | Description |
| ----- | ----------- |
| `config.connectionMinTerminationDeadline` | Minimum time to keep accepting new connections after SIGTERM. Defaults to `0s`, so the gateway refuses new connections as soon as it receives SIGTERM. If this value is greater than the maximum deadline, the gateway uses the maximum deadline for both values. |
| `config.connectionTerminationDeadline` | Maximum total time to wait for connections to close gracefully. If omitted, the gateway uses the value of the `TERMINATION_GRACE_PERIOD_SECONDS` environment variable minus 5 seconds, or minus 1 second when the variable is `10` or less. If neither value is set, the gateway uses `5s`. |

The `CONNECTION_MIN_TERMINATION_DEADLINE` and `CONNECTION_TERMINATION_DEADLINE`
environment variables take precedence over these fields. Set them as durations,
such as `10s`.

## Cap the DNS cache time {#dns-max-ttl}

{{< reuse "agw-docs/pages/setup/dns-max-ttl.md" >}}

## Static configuration file schema

The following table shows the `config` file schema for static configurations at startup. For the full agentgateway schema of dynamic and static configuration, see the [reference docs]({{< link-hextra path="/reference/configuration/schema/" >}}).

{{% github-table url="https://raw.githubusercontent.com/agentgateway/agentgateway/refs/tags/v1.9.0/schema/config.md" 
   section="Configuration File Schema"
   exclude="^\\|.(gateways|routes|tcpRoutes|ui|binds|frontendPolicies|policies|services|workloads|backends|llm|mcp|routeGroups)"
   timeout="120s"
%}}
