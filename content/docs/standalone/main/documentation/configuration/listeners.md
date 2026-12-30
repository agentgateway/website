---
title: Listeners
weight: 25
description: Define the ports, protocols, and TLS settings where agentgateway accepts incoming traffic.
---

Listeners are the entrypoints for traffic into agentgateway.
Agentgateway supports both {{< gloss "HTTP (Hypertext Transfer Protocol)" >}}HTTP{{< /gloss >}} and {{< gloss "TCP (Transmission Control Protocol)" >}}TCP{{< /gloss >}} traffic, with and without {{< gloss "TLS (Transport Layer Security)" >}}TLS{{< /gloss >}}.

You configure a listener as part of a gateway. A gateway with a single listener sets the protocol and TLS settings directly, and a gateway that serves multiple hostnames on one port uses the `listeners` field to define each one. For more information about gateways and how routes attach to them, see [Gateways]({{< link-hextra path="/documentation/configuration/gateways/" >}}).

## Listener names {#listener-names}

Give each listener an explicit `name`, so that policies, routes, and logs refer to it by a name that you control. A gateway without a `listeners` field has one implicit listener that you refer to by the gateway name.

If you still use the deprecated `binds` field, an unnamed listener gets a default name in the format `listener-<port>-<index>`, such as `listener-8080-0` for the first listener on port 8080. For a UDP listener, the format is `listener-<port>-udp-<index>`, such as `listener-53-udp-0`.

> [!WARNING]
> A policy that targets a listener name that does not exist has no effect. Agentgateway does not log an error, and `agentgateway --validate-only` does not report the problem. If you target a default name such as `listener0`, an authentication or authorization policy can stop protecting the listener without a warning. Set the listener's `name`, and use the same value in the policy's `listenerName`.

The following example names the listener `web`, and targets it with a policy that denies all requests.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
binds:
- port: 8080
  listeners:
  - name: web
    routes:
    - backends:
      - host: localhost:8000
policies:
- name:
    name: deny-all
    namespace: default
  target:
    gateway:
      gatewayName: default
      gatewayNamespace: default
      listenerName: web
  policy:
    authorization:
      rules:
      - deny: "true"
```

To verify that the policy applies, send a request to the listener.

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8080
```

Example output:

```console
403
```

All listeners under `binds` belong to one shared gateway, so each listener name must be unique across all ports. A listener name also cannot match the name of a gateway in the `gateways` map. Otherwise, the configuration fails to load with an error such as the following.

```console
listener name web is also the name of a gateway or of another listener
```

## HTTP Listeners

An HTTP listener can be configured by setting `protocol: HTTP` on the gateway.
This is also the default protocol if no protocol is specified.

You can add an HTTP listener in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
To add a gateway with an HTTP listener in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps. The steps create the same `http` gateway as the **Config file** tab.

1. Open **Traffic** > **Gateways**, and click **Add gateway**.
2. Enter `http` for the **Name** and `3000` for the **Port**.
3. Keep **HTTP** as the **Protocol**.

   {{< reuse-image src="img/ui-listeners-http.png" srcDark="img/ui-listeners-http-dark.png" alt="Add gateway drawer for the http gateway on port 3000 with the HTTP protocol" >}}

4. Click **Save gateway**.

Because HTTP is the default protocol, the UI leaves the `protocol` field out of the gateway entry.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
For example:
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  http:
    port: 3000
    protocol: HTTP
routes: []
```
{{% /tab %}}
{{< /tabs >}}

## HTTPS Listeners

Serving {{< gloss "HTTPS (HTTP Secure)" >}}HTTPS{{< /gloss >}} traffic requires TLS certificates and setting `protocol: HTTPS` on the gateway. When you set `tls`, the protocol defaults to `HTTPS`, so you can also omit the `protocol` field.

{{< tabs >}}
{{% tab name="UI" %}}
The following steps create the same `https` gateway as the **Config file** tab.

1. Open **Traffic** > **Gateways**, and click **Add gateway**.
2. Enter `https` for the **Name** and `443` for the **Port**.
3. Select **HTTPS** as the **Protocol**.
4. Expand the **TLS** section, and enter the paths to your files.
   * **Certificate**: `examples/tls/certs/cert.pem`
   * **Key**: `examples/tls/certs/key.pem`

   {{< reuse-image src="img/ui-listeners-https.png" srcDark="img/ui-listeners-https-dark.png" alt="Add gateway drawer for the https gateway on port 443 with the HTTPS protocol and the certificate and key from examples/tls/certs" >}}

5. Click **Save gateway**.

The certificate and key files must exist when you save. Relative paths resolve from the directory where agentgateway runs. The UI leaves out `protocol: HTTPS`, because setting `tls` implies it.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  https:
    port: 443
    protocol: HTTPS
    tls:
      cert: examples/tls/certs/cert.pem
      key: examples/tls/certs/key.pem
routes: []
```
{{% /tab %}}
{{< /tabs >}}

