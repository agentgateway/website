OIDC browser authentication adds OpenID Connect login to the browser-based apps behind your gateway. When a user opens a protected page without a session, agentgateway sends the browser to your identity provider's login page. Agentgateway then completes the OAuth 2.0 Authorization Code Flow with PKCE (Proof Key for Code Exchange), and keeps the session in an encrypted cookie. You do not need a separate login proxy, such as oauth2-proxy, in front of your app.

You configure OIDC browser authentication in the `traffic.oidc` section of an {{< reuse "agw-docs/snippets/policy.md" >}}. The policy can also accept bearer tokens, so that API clients and scripts can call the same routes as browser users.

## About OIDC browser authentication

{{< reuse "agw-docs/pages/security/oidc-about.md" >}}

The controller generates the key that encrypts the session cookies, so you do not create the key yourself. For more information, see [Manage the session cookie key](#cookie-key).

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Set up OIDC browser authentication {#setup}

Register agentgateway as a client of your identity provider, and store the client secret in a Kubernetes Secret. Then, create an {{< reuse "agw-docs/snippets/policy.md" >}} that protects an HTTPRoute to the httpbin sample app.

1. Get the address that your browser uses to reach the gateway, and save the address in the `GATEWAY_URL` environment variable. The redirect URI that you register with your identity provider is built from this address.
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   export INGRESS_GW_ADDRESS=$(kubectl get svc -n {{< reuse "agw-docs/snippets/namespace.md" >}} agentgateway-proxy \
     -o jsonpath="{.status.loadBalancer.ingress[0]['hostname','ip']}")
   export GATEWAY_URL=http://${INGRESS_GW_ADDRESS}
   echo $GATEWAY_URL
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   In a separate terminal, port-forward the gateway.
   ```sh
   kubectl port-forward -n {{< reuse "agw-docs/snippets/namespace.md" >}} svc/agentgateway-proxy 8080:80
   ```

   Then, set the gateway address.
   ```sh
   export GATEWAY_URL=http://localhost:8080
   ```
   {{% /tab %}}
   {{< /tabs >}}

2. Register a confidential OIDC client with your identity provider. Allow the authorization code grant, and register `${GATEWAY_URL}/oauth/callback` as the redirect URI. Then, save the issuer URL, client ID, and client secret in environment variables. Your browser, the controller, and the gateway proxy must all be able to reach the identity provider at the issuer URL.
   <!-- To add an identity provider, add a tab that ends by exporting OIDC_ISSUER, OIDC_CLIENT_ID, and OIDC_CLIENT_SECRET. -->
   {{< tabs >}}
   {{% tab name="Keycloak" %}}
   1. Install Keycloak in your cluster, as described in steps 1-5 of [Install Keycloak]({{< link-hextra path="/documentation/security/extauth/jwt/setup/#install" >}}). These steps set the `KEYCLOAK_URL` and `KEYCLOAK_TOKEN` environment variables.
   2. Create a user to log in with. The following example creates `user1` with the password `password`.
      ```sh
      curl --fail --silent --show-error \
        -H "Authorization: Bearer ${KEYCLOAK_TOKEN}" \
        -H "Content-Type: application/json" \
        -d '{"username":"user1","email":"user1@example.com","firstName":"Alice","lastName":"Doe","enabled":true,"emailVerified":true,"credentials":[{"type":"password","value":"password","temporary":false}]}' \
        "${KEYCLOAK_URL}/admin/realms/master/users"
      ```
      If the user already exists, the command returns a `409` error, and you can continue to the next step.
   3. Create a confidential client for agentgateway with the redirect URI of the gateway.
      ```sh
      curl --fail --silent --show-error \
        -H "Authorization: Bearer ${KEYCLOAK_TOKEN}" \
        -H "Content-Type: application/json" \
        -d "$(jq -n --arg redirect "${GATEWAY_URL}/oauth/callback" '{
          clientId: "agentgateway-oidc",
          protocol: "openid-connect",
          publicClient: false,
          standardFlowEnabled: true,
          redirectUris: [$redirect]
        }')" \
        "${KEYCLOAK_URL}/admin/realms/master/clients"
      ```
   4. Save the issuer URL, client ID, and client secret.
      ```sh
      export OIDC_ISSUER=${KEYCLOAK_URL}/realms/master
      export OIDC_CLIENT_ID=agentgateway-oidc
      KEYCLOAK_CLIENT_UUID=$(curl --fail --silent --show-error \
        -H "Authorization: Bearer ${KEYCLOAK_TOKEN}" \
        "${KEYCLOAK_URL}/admin/realms/master/clients?clientId=${OIDC_CLIENT_ID}" \
        | jq -r '.[0].id')
      export OIDC_CLIENT_SECRET=$(curl --fail --silent --show-error \
        -H "Authorization: Bearer ${KEYCLOAK_TOKEN}" \
        "${KEYCLOAK_URL}/admin/realms/master/clients/${KEYCLOAK_CLIENT_UUID}/client-secret" \
        | jq -r .value)
      echo $OIDC_ISSUER $OIDC_CLIENT_ID
      ```
   {{% /tab %}}
   {{% tab name="Other OIDC provider" %}}
   1. In your identity provider, create a web app client, also called a confidential client. The client must use the authorization code grant and authenticate with a client secret.
   2. Add `${GATEWAY_URL}/oauth/callback` to the allowed redirect URIs of the client.
      ```sh
      echo ${GATEWAY_URL}/oauth/callback
      ```
   3. Save the issuer URL, client ID, and client secret. The issuer URL must match the `issuer` value in the provider's `/.well-known/openid-configuration` document exactly, including any trailing slash.
      ```sh
      export OIDC_ISSUER=<issuer-url>
      export OIDC_CLIENT_ID=<client-id>
      export OIDC_CLIENT_SECRET=<client-secret>
      ```
   {{% /tab %}}
   {{< /tabs >}}

3. Store the client secret in a Kubernetes Secret, in the same namespace as the {{< reuse "agw-docs/snippets/policy.md" >}} that you create in a later step. The policy reads the `clientSecret` key by default.
   ```sh
   kubectl create secret generic oidc-client -n httpbin \
     --from-literal=clientSecret="${OIDC_CLIENT_SECRET}"
   ```

4. Create an HTTPRoute to the httpbin app. The route has no hostname, so that your browser can reach httpbin at the gateway address. The redirect URI path, `/oauth/callback`, must route to the same HTTPRoute, so that the policy can handle the callback.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: httpbin-oidc
     namespace: httpbin
   spec:
     parentRefs:
     - name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - backendRefs:
       - name: httpbin
         port: 8000
   EOF
   ```

5. Create an {{< reuse "agw-docs/snippets/policy.md" >}} that applies OIDC browser authentication to the HTTPRoute.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: oidc
     namespace: httpbin
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: httpbin-oidc
     traffic:
       oidc:
         provider:
           issuer: ${OIDC_ISSUER}
         client:
           id: ${OIDC_CLIENT_ID}
           secretRef:
             name: oidc-client
         redirectURI: ${GATEWAY_URL}/oauth/callback
         scopes:
         - profile
         - email
   EOF
   ```

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Field | Description |
   |-------|-------------|
   | `provider.issuer` | The issuer URL of your identity provider. When you set only the issuer, the controller fetches the provider's endpoints and signing keys from the `<issuer>/.well-known/openid-configuration` discovery document, and refreshes them periodically. The issuer must match the `iss` claim of the ID tokens that the provider issues. To set the endpoints yourself, see [Use explicit provider endpoints](#explicit-endpoints). |
   | `client.id` | The client ID that you registered with your identity provider. |
   | `client.secretRef` | The Secret that stores the client secret. The Secret must be in the same namespace as the policy. The policy reads the `clientSecret` key, unless you set `client.secretRef.key`. If the Secret is missing, requests to the route fail with a `500` response. |
   | `redirectURI` | The absolute callback URL that the identity provider redirects the browser to after login. The URL must have a path other than `/`, and no query string. The path must route to a target that this policy applies to. The gateway handles the callback and does not forward the callback request to your backend. |
   | `scopes` | More OAuth 2.0 scopes to request, up to 64. The gateway always requests the `openid` scope. Add `offline_access` when your identity provider requires that scope to issue refresh tokens. |

6. Check that the policy is accepted. The `Accepted` condition has the `Valid` reason. If the reason is `PartiallyValid`, the condition message describes the problem. For more information, see [Troubleshoot OIDC browser authentication](#troubleshoot).
   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin \
     -o jsonpath='{.status.ancestors[0].conditions[?(@.type=="Accepted")]}' | jq
   ```

   Example output:
   ```json
   {
     "lastTransitionTime": "2026-12-10T14:47:31Z",
     "message": "Policy accepted",
     "observedGeneration": 1,
     "reason": "Valid",
     "status": "True",
     "type": "Accepted"
   }
   ```

## Verify OIDC browser authentication {#verify}

Send requests without a session to see how the gateway answers navigations and script requests, and then log in through your browser.

1. Send a request to the httpbin app without a session. A request without a `Sec-Fetch-Mode` header, such as a `curl` request, counts as a browser navigation. The gateway redirects the request to the authorization endpoint of your identity provider.
   ```sh
   curl -i "${GATEWAY_URL}/headers"
   ```

   Example output: The redirect includes your client ID, the redirect URI, the requested scopes, and a PKCE code challenge.
   ```
   HTTP/1.1 302 Found
   location: http://172.18.0.11:8080/realms/master/protocol/openid-connect/auth?response_type=code&client_id=agentgateway-oidc&redirect_uri=http%3A%2F%2F172.18.0.7%2Foauth%2Fcallback&scope=openid+profile+email&state=...&nonce=...&code_challenge=...&code_challenge_method=S256
   set-cookie: agw_oidc_t_...; HttpOnly; SameSite=Lax; Path=/; Max-Age=300
   ```

2. Repeat the request with the `Sec-Fetch-Mode: cors` header, which browsers send for `fetch()` calls. Script requests without a session get a `401` response instead of a redirect.
   ```sh
   curl -i "${GATEWAY_URL}/headers" -H "Sec-Fetch-Mode: cors"
   ```

   Example output:
   ```
   HTTP/1.1 401 Unauthorized
   content-type: text/plain
   ...
   authentication failed
   ```

3. In your browser, open the httpbin app.
   ```sh
   open ${GATEWAY_URL}/headers
   ```

4. Log in to your identity provider. For the Keycloak example, enter `user1` as the username and `password` as the password. After login, the gateway sets the session cookie and redirects your browser to the page that you first requested. The httpbin response lists the request headers that the app received. The list has no `Cookie` header, because the gateway removes its session cookies before it forwards the request.

5. Check the gateway proxy logs. The request log includes the `jwt.sub` claim and the user's email address from the ID token.
   ```sh
   kubectl logs -n {{< reuse "agw-docs/snippets/namespace.md" >}} deploy/agentgateway-proxy --tail=5 | grep jwt.sub
   ```

   Example output:
   ```
   info	request gateway=agentgateway-system/agentgateway-proxy listener=http route=httpbin/httpbin-oidc ... http.path=/headers http.status=200 jwt.sub=83aa6ac1-169d-478d-b45d-f1ccb858e572 ... agentgateway.user="user1@example.com"
   ```

## Custom login page and logout {#custom-login-page-and-logout}

By default, a browser navigation without a session goes straight to the identity provider. Use `login` to show your app's sign-in page first, and `logout` to add a sign-out endpoint that clears the gateway session. You can set either block on its own.

1. Update the {{< reuse "agw-docs/snippets/policy.md" >}} with `login` and `logout` settings.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: oidc
     namespace: httpbin
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: httpbin-oidc
     traffic:
       oidc:
         provider:
           issuer: ${OIDC_ISSUER}
         client:
           id: ${OIDC_CLIENT_ID}
           secretRef:
             name: oidc-client
         redirectURI: ${GATEWAY_URL}/oauth/callback
         login:
           path: /auth/login
           redirect: /login
         logout:
           path: /auth/logout
   EOF
   ```

   | Field | Description |
   |-------|-------------|
   | `login.path` | The endpoint that starts the login flow. The gateway handles the endpoint and does not forward it to your backend. Requests can include a `returnTo` query parameter with a local path to open after login. A missing or unsafe `returnTo` value defaults to `/`. The path must start with `/`, have no query string, and differ from `logout.path` and the `redirectURI` path. |
   | `login.redirect` | Your app's sign-in page. The gateway redirects browser navigations without a session to this page, and adds a `returnTo` query parameter with the original path and query. Script requests get a `401` response with a `Location` header that is set to this page. Serve the page and its assets on a route that the OIDC policy does not apply to, such as a separate HTTPRoute. This setting does not make the page public. Omit the field to send browsers to the identity provider directly. |
   | `logout.path` | The endpoint that clears the gateway session cookies. The endpoint accepts only `POST` requests with an `Origin` header that matches the origin of the `redirectURI`. Other methods get a `405` response, and requests with a missing or different `Origin` get a `403` response. Logout does not sign the user out of the identity provider and does not revoke tokens. |
   | `logout.redirect` | The local page for the `303` redirect after logout. Defaults to `login.redirect` when set, or to `/`. Make this page public. Otherwise, the next request starts a new login. The identity provider session is still active, so the user might be signed back in without a prompt. |

2. On your sign-in page, link to the `login.path` endpoint, and keep the `returnTo` query parameter. For example, the page `/login?returnTo=%2Fheaders` uses `/auth/login?returnTo=%2Fheaders` as its sign-in link.

3. Add a sign-out control that sends a same-origin `POST` request to the `logout.path` endpoint, such as the following HTML form.
   ```html
   <form method="post" action="/auth/logout">
     <button type="submit">Sign out</button>
   </form>
   ```

## Bearer tokens for API clients {#bearer-id-tokens}

By default, an OIDC policy accepts only the browser session that its login flow creates. Set the `credentials` field to let non-browser clients, such as a CLI or a script, call the same routes. The value to pick depends on where your API clients get their credentials.

| Value | Behavior |
|-------|----------|
| `Session` | Default. The policy accepts only browser sessions. The policy ignores the `Authorization` header. |
| `SessionOrBearer` | The policy also accepts a bearer JWT from its own identity provider in the `Authorization: Bearer <token>` header. An invalid bearer token gets a `401 Unauthorized` response. |
| `Permissive` | Like `SessionOrBearer`, but requests that the OIDC policy cannot authenticate continue to the next policies, unless they are browser navigations. Use this value when API clients authenticate with another policy, such as JWT or API key authentication. |

### Accept bearer JWTs from the OIDC provider {#accept-id-tokens}

Use `SessionOrBearer` when your API clients can get a JWT from the same identity provider and client as your browser users. The policy accepts any token that the issuer signed and whose `aud` claim includes the client ID. The JWT can be an ID token or an access token.

1. Update the {{< reuse "agw-docs/snippets/policy.md" >}} to set `credentials: SessionOrBearer`. Optionally, add an `authorization` rule that narrows which bearer tokens the policy accepts. The following rule requires the `azp` claim to match the OIDC client, and lets the request through when the token has no `azp` claim.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: oidc
     namespace: httpbin
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: httpbin-oidc
     traffic:
       oidc:
         provider:
           issuer: ${OIDC_ISSUER}
         client:
           id: ${OIDC_CLIENT_ID}
           secretRef:
             name: oidc-client
         redirectURI: ${GATEWAY_URL}/oauth/callback
         credentials: SessionOrBearer
       authorization:
         action: Allow
         policy:
           matchExpressions:
           - 'default(jwt.azp, "${OIDC_CLIENT_ID}") == "${OIDC_CLIENT_ID}"'
   EOF
   ```

2. Save a JWT from your identity provider in the `TOKEN` environment variable, and send a request with the token in the `Authorization` header. The policy checks the token signature and expiry. The `iss` claim must match the issuer, and the `aud` claim must include the client ID.
   ```sh
   curl -i "${GATEWAY_URL}/headers" -H "Authorization: Bearer ${TOKEN}"
   ```

The policy handles each request according to its `Authorization` header.

| Request | Behavior |
|---------|----------|
| Valid token | The request is authenticated without the browser login flow. The token claims are available as `jwt` in authorization rules and access logs, as they are for a browser session. The gateway removes the `Authorization` header before it forwards the request. |
| Invalid token | The request gets a `401 Unauthorized` response, even if it also has a valid session cookie. The gateway does not redirect the request to log in. |
| No `Authorization` header | The request uses the browser session flow. |
| Any request to the `login.path` endpoint | The policy ignores the `Authorization` header. |

### Pass API clients to other authentication policies {#permissive-credentials}

Use `Permissive` when browsers log in with OIDC, but API clients use other credentials, such as tokens from another issuer or API keys. In `Permissive` mode, the OIDC policy handles requests as follows.

- A browser session or a valid bearer JWT authenticates the request, as with `SessionOrBearer`.
- An invalid or unrecognized bearer token is not rejected. The policy leaves the `Authorization` header in place for a later policy to validate.
- A browser navigation without a session starts the login flow. A request is a navigation when its `Sec-Fetch-Mode` header is `navigate`. If the request has no `Sec-Fetch-Mode` header, the `Accept` header decides: a request that accepts `text/html` is a navigation.
- Any other request without a session continues to the next policies unauthenticated. The OIDC policy does not send a `401` response, so `curl` requests without an `Accept: text/html` header are not redirected to log in.

The `Permissive` value does not reject unauthenticated requests by itself. Always pair the value with an `authorization` rule or another policy that rejects requests without credentials. Otherwise, a request without credentials reaches your backend. In the following example, the `authorization` rule returns a `403 Forbidden` response for every request that no authentication policy authenticated. To authenticate API clients, add another authentication policy, such as [JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/setup/" >}}) with the `Optional` mode, to the same {{< reuse "agw-docs/snippets/policy.md" >}}.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: oidc
  namespace: httpbin
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: httpbin-oidc
  traffic:
    oidc:
      provider:
        issuer: ${OIDC_ISSUER}
      client:
        id: ${OIDC_CLIENT_ID}
        secretRef:
          name: oidc-client
      redirectURI: ${GATEWAY_URL}/oauth/callback
      credentials: Permissive
    authorization:
      action: Allow
      policy:
        matchExpressions:
        - has(jwt.sub)
EOF
```

## Use explicit provider endpoints {#explicit-endpoints}

By default, the controller reads the provider's endpoints and signing keys from the issuer's discovery document. Set the endpoints yourself in the following cases:

- Your identity provider has no discovery document.
- The controller cannot reach the issuer URL.
- The gateway proxy must call the token endpoint at an in-cluster address.

The browser still uses the authorization endpoint, so your users' browsers must be able to reach the authorization endpoint.

The following example keeps the public issuer and authorization endpoint of the Keycloak instance, but calls the token endpoint and fetches the signing keys through the in-cluster `keycloak` Service.

```yaml
kubectl apply -f- <<EOF
apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
kind: {{< reuse "agw-docs/snippets/policy.md" >}}
metadata:
  name: oidc
  namespace: httpbin
spec:
  targetRefs:
  - group: gateway.networking.k8s.io
    kind: HTTPRoute
    name: httpbin-oidc
  traffic:
    oidc:
      provider:
        issuer: ${OIDC_ISSUER}
        authorizationEndpoint: ${OIDC_ISSUER}/protocol/openid-connect/auth
        tokenEndpoint: http://keycloak.keycloak.svc.cluster.local:8080/realms/master/protocol/openid-connect/token
        jwks:
          remote:
            jwksPath: /realms/master/protocol/openid-connect/certs
            backendRef:
              group: ""
              kind: Service
              name: keycloak
              namespace: keycloak
              port: 8080
      client:
        id: ${OIDC_CLIENT_ID}
        secretRef:
          name: oidc-client
      redirectURI: ${GATEWAY_URL}/oauth/callback
EOF
```

| Field | Description |
|-------|-------------|
| `provider.issuer` | The issuer URL. In explicit mode, the controller does not fetch the discovery document, but the gateway still requires the `iss` claim of the ID token to match this value. A mismatch makes the callback request fail with a `500` response. |
| `provider.authorizationEndpoint` | The URL that the gateway redirects browsers to for login. Set this field, `tokenEndpoint`, and `jwks` together, or omit all three to use discovery. |
| `provider.tokenEndpoint` | The URL that the gateway proxy calls to exchange the authorization code and refresh tokens. |
| `provider.jwks` | The signing keys that validate ID tokens, as a `remote` source or an `inline` key set. For the `remote` fields, see [JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/setup/" >}}). |
| `client.method` | The client authentication method at the token endpoint, `ClientSecretBasic` or `ClientSecretPost`. In explicit mode, the default is `ClientSecretBasic`. In discovery mode, the default comes from the methods that the provider supports. |

## Authenticate with a private key {#private-key-jwt}

Some identity providers register a public key for the client instead of a client secret. The gateway then signs a short-lived JWT with the matching private key and sends the JWT to the token endpoint. This method is called `private_key_jwt`.

1. Create a private key, and register the matching public key or certificate with your identity provider.
   ```sh
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out oidc-client-key.pem
   openssl pkey -in oidc-client-key.pem -pubout -out oidc-client-key.pub
   ```

2. Store the private key in a Secret, under the `signingKey` key.
   ```sh
   kubectl create secret generic oidc-client-key -n httpbin \
     --from-file=signingKey=oidc-client-key.pem
   ```

3. In the {{< reuse "agw-docs/snippets/policy.md" >}}, replace `client.secretRef` with `client.privateKeyJwt`. You must set exactly one of the two fields. Do not set `client.method` with `privateKeyJwt`.
   ```yaml
   client:
     id: ${OIDC_CLIENT_ID}
     privateKeyJwt:
       signingKeyRef:
         name: oidc-client-key
       alg: RS256
   ```

## Protect every route on a Gateway {#gateway}

To require login for all traffic through a Gateway, target the Gateway and set the `PreRouting` phase. The policy then runs before route selection, so the gateway also redirects requests that match no route. The `PreRouting` phase is valid only for policies that target a Gateway or a ListenerSet.

1. Store the client secret in a Secret in the namespace of the Gateway.
   ```sh
   kubectl create secret generic oidc-client -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-literal=clientSecret="${OIDC_CLIENT_SECRET}"
   ```

2. Create an {{< reuse "agw-docs/snippets/policy.md" >}} that targets the Gateway in the `PreRouting` phase.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: oidc
     namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: Gateway
       name: agentgateway-proxy
     traffic:
       phase: PreRouting
       oidc:
         provider:
           issuer: ${OIDC_ISSUER}
         client:
           id: ${OIDC_CLIENT_ID}
           secretRef:
             name: oidc-client
         redirectURI: ${GATEWAY_URL}/oauth/callback
   EOF
   ```

## Manage the session cookie key {#cookie-key}

The gateway proxy encrypts session cookies with a key that all replicas share. For each Gateway, the controller generates a random key and stores the key in a Secret named `<gateway-name>-oidc-cookie-key` in the Gateway's namespace. The controller mounts the Secret into the gateway proxy pods as the `/var/run/secrets/agentgateway/oidc-cookie-key/key` file. The controller creates the Secret for every Gateway, even if no OIDC policy applies to the Gateway. The Gateway owns the Secret, so Kubernetes deletes the Secret when you delete the Gateway.

Because every replica of the gateway proxy reads the same key, any replica can decrypt a session that another replica created, and sessions survive proxy restarts. Review the following tasks to rotate the key or to use your own key.

* **Rotate the managed key**: Delete the Secret. The controller creates a Secret with a new key and restarts the gateway proxy pods. All existing sessions become invalid, so every user must log in again.
  ```sh
  kubectl delete secret agentgateway-proxy-oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}}
  ```
* **Use your own key**: Set the `OIDC_COOKIE_SECRET` environment variable in an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource, and reference the resource from your Gateway. The value must be 64 hexadecimal characters, such as the output of `openssl rand -hex 32`. If the value is not valid, new gateway proxy pods fail to start with an `invalid OIDC session cookie key OIDC_COOKIE_SECRET` error, and the existing pods keep running. When you set the variable yourself, the controller does not mount the managed Secret.
  1. Create a Secret with your key.
     ```sh
     kubectl create secret generic my-oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
       --from-literal=key=$(openssl rand -hex 32)
     ```
  2. Create an {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource that sets the environment variable from the Secret.
     ```yaml
     kubectl apply -f- <<EOF
     apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
     kind: {{< reuse "agw-docs/snippets/gatewayparameters.md" >}}
     metadata:
       name: oidc-cookie-key
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     spec:
       env:
       - name: OIDC_COOKIE_SECRET
         valueFrom:
           secretKeyRef:
             name: my-oidc-cookie-key
             key: key
     EOF
     ```
  3. Reference the {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} resource from the Gateway.
     ```sh
     kubectl patch gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} --type=merge \
       -p '{"spec":{"infrastructure":{"parametersRef":{"group":"{{< reuse "agw-docs/snippets/group.md" >}}","kind":"{{< reuse "agw-docs/snippets/gatewayparameters.md" >}}","name":"oidc-cookie-key"}}}}'
     ```
  4. When you change the key in your Secret, restart the gateway proxy pods. The pods do not restart automatically for a change to your own Secret.
     ```sh
     kubectl rollout restart deploy/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}}
     ```

When you run more than one replica, each replica refreshes expired ID tokens on its own. One replica combines concurrent refreshes for the same session into one refresh request, but different replicas can send concurrent refresh requests with the same refresh token. Configure a refresh token reuse grace period in your identity provider, so that the provider accepts these concurrent refresh requests.

## Troubleshoot OIDC browser authentication {#troubleshoot}

When the controller cannot build a working OIDC configuration, the policy fails closed. Every request to the route gets a `500` response, and no request reaches your backend. The policy status reports the problem.

1. Check the `Accepted` condition of the policy. A `PartiallyValid` reason means that the policy is attached, but the OIDC configuration is incomplete.
   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin \
     -o jsonpath='{.status.ancestors[0].conditions[?(@.type=="Accepted")].message}'
   ```

   The following table lists common messages and how to fix them.

   | Message | Cause and fix |
   |---------|---------------|
   | `secret httpbin/oidc-client not found` | The client Secret does not exist in the policy's namespace. Create the Secret. |
   | `oidc client secret oidc-client found, but doesn't contain "clientSecret" key` | The Secret has a different key. Rename the key, or set `client.secretRef.key`. |
   | `oidc discovery issuer mismatch: expected "...", got "..."` | The `issuer` value differs from the issuer in the discovery document, often by a trailing slash. Copy the issuer from the discovery document exactly. |
   | `oidc discovery document for "...": jwks keyset for ".../.well-known/openid-configuration" isn't available (not yet fetched or fetch failed)` | The controller cannot fetch the discovery document. Check that the controller can reach the issuer URL, or [set the endpoints explicitly](#explicit-endpoints). |

2. If the policy is accepted with the `Valid` reason but login fails, check the gateway proxy logs for `oidc failure` errors and `http::oidc` warnings. For example, `invalid id token: ... InvalidIssuer` on the callback request means that the `iss` claim of the ID token does not match `provider.issuer`.
   ```sh
   kubectl logs -n {{< reuse "agw-docs/snippets/namespace.md" >}} deploy/agentgateway-proxy | grep -E 'oidc failure|http::oidc'
   ```

## Other fields {#fields}

The following table describes optional fields that the examples in this guide do not set. For all fields of the `oidc` section, see the [API reference]({{< link-hextra path="/reference/api/#oidc" >}}).

| Field | Description |
|-------|-------------|
| `authorizationParams` | Extra query parameters to add to the authorization request, such as `prompt: consent`, or `access_type: offline` to get refresh tokens from Google. Up to 16 parameters. You cannot set a parameter that the gateway sets itself: `response_type`, `client_id`, `redirect_uri`, `scope`, `state`, `nonce`, `code_challenge`, or `code_challenge_method`. Set scopes in the `scopes` field instead. |
| `client.privateKeyJwt` | Authenticates the gateway to the token endpoint with a signed JWT instead of a client secret. For more information, see [Authenticate with a private key](#private-key-jwt). |
| `sessionTTL` | The lifetime of the browser session, as a duration such as `12h`. Must be at least `1m`. Defaults to 7 days. The session never outlives the `exp` claim of the ID token. |

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin
kubectl delete httproute httpbin-oidc -n httpbin
kubectl delete secret oidc-client -n httpbin
```

If you created the Gateway policy in [Protect every route on a Gateway](#gateway), also delete that policy and its Secret.

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret oidc-client -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```

If you created a signing key in [Authenticate with a private key](#private-key-jwt), delete its Secret.

```sh
kubectl delete secret oidc-client-key -n httpbin
```

If you set your own key in [Manage the session cookie key](#cookie-key), remove the reference from the Gateway, and then delete the key resources.

```sh
kubectl patch gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} --type=json \
  -p '[{"op":"remove","path":"/spec/infrastructure/parametersRef"}]'
kubectl delete {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret my-oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
