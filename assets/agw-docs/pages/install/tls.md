Enable server-side TLS encryption for the xDS gRPC server in the {{< reuse "agw-docs/snippets/kgateway.md" >}} control plane. For more information about the server, see the [Architecture]({{< link-hextra path="/documentation/about/architecture" >}}) docs.

{{< version exclude-if="1.0.x,1.1.x,2.2.x" >}}
The control plane serves xDS over TLS by default (`controller.xds.mode: tls`) and self-manages the certificate: it generates and rotates an internal CA and serving certificate, and propagates the CA bundle to the {{< reuse "agw-docs/snippets/pod-name.md" >}} data plane proxies. No cert-manager setup or pre-created secret is required. Optionally, you can bring your own certificate authority.
{{< /version >}}
{{< version include-if="1.0.x,1.1.x,2.2.x" >}}
TLS encryption is disabled by default. When enabled, the control plane mounts a `{{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-cert` TLS secret that you create and propagates the CA bundle to any {{< reuse "agw-docs/snippets/pod-name.md" >}} data plane proxies to establish a secure connection. You might integrate your secret with a provider such as [cert-manager](https://cert-manager.io/docs) to automate certificate management and rotation.
{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
The xDS gRPC server sends keepalive pings every 30 seconds and waits 10 seconds for a ping acknowledgement before the server closes a dead client connection. The server does not set a maximum connection age by default. To tune this connection lifecycle, set `AGW_XDS_KEEPALIVE_TIME`, `AGW_XDS_KEEPALIVE_TIMEOUT`, `AGW_XDS_MAX_CONNECTION_AGE`, and `AGW_XDS_MAX_CONNECTION_AGE_GRACE` on the controller.
{{< /version >}}

## Before you begin

{{< reuse "agw-docs/snippets/agentgateway-prereq.md" >}}

{{< version exclude-if="1.0.x,1.1.x,2.2.x" >}}
## Step 1: (Optional) Bring your own certificate authority {#cert-manager}

The control plane self-manages the xDS certificate, so cert-manager is not required and you can skip to [Step 2](#control-plane). To use your own certificate authority instead of the self-signed one that the control plane generates, provide a CA key pair (certificate and key) in the `{{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-cert` secret in the control plane namespace. You might use a provider such as [cert-manager](https://cert-manager.io/docs) to automate issuance and rotation.
{{< /version >}}

{{< version include-if="1.0.x,1.1.x,2.2.x" >}}
## Step 1: Set up cert-manager {#cert-manager}

cert-manager is a Kubernetes controller that helps you automate the process of obtaining and renewing certificates from various PKI providers, such as AWS Private CA, Google Cloud CA, or Vault. In this example, you set up cert-manager to provide self-signed certificates for the {{< reuse "agw-docs/snippets/kgateway.md" >}} control plane.

1. Add the Jetstack Helm repository.
   ```sh
   helm repo add jetstack https://charts.jetstack.io --force-update
   ```

2. Install cert-manager in your cluster. **Note**: cert-manager versions 1.18 and later have stricter validation rules. Certificate durations must be at least 1 hour, and renewal windows must be at least 5 minutes.
   ```sh
   helm upgrade --install cert-manager jetstack/cert-manager --namespace cert-manager --create-namespace \
   --set "extraArgs={--feature-gates=ExperimentalGatewayAPISupport=true}" --set installCRDs=true
   ```
   > [!NOTE]
   > To allow cert-manager to use the {{< reuse "agw-docs/snippets/k8s-gateway-api-name.md" >}}, you must set `--feature-gates=ExperimentalGatewayAPISupport=true` in the cert-manager Helm installation.

3. Create a self-signed Certificate Authority (CA) that acts as the root of trust for the xDS gRPC server certificates. For production environments, replace the self-signed root issuer with your organization's CA issuer, such as Vault or a cloud CA service. For more information, see the [cert-manager CA issuer docs](https://cert-manager.io/docs/configuration/issuers/).

   ```yaml
   kubectl apply -f - <<EOF
   apiVersion: cert-manager.io/v1
   kind: Issuer
   metadata:
     name: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-root-issuer
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     selfSigned: {}
   ---
   apiVersion: cert-manager.io/v1
   kind: Certificate
   metadata:
     name: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-ca
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     secretName: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-ca-secret
     issuerRef:
       name: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-root-issuer
       kind: Issuer
     isCA: true
     commonName: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-ca
     duration: 1h
     renewBefore: 5m
     privateKey:
       algorithm: RSA
       size: 2048
   EOF
   ```

4. Use the CA to sign a TLS certificate for the xDS gRPC server. This two-tiered approach keeps the root CA separate from the server certificate, and lets the server certificate be rotated independently of the CA. cert-manager automatically creates a Kubernetes secret with the required name `{{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-cert`, type `kubernetes.io/tls`, and the server certificate and private key in the `tls.crt` and `tls.key` keys.

   > [!NOTE]
   > The DNS names in the server certificate must match the service endpoints of the control plane. If you install the control plane in a different namespace, you must update the DNS names to match the actual service endpoints.
   
   ```yaml
   kubectl apply -f - <<EOF
   apiVersion: cert-manager.io/v1
   kind: Issuer
   metadata:
     name: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-ca-issuer
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     ca:
       secretName: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-ca-secret
   ---
   apiVersion: cert-manager.io/v1
   kind: Certificate
   metadata:
     name: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-cert
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     secretName: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-cert
     issuerRef:
       name: {{< reuse "agw-docs/snippets/pod-name.md" >}}-xds-ca-issuer
       kind: Issuer
     isCA: false
     dnsNames:
     - {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}
     - {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}.{{< reuse "agw-docs/snippets/namespace.md" >}}
     - {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}.{{< reuse "agw-docs/snippets/namespace.md" >}}.svc
     - {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}}.{{< reuse "agw-docs/snippets/namespace.md" >}}.svc.cluster.local
     duration: 1h
     renewBefore: 5m
     privateKey:
       algorithm: RSA
       size: 2048
   EOF
   ```

{{< /version >}}

## Step 2: Update the control plane to use TLS {#control-plane}

Upgrade {{< reuse "agw-docs/snippets/kgateway.md" >}} with TLS enabled for the controller. For complete steps, review the [Upgrade guide]({{< link-hextra path="/documentation/operations/upgrade" >}}).

1. Set your version of {{< reuse "/agw-docs/snippets/kgateway.md" >}} in an environment variable, such as the latest patch version (`{{< reuse "agw-docs/versions/n-patch.md" >}}`).
   
   ```sh
   export NEW_VERSION={{< reuse "agw-docs/versions/n-patch.md" >}}
   ```

2. Get the Helm values file for your current version.
      
   ```sh
   helm get values {{< reuse "agw-docs/snippets/helm-agentgateway.md" >}} -n {{< reuse "agw-docs/snippets/namespace.md" >}} -o yaml > values.yaml
   open values.yaml
   ```

3. Add the following values to the Helm values file to enable TLS for the xDS gRPC server.

   {{% version exclude-if="1.0.x,1.1.x,2.2.x" %}}
   ```yaml
   controller:
     xds:
       mode: tls
   ```
   {{% /version %}}

   {{% version include-if="1.0.x,1.1.x,2.2.x" %}}
   ```yaml
   controller:
     xds:
       tls:
         enabled: true
   ```
   {{% /version %}}

4. Upgrade your Helm installation.

   ```sh
   helm upgrade -i -n {{< reuse "agw-docs/snippets/namespace.md" >}} {{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} {{< reuse "/agw-docs/snippets/helm-path.md" >}} \
     -f values.yaml \
     --version {{< reuse "agw-docs/versions/helm-version-upgrade.md" >}} 
   ```

5. Confirm that the {{< reuse "agw-docs/snippets/kgateway.md" >}} control plane is up and running. 
   
   ```sh
   kubectl get pods -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

## Step 3: Verify the TLS connection {#verify-tls-connection}

Now that the control plane is up and running, verify the TLS connection.

1. Port-forward the control plane service on port 9977.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} svc/{{< reuse "agw-docs/snippets/helm-agentgateway.md" >}} 9978
   ```

2. Send a request to the control plane in plaintext without TLS authentication. You get back an `authentication failed` error.

   ```sh
   grpcurl -plaintext localhost:9978 list
   ```

   Example output:

   ```
   Failed to list services: rpc error: code = Unknown desc = authentication failed: [Authenticator KubeJWTAuthenticator: target JWT extraction error: no HTTP authorization header exists]
   ```

3. Port-forward the control plane deployment on port 9092.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} deploy/{{< reuse "/agw-docs/snippets/helm-agentgateway.md" >}} 9092
   ```

4. Send a request to the metrics endpoint to check for `xds_auth` metrics.

   ```sh
   curl localhost:9092/metrics | grep xds_auth
   ```

   Example output:

   ```
   # HELP kgateway_xds_auth_rq_failure_total Total number of failed xDS auth requests
   # TYPE kgateway_xds_auth_rq_failure_total counter
   kgateway_xds_auth_rq_failure_total 2
   # HELP kgateway_xds_auth_rq_success_total Total number of successful xDS auth requests
   # TYPE kgateway_xds_auth_rq_success_total counter
   kgateway_xds_auth_rq_success_total 1
   # HELP kgateway_xds_auth_rq_total Total number of xDS auth requests
   # TYPE kgateway_xds_auth_rq_total counter
   kgateway_xds_auth_rq_total 3
   ```

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
5. Check the certificate metrics to monitor the rotation of the xDS serving certificate. Because the control plane self-manages this certificate, these metrics are how you confirm that rotation keeps happening, and alert if it stops.

   ```sh
   curl -s localhost:9092/metrics | grep xds_cert
   ```

   Example output:

   ```
   # HELP agentgateway_xds_cert_expiry_seconds Expiry timestamp (Unix seconds) of the current xDS serving certificate
   # TYPE agentgateway_xds_cert_expiry_seconds gauge
   agentgateway_xds_cert_expiry_seconds 1.7895646e+09
   # HELP agentgateway_xds_cert_rotation_total Total number of successful xDS certificate rotations
   # TYPE agentgateway_xds_cert_rotation_total counter
   agentgateway_xds_cert_rotation_total 1
   ```

   Review the following metrics to monitor certificate health.

   | Metric | What to watch for |
   |--------|-------------------|
   | `agentgateway_xds_cert_expiry_seconds` | Alert when the value approaches the current time, such as `agentgateway_xds_cert_expiry_seconds - time() < 21600`, which is 6 hours of remaining lifetime. |
   | `agentgateway_xds_cert_rotation_total` | A counter that increases each time the certificate is rotated successfully. |
   | `agentgateway_xds_cert_rotation_errors_total` | A counter that increases each time a rotation fails. Any increase means the certificate is not being renewed. This metric appears only after the first failure. |
{{< /version >}}