To generate a self-signed certificate for local testing, you can use `openssl`. Self-signed certificates trigger security warnings in browsers and clients, so use a certificate from a trusted certificate authority, such as Let's Encrypt, in production.

```sh
openssl req -x509 -newkey rsa:4096 -keyout key.pem -out cert.pem -days 365 -nodes -subj "/CN=localhost"
```

By default, a listener will match any traffic on the port.
To serve multiple hostnames on one port, add a named listener for each one under the gateway's `listeners` field and set the `hostname` field. Traffic is then routed based on the [hostname](https://en.wikipedia.org/wiki/Server_Name_Indication).
The most exact match will be used, as well as the corresponding TLS certificates.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open **Traffic** > **Gateways**, and click **Add gateway**.
2. Enter a **Name** and a **Port**, such as `web` and `443`.
3. Select **Multiple listeners**, and click **Save gateway**. The gateway gets one listener named `listener1`.

   > [!NOTE]
   > Select **Multiple listeners** before you change other fields. The option is unavailable after you select HTTPS or TLS, or add a policy to the gateway.

4. In the listener table of the `web` gateway, click the **Edit listener** icon for `listener1`, and fill out the **Edit listener** drawer.
   1. Enter `discrete` for the **Name**.
   2. Select **HTTPS** as the **Protocol**.
   3. Enter `a.example.com` for the **Hostname**.
   4. Expand the **TLS** section. Enter `examples/tls/certs/cert-a.pem` for the **Certificate** and `examples/tls/certs/key-a.pem` for the **Key**.

   {{< reuse-image src="img/ui-listeners-hostname.png" srcDark="img/ui-listeners-hostname-dark.png" alt="Edit listener drawer for listener1 on the web gateway, set up as an HTTPS listener for a.example.com with the cert-a.pem certificate and key-a.pem key" >}}

5. Click **Save listener**.
6. In the header of the `web` gateway, click the **Add listener** icon. In the **Add listener** drawer, create the `wildcard` listener in the same way as the `discrete` listener.
   1. Enter `wildcard` for the **Name**.
   2. Select **HTTPS** as the **Protocol**.
   3. Enter `*.example.com` for the **Hostname**.
   4. Expand the **TLS** section. Enter `examples/tls/certs/cert-wildcard.pem` for the **Certificate** and `examples/tls/certs/key-wildcard.pem` for the **Key**.
   5. Click **Save listener**.

The UI leaves out `protocol: HTTPS` on each listener, because setting `tls` implies it.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  web:
    port: 443
    listeners:
    - name: discrete
      protocol: HTTPS
      hostname: a.example.com
      tls:
        cert: examples/tls/certs/cert-a.pem
        key: examples/tls/certs/key-a.pem
    - name: wildcard
      protocol: HTTPS
      hostname: "*.example.com"
      tls:
        cert: examples/tls/certs/cert-wildcard.pem
        key: examples/tls/certs/key-wildcard.pem
routes: []
```
{{% /tab %}}
{{< /tabs >}}

To attach a route to one of these listeners instead of the whole gateway, reference it as `web/discrete` or `web/wildcard` in the route's `gateways` field.

### Require client certificates {#mtls}

To require clients to present a certificate, which is also called mutual TLS (mTLS), set the `root` field in the listener's `tls` section. The `root` file holds the certificate authority (CA) that signs your client certificates. A client that does not present a certificate from that CA fails the TLS handshake and gets no HTTP response.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  https:
    port: 3443
    tls:
      cert: ./certs/server.pem
      key: ./certs/server.key
      root: ./certs/ca.pem
routes: []
```

To send a request with a client certificate, pass the certificate and its key to your client. For example, with `curl`, use the `--cert` and `--key` options.

```sh
curl --cacert ./certs/ca.pem --cert ./certs/client.pem --key ./certs/client.key https://localhost:3443/
```

### Use SPIFFE identities {#spiffe}

