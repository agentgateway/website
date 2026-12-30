## About

Agentgateway serves the UI on the port of any gateway that you list in the `ui` section of your configuration file. A generated configuration lists the `default` gateway, so the UI is served on the gateway port from the first start. Agentgateway logs the address that it serves the UI on when it starts, so the log is the quickest way to find the UI.

{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}A copy of the UI is also served on the admin interface, which is `localhost:15000` by default. That copy is a local convenience, and the admin address is loopback-only, so a gateway is what you use to reach the UI from anywhere else.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The admin interface, which is `localhost:15000` by default, is a separate debugging endpoint. It does not serve the UI.{{< /version >}} For more information, see [UI]({{< link-hextra path="/documentation/setup/ui/" >}}).

## Before you begin

[Install standalone agentgateway]({{< link-hextra path="/documentation/setup/install/" >}}) as a binary, a Docker container, or a Kubernetes Deployment with Helm.

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
## Serve the UI on a gateway {#serve-ui}

Add a `ui` section to your configuration file. If you started agentgateway with a generated configuration, the file already has this section.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 4000
ui: {}
```

An empty `ui` section uses the gateway that is named `default`. This configuration has no sign-in, so anyone who can reach the port can open the UI. Before you allow remote access, [secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), and then [expose it]({{< link-hextra path="/documentation/setup/ui/expose-ui/" >}}).

The UI can share the gateway with your other traffic. Keep the following points in mind.

* **LLM and MCP**: Without a `port` field, the `llm` and `mcp` sections also use the `default` gateway. If either section sets the same port as a gateway, remove the `port` field from that section. Otherwise, agentgateway does not start.
* **Routes**: The gateway reserves the `/` and `/ui` paths and some `/api` paths for the UI. If your routes use these paths, [serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}).
{{% /version %}}

## Open the UI {#open-admin-ui}

{{< tabs >}}
{{% tab name="Binary" %}}
1. Start agentgateway with {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}a configuration file{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}the configuration file that has your `ui` section{{< /version >}}.

   ```sh
   agentgateway -f config.yaml
   ```

   Agentgateway logs where it serves the UI.{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} If your configuration file has a `ui` section, the log shows the gateway address instead.{{< /version >}}

   ```
   INFO app  serving UI at http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui
   ```

2. Open [http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/](http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/) in your browser.

   The UI opens on the **Gateway Overview**, which lists the available capabilities (LLM, MCP, and Traffic) and lets you enable the ones you want to operate.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x" >}} The LLM and MCP rows show the port that clients use.{{< /version >}}

   {{< reuse-image-light src="img/agentgateway-ui-landing.png" alt="agentgateway UI Gateway Overview page with LLM, MCP, and Traffic rows, and the navigation sidebar" >}}
   {{< reuse-image-dark srcDark="img/agentgateway-ui-landing-dark.png" alt="agentgateway UI Gateway Overview page with LLM, MCP, and Traffic rows, and the navigation sidebar" >}}

If you started agentgateway with no arguments instead, the generated configuration attaches the UI to the `default` gateway, so the UI is served at [http://localhost:4000/ui/](http://localhost:4000/ui/).
{{% /tab %}}
{{% tab name="Docker" %}}
The generated configuration that agentgateway writes into a mounted `/config` directory attaches the UI to the `default` gateway, so the UI is served on the gateway port that you published.

1. Confirm where the container serves the UI.

   ```sh
   docker logs <container-name> | grep "serving UI"
   ```

   Example output:

   ```txt
   INFO app  serving UI at http://localhost:4000/ui
   ```

2. Open [http://localhost:4000/ui/](http://localhost:4000/ui/) in your browser.

If you mounted your own configuration file that has no `ui` section, no gateway serves the UI. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The UI is served only on the admin interface, which is not reachable from your host. {{< /version >}}Add a `ui` section that lists a gateway. For more information, see [Reach the UI in a container]({{< link-hextra path="/documentation/operations/debug/#docker-admin-addr" >}}).
{{% /tab %}}
{{% tab name="Helm" %}}
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
The chart creates no Service for the admin port, so you reach the UI by port-forwarding the {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} Deployment. A port-forward is fine for a quick look. To reach the UI without one, give it a gateway.

1. Port-forward the {{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} deployment on the admin port.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 15000:15000
   ```

