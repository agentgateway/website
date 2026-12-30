import { test as base, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { lineAtLeast } from '../scripts/resolve-image.mjs';

export const test = base.extend({
  page: async ({ page }, use, testInfo: TestInfo) => {
    const theme = testInfo.project.name.includes('dark') ? 'dark' : 'light';
    await page.addInitScript((value) => {
      try {
        window.localStorage.setItem('theme', value);
      } catch {
        // Ignore storage errors during startup.
      }
    }, theme);
    await use(page);
  }
});

export { expect };

/**
 * The first docs line whose standalone guides have the "UI" / "Config file" tabs. The tabs are
 * gated in the content with `exclude-if` on every older line; keep this value in step with
 * that gate.
 */
export const UI_TABS_SINCE = '1.7';

/** Whether DOC_VERSION is a docs line that has the "UI" tabs (see UI_TABS_SINCE). */
export function hasUiTabs(): boolean {
  return lineAtLeast(process.env.DOC_VERSION || 'latest', UI_TABS_SINCE);
}

/**
 * Skip a capture unless this run is for a docs line that has the "UI" tabs.
 *
 * The tabs are written against the nightly UI, so before UI_TABS_SINCE ships their drawers may not
 * exist, or may have other labels, in the released image that the `latest` run uses. Until then
 * only the `main` pass captures, and it writes assets/img/main/<file>, which is the only copy
 * those pages need (see "How images map to doc versions" in the README). Once the release rotates
 * n-patch.md, `latest` resolves to the new patch, the `latest` pass captures too, and sync-docs
 * publishes the bare assets/img/<file> that the released pages use. No spec edit is needed.
 */
export function uiTabsOnly(): void {
  test.skip(!hasUiTabs(), `UI-tab capture: docs ${UI_TABS_SINCE} and later only`);
}

/**
 * The first docs line whose UI has the redesigned forms: the Add model wizard (Provider, Connect,
 * Models), policy drawers split into steps, Access > API Keys, and the rest of the 1.9 UI.
 */
export const STEP_FORMS_SINCE = '1.9';

/** Whether DOC_VERSION is a docs line whose UI has the redesigned forms (see STEP_FORMS_SINCE). */
export function hasStepForms(): boolean {
  return lineAtLeast(process.env.DOC_VERSION || 'latest', STEP_FORMS_SINCE);
}

/**
 * Skip a capture on docs lines before STEP_FORMS_SINCE. Call it inside a describe or a test.
 *
 * The capture then keeps its committed baseline on the older line, so the older docs keep their
 * image. Once `latest` rotates to STEP_FORMS_SINCE, both passes capture and no spec edit is needed.
 */
export function stepFormsOnly(): void {
  test.skip(!hasStepForms(), `capture of the redesigned UI: docs ${STEP_FORMS_SINCE} and later only`);
}

/**
 * Clear the first-run "Welcome to Agentgateway" overlay.
 *
 * The overlay has two variants and which one renders depends on the config the gateway
 * booted with: an empty config offers "Skip setup", while a config that already enables a
 * capability (e.g. a gateway is defined) offers "Continue" instead. Handling only the first
 * made this a silent no-op on the second — the capture then showed the modal rather than the
 * page under test, which is a green test with the wrong image. Both are handled here.
 *
 * Since the antd UI (v1.8), only the home page renders the overlay. On every other page there is
 * nothing to wait for, so return right away: the wait for a button that never shows cost each
 * test five seconds, which added up to most of an hour in the nightly run.
 */
export async function dismissWelcome(page: Page): Promise<void> {
  if (!/^\/ui\/?$/.test(new URL(page.url()).pathname)) return;
  const skip = page.getByRole('button', { name: /skip setup/i });
  await skip.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  if (await skip.count()) {
    await skip.click();
    await page.locator('.startup-shell').waitFor({ state: 'detached' }).catch(() => {});
    return;
  }

  // "Continue" is a generic label that other pages use, so it is only safe to click while
  // the welcome heading is on screen. Gating on the heading keeps this from reaching into
  // an unrelated dialog on some future page.
  const welcome = page.getByRole('heading', { name: /welcome to agentgateway/i });
  if (await welcome.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: /^continue$/i }).first().click();
    await page.locator('.startup-shell').waitFor({ state: 'detached' }).catch(() => {});
  }
}

