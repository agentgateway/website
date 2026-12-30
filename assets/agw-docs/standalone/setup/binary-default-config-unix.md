```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
# Only this machine can connect. To accept other connections, remove bindAddress and secure the UI:
# https://agentgateway.dev/docs/standalone/latest/documentation/setup/ui/secure-ui/{{< /version >}}
config:
  database:
    url: sqlite:///home/example/.config/agentgateway/data.db
gateways:
  default:
    port: 4000{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
    bindAddress: 127.0.0.1{{< /version >}}
ui:
  gateways: default
```
