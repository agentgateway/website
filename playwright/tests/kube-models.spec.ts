import { test, expect, blurAll, sortTableRows, stepFormsOnly, textField } from '../fixtures/test';

/**
 * Kubernetes (xds) captures of the LLM > Models and Access > Client Setup pages, for
 * assets/agw-docs/pages/observability/ui.md, 1.9 and later.
 *
 * Like kube-readonly.spec.ts, this attaches to a live proxy's UI. It also needs the models in
 * fixtures/kube-models.yaml. Apply them after the kube-readonly captures, because the overview
 * counts models:
 *
 *   kubectl apply --server-side --force-conflicts -f fixtures/kube-models.yaml
 *   kubectl port-forward deployment/agentgateway-proxy -n agentgateway-system 15000:15000 &
 *   UI_BASE_URL=http://localhost:15000 npm run test:kube-models
 */

// Empty space beside the logo, outside every link and button.
const PARK = { x: 8, y: 8 };

test.describe('Kubernetes UI: models and client setup', () => {
  stepFormsOnly();

  test('kube models', async ({ page }) => {
    await page.goto('/ui/llm/models');
    await expect(page.getByRole('row', { name: /openai-models/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /balanced/ })).toBeVisible();
    await sortTableRows(page);
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('agentgateway-ui-kube-models.png', { fullPage: true });
  });

  // "Generate LLM client settings", steps 2 to 5. The proxy does not know its external address,
  // so the page asks for the base URL.
  test('kube client setup', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 780 });
    await page.goto('/ui/access/client-setup');
    await page.getByRole('button', { name: 'Codex CLI', exact: true }).click();
    const model = textField(page, { name: 'Model', exact: true });
    await model.click();
    await page.getByRole('option', { name: 'gpt-4o-mini', exact: true }).click();
    await textField(page, { name: /gateway base url/i }).fill('https://ai.example.com');
    await expect(page.getByText(/https:\/\/ai\.example\.com\/v1/).first()).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('agentgateway-ui-kube-client-setup.png');
  });
});
