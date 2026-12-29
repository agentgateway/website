---
title: Backend TLS
weight: 10
description: Configure TLS for secure connections to backend services.
---

Attaches to: {{< badge content="Backend" path="/documentation/configuration/backends/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

By default, requests to backends use HTTP.
To use HTTPS, configure a backend {{< gloss "TLS (Transport Layer Security)" >}}TLS{{< /gloss >}} policy.

{{< tabs >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    backendTLS:
      # A file containing the root certificate to verify.
      # If unset, the system trust bundle will be used.
      root: ./certs/root-cert.pem
      # For mutual TLS, the client certificate to use
      cert: ./certs/cert.pem
      # For mutual TLS, the client certificate key to use.
      key: ./certs/key.pem
      # The server name to use for SNI and certificate verification.
      # hostname: backend.internal.example.com
      # If set, hostname verification is disabled
      # insecureHost: true
      # If set, all TLS verification is disabled
      # insecure: true
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:8443
    policies:
      backendTLS:
        # A file containing the root certificate to verify.
        # If unset, the system trust bundle will be used.
        root: ./certs/root-cert.pem
        # For mutual TLS, the client certificate to use
        cert: ./certs/cert.pem
        # For mutual TLS, the client certificate key to use.
        key: ./certs/key.pem
        # The server name to use for SNI and certificate verification.
        # hostname: backend.internal.example.com
        # If set, hostname verification is disabled
        # insecureHost: true
        # If set, all TLS verification is disabled
        # insecure: true
```
{{< /tab >}}
{{< /tabs >}}

The `backendTLS` policy supports the following fields.

| Field | Description |
|-------|-------------|
| `root` | The path to a file with the root certificate that verifies the backend certificate. If unset, agentgateway uses the system trust bundle. If set, the file replaces the system trust bundle for this backend instead of adding to the bundle, so agentgateway refuses a certificate from a public CA unless the file also holds that CA. |
| `cert` | The path to the client certificate for mutual TLS. |
| `key` | The path to the private key of the client certificate for mutual TLS. |
| `hostname` | The server name that agentgateway sends as Server Name Indication (SNI) and verifies the backend certificate against. If unset, agentgateway uses the host that it connects to. |
| `subjectAltNames` | A list of names that agentgateway accepts instead of `hostname`. Agentgateway accepts the certificate if the certificate is valid for any name in the list, and no longer checks the certificate against `hostname`. This setting does not change the SNI, so set `hostname` as well if the backend needs a specific SNI. |
| `insecureHost` | If set to `true`, agentgateway skips only the name check. The certificate must still be signed by a trusted CA, either the CA in `root` or, if `root` is unset, a CA in the system trust bundle. Use this setting when the name cannot be listed or changes, not to trust a certificate from an unknown CA. This setting takes precedence over `subjectAltNames`. |
| `insecure` | If set to `true`, agentgateway disables all TLS verification. |
| `keyExchangeGroups` | The key exchange groups that agentgateway offers to the backend, in order of preference. The possible values are `X25519`, `P-256`, `P-384`, `X25519_MLKEM768`, and `MLKEM1024`. If omitted, agentgateway uses its default groups. For more information, see [Post-quantum key exchange](#post-quantum). |
| `spiffe` | Gets the client certificate and trusted CAs from the SPIFFE Workload API instead of from files. For more information, see [Use SPIFFE backend identities](#spiffe-backend-identities). |

By default, agentgateway verifies the backend certificate against the host that it connects to. Set `hostname` when the certificate is issued for a different name.

> [!NOTE]
> To use TLS for a custom prompt guard webhook, set `target.policies.backendTLS` on the webhook target instead. For more information, see [Configure webhook backend policies]({{< link-hextra path="/documentation/llm/prompt-guards/webhooks/#configure-webhook-backend-policies" >}}).

## Post-quantum key exchange {#post-quantum}

Agentgateway supports post-quantum key exchange with the hybrid `X25519MLKEM768` group, which combines the classical X25519 key exchange with ML-KEM-768 (FIPS 203). `X25519MLKEM768` is the TLS group name that clients such as OpenSSL use. In the `keyExchangeGroups` field, set the group as `X25519_MLKEM768`. When agentgateway connects to a backend, agentgateway is the TLS client. The backend picks the group, but agentgateway decides which key shares to send first.

To opt in to ML-KEM-1024, include `MLKEM1024` in the `keyExchangeGroups` list.

By default, agentgateway sends a key share for the hybrid first, so a backend that supports ML-KEM negotiates the hybrid without any configuration. Agentgateway also sends an X25519 key share, so a backend without ML-KEM still connects in the same handshake.

To require post-quantum key exchange for a backend, list only `X25519_MLKEM768` in the `keyExchangeGroups` field. Connections to a backend that does not support the hybrid then fail the TLS handshake.

```yaml
policies:
  backendTLS:
    root: ./certs/root-cert.pem
    keyExchangeGroups:
    - X25519_MLKEM768
```

The hybrid requires the `aws-lc-rs` crypto provider that the official agentgateway builds use. Builds that use the SymCrypt crypto provider do not support ML-KEM. In these builds, the proxy rejects `X25519_MLKEM768` and `MLKEM1024` as unsupported key exchange groups. You cannot combine `keyExchangeGroups` with the `spiffe` setting in the same `backendTLS` policy. For a step-by-step walkthrough, including how to verify the negotiated group, see the [Post-quantum TLS on agentgateway](https://agentgateway.dev/blog/2026-12-03-post-quantum-tls-agentgateway/) blog post.

## Mutual TLS and certificate rotation {#mtls-files}

To originate mutual TLS (mTLS) to a backend, set the `cert` and `key` fields of the `backendTLS` policy to the client certificate and private key files. Set `root` to the CA bundle that verifies the backend server certificate.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: backend.example.com:443
    policies:
      backendTLS:
        root: /etc/agentgateway/certs/ca.crt
        cert: /etc/agentgateway/certs/tls.crt
        key: /etc/agentgateway/certs/tls.key
```

Agentgateway reads these files at startup and watches them. When a file changes, agentgateway reloads the configuration and uses the new certificate for new connections to the backend. You do not need to restart agentgateway. This behavior is useful when another process, such as a certificate manager or a SPIFFE helper, renews the certificate on disk.

When agentgateway reloads, it logs the changed file.

```
info  state_manager  resource changed, reloading  resource="file:/etc/agentgateway/certs/tls.crt"
info  state_manager  loaded config from File("/etc/agentgateway/config.yaml")
```

If the new files are not valid, such as when the certificate is not PEM or does not match the key, agentgateway logs an error and keeps using the previous configuration.

```
error  state_manager  Failed to reload config: keys may not be consistent: KeyMismatch
```

If you replace the certificate and the key with two separate writes, agentgateway might log this error after the first write, because the new certificate does not match the old key. The reload succeeds after the second write.

> [!NOTE]
> The `config.fileAccess` setting does not apply to the files that your configuration file references, such as the `root`, `cert`, and `key` files. Agentgateway loads these files at startup and when they change.

## Verify the backend name {#verify-backend-name}

Agentgateway checks that the backend certificate is signed by a trusted CA and is valid for a name. By default, the name is the host of the backend, such as `localhost` for a backend at `localhost:8443`. If the certificate is issued for a different name, set `hostname`. Agentgateway sends that name as the Server Name Indication (SNI) and checks the certificate against that name.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:8443
    policies:
      backendTLS:
        root: ./certs/root-cert.pem
        # Send this name as the SNI and verify the certificate against this name.
        hostname: backend.example.com
```

If you cannot connect to the backend by a name that the certificate lists, set `subjectAltNames` instead. Agentgateway accepts the certificate when the certificate is valid for any name in the list, and no longer checks the certificate against `hostname`. A certificate that is valid only for `hostname` is refused if `hostname` is not in the list.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: localhost:8443
    policies:
      backendTLS:
        root: ./certs/root-cert.pem
        # Accept the certificate if the certificate is valid for any of these names.
        subjectAltNames:
        - backend.example.com
        - backend.internal.example.com
```

If the backend certificate fails verification, agentgateway ends the connection before it sends the request and returns a `503` response. The backend does not receive the request.

## Use SPIFFE backend identities {#spiffe-backend-identities}

Instead of certificate files, agentgateway can get its client certificate and the certificate authorities (CAs) that verify the backend from the [SPIFFE Workload API](https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/#spiffe-workload-api), such as from a SPIRE agent. Agentgateway refreshes them automatically.

Before you begin, run a SPIFFE Workload API provider on the same host, such as a [SPIRE agent](https://spiffe.io/docs/latest/spire-about/), and register an entry for the agentgateway process.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
config:
  spiffe:
    endpoint: unix:///tmp/spire-agent/public/api.sock
gateways:
  default:
    port: 3000
routes:
- backends:
  - host: backend.example.com:443
    policies:
      backendTLS:
        spiffe: {}
        subjectAltNames:
        - spiffe://example.org/ns/backend/sa/app
```

| Field | Description |
|-------|-------------|
| `config.spiffe.endpoint` | Address of the Workload API socket. If the gateway has no identity yet, agentgateway waits for one before it becomes ready. |
| `backendTLS.spiffe` | Turns on SPIFFE for the connection to the backend. The section has no fields. You cannot combine it with `cert`, `key`, `root`, `insecure`, `insecureHost`, or `keyExchangeGroups`. |
| `backendTLS.subjectAltNames` | The SPIFFE IDs or DNS names that agentgateway accepts in the backend certificate. If you omit this field, agentgateway accepts any identity in its own trust domain. |

To accept a backend in a federated trust domain, list its SPIFFE ID, such as `spiffe://partner.example/ns/backend/sa/app`. Agentgateway then uses the CAs of that trust domain. A DNS name in the list does not add a trust domain.

You can also use a SPIFFE identity for the certificate of a gateway. For more information, see [Use SPIFFE identities]({{< link-hextra path="/documentation/configuration/listeners/#spiffe" >}}).

## Invalid backend TLS settings {#invalid-backend-tls-settings}

If a `backendTLS` block is invalid, such as when the `root` file does not contain valid PEM, agentgateway rejects the configuration instead of sending requests to the backend without TLS. At startup, agentgateway exits with code `1` and an error such as `Error: base64 decode error: InvalidCharacter(33)`. When you edit the configuration file of a running agentgateway, agentgateway logs `Failed to reload config` with the error and keeps using the previous configuration.
