import {
  test, expect, dismissWelcome, stepFormsOnly, blurAll, openModels, openAddModel, pickProvider, envKey,
  continueStep, customMatch, explicitModel, fillCombo, scrollDrawerTop, dropdownValue, segment, textField,
} from '../fixtures/test';

// The empty table area behind the drawer, so no button keeps a hover shade or shows its tooltip.
const PARK = { x: 5, y: 700 };

/**
 * "UI" tab captures for the standalone LLM provider, LLM client, and web UI guides:
 *   content/docs/standalone/main/integrations/llm/providers/ (azure, bedrock, custom, vertex,
 *   multiple-llms), the LLM client guides that reuse
 *   assets/agw-docs/standalone/llm/clients/ui-openai-port-3000.md, the Ollama guide
 *   (assets/agw-docs/pages/agentgateway/llm/providers/ollama-standalone.md), and the web UI
 *   guides under content/docs/standalone/main/integrations/web-uis/.
 *
 * Runs under CAPTURE_MODE=fixture FIXTURE=ui-tabs-c.yaml (scripts/serve-fixture-ui.sh): one
 * OpenAI "*" model, no gateways, no LLM port, no shared providers. No backends run.
 *
 * Every drawer is filled in with the guide's values and NEVER saved, so the fixture is unchanged
 * between runs and no provider, key, or cloud credential is contacted. The values match each
 * guide's YAML example, so the image and the YAML describe the same thing. If a guide changes a
 * value, change it here too.
 *
 * Add model is a wizard with one open step at a time: Provider, Connect, Models. A folded step shows
 * a one-line summary, such as the provider's name or "Env var OPENAI_API_KEY". So a guide that keeps
 * the defaults in Connect gets the Models step, whose summaries also show the provider and the key.
 * A guide whose point is a Connect field (the Azure resource, the Bedrock region and endpoint, the
 * custom provider's base URL) gets the Connect step, because its summary leaves those values out.
 *
 * Produces (light + dark per project): ui-llm-add-provider.png, ui-llm-settings-port.png,
 * ui-llm-add-model-azure-foundry.png, ui-llm-add-model-bedrock-runtime.png,
 * ui-llm-add-model-vertex-explicit.png, ui-llm-add-model-custom-perplexity.png,
 * ui-llm-add-model-anthropic-wildcard.png, ui-llm-add-model-step-{provider,connect,models}.png,
 * ui-llm-add-model-<provider>-prefix.png (17 providers).
 */

