import { type Locator, type Page } from '@playwright/test';
import { test, expect, blurAll, stepFormsOnly, textField } from '../fixtures/test';

/**
 * Captures for the standalone "Secure the UI" guide (assets/agw-docs/standalone/setup/ui/secure.md),
 * 1.9 and later: the sign-in page, the access rules, and what a signed-in user sees. The SSO setup
 * itself is in ui-tabs-f.spec.ts, which needs no identity provider.
 *
 * Runs under CAPTURE_MODE=gateway FIXTURE=signin.yaml, on ui-gateway (port 4001), with a real
 * session from scripts/mock-oidc.mjs. alice is in the admin group and bob is not. The one save in
 * here is bob's, which the gateway rejects, so the fixture stays unchanged.
 *
 * Produces (light + dark): ui-sign-in.png, ui-settings-authorization-email.png,
 * ui-settings-authorization-group.png, ui-save-denied.png, ui-account-menu.png,
 * ui-log-settings-user.png.
 */
test.use({
  baseURL: 'http://localhost:4001',
  // The issuer's host name, which the launcher maps for the gateway, for the browser.
  launchOptions: { args: ['--host-resolver-rules=MAP keycloak.example.com 127.0.0.1'] },
});

// Empty space beside the logo, outside every link and button.
const PARK = { x: 8, y: 8 };
const USER_EXPRESSION =
  'coalesce(jwt.sub, jwt.email, apiKey["agentgateway.dev/owner"], apiKey.user, apiKey.owner, ' +
  'basicAuth.username, source.identity.namespace + "/" + source.identity.serviceAccount, source.subjectCn, null)';

/** Open a UI page as one of the mock provider's users. Each test starts without a session. */
async function signIn(page: Page, user: 'Alice Admin' | 'Bob Viewer', path: string) {
  await page.goto(path);
  await page.getByRole('link', { name: 'Sign in with SSO' }).click();
  await page.getByRole('link', { name: user }).click();
  await page.waitForURL(`**${path}`);
  await expect(page.getByRole('button', { name: `Account: ${user}` })).toBeVisible();
}

async function openAuthorization(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /^Authorization/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Authorization' });
  await expect(drawer.getByText('3 rules', { exact: true })).toBeVisible();
  return drawer;
}

test.describe('Secure the UI: sign-in and access', () => {
  stepFormsOnly();

  test('sign-in page', async ({ page }) => {
    await page.goto('/ui/');
    await expect(page.getByRole('link', { name: 'Sign in with SSO' })).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-sign-in.png');
  });

  // "Binary and Docker" > UI tab, step 8: the single email rule. The policy is replaced in the
  // response, because the fixture has the rules from the admin group steps.
  test('email rule', async ({ page }) => {
    await page.route('**/api/config/resources/ui.policy', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      const policy = json.resources.find((item: { id: string }) => item.id === 'authorization');
      policy.value = { rules: [{ allow: 'jwt.email.endsWith("@example.com")' }] };
      await route.fulfill({ response, json });
    });
    await signIn(page, 'Alice Admin', '/ui/settings/ui');
    await page.getByRole('button', { name: /^Authorization/ }).click();
    const drawer = page.getByRole('dialog', { name: 'Authorization' });
    await expect(drawer.locator('.view-lines').first()).toHaveText(/jwt\.email\.endsWith\("@example\.com"\)/);
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-settings-authorization-email.png');
  });

  // "Set up an admin group" > UI tab, step 4: the three rules.
  test('admin group rules', async ({ page }) => {
    await signIn(page, 'Alice Admin', '/ui/settings/ui');
    const drawer = await openAuthorization(page);
    await expect(drawer.locator('.view-lines').first()).toHaveText(/"agentgateway-admins"\s+in\s+jwt\.groups/);
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-settings-authorization-group.png');
  });

  // "Verify the rules", step 2: bob can open the page, but the gateway rejects the save.
  test('save denied', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await signIn(page, 'Bob Viewer', '/ui/settings/client-setup');
    await textField(page, { name: /llm gateway url/i }).fill('https://ai.example.com');
    const denied = page.waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes('/api/config/'));
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await denied).status()).toBe(403);
    await expect(page.getByText('Save failed', { exact: true })).toBeVisible();
    await expect(page.getByText('authorization failed', { exact: true })).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-save-denied.png');
  });

  // "Choose how users are identified" > UI tab, step 2. The Logs page holds an open stream, so
  // never wait for networkidle here.
  test('user attribute', async ({ page }) => {
    await signIn(page, 'Alice Admin', '/ui/llm/logs');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Log settings' });
    await drawer.locator('.monaco-editor').first().click();
    await page.keyboard.insertText(USER_EXPRESSION);
    await expect(drawer.locator('.view-lines').first()).toContainText('source.subjectCn');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-log-settings-user.png');
  });

  // "Choose how users are identified": the account menu shows the name and email claims.
  test('account menu', async ({ page }) => {
    await signIn(page, 'Alice Admin', '/ui/access/authentication');
    await page.getByRole('button', { name: 'Account: Alice Admin' }).click();
    await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-account-menu.png');
  });
});
