Set the route-level timeout with an HTTPRoute or {{< reuse "agw-docs/snippets/policy.md" >}}. To ensure that your apps are available even if they are temporarily unavailable, you can use timeouts alongside [Retries]({{< link-hextra path="/documentation/resiliency/retry/" >}}).

{{< reuse "agw-docs/snippets/agentgateway/prereq.md" >}}

## Set up timeouts {#timeouts}
   
Specify timeouts for a specific route.

1. Configure a timeout for specific routes by using the Kubernetes Gateway API-native configuration in an HTTPRoute or by using an {{< reuse "agw-docs/snippets/policy.md" >}}. 
   {{< tabs >}}
   {{% tab name="Option 1: HTTPRoute (Kubernetes GW API)" %}}

   1. Configure the HTTPRoute. In the following example, you set a timeout of 2 seconds for the `/delay` path of the httpbin app.

      ```yaml
      kubectl apply -f- <<EOF
      apiVersion: gateway.networking.k8s.io/v1
      kind: HTTPRoute
      metadata:
        name: httpbin-timeout
        namespace: httpbin
      spec:
        hostnames:
        - timeout.example
        parentRefs:
        - name: agentgateway-proxy
          namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
        rules:
        - matches:
          - path:
              type: PathPrefix
              value: /delay
          backendRefs:
          - name: httpbin
            port: 8000
            namespace: httpbin
          timeouts:
            request: 2s
      EOF
      ```

   2. Verify that the gateway proxy is configured to apply the timeout to a request.

      1. Port-forward the gateway proxy on port 15000.

         ```sh
         kubectl port-forward deploy/agentgateway-proxy -n {{< reuse "agw-docs/snippets/namespace.md" >}} 15000
         ```

      2. Find the route configuration for the cluster in the config dump. Verify that the timeout policy is set as you configured it. In the output for the following `jq` command, the `delay` prefix is included because it has a timeout set.
        
         Example `jq` command:
        
         ```sh
         curl -s http://localhost:15000/config_dump | jq '[.binds[].listeners | to_entries[] | .value.routes | to_entries[] | select(.value.inlinePolicies[]? | has("timeout")) | .value] | .[0]'
         ```

         Example output:
         ```json {linenos=table,hl_lines=[10,11,12,25,26,27,28,29,30],filename="http://localhost:15000/config_dump"}
         {
            "key": "httpbin/httpbin-timeout.0.0.http",
            "name": "httpbin-timeout",
            "namespace": "httpbin",
            "hostnames": [
              "timeout.example"
            ],
            "matches": [
              {
                "path": {
                  "pathPrefix": "/delay"
                }
              }
            ],
            "backends": [
              {
                "weight": 1,
                "service": {
                  "name": "httpbin/httpbin.httpbin.svc.cluster.local",
                  "port": 8000
                }
              }
            ],
            "inlinePolicies": [
              {
                "timeout": {
                  "requestTimeout": "2s"
                }
              }
            ]
         }

         ```

   {{% /tab %}}
   {{% tab name="Option 2: AgentgatewayPolicy" %}}
   
   1. Configure the HTTPRoute. In the following example, you set a timeout of 2 seconds for the `/delay` path of the httpbin app and add an HTTPRoute rule name to the path. You use the rule name later to apply the timeout to a particular route.
      ```yaml
      kubectl apply -n httpbin -f- <<EOF
      apiVersion: gateway.networking.k8s.io/v1
      kind: HTTPRoute
      metadata:
        name: httpbin-timeout
        namespace: httpbin
      spec:
        hostnames:
        - timeout.example
        parentRefs:
        - name: agentgateway-proxy
          namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
        rules:
        - matches:
          - path:
              type: PathPrefix
              value: /delay
          backendRefs:
          - kind: Service
            name: httpbin
            port: 8000
          name: timeout
      EOF
      ```
   

   2. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with your timeout settings and use the `targetRefs.sectionName` to apply the timeout to a specific HTTPRoute rule. In this example, you apply the policy to the `timeout` rule that points to the `/delay` path in your HTTPRoute resource.

      ```yaml
      kubectl apply -f- <<EOF
      apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
      kind: {{< reuse "agw-docs/snippets/policy.md" >}}
      metadata:
        name: timeout
        namespace: httpbin
      spec:
        targetRefs:
        - kind: HTTPRoute
          group: gateway.networking.k8s.io
          name: httpbin-timeout
          sectionName: timeout
        traffic:
          timeouts:
            request: 2s
      EOF
      ```

   3. Find the route configuration for the cluster in the config dump. Verify that the timeout policy is set as you configured it. 
        
      Example `jq` command:
        
      ```sh
      curl -s http://localhost:15000/config_dump | jq '[.policies[] | select(.policy.traffic.timeout?)] | .[0]'
      ```

      Example output:
      ```json {linenos=table,hl_lines=[16,17,18,19,20,21],filename="http://localhost:15000/config_dump"}
      {
         "key": "traffic/httpbin/timeout:timeout:httpbin/httpbin-timeout/timeout",
         "name": {
           "kind": "AgentgatewayPolicy",
           "name": "timeout",
           "namespace": "httpbin"
         },
         "target": {
           "route": {
             "name": "httpbin-timeout",
             "namespace": "httpbin",
             "ruleName": "timeout"
           }
         },
         "policy": {
           "traffic": {
             "phase": "route",
             "timeout": {
               "requestTimeout": "2s"
             }
           }
         }
      }
      ```
   
   {{% /tab %}}

   {{% tab name="Option 3: Gateway listener" %}}
   
   1. Create an HTTPRoute that configures a route to the `/delay` path of the httpbin app.
      ```yaml
      kubectl apply -n httpbin -f- <<EOF
      apiVersion: gateway.networking.k8s.io/v1
      kind: HTTPRoute
      metadata:
        name: httpbin-timeout
        namespace: httpbin
      spec:
        hostnames:
        - timeout.example
        parentRefs:
        - name: agentgateway-proxy
          namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
        rules:
        - matches:
          - path:
              type: PathPrefix
              value: /delay
          backendRefs:
          - kind: Service
            name: httpbin
            port: 8000
      EOF
      ```
   

   2. Create an {{< reuse "agw-docs/snippets/policy.md" >}} with your timeout settings and use the `targetRefs.sectionName` to apply the timeout to a Gateway listener.

      ```yaml
      kubectl apply -f- <<EOF
      apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
      kind: {{< reuse "agw-docs/snippets/policy.md" >}}
      metadata:
        name: timeout
        namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
      spec:
        targetRefs:
        - kind: Gateway
          group: gateway.networking.k8s.io
          name: agentgateway-proxy
          sectionName: http
        traffic:
          timeouts:
            request: 2s
      EOF
      ```

   3. Find the route configuration for the cluster in the config dump. Verify that the timeout policy is set as you configured it. 
        
      Example `jq` command:
        
      ```sh
      curl -s http://localhost:15000/config_dump | jq '[.policies[] | select(.policy.traffic.timeout?)] | .[0]'
      ```

      Example output:
      ```json {linenos=table,hl_lines=[16,17,18,19,20],filename="http://localhost:15000/config_dump"}
      {
        "key": "traffic/agentgateway-system/timeout:timeout:agentgateway-system/agentgateway-proxy/http",
        "name": {
          "kind": "AgentgatewayPolicy",
          "name": "timeout",
          "namespace": "agentgateway-system"
        },
        "target": {
          "gateway": {
            "gatewayName": "agentgateway-proxy",
            "gatewayNamespace": "agentgateway-system",
            "listenerName": "http"
          }
        },
        "policy": {
          "traffic": {
            "phase": "route",
            "timeout": {
              "requestTimeout": "2s"
            }
          }
        }
      }
      ```
   
   {{% /tab %}}
   {{< /tabs >}}

