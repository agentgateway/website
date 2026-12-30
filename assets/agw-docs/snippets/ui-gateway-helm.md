To serve the UI, make sure that your `values.yaml` file includes the following `config` settings. If you add them to an existing release, rerun the `helm upgrade -i` command.

```yaml
config:
  gateways:
    default:
      port: 4000
    ui-gateway:
      port: 4001
  ui:
    gateways: [ui-gateway]
```

The Service that the chart creates sends traffic only to port `4000`, so a separate UI gateway keeps the UI off that Service. To reach the UI, port-forward port `4001`. This configuration has no sign-in. Before you allow remote access, [secure the UI]({{< link-hextra path="/documentation/setup/ui/secure-ui/" >}}), and then [expose it]({{< link-hextra path="/documentation/setup/ui/expose-ui/" >}}).