import { test, expect, dismissWelcome, stepFormsOnly, blurAll, textField, dropdownValue } from '../fixtures/test';

/**
 * Drawer captures for the "UI" tabs of the standalone quickstarts:
 *   - quickstart/mcp.md               "Add the MCP server"
 *   - quickstart/non-agentic-http.md  "Add a route to httpbin"
 *
 * Runs under CAPTURE_MODE=fixture FIXTURE=quickstart.yaml. The drawers are filled in with the
 * values from each guide's steps but NEVER saved, so the fixture is unchanged between runs.
 *
 * 1.9 and later only. The 1.8 docs keep the bare images, which were captured by hand.
 *
 * Produces (light + dark per project): ui-mcp-add-server.png, ui-traffic-add-route.png.
 */
test.describe('Quickstart UI tabs', () => {
  stepFormsOnly();

  test('add the MCP server', async ({ page }) => {
    await page.goto('/ui/mcp/servers');
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    await expect(page.getByRole('heading', { name: 'MCP Servers', exact: true })).toBeVisible();
    // The empty state has a second Add server button in the page body.
    await page.getByRole('button', { name: /^add server$/i }).first().click();
    const drawer = page.getByRole('dialog', { name: 'Add MCP server' });
    await textField(drawer, { name: 'Server name', exact: true }).fill('server-everything');
    await expect(dropdownValue(drawer.getByRole('combobox', { name: 'Server type', exact: true }))).toHaveText('MCP server');
    await textField(drawer, { name: 'URL', exact: true }).fill('http://localhost:3005/mcp');
    // Park the pointer on the drawer title so no button keeps a hover state.
    await blurAll(page, { x: 600, y: 36 });
    await expect(page).toHaveScreenshot('ui-mcp-add-server.png');
  });

  test('add a route to httpbin', async ({ page }) => {
    // Tall enough to show the backend host, which is the last value that the steps fill in.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/ui/traffic/routes');
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    await expect(page.getByRole('heading', { name: 'Traffic Routes', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /add route/i }).first().click();
    const drawer = page.getByRole('dialog');
    const gateway = drawer.getByRole('combobox', { name: 'Gateway', exact: true });
    await gateway.click();
    await page.getByRole('option', { name: /httpbin/ }).click();
    await expect(dropdownValue(gateway)).toHaveText(/httpbin/);
    await drawer.getByPlaceholder('api', { exact: true }).fill('httpbin');
    await drawer.getByRole('button', { name: 'Add backend' }).click();
    const host = drawer.getByPlaceholder('localhost:8080', { exact: true });
    await host.fill('127.0.0.1:8000');
    await blurAll(page, { x: 600, y: 36 });
    await expect(host).toBeInViewport();
    await expect(page).toHaveScreenshot('ui-traffic-add-route.png');
  });
});
