import { defineConfig, devices } from '@playwright/test';
import { lineAtLeast, resolveImage } from './scripts/resolve-image.mjs';

/**
 * Proof-of-concept config for capturing screenshots of the agentgateway product UI.
 *
 * UI source: by default Playwright's `webServer` launches the prebuilt image that ships
 * the new UI (PR #2232) — cr.agentgateway.dev/agentgateway:v1.3.0 — and waits for the UI to be
 * healthy. One instance serves every project; light vs. dark is seeded per-project in
 * fixtures/test.ts (the new UI ignores prefers-color-scheme), so the `standalone-light`
 * and `standalone-dark` projects share it.
 *
 * Goals served by ONE capture:
 *   - regression: toHaveScreenshot() diffs against the committed baseline
 *   - docs assets: `npm run sync-docs` copies captures into the docs img/ tree
 *
 * Env knobs:
 *   AGW_IMAGE        docker image to run (default cr.agentgateway.dev/agentgateway:v1.3.0)
 *   UI_HOST_PORT     host port mapped to the container's 15000 (default 15100, so it
 *                    never collides with a local agentgateway on 15000)
 *   UI_BASE_URL      full base URL; defaults to http://localhost:${UI_HOST_PORT}
 *   AGENTGATEWAY_BIN if set, launch this local binary instead of docker (e.g. a build
 *                    from a different branch). Serves on ADMIN_ADDR (default :15000).
 *   CAPTURE_MODE     which environment webServer brings up:
 *                      ''      (default) — empty-config UI (smoke / landing / cel captures)
 *                      welcome — pristine bootstrap config, no -f, so the first-run welcome
 *                                wizard renders (welcome.spec.ts)
 *                      mcp     — server-everything + MCP config (playground.spec.ts)
 *                      a2a     — A2A guide config as a Traffic route (a2a-traffic.spec.ts)
 *                      llm     — mock OpenAI provider + LLM config (llm-playground.spec.ts)
 *                      virtual — server-everything + mock-mcp-time, multiplexed (virtual.spec.ts)
 *                      openapi — Swagger Petstore + openapi target (openapi.spec.ts)
 *                      jwt     — server-everything + metrics tags (jwt.spec.ts)
 *                      storage — PostgreSQL-backed gateway, hybrid storage (storage.spec.ts)
 *                      file    — writable config file, default storage (storage-file.spec.ts)
 *                      tour    — one populated gateway: routes, LLM model, MCP server, and
 *                                policies, for the UI tour in setup/ui/launch-ui (tour.spec.ts)
 *                      fixture — any fixtures/<FIXTURE>, no backends, for the UI-tab drawer
 *                                captures (tests/ui-tabs-*.spec.ts); docs 1.7 and later
 *                    The scripts under scripts/ are self-contained: they start any backing
 *                    servers, run the container, and clean up on exit.
 *   REUSE: webServer.reuseExistingServer attaches to anything already serving the URL,
 *          so you can run a `scripts/serve-*.sh` (or `docker run …`) yourself and point here.
 *          The flip side: a leftover container on the port is captured instead, and the
 *          launcher's own checks never run. `capture:all`/`update:all` run `clean:ui` before
 *          each mode; before a single `npm run test:<mode>`, run `npm run clean:ui` yourself.
 */

// Which docs version line we are capturing for. Drives both the image (a released tag for
// `latest`, the nightly `latest-dev` for `main`) and the per-version baseline project names,
// so latest and main keep independent baselines and can diverge as the UI changes on main.
const VERSION = process.env.DOC_VERSION || 'latest';
// Which deployment target the capture exercises: `standalone` (the binary/image run directly,
// the default for every existing spec) or `kube` (the Kubernetes proxy UI, captured against a
// port-forwarded cluster). It is part of the project name so standalone and kube baselines stay
// separate and standalone remains a first-class, named target alongside Kubernetes.
const TARGET = process.env.CAPTURE_TARGET || 'standalone';
const HOST_PORT = process.env.UI_HOST_PORT || '15100';
// Config dir for the default (empty-config) launcher. It is wiped on every start, and it is not the
// `.agw-runtime` that the serve-*.sh launchers share: they leave their fixture there, so the `main`
// pass booted with the config of the last `latest` mode and captured its model and MCP server.
const RUNTIME_DIR = `${process.env.AGW_RUNTIME_DIR || process.cwd()}/.agw-default-runtime`;
// AGW_IMAGE still wins (e.g. to pin a one-off build); otherwise resolve from the docs'
// version source of truth (assets/agw-docs/versions/n-patch.md) via resolve-image.mjs.
const IMAGE = process.env.AGW_IMAGE || resolveImage(VERSION);
const BIN = process.env.AGENTGATEWAY_BIN;
const ADMIN_ADDR = process.env.ADMIN_ADDR || 'localhost:15000';
const MODE = process.env.CAPTURE_MODE || '';

// The fixture-mode specs (tests/ui-tabs-*.spec.ts) capture the "UI" tabs, which start in docs 1.7,
// and skip every test on an older line (uiTabsOnly() in fixtures/test.ts). Playwright still starts
// the webServer before it knows that, and a fixture written for the nightly UI may not load in an
// older released image: the container would never answer, the run would wait out the timeout, and
// the nightly's `update:all` chain would stop there. So a fixture run on an older line starts no UI.
// Keep '1.7' in step with UI_TABS_SINCE in fixtures/test.ts.
const NEEDS_SERVER = !(MODE === 'fixture' && !lineAtLeast(VERSION, '1.7'));

