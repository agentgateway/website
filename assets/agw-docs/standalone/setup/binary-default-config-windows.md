```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
config:
  database:
    url: sqlite://C:/Users/<username>/.config/agentgateway/data.db
gateways:
  default:
    port: 4000
ui:
  gateways: default
```

If you copy this configuration into a file of your own, replace `<username>` with your Windows user name and make sure that the `.config\agentgateway` directory exists. Agentgateway creates the database file but not the directories above it.
