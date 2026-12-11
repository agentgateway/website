Use an {{< reuse "agw-docs/snippets/policy.md" >}} resource to configure additional TLS settings for your listeners, such as the minimum and maximum TLS version, supported cipher suites, APN protocols, and the TLS handshake timeout. 

```yaml
kubectl apply -f - <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: tls-settings
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
  labels:
    app: agentgateway
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
  frontend: 
    tls: 
      alpnProtocols: ["h2"]
      cipherSuites: ["TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256"]
      maxProtocolVersion: "1.3"
      minProtocolVersion: "1.2"
      handshakeTimeout: 5s
EOF
```

The following settings are supported: 

| Setting | Description | 
| -- | -- | 
| `alpnProtocols` | A comma-delimited list of the application protocol that the agentgateway proxy can use during a TLS handshake. In this example, `HTTP/2` is used.|
| `cipherSuites` | A comma-delimited list of the cipher suites that the agentgateway proxy can use during a TLS handshake. The example shows the `TLSv1_2` and `TLSv1_3` cipher suites.| 
| `minProtocolVersion` | Enforce a minimum TLS version for the listener to use. In this example, TLS version 1.2 is used. Supported values are `1.2` and `1.3`. |
| `maxProtocolVersion` | Enforce a maximum TLS version for the Gateway to use. In this example, TLS version 1.3 is used. Supported values are `1.2` and `1.3`. |
| `handshakeTimeout` | How long the listener waits for a client to complete the TLS handshake before it closes the connection, as a duration such as `5s` or `500ms`. The minimum is `100ms`. If not set, defaults to `15s`. |{{< version exclude-if="1.0.x,1.1.x,2.2.x" >}}
| `keyExchangeGroups` | Ordered list of key exchange groups allowed for the listener. Supported API values are `X25519`, `P-256`, `P-384`, `X25519_MLKEM768`{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}, `MLKEM1024`{{< /version >}}. If omitted, agentgateway uses the crypto provider's default groups. Availability depends on the build's crypto provider and FIPS mode. |{{< /version >}}

Set all the TLS settings for a Gateway in one {{< reuse "agw-docs/snippets/policy.md" >}}. If two policies set `frontend.tls` for the same Gateway, the settings are not merged. Only the `tls` settings of the oldest policy apply, even though both policies report the `Accepted` and `Attached` conditions.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,2.2.x" >}} For more information, see [Equal specificity]({{< link-hextra path="/documentation/about/policies/target-merge/#ties" >}}).{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,2.2.x" >}}
To restrict key exchange groups, add `keyExchangeGroups` under `spec.frontend.tls` in the policy. For example:

```yaml
spec:
  frontend:
    tls:
      keyExchangeGroups: ["P-256", "P-384"]
```

The list replaces the default groups. Clients must support at least one of the configured groups to complete the TLS handshake.

## Post-quantum key exchange {#post-quantum}

Agentgateway supports post-quantum key exchange with the hybrid `X25519MLKEM768` group, which combines the classical X25519 key exchange with ML-KEM-768 (FIPS 203). An attacker who records the traffic must break both algorithms to decrypt it, so the traffic stays protected even after quantum computers can break X25519. `X25519MLKEM768` is the TLS group name that clients such as OpenSSL use. In the `keyExchangeGroups` field, set the group as `X25519_MLKEM768`.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
To opt in to ML-KEM-1024, include `MLKEM1024` in the `keyExchangeGroups` list.
{{< /version >}}

The hybrid is in the default key exchange groups for listeners, so you do not need to change your configuration or certificates. Clients that offer the hybrid, such as current browsers, Go 1.24 or later, and OpenSSL 3.5 or later, including curl when it is built with OpenSSL 3.5 or later, negotiate it in TLS 1.3. Older clients fall back to a classical group. The hybrid requires the `aws-lc-rs` crypto provider that the official agentgateway builds use.

To require post-quantum key exchange, allow only TLS 1.3 and the hybrid group. Clients that cannot offer the hybrid, including all TLS 1.2 clients, then fail the TLS handshake, so check your clients before you enforce it.

```yaml
spec:
  frontend:
    tls:
      minProtocolVersion: "1.3"
      keyExchangeGroups: ["X25519_MLKEM768"]
```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,2.2.x" >}}
{{< version include-if="1.5.x,1.6.x,1.7.x,1.8.x" >}}
Builds that use the SymCrypt crypto provider do not support ML-KEM. In these builds, the proxy silently replaces `X25519_MLKEM768` with X25519 and does not report an error, so this setting does not enforce post-quantum key exchange.
{{< /version >}}
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
Builds that use the SymCrypt crypto provider do not support ML-KEM. In these builds, the proxy rejects `X25519_MLKEM768` and `MLKEM1024` as unsupported key exchange groups.
{{< /version >}}
{{< /version >}}

To check the negotiated group, connect to an HTTPS listener with OpenSSL 3.5 or later. Replace the address, port, and hostname with the values of your Gateway listener.

```sh
openssl s_client -connect $INGRESS_GW_ADDRESS:443 -servername www.example.com -tls1_3 -groups X25519MLKEM768 -brief </dev/null
```

Example output:

```console
Protocol version: TLSv1.3
Negotiated TLS1.3 group: X25519MLKEM768
```

For a step-by-step walkthrough, including backend connections, see the [Post-quantum TLS on agentgateway](https://agentgateway.dev/blog/2026-12-03-post-quantum-tls-agentgateway/) blog post.
{{< /version >}}
