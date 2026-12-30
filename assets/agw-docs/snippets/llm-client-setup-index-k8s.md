## Generate client settings

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
Use [**LLM** > **Client Setup**]({{< link-hextra path="/documentation/observability/ui/#client-setup" >}}) to generate client settings. Have your gateway URL, model name, and any required credentials ready. The UI does not change Kubernetes resources.
{{< /version >}}
{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
> [!NOTE]
> The Kubernetes UI is read-only and does not currently show the standalone **LLM > Client Setup** generator. Use the client guides in this section to configure the same gateway URL, model, and credential values manually.
{{< /version >}}