test.describe('LLM provider, client, and web UI tabs', () => {
  stepFormsOnly();

  // providers/multiple-llms.md, "Reusable provider configuration" UI tab: the shared openai-prod
  // provider with OPENAI_API_KEY from the environment, before Save provider.
  test('add provider', async ({ page }) => {
    await openModels(page);
    await page.getByRole('button', { name: 'Add provider', exact: true }).first().click();
    const drawer = page.getByRole('dialog', { name: 'Add provider' });
    await expect(drawer.getByRole('heading', { name: 'Add provider', exact: true })).toBeVisible();
    await pickProvider(drawer, 'OpenAI');
    const name = textField(drawer, { name: 'Provider name', exact: true });
    await name.fill('openai-prod');
    await envKey(drawer, 'OPENAI_API_KEY');
    await blurAll(page, PARK);
    await expect(name).toHaveValue('openai-prod');
    await expect(page).toHaveScreenshot('ui-llm-add-provider.png', { animations: 'disabled' });
  });

  // agw-docs/standalone/llm/clients/ui-openai-port-3000.md, step 3 (reused by the continue,
  // curl, cursor, devin, github-copilot, and openai-sdk client guides and the goose, librechat,
  // and open-webui guides), and ollama-standalone.md step 3: Gateway Overview > LLM > Settings,
  // Port 3000.
  test('LLM settings port', async ({ page }) => {
    await page.goto('/ui/');
    await dismissWelcome(page);
    await expect(page.getByRole('heading', { name: 'Gateway Overview' })).toBeVisible();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Settings' });
    const port = drawer.getByRole('spinbutton', { name: /^Port/ }).or(textField(drawer, { name: /^Port/ }));
    await expect(port).toBeVisible();
    await port.fill('3000');
    await blurAll(page, PARK);
    await expect(port).toHaveValue('3000');
    await expect(page).toHaveScreenshot('ui-llm-settings-port.png', { animations: 'disabled' });
  });

  // providers/azure.md, "Configuration" UI tab, matching the Foundry (implicit auth) example, at
  // the Connect step: Default credentials, resource name, Foundry resource type, project name.
  test('add model azure foundry', async ({ page }) => {
    const drawer = await openAddModel(page, 'Azure');
    await expect(dropdownValue(drawer.getByRole('combobox', { name: 'Azure credentials', exact: true }))).toHaveText(/Default/);
    await textField(drawer, { name: 'Azure resource name', exact: true }).fill('your-resource-name');
    const type = drawer.getByRole('combobox', { name: 'Azure resource type', exact: true });
    await type.click();
    await page.getByRole('option', { name: /Foundry/ }).click();
    const project = textField(drawer, { name: 'Azure project name', exact: true });
    await project.fill('your-project-name');
    await blurAll(page, PARK);
    await expect(dropdownValue(type)).toHaveText(/Foundry/);
    await expect(project).toHaveValue('your-project-name');
    await expect(page).toHaveScreenshot('ui-llm-add-model-azure-foundry.png', { animations: 'disabled' });
  });

  // providers/bedrock.md, "Configuration" UI tab (and the "Bedrock Mantle" UI tab), at the Connect
  // step: Ambient credentials, us-west-2, Prefer Runtime.
  test('add model bedrock runtime', async ({ page }) => {
    const drawer = await openAddModel(page, 'Amazon Bedrock');
    await expect(segment(drawer, 'Ambient')).toBeChecked();
    await fillCombo(drawer, 'AWS region', 'us-west-2');
    await expect(dropdownValue(drawer.getByRole('combobox', { name: 'Bedrock endpoint', exact: true }))).toHaveText(/Prefer Runtime/);
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-add-model-bedrock-runtime.png', { animations: 'disabled' });
  });

  // integrations/llm-clients/claude-code.md, Anthropic UI tab, at the Models step: the * match, with
  // ANTHROPIC_API_KEY in the Connect summary. Claude Code sends bare model names, so this guide
  // replaces the default anthropic/* match.
  test('add model anthropic wildcard', async ({ page }) => {
    const drawer = await openAddModel(page, 'Anthropic');
    await envKey(drawer, 'ANTHROPIC_API_KEY');
    await continueStep(drawer);
    await customMatch(drawer, '*');
    await blurAll(page, PARK);
    await expect(drawer.getByText('ANTHROPIC_API_KEY')).toBeVisible();
    await expect(page).toHaveScreenshot('ui-llm-add-model-anthropic-wildcard.png', { animations: 'disabled' });
  });

  // providers/vertex.md, "Configuration" UI tab, at the Models step: the gemini-2.5-flash match and
  // the explicit outgoing model. The project and region are filled in too, in the folded Connect step.
  test('add model vertex explicit', async ({ page }) => {
    const drawer = await openAddModel(page, 'Gemini Enterprise (GCP Vertex)');
    await expect(dropdownValue(drawer.getByRole('combobox', { name: 'Google credentials', exact: true }))).toHaveText(/Application Default Credentials/);
    await textField(drawer, { name: 'Vertex project', exact: true }).fill('my-project-id');
    await fillCombo(drawer, 'Vertex region', 'us-west2');
    await continueStep(drawer);
    await customMatch(drawer, 'gemini-2.5-flash');
    await explicitModel(drawer, 'google/gemini-2.5-flash-lite-preview-06-17');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-add-model-vertex-explicit.png', { animations: 'disabled' });
  });

  // providers/custom.md, "Configuring a custom provider" UI tab, at the Connect step: the key, the
  // base URL, and the default Chat completions format. The list of formats runs below the fold.
  test('add model custom perplexity', async ({ page }) => {
    const drawer = await openAddModel(page, 'Custom');
    await envKey(drawer, 'PERPLEXITY_API_KEY');
    const baseUrl = textField(drawer, { name: 'Base URL', exact: true });
    await baseUrl.fill('https://api.perplexity.ai');
    await expect(drawer.getByRole('checkbox', { name: 'Chat completions (/chat/completions)' })).toBeChecked();
    await scrollDrawerTop(drawer);
    await blurAll(page, PARK);
    await expect(baseUrl).toHaveValue('https://api.perplexity.ai');
    await expect(page).toHaveScreenshot('ui-llm-add-model-custom-perplexity.png', { animations: 'disabled' });
  });

  // Each step of the Add model wizard, with OpenAI, for guides that walk through all three.
  test('add model wizard steps', async ({ page }) => {
    await openModels(page);
    await page.getByRole('button', { name: 'Add model', exact: true }).first().click();
    const drawer = page.getByRole('dialog', { name: 'Add model' });
    await expect(drawer.getByRole('button', { name: /(^|\s)OpenAI$/ }).first()).toBeVisible();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-add-model-step-provider.png', { animations: 'disabled' });

    await pickProvider(drawer, 'OpenAI');
    await envKey(drawer, 'OPENAI_API_KEY');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-add-model-step-connect.png', { animations: 'disabled' });

    await continueStep(drawer);
    await expect(segment(drawer, 'All models')).toBeChecked();
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-add-model-step-models.png', { animations: 'disabled' });
  });

  // providers/<provider>.md, "Configuration" UI tab (and agw-docs/standalone/llm/providers/meta.md):
  // the Models step on All models, which matches <provider>/* and strips the prefix. The folded steps
  // above it show the provider and its env var.
  const PREFIX_PROVIDERS: { label: string; prefix: string; envVar: string }[] = [
    { label: 'OpenAI', prefix: 'openai', envVar: 'OPENAI_API_KEY' },
    { label: 'Anthropic', prefix: 'anthropic', envVar: 'ANTHROPIC_API_KEY' },
    { label: 'Gemini', prefix: 'gemini', envVar: 'GEMINI_API_KEY' },
    { label: 'Baseten', prefix: 'baseten', envVar: 'BASETEN_API_KEY' },
    { label: 'Cerebras', prefix: 'cerebras', envVar: 'CEREBRAS_API_KEY' },
    { label: 'Cohere', prefix: 'cohere', envVar: 'COHERE_API_KEY' },
    { label: 'DeepInfra', prefix: 'deepinfra', envVar: 'DEEPINFRA_API_KEY' },
    { label: 'DeepSeek', prefix: 'deepseek', envVar: 'DEEPSEEK_API_KEY' },
    { label: 'Fireworks AI', prefix: 'fireworks', envVar: 'FIREWORKS_API_KEY' },
    { label: 'Groq', prefix: 'groq', envVar: 'GROQ_API_KEY' },
    { label: 'Hugging Face', prefix: 'huggingface', envVar: 'HUGGINGFACE_API_KEY' },
    { label: 'Meta', prefix: 'meta', envVar: 'META_API_KEY' },
    { label: 'Mistral AI', prefix: 'mistral', envVar: 'MISTRAL_API_KEY' },
    { label: 'OpenRouter', prefix: 'openrouter', envVar: 'OPENROUTER_API_KEY' },
    { label: 'Together AI', prefix: 'togetherai', envVar: 'TOGETHER_API_KEY' },
    { label: 'xAI (Grok)', prefix: 'xai', envVar: 'XAI_API_KEY' },
  ];

  for (const p of PREFIX_PROVIDERS) {
    test(`add model ${p.prefix} prefix`, async ({ page }) => {
      const drawer = await openAddModel(page, p.label);
      await envKey(drawer, p.envVar);
      await continueStep(drawer);
      await expect(segment(drawer, 'All models')).toBeChecked();
      await blurAll(page, PARK);
      await expect(drawer.getByText(p.envVar)).toBeVisible();
      await expect(drawer.getByText(`${p.prefix}/*`, { exact: true })).toBeVisible();
      await expect(page).toHaveScreenshot(`ui-llm-add-model-${p.prefix}-prefix.png`, { animations: 'disabled' });
    });
  }

  // agw-docs/pages/agentgateway/llm/providers/ollama-standalone.md: the Models step with the default
  // ollama/* match and the explicit outgoing model llama3.2. Connect keeps No authentication.
  test('add model ollama prefix', async ({ page }) => {
    const drawer = await openAddModel(page, 'Ollama');
    await expect(segment(drawer, 'No authentication')).toBeChecked();
    await continueStep(drawer);
    await customMatch(drawer, 'ollama/*');
    await explicitModel(drawer, 'llama3.2');
    await blurAll(page, PARK);
    await expect(page).toHaveScreenshot('ui-llm-add-model-ollama-prefix.png', { animations: 'disabled' });
  });
});
