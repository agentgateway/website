---
title: Authentication & identity
weight: 10
description: Integrate agentgateway with identity providers and authentication systems
---

Agentgateway supports multiple authentication methods and integrates with popular identity providers.

## Authentication methods

Agentgateway supports several authentication approaches.

| Method | Use Case | Reference |
|--------|----------|-----------|
| JWT validation | API authentication | [JWT authentication]({{< link-hextra path="/documentation/configuration/security/authentication/jwt-authn" >}}) |
| MCP authentication | OAuth protection for MCP servers | [MCP authentication]({{< link-hextra path="/documentation/configuration/security/authentication/mcp-authn" >}}) |
| OIDC browser auth | Browser-based user authentication | [OIDC browser authentication]({{< link-hextra path="/documentation/configuration/security/authentication/oidc" >}}) |
| OAuth2/OIDC (external) | User authentication via proxy | [OAuth2 Proxy]({{< link-hextra path="/integrations/auth/oauth2-proxy" >}}) |
| External authz | Custom auth services | [External authorization]({{< link-hextra path="/documentation/configuration/security/authorization/external-authz" >}}) |
| Tailscale | Zero-trust networks | [Tailscale]({{< link-hextra path="/integrations/auth/tailscale" >}}) |

## Identity providers

Agentgateway has MCP authentication guides for the following identity providers. Most of these guides use a native provider, which adapts agentgateway to the OAuth behaviors of that authorization server, such as where it publishes signing keys and whether it supports Dynamic Client Registration.

Identity providers that serve standard OAuth metadata, such as PingFederate and ThunderID, need no native provider. If the identity provider does not let MCP clients register themselves, either set `clientId` to a client that you pre-register, as in the [PingFederate]({{< link-hextra path="/integrations/auth/pingfederate" >}}) guide, or set the client ID in the MCP client, as in the [ThunderID]({{< link-hextra path="/integrations/auth/thunderid" >}}) guide.
