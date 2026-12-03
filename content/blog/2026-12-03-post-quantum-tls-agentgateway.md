---
title: "Post-quantum TLS on agentgateway: acting on the NSA's December advisory"
category: "Tutorial"
publishDate: 2026-12-03
author: "Sebastian Maniak"
description: "agentgateway v1.8.1 already negotiates the hybrid X25519MLKEM768 key exchange on listeners. Here is how to check it with OpenSSL, enforce it, use it on backend connections, and where it stops short of CNSA 2.0."
---

{{< reuse-image src="img/blog/pqc-tls/hero.png" alt="Post-quantum TLS on agentgateway: the hybrid X25519MLKEM768 key exchange between client, agentgateway and upstream" >}}

The NSA's December 2 advisory, [Immediate Actions to Push Toward Post-Quantum](https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF), tells TLS operators to move to TLS 1.3 with approved crypto profiles and turn on post-quantum settings where they are available, configuring any hybrid key exchange according to [RFC 10024](https://www.rfc-editor.org/rfc/rfc10024). On agentgateway v1.8.1, the hybrid `X25519MLKEM768` key exchange is already on for listeners, takes two lines of config to enforce, and one setting to use on backend connections. No certificate changes are needed.

This post walks through it with a single agentgateway v1.8.1 binary: one HTTPS listener and one route that talks TLS to an upstream, with OpenSSL 3.5 on the other end of each handshake to confirm which key exchange group was negotiated. It also shows how to enforce the hybrid where you want it, and where this stops short of CNSA 2.0.

The hybrid group, `X25519MLKEM768`, combines classical X25519 with ML-KEM-768 (FIPS 203) in one handshake and mixes the two secrets. RFC 10024 (August 2026) specifies it, and on the wire it is TLS supported group `4588` (`0x11EC`), the number you'll see in the traces below. Mixing the two is what protects against harvest-now-decrypt-later: a session recorded today stays safe unless an attacker breaks both X25519 and ML-KEM.

## The short answer

