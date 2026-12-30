Use OpenID Connect (OIDC) to sign users in to browser apps behind your gateway. Configure `traffic.oidc` on an {{< reuse "agw-docs/snippets/policy.md" >}} to protect a route without a separate login proxy. You can also [accept bearer tokens](#bearer-id-tokens) from API clients on the same route.

## About OIDC browser authentication

{{< reuse "agw-docs/pages/security/oidc-about.md" >}}

The controller [manages the cookie encryption key](#cookie-key) for all replicas of a Gateway.

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Set up OIDC browser authentication {#setup}

Install curl and jq. Choose Keycloak or your own identity provider.

Use HTTP and the sample credentials only in an isolated test environment. Use HTTPS for production.

1. Save the gateway address that your browser can reach. You use this address to register the callback URL.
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

2. Register a confidential client that supports the authorization code grant.
   <!-- To add an identity provider, add a tab that ends by exporting OIDC_ISSUER, OIDC_CLIENT_ID, and OIDC_CLIENT_SECRET. -->
   {{< tabs >}}
   {{% tab name="Keycloak" %}}
   1. Follow steps 1–3 of [Install Keycloak]({{< link-hextra path="/documentation/security/extauth/jwt/setup/#install" >}}). If Keycloak has a load balancer address, complete steps 4–5 there to set `KEYCLOAK_URL` and `KEYCLOAK_TOKEN`.

      For a local cluster without a load balancer, forward Keycloak in a separate terminal. Keep both port-forwards running.
      ```sh
      kubectl port-forward -n keycloak svc/keycloak 18080:8080
      ```

      In your original terminal, set the URL and run step 5 of [Install Keycloak]({{< link-hextra path="/documentation/security/extauth/jwt/setup/#install" >}}) to get the admin token.
      ```sh
      export KEYCLOAK_URL=http://localhost:18080
      ```

      If a Keycloak command returns `401`, repeat step 5 to refresh the admin token.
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

3. Store the client secret in the policy namespace. The default key is `clientSecret`.
   ```sh
   kubectl create secret generic oidc-client -n httpbin \
     --from-literal=clientSecret="${OIDC_CLIENT_SECRET}"
   ```

4. Route requests to httpbin. This HTTPRoute matches both the app and the `/oauth/callback` path so the same policy handles login and the callback.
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

5. Apply the OIDC policy to the HTTPRoute. Choose how the gateway connects to your provider.

   {{< tabs >}}
   {{% tab name="Issuer discovery" %}}
   Use discovery when the browser, controller, and gateway proxy can all reach the issuer URL. If you forwarded Keycloak to localhost, use the **Local Keycloak** tab instead.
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

   {{% /tab %}}
   {{% tab name="Local Keycloak" %}}
   The controller and proxy cannot reach your local port-forward. Keep the local issuer and authorization URL. Use the in-cluster Service for token exchange and signing keys. For details, see [Explicit provider endpoints](#explicit-endpoints).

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
         scopes:
         - profile
         - email
   EOF
   ```
   {{% /tab %}}
   {{< /tabs >}}

   {{< reuse "agw-docs/snippets/review-table.md" >}}

   | Field | Description |
   |-------|-------------|
   | `provider.issuer` | Must match the ID token’s `iss` claim. With discovery, the controller periodically fetches provider metadata and signing keys. |
   | `client.id` | The client ID that you registered with your identity provider. |
   | `client.secretRef` | References the Secret in the policy namespace. Set `client.secretRef.key` if the key differs from `clientSecret`. |
   | `redirectURI` | The registered callback URL. Use a path other than `/` and omit the query string. The gateway handles the callback without forwarding it to httpbin. |
   | `scopes` | Up to 64 additional scopes. The gateway always requests `openid`. |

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

Check how the gateway handles requests without a session. Then sign in and inspect the headers that reach httpbin.

1. Send a request without a session. By default, the gateway treats curl as a browser navigation.
   ```sh
   curl -i "${GATEWAY_URL}/headers"
   ```

   Example output: The redirect includes your client ID, the redirect URI, the requested scopes, and a PKCE code challenge.
   ```
   HTTP/1.1 302 Found
   location: http://172.18.0.11:8080/realms/master/protocol/openid-connect/auth?response_type=code&client_id=agentgateway-oidc&redirect_uri=http%3A%2F%2F172.18.0.7%2Foauth%2Fcallback&scope=openid+profile+email&state=...&nonce=...&code_challenge=...&code_challenge_method=S256
   set-cookie: agw_oidc_t_...; HttpOnly; SameSite=Lax; Path=/; Max-Age=300
   ```

2. Simulate a browser fetch request. Expect a `401` response.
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

3. Open the following URL in a browser.
   ```sh
   echo "${GATEWAY_URL}/headers"
   ```

4. Sign in. For Keycloak, use `user1` and `password`. The browser returns to `/headers`. Check that the headers httpbin received exclude the gateway session cookies.

5. Look for the subject (`jwt.sub`) in the gateway logs. The Keycloak example also shows the user’s email address.
   ```sh
   kubectl logs -n {{< reuse "agw-docs/snippets/namespace.md" >}} deploy/agentgateway-proxy --tail=5 | grep jwt.sub
   ```

   Example output:
   ```
   info	request gateway=agentgateway-system/agentgateway-proxy listener=http route=httpbin/httpbin-oidc ... http.path=/headers http.status=200 jwt.sub=83aa6ac1-169d-478d-b45d-f1ccb858e572 ... agentgateway.user="user1@example.com"
   ```

## Custom login page and logout {#custom-login-page-and-logout}

To show your own sign-in page, serve `/login` and its assets on a separate public route. The sample httpbin app does not provide this page. You can configure logout independently.

1. Add the login and logout paths to your existing policy.
   ```sh
   kubectl patch {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin --type=merge -p '
   spec:
     traffic:
       oidc:
         login:
           path: /auth/login
           redirect: /login
         logout:
           path: /auth/logout'
   ```

   | Field | Description |
   |-------|-------------|
   | `login.path` | Starts login. Use a local path without a query string. Keep the login, logout, and callback paths distinct. |
   | `login.redirect` | Public sign-in page. The gateway appends the original path and query as `returnTo`. Omit this field to go directly to the provider. |
   | `logout.path` | Clears the gateway cookies. Only a `POST` from the callback origin succeeds. Other methods return `405`. An absent or mismatched `Origin` returns `403`. |
   | `logout.redirect` | Destination for the `303` redirect. Defaults to `login.redirect` or, if unset, `/`. Choose a public page to avoid starting login again. |

2. Link to `login.path` from your sign-in page. Preserve the `returnTo` parameter, for example, `/auth/login?returnTo=%2Fheaders`. Missing or unsafe values default to `/`.

3. Add a sign-out form. Logout ends only the gateway session. The provider can sign the user back in without a prompt.
   ```html
   <form method="post" action="/auth/logout">
     <button type="submit">Sign out</button>
   </form>
   ```

## Bearer tokens for API clients {#bearer-id-tokens}

Set `credentials` to control how API clients access the same routes as browser users.

| Value | Behavior |
|-------|----------|
| `Session` | Default. The policy accepts only browser sessions. The policy ignores the `Authorization` header. |
| `SessionOrBearer` | The policy also accepts a bearer JWT from its own identity provider in the `Authorization: Bearer <token>` header. An invalid bearer token gets a `401 Unauthorized` response. |
| `Permissive` | Lets other policies authenticate API clients. Add a rule to deny unauthenticated requests. |

### Accept bearer JWTs from the OIDC provider {#accept-id-tokens}

Use `SessionOrBearer` for ID tokens or JWT access tokens from the same provider. The gateway checks the signature, expiry, issuer, and audience. The `aud` claim must include the OIDC client ID.

1. Enable bearer tokens on the existing policy.
   ```sh
   kubectl patch {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin --type=merge \
     -p '{"spec":{"traffic":{"oidc":{"credentials":"SessionOrBearer"}}}}'
   ```

2. Save a JWT from your provider in `TOKEN` and send the request.
   ```sh
   curl -i "${GATEWAY_URL}/headers" -H "Authorization: Bearer ${TOKEN}"
   ```

To restrict access further, add an authorization rule. For example, check the authorized party (`azp`) if your provider includes that claim.

| Request | Behavior |
|---------|----------|
| Valid token | The gateway exposes the claims as `jwt` for authorization and logging. It removes the `Authorization` header before forwarding the request. |
| Invalid token | The request gets a `401 Unauthorized` response, even if it also has a valid session cookie. The gateway does not redirect the request to log in. |
| No `Authorization` header | The request uses the browser session flow. |
| Any request to the `login.path` endpoint | The policy ignores the `Authorization` header. |

### Pass API clients to other authentication policies {#permissive-credentials}

Use `Permissive` when browsers use OIDC and API clients use a different issuer or API key. A valid session or bearer JWT still authenticates the request. The gateway leaves unrecognized bearer tokens in place for later policies.

> [!WARNING]
> Without a separate authorization check, unauthenticated API requests can reach your backend. Only [browser navigations](#navigation-and-fetch-requests) trigger login.

This example requires a JWT subject. Requests without one get a `403 Forbidden` response. To accept tokens from another issuer, also configure [JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/setup/" >}}) in `Optional` mode.

The patch changes the authorization rule on the sample policy.

```sh
kubectl patch {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin --type=merge -p '
spec:
  traffic:
    oidc:
      credentials: Permissive
    authorization:
      action: Allow
      policy:
        matchExpressions:
        - has(jwt.sub)'
```

## Explicit provider endpoints {#explicit-endpoints}

Use explicit endpoints when your provider lacks a discovery document or the controller cannot reach the issuer. Configure all three fields together, as in the **Local Keycloak** tab in [Set up OIDC browser authentication](#setup).

| Field | Description |
|-------|-------------|
| `provider.issuer` | Must still match the ID token’s `iss` claim. A mismatch causes a `500` response on the callback. |
| `provider.authorizationEndpoint` | Login URL that the browser can reach. |
| `provider.tokenEndpoint` | The URL that the gateway proxy calls to exchange the authorization code and refresh tokens. |
| `provider.jwks` | The signing keys that validate ID tokens, as a `remote` source or an `inline` key set. For the `remote` fields, see [JWT authentication]({{< link-hextra path="/documentation/security/extauth/jwt/setup/" >}}). |
| `client.method` | For client secrets, use `ClientSecretBasic` or `ClientSecretPost`. Explicit endpoints default to `ClientSecretBasic`. Discovery uses the provider’s supported methods. |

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

3. Switch the client to `privateKeyJwt`. Remove the secret reference and the client secret authentication method in the same patch.
   ```sh
   kubectl patch {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin --type=merge -p '
   spec:
     traffic:
       oidc:
         client:
           secretRef: null
           method: null
           privateKeyJwt:
             signingKeyRef:
               name: oidc-client-key
             alg: RS256'
   ```

## Protect every route on a Gateway {#gateway}

Use this policy instead of the route policy. The `PreRouting` phase runs before route selection, even for requests that match no route. Only Gateway and ListenerSet targets support this phase.

1. Store the client secret in the Gateway namespace. This example assumes your provider still accepts client secrets.
   ```sh
   kubectl create secret generic oidc-client -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     --from-literal=clientSecret="${OIDC_CLIENT_SECRET}"
   ```

2. Apply the Gateway policy. This example uses discovery. For local Keycloak, copy the entire `provider` block from the [Local Keycloak example](#setup).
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

3. Check that the Gateway policy reports `Accepted` with reason `Valid`. Then remove the sample route policy so that users do not have to sign in twice.
   ```sh
   kubectl get {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
     -o jsonpath='{.status.ancestors[0].conditions[?(@.type=="Accepted")]}' | jq
   ```

   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin --ignore-not-found
   ```

## Manage the session cookie key {#cookie-key}

The controller creates a Secret named `<gateway-name>-oidc-cookie-key` in the Gateway namespace. All proxy replicas share the key, so sessions survive restarts. Kubernetes deletes the Secret with the Gateway.

* **Rotate the managed key**. Delete the Secret. The controller creates a Secret with a new key and restarts the gateway proxy pods. All existing sessions become invalid, so every user must log in again.
  ```sh
  kubectl delete secret agentgateway-proxy-oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}}
  ```
* **Use your own key**. Set `OIDC_COOKIE_SECRET` to 64 hexadecimal characters. An invalid value prevents new proxy pods from starting. The controller skips the managed key mount when you set this variable.

  The example assumes the Gateway has no existing `parametersRef`. If it has one, add the environment variable to that resource instead of replacing the reference.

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

Each replica combines concurrent refresh requests for the same session. Different replicas can still use the same refresh token at once. If your provider rotates refresh tokens, configure a reuse grace period.

## Troubleshoot OIDC browser authentication {#troubleshoot}

If the controller cannot resolve the provider or client Secret, the gateway returns `500` without forwarding requests to the backend.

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

For the complete list of fields, see the [API reference]({{< link-hextra path="/reference/api/#oidc" >}}).

| Field | Description |
|-------|-------------|
| `authorizationParams` | Up to 16 additional query parameters, such as `prompt: consent`. You cannot override OAuth or PKCE parameters that the gateway sets. Use `scopes` to request additional scopes. |
| `client.privateKeyJwt` | See [Authenticate with a private key](#private-key-jwt). |
| `sessionTTL` | [Session cookie lifetime](#session-cookies). Minimum `1m`, default 7 days. |

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}}

```sh
kubectl delete httproute httpbin-oidc -n httpbin
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n httpbin --ignore-not-found
kubectl delete secret oidc-client -n httpbin
```

If you used Keycloak, remove the test client and user that you created before you repeat the setup. Stop any port-forwards with Ctrl+C.

If you created the Gateway policy in [Protect every route on a Gateway](#gateway), also delete that policy and its Secret.

```sh
kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} oidc -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret oidc-client -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```

If you created a signing key in [Authenticate with a private key](#private-key-jwt), delete its Secret.

```sh
kubectl delete secret oidc-client-key -n httpbin
```

If you added a new Gateway reference in [Manage the session cookie key](#cookie-key), remove the reference from the Gateway, and then delete the key resources.

```sh
kubectl patch gateway agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} --type=json \
  -p '[{"op":"remove","path":"/spec/infrastructure/parametersRef"}]'
kubectl delete {{< reuse "agw-docs/snippets/gatewayparameters.md" >}} oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}}
kubectl delete secret my-oidc-cookie-key -n {{< reuse "agw-docs/snippets/namespace.md" >}}
```
