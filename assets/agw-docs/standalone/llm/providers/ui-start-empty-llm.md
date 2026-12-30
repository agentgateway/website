To show **LLM** > **Models** in the UI, include an empty `llm` section. Create the file and start agentgateway in the same terminal.

{{% version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" %}} {{% reuse "agw-docs/snippets/ui-gateway-note.md" %}}{{% /version %}}

```sh
cat > config.yaml <<'EOF'
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
{{< version exclude-if="1.8.x,1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}gateways:
  default:
    port: 4000
ui: {}
{{< /version >}}llm:
  models: []
EOF
agentgateway -f config.yaml
```