---
title: View and customize access logs
weight: 10
description: Configure per-request structured access logs with CEL-based filtering and field enrichment.
---

Stdout access logs use a text format that quotes and escapes client or upstream values that contain a space, quote, backslash, or control character. These values include request paths, token claims, MCP names, and LLM model names. JSON logs and OTLP exports keep the raw values.

{{< reuse "agw-docs/pages/security/access-logging.md" >}}
