## About

Now that the UI requires a login, serve it over HTTPS on a hostname of your own so that people outside the machine or cluster can reach it. Agentgateway terminates TLS on the gateway that serves the UI, and it reads the certificate and key from the file system.

How the address becomes reachable depends on your installation method.

* **Kubernetes** gives the UI an external address through a LoadBalancer Service. Because the UI usually needs different exposure than proxy traffic, give it a Service of its own instead of adding the port to the main Service.
* **A binary or a container** has no equivalent, so you provide the network path yourself. Gateway listeners bind to all network interfaces unless you set a bind address.{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} The binary sets `bindAddress: 127.0.0.1` on the generated `default` gateway. If your UI gateway uses this setting, secure the UI before you remove the field and restart agentgateway.{{< /version >}} To publish it more widely, do the following:
   * Run agentgateway on a host that has the address you want to serve the UI on, such as a VM with a public IP address.
   * Allow the gateway port through the host's firewall. In Docker, publish the port with `-p`.
   * Create a DNS record that points your UI hostname at that host. The hostname must match your TLS certificate and the `redirectURI` value in the `oidc` policy.

   You can also put your own reverse proxy or cloud load balancer in front of the host. In that case, terminate TLS on the proxy instead of on the gateway, and forward traffic to the gateway port.

## Before you begin

1. [Serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}). The examples on this page expose the `ui-gateway` on port `4001` that you created in that guide.
2. [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}) with an authentication policy. Add the policy before you expose the UI, because a gateway listener is as reachable as your other proxy traffic.
3. Get a TLS certificate and key for the hostname that you plan to serve the UI on, such as from your DNS provider or your organization's certificate authority.
4. Create a DNS record that points that hostname at the address you expose in the steps on this page. The hostname must match both the certificate and the `redirectURI` value in your `oidc` policy.

## Binary and Docker

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
You can add the certificate to the UI gateway in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).

