
[Basic authentication](https://en.wikipedia.org/wiki/Basic_access_authentication) sends encoded user credentials in a standard header within the request. The agentgateway proxy authenticates the request against a dictionary of usernames and passwords that is stored in an {{< reuse "agw-docs/snippets/policy.md" >}} resource. If the credentials in the `Authorization` request header match the credentials in the {{< reuse "agw-docs/snippets/policy.md" >}} resource, the request is authenticated and forwarded to the destination. If not, the proxy returns a 401 response.

The following diagram illustrates the flow: 

```mermaid
sequenceDiagram
    participant C as Client / Agent
    participant AGW as Agentgateway Proxy
    participant Backend as Backend<br/>(LLM / MCP / Agent / HTTP)

    C->>AGW: POST /api<br/>(no credentials)

    AGW->>AGW: Basic auth check:<br/>No Authorization header found

    AGW-->>C: 401 Unauthorized{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}<br/>"authentication failed"{{< /version >}}{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,2.2.x" >}}<br/>"no basic authentication credentials found"{{< /version >}}

    Note over C,Backend: Retry with credentials

    C->>AGW: POST /api<br/>Authorization: Basic dXNlcjpwYXNzd29yZA==

    AGW->>AGW: Decode base64 → user:password
    AGW->>AGW: Lookup user in policy config
    AGW->>AGW: Verify APR1 hash<br/>(salt + hashed password)

    alt mode: Strict — Credentials valid
        AGW->>Backend: Forward request
        Backend-->>AGW: Response
        AGW-->>C: 200 OK + Response
    else Credentials invalid
        AGW-->>C: 401 Unauthorized
    end

    Note over C,Backend: Optional Mode

    rect rgb(245, 245, 255)
        Note over AGW: mode: Optional<br/>• Valid credentials → forward<br/>• Invalid credentials → 401 reject<br/>• No credentials → allow through
    end
```

The agentgateway proxy requires the password that the user uses to authenticate to be hashed and [salted](https://en.wikipedia.org/wiki/Salt_(cryptography)) by using the [APR1](https://httpd.apache.org/docs/2.4/misc/password_encryptions.html) format. Passwords in this format follow the following pattern: `$apr1$SALT$HASHED_PASSWORD`. You can use tools, such as `htpasswd` to generate a salt and hashed password. {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}For bcrypt hashes, use cost `14` or lower. The htpasswd parser ignores hashes with a higher cost.{{< /version >}}

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

3. Make sure that you have the following CLI tools, or something comparable:
   * `htpasswd` to generate hashed, salted passwords.
   * `base64` to encode strings.
 

## Set up basic auth {#basic-policy-config}

1. Generate a [salt](https://en.wikipedia.org/wiki/Basic_access_authentication) and hashed password for your user credentials. The following example uses the `htpasswd` tool for a user named `user`.
   ```shell
   htpasswd -nbm user password
   ```
   Example output:
   ```
   user:$apr1$TYiryv0/$8BvzLUO9IfGPGGsPnAgSu1
   ```

   In the example output, you can see the following information: 
   * Salt: `TYiryv0/`
   * Hashed password: `8BvzLUO9IfGPGGsPnAgSu1`

2. Create an {{< reuse "agw-docs/snippets/policy.md" >}} resource with your basic auth policy. The following example uses the `Strict` validation mode, which requires request to include a valid `Authorization` header to be authenticated successfully. For other common configuration examples, see [Other configuration examples](#other-configuration-examples).  
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: basic-auth
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
       - group: gateway.networking.k8s.io
         kind: Gateway
         name: agentgateway-proxy
     traffic:
       basicAuthentication:
         mode: Strict
         users: 
         - "user:\$apr1\$TYiryv0/\$8BvzLUO9IfGPGGsPnAgSu1"
   EOF
   ```

3. Send a request to the httpbin app without any credentials. Verify that the request fails with a 401 HTTP response code. 
   
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vi "${INGRESS_GW_ADDRESS}:80/headers" -H "host: www.example.com"                                  
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -vi "localhost:8080/headers" -H "host: www.example.com" 
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output: 
   ```
   ...
   < HTTP/1.1 401 Unauthorized
   HTTP/1.1 401 Unauthorized
   ...
   ```

   {{< version include-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The response body names the reason, such as `basic authentication failure: no basic authentication credentials found`.{{< /version >}}{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}The response body says only `authentication failed`. The proxy logs record the reason, such as `basic authentication failure: no basic authentication credentials found`.{{< /version >}}

4. Encode the expected user credentials in base64 format.
   ```sh
   echo -n "user:password" | base64
   ```

   Example output: 
   ```
   dXNlcjpwYXNzd29yZA==
   ```

5. Repeat the request. This time, you include the base64 user credentials in an `Authorization` header. Verify that the request now succeeds and returns. 
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vi "${INGRESS_GW_ADDRESS}:80/headers" \
   -H "host: www.example.com" \
   -H "Authorization: basic dXNlcjpwYXNzd29yZA=="                                 
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -vi "localhost:8080/headers" \
   -H "host: www.example.com" \
   -H "Authorization: basic dXNlcjpwYXNzd29yZA=="  
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output: 
   ```
   ...
   * Request completely sent off
   < HTTP/1.1 200 OK
   HTTP/1.1 200 OK
   < access-control-allow-credentials: true
   access-control-allow-credentials: true
   < access-control-allow-origin: *
   access-control-allow-origin: *
   < content-type: application/json; encoding=utf-8
   content-type: application/json; encoding=utf-8
   < content-length: 148
   content-length: 148
   < 
   
   {
     "headers": {
       "Accept": [
         "*/*"
       ],
       "Host": [
         "www.example.com"
       ],
       "User-Agent": [
         "curl/8.7.1"
       ]
     }
   }
   ...
    
   ```

## Cleanup 

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} basic-auth -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```

## Other configuration examples

Review other common configuration examples. 

### Multiple users

Add multiple users by including additional entries in the `users` array.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: basic-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: agentgateway-proxy
  traffic:
    basicAuthentication:
      mode: Strict
      users:
        - "admin:\$apr1\$TYiryv0/\$8BvzLUO9IfGPGGsPnAgSu1"
        - "developer:\$apr1\$abc123/\$xyz789ExampleHash"
        - "readonly:\$2y\$05\$r3J4d3VepzFkedkd/q1vI.pBYIpSqjfN0qOARV3ScUHysatnS0cL2"
EOF
```

### Custom realm

Set a custom realm that appears in the [realm name](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication#www-authenticate_and_proxy-authenticate_headers) in error responses.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: basic-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: agentgateway-proxy
  traffic:
    basicAuthentication:
      mode: Strict
      realm: "My Protected API"
      users:
        - "user:\$apr1\$TYiryv0/\$8BvzLUO9IfGPGGsPnAgSu1"
EOF
```

{{< version exclude-if="1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
### Read credentials from the Proxy-Authorization header {#proxy-authorization}

When the agentgateway proxy acts as a forward proxy, clients send their credentials in the `Proxy-Authorization` header. To read the credentials from that header, set the `location` field. The proxy then rejects a request that fails authentication with a `407 Proxy Authentication Required` response and a `Proxy-Authenticate` challenge. Credentials that are sent in the `Authorization` header are not accepted. The proxy does not forward the `Proxy-Authorization` header to the backend.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: basic-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: agentgateway-proxy
  traffic:
    basicAuthentication:
      mode: Strict
      users:
        - "user:\$apr1\$TYiryv0/\$8BvzLUO9IfGPGGsPnAgSu1"
      location:
        header:
          name: Proxy-Authorization
          prefix: "Basic "
EOF
```

1. Send a request without credentials. Verify that the request fails with a `407` HTTP response code and a `Proxy-Authenticate` challenge.

   ```sh
   curl -si "${INGRESS_GW_ADDRESS}:80/headers" -H "host: www.example.com" | grep -i -E "^HTTP|^proxy-authenticate"
   ```

   Example output:

   ```
   HTTP/1.1 407 Proxy Authentication Required
   proxy-authenticate: Basic realm="Restricted"
   ```

2. Send the credentials in the `Proxy-Authorization` header. Verify that the request succeeds with a `200` HTTP response code. If you send the same credentials in the `Authorization` header instead, such as with `curl -u user:password`, the request fails with a `407` HTTP response code.

   ```sh
   curl -s -o /dev/null -w "%{http_code}\n" "${INGRESS_GW_ADDRESS}:80/headers" -H "host: www.example.com" -H "Proxy-Authorization: Basic $(printf 'user:password' | base64)"
   ```

   Example output:

   ```
   200
   ```
{{< /version >}}

### PreRouting phase

By default, basic auth is enforced during routing. Use the `PreRouting` phase to validate credentials before any routing decision is made. This is useful when you want to enforce authentication for all traffic at the gateway level, regardless of the route.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: basic-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: agentgateway-proxy
  traffic:
    phase: PreRouting
    basicAuthentication:
      mode: Strict
      users:
        - "user:\$apr1\$TYiryv0/\$8BvzLUO9IfGPGGsPnAgSu1"
EOF
```

### Optional validation mode

Use the `Optional` mode to validate credentials when present, but allow requests without credentials. This mode is useful for services that offer both authenticated and unauthenticated access.

> [!WARNING]
> The `Optional` mode allows requests without credentials. Use this mode only when you intend to allow unauthenticated access to your services.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: basic-auth
  namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: agentgateway-proxy
  traffic:
    basicAuthentication:
      mode: Optional
      users:
        - "user:\$apr1\$TYiryv0/\$8BvzLUO9IfGPGGsPnAgSu1"
EOF
```