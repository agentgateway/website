import { test, expect, dismissWelcome, savedMessageGone, stepFormsOnly, dropdownValue } from '../fixtures/test';

/**
 * LLM Playground capture for the Anthropic tab of the LLM quickstart: the prompt from the guide,
 * and the reply that proves the request reached the provider. Runs under CAPTURE_MODE=llm with
 * LLM_CONFIG=llm-anthropic-config.yaml, so a local mock answers the Anthropic Messages API.
 *
 * 1.9 and later only. The 1.8 docs keep the bare image, which was captured by hand.
 *
 * Produces ui-llm-playground-anthropic.png. The guide has no dark image for this tab, so
 * docs-image-map.json publishes only the light one.
 */
test.describe('LLM playground, Anthropic', () => {
  stepFormsOnly();

  test('returns a chat completion', async ({ page }) => {
    await page.goto('/ui/llm/playground');
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    // As in llm-playground.spec.ts: allow the playground origin, then let the gateway reload.
    const applyCors = page.getByRole('button', { name: /apply cors/i });
    if (await applyCors.count()) {
      await applyCors.click();
      await expect(applyCors).toBeHidden();
      await page.waitForTimeout(2_000);
    }

    await expect(dropdownValue(page.getByRole('combobox', { name: 'Model', exact: true }))).toHaveText(/claude-haiku-4-5/);

    await page.getByPlaceholder(/ask a test question/i).fill('Reply with exactly: Anthropic through agentgateway works');
    await page.getByRole('button', { name: /^send$/i }).click();

    // The latency badge appears when the reply is complete. It is the only text that changes
    // between runs, so set a fixed value.
    const latency = page.getByText(/^\d+\s*ms$/);
    await expect(latency.first()).toBeVisible({ timeout: 25_000 });
    // The prompt has the same words, so look for them twice. The reply can be split across
    // elements, so read the page text instead of one element.
    await expect
      .poll(async () => (await page.locator('body').innerText()).split('Anthropic through agentgateway works').length - 1)
      .toBeGreaterThanOrEqual(2);
    await latency.evaluateAll((els) => els.forEach((el) => (el.textContent = '28 ms')));
    await savedMessageGone(page);
    await expect(page).toHaveScreenshot('ui-llm-playground-anthropic.png', { fullPage: true });
  });
});