4. Send a request along the `/delay` path of the httpbin. This path delays requests for the number of seconds that you specify. In this example, you delay the request by 1 second. Because the delay is shorter than the timeout that you configured, the request succeeds and a 200 HTTP response code is returned.  
 
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vi http://$INGRESS_GW_ADDRESS:80/delay/1 -H "host: timeout.example:80"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -vi localhost:8080/delay/1 -H "host: timeout.example"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:

   ```
   ...
   < HTTP/1.1 200 OK
   ...
   {
      "args": {},
      "headers": {
        "Accept": [
          "*/*"
        ],
        "Host": [
          "timeout.example"
        ],
        "User-Agent": [
          "curl/8.7.1"
        ]
      },
      "origin": "10.244.0.2:37150",
      "url": "http://timeout.example/delay/1",
      "data": "",
      "files": null,
      "form": null,
      "json": null
   }
   ```

5. Review the logs of the httpbin app and verify that you can see the successful request.

   ```sh
   kubectl logs -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
   -l gateway.networking.k8s.io/gateway-name=agentgateway-proxy \
   --tail=1 | grep -E 'timeout.example' 
   ```
  
   Example output:

   ```txt
   info	request gateway=agentgateway-system/agentgateway-proxy
   listener=http route=httpbin/timeout endpoint=10.244.0.13:8080
   src.addr=127.0.0.1:34300 http.method=GET http.host=timeout.example
   http.path=/delay/1 http.version=HTTP/1.1 http.status=200
   protocol=http duration=0ms
   ```