/**
 * Sort a table's rows by their first cell, in place, before a capture.
 *
 * The read-only Traffic views render rows in whatever order the gateway dump yields, and that
 * order is not stable between runs: the Routes table came back mcp/openai/httpbin one night and
 * httpbin/openai/mcp the next. Reordering three rows moves ~0.8% of the pixels — under
 * toHaveScreenshot's maxDiffPixelRatio (0.01), so the test still passed, but close enough to
 * sync-docs' SYNC_DIFF_RATIO that main looked "diverged" from latest on some nights and
 * "converged" on others. The img/main/ override was then added and removed on alternating
 * nightlies (added 2026-08-25, removed 08-27, re-added 08-28, removed 08-29).
 *
 * Sorting the DOM rather than masking the table keeps the docs image complete — the reader still
 * sees every route and its real values — while making the baseline deterministic. A table with
 * fewer than two rows is left alone, so this is a no-op on the single-row views and safe to call
 * on any page (it also no-ops when the view is not a table at all).
 */
export async function sortTableRows(page: Page, selector = 'table tbody'): Promise<void> {
  const rows = page.locator(`${selector} > tr`);
  await rows.first().waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  if ((await rows.count()) < 2) return;
  await page.evaluate((sel) => {
    document.querySelectorAll(sel).forEach((body) => {
      const keyOf = (tr: Element) => (tr.querySelector('td')?.textContent || '').trim();
      Array.from(body.children)
        .filter((el) => el.tagName === 'TR')
        .sort((a, b) => keyOf(a).localeCompare(keyOf(b)))
        .forEach((tr) => body.appendChild(tr));
    });
  }, selector);
}

/**
 * Mask the dynamic MCP session id so it never breaks pixel baselines. The session bar
 * (`.mcp-session-bar .mono`) and the Result status (`.mcp-result-status .mono`) both render
 * the server-generated id, which changes every run. Spread into toHaveScreenshot():
 *   await expect(page).toHaveScreenshot('x.png', { fullPage: true, ...maskSession(page) });
 */
export function maskSession(page: Page) {
  return {
    mask: [
      page.locator('.mcp-session-bar .mono'),
      page.locator('.mcp-result-status .mono'),
    ],
  };
}

/**
 * Wait until the MCP Playground has listed the server's tools. Before 1.9 the Result panel says
 * "N tools discovered"; since 1.9 the Configuration panel says "N tools available".
 */
export async function expectToolsListed(page: Page): Promise<void> {
  await expect(page.getByText(/\d+ tools? (discovered|available)/i)).toBeVisible();
}

/**
 * Wait until the "Configuration saved" message, which floats over the page since 1.9, fades out.
 * Before 1.9 it is a banner in the page and stays.
 */
export async function savedMessageGone(page: Page): Promise<void> {
  if (!hasStepForms()) return;
  await expect(page.getByText('Configuration saved', { exact: true })).toHaveCount(0, { timeout: 10_000 });
}

/**
 * Pick an option from the UI's `Dropdown` primitive. Opening the `combobox` trigger shows the
 * `option` rows. Only a dropdown the page marks `searchable` also shows a "Search <label>"
 * combobox. Which dropdowns are searchable changes between UI releases (the LLM Provider
 * dropdown lost its search box), so fill the search box when it appears and otherwise click
 * the option directly. Waiting on a search box that never renders timed out every capture.
 */
export async function pickFromDropdown(
  page: Page,
  trigger: Locator,
  label: string,
  search: string,
  option: RegExp,
): Promise<void> {
  await trigger.click();
  const searchBox = page.getByRole('combobox', { name: `Search ${label}`, exact: true });
  const searchable = await searchBox
    .waitFor({ state: 'visible', timeout: 1500 })
    .then(() => true, () => false);
  if (searchable) await searchBox.fill(search);
  await page.getByRole('option', { name: option }).first().click();
}

/**
 * One option of a toggle group, such as the "Unset / Env var / API key / File" credential
 * source or "Incoming model / Explicit / Custom". Older UIs render these as `button`s with an
 * `active` class. The antd UI (v1.8 and later) renders them as `radio`s, so a button lookup
 * waits out the test timeout. Match either; check selection with `toBeChecked()`.
 *
 * antd hides the radio `<input>` under a styled `<label>`, so Playwright never sees the input
 * as visible and a click on it times out. Target the label, which is what a reader clicks.
 * `toBeChecked()` on a label reads the input it wraps.
 */
export function segment(scope: Page | Locator, name: string | RegExp): Locator {
  return scope
    .getByRole('radio', { name, exact: true })
    .locator('xpath=ancestor::label[1]')
    .or(scope.getByRole('button', { name, exact: true }))
    .first();
}

