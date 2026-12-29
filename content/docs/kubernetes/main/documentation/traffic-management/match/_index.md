---
title: Matching
weight: 10
description: Match requests by headers, host, method, path, or query parameters.
---

Match requests by header, host, method, path, or query parameters.

## Route precedence {#route-precedence}

When a request matches more than one HTTPRoute or GRPCRoute on the same listener, agentgateway selects one route. Agentgateway compares the following criteria in order, and stops at the first difference.

1. **Hostname**: An exact hostname wins over a wildcard hostname. A wildcard hostname wins over a route without hostnames.
2. **Path type**: An `Exact` path match wins over the `PathPrefix` and `RegularExpression` types.
3. **Path length**: The match with the longest path value wins. For a regular expression, the length is the number of characters in the pattern.
4. **Method**: A match with a method wins over a match without one.
5. **Headers**: The match with the most header conditions wins.
6. **Query parameters**: The match with the most query parameter conditions wins.
7. **Route age**: The route with the oldest `metadata.creationTimestamp` wins.
8. **Route name**: If the routes were created in the same second, the route that comes first in alphabetical order by `<namespace>/<name>` wins.
9. **Rule order**: Within one route, the first matching rule wins.

> [!WARNING]
> If you delete and re-create a route, the route gets a new creation timestamp and becomes the newest route. If another route has an equally specific match, the other route now wins, even if your route served the traffic before. To keep the precedence of a route, update the route in place, such as with `kubectl apply`.

To avoid relying on route age, give each route a distinct hostname, path, or header match.