Use the [SPIFFE Workload API](https://spiffe.io/docs/latest/spiffe-about/spiffe-concepts/#spiffe-workload-api) to get the server certificate and trusted CAs. Register the gateway with a provider such as SPIRE and set `config.spiffe.endpoint` to its socket address.

Set `tls.spiffe` instead of `cert`, `key`, and `root`. Each client must present a SPIFFE certificate (X.509-SVID).

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
config:
  spiffe:
    endpoint: unix:///tmp/spire-agent/public/api.sock
gateways:
  https:
    port: 3443
    protocol: HTTPS
    tls:
      spiffe:
        additionalTrustDomains:
        - partner.example
routes:
- gateways: [https]
  backends:
  - host: httpbin:8080
```

Replace `httpbin:8080` with your backend address. By default, the gateway trusts clients only from its own domain. For each domain in `additionalTrustDomains`, the Workload API must supply a trust bundle.

To allow only specific clients, check the `source.spiffeId` variable in an [authorization policy]({{< link-hextra path="/documentation/configuration/security/authorization/http-authz/" >}}).

### Restrict TLS versions and cipher suites {#tls-versions}

By default, an HTTPS listener accepts TLS 1.2 and TLS 1.3 connections with any of the default cipher suites. To narrow these settings for one listener, set the `minTLSVersion`, `maxTLSVersion`, and `cipherSuites` fields in the listener's `tls` section. The following example accepts only TLS 1.3 connections that use the `TLS_AES_256_GCM_SHA384` cipher suite.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  https:
    port: 3443
    tls:
      cert: ./certs/server.pem
      key: ./certs/server.key
      minTLSVersion: TLS_V1_3
      cipherSuites:
      - TLS_AES_256_GCM_SHA384
routes: []
```

| Field | Description |
| --- | --- |
| `minTLSVersion` | The lowest TLS version that the listener accepts, `TLS_V1_2` or `TLS_V1_3`. Agentgateway supports only TLS 1.2 and TLS 1.3. The configuration schema also lists `TLS_V1_0` and `TLS_V1_1`, so an editor accepts them. However, agentgateway rejects a listener that sets either value with the `unsupported TLS version` error when it loads the file. |
| `maxTLSVersion` | The highest TLS version that the listener accepts, `TLS_V1_2` or `TLS_V1_3`. If `minTLSVersion` is higher than `maxTLSVersion`, agentgateway rejects the listener with the `invalid TLS version range` error. |
| `cipherSuites` | The only cipher suites that the listener accepts. For TLS 1.3, the possible values are `TLS_AES_256_GCM_SHA384`, `TLS_AES_128_GCM_SHA256`, and `TLS_CHACHA20_POLY1305_SHA256`. For TLS 1.2, the possible values are `TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384`, `TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256`, `TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256`, `TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384`, `TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256`, and `TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256`. A list with only TLS 1.3 suites blocks every TLS 1.2 client. |
| `keyExchangeGroups` | The only key exchange groups that the listener accepts during the TLS handshake. The possible values are `X25519`, `P-256`, `P-384`, `X25519_MLKEM768`, and `MLKEM1024`. If you omit the field, agentgateway uses its default groups. |

A client that cannot meet these restrictions fails the TLS handshake. For example, a TLS 1.2 client gets a `protocol version` alert, and a TLS 1.3 client that offers only `TLS_AES_128_GCM_SHA256` gets a `handshake failure` alert.

### Post-quantum key exchange {#post-quantum}

Agentgateway supports post-quantum key exchange with the hybrid `X25519MLKEM768` group, which combines the classical X25519 key exchange with ML-KEM-768 (FIPS 203). An attacker who records the traffic must break both algorithms to decrypt it, so the traffic stays protected even after quantum computers can break X25519. `X25519MLKEM768` is the TLS group name that clients such as OpenSSL use. In the `keyExchangeGroups` field, set the group as `X25519_MLKEM768`.

To opt in to ML-KEM-1024, include `MLKEM1024` in the `keyExchangeGroups` list.

The hybrid is in the default key exchange groups for HTTPS listeners, so you do not need to change your configuration or certificates. Clients that offer the hybrid, such as current browsers, Go 1.24 or later, and OpenSSL 3.5 or later, including curl when it is built with OpenSSL 3.5 or later, negotiate it in TLS 1.3. Older clients fall back to a classical group. The hybrid requires the `aws-lc-rs` crypto provider that the official agentgateway builds use. To check the crypto provider of your binary, look for `"crypto_backend": "aws-lc-rs"` in the output of `agentgateway --version`.

To require post-quantum key exchange, allow only TLS 1.3 and the hybrid group. Clients that cannot offer the hybrid, including all TLS 1.2 clients, then fail the TLS handshake, so check your clients before you enforce it.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  https:
    port: 3443
    tls:
      cert: ./certs/server.pem
      key: ./certs/server.key
      minTLSVersion: TLS_V1_3
      keyExchangeGroups:
      - X25519_MLKEM768
routes: []
```

Builds that use the SymCrypt crypto provider (`"crypto_backend": "symcrypt"`) do not support ML-KEM. In these builds, the proxy rejects `X25519_MLKEM768` and `MLKEM1024` as unsupported key exchange groups.

To check the negotiated group, connect with OpenSSL 3.5 or later.

```sh
openssl s_client -connect localhost:3443 -tls1_3 -groups X25519MLKEM768 -brief -CAfile ./certs/ca.pem </dev/null
```

Example output:

```console
Protocol version: TLSv1.3
Negotiated TLS1.3 group: X25519MLKEM768
```

For a step-by-step walkthrough, including backend connections, see the [Post-quantum TLS on agentgateway](https://agentgateway.dev/blog/2026-12-03-post-quantum-tls-agentgateway/) blog post.

### Redirect HTTP to HTTPS

Listeners under one gateway share a port, so they cannot mix encrypted and plaintext traffic. To serve both HTTP and HTTPS, define a separate gateway for each, and attach a route with a `requestRedirect` policy to the HTTP gateway. The following example listens for plaintext HTTP on port 80 and redirects it to HTTPS, while serving encrypted traffic on port 443.

```yaml
gateways:
  http:
    port: 80
    protocol: HTTP
  https:
    port: 443
    protocol: HTTPS
    tls:
      cert: ./certs/cert.pem
      key: ./certs/key.pem
routes:
- name: redirect
  gateways: [http]  # Redirects plaintext traffic to the https gateway
  policies:
    requestRedirect:
      scheme: https
```

## TCP Listeners

TCP listeners can be configured by setting `protocol: TCP` on the gateway.
TCP listeners are useful when serving traffic that is not HTTP based.

> [!NOTE]
> A large portion of agentgateway's functionality is specific to HTTP traffic, and not available for TCP traffic.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open **Traffic** > **Gateways**, and click **Add gateway**.
2. Enter a **Name** and a **Port**, such as `tcp` and `9000`.
3. Select **TCP** as the **Protocol**.

   {{< reuse-image src="img/ui-listeners-tcp.png" srcDark="img/ui-listeners-tcp-dark.png" alt="Add gateway drawer for the tcp gateway on port 9000 with the TCP protocol" >}}

4. Click **Save gateway**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  tcp:
    port: 9000
    protocol: TCP
tcpRoutes: []
```
{{% /tab %}}
{{< /tabs >}}

Additionally, note the use of `tcpRoutes` instead of `routes` (which are HTTP routes) in the example.

## UDP Listeners

A UDP listener forwards UDP traffic, such as DNS requests, to a backend. UDP listeners are available only in the `binds` section, with `protocol: UDP` and `udpRoutes`. For an example, see [UDP routes]({{< link-hextra path="/documentation/configuration/udp-routes/" >}}).

## TLS Listeners

For serving TLS traffic, the `protocol: TLS` can be used.

> [!NOTE]
> TLS encrypted HTTP traffic should use [HTTPS listeners](#https-listeners).

TLS listeners can either _terminate_ or _passthrough_ TLS traffic.
While both a TCP and TLS passthrough listener do not terminate TLS, the latter enables the use of routing based on the hostname (utilizing [SNI](https://en.wikipedia.org/wiki/Server_Name_Indication)).

{{< tabs >}}
{{% tab name="UI" %}}
A TLS listener without a certificate passes TLS through. A TLS listener with a certificate and key terminates TLS.

1. Open **Traffic** > **Gateways**, and click **Add gateway**.
2. Enter a **Name** and a **Port**, such as `tls` and `8443`.
3. Select **Multiple listeners**, and click **Save gateway**. The gateway gets one listener named `listener1`.
4. In the listener table of the `tls` gateway, click the **Edit listener** icon for `listener1`, and add the passthrough listener.
   1. Enter `passthrough` for the **Name**.
   2. Select **TLS** as the **Protocol**.
   3. Enter `passthrough.example.com` for the **Hostname**.
   4. Leave the **TLS** section empty.
5. Click **Save listener**.
6. In the header of the `tls` gateway, click the **Add listener** icon, and add the termination listener.
   1. Enter `termination` for the **Name**.
   2. Select **TLS** as the **Protocol**.
   3. Enter `termination.example.com` for the **Hostname**.
   4. Expand the **TLS** section. Enter `examples/tls/certs/cert.pem` for the **Certificate** and `examples/tls/certs/key.pem` for the **Key**.

   {{< reuse-image src="img/ui-listeners-tls.png" srcDark="img/ui-listeners-tls-dark.png" alt="Add listener drawer for the tls gateway, set up as a TLS termination listener for termination.example.com with the cert.pem certificate and key.pem key" >}}

7. Click **Save listener**.
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  tls:
    port: 8443
    listeners:
    - name: passthrough
      hostname: passthrough.example.com
      protocol: TLS
    - name: termination
      hostname: termination.example.com
      protocol: TLS
      tls:
        cert: examples/tls/certs/cert.pem
        key: examples/tls/certs/key.pem
tcpRoutes: []
```
{{% /tab %}}
{{< /tabs >}}
