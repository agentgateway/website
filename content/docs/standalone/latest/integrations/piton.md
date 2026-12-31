---
title: Piton (Policy Calibration & Lockfile)
weight: 30
description: Pin MCP manifests in git, replay OTel spans offline to verify zero false blocks, and compile calibrated CEL policies for agentgateway.
---

[Piton](https://github.com/gaussian-labs/piton) (MIT, offline, 2 runtime dependencies) complements `agentgateway` as a pre-merge MCP lockfile and offline CEL policy compiler.

## Workflow

1. **Pin MCP manifests:** Run `uvx piton-cli init --repo . --probe` to generate `piton.yaml` and a split-hash `piton.lock` (separating `structural_sha256` from `description_sha256`).
2. **Replay OTel traces offline:** Verify zero false blocks against recorded `agentgateway` JSONL spans before rolling out enforcement:

```bash
uvx piton-cli replay \
  --config piton.yaml \
  --traces ./agentgateway-spans.jsonl \
  --strict \
  --export cel > agentgateway-cel-policies.yaml
```

3. **Gate PRs in CI:** Run `gaussian-labs/piton@v0.5.8` to catch schema drift, coding-agent hook risks, and workflow write paths before policies ship.

Full integration guide: [`docs/integrations/solo-agentgateway.md`](https://github.com/gaussian-labs/piton/blob/main/docs/integrations/solo-agentgateway.md).