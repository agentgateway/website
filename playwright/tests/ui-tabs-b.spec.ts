import { type Locator, type Page } from '@playwright/test';
import {
  test, expect, dismissWelcome, stepFormsOnly, blurAll, openModels, openAddModel, envKey, continueStep, customMatch,
  explicitModel, fillCombo, scrollDrawerTo, segment, textField, group,
} from '../fixtures/test';

// The dimmed page behind the drawer, so no button keeps a hover shade or shows its tooltip.
const PARK = { x: 5, y: 700 };

/**
 * "UI" tab captures for the standalone LLM core guides (docs 1.7 and later):
 *   - llm/about.md (the shared model-exposure-patterns.md snippet): Provider prefix, Exact model
 *     name, Catch-all, and Custom model name (the Add model drawer). The Provider prefix capture
 *     (ui-llm-model-prefixed.png) is reused by llm/api-keys.md. The Catch-all capture
 *     (ui-llm-model-passthrough.png) is reused by the OpenAI `*` steps in llm-clients/codex.md,
 *     web-uis/chatbot-ui.md, and agw-docs/standalone/llm/clients/ui-openai-port-3000.md.
 *   - llm/virtual-models.md: Weighted, Failover, and Conditional routing (Add virtual model).
 *   - llm/transformations.md: the request and the final transformation (Edit model).
 *   - llm/cost-controls/budget-limits/per-key.md: a key with a budget, and a key's model access.
 *   - assets/agw-docs/standalone/cost-catalog.md: the Add custom cost drawer.
 *
 * Runs under CAPTURE_MODE=fixture FIXTURE=ui-tabs-b.yaml. The fixture has the models that the
 * virtual model dropdowns list, the "*" model that the transformation steps edit, strict API key
 * auth with no keys, and a config.database so the Budgets section is available.
 *
 * Every drawer is filled in and NEVER saved, so the fixture is unchanged between captures and
 * runs. The values match each section's YAML example, so the image and the YAML on the page
 * describe the same thing.
 *
 * Produces (light + dark): ui-llm-model-passthrough.png, ui-llm-model-prefixed.png,
 * ui-llm-model-alias.png, ui-llm-model-exact.png, ui-llm-virtual-model-weighted.png,
 * ui-llm-virtual-model-failover.png, ui-llm-virtual-model-conditional.png,
 * ui-llm-virtual-model-conditional-rule-2.png, ui-llm-model-transformation.png,
 * ui-llm-model-final-transformation.png, ui-llm-key-budget.png, ui-llm-key-model-access.png,
 * ui-llm-costs-custom.png.
 */

/**
 * Hide the fixture's "*" model from the UI. The catch-all guide adds the first "*" model, and with
 * one already there the form shows "A model named * already exists". The transformation captures
 * need that model, so it stays in the fixture.
 */
async function withoutCatchAll(page: Page): Promise<void> {
  await page.route('**/api/config/resources/llm.model', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.resources = json.resources.filter((item: { id: string }) => item.id !== '*');
    await route.fulfill({ response, json });
  });
}

