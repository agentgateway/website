---
title: UDP routes
weight: 32
description: Route UDP traffic, such as DNS, to a backend.
---

Forward UDP traffic, such as DNS requests, to a backend.

## About UDP routes {#about}

Consider the following behavior before you use a UDP route.

* **Configuration.** UDP listeners are available only in the `binds` section. The `gateways` section does not accept `protocol: UDP`. The `binds` field is deprecated for other traffic, but it is the only way to configure UDP. You can use `binds` for UDP and `gateways` for all other traffic in the same file.
* **One listener per port.** A UDP bind must have exactly one listener. A UDP bind and a TCP bind or gateway can use the same port number.
* **One route per listener.** A UDP datagram has no hostname or path to match on, so each listener serves only one UDP route. If you add several routes to `udpRoutes`, only the route whose name comes first in alphabetical order serves traffic.
* **Sessions.** Agentgateway creates a session for each client address and port, and sends the replies of the backend to that client. A session ends after 60 seconds without traffic. If the backend never replies, the session ends after 10 seconds. You cannot change these timeouts.
* **Session limit.** Each UDP port serves up to 8,192 sessions at a time on each proxy replica. Agentgateway drops datagrams from new clients above this limit, and counts them in the `agentgateway_downstream_connections_shed_total` metric.
* **Weights.** If the route has more than one backend, agentgateway selects a backend by weight when a session starts. All datagrams in the session go to the same backend.
* **Policies.** UDP routes and their backends do not accept policies. To control which clients can send UDP traffic, set `frontendPolicies.networkAuthorization`, which applies to all listeners. HTTP policies, such as rate limits and transformations, do not apply to UDP traffic.

## Route DNS requests {#dns}

The following example listens for DNS requests on UDP port 5300, and forwards them to the public resolver at `1.1.1.1`.

1. Create a configuration file.

   ```yaml
   cat <<'EOF' > config.yaml
   # yaml-language-server: $schema={{< reuse "agw-docs/snippets/schema.md" >}}
   binds:
   - port: 5300
     listeners:
     - name: dns
       protocol: UDP
       udpRoutes:
       - name: dns
         backends:
         - host: 1.1.1.1:53
   EOF
   ```

   | Setting | Description |
   | -- | -- |
   | `binds[].port` | The UDP port to listen on. |
   | `binds[].listeners[].name` | A name for the listener, which shows up in the logs. |
   | `binds[].listeners[].protocol` | Set to `UDP` to listen for UDP traffic. |
   | `binds[].listeners[].udpRoutes[].backends[].host` | The hostname or IP address of the backend, and its UDP port. |
   | `binds[].listeners[].udpRoutes[].backends[].weight` | Optional weight of the backend, if the route has more than one backend. |

2. Run agentgateway.

   ```sh
   agentgateway -f config.yaml
   ```

   Example output:

   ```console
   info	proxy::udpproxy	started udp bind	bind="bind/5300/udp"
   ```

3. In another terminal, send a DNS request to agentgateway.

   ```sh
   dig @127.0.0.1 -p 5300 example.com +short
   ```

   The output lists the IP addresses of `example.com`, such as the following.

   ```console
   192.0.2.10
   ```

4. Wait about 60 seconds for the session to end, and check the agentgateway logs. Agentgateway writes one log entry for each session, not for each datagram.

   Example output:

   ```console
   info	request gateway=default/default listener=dns route=default/dns endpoint=1.1.1.1:53 src.addr=127.0.0.1:52114 protocol=udp duration=60045ms
   ```
