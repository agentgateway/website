---
title: AWS Bedrock Guardrails
weight: 20
description: Apply AWS Bedrock Guardrails to filter LLM requests and responses for policy-violating content.
---

[AWS Bedrock Guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails.html) let you define content policies in the AWS console and apply them to LLM traffic passing through the agentgateway proxy. When a request or response violates a guardrail policy, agentgateway blocks the interaction and returns an error.

AWS Bedrock Guardrails are model-agnostic and can be applied to any Large Language Model (LLM), whether it is hosted on AWS Bedrock, another cloud provider (like Google or Azure), or on-premises.

## Before you begin

1. {{< reuse "agw-docs/snippets/prereq-agentgateway.md" >}}
2. Create a guardrail in the [AWS console](https://console.aws.amazon.com/bedrock/home#/guardrails) or via the AWS CLI.
3. Retrieve your guardrail identifier by running: `aws bedrock list-guardrails --region <aws-region>`
4. Authenticate with AWS Bedrock using the standard [AWS authentication sources](https://docs.aws.amazon.com/sdkref/latest/guide/creds-config-files.html). Make sure that you have permission to invoke the Bedrock Guardrails API and the Amazon Nova Lite model (`amazon.nova-lite-v1:0`) in the `us-west-2` region.

## Configure Bedrock Guardrails

Configure the `guardrails` field under `llm.models[]` in your agentgateway configuration. You can apply guardrails to the `request` phase, the `response` phase, or both.

> [!NOTE]
> A request guard reads the system prompt, regular message text, and tool call results by default. To also read tool call arguments, or to send only part of the request to the guardrail, set the `scope` field. For example, `scope: [toolOutput]` screens only the tool call results that a request sends back to the model. For the values and the limits on the field, see [Guard scope]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#scope" >}}).

```yaml
cat <<'EOF' > config.yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  models:
  - name: "*"
    provider: bedrock
    params:
      model: amazon.nova-lite-v1:0
      awsRegion: us-west-2
    guardrails:
      request:
      - bedrockGuardrails:
          guardrailIdentifier: <your-guardrail-id>
          guardrailVersion: DRAFT
          region: us-west-2
          policies:
            backendAuth:
              aws: {}
      response:
      - bedrockGuardrails:
          guardrailIdentifier: <your-guardrail-id>
          guardrailVersion: DRAFT
          region: us-west-2
          policies:
            backendAuth:
              aws: {}
EOF
```

| Setting | Description |
| -- | -- |
| `action` | Whether to enforce the verdict of the guard. Use `reject` to block flagged content, or `audit` to record the verdict and forward the content unchanged. Defaults to `reject`. For more information, see [Audit mode](../overview/#audit). |
| `guardrailIdentifier` | The identifier of the Bedrock guardrail to apply. Retrieve this by running `aws bedrock list-guardrails`. |
| `guardrailVersion` | The version of the guardrail. Use `DRAFT` for development or a specific version number for production. |
| `region` | The AWS region where the guardrail is configured, such as `us-west-2`. |
| `policies.backendAuth.aws` | AWS authentication configuration. Agentgateway uses the credentials available in the environment, such as environment variables or an instance profile.  |

When a guardrail blocks a request or response, the client receives a response with the default `403` status code, and the body is the blocked messaging that you configured for the guardrail in AWS. If Bedrock returns no blocked message, the body is `The request was rejected due to inappropriate content`. To return your own body, set `rejection.body` for a fixed body, or set `rejection.bodyExpression` to [build the body with CEL]({{< link-hextra path="/documentation/llm/prompt-guards/overview/#body-expression" >}}). For example, `guardrails[0].actionReason` has the reason that Bedrock returns. If you set only `rejection.status` or `rejection.headers`, the status code and headers change, but the body is still the Bedrock message.