6. Repeat the request along the `/delay` path. This time, you use a delay that is longer than the request timeout that you previously specified and therefore simulates an app that is slow to respond. Verify that the request times out and that you get back a 504 HTTP response code. 
 
   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -vi http://$INGRESS_GW_ADDRESS:80/delay/5 -H "host: timeout.example:80"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -vi localhost:8080/delay/5 -H "host: timeout.example"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:

   ```
   ...
   < HTTP/1.1 504 Gateway Timeout
   ...
   request timeout%    
   ```

7. In the httpbin logs, verify that the request took longer than 2 seconds, which triggered the request timeout. 

   ```sh
   kubectl logs -n {{< reuse "agw-docs/snippets/namespace.md" >}} \
   -l gateway.networking.k8s.io/gateway-name=agentgateway-proxy \
   --tail=1 | grep -E 'timeout.example' 
   ```
  
   Example output:

   ```txt
   info	request gateway=agentgateway-system/agentgateway-proxy listener=http
   route=httpbin/httpbin-timeout endpoint=10.244.0.21:8080 src.addr=127.0.0.1:43640
   http.method=GET http.host=timeout.example http.path=/delay/5 http.version=HTTP/1.1
   http.status=504 protocol=http error="upstream call timeout" duration=2001ms
   ```

