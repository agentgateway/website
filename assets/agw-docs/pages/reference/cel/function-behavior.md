### Additional functions {#additional-functions}

The following functions are also available.

| Function | Description | Example |
| -- | -- | -- |
| `cel.bind(name, value, expression)` | Assigns `value` to the variable `name`, and then evaluates `expression` with that variable. Use `cel.bind()` to avoid repeating a long expression, such as parsing the request body. The `with()` function does the same with a different syntax. | `cel.bind(b, json(request.body), b.val1 + b.val2)` returns the sum of the two body fields. |
| `bool(value)` | Converts a string to a Boolean. The accepted strings are `true`, `True`, `TRUE`, `t`, and `1`, or `false`, `False`, `FALSE`, `f`, and `0`. Any other string or a number fails with an error. | `bool("t")` returns `true`. |
| `dyn(value)` | Returns the value unchanged. Use `dyn()` to run expressions from other CEL implementations without editing them. | `dyn(1) == 1` returns `true`. |
| `slice(start, end)` | Returns the list items from index `start` up to, but not including, index `end`. An index outside the list fails with an error. | `[1, 2, 3, 4].slice(1, 3)` returns `[2, 3]`. |
| `distinct()` | Removes duplicate list items and keeps the first of each. | `[1, 2, 1].distinct()` returns `[1, 2]`. |
| `reverse()` | Reverses the order of a list. | `[1, 2, 3].reverse()` returns `[3, 2, 1]`. |
| `sort()` | Sorts a list in ascending order. All items must have the same type. | `["c", "a", "b"].sort()` returns `["a", "b", "c"]`. |
| `sortBy(name, key)` | Sorts a list in ascending order of a key that is computed for each item. All keys must have the same type. | `[{"n": 2}, {"n": 1}].sortBy(e, e.n)` returns `[{"n": 1}, {"n": 2}]`. |
| `isCIDR(string)` | Checks whether a string is a valid CIDR range. | `isCIDR("10.0.0.1")` returns `false`, because the prefix length is missing. |
| `ip.isCanonical(string)` | Checks whether an IP address is written in its standard short, lowercase form. A string that is not an IP address fails with an error. | `ip.isCanonical("2001:DB8::68")` returns `false`. |

### Function behavior {#function-behavior}

Review how functions and operators handle the following values.

| Value | Behavior |
| -- | -- |
| Strings and bytes | `size(string)` counts Unicode characters (code points), not bytes. `string(bytes)` fails with an error if the bytes are not valid UTF-8. |
| Timestamps | Functions such as `getHours()` return the time in UTC, even if the timestamp has a different offset. A time zone argument fails with an error. `int(timestamp)` returns Unix seconds. The year must be from 1 through 9999. |
| Durations | The whole string must be a valid duration. For example, `duration("1sfoo")` fails with an error. |
| Numbers | A whole-number double works as a list index or map key, such as `items[1.0]`. Ordering comparisons with `NaN`, such as `1.0 > double("NaN")`, return `false`. |
| IP addresses and CIDR ranges | `string()` converts the result of `ip()` or `cidr()` back to a string. `containsCIDR()` accepts a string or the result of `cidr()`. |
| Errors in `all()` and `exists()` | If the expression fails for one list item, the other items are still checked. `exists()` returns `true` if any item matches, and `all()` returns `false` if any item does not match. Otherwise, the error is returned. For example, `[1, "admin"].exists(g, g.startsWith("adm"))` returns `true`. |

### Check for private IP addresses {#private-ip}

The `isGlobalUnicast()` function returns `true` for private IPv4 addresses and for IPv6 unique local addresses (`fc00::/7`). The function returns `false` only for unspecified, loopback, link-local, multicast, and IPv4 broadcast addresses.

> [!WARNING]
> Do not use `isGlobalUnicast()` in an authorization rule to separate public addresses from private addresses. The function returns `true` for both.

| Expression | Result |
| -- | -- |
| `ip("8.8.8.8").isGlobalUnicast()` | `true` |
| `ip("10.0.0.1").isGlobalUnicast()` | `true` |
| `ip("fd00::1").isGlobalUnicast()` | `true` |
| `ip("127.0.0.1").isGlobalUnicast()` | `false` |

To check whether an address is private, compare the address to the private ranges. The following expression returns `true` if the client address is in a private IPv4 range or the IPv6 unique local range.

```
["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"].exists(c, cidr(c).containsIP(source.address))
```
