Create a configuration file with an empty `llm` section, and start agentgateway in the same terminal. Without an `llm` section, the UI does not show the **LLM** > **Models** page.{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}} {{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}{{% /version %}}

```sh
cat > config.yaml <<'EOF'
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models: []
EOF
{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}ADMIN_UI_ENABLED=true {{< /version >}}agentgateway -f config.yaml
```