/**
 * A text input by accessible name. The UI's free-text fields with suggestions (model names,
 * regions, and others) are `FreeformCombobox`, which since the antd UI (v1.8 and later) is an
 * `AutoComplete` whose input has the `combobox` role rather than `textbox`. Match either.
 */
export function textField(
  scope: Page | Locator,
  options: Parameters<Page['getByRole']>[1],
): Locator {
  return scope.getByRole('textbox', options).or(scope.getByRole('combobox', options));
}

/**
 * The element that shows a dropdown's selected label, for `toHaveText` checks. The UI's
 * dropdowns are antd `Select`s: the `combobox` is an empty `<input>` and the label renders
 * beside it, so check the enclosing `.ant-select` rather than the combobox itself.
 */
export function dropdownValue(trigger: Locator): Locator {
  return trigger.locator(
    'xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " ant-select ")][1]',
  );
}

/**
 * Select a tool in the MCP Playground's Tool dropdown, whose `option` rows are labelled
 * `${name} - ${description}`. Pass the exact tool name, for example `everything_echo` or
 * `time_get_current_time`.
 */
export async function selectTool(page: Page, toolName: string): Promise<void> {
  await pickFromDropdown(
    page,
    page.getByRole('combobox', { name: 'Tool', exact: true }),
    'Tool',
    toolName,
    new RegExp(`^${escapeRegExp(toolName)}\\b`),
  );
}

/** Escape a string for use inside a RegExp. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Drop focus so no field shows a focus ring or caret in the published image. Pass `park` to also
 * move the mouse there, so the last clicked button does not keep its hover shade. Each spec parks
 * the pointer on a spot that is empty in its own captures, so the coordinates stay per spec.
 */
export async function blurAll(page: Page, park?: { x: number; y: number }): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  if (park) await page.mouse.move(park.x, park.y);
}

/**
 * Scroll a drawer body so that `target` sits at its top (or as far as the body scrolls), and wait
 * until the body has moved. A scroll issued while the drawer is still rendering is undone when it
 * finishes, so wait for the content that you need before you call this. When `target` already
 * sits at the top of an unscrolled body, the body has nowhere to move, so return without waiting.
 */
export async function scrollDrawerTo(drawer: Locator, target: Locator): Promise<void> {
  const body = drawer.locator('.drawer-body');
  const alreadyAtTop = await target.evaluate((el) => {
    const scroller = el.closest('.drawer-body');
    if (!scroller) return false;
    const offset = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    return scroller.scrollTop === 0 && offset <= 1;
  });
  if (alreadyAtTop) return;
  await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
}

/** Scroll a drawer body back to the top, and wait until it is there. */
export async function scrollDrawerTop(drawer: Locator): Promise<void> {
  const body = drawer.locator('.drawer-body');
  await body.evaluate((el) => (el.scrollTop = 0));
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0);
}

/**
 * Scroll `target` into view with the least movement, like scrollIntoViewIfNeeded, and confirm
 * that it is still in the viewport afterward. Without the check, a scroll that a late render undid
 * still produced a passing capture of the wrong part of the drawer.
 */
export async function scrollIntoViewChecked(target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  await expect(target).toBeInViewport();
}

/** Open Traffic > Gateways and wait for the page heading. */
export async function openGateways(page: Page): Promise<void> {
  await page.goto('/ui/traffic/gateways');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await expect(page.getByRole('heading', { name: 'Traffic Gateways', exact: true })).toBeVisible();
}

/**
 * One step (numbered section) of a policy form, by its title. The section stays in the page while
 * it is folded, and only an open step shows its fields.
 */
export function step(drawer: Locator, title: string): Locator {
  return drawer.getByRole('region', { name: title, exact: true });
}

/** Unfold a step of a policy form, which folds the step that was open. No-op when it is open. */
export async function openStep(drawer: Locator, title: string): Promise<Locator> {
  const section = step(drawer, title);
  const header = section.locator('button[aria-expanded]').first();
  if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click();
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  return section;
}

/** Click the Continue button of the open step, in a policy form or in the Add model wizard. */
export async function continueStep(scope: Locator): Promise<void> {
  await scope.getByRole('button', { name: 'Continue', exact: true }).click();
}

/** A labelled group of a form, such as the "Headers" rows or the "Allowed origins" rows. */
export function group(scope: Page | Locator, name: string): Locator {
  return scope.getByRole('group', { name, exact: true });
}

