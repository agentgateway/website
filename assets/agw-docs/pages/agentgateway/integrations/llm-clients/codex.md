Configure [Codex](https://chatgpt.com/codex), the AI coding tool by OpenAI, to route requests through your agentgateway proxy.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Install either the [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) or
   the [ChatGPT desktop app](https://chatgpt.com/download/).

If agentgateway requires a virtual key, export the client credential before
starting Codex. This is not the OpenAI provider key that agentgateway sends
upstream.

```sh
export AGENTGATEWAY_API_KEY='<gateway-client-key>'
```

## Configure agentgateway

Start agentgateway with an OpenAI backend configuration. Use `name: "*"` to forward the model name from each Codex request.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
A `*` model suits a gateway that serves only OpenAI.

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}
{{< /version >}}

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
You can configure agentgateway in the UI or in your configuration file.

{{< tabs >}}
{{% tab name="UI" %}}
To create the same configuration in the [UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}), follow these steps.

1. Set your OpenAI API key, create a configuration file with an empty `llm` section, and start agentgateway. The UI checks that the `OPENAI_API_KEY` environment variable exists when you save the model.

   {{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}} {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}{{% /version %}}

   ```sh
   export OPENAI_API_KEY='<your-api-key>'
   cat > config.yaml <<'EOF'
   {{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}gateways:
     default:
       port: 4000
   ui: {}
   {{< /version >}}llm:
     models: []
   EOF
   agentgateway -f config.yaml
   ```

