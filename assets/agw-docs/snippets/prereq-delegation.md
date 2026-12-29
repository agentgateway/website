1. Follow the [Get started guide]({{< link-hextra path="/documentation/quickstart/" >}}) to install agentgateway.

2. Follow the [Sample app guide]({{< link-hextra path="/documentation/install/sample-app/" >}}) to create the `agentgateway-proxy` Gateway with an HTTP listener.

3. Get the external address of the agentgateway proxy and save it in an environment variable.
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   export INGRESS_GW_ADDRESS=$(kubectl get svc -n {{< reuse "agw-docs/snippets/namespace.md" >}} agentgateway-proxy -o jsonpath="{.status.loadBalancer.ingress[0]['hostname','ip']}")
   echo $INGRESS_GW_ADDRESS
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   kubectl port-forward deployment/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 8080:80
   ```
   {{% /tab %}}
   {{< /tabs >}}

4. Create the namespaces for `team1` and `team2`.
   ```sh
   kubectl create namespace team1
   kubectl create namespace team2
   ```{{< version exclude-if="1.3.x,1.2.x,1.1.x,1.0.x" >}}

5. Allow the parent HTTPRoute to delegate to child HTTPRoutes in the `team1` and `team2` namespaces. A child HTTPRoute that omits the `parentRefs` field requires a ReferenceGrant in its own namespace when the parent is in a different namespace. Without the grant, the child is never attached to the parent, and requests along the delegated path return a 404 response. A child that names the parent in `parentRefs` does not need a grant.
   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1beta1
   kind: ReferenceGrant
   metadata:
     name: allow-delegation
     namespace: team1
   spec:
     from:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     to:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
   ---
   apiVersion: gateway.networking.k8s.io/v1beta1
   kind: ReferenceGrant
   metadata:
     name: allow-delegation
     namespace: team2
   spec:
     from:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     to:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
   EOF
   ```{{< /version >}}

6. Deploy the httpbin app into both namespaces. The httpbin app exposes endpoints such as `/anything/...`, `/headers`, and `/delay/N` that are useful for verifying routing and policy behavior.
   ```sh
   for ns in team1 team2; do
     kubectl apply -n "$ns" -f- <<EOF
   apiVersion: v1
   kind: ServiceAccount
   metadata:
     name: httpbin
   ---
   apiVersion: v1
   kind: Service
   metadata:
     name: httpbin
     labels:
       app: httpbin
       service: httpbin
   spec:
     ports:
     - name: http
       port: 8000
       targetPort: 8080
     selector:
       app: httpbin
   ---
   apiVersion: apps/v1
   kind: Deployment
   metadata:
     name: httpbin
   spec:
     replicas: 1
     selector:
       matchLabels:
         app: httpbin
         version: v1
     template:
       metadata:
         labels:
           app: httpbin
           version: v1
       spec:
         serviceAccountName: httpbin
         containers:
         - image: docker.io/mccutchen/go-httpbin:v2.17.0
           imagePullPolicy: IfNotPresent
           name: httpbin
           ports:
           - containerPort: 8080
   EOF
   done
   ```

7. Verify that the httpbin apps are up and running.
   ```sh
   kubectl get pods -n team1
   kubectl get pods -n team2
   ```

   Example output:
   ```
   NAME                       READY   STATUS    RESTARTS   AGE
   httpbin-6bc5b79755-xlvjf   3/3     Running   0          7s
   NAME                       READY   STATUS    RESTARTS   AGE
   httpbin-6bc5b79755-twxq9   3/3     Running   0          6s
   ```