/**
 * Fill the text rows of a list field, such as Allowed origins or Audiences. The field starts with
 * one empty row, and `addLabel` ("Add origin", "Add audience") adds the next one.
 */
export async function fillRows(field: Locator, values: string[], addLabel: string): Promise<void> {
  const rows = field.getByRole('textbox');
  for (const [i, value] of values.entries()) {
    if (i > 0) await field.getByRole('button', { name: addLabel, exact: true }).click();
    await rows.nth(i).fill(value);
    await expect(rows.nth(i)).toHaveValue(value);
  }
}

/** Open LLM > Models. The page header and an empty table both render an "Add model" button. */
export async function openModels(page: Page): Promise<void> {
  await page.goto('/ui/llm/models');
  await dismissWelcome(page);
  await expect(page.getByRole('button', { name: 'Add model', exact: true }).first()).toBeVisible();
}

/**
 * Pick a provider in the wizard's Provider step, a grid of buttons. The click folds that step and
 * opens Connect. A provider with no brand icon has a text badge in its accessible name
 * ("xA xAI (Grok)"), so match the end of the name.
 */
export async function pickProvider(drawer: Locator, provider: string): Promise<void> {
  await drawer
    .getByRole('button', { name: new RegExp(`(^|\\s)${escapeRegExp(provider)}$`) })
    .first()
    .click();
  await expect(drawer.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(1);
  await expect(drawer.getByText(provider, { exact: true }).first()).toBeVisible();
}

/** Fill a name and value row, such as a span attribute or key metadata, and click its Add button. */
export async function addPairIn(field: Locator, name: string, value: string): Promise<void> {
  await field.getByRole('textbox').nth(0).fill(name);
  await field.getByRole('textbox').nth(1).fill(value);
  await field.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(field.getByText(name, { exact: true }).first()).toBeVisible();
  await expect(field.getByRole('textbox').nth(0)).toHaveValue('');
}

/** Open the Add model wizard and pick a provider, which leaves the Connect step open. */
export async function openAddModel(page: Page, provider: string): Promise<Locator> {
  await openModels(page);
  await page.getByRole('button', { name: 'Add model', exact: true }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add model' });
  await expect(drawer.getByRole('heading', { name: 'Add model', exact: true })).toBeVisible();
  await pickProvider(drawer, provider);
  return drawer;
}

/** Read the provider API key from an environment variable, in the Connect step. */
export async function envKey(drawer: Locator, name: string): Promise<void> {
  const page = drawer.page();
  await drawer.getByRole('button', { name: /^API key source/ }).click();
  await page.getByRole('menuitem', { name: /^Read from an environment variable/ }).click();
  const input = drawer.getByPlaceholder('Environment variable name', { exact: true });
  await input.fill(name);
  await expect(input).toHaveValue(name);
}

/** Choose Custom in the wizard's Models step, and set the incoming model match. */
export async function customMatch(drawer: Locator, match: string): Promise<void> {
  await group(drawer, 'Models').locator('label').filter({ hasText: /^Custom$/ }).click();
  const input = textField(drawer, { name: 'Incoming model match', exact: true });
  await input.fill(match);
  await expect(input).toHaveValue(match);
}

/** Choose the Explicit outgoing model in the wizard's Models step, and enter its name. */
export async function explicitModel(drawer: Locator, model: string): Promise<void> {
  await segment(drawer, 'Explicit').click();
  await fillCombo(drawer, 'Explicit outgoing model', model);
}

/**
 * Fill a combobox that also accepts free text (regions, model names), and close its menu by
 * picking the typed value when the menu offers it. Never press Escape: the combobox only swallows
 * it while its menu is open, so the key can reach the drawer and raise "Discard unsaved changes?".
 */
export async function fillCombo(drawer: Locator, label: string, value: string): Promise<void> {
  const page = drawer.page();
  const box = textField(drawer, { name: label, exact: true }).first();
  await box.fill(value);
  const option = page.getByRole('option', { name: new RegExp(`(^|\\s)${escapeRegExp(value)}$`) });
  await option.first().waitFor({ state: 'visible', timeout: 1_000 }).catch(() => {});
  if (await option.count()) {
    await option.first().click();
  } else {
    // A value that is not in the catalog leaves the menu open. A click outside closes it, as it
    // would for a reader; the drawer heading is inert.
    await drawer.getByRole('heading', { level: 3 }).first().click();
  }
  await blurAll(page);
  await expect(box).toHaveAttribute('aria-expanded', 'false');
  await expect(box).toHaveValue(value);
}
