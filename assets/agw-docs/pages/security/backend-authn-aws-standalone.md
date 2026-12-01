## Configuration examples

To sign requests to an AWS service, use `aws`. Unlike the other methods, `aws` does not attach a token. It computes an AWS Signature Version 4 signature over the request, so it runs last, after every other policy that changes the request.

Name an access key explicitly, or omit the credential fields to use the standard AWS credential chain.

```yaml
backendAuth:
  aws:
    accessKeyId: "$AWS_ACCESS_KEY_ID"
    secretAccessKey: "$AWS_SECRET_ACCESS_KEY"
    sessionToken: "$AWS_SESSION_TOKEN"
    region: us-west-2
    serviceName: execute-api
```

```yaml
backendAuth:
  aws:
    region: us-east-1
    serviceName: bedrock
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Field | Description |
| -- | -- |
| `accessKeyId` and `secretAccessKey` | An explicit access key. Set both together, or omit both to use the credential chain. |
| `sessionToken` | Session token that goes with a temporary access key. |
| `region` | Signing region, such as `us-east-1`. Set the field when the target service is in a different region from agentgateway. A typed AWS backend may supply the region on its own. |
| `serviceName` | Signing service name, such as `bedrock`, `bedrock-agentcore`, or `execute-api`. The field can be any AWS SigV4 signing name, and agentgateway does not validate it against a list. The signing name is the service element of the credential scope, which the AWS [Signature Version 4 signing elements](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-signing-elements.html) documentation describes. A typed AWS backend may supply the name on its own. |
| `assumeRole` | IAM role to assume before signing. Available with the credential chain only, so do not set an access key alongside it. |

### AWS credential resolution order

When you omit `accessKeyId` and `secretAccessKey`, agentgateway uses the [default credential chain](https://docs.aws.amazon.com/sdkref/latest/guide/access.html) of the AWS SDK. The chain tries the following sources in order and stops at the first one that returns credentials.

1. **Environment variables:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN`.
2. **Shared configuration files:** `~/.aws/config` and `~/.aws/credentials`.
3. **Web identity token:** `AWS_WEB_IDENTITY_TOKEN_FILE` and `AWS_ROLE_ARN`. This is the source that IAM roles for service accounts and EKS Pod Identity use.
4. **Container credentials:** the credential endpoint that Amazon ECS and other container hosts provide.
5. **Instance metadata:** IMDSv2 on an EC2 instance.

### Assume a role

To sign with a role rather than with the identity of agentgateway, set `assumeRole`. Agentgateway calls the AWS Security Token Service (STS) with the credentials from the chain, and signs with the credentials that STS returns. It caches the assumed credentials and refreshes them before they expire.

Create the IAM role in AWS before you set the field. The role needs a permissions policy that allows the actions of the service that you call, such as `bedrock:InvokeModel` for Amazon Bedrock. It also needs a trust policy that allows the identity of agentgateway to assume it. Which permissions you attach therefore depends on the service that the backend fronts. For the steps, see [Create a role to delegate permissions to an AWS service](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_create_for-service.html) in the AWS documentation.

The session name and the session tags exist for cost attribution. Each accepts a static value, or a CEL expression that agentgateway evaluates against every request, which lets one gateway attribute cost per user or per team.

```yaml
backendAuth:
  aws:
    region: us-east-1
    serviceName: bedrock
    assumeRole:
      roleArn: arn:aws:iam::123456789012:role/agentgateway-bedrock
      sessionName:
        expression: jwt.sub
      tags:
      - key: team
        value: platform
      - key: user
        expression: jwt.sub
```

{{< reuse "agw-docs/snippets/review-table.md" >}}

| Field | Description |
| -- | -- |
| `assumeRole.roleArn` | Required ARN of the IAM role to assume. |{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
| `assumeRole.externalId` | External ID to pass to STS when the trust policy of the role requires `sts:ExternalId`. The value must be 2 to 1224 characters and match `[\w+=,.@:/-]`. |{{< /version >}}
| `assumeRole.sessionName` | Session name (`RoleSessionName`) that appears in AWS CloudTrail and in the Cost and Usage Report. Either a static string, or `{expression: <cel>}`. STS requires 2 to 64 characters that match `[\w+=,.@-]`. Agentgateway checks the result of an expression against these limits on every request and rejects the request if the result does not meet them. A static string is sent to STS as written, so STS rejects an invalid static name on the first request. Omit the field and AWS generates a random name. |
| `assumeRole.tags` | Session tags that agentgateway passes to STS. Each tag sets `key`, plus exactly one of `value` for a static value or `expression` for a CEL expression. STS allows at most 50 tags for one role session. |

> [!NOTE]
> A session tag reaches the Cost and Usage Report as `resourceTags/user:<TagKey>`, but only after you activate the tag key as a cost allocation tag in the AWS Billing console.

> [!WARNING]
> A CEL expression that does not produce a valid session name or tag value at request time causes agentgateway to reject that request. An expression such as `jwt.sub` therefore makes the route depend on a client authentication policy that populates the JWT claims. The failure is per-request, and `--validate-only` does not catch it.

{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x" >}}
If the trust policy of the role requires `sts:ExternalId`, set `assumeRole.externalId` to the external ID that the trust policy expects. A value outside the STS limits fails config loading. The error names the `policies` field of the route, not the `externalId` field, as in `routes[0].policies: data did not match any variant of untagged enum BackendAuthCompat`. The same error appears for a session tag value that STS does not accept and for a `sessionName` expression that does not compile.

```yaml
assumeRole:
  roleArn: arn:aws:iam::123456789012:role/agentgateway-bedrock
  externalId: tenant-a:prod/12345
```
{{< /version >}}
