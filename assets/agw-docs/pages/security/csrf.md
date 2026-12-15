Protect your web apps from Cross-Site Request Forgery (CSRF) attacks by configuring origin validation.

## About CSRF protection

According to [OWASP](https://community.owasp.org/attacks/csrf), CSRF is defined as follows:

> Cross-Site Request Forgery (CSRF) is an attack that forces an end user to execute unwanted actions on a web application in which they're currently authenticated. With a little help of social engineering (such as sending a link via email or chat), an attacker may trick the users of a web application into executing actions of the attacker's choosing. If the victim is a normal user, a successful CSRF attack can force the user to perform state changing requests like transferring funds, changing their email address, and so forth. If the victim is an administrative account, CSRF can compromise the entire web application.

To help prevent CSRF attacks, you can enable CSRF protection for your gateway or a specific route. For each route that you apply the CSRF policy to, the filter checks to make sure that a request's origin matches its destination. If the origin and destination do not match, a 403 Forbidden error code is returned. 

The policy checks each request against the following rows in order. The first row that matches decides the result. Current browsers send the `Sec-Fetch-Site` header.

| Request | Result |
|---|---|
| Uses a safe method: `GET`, `HEAD`, or `OPTIONS` | Passes. Other methods, such as `POST`, `PUT`, `PATCH`, and `DELETE`, go on to the next rows. |
| `Sec-Fetch-Site` is `same-origin` or `none` | Passes. |
| `Sec-Fetch-Site` has another value, such as `same-site` or `cross-site` | Passes only if the `Origin` header is listed in `additionalOrigins`. A request without an `Origin` header is rejected. |
| No `Sec-Fetch-Site` header, but an `Origin` header | Passes if the origin matches the destination of the request or is listed in `additionalOrigins`. |
| Neither header | Passes. Most clients that are not browsers, such as `curl`, send neither header. |

{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}}
For requests without a `Sec-Fetch-Site` header, the policy compares the host and port in the `Origin` header with the request `Host` header. The policy ignores the scheme, so the origin `https://www.example.com` matches a plain HTTP request to `www.example.com`. The policy treats an `Origin: null` header as a cross-origin request, and rejects it unless `additionalOrigins` contains `null`.
{{< /version >}}

