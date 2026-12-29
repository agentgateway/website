---
title: Basic authentication
weight: 10
description: Configure simple username and password authentication for your routes.
aliases:
  - ../basic-authn/
---

Attaches to: {{< badge content="Listener" path="/documentation/configuration/listeners/">}} {{< badge content="Route" path="/documentation/configuration/routes/">}}

{{< reuse "agw-docs/snippets/config-styles-note.md" >}}

[Basic authentication](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication#basic_authentication_scheme) enables a simple username/password authentication mechanism.

> [!WARNING]
> Basic authentication is not generally recommended for production use.
> At a minimum, use basic authentication along with TLS encryption.

The **htpasswd** field specifies the username/password pairs. See the [htpasswd](https://httpd.apache.org/docs/current/programs/htpasswd.html) documentation. If you set it to `{file: <path>}`, agentgateway watches the file and reloads the configuration when the file changes, so you can add users or rotate passwords without a restart. For bcrypt hashes, use cost `14` or lower. The htpasswd parser ignores hashes with a higher cost.

If a username appears on more than one line, only the first line is used. To rotate a password, replace the user's line instead of adding a new line. Agentgateway ignores lines that start with `#`, so you can comment out a line to disable a user.

The **realm** field, optionally, specifies the [realm name](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication#www-authenticate_and_proxy-authenticate_headers) returned in error responses. The realm defaults to `Restricted`. A request that fails authentication gets a `401 Unauthorized` response with a `WWW-Authenticate: Basic realm="<realm>"` header, which makes a browser prompt for credentials.

The htpasswd entries can use the following hash formats. Plaintext passwords are not supported.

| Hash format | `htpasswd` option | Hash prefix |
| --- | --- | --- |
| bcrypt | `-B` | `$2y$`, `$2a$`, or `$2b$` |
| Apache MD5 | `-m` | `$apr1$` |
| SHA-1 | `-s` | `{SHA}` |
| crypt | `-d` | None |

Additionally, authentication can run in two different modes:
* **Strict**: A valid username/password pair must be present.
* **Optional** (default): If a username/password pair exists, validate it.  
  *Warning*: This allows requests without a username/password pair!

> [!WARNING]
> Agentgateway expands environment variables in the whole configuration file before parsing the file, including in comments. In an inline `htpasswd` value, write each `$` of a hash as `$$`, as in the following examples. A single `$` makes the configuration fail to load, with an error about an environment variable that is not found. A file that you reference with `htpasswd.file` is read as is, so do not escape the `$` characters in that file.

{{< tabs >}}
{{< tab name="Simplified (LLM)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
llm:
  policies:
    basicAuth:
      mode: strict
      # Generated with `htpasswd -nb -B user1 agentgateway`
      # You can also use:
      # htpasswd:
      #   file: /path/to/htpasswd
      # With inline configuration, $ must be escaped to $$.
      htpasswd: |
        user1:$$2y$$05$$LMZ.8WGNqvagmtJz2Gw6VuiE6khXc2zc0FDTHrfWJyLT66HM8BMAa
      realm: example.com
  models:
  - name: "*"
    provider: openAI
    params:
      apiKey: "$OPENAI_API_KEY"
```
{{< /tab >}}
{{< tab name="Simplified (MCP)" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
mcp:
  port: 3000
  policies:
    basicAuth:
      mode: strict
      # Generated with `htpasswd -nb -B user1 agentgateway`
      # You can also use:
      # htpasswd:
      #   file: /path/to/htpasswd
      # With inline configuration, $ must be escaped to $$.
      htpasswd: |
        user1:$$2y$$05$$LMZ.8WGNqvagmtJz2Gw6VuiE6khXc2zc0FDTHrfWJyLT66HM8BMAa
      realm: example.com
  targets:
  - name: everything
    stdio:
      cmd: npx
      args: ["@modelcontextprotocol/server-everything"]
```
{{< /tab >}}
{{< tab name="Routing-based" >}}
```yaml
# yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
gateways:
  default:
    port: 3000
    basicAuth:
      mode: strict
      # Generated with `htpasswd -nb -B user1 agentgateway`
      # You can also use:
      # htpasswd:
      #   file: /path/to/htpasswd
      # With inline configuration, $ must be escaped to $$.
      htpasswd: |
        user1:$$2y$$05$$LMZ.8WGNqvagmtJz2Gw6VuiE6khXc2zc0FDTHrfWJyLT66HM8BMAa
      realm: example.com
routes:
- backends:
  - host: localhost:8080
```
{{< /tab >}}
{{< /tabs >}}

Now to send requests, include the username and password.

```shell
curl http://user1:agentgateway@localhost:3000
```