- **Listener (clients → agentgateway):** on by default in `v1.8.1`. If the client offers `X25519MLKEM768`, TLS 1.3 negotiates it. Classical clients fall back to `X25519`. There is nothing to enable.
- **Enforce it on a listener:** set `minTLSVersion: TLS_V1_3` and `keyExchangeGroups: [X25519_MLKEM768]`. X25519-only clients are then rejected.
- **Backend (agentgateway → upstream):** supported, but in `v1.8.1` the gateway sends only an X25519 key share first, so a PQC upstream answers with a HelloRetryRequest. Set `backendTLS.keyExchangeGroups: [X25519_MLKEM768, X25519]` to get the hybrid in one handshake. [PR #4670](https://github.com/agentgateway/agentgateway/pull/4670) (merged Dec 2, after `v1.8.1` was cut) makes the hybrid the first offer by default; check the release notes for the first release that includes it.
- **Not supported:** ML-KEM-1024 and `SecP384r1MLKEM1024`. The config is rejected with "unknown variant".
- **Certificates:** no change needed for the hybrid key exchange. The lab uses ordinary ECDSA P-256 certificates.

## What the advisory asks for, and what this post is not

The advisory, _Immediate Actions to Push Toward Post-Quantum_ (PP-26-4956, December 2026, Version 1.0), is written for National Security Systems (NSS) owners, operators, and vendors. It tells organizations to inventory where cryptography is used and to "Move TLS services to TLS 1.3 with approved crypto profiles," and to enable post-quantum settings where they are available. A [December 2 press release](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/) accompanies the advisory and tells organizations to prioritize implementation of Commercial National Security Algorithm Suite 2.0 (CNSA 2.0).

This post is a lab, not a compliance claim. For NSS, the advisory's appendix and NSA's [CNSA 2.0 FAQ](https://media.defense.gov/2022/Sep/07/2003071836/-1/-1/0/CSI_CNSA_2.0__FAQ_v2.2.PDF) (October 2026, Version 2.2) require ML-KEM-1024 for key establishment at every classification level. Of the three hybrids in RFC 10024, only `SecP384r1MLKEM1024` uses ML-KEM-1024. agentgateway `v1.8.1` negotiates `X25519MLKEM768` (X25519 plus ML-KEM-768), the same hybrid that browsers and OpenSSL 3.5 already offer first. It protects against harvest-now-decrypt-later collection, but it is not a CNSA 2.0 configuration.

The FAQ also says NSA won't require hybrid products on NSS, and the advisory leaves the FAQ's NSS deadlines in place: CNSA 2.0 in new acquisitions from January 1, 2027, equipment that can't support it phased out by December 31, 2030 unless granted an exception, and CNSA 2.0 required for use by December 31, 2031. Hybrid ML-KEM-768 is a step you can take now while that work goes on.

## What the binary is built with

Everything below was run against the official `agentgateway-linux-amd64` `v1.8.1` release binary (rustls 0.23.46, aws-lc-rs 1.19.0) and OpenSSL 3.5.9.

```sh
./agentgateway --version
```

```json
{
  "version": "1.8.1",
  "git_revision": "b22a72a024a29699b559ea8df2deb32c7bcb4ccf",
  "rust_version": "1.100.0",
  "build_profile": "release",
  "build_target": "x86_64-unknown-linux-musl",
  "crypto_backend": "aws-lc-rs",
  "crypto_fips": false
}
```

`crypto_backend` matters, because the crypto library under rustls (agentgateway's TLS stack) decides which key exchange groups exist at all. agentgateway builds its rustls provider in `crates/agentgateway/src/crypto/tls.rs`, and the default key exchange list in `crates/agentgateway/src/transport/tls.rs` includes `X25519_MLKEM768` for the `aws-lc-rs` backend, including the FIPS build. Post-quantum support came in with [PR #1725](https://github.com/agentgateway/agentgateway/pull/1725). The optional SymCrypt backend has no ML-KEM, so on that backend the setting falls back to X25519 (tracked in [#3130](https://github.com/agentgateway/agentgateway/issues/3130)). The official release binary uses aws-lc-rs.

## Step 1: an HTTPS listener with no PQC config at all

You need OpenSSL 3.5 or newer on the client side, because earlier versions can't offer `X25519MLKEM768`. Start by creating a throwaway CA and a certificate for `localhost`:

```sh
mkdir -p certs && cd certs
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
  -keyout ca-key.pem -out ca.pem -days 30 -subj "/CN=agw-pqc-test-ca"
openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
  -keyout key.pem -out leaf.csr -subj "/CN=localhost"
openssl x509 -req -in leaf.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial \
  -out cert.pem -days 30 \
  -extfile <(printf "subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth,clientAuth")
cd ..
```

`config-frontend.yaml`:

```yaml
# yaml-language-server: $schema=https://agentgateway.dev/schema/config
binds:
- port: 8443
  listeners:
  - name: pqc
    protocol: HTTPS
    tls:
      cert: certs/cert.pem
      key: certs/key.pem
    routes:
    - policies:
        directResponse:
          status: 200
          body: "hello over tls\n"
```

Start the gateway, then connect with a client that offers the hybrid group. `-brief` keeps OpenSSL's output short, and `-CAfile` points at the test CA so certificate verification passes:

```sh
./agentgateway -f config-frontend.yaml &

openssl s_client -connect 127.0.0.1:8443 -servername localhost \
  -tls1_3 -groups X25519MLKEM768 -brief -CAfile certs/ca.pem
```

{{< reuse-image src="img/blog/pqc-tls/listener-hybrid.png" alt="OpenSSL s_client negotiating TLS 1.3 with X25519MLKEM768 against the agentgateway v1.8.1 listener." >}}

The admin UI at `:15000` shows the HTTPS listener on port 8443. It does not show the negotiated key exchange group, so the OpenSSL client is still the way to confirm PQC:

{{< reuse-image src="img/blog/pqc-tls/admin-ui-listener.png" alt="The agentgateway v1.8.1 admin UI Listeners page, with an HTTPS listener named pqc on port 8443." >}}

OpenSSL 3.5's default group list already starts with `X25519MLKEM768`, so a plain `openssl s_client` with no `-groups` gets the same result.

### Classical clients still connect

In TLS 1.3, the client lists the groups it supports and the server picks one. rustls, the TLS library inside agentgateway, picks the first group in the client's list that it also supports. Results from the same listener:

| Client offers | Negotiated |
|---|---|
| OpenSSL 3.5 defaults | `X25519MLKEM768` |
| `X25519MLKEM768` | `X25519MLKEM768` |
| `X25519MLKEM768:X25519` | `X25519MLKEM768` |
| `X25519` only | `X25519` |
| `secp256r1` only | `prime256v1` (P-256) |
| TLS 1.2 client (`-tls1_2`) | `X25519`, `ECDHE-ECDSA-AES256-GCM-SHA384` |

The same listener, with the client offering only X25519:

```sh
openssl s_client -connect 127.0.0.1:8443 -servername localhost \
  -tls1_3 -groups X25519 -brief -CAfile certs/ca.pem
```

{{< reuse-image src="img/blog/pqc-tls/listener-x25519-fallback.png" alt="A client offering only X25519 falls back to a classical X25519 key exchange on the same listener." >}}

You can leave the default alone and let clients upgrade on their own schedule. Browsers, Go, and curl built on OpenSSL 3.5+ already offer the hybrid first.

## Step 2: enforce the hybrid on the listener

The listener `tls` block has `minTLSVersion`, `maxTLSVersion`, `cipherSuites` and `keyExchangeGroups`. The supported group names are `X25519`, `P-256`, `P-384` and `X25519_MLKEM768`. Nothing else is accepted.

To require TLS 1.3 and the hybrid group, so a client that can't do post-quantum key exchange is refused instead of downgraded:

```yaml
    tls:
      cert: certs/cert.pem
      key: certs/key.pem
      minTLSVersion: TLS_V1_3
      keyExchangeGroups: [X25519_MLKEM768]
```

A hybrid client still gets `X25519MLKEM768`:

{{< reuse-image src="img/blog/pqc-tls/listener-hybrid.png" alt="OpenSSL s_client still negotiating X25519MLKEM768 against a listener pinned to TLS 1.3 and X25519_MLKEM768." >}}

A client that offers only X25519 is refused. OpenSSL reports TLS alert 40 (handshake failure):

{{< reuse-image src="img/blog/pqc-tls/enforced-x25519-refused.png" alt="A client offering only X25519 is rejected with a TLS handshake failure by the enforced listener." >}}

A `secp256r1`-only client gets the same alert, and a TLS 1.2 client (`-tls1_2`) can't complete a handshake at all (`Cipher is (NONE)`). That is a real outage for old clients. The admin UI doesn't show the negotiated group, so before enforcing, find out what your clients actually offer (client and TLS library versions, or an enforced canary listener on a separate port) and roll it out deliberately.

You can also go the other way. `keyExchangeGroups: [X25519, P-256]` turns the hybrid off. A client offering only `X25519MLKEM768` then fails the handshake, and a client using OpenSSL's defaults falls back to `X25519`:

```text
== client groups: <openssl 3.5 default>
Peer Temp Key: X25519, 253 bits
== client groups: X25519MLKEM768
error:0A000410:SSL routines:ssl3_read_bytes:ssl/tls alert handshake failure
```

## Step 3: agentgateway as the client (backend TLS)

When agentgateway connects to an upstream, the roles flip and the gateway is the TLS client. The upstream still picks the group, but the gateway decides which groups it offers, in what order, and which key share it sends in its first message.

`config-backend.yaml` sends plain HTTP in and TLS out to a local OpenSSL `s_server`:

```yaml
binds:
- port: 8443
  listeners:
  - name: plain
    protocol: HTTP
    routes:
    - policies:
        backendTLS:
          root: certs/ca.pem
          hostname: localhost
      backends:
      - host: 127.0.0.1:9443
```

Start the upstream with `-trace` so it prints what the gateway offered and what it picked, then send a request through the gateway:

```sh
openssl s_server -accept 9443 -cert certs/cert.pem -key certs/key.pem -www -trace
./agentgateway -f config-backend.yaml &
curl -s http://127.0.0.1:8443/
```

### The v1.8.1 default: a HelloRetryRequest

The screenshot below trims the `s_server -trace` output down to the key exchange lines. The first `ServerHello` is only 84 bytes, with a 2-byte `key_share`. That is a HelloRetryRequest: the server is asking the gateway to try again with group 4588 (`X25519MLKEM768`).

{{< reuse-image src="img/blog/pqc-tls/backend-hrr.png" alt="openssl s_server -trace of a v1.8.1 default backend connection: the first ClientHello offers only an X25519 key share, the HelloRetryRequest selects X25519MLKEM768, and the second ClientHello completes the hybrid." >}}

The gateway's first ClientHello carries only an X25519 key share. OpenSSL 3.5 prefers the hybrid, so it asks for a retry, the gateway sends an ML-KEM share, and the handshake finishes on `X25519MLKEM768`. It works, but it costs an extra round trip. `v1.8.1` lists X25519 first, so a server that follows the client's preference, such as a rustls server, would just take the X25519 share. Don't assume your upstream ends up post-quantum by default on `v1.8.1`. I tested only against OpenSSL.

### Make the hybrid the first offer

Set `keyExchangeGroups` on `backendTLS`:

```yaml
        backendTLS:
          root: certs/ca.pem
          hostname: localhost
          keyExchangeGroups: [X25519_MLKEM768, X25519]
```

{{< reuse-image src="img/blog/pqc-tls/backend-hybrid-first.png" alt="With backendTLS.keyExchangeGroups leading with X25519_MLKEM768: one ClientHello, no HelloRetryRequest, negotiated group X25519MLKEM768." >}}

One handshake, no retry. rustls sends the hybrid key share plus a small X25519 share, so a classical upstream still works. I confirmed this by restarting `s_server` with `-groups X25519` against the same gateway config:

```text
 extension_type=key_share(51), length=1258
     NamedGroup: X25519MLKEM768 (4588)
     NamedGroup: ecdh_x25519 (29)
 ServerHello, Length=118
     NamedGroup: ecdh_x25519 (29)
```

Both cases returned a normal `200` through the gateway. The ClientHello grows by about 1.2 KB with the hybrid share, which is normal for ML-KEM-768.

With `keyExchangeGroups: [X25519]`, the gateway offers no hybrid at all and the handshake ends on `ecdh_x25519`. Use that if an old middlebox chokes on the larger ClientHello.

`keyExchangeGroups` is available on `backendTLS` everywhere it appears in the config: route policies, per-backend policies and AI provider policies. It can't be combined with `spiffe` in the same backend TLS block. After `v1.8.1`, [PR #4670](https://github.com/agentgateway/agentgateway/pull/4670) (merged Dec 2) makes the hybrid the default first offer for backend connections, so this setting becomes unnecessary once you're on a release that includes it.

## Doing the same on Kubernetes

On Kubernetes, these settings go in an `AgentgatewayPolicy`. The group names are the same as in the standalone config. Two fields differ: listener settings live under `spec.frontend.tls`, and `minTLSVersion: TLS_V1_3` becomes `minProtocolVersion: "1.3"`.

This policy requires TLS 1.3 and the hybrid group on every listener of the `agentgateway-proxy` Gateway:

```yaml
apiVersion: agentgateway.dev/v1alpha1
kind: AgentgatewayPolicy
metadata:
  name: pqc-frontend
  namespace: agentgateway-system
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: Gateway
    name: agentgateway-proxy
  frontend:
    tls:
      minProtocolVersion: "1.3"
      keyExchangeGroups: ["X25519_MLKEM768"]
```

For connections to an upstream, add `keyExchangeGroups` to `spec.backend.tls` next to your other backend TLS settings. This example targets port 8443 of a Service named `my-upstream`:

```yaml
apiVersion: agentgateway.dev/v1alpha1
kind: AgentgatewayPolicy
metadata:
  name: pqc-backend
  namespace: agentgateway-system
spec:
  targetRefs:
  - group: ""
    kind: Service
    name: my-upstream
    sectionName: "8443"
  backend:
    tls:
      caCertificateRefs:
      - name: my-upstream-ca
      sni: my-upstream.example.com
      keyExchangeGroups: ["X25519_MLKEM768", "X25519"]
```

If the proxy's crypto provider doesn't support a group in the list, or the policy also sets `certificateSource: SPIFFE`, the proxy rejects the backend TLS settings and every request to that backend fails. The policy status can still say `Accepted`, so check the proxy logs with `kubectl logs -n agentgateway-system deploy/agentgateway-proxy`.

I wrote this section from the `AgentgatewayPolicy` API reference and did not rerun the handshake tests on a cluster. Point `openssl s_client` at your Gateway, as in Step 1, to confirm what it negotiates.

## What about ML-KEM-1024?

Because CNSA 2.0 ultimately requires ML-KEM-1024, I checked whether agentgateway `v1.8.1` accepts it. It doesn't. Asking for `SecP384r1MLKEM1024` on a listener fails at config load:

```text
Error: binds[0].listeners[0].tls.keyExchangeGroups[0]: unknown variant `SecP384r1MLKEM1024`, expected one of `X25519`, `P-256`, `P-384`, `X25519_MLKEM768` at line 10 column 27
```

## Bonus: ML-DSA certificates also work (undocumented)

Certificate changes are not required for the hybrid key exchange step, and everything above used classical ECDSA P-256 certificates. But since the next question is usually "what about post-quantum signatures?", I tested that too.

In my tests, ML-DSA-44, ML-DSA-65 and ML-DSA-87 certificates (FIPS 204) worked on `v1.8.1` for listener certificates, backend TLS verification, and mTLS client certificates. The support comes from rustls: agentgateway starts from rustls's default aws-lc-rs provider and overrides only the cipher suites and key exchange groups, so the ML-DSA support already in rustls 0.23.46 passes straight through. There's no config field, CRD, or documentation for it, and the insecure skip-verify mode still advertises only classical schemes. Treat it as undocumented behavior. I generated the certificates with OpenSSL 3.5's `genpkey -algorithm ML-DSA-{44,65,87}`.

First, a listener serving an ML-DSA-65 certificate. The key exchange is still `X25519MLKEM768`, because key exchange and certificate signatures are independent of each other:

{{< reuse-image src="img/blog/pqc-tls/mldsa-listener.png" alt="agentgateway v1.8.1 listener serving an ML-DSA-65 certificate: TLS 1.3, signature type mldsa65, verification OK." >}}

Next, backend TLS to an `openssl s_server` running on an ML-DSA-65 certificate, with `backendTLS.root` set to the ML-DSA CA. The gateway's ClientHello advertises `mldsa44` (0x0904), `mldsa65` (0x0905) and `mldsa87` (0x0906) in `signature_algorithms`, and the request returns HTTP 200:

{{< reuse-image src="img/blog/pqc-tls/mldsa-backend.png" alt="agentgateway verifying an ML-DSA-65 upstream certificate on a backend TLS connection." >}}

Finally, mTLS with an ML-DSA-65 CA as `tls.root`. A client with no certificate is refused (certificate required), an ECDSA client certificate from a different CA is refused (unknown CA), and the ML-DSA-65 client certificate gets HTTP 200:

{{< reuse-image src="img/blog/pqc-tls/mldsa-mtls.png" alt="mTLS on the agentgateway listener with an ML-DSA-65 client certificate." >}}

For comparison, the ECDSA P-256 control in the same layout:

{{< reuse-image src="img/blog/pqc-tls/ecdsa-control.png" alt="ECDSA P-256 control: signature type ecdsa_secp256r1_sha256, verification OK." >}}

And the expected failures: when the client's offered signature algorithms don't match the certificate, the handshake fails with alert 40:

{{< reuse-image src="img/blog/pqc-tls/sigalg-mismatch.png" alt="Signature algorithm mismatches (ECDSA leaf vs. a client offering only mldsa65, and ML-DSA-65 leaf vs. a client offering only ecdsa_secp256r1_sha256) both end in TLS alert 40." >}}

## What this does not cover

- The hybrid step is key exchange only. Certificates in the main lab are ECDSA P-256, so those signatures are classical.
- I tested with `aws-lc-rs` on x86-64 Linux. I did not test the SymCrypt backend, which has no ML-KEM, or a FIPS build.
- I ran every test on the standalone binary. The Kubernetes section uses the same settings from the `AgentgatewayPolicy` API reference, but I did not rerun the handshakes on a cluster.
- I did not test against a public PQC endpoint or a rustls-based upstream.
- This is not a CNSA 2.0 configuration. agentgateway `v1.8.1` offers `X25519`, `P-256`, `P-384`, and `X25519_MLKEM768`. It does not offer ML-KEM-1024 or `SecP384r1MLKEM1024`.

## Rollout checklist

If you're working through the NSA advisory and want the near-term TLS 1.3 hybrid step on agentgateway:

- **Clients hitting the gateway:** `v1.8.1` already does it. Verify with `openssl s_client -groups X25519MLKEM768` (OpenSSL 3.5+).
- **Check your clients:** before enforcing, find out which clients can't offer the hybrid yet.
- **Require it:** add `minTLSVersion: TLS_V1_3` and `keyExchangeGroups: [X25519_MLKEM768]` to the listener `tls` block, knowing X25519-only and TLS 1.2 clients will be refused. On Kubernetes, use `minProtocolVersion: "1.3"` in `spec.frontend.tls`.
- **Traffic to your backends:** set `keyExchangeGroups: [X25519_MLKEM768, X25519]` on `backendTLS`, or move to a release that includes [#4670](https://github.com/agentgateway/agentgateway/pull/4670).
- **Certificates:** leave them alone for this step.

## References

- NSA, [Immediate Actions to Push Toward Post-Quantum](https://media.defense.gov/2026/Dec/01/2004039413/-1/-1/0/CSA_Immediate_Actions_Push_Toward_PQC.PDF) (PP-26-4956, December 2026, Version 1.0)
- NSA, [press release, December 2, 2026](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/)
- NSA, [CNSA 2.0 and Quantum Computing FAQ](https://media.defense.gov/2022/Sep/07/2003071836/-1/-1/0/CSI_CNSA_2.0__FAQ_v2.2.PDF) (PP-26-3194, October 2026, Version 2.2)
- [RFC 10024](https://www.rfc-editor.org/rfc/rfc10024): PQ/T hybrid key agreement for TLS (`X25519MLKEM768`, `SecP256r1MLKEM768`, `SecP384r1MLKEM1024`)
- [agentgateway on GitHub](https://github.com/agentgateway/agentgateway)
- agentgateway [PR #1725](https://github.com/agentgateway/agentgateway/pull/1725) (add support for post-quantum crypto), [PR #4670](https://github.com/agentgateway/agentgateway/pull/4670) (prefer X25519MLKEM768 by default for backend connections), [#3130](https://github.com/agentgateway/agentgateway/issues/3130) (ML-KEM for the SymCrypt backend)
- [agentgateway.dev](https://agentgateway.dev)