const BASE_URL =
  process.env.UI_BASE_URL || (BIN ? `http://${ADMIN_ADDR}` : `http://localhost:${HOST_PORT}`);

// Pick the launcher. A local binary, a mode-specific setup script (which starts its own
// backends + the container and cleans up on teardown), or the default empty-config image.
const SCRIPT_FOR = {
  welcome: 'serve-welcome-ui.sh',
  mcp: 'serve-populated-ui.sh',
  a2a: 'serve-a2a-ui.sh',
  llm: 'serve-llm-ui.sh',
  virtual: 'serve-virtual-ui.sh',
  openapi: 'serve-openapi-ui.sh',
  jwt: 'serve-jwt-ui.sh',
  costs: 'serve-costs-ui.sh',
  storage: 'serve-storage-ui.sh',
  file: 'serve-file-ui.sh',
  tour: 'serve-tour-ui.sh',
  // Any one fixture, named by FIXTURE: the UI-tab drawer captures (tests/ui-tabs-*.spec.ts).
  fixture: 'serve-fixture-ui.sh',
  // Any one fixture, served on the gateway ports with a mock identity provider: Client Setup and
  // sign-in (tests/client-setup.spec.ts and tests/signin.spec.ts).
  gateway: 'serve-gateway-ui.sh',
};
const command = BIN
  ? `"${BIN}" -f fixtures/standalone-config.yaml`
  : MODE && SCRIPT_FOR[MODE]
    ? `bash ./scripts/${SCRIPT_FOR[MODE]}`
    // AGW_RUNTIME_DIR moves the mounted config dir outside the repo, as the launchers do.
    : `sh -c "docker rm -f agw-ui-pw 2>/dev/null; ` +
      `rm -rf \\"${RUNTIME_DIR}\\"; mkdir -p \\"${RUNTIME_DIR}\\"; ` +
      `exec docker run --rm --name agw-ui-pw --user $(id -u):$(id -g) ` +
      `-v \\"${RUNTIME_DIR}:/config\\" ` +
      // The admin listener serves /ui/, and as of v1.4.0 it defaults to binding container
      // loopback (127.0.0.1/[::1]) — unreachable through `-p`, so the readiness poll below
      // would time out even though the container booted fine. Bind all interfaces, matching
      // what every scripts/serve-*.sh launcher already does.
      `-e ADMIN_ADDR=0.0.0.0:15000 ` +
      // Since agentgateway #4771 (after v1.8), standalone serves the UI on the admin port only
      // when ADMIN_UI_ENABLED is set; without it /ui/ is a 404. Older images ignore it. Every
      // scripts/serve-*.sh launcher sets it too.
      `-e ADMIN_UI_ENABLED=true ` +
      `-p ${HOST_PORT}:15000 -p 4100:4000 -p 3100:3000 ${IMAGE}"`;

export default defineConfig({
  testDir: './tests',
  snapshotDir: './__screenshots__',
  // Platform-neutral baseline names (no -darwin/-linux suffix). The canonical baselines are
  // generated by CI on Linux; dropping the platform segment means one committed set serves
  // both CI and local preview, and `sync-docs` is never ambiguous about which to publish.
  snapshotPathTemplate: '{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}{-projectName}{ext}',
  fullyParallel: false,
  // One worker: all projects/specs share a single UI instance, and some captures mutate
  // its config (e.g. the playground's "Apply CORS" hot-reloads the gateway). Serializing
  // avoids concurrent config rewrites racing in-flight requests, and keeps captures stable.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['html', { open: 'never' }], ['list']],

  webServer: NEEDS_SERVER ? {
    command,
    url: `${BASE_URL}/ui/`,
    reuseExistingServer: true, // attach to an already-running UI (container, dev server, port-forward)
    timeout: 240_000, // the sl8 image is amd64 (emulated on arm64) and boots slowly; backend
    // modes also start host servers (npx server-everything, Petstore mock) first
    stdout: 'pipe',
    stderr: 'pipe',
    // Send SIGTERM and wait, rather than the default SIGKILL, so the launcher's `trap cleanup`
    // runs and removes the containers it started. Without this, a single-spec run leaves them up.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    env: BIN
      ? {
          ADMIN_ADDR,
          ADMIN_UI_ENABLED: 'true',
          STATS_ADDR: process.env.STATS_ADDR || 'localhost:15020',
          READINESS_ADDR: process.env.READINESS_ADDR || 'localhost:15021',
        }
      // Pass the resolved image to the serve-*.sh launchers, so a local run of any mode uses the
      // image for DOC_VERSION even when AGW_IMAGE is not exported (CI exports it anyway).
      : { AGW_IMAGE: IMAGE },
  } : undefined,

  use: {
    baseURL: BASE_URL,
    // Pin everything that affects pixels, so baselines stay stable across runs.
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  },

  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      animations: 'disabled',
    },
  },

  // Projects are scoped by target, version, and theme: `${TARGET}-${VERSION}-{light,dark}`,
  // e.g. `standalone-latest-light` or `kube-main-dark`. Target keeps standalone and kube
  // baselines distinct; version gives latest vs main independent baselines (captured against
  // different images); theme is seeded per-project in fixtures/test.ts via localStorage['theme']
  // (the new UI ignores prefers-color-scheme). Only the two projects for the active
  // CAPTURE_TARGET + DOC_VERSION are defined, so `playwright test <spec>` runs exactly its
  // light + dark pair.
  projects: [
    { name: `${TARGET}-${VERSION}-light`, use: { ...devices['Desktop Chrome'] } },
    { name: `${TARGET}-${VERSION}-dark`, use: { ...devices['Desktop Chrome'] } },
  ],
});