1. Put the certificate and key where agentgateway can read them. The UI saves file paths, not the files themselves.
   * **Binary**: The paths are paths on the host that agentgateway runs on, such as `/etc/agentgateway/tls/tls.crt` and `/etc/agentgateway/tls/tls.key`.
   * **Docker**: The paths are paths inside the container. Mount the directory that holds the certificate and key, such as with `-v "$PWD/tls:/etc/agentgateway/tls:ro"`, and publish the UI gateway port with `-p 4001:4001`. The UI cannot add a mount or publish a port, so set both when you start the container. For the full command, see the **Docker** tab in the **Config file** tab.
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
2. Open the UI on the admin interface, such as [http://localhost:15000/ui/traffic/gateways](http://localhost:15000/ui/traffic/gateways) (**Traffic** > **Gateways**). If you open the UI through the `ui-gateway` instead, the page stops loading when the gateway switches to HTTPS.
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
2. Change the redirect URI from the local address to your HTTPS hostname. Otherwise, sign-in fails after the gateway switches to HTTPS.
   1. In your IdP, register `https://agentgateway.example.com:4001/oauth/callback` as a redirect URI for the UI client.
   2. Open [**Access** > **Authentication**](http://localhost:4001/ui/access/authentication) on the UI gateway, and sign in.
   3. For **SSO**, click **Edit**, and expand **Client**.
   4. For the **Redirect URI**, enter `https://agentgateway.example.com:4001/oauth/callback`, and click **Save policy**.
   5. In the **Change SSO for the UI?** dialog, click **Save SSO**. You stay signed in.

   If you set `ui.policies.oidc` in your configuration file instead, change the `redirectURI` field in the file.

   Finish the remaining steps in the same browser session. New sign-ins fail until the gateway serves HTTPS. If you lose access, see the [recovery steps]({{< link-hextra path="/documentation/setup/ui/secure-ui/#recover-access" >}}).
{{% /version %}}

3. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}For{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Open **Traffic** > **Gateways**, and for{{< /version >}} the `ui-gateway`, click the **Edit gateway** icon.
4. In the **Edit gateway** drawer, add the certificate.
   1. From the **Protocol** dropdown, select **HTTPS**.
   2. Expand **TLS**.
   3. Enter `/etc/agentgateway/tls/tls.crt` for the **Certificate** and `/etc/agentgateway/tls/tls.key` for the **Key**.

      {{< reuse-image src="img/ui-gateway-tls.png" srcDark="img/ui-gateway-tls-dark.png" alt="Edit gateway drawer for the ui-gateway gateway, set to HTTPS with the certificate and key from /etc/agentgateway/tls" >}}

   4. Click **Save gateway**. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The gateway shows the **HTTPS** and **TLS** badges.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The page stops loading, because the gateway now serves only HTTPS.{{< /version >}} You do not need to restart agentgateway.
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Open the **Settings** > **UI** page, and confirm that the **Public gateway** dropdown shows `ui-gateway`. If it does not, select `ui-gateway`, and click **Save UI gateway**.
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
5. Open the UI on your hostname, such as `https://agentgateway.example.com:4001/ui/`, and sign in.
{{% /version %}}
6. Confirm that the gateway serves your certificate.

   ```sh
   echo | openssl s_client -connect agentgateway.example.com:4001 \
     -servername agentgateway.example.com 2>/dev/null | openssl x509 -noout -subject -dates
   ```

   Example output:

   ```txt
   subject=CN=agentgateway.example.com
   notBefore=Aug 24 17:20:56 2026 GMT
   notAfter=Sep 23 17:20:56 2026 GMT
   ```

For more certificate options, see [Gateways]({{< link-hextra path="/documentation/configuration/gateways/" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/standalone/setup/ui/expose-config.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{% /version %}}
{{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
{{< reuse "agw-docs/standalone/setup/ui/expose-config.md" >}}
{{% /version %}}

## Helm

1. Create a TLS Secret from the certificate and key for your UI hostname. The certificate must be valid for the hostname that you created a DNS record for.

   ```sh
   kubectl create secret tls agentgateway-ui-tls \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --cert=ui-cert.pem --key=ui-key.pem
   ```

2. Mount the TLS Secret as a volume and configure the `ui-gateway` to terminate TLS traffic on the gateway by using the certs from that Secret. You also expose the UI with a separate Service so that the UI and proxy traffic do not share the same service address. The chart names the extra Service `<release name>-<name>`, such as `{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}}-ui`.

   {{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
   {{< version include-if="1.6.x,1.7.x,1.8.x" >}}
   Set the chart value `oidc.enabled: true` to inject `OIDC_COOKIE_SECRET` from the named Secret. Setting only `oidc.cookieSecretName` does not inject the key, and agentgateway cannot start with an OIDC policy without it.
   {{< /version >}}{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}}
   Set the chart value `oidc.enabled: true` to mount the `OIDC_COOKIE_SECRET` key of the named Secret as a file at `/var/run/secrets/agentgateway/oidc-cookie-key/key`. Setting only `oidc.cookieSecretName` does not mount the key, and agentgateway cannot start with an OIDC policy without a cookie key.
   {{< /version >}}
   {{< /version >}}

   ```yaml
   cat <<EOF > values.yaml
   gateway:
     service:
       ports:
       - name: http
         port: 80
         targetPort: 4000
         protocol: TCP
     extraServices:
     - name: ui
       type: LoadBalancer
       ports:
       - name: https
         port: 443
         targetPort: 4001
         protocol: TCP
   config:
     gateways:
       default:
         port: 4000
       ui-gateway:
         port: 4001
         tls:
           cert: /etc/agentgateway/tls/tls.crt
           key: /etc/agentgateway/tls/tls.key
     ui:
       gateways: [ui-gateway]
       policies:
         oidc:
           issuer: ${ISSUER_URL}
           clientId: ${UI_CLIENT_ID}
           clientSecret: \$UI_CLIENT_SECRET
           redirectURI: ${REDIRECT_URI}
           scopes:
           - profile
           - email
     routes:
     - matches:
       - path:
           pathPrefix: /
       backends:
       - host: httpbin.httpbin.svc.cluster.local:8000
   oidc:{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
     enabled: true{{< /version >}}
     cookieSecretName: agentgateway-ui-secrets
   extraEnv:
   - name: UI_CLIENT_SECRET
     valueFrom:
       secretKeyRef:
         name: agentgateway-ui-secrets
         key: UI_CLIENT_SECRET
   extraVolumes:
   - name: ui-tls
     secret:
       secretName: agentgateway-ui-tls
   extraVolumeMounts:
   - name: ui-tls
     mountPath: /etc/agentgateway/tls
     readOnly: true
   EOF
   ```

   > [!NOTE]
   > A `kubernetes.io/tls` Secret stores the certificate as `tls.crt` and the key as `tls.key`, which is why the `cert` and `key` paths end with those file names. Setting `tls` on a gateway also switches the gateway protocol to HTTPS. For more certificate options, see [Gateways]({{< link-hextra path="/documentation/configuration/gateways/" >}}).

3. Upgrade the release with your values file.

   {{< reuse "agw-docs/standalone/helm-upgrade-command.md" >}}

4. Confirm that the pod is running.

   ```sh
   kubectl get pods -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -l app.kubernetes.io/name={{< reuse "agw-docs/standalone/helm-standalone-chart-name.md" >}}
   ```

5. Get the external address of the UI Service, such as `34.xx.xxx.xx` in the following example.

   {{< reuse "agw-docs/snippets/kind-loadbalancer-tip.md" >}}

   ```sh
   kubectl get svc {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}}-ui \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

   Example output:

   ```txt
   NAME                         TYPE           CLUSTER-IP     EXTERNAL-IP    PORT(S)         AGE
   {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}}-ui   LoadBalancer   10.xx.xxx.xx   34.xx.xxx.xx   443:31820/TCP   30s
   ```

6. In your DNS provider, point your UI hostname, such as `agentgateway.example.com`, at the external address.

7. Confirm that the gateway serves your certificate.

   ```sh
   echo | openssl s_client -connect agentgateway.example.com:443 \
     -servername agentgateway.example.com 2>/dev/null | openssl x509 -noout -subject -dates
   ```

   Example output:

   ```txt
   subject=CN=agentgateway.example.com
   notBefore=Aug 20 14:34:40 2026 GMT
   notAfter=Sep 19 14:34:40 2026 GMT
   ```

8. Confirm that HTTPS requests are redirected to your IdP.

   ```sh
   curl -s -o /dev/null -D- https://agentgateway.example.com/ui | grep -i location
   ```

   Example output:

   ```
   location: https://keycloak.example.com/realms/agentgateway/protocol/openid-connect/auth?response_type=code&client_id=agentgateway-ui&...
   ```

## Log in to the UI

The login flow is the same in every installation method, because the `oidc` policy is on the gateway and not on the installation. Use your UI hostname if you exposed the UI on one, or the local gateway address if you are still testing on your own machine.

1. In your browser, open the UI on your hostname, such as `https://agentgateway.example.com/ui`. In a local binary or Docker setup, use the gateway address instead, such as `http://localhost:4001/ui`.
2. Verify that agentgateway redirects you to your IdP to log in.
3. Log in with a user from your IdP.
4. Verify that your IdP returns you to the UI, and that the UI opens on the **Gateway Overview**. The overview lists the available capabilities for LLM, MCP, and Traffic.

   {{< reuse-image src="img/agentgateway-ui-landing.png" srcDark="img/agentgateway-ui-landing-dark.png" >}}

For what you can do from here, see [Launch the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}).

To save the configuration changes that you make in the UI, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}). In the Helm chart's default read-only storage mode, the UI shows the running configuration, but a save fails because the chart mounts the configuration file read-only.

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x" %}}
## Serve behind a stripped path prefix {#path-prefix}

If a reverse proxy or cloud load balancer serves the UI under a path prefix and removes that prefix before forwarding, set `ui.basePath` to the public prefix. The gateway listener still receives and serves `/ui` and `/api`. The browser receives the `ui.basePath` value in links, bundled assets, API calls, and login redirects.

The `ui.basePath` value applies to the UI that a gateway serves.{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} The copy of the UI on the admin port, such as `http://localhost:15000/ui/`, stays at `/ui/`.{{< /version >}}

For example, if users open `https://agentgateway.example.com/team/agentgateway/ui/` and the proxy forwards the request to the UI gateway as `/ui/`, set `ui.basePath` to `/team/agentgateway`.

```yaml
ui:
  basePath: /team/agentgateway
  gateways: [ui-gateway]
```

In a Helm values file, the `ui` section is under `config`, as in the [Helm](#helm) steps.

The `ui.basePath` value must meet the following rules. Otherwise, agentgateway rejects the configuration with an `invalid ui.basePath` error.
* The value starts with `/`, such as `/agentgateway`.
* The value does not end with `/`. As a result, `/` on its own is not a valid value.
* The value does not contain `//`.
* The value uses only ASCII letters, digits, `/`, `-`, `.`, `_`, `~`, and `%`.

If you protect the UI with OIDC, add the same prefix to the redirect URI, and register that URI in your IdP. For example, in the steps from [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), set `REDIRECT_URI` to `https://agentgateway.example.com/team/agentgateway/oauth/callback`. Agentgateway removes the prefix from the callback path, so the callback still matches after the proxy strips the prefix.

The following example shows where `basePath` goes when the UI has an `oidc` policy. Add `basePath` to the `ui` section that holds the `oidc` policy from [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), and keep the issuer, client, and scope values from that guide. Then, apply the change the same way that you applied the `oidc` policy.

```yaml
ui:
  basePath: /team/agentgateway
  gateways: [ui-gateway]
  policies:
    oidc:
      issuer: https://idp.example.com/realms/agentgateway
      clientId: agentgateway-ui
      clientSecret: $UI_CLIENT_SECRET
      redirectURI: https://agentgateway.example.com/team/agentgateway/oauth/callback
      scopes:
      - profile
      - email
```

After the proxy is in place, open the public UI URL, such as `https://agentgateway.example.com/team/agentgateway/ui/`. Deep links, page reloads, assets, API calls, and the OIDC login flow stay under the public prefix.
{{% /version %}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

{{< tabs >}}
{{% tab name="Binary and Docker" %}}
1. Remove the `tls` section and the `ui.policies` section from your configuration file, and remove the `ui-gateway` if you no longer want a separate UI port.

   ```yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   gateways:
     default:
       port: 4000
   ui:
     gateways: default
   ```

2. Restart agentgateway with the updated configuration.

3. Remove the DNS record that you created for the UI hostname, and remove the UI client from your IdP.
{{% /tab %}}
{{% tab name="Helm" %}}
1. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Return the UI to the admin interface only, and remove the extra Service.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Remove the TLS settings, the OIDC policy, and the extra Service. The UI stays on the `ui-gateway`, which you reach by port-forwarding.{{< /version >}}

   ```yaml
   cat <<'EOF' > values.yaml
   config:
     gateways:
       default:
         port: 4000{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
       ui-gateway:
         port: 4001
     ui:
       gateways: [ui-gateway]{{< /version >}}
     routes:
     - matches:
       - path:
           pathPrefix: /
       backends:
       - host: httpbin.httpbin.svc.cluster.local:8000
   EOF
   ```

2. Upgrade the release with your values file. The `--reset-values` flag removes every setting that is not in the file, such as the extra Service. If you still need other settings, such as a database, add them to the file first.

   ```sh
   helm upgrade -i {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} \
     {{< reuse "agw-docs/standalone/helm-standalone-chart-ref.md" >}} \
     --namespace {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --version {{< reuse "agw-docs/versions/helm-version-flag.md" >}} \
     --reset-values \
     -f values.yaml
   ```

3. Delete the Secrets that you created.

   ```sh
   kubectl delete secret agentgateway-ui-secrets agentgateway-ui-tls \
     -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```

4. Remove the DNS record that you created for the UI hostname, and remove the UI client from your IdP.
{{% /tab %}}
{{< /tabs >}}

## Next steps

* [Choose where configuration is stored]({{< link-hextra path="/documentation/setup/storage/" >}}) so that the UI can save your changes.
* [Update your configuration]({{< link-hextra path="/documentation/setup/update/" >}}) by editing the configuration file directly.
