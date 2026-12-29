{{% reuse "agw-docs/snippets/admin-ui-env.md" %}} To set the variable, add the following entry to the `extraEnv` list in your `values.yaml` file, and rerun the `helm upgrade -i` command. If your values file already has an `extraEnv` list, such as the `POSTGRES_PASSWORD` entry in the PostgreSQL example, add the entry to that list.

```yaml
extraEnv:
- name: ADMIN_UI_ENABLED
  value: "true"
```

To serve the UI on a gateway port instead, add `ui: {}` under `config` in your `values.yaml` file, and port-forward port `4000`. An empty `ui` section serves the UI on the `default` gateway.