Review the following diagram to see an example CSRF request flow:
{{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
```mermaid
sequenceDiagram
    participant Attacker as Malicious Site<br/>(attacker.com)
    participant User as User's Browser
    participant AGW as AgentGateway Proxy
    participant Backend as Backend Service

    Note over Attacker,Backend: CSRF Attack Attempt

    Attacker->>User: Trick user into visiting<br/>malicious page with hidden form
    User->>AGW: POST /api/action<br/>Origin: malicioussite.com<br/>Cookie: session=abc123

    AGW->>AGW: CSRF validation:<br/>Origin (malicioussite.com)<br/>vs Destination (api.example.com)

    alt Origin does NOT match destination<br/>and NOT in additionalOrigins
        AGW-->>User: 403 Forbidden<br/>"csrf validation failed"
        Note over User,AGW: Attack blocked
    end

    Note over User,Backend: Legitimate Request

    User->>AGW: POST /api/action<br/>Origin: allowThisOne.example.com<br/>Cookie: session=abc123

    AGW->>AGW: CSRF validation:<br/>Origin in additionalOrigins list
    AGW->>Backend: Forward request
    Backend-->>AGW: 200 OK
    AGW-->>User: 200 OK
```
{{< /version >}}
{{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
```mermaid
sequenceDiagram
    participant Attacker as Malicious Site<br/>(attacker.com)
    participant User as User's Browser
    participant AGW as AgentGateway Proxy
    participant Backend as Backend Service

    Note over Attacker,Backend: CSRF Attack Attempt

    Attacker->>User: Trick user into visiting<br/>malicious page with hidden form
    User->>AGW: POST /api/action<br/>Origin: malicioussite.com<br/>Cookie: session=abc123

    AGW->>AGW: CSRF validation:<br/>Origin (malicioussite.com)<br/>vs Destination (api.example.com)

    alt Origin does NOT match destination<br/>and NOT in additionalOrigins
        AGW-->>User: 403 Forbidden<br/>"CSRF validation failed"
        Note over User,AGW: Attack blocked
    end

    Note over User,Backend: Legitimate Request

    User->>AGW: POST /api/action<br/>Origin: allowThisOne.example.com<br/>Cookie: session=abc123

    AGW->>AGW: CSRF validation:<br/>Origin in additionalOrigins list
    AGW->>Backend: Forward request
    Backend-->>AGW: 200 OK
    AGW-->>User: 200 OK
```
{{< /version >}}

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Set up CSRF protection

Configure an {{< reuse "agw-docs/snippets/policy.md" >}} to enable CSRF protection for your Gateway. This policy validates the `Origin` header of incoming requests and blocks requests from untrusted origins.

1. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with your CSRF configuration.
   ```yaml
   kubectl apply -f - <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: csrf
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     # Target the Gateway to apply CSRF protection to all routes
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     traffic:
       csrf:
         # Additional origins that are allowed to make requests
         # These are origins beyond the request's own origin that you trust
         additionalOrigins:
         - https://example.org
         - https://allowthisone.example.com
   EOF
   ```

   | Field | Description | 
   |-------|-------------|
   | `csrf` | Enables CSRF protection for the targeted Gateway or routes. When configured, all cross-origin requests are validated. | 
   | `additionalOrigins` | Origins beyond the request's own origin that are allowed to make requests to your app, such as trusted partners, subdomains, or CDNs. Write each origin as browsers send it in the `Origin` header: the scheme, the lowercase hostname, and the port if it is not the default, such as `https://allowthisone.example.com`. The policy compares strings exactly, so `allowthisone.example.com` and `https://AllowThisOne.example.com` never match a browser request. Origins cannot include wildcards.{{< version exclude-if="1.6.x,1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x" >}} To allow requests that send an `Origin: null` header, add `null` to this list.{{< /version >}} |

2. Send a request to the httpbin app on the `www.example.com` domain. Include the `malicioussite.com` origin that is not allowed in your policy. Verify that the request is denied and that you get back a 403 HTTP response code.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vi -X POST http://$INGRESS_GW_ADDRESS:80/post \
    -H "host: www.example.com" \
    -H "origin: malicioussite.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -vi -X POST localhost:8080/post \
    -H "host: www.example.com" \
    -H "origin: malicioussite.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}
   
   Example output: 
   
   {{< version exclude-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
   ```console
   * Request completely sent off
   < HTTP/1.1 403 Forbidden
   HTTP/1.1 403 Forbidden
   ...
   < 
   csrf validation failed%
   ```
   {{< /version >}}
   {{< version include-if="1.0.x,1.1.x,1.2.x,1.3.x,1.4.x,1.5.x,1.6.x,1.7.x,2.2.x" >}}
   ```console
   * Request completely sent off
   < HTTP/1.1 403 Forbidden
   HTTP/1.1 403 Forbidden
   ...
   < 
   CSRF validation failed%
   ```
   {{< /version >}}

3. Send another request to the httpbin app. This time, you include the `https://allowthisone.example.com` origin header that is allowed in your policy. Verify that you get back a 200 HTTP response code because the origin matches the origin that you specified in the {{< reuse "agw-docs/snippets/policy.md" >}} resource.
   
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vi -X POST http://$INGRESS_GW_ADDRESS:80/post \
   -H "host: www.example.com" \
   -H "origin: https://allowthisone.example.com"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -vi -X POST localhost:8080/post \
   -H "host: www.example.com" \
   -H "origin: https://allowthisone.example.com"
   ```
   {{% /tab %}}
   {{< /tabs >}}   
     
   Example output: 
   ```console
   HTTP/1.1 200 OK
   ...
   {
     "args": {},
     "headers": {
       "Accept": [
         "*/*"
       ],
       "Host": [
         "www.example.com"
       ],
       "Origin": [
         "https://allowthisone.example.com"
       ],
       "User-Agent": [
         "curl/8.7.1"
       ]
     }
   ...
   ```

4. Send three requests with the `Sec-Fetch-Site` header, as a browser does.
   * A cross-site request from `https://malicioussite.com` is denied with a 403 HTTP response code because the origin is not in `additionalOrigins`.
   * A cross-site request from `https://allowthisone.example.com` is allowed because the origin is in `additionalOrigins`.
   * A same-origin request is allowed.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' -X POST http://$INGRESS_GW_ADDRESS:80/post \
     -H "host: www.example.com" \
     -H "origin: https://malicioussite.com" \
     -H "sec-fetch-site: cross-site"
   curl -s -o /dev/null -w '%{http_code}\n' -X POST http://$INGRESS_GW_ADDRESS:80/post \
     -H "host: www.example.com" \
     -H "origin: https://allowthisone.example.com" \
     -H "sec-fetch-site: cross-site"
   curl -s -o /dev/null -w '%{http_code}\n' -X POST http://$INGRESS_GW_ADDRESS:80/post \
     -H "host: www.example.com" \
     -H "origin: https://www.example.com" \
     -H "sec-fetch-site: same-origin"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/post \
     -H "host: www.example.com" \
     -H "origin: https://malicioussite.com" \
     -H "sec-fetch-site: cross-site"
   curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/post \
     -H "host: www.example.com" \
     -H "origin: https://allowthisone.example.com" \
     -H "sec-fetch-site: cross-site"
   curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/post \
     -H "host: www.example.com" \
     -H "origin: https://www.example.com" \
     -H "sec-fetch-site: same-origin"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:
   ```console
   403
   200
   200
   ```

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} csrf -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
