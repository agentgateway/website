import { type Page } from '@playwright/test';
import { test, expect, blurAll, continueStep, dropdownValue, envKey, openAddModel, stepFormsOnly, textField } from '../fixtures/test';

/**
 * Captures for the standalone "Launch the UI" guide (assets/agw-docs/standalone/setup/ui/launch.md),
 * 1.9 and later: "Save changes from the UI" and "Generate client settings".
 *
 * Runs under CAPTURE_MODE=gateway FIXTURE=client-setup.yaml. The pages open on the gateway port
 * rather than the admin port, because Client Setup builds its commands from the browser's address.
 * The one save in here is a save that agentgateway rejects, so the fixture stays unchanged.
 *
 * Produces (light + dark): ui-save-failed.png, ui-reload-failed.png, ui-client-setup.png,
 * ui-client-setup-codex.png, ui-client-setup-defaults.png, ui-client-setup-oidc.png,
 * ui-client-setup-browser-sign-in.png.
 */
test.use({ baseURL: 'http://localhost:4000' });

const LLM_URL = 'https://ai.example.com';
const MCP_URL = 'https://mcp.example.com';
const ISSUER = 'https://keycloak.example.com/realms/agentgateway';
// Empty space beside the logo, outside every link and button.
const PARK = { x: 8, y: 8 };

async function openSettings(page: Page) {
  await page.goto('/ui/settings/client-setup');
  await expect(page.getByRole('heading', { name: 'Client Setup', exact: true })).toBeVisible();
}

async function openClient(page: Page, client: string) {
  await page.goto('/ui/access/client-setup');
  await page.getByRole('button', { name: client, exact: true }).click();
  await expect(page.getByRole('heading', { name: `Connect ${client}`, exact: true })).toBeVisible();
}

async function pickModel(page: Page, name: string) {
  const model = page.getByRole('combobox', { name: 'Model', exact: true });
  await model.click();
  await page.getByRole('option', { name: new RegExp(name) }).first().click();
  await expect(dropdownValue(model)).toContainText(name);
}

test.describe('Launch the UI: saving and client setup', () => {
  stepFormsOnly();

  // "Save changes from the UI": the environment variable is not set in the container, so
  // agentgateway rejects the model.
  test('save failed', async ({ page }) => {
    const drawer = await openAddModel(page, 'OpenAI');
    await envKey(drawer, 'OPENAI_API_KEY');
    await continueStep(drawer);
    await drawer.getByRole('button', { name: 'Save model', exact: true }).click();
    await expect(drawer.getByText('Save failed', { exact: true })).toBeVisible();
    await expect(drawer.getByText(/OPENAI_API_KEY.*environment variable not found/)).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-save-failed.png');
  });

  // "Save changes from the UI": the banner after a rejected reload. The state comes from the real
  // runtime response with one field changed, because breaking the mounted file depends on file
  // watch events, which Docker Desktop does not always deliver.
  test('reload failed', async ({ page }) => {
    await page.route('**/api/runtime', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      // Fail here, not in the image, if the field moves.
      expect(json.configReload).toHaveProperty('synchronized');
      json.configReload.synchronized = false;
      await route.fulfill({ response, json });
    });
    await page.goto('/ui/llm/models');
    await expect(page.getByText('Configuration reload failed', { exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'gpt-4o-mini' }).first()).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-reload-failed.png');
  });

  // "Generate client settings", step 2: the clients to choose from.
  test('client list', async ({ page }) => {
    await page.goto('/ui/access/client-setup');
    await expect(page.getByRole('button', { name: 'MCP Inspector', exact: true })).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-client-setup.png');
  });

  // "Generate client settings", steps 3 to 5: one client with both of its sections.
  test('client instructions', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    await openClient(page, 'Codex CLI');
    await pickModel(page, 'gpt-4o-mini');
    await expect(textField(page, { name: /server name/i })).toHaveValue('agentgateway');
    await expect(page.getByText(/codex mcp add 'agentgateway' --url 'http:\/\/localhost:4000\/mcp'/)).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-client-setup-codex.png');
  });

  // "Set defaults for your users", UI tab: both URLs, before Save. Tall enough to show the button.
  test('gateway addresses', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 960 });
    await openSettings(page);
    await textField(page, { name: /llm gateway url/i }).fill(LLM_URL);
    await textField(page, { name: /mcp gateway url/i }).fill(MCP_URL);
    await blurAll(page, PARK);
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeInViewport();
    await expect(page).toHaveScreenshot('ui-client-setup-defaults.png');
  });

  // "Configure OIDC for LLM clients", step 4, UI tab: the client ID, the passing check, and both
  // endpoint URLs. Only this section of the page, so that the image stays readable.
  test('browser sign-in settings', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1400 });
    await openSettings(page);
    await textField(page, { name: /client id/i }).fill('agentgateway-cli');
    await expect(page.getByText('Token validation on the LLM settings accepts sign-ins from this app.')).toBeVisible();
    await page.locator('summary', { hasText: 'Advanced sign-in settings' }).click();
    await textField(page, { name: /^authorization url/i }).fill(`${ISSUER}/protocol/openid-connect/auth`);
    await textField(page, { name: /^token url/i }).fill(`${ISSUER}/protocol/openid-connect/token`);
    await blurAll(page, PARK);
    const section = page.locator('section.policy-page-section', { hasText: 'Browser sign-in (optional)' });
    await expect(section).toHaveScreenshot('ui-client-setup-oidc.png');
  });

  // "Configure OIDC for LLM clients", step 5: Codex CLI with Browser sign-in, after the settings
  // from the guide are saved. They are added to the runtime response instead of to the fixture, so
  // that the captures above show the page before those settings exist.
  test('browser sign-in instructions', async ({ page }) => {
    await page.route('**/api/runtime', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      expect(json).toHaveProperty('ui.configStoreMode');
      json.ui.clientSetup = {
        llm: {
          baseUrl: LLM_URL,
          oauth: {
            clientId: 'agentgateway-cli',
            issuer: ISSUER,
            authorizationUrl: `${ISSUER}/protocol/openid-connect/auth`,
            tokenUrl: `${ISSUER}/protocol/openid-connect/token`,
            scopes: ['openid', 'offline_access'],
          },
        },
        mcp: { baseUrl: MCP_URL },
      };
      await route.fulfill({ response, json });
    });
    await page.setViewportSize({ width: 1280, height: 1000 });
    await openClient(page, 'Codex CLI');
    await expect(page.getByText('Browser sign-in', { exact: true })).toBeVisible();
    await pickModel(page, 'gpt-4o-mini');
    await expect(page.getByText(/client_id = "agentgateway-cli"/)).toBeVisible();
    // Fold the MCP section, which this step does not use, so that the whole Models section fits.
    await page.locator('summary', { hasText: 'MCP tools' }).click();
    await expect(page.getByText(/codex mcp add/).first()).toBeHidden();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-client-setup-browser-sign-in.png');
  });
});