{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
## Set up a response idle timeout {#response-idle}

A request timeout stops when the response headers arrive. After the headers arrive, the request timeout no longer limits how long the backend keeps the response body open. For example, an LLM might stream a long completion, or a backend might stall halfway through a response. To end a response whose body stops sending data, set a response idle timeout in the `traffic.timeouts.responseIdle` field of an {{< reuse "agw-docs/snippets/policy.md" >}}.

The timer restarts with every frame of the response body. As a result, the timeout ends a stalled response without limiting how long an active response can stream. The response idle timeout does not apply to the wait for the response headers. To limit that wait, use a [request timeout](#timeouts).

1. Create an HTTPRoute for the `/drip` path of the httpbin app. Then, create an {{< reuse "agw-docs/snippets/policy.md" >}} that sets a response idle timeout of 2 seconds on the HTTPRoute.

   ```yaml
   kubectl apply -f- <<EOF
   apiVersion: gateway.networking.k8s.io/v1
   kind: HTTPRoute
   metadata:
     name: httpbin-idle
     namespace: httpbin
   spec:
     hostnames:
     - idle.example
     parentRefs:
     - name: agentgateway-proxy
       namespace: {{< reuse "agw-docs/snippets/namespace.md" >}}
     rules:
     - matches:
       - path:
           type: PathPrefix
           value: /drip
       backendRefs:
       - name: httpbin
         port: 8000
   ---
   apiVersion: {{< reuse "agw-docs/snippets/api-version.md" >}}
   kind: {{< reuse "agw-docs/snippets/policy.md" >}}
   metadata:
     name: httpbin-idle
     namespace: httpbin
   spec:
     targetRefs:
     - group: gateway.networking.k8s.io
       kind: HTTPRoute
       name: httpbin-idle
     traffic:
       timeouts:
         responseIdle: 2s
   EOF
   ```

2. Send a request to the `/drip` path that returns 3 bytes over 9 seconds, one byte every 3 seconds. The gateway forwards the response headers and the first byte. When the next byte does not arrive within 2 seconds, the gateway ends the response.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -s -o /dev/null -w 'status=%{http_code} bytes=%{size_download} time=%{time_total}s\n' \
     "http://$INGRESS_GW_ADDRESS:80/drip?duration=9&numbytes=3&delay=0" -H "host: idle.example"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -s -o /dev/null -w 'status=%{http_code} bytes=%{size_download} time=%{time_total}s\n' \
     "localhost:8080/drip?duration=9&numbytes=3&delay=0" -H "host: idle.example"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:

   ```
   status=200 bytes=1 time=2.007100s
   ```

   The client already has the `200` status code when the timeout fires. Instead of an error status code, the client gets a response that ends early. In this example, curl exits with code 18 (partial file).

3. Send a request that returns 10 bytes over 5 seconds, one byte every half second. The whole response takes longer than the idle timeout. No gap between two bytes reaches 2 seconds, so the response completes.

   {{< tabs >}}
   {{% tab name="Cloud Provider LoadBalancer" %}}
   ```sh
   curl -s -o /dev/null -w 'status=%{http_code} bytes=%{size_download} time=%{time_total}s\n' \
     "http://$INGRESS_GW_ADDRESS:80/drip?duration=5&numbytes=10&delay=0" -H "host: idle.example"
   ```
   {{% /tab %}}
   {{% tab name="Port-forward for local testing" %}}
   ```sh
   curl -s -o /dev/null -w 'status=%{http_code} bytes=%{size_download} time=%{time_total}s\n' \
     "localhost:8080/drip?duration=5&numbytes=10&delay=0" -H "host: idle.example"
   ```
   {{% /tab %}}
   {{< /tabs >}}

   Example output:

   ```
   status=200 bytes=10 time=4.514384s
   ```
{{< /version >}}

## Cleanup

{{< reuse "agw-docs/snippets/cleanup.md" >}} Run the following commands.

1. Delete the HTTPRoute resource. 
   ```sh
   kubectl delete httproute httpbin-timeout -n httpbin
   ```
2. If you created an {{< reuse "agw-docs/snippets/policy.md" >}}, delete it from the namespace you created it in.
   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} timeout -n httpbin
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} timeout -n {{< reuse "agw-docs/snippets/namespace.md" >}}
   ```
{{< version exclude-if="1.5.x,1.4.x,1.3.x,1.2.x,1.1.x,1.0.x,2.2.x" >}}
3. If you set up a response idle timeout, delete the HTTPRoute and the {{< reuse "agw-docs/snippets/policy.md" >}}.
   ```sh
   kubectl delete {{< reuse "agw-docs/snippets/policy.md" >}} httpbin-idle -n httpbin
   kubectl delete httproute httpbin-idle -n httpbin
   ```
{{< /version >}}