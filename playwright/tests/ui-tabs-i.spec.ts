import { lineAtLeast } from '../scripts/resolve-image.mjs';
import { test, expect, dismissWelcome, uiTabsOnly, blurAll } from '../fixtures/test';

/**
 * "UI" tab capture for the standalone shared sign-in guide:
 *   - documentation/configuration/security/authentication/shared-sign-in.md
 * Runs under CAPTURE_MODE=fixture FIXTURE=ui-tabs-i.yaml.
 *
 * The sign-in methods are mocked, so no OIDC issuer has to exist, and nothing is saved.
 *
 * Produces (light + dark per project): ui-auth-accepted-by.png.
 */
test.describe('Shared sign-in', () => {
  uiTabsOnly();

  test('accepted by', async ({ page }) => {
    test.skip(!lineAtLeast(process.env.DOC_VERSION || 'latest', '1.9'), 'Access > Authentication starts in 1.9');
    await page.route('**/api/config/resources/traffic.gateway', async route => {
      const response = await route.fetch();
      const json = await response.json();
      const gateway = json.resources.find((item: { id: string }) => item.id === 'default');
      gateway.value.oidc = {
        credentials: 'passive',
        issuer: '${ISSUER_URL}', clientId: '${CLIENT_ID}', clientSecret: '${CLIENT_SECRET}',
        redirectURI: 'http://localhost:4000/oauth/callback', scopes: ['profile', 'email'],
      };
      gateway.value.apiKey = { mode: 'permissive' };
      await route.fulfill({ response, json });
    });
    await page.route('**/api/config/resources/identity.apiKey', async route => {
      const response = await route.fetch();
      const json = await response.json();
      json.resources = [{ kind: 'identity.apiKey', id: 'alice', source: 'file', value: { metadata: { name: 'alice' } } }];
      await route.fulfill({ response, json });
    });
    await page.goto('/ui/access/authentication');
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    await page.locator('#oidc').getByRole('checkbox', { name: 'UI', exact: true }).check();
    await page.locator('#apiKey').getByRole('checkbox', { name: 'LLM', exact: true }).check();
    await expect(page.getByText('Needs SSO', { exact: true })).toBeVisible();
    await expect(page.getByText('Needs API keys', { exact: true })).toBeVisible();
    await blurAll(page, { x: 700, y: 20 });
    await expect(page).toHaveScreenshot('ui-auth-accepted-by.png');
  });
});
