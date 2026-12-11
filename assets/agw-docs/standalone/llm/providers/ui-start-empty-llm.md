Create a configuration file with an empty `llm` section, and start agentgateway in the same terminal. Without an `llm` section, the UI does not show the **LLM** > **Models** page.

```sh
cat > config.yaml <<'EOF'
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models: []
EOF
agentgateway -f config.yaml
```

{{% version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,1.8.x,2.2.x,2026.7.1,2.3.x" %}}{{% reuse "agw-docs/snippets/admin-ui-env-start.md" %}}{{% /version %}}