async function openAddVirtualModel(page: Page, name: string) {
  await openModels(page);
  await page.getByRole('button', { name: 'Add virtual model', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Add virtual model' });
  await textField(drawer, { name: 'Virtual model name' }).fill(name);
  return drawer;
}

/** Pick the model in a virtual model's nth Model combobox. Its label is the same in every row. */
async function pickModel(scope: Locator, index: number, model: string): Promise<void> {
  const page = scope.page();
  const box = scope.getByRole('combobox', { name: 'Model', exact: true }).nth(index);
  await box.fill(model);
  await page.getByRole('option', { name: new RegExp(`(^|\\s)${model}$`) }).first().click();
  await expect(box).toHaveValue(model);
  await expect(box).toHaveAttribute('aria-expanded', 'false');
}

/**
 * Replace a CEL editor's content. The Condition fields are Monaco editors: their "Editor
 * content" textbox sits under Monaco's view layer, which intercepts the click, so click the
 * editor itself. insertText replaces the selection without Monaco's bracket auto-closing.
 */
async function fillCel(page: Page, editor, value: string): Promise<void> {
  await editor.click();
  // Select the (single-line) default condition with Home, Shift+End. Not Ctrl/Cmd+A: the
  // projects emulate Desktop Chrome's Windows user agent, so Monaco binds Ctrl while
  // ControlOrMeta sends Cmd on macOS, and the value is appended instead of replacing it.
  await expect(editor).toHaveClass(/\bfocused\b/);
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  await page.keyboard.insertText(value);
  await expect(editor.locator('.view-lines')).toHaveText(value);
}

async function openTransformations(page: Page, section: 'Transformation' | 'Final transformation') {
  await openModels(page);
  await page.getByRole('row', { name: /^(OpenAI )?\* / }).getByRole('button', { name: 'Edit model' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit model' });
  await drawer.getByRole('button', { name: /^Advanced/ }).click();
  await drawer.getByRole('button', { name: new RegExp(`^${section} `) }).click();
  return drawer;
}

/** Fill the field rows of the open transformation section. */
async function fillFields(drawer: Locator, rows: Array<[field: string, expression: string]>): Promise<void> {
  const names = drawer.getByRole('textbox', { name: 'Field name', exact: true });
  const values = drawer.getByRole('textbox', { name: 'CEL expression', exact: true });
  for (const [i, [name, expression]] of rows.entries()) {
    if (i > 0) await drawer.getByRole('button', { name: 'Add field', exact: true }).click();
    await names.nth(i).fill(name);
    await values.nth(i).fill(expression);
  }
}

async function openNewKey(page: Page) {
  await page.goto('/ui/access/api-keys');
  await dismissWelcome(page);
  await page.getByRole('button', { name: 'New key' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Create global API key' });
  await expect(drawer).toBeVisible();
  return drawer;
}

async function customKey(page: Page, drawer, name: string, value: string): Promise<void> {
  await textField(drawer, { name: 'Name', exact: true }).fill(name);
  await drawer.getByRole('combobox', { name: 'Key value' }).click();
  await page.getByRole('option', { name: 'Use custom key' }).click();
  await drawer.getByRole('textbox', { name: 'Key value' }).fill(value);
}

test.describe('UI tabs: LLM core', () => {
  stepFormsOnly();

  // llm/about.md, "Catch-all" (also referenced from codex, chatbot-ui, and
  // ui-openai-port-3000.md), at the Models step: OpenAI, "*", env var.
  test('model passthrough', async ({ page }) => {
    await withoutCatchAll(page);
    const drawer = await openAddModel(page, 'OpenAI');
    await envKey(drawer, 'OPENAI_API_KEY');
    await continueStep(drawer);
    await customMatch(drawer, '*');
    await expect(segment(drawer, 'Same as requested')).toBeChecked();
    await expect(drawer.getByText(/already exists/)).toHaveCount(0);
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-model-passthrough.png');
  });

  // llm/about.md, "Provider prefix" (also referenced from llm/api-keys.md), at the Models step: All
  // models, which matches openai/* and strips the prefix.
  test('model prefixed passthrough', async ({ page }) => {
    const drawer = await openAddModel(page, 'OpenAI');
    await envKey(drawer, 'OPENAI_API_KEY');
    await continueStep(drawer);
    await expect(segment(drawer, 'All models')).toBeChecked();
    await expect(drawer.getByText('openai/*', { exact: true })).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-model-prefixed.png');
  });

  // llm/about.md, "Custom model name": fast, with gpt-5.4-nano as the explicit model.
  test('model alias', async ({ page }) => {
    const drawer = await openAddModel(page, 'OpenAI');
    await envKey(drawer, 'OPENAI_API_KEY');
    await continueStep(drawer);
    await customMatch(drawer, 'fast');
    await explicitModel(drawer, 'gpt-5.4-nano');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-model-alias.png');
  });

  // llm/about.md, "Exact model name": OpenAI, One model, gpt-5.6-luna, env var.
  test('model exact name', async ({ page }) => {
    const drawer = await openAddModel(page, 'OpenAI');
    await envKey(drawer, 'OPENAI_API_KEY');
    await continueStep(drawer);
    await segment(drawer, 'One model').click();
    await fillCombo(drawer, 'Model name', 'gpt-5.6-luna');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-model-exact.png');
  });

  // llm/about.md, "Provider prefix": Anthropic gets the anthropic/* match and strips the prefix.
  // Not a docs image; it checks the claim in the step.
  test('model provider prefix anthropic', async ({ page }) => {
    const drawer = await openAddModel(page, 'Anthropic');
    await envKey(drawer, 'ANTHROPIC_API_KEY');
    await continueStep(drawer);
    await expect(drawer.getByText('anthropic/*', { exact: true })).toBeVisible();
    await expect(drawer.getByText(/Matches, strips/)).toBeVisible();
  });

  // llm/virtual-models.md, "Weighted routing": smart, 90/10 between primary and fallback.
  test('virtual model weighted', async ({ page }) => {
    const drawer = await openAddVirtualModel(page, 'smart');
    const targets = group(drawer, 'Weighted targets');
    await pickModel(targets, 0, 'gpt-4o-primary');
    const weights = targets.getByRole('spinbutton', { name: 'Weight' });
    await weights.nth(0).fill('90');
    await targets.getByRole('button', { name: 'Add target', exact: true }).click();
    await pickModel(targets, 1, 'gpt-4o-fallback');
    await weights.nth(1).fill('10');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-virtual-model-weighted.png');
  });

  // llm/virtual-models.md, "Failover routing": resilient, primary then a two-model fallback step.
  test('virtual model failover', async ({ page }) => {
    const drawer = await openAddVirtualModel(page, 'resilient');
    await segment(drawer, 'Failover').click();
    const steps = group(drawer, 'Try in order');
    await pickModel(steps, 0, 'claude-primary');
    await drawer.getByRole('button', { name: 'Add fallback', exact: true }).click();
    await pickModel(steps, 1, 'claude-backup-a');
    await steps.getByRole('button', { name: 'Add a model to this step' }).last().click();
    await pickModel(steps, 2, 'claude-backup-b');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-virtual-model-failover.png');
  });

  // llm/virtual-models.md, "Conditional routing": adaptive, free -> openai-fast, pro ->
  // openai-smart. Two captures, one per rule that the steps add.
  test('virtual model conditional', async ({ page }) => {
    const drawer = await openAddVirtualModel(page, 'adaptive');
    await segment(drawer, 'Conditional').click();
    const rules = group(drawer, 'Rules');
    // Pick the model BEFORE typing the condition, so that the CEL suggestions never cover the list.
    await pickModel(rules, 0, 'openai-fast');
    await fillCel(page, rules.locator('.monaco-editor').nth(0), 'request.headers["x-tier"] == "free"');
    await drawer.getByRole('heading', { name: 'Add virtual model' }).click();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-virtual-model-conditional.png');

    await rules.getByRole('button', { name: 'Add rule', exact: true }).click();
    await pickModel(rules, 1, 'openai-smart');
    await fillCel(page, rules.locator('.monaco-editor').nth(1), 'request.headers["x-tier"] == "pro"');
    await drawer.getByRole('heading', { name: 'Add virtual model' }).click();
    await scrollDrawerTo(drawer, rules);
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-virtual-model-conditional-rule-2.png');
  });

  // llm/transformations.md, "Configure LLM request transformations": both completion limits capped at 10.
  test('model transformation', async ({ page }) => {
    const drawer = await openTransformations(page, 'Transformation');
    await fillFields(drawer, [
      ['max_tokens', 'min(llmRequest.max_tokens, 10)'],
      ['max_completion_tokens', 'min(llmRequest.max_completion_tokens, 10)'],
    ]);
    await scrollDrawerTo(drawer, drawer.getByRole('button', { name: /^Advanced/ }));
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-model-transformation.png');
  });

  // llm/transformations.md, "Transform requests after provider conversion": finalTransformation fields.
  test('model final transformation', async ({ page }) => {
    const drawer = await openTransformations(page, 'Final transformation');
    await fillFields(drawer, [
      ['max_completion_tokens', 'min(llmRequest.max_completion_tokens, 10)'],
      ['reasoning_effort', 'fail("remove")'],
    ]);
    await scrollDrawerTo(drawer, drawer.getByRole('button', { name: /^Advanced/ }));
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-model-final-transformation.png');
  });

  // llm/cost-controls/budget-limits/per-key.md, "Step 2", UI tab: the team-a key and its
  // daily-spend budget.
  test('key with budget', async ({ page }) => {
    const drawer = await openNewKey(page);
    await customKey(page, drawer, 'team-a', 'sk-team-a-abc123def456');
    await drawer.getByRole('button', { name: /^Budgets/ }).click();
    await drawer.getByRole('button', { name: 'Add budget', exact: true }).click();
    const budget = drawer.getByRole('article');
    await textField(budget, { name: 'Name', exact: true }).fill('daily-spend');
    await textField(budget, { name: 'Rolling window' }).fill('24h');
    const amount = budget.getByRole('spinbutton', { name: 'Budget 1 amount' });
    await amount.fill('0.008');
    await segment(budget, 'USD').click();
    await segment(budget, /^Block requests/).click();
    await amount.blur();
    await expect(segment(budget, /^Block requests/)).toBeChecked();
    await scrollDrawerTo(drawer, drawer.getByRole('button', { name: /^Budgets/ }));
    await expect(page).toHaveScreenshot('ui-llm-key-budget.png');
  });

  // llm/cost-controls/budget-limits/per-key.md, "Limit model access per key": gpt-5* and
  // claude-sonnet-5. Uses New key (the step's alternative), since the fixture has no team-a key.
  test('key model access', async ({ page }) => {
    const drawer = await openNewKey(page);
    await customKey(page, drawer, 'team-a', 'sk-team-a-abc123def456');
    await drawer.getByRole('button', { name: /^Model access/ }).click();
    await segment(drawer, 'Selected models').click();
    for (const pattern of ['gpt-5*', 'claude-sonnet-5']) {
      const input = drawer.getByRole('textbox').last();
      await input.fill(pattern);
      await drawer.getByRole('button', { name: 'Add', exact: true }).last().click();
      await expect(drawer.getByText(pattern, { exact: true })).toBeVisible();
    }
    await drawer.getByRole('textbox').last().blur();
    await expect(page).toHaveScreenshot('ui-llm-key-model-access.png');
  });

  // assets/agw-docs/standalone/cost-catalog.md, "Override catalog entries", UI tab: custom rates for
  // openai gpt-4o-mini, before Save custom rates.
  test('custom costs', async ({ page }) => {
    await page.goto('/ui/llm/costs');
    await dismissWelcome(page);
    await page.getByRole('button', { name: 'Add custom cost', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Add custom cost' });
    await fillCombo(drawer, 'Provider', 'openai');
    await fillCombo(drawer, 'Model', 'gpt-4o-mini');
    await drawer.getByRole('textbox', { name: 'Input', exact: true }).fill('0.15');
    const output = drawer.getByRole('textbox', { name: 'Output', exact: true });
    await output.fill('0.60');
    await blurAll(page, PARK);
    await expect(output).toHaveValue('0.60');
    await expect(page).toHaveScreenshot('ui-llm-costs-custom.png');
  });
});