2. In your browser, open the `/ui` path.

   ```sh
   open http://localhost:15000/ui
   ```

To serve the UI on its own gateway and hostname instead of a port-forward, see [Serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}).
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
{{% reuse "agw-docs/snippets/ui-gateway-helm.md" %}}

1. Port-forward the UI gateway.

   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     deploy/{{< reuse "agw-docs/standalone/helm-standalone-release.md" >}} 4001:4001
   ```

2. In your browser, open the `/ui` path: [http://localhost:4001/ui](http://localhost:4001/ui)
{{% /version %}}
{{% /tab %}}
{{< /tabs >}}

## Tour the UI {#tour}

Use the sidebar to find resources and tools. On resource pages, you can add, edit, or delete resources.

The following examples show a configuration with one gateway, two routes, an LLM model, and an MCP server.

### Traffic {#tour-traffic}

The **Traffic** area holds the HTTP gateways and routes that are not LLM or MCP traffic.

* **Gateways**: Shows each gateway with its port and protocol. Click **Add gateway** to open a new port.

  {{< reuse-image src="img/ui-tour-traffic-gateways.png" srcDark="img/ui-tour-traffic-gateways-dark.png" alt="Traffic Gateways page with one gateway named default on port 3000 and an Add gateway button" >}}

* **Routes**: Lists every route with its gateway, path match, and backends. A route with more than one backend splits traffic between them by weight.

  {{< reuse-image src="img/ui-tour-traffic-routes.png" srcDark="img/ui-tour-traffic-routes-dark.png" alt="Traffic Routes page with two HTTP routes, api-v2 and httpbin, that show the gateway, path match, and backends" >}}

* **Route policies**: To change a backend or a policy on a route, click the **Edit route** icon for the route. The **Edit route** drawer shows the backends, a **Route policies** summary such as CORS and rate limits{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}, and the YAML that your change produces{{< /version >}}. Click **View diff** to compare the change with your current configuration before you save.

  {{< reuse-image src="img/ui-tour-route-policies.png" srcDark="img/ui-tour-route-policies-dark.png" alt="Edit route drawer with a host backend, a Backend policies row, a Route policies row for CORS and rate limits, and a View diff button" >}}

> [!NOTE]
> In standalone mode, you set route policies in the **Edit route** drawer. The sidebar has no **Traffic** > **Policies** page in standalone mode. That read-only page exists only for gateways that get their configuration from a control plane, such as agentgateway on Kubernetes.

### LLM {#tour-llm}

The **LLM** area configures the models that clients can request and the policies that apply to all LLM traffic.

* **Models**: Lists each model with its provider and the model name that the request uses with that provider. Click the play icon to try a model in the {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}**Chat Playground**{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}**LLM Playground**{{< /version >}}.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}} For models that set `llm.models[].displayName`, the UI shows the display name in lists and pickers. The match pattern and routing details remain secondary text. Matching still uses `llm.models[].name`. To set a display name, use the **Display name** field when you add or edit a model.{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}} When you add a virtual model, the UI selects the first model in the list for the first target.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} When you add a model, the **Models** step shows an example request. The example shows the model name that the client sends, how agentgateway matches it, and the model name that the provider receives.

  {{< reuse-image src="img/ui-llm-add-model-step-models.png" srcDark="img/ui-llm-add-model-step-models-dark.png" alt="Models step of the Add model drawer for OpenAI with All models selected, and an example request in which the client sends openai/gpt-6-luna, the openai/* pattern matches, and OpenAI receives gpt-6-luna" >}}{{< /version >}}

  {{< reuse-image src="img/ui-tour-llm-models.png" srcDark="img/ui-tour-llm-models-dark.png" alt="LLM Models page with one gpt-4o-mini model from the OpenAI provider and play, edit, and delete icons" >}}

* **Policies**: {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Shows each policy type as a card that is marked **enabled** or **disabled**. Click a card to configure that policy for all LLM traffic.{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Lists each policy type, and marks the policies that you configured as **Enabled**. Click a policy to configure it for all LLM traffic.{{< /version >}}

  {{< reuse-image src="img/ui-tour-llm-policies.png" srcDark="img/ui-tour-llm-policies-dark.png" alt="LLM Policies page with policy types such as CORS, API keys, and JWT auth, and CORS marked as enabled" >}}

The **LLM** area also has pages for {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}providers, guardrails, virtual API keys, costs, analytics, and logs{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}guardrails, costs, analytics, logs, and the **LLM Playground**{{< /version >}}. For more information, see the [LLM quickstart]({{< link-hextra path="/documentation/quickstart/llm/" >}}).{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}} To replace the value of a virtual API key, see [Rotate a virtual key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/#rotate-a-virtual-key" >}}).{{< /version >}}

### MCP {#tour-mcp}

The **MCP** area configures the MCP servers behind the gateway and the policies that apply to MCP traffic.

* **Servers**: Lists each MCP server with its transport and target. To try the tools of your servers, open the {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}**Tool Playground**{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}**MCP Playground**{{< /version >}}.{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}} When an MCP server connects directly to a URL, the server drawer also has a **Backend policies** field. The drawer does not show the field for a **Command Line** server or for a server that references a backend. A server that references a backend uses the policies of that backend.{{< /version >}}

  {{< reuse-image src="img/ui-tour-mcp-servers.png" srcDark="img/ui-tour-mcp-servers-dark.png" alt="MCP Servers page with one Streamable HTTP server named time and its target URL" >}}

* **Policies**: Shows the MCP policy types, including MCP authentication, MCP authorization, and CORS. Click a policy to configure it.

  {{< reuse-image src="img/ui-tour-mcp-policies.png" srcDark="img/ui-tour-mcp-policies-dark.png" alt="MCP Policies page with policy types such as MCP authentication, MCP authorization, and CORS, and CORS marked as enabled" >}}

For more information, see the [MCP quickstart]({{< link-hextra path="/documentation/quickstart/mcp/" >}}).

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
### Access {#tour-access}

Use **Access** to manage credentials and help users connect.

* **API Keys**: Lists the API keys that you give to your clients. For each key, you can set the models that it can use and a budget. For more information, see [Virtual keys]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}).

  {{< reuse-image src="img/ui-tour-api-keys.png" srcDark="img/ui-tour-api-keys-dark.png" alt="API Keys page with two keys that LLM and MCP accept: alice, which can use all models and has no budget, and ci-pipeline, which can use only gpt-5* models and has a daily budget of 5 USD" >}}

* **Authentication**: Sets up sign-in methods, such as SSO, API keys, and JWTs. For each method, select whether the UI, LLM, or MCP accepts it.

  {{< reuse-image src="img/ui-tour-authentication.png" srcDark="img/ui-tour-authentication-dark.png" alt="Authentication page with SSO, API keys, MCP client sign-in, JWT, and Basic auth. API keys are turned on for LLM and MCP, and the access summary shows that both need API keys" >}}

* **Client Setup**: Generates settings that connect coding agents, editors, and SDKs to the gateway. For more information, see [Generate client settings](#client-setup).
{{< /version >}}

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
### Settings {#tour-settings}

The **Settings** page, under **Tools**, holds the settings that apply to the whole gateway. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The page has two sub-pages{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The page has the **UI**, **Client Setup**, **Observability**, and **About** tabs{{< /version >}}, and [http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/settings](http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/settings) opens the first one.

* **UI**: Selects the **Public gateway** that serves the UI{{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} in addition to the admin interface{{< /version >}}. The page also shows the UI access policies, such as {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}OIDC, JWT auth, API keys, and CORS{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}authorization and CORS{{< /version >}}. The UI saves these settings in the `ui` section of your configuration. For more information, see [Serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}) and [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}).{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} To require users to sign in, use **Access** > **Authentication** instead.{{< /version >}}

  {{< reuse-image src="img/ui-tour-settings-ui.png" srcDark="img/ui-tour-settings-ui-dark.png" alt="Settings UI page with the Public gateway dropdown set to None and the UI access policies, such as Authorization and External authz" >}}
{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
* **Client Setup**: Sets the gateway addresses and the browser sign-in settings that the **Access** > **Client Setup** page uses. For more information, see [Set defaults for your users](#client-setup-defaults).{{< /version >}}

* **Observability**: Shows the **Tracing** and **Access logs** policies, which configure tracing and access logs for all traffic. The UI saves these settings in `frontendPolicies.tracing` and `frontendPolicies.accessLog`. For more information, see [Access logs]({{< link-hextra path="/documentation/observability/access-logs/view/" >}}) and [Traces]({{< link-hextra path="/documentation/observability/traces/" >}}).

  {{< reuse-image src="img/ui-tour-settings-observability.png" srcDark="img/ui-tour-settings-observability-dark.png" alt="Settings Observability page with the Tracing and Access logs policies" >}}
{{< /version >}}
{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
* **About**: Shows the version, build, and Rust version of the gateway. To open this tab from any page, click the version under the agentgateway logo.
{{< /version >}}

## Try out the UI

Use the UI to review what agentgateway loaded and to manage the resources that you can edit from the UI. The following guides configure agentgateway from a file first, and then you can open the same configuration in the UI to see how the UI presents it.

* [MCP quickstart]({{< link-hextra path="/documentation/quickstart/mcp/" >}}) to connect an MCP server and try tools in the built-in playground.
* [LLM quickstart]({{< link-hextra path="/documentation/quickstart/llm/" >}}) to route requests to an LLM provider and see the model in the UI.

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
## Edit a resource as YAML {#raw-mode}

The drawers that edit models, providers, guardrails, MCP servers, gateways, listeners, routes, policies, and virtual API keys have a **Raw** mode. Use raw mode to set a field that the form does not show, or to paste a configuration snippet.

1. Open the drawer for a resource. For example, open {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}**LLM** > **Virtual API Keys**{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}**Access** > **API Keys**{{< /version >}}, and click the **Edit key** icon for a key.
2. Click the **Raw** icon (`<>`) at the top of the drawer.

   The drawer shows the YAML for that one resource, such as one key, model, route, or policy. It does not show the rest of your configuration. Expand **Help** to see the fields that the resource accepts.

   ```yaml
   key: sk-custom-bob-0001
   metadata:
     name: bob-key
     user: bob
     group: sales
   ```

   {{< reuse-image src="img/ui-llm-key-raw.png" srcDark="img/ui-llm-key-raw-dark.png" alt="Edit key drawer in raw mode with the YAML for the bob-key API key" >}}

3. Edit the YAML. The UI checks each edit against the configuration schema. If an edit is not valid, the drawer shows an **Invalid configuration** banner with the first error, and you cannot save. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}For example, if you delete the `key` field of a virtual API key, the banner reports that `key` is required.

   {{< reuse-image src="img/ui-llm-key-raw-invalid.png" srcDark="img/ui-llm-key-raw-invalid-dark.png" alt="Edit virtual key drawer in raw mode with an Invalid configuration banner that reports key: Required, and the Save key button turned off" >}}{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}For example, `allowedModels` must be a list, so the banner reports an error if you enter a single string.{{< /version >}}

4. Optional: To return to the form, click the **Raw** icon again. The form keeps your last valid edit and drops any text that is not valid. If the form cannot show a value, such as a field that has no form control, the drawer stays in raw mode. The tooltip on the **Raw** icon explains why.
5. Click the save button, such as **Save key**. To check the change first, click **View diff**.

To work with the whole configuration instead of one resource, open **Tools** > **Raw Configuration**. This page shows your configuration file as it is on disk, including comments, and saves your text exactly as you enter it. In `hybrid` storage mode, agentgateway treats the file as read-only, so the **Save** button is disabled by default. Its **Database** tab lists the resources that the UI stored in the database.
{{< /version >}}

## Save changes from the UI {#save-changes}

Whether the UI can save the changes that you make depends on your storage mode. In the binary and Docker installations, the UI writes to your configuration file by default. In the Helm installation, the ConfigMap is read-only and a save fails unless you switch the chart to database mode. For more information, see [Configuration storage]({{< link-hextra path="/documentation/setup/storage/" >}}).

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
The UI checks a change before it writes the configuration file. If the change is not valid, the save fails with an error and the file does not change.

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}

The following example shows a model that reads its API key from an environment variable that is not set.

{{< reuse-image src="img/ui-save-failed.png" srcDark="img/ui-save-failed-dark.png" alt="Add model drawer with a Save failed message that the OPENAI_API_KEY environment variable is not found" >}}
{{< /version >}}

The forms mark required fields with an asterisk (`*`). Most of these markers come from the configuration schema. When you add a resource, the UI leaves out the fields that still have their schema default. For example, a new virtual model target does not get `weight: 1`, because `1` is the default weight.

If you edit the file outside the UI and agentgateway rejects the reload, the UI shows a **Configuration reload failed** banner. Agentgateway keeps running the previous valid configuration. The UI and {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}`/api/config/effective`{{< /version >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}`/api/config`{{< /version >}} show the file on disk, including the rejected change. To retry the reload, fix the file and save it again.
{{< /version >}}

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}

{{< reuse-image src="img/ui-reload-failed.png" srcDark="img/ui-reload-failed-dark.png" alt="LLM Models page with the Configuration reload failed banner at the top" >}}
{{< /version >}}

{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
## Generate LLM client settings {#client-setup}

For an example of using the UI to set something up, use the **LLM > Client Setup** page. It generates connection settings and snippets for curl, Claude Code, Claude Desktop, Codex CLI, OpenCode, Goose, Cursor, GitHub Copilot, {{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}Continue, {{< /version >}}Windsurf, and the OpenAI JavaScript and Python SDKs{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,2.2.x" >}}. The page also includes a Pi recipe that writes `baseUrl` and `apiKey` values into `~/.pi/agent/models.json`{{< /version >}}.{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}} The Continue recipe shows a model entry for `~/.continue/config.yaml`. For the rest of the Continue setup, see [Continue]({{< link-hextra path="/integrations/llm/clients/continue/" >}}).{{< /version >}}

1. Configure at least one LLM model and, if the gateway requires client authentication, a [virtual API key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}).
2. Open the **LLM** > **Client Setup** page in the UI, such as [http://localhost:15000/ui/llm/client-setup](http://localhost:15000/ui/llm/client-setup).
3. Review the **Gateway base URL**, and select a model and virtual API key.
4. Select the client from the **Integration** dropdown, and copy the generated settings or snippet.

   {{< reuse-image src="img/ui-tour-client-setup.png" srcDark="img/ui-tour-client-setup-dark.png" alt="LLM Client Setup page with connection settings on the left and a generated curl snippet on the right" >}}
{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
   For example, select **Continue** to get a model entry for `~/.continue/config.yaml`.

   {{< reuse-image src="img/ui-tour-client-setup-continue.png" srcDark="img/ui-tour-client-setup-continue-dark.png" alt="LLM Client Setup page with Continue selected as the integration and a generated model entry for the Continue config.yaml file" >}}
{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}
Client Setup fills in **Gateway base URL** from the gateway that serves LLM traffic. If the same gateway also serves the UI, Client Setup uses the address in your browser instead, so the URL keeps the host, scheme, and port of a reverse proxy in front of agentgateway. Check the URL before you copy a snippet, and change it if clients reach agentgateway through a different address. The snippets appear only when **Gateway base URL** has a value.
{{< /version >}}

Client Setup does not create a route, model, authentication policy, or provider credential. It generates client-side values from the configuration that already exists. For client-specific prerequisites, see [LLM clients]({{< link-hextra path="/integrations/llm/clients/" >}}).

The selected model appears only in recipes that accept a model setting. For example, the Claude Desktop recipe outputs a gateway URL and API key, but does not configure a model name in Claude Desktop.{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}} For a model with exact header matches, Client Setup shows the required headers in the **Model** field and adds them as `-H` lines to the curl snippet.{{< /version >}}

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
To look up a custom provider in the [model cost catalog]({{< link-hextra path="/documentation/llm/cost-controls/costs/" >}}), the UI uses `custom.providerOverride`. If the field is not set, the UI uses the name of the shared provider that the model references, or `custom`. Client Setup, the **Chat Playground**, and the model drawer use this lookup, such as to suggest model names for a wildcard model.
{{< /version >}}
{{% /version %}}

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
## Generate client settings {#client-setup}

Use **Access** > **Client Setup** to connect clients to LLMs, MCP tools, or both. The available clients depend on which services you enable.

* **Coding agents**: Claude Code, Codex CLI, OpenCode, Pi, and Goose
* **Editors and desktop apps**: Cursor, GitHub Copilot, Windsurf, Continue, Claude Desktop, and Devin Desktop
* **Command line and SDKs**: curl, the OpenAI JavaScript and Python SDKs, and MCP Inspector

1. Configure an LLM model or MCP server. If the gateway requires an API key, [create a key]({{< link-hextra path="/documentation/llm/cost-controls/virtual-keys/" >}}).
2. Open **Access** > **Client Setup** and select your client.

   {{< reuse-image src="img/ui-client-setup.png" srcDark="img/ui-client-setup-dark.png" alt="Client Setup page with cards for coding agents, editors and desktop apps, and command line tools and SDKs" >}}

3. Under **Models**, select a model if prompted. For a wildcard model, use **Specific model** to choose or enter a model.
4. Under **MCP tools**, choose the endpoint if prompted. Enter the **Server name** to display in the client. Supply a key or bearer token if required.
5. Follow the instructions for your client. If the generated settings contain an API key placeholder, replace it with your gateway API key.

   {{< reuse-image src="img/ui-client-setup-codex.png" srcDark="img/ui-client-setup-codex-dark.png" alt="Codex CLI instructions with a selected model, and generated commands in the Models and MCP tools sections" >}}

Only the sections that your client supports appear. For example, curl supports **Models** and MCP Inspector supports **MCP tools**.

Client Setup does not change the gateway. To configure a client manually, see [LLM clients]({{< link-hextra path="/integrations/llm/clients/" >}}).

### Set defaults for your users {#client-setup-defaults}

If clients use a different address from the UI, set the URLs that clients can reach. For example, use the external address of your load balancer.

[Serve the UI on a gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}) before you set defaults. If you edit the configuration file, merge the settings into your existing `ui` section.

{{< tabs >}}
{{% tab name="UI" %}}
1. Open **Tools** > **Settings** > **Client Setup**.
2. Enter the **LLM gateway URL**, such as `https://ai.example.com`. Do not include `/v1`.
3. Enter the **MCP gateway URL**, such as `https://mcp.example.com`. Do not include `/mcp`.
4. Click **Save**.

   {{< reuse-image src="img/ui-client-setup-defaults.png" srcDark="img/ui-client-setup-defaults-dark.png" alt="Client Setup settings with example LLM and MCP gateway URLs" >}}
{{% /tab %}}
{{% tab name="Config file" %}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 4000
ui:
  gateways: default
  clientSetup:
    llm:
      baseUrl: https://ai.example.com
    mcp:
      baseUrl: https://mcp.example.com
```
{{% /tab %}}
{{< /tabs >}}

### Configure OIDC for LLM clients {#browser-sign-in}

Users can sign in through your identity provider instead of entering a gateway API key. Browser sign-in supports Claude Code, Codex CLI, OpenCode, Pi, GitHub Copilot, and Claude Desktop. Claude Code requires an HTTPS gateway URL.

1. In your identity provider, register a native app that has no client secret. Use the authorization code flow with PKCE.
2. Register the redirect URLs for your clients. **Tools** > **Settings** > **Client Setup** lists the URLs you can copy.

   | Client | Redirect URL |
   | -- | -- |
   | Codex CLI and OpenCode | `http://127.0.0.1:43127/callback` |
   | Claude Code | `http://127.0.0.1:53180/gateway-sign-in/callback` |
   | Claude Desktop | `http://127.0.0.1:53181/callback` |
   | GitHub Copilot and Pi through AgentDesktop | `http://127.0.0.1:51327/callback` |

3. Configure the LLM route to validate the token issuer and audience with [JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn/" >}}).

   If the route still requires an API key, a token alone cannot authenticate the request.

4. Add the native app to your [Client Setup defaults](#client-setup-defaults).

   {{< tabs >}}
   {{% tab name="UI" %}}
   1. Open **Tools** > **Settings** > **Client Setup**.
   2. Under **Browser sign-in (optional)**, enter the **Client ID** of the app.
   3. If the page shows the **Identity provider URL** field, enter the issuer URL of your identity provider.
   4. Review the checks on the page. The checks show whether your gateway accepts sign-ins from the app.
   5. For Codex CLI, expand **Advanced sign-in settings**, and make sure that the **Authorization URL** and the **Token URL** are set.

      {{< reuse-image src="img/ui-client-setup-oidc.png" srcDark="img/ui-client-setup-oidc-dark.png" alt="Browser sign-in settings with a client ID, a check that the gateway accepts sign-ins from the app, and the authorization and token URLs" >}}

   6. Click **Save**.
   {{% /tab %}}
   {{% tab name="Config file" %}}
   Merge this example into your existing `ui.clientSetup.llm` section. Replace the client ID and issuer with your app details. For Codex CLI, also provide both endpoint URLs from your identity provider.

   ```yaml
   oauth:
     clientId: agentgateway-cli
     issuer: https://keycloak.example.com/realms/agentgateway
     authorizationUrl: https://keycloak.example.com/realms/agentgateway/protocol/openid-connect/auth
     tokenUrl: https://keycloak.example.com/realms/agentgateway/protocol/openid-connect/token
     scopes: [openid, offline_access]
   ```
   {{% /tab %}}
   {{< /tabs >}}

5. Open **Access** > **Client Setup** and select your client. Under **Models**, select **Browser sign-in** and follow the instructions.

   {{< reuse-image src="img/ui-client-setup-browser-sign-in.png" srcDark="img/ui-client-setup-browser-sign-in-dark.png" alt="Codex CLI instructions with Browser sign-in selected and a generated configuration file" >}}

6. Send a request from the client. Sign in when prompted and verify that the client receives a model response.

For **Microsoft Entra ID**, add an API scope to the gateway app registration. Set `requestedAccessTokenVersion` to `2` in the app manifest. Include the API scope in **Advanced sign-in settings** or in `oauth.scopes`.
{{% /version %}}

## Next steps

* [Serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}) so that UI traffic and proxy traffic do not share a port.
* [Secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}) with an OIDC login.
* [Expose the UI]({{< link-hextra path="/documentation/setup/ui/expose-ui/" >}}) on your own HTTPS hostname.
* [Choose where configuration is stored]({{< link-hextra path="/documentation/setup/storage/" >}}) so that the UI can save your changes.
