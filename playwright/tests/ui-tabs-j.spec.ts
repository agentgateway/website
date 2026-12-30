import { test, expect, dismissWelcome, stepFormsOnly, blurAll } from '../fixtures/test';

/**
 * The Access pages, docs 1.9 and later: Access > API Keys and Access > Authentication, with a
 * working configuration. Both pages only load, so nothing is saved.
 *
 * Runs under CAPTURE_MODE=fixture FIXTURE=ui-tabs-j.yaml. ui-tabs-i.spec.ts captures the
 * Authentication page in the middle of the shared sign-in guide, and costs.spec.ts captures the key
 * list and the New key drawer of the virtual keys guide.
 *
 * Produces (light + dark per project): ui-tour-api-keys.png, ui-tour-authentication.png.
 */
test.describe('Access pages', () => {
  stepFormsOnly();

  test('API keys', async ({ page }) => {
    await page.goto('/ui/access/api-keys');
    await dismissWelcome(page);
    await expect(page.getByRole('heading', { name: 'API Keys', exact: true })).toBeVisible();
    await expect(page.getByRole('row', { name: /^alice\b.*No budget/ })).toBeVisible();
    // The budget usage loads after the list.
    await expect(page.getByRole('row', { name: /^ci-pipeline\b.*gpt-5\*.*daily-spend \$0 \/ \$5/ })).toBeVisible();
    await expect(page.getByText('Accepted', { exact: true })).toHaveCount(2);
    await blurAll(page, { x: 700, y: 20 });
    await expect(page).toHaveScreenshot('ui-tour-api-keys.png');
  });

  test('authentication', async ({ page }) => {
    await page.goto('/ui/access/authentication');
    await dismissWelcome(page);
    await expect(page.getByRole('heading', { name: 'Authentication', exact: true })).toBeVisible();
    const apiKey = page.locator('#apiKey');
    await expect(apiKey.getByRole('checkbox', { name: 'LLM', exact: true })).toBeChecked();
    await expect(apiKey.getByRole('checkbox', { name: 'MCP', exact: true })).toBeChecked();
    await expect(page.getByText('Needs API keys', { exact: true })).toHaveCount(2);
    await blurAll(page, { x: 700, y: 20 });
    await expect(page).toHaveScreenshot('ui-tour-authentication.png');
  });
});
