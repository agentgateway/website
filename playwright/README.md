# Product UI screenshots

This directory captures the screenshots of the **agentgateway product UI** (the admin UI
served on `:15000/ui/`) that the docs embed, using [Playwright](https://playwright.dev).
Every capture serves two purposes at once:

1. **Docs assets** — regenerate the `assets/img/*.png` files the guides display.
2. **Visual regression** — a nightly CI job re-captures the UI and, if anything changed,
   opens a PR with the refreshed images so stale screenshots get caught and fixed.

This is separate from `scripts/TEST_FRAMEWORK.md` (which runs the *commands* in the docs
against a real cluster). This is the **frontend/visual** tier: it screenshots the running UI.

If you write or update a doc page that shows the product UI, this is how those images are
produced. The two most common tasks — [updating screenshots for a new agentgateway
version](#task-update-screenshots-for-a-new-agentgateway-version) and [adding a new guide
that has screenshots](#task-add-a-new-guide-that-has-screenshots) — are written up below.

---

## How it works

```
┌─ a launcher brings the UI up ─────────────────────────────┐
│  webServer runs the agentgateway docker image (the UI is  │
│  baked into the binary) + any backend a guide needs,      │
│  and waits until http://localhost:15100/ui/ is healthy    │
└───────────────────────────┬───────────────────────────────┘
                            ▼
┌─ Playwright captures (mode-agnostic) ─────────────────────┐
│  goto a UI route → interact → toHaveScreenshot('name.png')│
│  run once per theme: standalone-light and standalone-dark │
└───────────────────────────┬───────────────────────────────┘
                            ▼
┌─ the same PNGs become docs assets ────────────────────────┐
│  npm run sync-docs copies each baseline to its            │
│  assets/img/ destination, using docs-image-map.json       │
└────────────────────────────────────────────────────────────┘
```

- **One UI, many environments.** Playwright only needs `:15100/ui/` to be live. A
  `CAPTURE_MODE` env var selects which `scripts/serve-*.sh` launcher to run; each launcher
  starts whatever backend that guide needs (an MCP server, a mock LLM, etc.), runs the UI
  container, and tears everything down on exit. Specs that need no backend (the landing
  page, the CEL playground) run against the default empty-config image.
- **Light + dark.** Two Playwright projects (`standalone-light`, `standalone-dark`) run each
  spec twice. `fixtures/test.ts` seeds `localStorage['theme']` before load, so each project
  produces its own baseline.
- **Baseline = doc image.** `toHaveScreenshot('x.png')` writes a baseline under
  `__screenshots__/` and diffs against it. `npm run sync-docs` then copies the light and
  dark baselines to the `assets/img/` paths declared in `docs-image-map.json`.

## Prerequisites

- **Node 18+** (CI uses 20). The repo's default shell `node` may be older; use `nvm use 20`.
- **Docker** running. The default UI image is `cr.agentgateway.dev/agentgateway:v1.3.0`
  (arm64-native, so it runs fast on Apple Silicon and on CI without emulation).
- One-time setup:
  ```sh
  cd playwright
  npm install
  npx playwright install --with-deps chromium
  ```

> **The easiest way to (re)generate the committed images is to let CI do it.** Pixel
> rendering differs slightly between macOS and Linux, and CI runs on Linux, so the canonical
> images come from the `playwright-screenshots` workflow (which regenerates on Linux and
> opens a PR). Run captures locally for fast iteration and preview; let the workflow produce
> the set that gets merged. See [CI](#ci) and [Baselines and platforms](#baselines-and-platforms).

---

## Task: update screenshots for a new agentgateway version

When a new agentgateway release ships a changed UI and you need to refresh the docs images:

1. **Point the harness at the new release image.** Update the default in
   `playwright.config.ts` (`const IMAGE = ...`) and in each `scripts/serve-*.sh`
   (`IMAGE="${AGW_IMAGE:-...}"`), or set `AGW_IMAGE` for a one-off run:
   ```sh
   AGW_IMAGE=cr.agentgateway.dev/agentgateway:v1.5.0 npm run capture:all
   ```

2. **Preserve older versions' screenshots if the UI changed.** Docs are versioned
   (`main` = newest, `latest` = current release, plus frozen dirs like
   `content/docs/standalone/1.2.x/`), but `assets/img/` is **not** versioned — every version
   references images by filename. So before you overwrite the bare `assets/img/<x>.png`
   files, copy the outgoing ones into a dated bucket and repoint the older doc versions at
   it. The existing example is `assets/img/1.2-earlier/`, which holds the pre-1.3 (old UI)
   shots that the `1.2.x` guides use. If the UI is unchanged across releases, skip this —
   all new-UI versions share the same bare images. See
   [How images map to doc versions](#how-images-map-to-doc-versions).

3. **Regenerate the baselines and doc images.** The recommended path is to run the
   **`playwright-screenshots` workflow** (Actions → Run workflow): it regenerates on Linux
   and opens a PR with the new images — no local Docker needed, and the result matches CI.
   For local iteration you can instead run:
   ```sh
   npm run update:all     # re-capture every spec, refreshing __screenshots__ baselines
   npm run sync-docs      # copy the new baselines into assets/img/
   ```

4. **Review.** Eyeball the image diffs (in the workflow's PR, or `git diff --stat assets/img`
   locally) to confirm they show what the guides describe. If you regenerated locally on
   macOS, prefer the workflow's Linux-rendered output for the version that gets merged (see
   [Baselines and platforms](#baselines-and-platforms)).

## Task: add a new guide that has screenshots

1. **Does the page need a backend?**
   - **No backend** (a static UI page like the CEL playground or the landing page): add your
     capture to an existing no-backend spec, or create a new `tests/<name>.spec.ts` and add
     it to the `test:standalone` script in `package.json`. These run against the default
     empty-config image.
   - **Needs a backend** (an MCP/LLM/OpenAPI playground that talks to a server): you'll add a
     fixture, a launcher, and a capture mode. See [Adding a backend
     mode](#adding-a-backend-mode) below.

2. **Write the spec** in `tests/<name>.spec.ts`. Navigate to the UI route, drive the page,
   and assert a screenshot. Reuse the helpers in `fixtures/test.ts`:
   - `dismissWelcome(page)` — clears the first-run "Welcome to Agentgateway" overlay.
   - `selectTool(page, 'echo')` — picks a tool in the MCP playground's dropdown.
   - `maskSession(page)` — masks the dynamic MCP session id so it doesn't break diffs.
   - `savedMessageGone(page)` — waits until the floating "Configuration saved" message fades out.
     Call it before a capture that follows a save or **Apply CORS**.
   - `openAddModel`, `envKey`, `continueStep`, `openStep`, `group`, `fillRows` — drive the 1.9
     wizards and step forms.
   ```ts
   import { test, expect, dismissWelcome, maskSession } from '../fixtures/test';

   test('my new capture', async ({ page }) => {
     await page.goto('/ui/some/route');
     await page.waitForLoadState('networkidle');
     await dismissWelcome(page);
     // ...interact...
     await expect(page).toHaveScreenshot('my-image.png', { fullPage: true, ...maskSession(page) });
   });
   ```
   **Mask anything non-deterministic** (timestamps, latencies, generated IDs) with
   `toHaveScreenshot({ mask: [...] })`, or the image diffs on every run. See
   [Determinism](#determinism-and-gotchas).

3. **Map the image to its doc destination** in `docs-image-map.json`. Provide `light`, and
   `dark` if the guide shows a dark variant (most new-UI shots do):
   ```json
   "my-image.png": {
     "light": "assets/img/my-image.png",
     "dark": "assets/img/my-image-dark.png"
   }
   ```

4. **Reference the image in the guide.** New-UI screenshots use the theme-aware pair so
   light and dark each render in the matching site theme:
   ```md
   {{< reuse-image-light src="img/my-image.png" >}}
   {{< reuse-image-dark srcDark="img/my-image-dark.png" >}}
   ```
   If the guide is a **shared snippet** (under `assets/agw-docs/`) reused by multiple doc
   versions, wrap version-specific content in the version shortcode so old versions keep the
   old UI — see [How images map to doc versions](#how-images-map-to-doc-versions).

5. **Capture and verify locally**, then let CI produce the canonical images:
   ```sh
   npm run test:<mode> -- --update-snapshots   # or `npm run update` for no-backend specs
   npm run sync-docs                            # preview the assets/img output
   ```
   Open the generated PNGs to confirm your spec captured the right thing. Commit the guide
   change, the `docs-image-map.json` entry, the spec, fixture, and launcher. The Linux-rendered
   baselines + `assets/img/` come from the `playwright-screenshots` workflow's PR (see
   [CI](#ci)) — that's the set that gets merged, so the pixels match CI.

### UI-tab captures (fixture mode, docs 1.7 and later)

The standalone guides pair **UI** and **Config file** tabs. Each UI tab's screenshot comes from a
`tests/ui-tabs-*.spec.ts` spec that fills in a drawer with the guide's values and never saves.
These specs need no backends, so they share one launcher, `scripts/serve-fixture-ui.sh`, which
runs the image with any one fixture named by `FIXTURE` (`CAPTURE_MODE=fixture`).

- Every spec starts with `uiTabsOnly()`, because the UI tabs start in docs 1.7 (`UI_TABS_SINCE`
  in `fixtures/test.ts`, which must match the content's version gate). On an older
  `DOC_VERSION`, `playwright.config.ts` starts no UI and every test skips, so a fixture that an
  older released image cannot load never stalls the nightly.
- The 1.9 UI has step forms and an Add model wizard. A capture that works only there calls
  `stepFormsOnly()`, and one that supports both UIs branches on `hasStepForms()`. When every
  capture of a mode needs 1.9, list the mode in `MODE_SINCE` in `scripts/run-all.mjs`. The
  nightly then skips it on older lines and keeps their committed baselines.
- Until 1.7 ships, only `main` captures, so the images exist only as
  `assets/img/main/<name>.png`. Pages still reference the bare `img/<name>.png`, and the theme
  resolves the `main` override.
- At the 1.7 release no spec edit is needed. The release rotates `assets/agw-docs/versions/n-patch.md`,
  `latest` resolves to 1.7, and the `latest` pass captures too. `sync-docs` then publishes the
  bare `assets/img/<name>.png` and removes each `img/main/` copy that matches it (`CONVERGED rm`).
- To add one, put the capture in the batch spec for that area (or add a spec and fixture pair),
  add its `docs-image-map.json` entry, and add the `test:ui-tabs-<name>` script to the `MODES`
  list in `scripts/run-all.mjs`. Run several side by side with distinct `UI_HOST_PORT`s, and set
  `AGW_RUNTIME_DIR` on macOS when the clone is under `~/Documents`.
- An image whose `main` change is smaller than the sidebar's version label (about 0.1% of the
  pixels) can set `"syncDiffRatio": 0` in its map entry, so `sync-docs` always publishes main's
  copy. `ui-add-gateway.png` does this.

### Adding a backend mode

For a guide whose UI talks to a server, add a self-contained capture mode:

1. **Fixture** `fixtures/<name>-config.yaml` — the gateway config. Because the UI image is
   distroless, **targets run as host-side HTTP servers** (you cannot `stdio`-exec a command
   inside the image). Point targets at `http://host.docker.internal:<port>` and keep
   `mcp.port`/`llm.port` at `3030` (the playground connects browser-side to that port, so it
   must be mapped identically). Mirror an existing fixture.
2. **Launcher** `scripts/serve-<name>-ui.sh` — start the backend(s) on the host, run the UI
   container with the fixture mounted, wait for `/ui/`, and clean up in a `trap`. Copy
   `scripts/serve-jwt-ui.sh` (simplest) or `serve-virtual-ui.sh` (two backends) as a
   template. For deterministic data, prefer a small mock (see `scripts/mock-*.mjs`) over a
   live third-party server.
3. **Register the mode** in two places:
   - `playwright.config.ts` → add `<name>: 'serve-<name>-ui.sh'` to the `SCRIPT_FOR` map.
   - `package.json` → add `"test:<name>": "CAPTURE_MODE=<name> playwright test tests/<name>.spec.ts --project=standalone-light --project=standalone-dark"`, and add it to the `MODES` list in `scripts/run-all.mjs`, which both `capture:all` and `update:all` run.

---

## How images map to doc versions

Pages always reference the bare filename, e.g. `img/ui-playground-tools.png`. Resolution is
version-aware underneath: `reuse-image` calls the theme's
`utils/resolve-versioned-image.html`, which prefers `assets/img/<version-slug>/<file>` when that
file exists and otherwise falls back to the bare `assets/img/<file>`. The slug is the version's
path segment, not its release number — see "Which version is which" below.

That is what `sync-docs` drives ("shared until it diverges"): the `latest` capture writes the
bare path, and the `main` capture writes `assets/img/main/<file>` **only** while it differs
from latest, deleting it again when the two reconverge. Neither direction needs a content
edit, and **no page should ever hard-code an `img/main/` path** — the override is picked up
and dropped automatically.

### Which version is which

This file deliberately does not list version numbers — they rotate every release. The live
mapping is `params.versions` in `hugo.yaml`:

```bash
yq '.params.versions' hugo.yaml        # or: sed -n '/^  versions:/,/^  sections:/p' hugo.yaml
```

Each entry has three fields, and **they are not interchangeable**:

| Field | Shape | What it addresses |
|---|---|---|
| `linkVersion` | a stable slug: `main`, `latest` | the path segment — `content/docs/<section>/<linkVersion>/`, and the **image override directory** `assets/img/<linkVersion>/` |
| `version` | a release line, `<major>.<minor>.x` | the token `{{< version include-if=... >}}` matches on |
| `dropdown` | free-text label | what the version picker displays |

The two that get confused are the first two, because only `linkVersion` is stable — `version`
rotates on every release, `linkVersion` does not. An override captured for the `main` docs lands
in `assets/img/main/`, keyed by the *path segment*, because the theme derives its slug from the
page URL. A version shortcode on that very same page is gated on that line's `version` value
instead. So an override directory named after a release line resolves for nobody: this harness
only ever writes `assets/img/<linkVersion>/`.

Only the version lines listed in `params.versions` render. Older lines are retired rather than
deleted, and the two sections retired them differently: `content/docs/kubernetes/` still carries
several as real directories that build, while retired standalone versions are checked in as
`<version>.zip` snapshots that nothing builds. So do not expect to find an old standalone
version as a directory on disk, and do not expect an image referenced from inside one of those
zips to resolve against anything this harness writes.

### Older UIs are pinned by hand

The override mechanism above is automatic but only spans the version lines this harness
captures (the `latest` and `main` pair). A version line old enough to predate the current UI
gets a **frozen image bucket** instead, checked in once and never regenerated —
`assets/img/1.2-earlier/` is the existing example. Two ways a guide selects one:

- **Per-version files** (most guides, e.g. `mcp/connect/virtual.md`): each version dir has
  its own copy of the file, so the old copy just references the frozen bucket with the old
  prose while the current copies reference the bare new images.
- **Shared snippets** (e.g. `assets/agw-docs/pages/observability/traces.md`, reused by all
  versions via `{{< reuse ... >}}`): one file serves every version, so version-specific
  parts are wrapped in the version shortcode. Take the token list from the `version` column
  of `params.versions` — never from an example like this one, which goes stale on release:
  ```md
  {{< version exclude-if="<old version tokens>" >}}
  ...current-UI steps + bare img/ (reuse-image-light/dark)...
  {{< /version >}}
  {{< version include-if="<old version tokens>" >}}
  ...old-UI steps + frozen bucket, e.g. img/1.2-earlier/ (plain reuse-image)...
  {{< /version >}}
  ```

When you regenerate images for a new UI, make sure any guide that older versions still need
points at a frozen bucket *before* you overwrite the bare files.

---

## Determinism and gotchas

Screenshots are pixel-compared, so captures must be byte-stable across runs:

- **Mask dynamic content.** The MCP session id, latency badges, and timestamps change every
  run — mask them (`maskSession(page)` covers the session id; pass others via
  `toHaveScreenshot({ mask: [...] })`).
- **Pin table row order.** Views built from the gateway dump (the Kubernetes Traffic
  Listeners/Routes/Policies tables) return rows in an unstable order. Call
  `sortTableRows(page)` before the capture — sorting keeps the whole table visible, which
  masking would not. Left unpinned, a three-row reshuffle moves ~0.8% of the pixels: under
  `maxDiffPixelRatio` so the test still passes, but enough to flip `sync-docs`'
  `SYNC_DIFF_RATIO` verdict, which had the nightlies adding and removing the same
  `img/main/` override on alternating days.
- **Mock non-deterministic backends.** Live servers give varying output. The repo ships
  deterministic mocks used by the launchers:
  - `scripts/mock-openai.mjs` — fixed LLM reply (no API key, no cost).
  - `scripts/mock-mcp-time.mjs` — fixed "current time" (the real `mcp-server-time` is stdio,
    which the distroless image can't exec).
  - `scripts/mock-petstore.mjs` — serves the real Petstore OpenAPI spec + a fixed response
    (the `swaggerapi/petstore3` image is amd64-only and unusable under emulation on arm64).
    Set `PETSTORE_REAL=1` to use the real container instead (fine on native amd64, e.g. CI).
  `server-everything` (via `npx`) is deterministic enough to use directly.
- **First-run overlay.** A "Welcome to Agentgateway" overlay (`.startup-shell`) intercepts
  clicks when the gateway has no config — always `dismissWelcome(page)` after `goto`. Only the home
  page, `/ui/`, can show it, so on other routes the helper returns at once.
- **Pin viewport/scale.** Set in `playwright.config.ts` (1440×900, deviceScaleFactor 1).
  Don't change these casually; every baseline would shift. Note that the two projects spread
  `devices['Desktop Chrome']`, whose own 1280×720 viewport wins over the top-level value — the
  committed baselines are 1280×720.
- **Never wait for `networkidle` on the Logs page.** It holds an open `/api/logs/tail` stream,
  so the network never goes idle and the wait times out at 30s. Wait on rendered content.
- **Not everything dynamic should be masked.** A mask paints a magenta rectangle into the
  *published* image, which is fine for an MCP session id nobody reads but wrong for a timestamp
  column a reader expects to see. `tests/logs.spec.ts` keeps its real timestamps and relies on
  the config's default `maxDiffPixelRatio: 0.01`; measured drift across a deliberate three-hour
  clock shift is 0.0033, so the default already has 3x headroom.
- **Two Traffic pages have nothing to show in standalone mode.** Traffic > Policies is the
  read-only xDS dump view, so a standalone gateway gets only a "Readonly policies unavailable"
  notice. Traffic > Listeners lists legacy `binds` and shows an empty state when the config uses
  `gateways`, which is what the standalone docs teach. To show route policies, capture the
  route's edit drawer instead, as `tests/tour.spec.ts` does.
- **`/ui/` returns 404 on the nightly image.** Since agentgateway #4771, a standalone gateway
  serves the UI on the admin port only when `ADMIN_UI_ENABLED=true` is set. Every launcher and
  the default `webServer` command set it. A new launcher must set it too, or each capture waits
  out the 240-second `webServer` timeout.
- **Docker Desktop on macOS may refuse to mount the clone.** A clone under `~/Documents` fails
  with `mkdir /host_mnt/Users/<you>/Documents: operation not permitted` unless Docker has the
  macOS Files and Folders permission for that folder. Grant it, or point `AGW_RUNTIME_DIR` at a
  directory Docker can reach, such as one under `/tmp`.
- **Do not reach for a looser ratio to make a capture stable.** It hides content changes as
  well as clock drift, and `--update-snapshots` will then *decline to rewrite* a stale baseline
  because the old one still "passes" — which is how a masked baseline survived several
  regeneration runs while this spec was being written. If a capture needs real slack, delete
  the baseline rather than trusting `--update-snapshots` to replace it.

## Baselines and platforms

Pixel rendering (font anti-aliasing especially) differs between macOS and Linux. To avoid
that being a problem:

- **Baseline filenames are platform-neutral** (`<name>-<project>.png`, no `-darwin`/`-linux`
  suffix — set via `snapshotPathTemplate` in `playwright.config.ts`), so a single committed
  set serves both CI and local runs.
- **CI (Linux) owns the canonical set.** The `playwright-screenshots` workflow regenerates
  the baselines and doc images on Linux and opens a PR; merging that PR is what updates the
  committed images. Run captures locally (any OS) for iteration and preview, but let the
  workflow produce the version that gets merged so the pixels match CI.
- Baselines live in `__screenshots__/<spec>.spec.ts-snapshots/<name>-<project>.png`. The
  diff tolerance is `maxDiffPixelRatio: 0.01` (see `playwright.config.ts`).

## CI

`.github/workflows/playwright-screenshots.yml` runs on `ubuntu-latest`, **nightly**
(cron `0 6 * * *`) and on **manual dispatch** (Actions → Run workflow):

- Steps: `npm ci` → install Chromium → `npm run update:all` (regenerate every baseline on
  Linux) → `npm run sync-docs` (refresh `assets/img/`) → `peter-evans/create-pull-request`.
- **Edited specs, edited fixtures, and new releases are recaptured in full.** `update:all` passes a
  bare `--update-snapshots`, which keeps any baseline within `maxDiffPixelRatio`, so a small change
  never reached the images. A mode instead runs with `--update-snapshots=all` when its spec, its
  `FIXTURE=` file, or the agentgateway release changed since that spec's baselines. The release
  counts for `latest` only, because the nightly image that `main` uses changes every day.
  `scripts/capture-inputs.mjs` tracks this with an `inputs-<version>.sha256` record in each
  `<spec>.spec.ts-snapshots/` folder. CI writes the record after a passing mode, and the refresh
  PR commits it, so expect those files in the PR. A spec with no record yet is recaptured in
  full once, which is how the records start. The Kubernetes workflow uses the same records.
  Launcher configs for the non-fixture modes and `fixtures/test.ts` are not tracked.
- **Failed modes add no images.** A mode can rewrite some baselines before a later test fails.
  In CI, `run-all.mjs` resets a failed mode's baselines for that version to their committed
  state, so `sync-docs` and the refresh PR see only images from modes that passed.
- **The run stays inside the 2-hour job limit.** If GitHub cancels the job, the PR step never
  runs and the images from the passing modes are lost too. Because a failed mode keeps no images,
  `run-all.mjs` stops a mode after `CAPTURE_MAX_FAILURES` failed tests (3 in CI; Playwright's
  `--max-failures`), so only a mode's first failures show in the log. It also starts no mode
  after `CAPTURE_DEADLINE`, 95 minutes after the capture step starts, and reports the modes left
  as skipped. To list every failure, run the workflow manually with `max_failures` set to `0`.
  Locally, both env vars are unset unless you set them, so every test runs.
- **The standalone workflow skips images from failed or timed-out modes.** After cleanup,
  `run-all.mjs` lists their snapshot folders in a temporary status file for each version.
  `sync-docs` leaves these images untouched. For `main`, it also skips folders that failed on
  `latest` so stale comparisons cannot create or remove overrides. If capture stops before
  writing the file, the workflow aborts before opening a PR because raw baselines may be
  incomplete. Local syncs ignore workflow status, including after a single-spec capture.
- If the regenerated images differ from `main`, it opens (or updates) a PR titled
  **"[Automated] Refresh product-UI screenshots"** on branch `playwright/screenshot-refresh`.
  If nothing changed, no PR is created. **Review the image diffs in the PR before merging** —
  a change means the live UI no longer matches the committed screenshots.
- The Playwright HTML report is uploaded as an artifact for triage.

Requires **"Allow GitHub Actions to create and approve pull requests"** (repo Settings →
Actions → General) or a `GH_TOKEN` PAT with `contents`+`pull-requests` write — the same
setup the `reference-docs` workflow uses.

---

## Files

| File | Purpose |
|---|---|
| `playwright.config.ts` | `webServer` launcher selection (`CAPTURE_MODE` → `SCRIPT_FOR`), light/dark projects, viewport, diff tolerance |
| `docs-image-map.json` | Screenshot name → `{ light, dark? }` `assets/img/` destinations |
| `fixtures/test.ts` | Per-project theme seeding; `dismissWelcome` / `maskSession` / `selectTool` helpers; version gates (`uiTabsOnly`, `stepFormsOnly`) and 1.9 form helpers |
| `fixtures/*-config.yaml` | Per-mode gateway configs (mcp, a2a, llm, virtual, openapi, jwt) + `standalone-config.yaml` (for `AGENTGATEWAY_BIN`) |
| `fixtures/petstore-openapi.json` | Bundled Swagger Petstore spec served by the openapi mock |
| `tests/smoke.spec.ts` `tests/landing.spec.ts` `tests/cel.spec.ts` | No-backend captures (run under `test:standalone`) |
| `tests/welcome.spec.ts` | First-run welcome wizard — the one spec that must *not* `dismissWelcome` |
| `tests/playground.spec.ts` | MCP playground (tools discovered + echo) |
| `tests/virtual.spec.ts` | Multiplex playground (prefixed tools + echo + time) |
| `tests/openapi.spec.ts` | OpenAPI → MCP (tool list + a `getInventory` call) |
| `tests/jwt.spec.ts` | Playground with a JWT in the Authorization header |
| `tests/a2a-traffic.spec.ts` | A2A config shown as a Traffic route/listener (no A2A playground in the new UI) |
| `tests/llm-playground.spec.ts` | LLM playground against the mock provider |
| `tests/llm-add-model.spec.ts` | The Add model drawer filled in for each supported provider, one capture per provider tab in the standalone LLM quickstart through 1.8. From 1.9, only OpenAI. Runs under `CAPTURE_MODE=llm`; the form is client-side, so it never saves and needs no provider key |
| `tests/logs.spec.ts` | LLM > Logs list and a call's Trajectory + Conversation detail. Runs under `CAPTURE_MODE=costs`; **main only** |
| `tests/tour.spec.ts` | The UI tour in `setup/ui/launch-ui`: Traffic Gateways and Routes, the route drawer's policies, LLM Models and Policies, MCP Servers and Policies, and Client Setup. Runs under `CAPTURE_MODE=tour` against `fixtures/tour-config.yaml` |
| `tests/traffic-drawers.spec.ts` | Add gateway and Add route drawers filled in (never saved) for the standalone gateways and routes guides, plus a route's weighted backends for the backends guide. Runs under `CAPTURE_MODE=tour` |
| `tests/client-setup.spec.ts` | `setup/ui/launch-ui`, 1.9 and later: a failed save, the reload banner, Client Setup, and its settings. Runs under `CAPTURE_MODE=gateway FIXTURE=client-setup.yaml`, on the gateway port that the generated commands show |
| `tests/signin.spec.ts` | `setup/ui/secure-ui`, 1.9 and later: the sign-in page, the access rules, a denied save, and the account menu. Runs under `CAPTURE_MODE=gateway FIXTURE=signin.yaml` with real sessions from `scripts/mock-oidc.mjs` |
| `tests/kube-models.spec.ts` | Kubernetes Models and Client Setup pages, 1.9 and later. Attaches to a port-forwarded proxy; apply `fixtures/kube-models.yaml` first |
| `scripts/serve-*.sh` | Per-mode launchers: start backend(s) + UI container, clean up on exit |
| `scripts/mock-*.mjs` | Deterministic mock backends (openai, mcp-time, petstore, oidc) |
| `scripts/seed-costs-db.mjs` | Seeds the request-log SQLite DB for the `costs` mode: 800 rows for Analytics, plus three conversation rows with payloads for the Logs detail |
| `scripts/sync-docs-images.mjs` | Copies baselines → `assets/img/` via `docs-image-map.json` |
| `provisioners/kubernetes.ts` | Notes on the (not-yet-automated) Kubernetes capture path |
| `__screenshots__/` | Committed baselines (light + dark per spec) |

## npm scripts

| Script | Does |
|---|---|
| `test:standalone` | Capture/verify the no-backend specs (landing, cel, smoke) |
| `test:welcome` | Capture/verify the first-run welcome wizard (no backend; pristine bootstrap config) |
| `test:mcp` / `:a2a` / `:llm` / `:virtual` / `:openapi` / `:jwt` / `:tour` / `:client-setup` / `:signin` | Capture/verify one backend mode (brings up its backend + UI) |
| `capture:all` | Run every mode in `scripts/run-all.mjs` in sequence, with `clean:ui` between modes. A failed mode doesn't stop the run; the run prints each mode's time and exits 1 at the end if any mode failed |
| `update:all` | Same as `capture:all` but **regenerates** baselines (`--update-snapshots`) |
| `update` | Regenerate only the no-backend baselines (quick) |
| `sync-docs` | Copy baselines into `assets/img/` (`--dry-run` to preview) |
| `clean:ui` | Remove any leftover UI container publishing `:15100` |
| `report` | Open the last Playwright HTML report |

Append `-- --update-snapshots` to any `test:*` to refresh just that mode's baselines.

## Environment variables

| Var | Default | Purpose |
|---|---|---|
| `AGW_IMAGE` | `cr.agentgateway.dev/agentgateway:v1.3.0` | UI docker image (bump for a new release) |
| `UI_HOST_PORT` | `15100` | Host port mapped to the container's `15000` |
| `UI_BASE_URL` | `http://localhost:15100` | Attach to an already-running UI instead of launching one (`reuseExistingServer`) |
| `AGENTGATEWAY_BIN` | — | Launch a local binary instead of the docker image |
| `CAPTURE_MODE` | `''` | Which `serve-*.sh` launcher to run (set by the `test:*` scripts) |
| `PETSTORE_REAL` | — | `1` runs the real Petstore container instead of the mock |
| `AGW_RUNTIME_DIR` | `.agw-runtime` | Config dir the launcher mounts into the container. Set it to a path outside the clone when Docker cannot mount the clone (see [Determinism and gotchas](#determinism-and-gotchas)). Only `serve-tour-ui.sh` reads it so far |

## Known limitations

- **Kubernetes landing (`observability/ui`) is not automated.** It needs a kind cluster +
  controller + a long-lived `kubectl port-forward` to the UI; `provisioners/kubernetes.ts`
  documents the intended path. Capture it manually for now by pointing `UI_BASE_URL` at a
  port-forwarded cluster UI.
- **`agentgateway-ui-playground.png`** (the initial playground view) is not regenerated; the
  rewritten guides open directly into the populated playground instead.
