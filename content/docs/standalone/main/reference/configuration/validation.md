---
title: Schema validation
weight: 1
description: Configure your IDE or editor to validate agentgateway YAML against the JSON schema.
---

Many integrated development environments (IDEs) and editors support schema validation for your standalone agentgateway configuration file.

## Runtime configuration validation {#runtime-configuration-validation}

Schema validation checks the configuration structure before you run agentgateway. Runtime validation also checks listener names in the shared gateway.

For a listener under `binds`, an omitted name defaults to the `listener-<port>-<idx>` format. Examples include `listener-8080-0` and `listener-53-udp-0`. If you set listener names explicitly, each listener name must be unique within the shared gateway. Configuration load fails when two listeners resolve to the same name.

## Default schema validation off `main`

The examples throughout the docs use the following schema that redirects to the agentgateway config on `main`.

```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
```

## Version-specific schema validation

Replace `$VERSION` in the following schema with the version of agentgateway that you are using, such as `{{< reuse "agw-docs/versions/n-patch.md" >}}`.

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/agentgateway/agentgateway/refs/tags/$VERSION/schema/config.json
```

For example:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/agentgateway/agentgateway/refs/tags/v0.12.0/schema/config.json
```