2. Open **LLM** > **Models**, such as [http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/llm/models](http://localhost:{{< reuse "agw-docs/snippets/ui-port.md" >}}/ui/llm/models), and click **Add model**.
{{% version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
3. From the **Provider** dropdown, select **OpenAI**.
4. In the **Incoming model match** field, replace the default `openai/*` with `*`.
5. For the **Provider API key**, select **Env var**, and enter `OPENAI_API_KEY`.
{{% /version %}}
{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
3. Under **Provider**, click **OpenAI**.
4. Under **Connect**, select **Read from an environment variable** for the key, and enter `OPENAI_API_KEY`. {{< reuse "agw-docs/standalone/llm/providers/ui-connect-env-key.md" >}} Click **Continue**.
5. Under **Models**, select **Custom**. For the **Incoming model match**, replace the default `openai/*` with `*`.
{{% /version %}}

   {{< reuse-image src="img/ui-llm-model-passthrough.png" srcDark="img/ui-llm-model-passthrough-dark.png" alt="Add model drawer with the OpenAI provider, the * match, the OPENAI_API_KEY environment variable, and Incoming model as the outgoing model" >}}

6. Click **Save model**.

The UI writes the provider as `openai` instead of `openAI`. Agentgateway accepts both values.

Whether the UI can save depends on your storage mode. For more information, see [Save changes from the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/#save-changes" >}}).
{{% /tab %}}
{{% tab name="Config file" %}}
{{< reuse "agw-docs/pages/agentgateway/integrations/llm-clients/codex-config.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{% /version %}}
{{% version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" %}}
{{< reuse "agw-docs/pages/agentgateway/integrations/llm-clients/codex-config.md" >}}
{{% /version %}}

> [!NOTE]
> For wildcard model matching, rate limiting, and other options, see the [OpenAI provider page]({{< link-hextra path="/integrations/llm/providers/openai" >}}).

## Connect Codex to agentgateway

### Codex CLI

{{< reuse "agw-docs/snippets/llm-client-setup-callout.md" >}}

Point Codex at agentgateway through one of the following methods.

{{< tabs >}}
{{% tab name="CLI override" %}}

To override the base URL for a single run, set `model_provider` and the provider's `name` and `base_url` (the `-c` values are TOML).

```sh
codex -c 'model_provider="agentgateway"' \
  -c 'model_providers.agentgateway.name="OpenAI via agentgateway"' \
  -c 'model_providers.agentgateway.base_url="http://localhost:4000/v1"'
```

{{% /tab %}}
{{% tab name="Profile" %}}

To configure the base URL persistently without changing your default Codex
configuration, create a profile. For more information, see [Codex
profiles](https://learn.chatgpt.com/docs/config-file/config-advanced#profiles).
The `name` field is required for custom providers.

```sh
mkdir -p ~/.codex
cat > ~/.codex/agentgateway.config.toml <<'EOF'
model_provider = "agentgateway"

[model_providers.agentgateway]
name = "OpenAI via agentgateway"
base_url = "http://localhost:4000/v1"
wire_api = "responses"
EOF
```

Start Codex with the profile:

```sh
codex --profile agentgateway
```

{{% /tab %}}
{{< /tabs >}}

#### Choose a client authentication method

Codex supports the following authentication methods for a custom model
provider. Choose one method; do not combine them.

| Method | Codex setting | Use with agentgateway |
| --- | --- | --- |
| Gateway client key from an environment variable | `env_key` | Tested in this guide. Codex sends the variable's value as a bearer credential. |
| Command-backed bearer token | `model_providers.agentgateway.auth` | An organization-owned helper prints a short-lived or device-specific bearer token. The helper is responsible for acquiring and refreshing the credential. |
| OpenAI authentication | `requires_openai_auth = true` | Codex uses its ChatGPT or OpenAI API-key login with the proxy. Use only after you configure and test agentgateway to accept that credential; this guide does not configure that path. |
| No client authentication | Omit `env_key`, `auth`, and `requires_openai_auth` | Use only when another trusted control prevents unauthorized access to agentgateway. |

Unlike Claude Desktop, a Codex custom provider does not have native settings
for an arbitrary OIDC issuer, client ID, or browser-versus-broker flow. To send
a Microsoft Entra ID token, an organization-owned command-backed helper must
acquire and refresh the token. This is not a built-in Intune or Company Portal
flow in Codex.

For the gateway client key option, add the following field to the
`model_providers.agentgateway` table in the profile, user configuration, or
CLI overrides. Codex sends the value of that environment variable as the
gateway credential.

```toml
env_key = "AGENTGATEWAY_API_KEY"
```

For the supported custom-provider authentication fields and restrictions, see
[Codex authentication](https://learn.chatgpt.com/docs/auth#alternative-model-providers)
and the [Codex configuration
reference](https://learn.chatgpt.com/docs/config-file/config-reference).

#### Verify the CLI connection

1. Send a test prompt through agentgateway. For the profile configuration,
   include the profile name:

   ```bash
   codex --profile agentgateway "Hello"
   ```

2. Verify that the request appears in the agentgateway logs.

   Example output:

   ```
   info  request gateway=default/default listener=llm route=internal/model:* endpoint=api.openai.com:443 http.method=POST http.path=/v1/responses http.status=200 protocol=llm gen_ai.operation.name=chat gen_ai.provider.name=openai duration=1687ms
   ```

> [!NOTE]
> This configuration was tested with `codex-cli 0.144.4`.

For more configuration options, see the [**Codex CLI documentation**](https://learn.chatgpt.com/docs/codex/cli).

### Codex in the ChatGPT Desktop App

Codex is available in the ChatGPT desktop app. To use the same provider
configuration with the app, back up and replace the user-level configuration,
then restart the ChatGPT desktop app:

```sh
cp ~/.codex/config.toml ~/.codex/config.toml.bak
cat > ~/.codex/config.toml <<'EOF'
model_provider = "agentgateway"

[model_providers.agentgateway]
name = "OpenAI via agentgateway"
base_url = "http://localhost:4000/v1"
wire_api = "responses"
EOF
```

To edit the file through the app instead, open **Settings > Configuration >
Open config.toml** and apply the same provider configuration.

#### Verify the app connection

1. Send a task from Codex in the ChatGPT desktop app.

2. Verify that the request appears in the agentgateway logs.

   Example output:

   ```
   info  request gateway=default/default listener=llm route=internal/model:* endpoint=api.openai.com:443 http.method=POST http.path=/v1/responses http.status=200 protocol=llm gen_ai.operation.name=chat gen_ai.provider.name=openai duration=1687ms
   ```

> [!NOTE]
> This configuration was tested with ChatGPT desktop app version `26.707.72221`.

For more information, see the [**Codex app documentation**](https://learn.chatgpt.com/docs/environments/modes)
and [**Codex configuration basics**](https://learn.chatgpt.com/docs/config-file/config-basic).

Codex also probes `/v1/models` to discover model metadata. Until
[agentgateway issue #1462](https://github.com/agentgateway/agentgateway/issues/1462)
adds a gateway-generated model list, Codex may warn that model metadata is not
found. That warning does not prevent `/v1/responses` traffic from routing.

## Next steps

{{< cards >}}
  {{< card path="/integrations/llm/providers/openai" title="OpenAI provider" subtitle="Complete OpenAI provider configuration" >}}
  {{< card path="/documentation/llm/prompt-guards/" title="Prompt guards" subtitle="Set up guardrails for LLM requests and responses" >}}
{{< /cards >}}
