## About

A generated configuration attaches the UI to the same `default` gateway that serves your proxy traffic. Giving the UI a gateway of its own keeps UI traffic and proxy traffic on separate ports. Separate ports let you publish the proxy port while the UI port stays internal, and they let you apply different authentication policies to each.

A gateway of its own is also the prerequisite for the next two guides, because an authentication policy in `ui.policies` applies to the gateway that serves the UI, and a TLS certificate is configured on that gateway.

## Before you begin

1. [Install standalone agentgateway]({{< link-hextra path="/documentation/setup/install/" >}}).
2. [Launch the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}) so that you know where agentgateway serves it today.

## Serve the UI on its own gateway

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
<span id="change-in-ui"></span>

You can make this change in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
The UI must be able to save changes, which depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).

In Docker or Helm, publish port `4001` before you start. The UI cannot publish a port, and the request in step 5 fails without it. For the steps, see the **Docker** or **Helm** tab in the **Config file** tab.
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
The UI can make this change only in `file` storage mode, which is the default for the binary and Docker. In `hybrid` mode or a Helm installation, use the **Config file** tab instead.

> [!NOTE]
> The values in the [Helm installation guide]({{< link-hextra path="/documentation/setup/install/helm/#values" >}}) already serve the UI on `ui-gateway`, port `4001`. If you used these values, skip to [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}).

In Docker, publish port `4001` before you start. The UI cannot publish a port, and the request in step 5 fails without it. For the steps, see the **Docker** tab in the **Config file** tab.
{{% /version %}}

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}{{% reuse "agw-docs/snippets/ui-gateway-existing.md" %}}{{% /version %}}

1. Add a gateway for the UI.
   1. Open **Traffic** > **Gateways**, and click **Add gateway**.
   2. Enter `ui-gateway` for the **Name** and `4001` for the **Port**, and click **Save gateway**.
2. Open the **Settings** > **UI** page, such as [http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/settings/ui](http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/settings/ui).
3. From the **Public gateway** dropdown, select `ui-gateway`.{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} To serve the UI only on the admin interface, select **None** instead.{{< /version >}}

   {{< reuse-image src="img/ui-settings-public-gateway.png" srcDark="img/ui-settings-public-gateway-dark.png" alt="Settings UI page with the Public gateway dropdown set to ui-gateway, the Save UI gateway button, and the UI access policy cards" >}}

4. Click **Save UI gateway**. If the UI is already served on a gateway, confirm the change in the **Change UI gateway?** dialog.

   If you opened the UI through the gateway that you changed or removed, the page stops loading. Open the UI on the new gateway{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} or on the admin interface{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}, such as [http://localhost:4001/ui](http://localhost:4001/ui){{< /version >}}.{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} If you chose **None**, the UI also removes the `ui` section from your configuration, including any `ui.policies`.{{< /version >}}{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}

   > [!CAUTION]
   > Do not select **None** unless you want to stop serving the UI. This option removes the `ui` section from your configuration, including any `ui.policies`, and you lose access to the UI. To serve the UI again, add the section back to your configuration file.
   {{% /version %}}

5. Confirm that the UI answers on its own port.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4001/ui
   ```

   Example output:

   ```txt
   200
   ```

{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/standalone/setup/ui/gateway-config.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{% /version %}}
{{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
{{< reuse "agw-docs/standalone/setup/ui/gateway-config.md" >}}
{{% /version %}}

> [!NOTE]
> {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The UI gateway is an addition, not a replacement. Agentgateway still serves a copy of the UI on the admin interface, which is loopback-only and which you do not need to change. {{< /version >}}Adding this gateway does not put the admin interface's debugging endpoints on it. For more information, see [The UI and the admin interface are not the same thing]({{< link-hextra path="/documentation/setup/ui/#admin-interface" >}}).

## Next steps

* [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}) with an OIDC login on the gateway that you created.
* [Expose the UI]({{< link-hextra path="/documentation/setup/ui/expose-ui/" >}}) on your own HTTPS hostname.
