To run agentgateway as a standalone binary, follow the steps to download, install, and configure the binary on your local machine or server.

## Install the binary {#binary}

{{% steps %}}

### Download and install

{{< reuse "agw-docs/standalone/binary-install.md" >}}

### Verify the installation

Verify that the `agentgateway` binary is installed.

```shell
agentgateway --version
```

{{< reuse "agw-docs/standalone/binary-version-output.md" >}}

### Run agentgateway

Run the binary with no arguments to start agentgateway with a generated configuration file.

```sh
agentgateway
```

Agentgateway creates a `config.yaml` file in your user config directory, which is `$XDG_CONFIG_HOME/agentgateway` if that variable is set and `~/.config/agentgateway` otherwise.{{< version exclude-if="1.5.x,1.6.x,1.7.x" >}} On Windows, `~` is your user profile directory, so the default is `%USERPROFILE%\.config\agentgateway`.{{< /version >}} The generated file configures a `default` gateway on port 4000, {{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}accepts connections only from the same machine, {{< /version >}}attaches the UI to that gateway, and points agentgateway at a SQLite database in the same directory. The database powers the **Analytics** and **Logs** pages in the UI, and the other features that record data while agentgateway runs. For more information, see [Database]({{< link-hextra path="/documentation/setup/database/" >}}).

{{< version include-if="1.5.x,1.6.x,1.7.x" >}}
{{< reuse "agw-docs/standalone/setup/binary-default-config-unix.md" >}}
{{< /version >}}
{{< version exclude-if="1.5.x,1.6.x,1.7.x" >}}
{{< tabs >}}
{{% tab name="macOS / Linux" %}}
{{< reuse "agw-docs/standalone/setup/binary-default-config-unix.md" >}}
{{% /tab %}}
{{% tab name="Windows" %}}
{{< reuse "agw-docs/standalone/setup/binary-default-config-windows.md" >}}
{{% /tab %}}
{{< /tabs >}}
{{< /version >}}

Agentgateway does not overwrite an existing file, so a later run reuses the configuration from the first one.

{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
The `bindAddress: 127.0.0.1` setting limits the `default` gateway to this machine, for both the UI and your proxy traffic. To accept connections from other machines, follow these steps.

1. Protect the UI, because it has no authentication by default. Either [secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), or [serve the UI on its own gateway]({{< link-hextra path="/documentation/setup/ui/gateway-ui/" >}}) that keeps the `bindAddress: 127.0.0.1` setting.
2. Remove the `bindAddress` field from the `default` gateway.
3. Restart agentgateway.
{{< /version >}}

To run a configuration file of your own instead, pass it with the `-f` option. For a runnable starting point, try [this example configuration file](https://agentgateway.dev/examples/mcp-basic/config.yaml). Agentgateway watches the file and reloads it when you change it, so you do not need to restart the process to change a route or a policy. For more information, see [Update your configuration]({{< link-hextra path="/documentation/setup/update/" >}}).

Note that agentgateway does not add a database to a file that you supply. To use the **Analytics** and **Logs** pages with your own file, add the `config.database` field yourself. For more information, see [Database]({{< link-hextra path="/documentation/setup/database/" >}}).

```sh
agentgateway -f config.yaml
```

### Open the UI

The agentgateway UI is a built-in web interface that runs alongside the proxy. Use it to review the configuration that agentgateway loaded and to manage your gateways, routes, LLM providers, and MCP servers without restarting the process.

Where agentgateway serves the UI depends on which of the two previous commands you ran.

* **Generated configuration**: The generated file attaches the UI to the `default` gateway, so the UI is served at <http://localhost:4000/ui>.
* **Your own configuration file**: A file that has no `ui` section does not serve the UI on a gateway. {{< version include-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The UI is served only on the admin interface, which defaults to <http://localhost:15000/ui> and is reachable only from this host. {{< /version >}}Add a `ui` section that lists a gateway to serve the UI on a gateway port.{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}} Alternatively, serve the UI on port 15000.{{< /version >}}

  {{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}{{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}{{% /version %}}

  {{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}}
  ```sh
  ADMIN_UI_ENABLED=true agentgateway -f config.yaml
  ```
  {{% /version %}}

{{< reuse-image src="img/agentgateway-ui-landing.png" srcDark="img/agentgateway-ui-landing-dark.png" >}}

For more information, see [Launch the UI]({{< link-hextra path="/documentation/setup/ui/launch-ui/" >}}).

{{% /steps %}}

## Next steps

* [Set up the UI]({{< link-hextra path="/documentation/setup/ui/" >}}) to open, expose, and secure the web interface.
* [Set up a database]({{< link-hextra path="/documentation/setup/database/" >}}) for the **Analytics** and **Logs** pages, and for API key budgets.
* [Choose where configuration is stored]({{< link-hextra path="/documentation/setup/storage/" >}}).
* [Update your configuration]({{< link-hextra path="/documentation/setup/update/" >}}) after agentgateway is running.
* [Upgrade agentgateway]({{< link-hextra path="/documentation/operations/upgrade/" >}}) to a new version.
