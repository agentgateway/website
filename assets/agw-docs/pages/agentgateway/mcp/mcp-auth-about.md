MCP authentication ensures that only authorized MCP clients can access MCP servers and the tools that they expose. Without authentication, any MCP client can connect to your MCP servers and execute arbitrary tool calls, potentially accessing sensitive data or performing unauthorized actions.

## Identity providers (IdPs)

To secure your MCP server, you configure it with an authorization server. Typically, the authorization server is an identity provider (IdP) that you already use in your environment.

For example guides, review the [MCP auth section]({{< link-hextra path="/documentation/mcp/auth/">}}).

### Add other IdPs

Because most IdPs do not fully comply with the MCP OAuth specification, each provider requires small traffic adaptations in the gateway code. {{< version include-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}Other IdPs that implement the OAuth 2.0 specs without modifications might also work, but are not tested.{{< /version >}}{{< version exclude-if="1.7.x,1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}IdPs that implement the OAuth 2.0 specs without modifications work without a provider. If such an IdP does not let MCP clients register themselves, set `clientId` to a client that you pre-register, as in the [PingFederate guide]({{< link-hextra path="/documentation/mcp/auth/pingfederate/" >}}).{{< /version >}} Adding support for a new provider requires minimal code changes. To contribute support for your IdP, see the [`McpIDP` enum in the agentgateway source](https://github.com/agentgateway/agentgateway/blob/main/crates/agentgateway/src/types/agent.rs).

### MCP OAuth compliance for MCP clients

For MCP clients, such as the MCP inspector tool, Visual Studio Code, or Claude Code to successfully authenticate with the authorization server and obtain the tokens to access the MCP server, the authorization server must comply to the [MCP OAuth 2.0 specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization).

The MCP OAuth specification extends the standard OAuth 2.0 Authorization Code Flow with MCP-specific resource metadata and discovery endpoints so that clients can dynamically register with the authorization server, obtain their client ID, and continue with the OAuth flow to receive the access token. The MCP client then uses this token to gain access to the tools that are exposed on the MCP server.

## Challenges

Learn about some common challenges with MCP auth.

### Non-compliance to MCP OAuth spec {#non-compliance}

Most IdPs do not comply to the MCP OAuth specification and therefore do not expose the resource and authorization server metadata in a format that an MCP client can understand. Because of that, clients cannot dynamically register with the IdP to obtain their client ID. Instead, they must manually register with each IdP that they want to use. In cases where MCP clients, IdPs, and MCP servers are not in the same environment or are owned by different teams and organizations, pre-registration of clients can become unfeasible.

### Connect-time authentication {#connect-time}

When MCP clients connect directly to remote MCP servers, each server handles its own OAuth independently. A developer working in an IDE like Cursor or Claude Code might have their agent call a tool, only for an OAuth pop-up to interrupt the session. The developer loses context, and faces another pop-up when the agent calls a tool on a different server. Each server might use a different identity provider, and none of them enforce corporate Single Sign-On (SSO).

### SaaS MCP servers and shadow IT {#saas-shadow-it}

Often, public SaaS providers such as GitHub, Databricks, and Slack offer their own hosted remote MCP servers. When users connect to these SaaS MCP servers directly, or even through an MCP gateway, they bypass corporate identity, security, and observability controls. The enterprise cannot see who is connecting to what, what data they are sending, or enforce permission scopes. This gap creates a shadow IT problem where external MCP endpoints operate outside the trust domain, with no audit trail of authorization decisions.

## Agentgateway to fill in the gaps

Instead of pre-registering MCP clients, you can use agentgateway to register MCP clients dynamically with your IdP. The agentgateway proxy implements the MCP OAuth 2.0 specification, and can therefore facilitate the client registration process on behalf of the MCP client by translating the MCP OAuth information into configuration that the IdP understands.

The MCP OAuth flow that is facilitated by the agentgateway proxy includes the following phases:

1. **Initialization**: In the initialization phase, the MCP client tries to connect to a protected MCP server. This connection fails with a 401 HTTP response.
2. **Discovery**: The MCP client discovers the OAuth authorization server that protects the MCP server and required scopes to access the MCP server by using agentgateway.
3. **Client registration**: The agentgateway proxy registers the client with the IdP and returns the client ID.
4. **Authentication**: The MCP client is redirected to the IdP for login. After successful login, the client receives a JWT access token. This authentication happens at "connect time" with agentgateway, not each "request time" when the client calls a tool. This type of connection is sometimes called "eager auth."
5. **MCP server access**: The client uses the JWT token to access the MCP server and its tools.

Review the following diagram to learn about the steps that are involved in each phase:

```mermaid
sequenceDiagram
    participant Client as MCP Client
    participant AGW as Agentgateway
    participant IDP as Identity Provider<br/>(Keycloak)
    participant MCP as MCP Server

    Note over Client,MCP: 1. Initialization phase
    Client->>AGW: Initialize connection to MCP server
    AGW->>Client: Reject request with 401<br/>Return www-authentication header<br/>and resource metadata endpoint<br/>/.well-known/oauth-protected-resource/mcp

    Note over Client,MCP: 2. Discovery Phase
    Client->>AGW: Access resource metadata endpoint<br/>GET /.well-known/oauth-protected-resource/mcp
    AGW->>Client: Return resource server metadata, <br/>including required scopes to access the MCP server
    Client->>AGW: Retrieve authorization server endpoint<br/>GET /.well-known/oauth-authorization-server
    AGW->>IDP: Get authorization server metadata, <br/>including endpoint to perform client registration<br/>For Keycloak: <br/>https://<host>/realms/<realm>/.well-known/openid-configuration
    IDP->>AGW: Return authorization server metadata,<br/>including the endpoint to perform client registration
    AGW->>AGW: Modify authorization server metadata<br/>and set agentgateway as the new endpoint
    AGW->>Client: Returns modified authorization server metadata

    Note over Client,MCP: 3. Client registration Phase
    Client->>AGW: Start MCP client registration
    AGW->>IDP: Call IdP to register the MCP client
    IDP->>AGW: Return client ID
    AGW->>Client: Forward client ID

    Note over Client,MCP: 4. Authentication Phase
    Client->>IDP: Initiate OAuth flow
    IDP->>Client: Redirect to login page
    Client->>IDP: Submit credentials
    IDP->>Client: Return authorization code
    Client->>IDP: Exchange code for access token
    IDP->>Client: Return JWT access token

    Note over Client,MCP: 5. MCP Server Access
    Client->>AGW: Connect to MCP server with bearer token
    AGW->>IDP: Validate JWT (fetch JWKS)
    IDP->>AGW: Return public keys
    AGW->>AGW: Verify token signature and claims
    AGW->>MCP: Forward authenticated request
    MCP->>AGW: Return MCP response
    AGW->>Client: Return MCP response (tools, prompts, resources)
```

{{< reuse "agw-docs/pages/agentgateway/mcp/mcp-auth-vs-jwt.md" >}}

For more information, see the [JWT auth docs]({{< link-hextra path="/documentation/mcp/mcp-access/">}}).

### Benefits

Agentgateway's approach provides the following benefits.

- **No mid-session interruptions**: Tool calls succeed immediately because the client already authenticated when it connected. This connect-time authentication avoids the disruptive pattern where each tool call triggers a separate OAuth pop-up.
- **Single sign-on**: One login through your enterprise IdP grants access to all MCP servers behind the gateway.
- **Consistent policy enforcement**: Authentication and authorization policies are applied uniformly at the gateway, rather than depending on each MCP server to implement its own security.
- **Centralized observability**: All connections, including those to external SaaS MCP servers, flow through the gateway. Enterprises get full visibility into who is connecting to what, what data is being sent, and can enforce audit trails across trust domain boundaries.

## Setup

Try out MCP auth with Keycloak and a sample MCP server. Start with [setting up Keycloak]({{< link-hextra path="/documentation/mcp/auth/keycloak/" >}}).
