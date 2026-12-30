{{% steps %}}

### Step 1: Set up provider credentials

Set up credentials for the provider that you want to use. For production credential options, see the [provider reference]({{< link-hextra path="/integrations/llm/providers/" >}}).

> [!NOTE]
> Each step in this guide has a tab for the most common providers. Not all of the tabs fit on the screen at once, so scroll the tab bar to the right to reach the rest. For other providers in the UI, see the [provider reference]({{< link-hextra path="/integrations/llm/providers/" >}}).

{{< tabs >}}
{{% tab name="OpenAI" %}}
```sh
export OPENAI_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Anthropic" %}}
```sh
export ANTHROPIC_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Gemini" %}}
```sh
export GEMINI_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Vertex AI" %}}
Authenticate with Google Application Default Credentials:

```sh
gcloud auth application-default login
```
{{% /tab %}}
{{% tab name="Amazon Bedrock" %}}
Configure ambient AWS credentials:

```sh
aws configure
```
{{% /tab %}}
{{% tab name="Azure" %}}
```sh
export AZURE_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="GitHub Copilot" %}}
```sh
export GH_COPILOT_TOKEN='<your-token>'
```
{{% /tab %}}
{{% tab name="Custom" %}}
```sh
export CUSTOM_PROVIDER_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Baseten" %}}
```sh
export BASETEN_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Cerebras" %}}
```sh
export CEREBRAS_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Cohere" %}}
```sh
export COHERE_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="DeepInfra" %}}
```sh
export DEEPINFRA_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="DeepSeek" %}}
```sh
export DEEPSEEK_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Fireworks AI" %}}
```sh
export FIREWORKS_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Groq" %}}
```sh
export GROQ_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Hugging Face" %}}
```sh
export HUGGINGFACE_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Meta" %}}
Create a key in the [Meta Model API dashboard](https://dev.meta.ai/).

```sh
export META_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Mistral AI" %}}
```sh
export MISTRAL_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Ollama" %}}
Ollama does not require an API key. Make sure that Ollama is running:

```sh
ollama serve
```
{{% /tab %}}
{{% tab name="OpenRouter" %}}
```sh
export OPENROUTER_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="Together AI" %}}
```sh
export TOGETHER_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{% tab name="xAI" %}}
```sh
export XAI_API_KEY='<your-api-key>'
```
{{% /tab %}}
{{< /tabs >}}

### Step 2: Start agentgateway

You add the model from the UI in the next steps, so you can start agentgateway without a config file. When you run `agentgateway` without specifying a config, it bootstraps a basic config at `~/.config/agentgateway/config.yaml` and uses it automatically.

```sh
agentgateway
```

Example output:

```
info  app  serving UI at http://localhost:4000/ui
```

### Step 3: Enable LLM

1. Open the [agentgateway UI](http://localhost:4000/ui/).
2. On the first run, the **Welcome to Agentgateway** wizard opens. Click **Enable LLM**, and then click **Continue**.

   {{< reuse-image src="img/ui-welcome-wizard.png" srcDark="img/ui-welcome-wizard-dark.png" >}}

The **Gateway Overview** home page opens, with rows for **LLM**, **MCP**, and **Traffic**.

### Step 4: Add a model

In the **LLM** section of the navigation menu, click **Models**, and then click **Add model**. Follow the tab for your provider.

{{< version include-if="1.6.x,1.7.x,1.8.x" >}}
{{< tabs >}}
{{% tab name="OpenAI" %}}
1. For **Incoming model match**, enter `{{< reuse "agw-docs/snippets/openai-model.md" >}}`.
2. From **Provider**, select **OpenAI**.
3. For **Provider API key**, select **Env var** and enter `OPENAI_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model.png" srcDark="img/ui-llm-add-model-dark.png" >}}
{{% /tab %}}
{{% tab name="Anthropic" %}}
1. For **Incoming model match**, enter `claude-haiku-4-5`.
2. From **Provider**, select **Anthropic**.
3. For **Provider API key**, select **Env var** and enter `ANTHROPIC_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-anthropic.png" >}}
{{% /tab %}}
{{% tab name="Gemini" %}}
1. For **Incoming model match**, enter `gemini-2.5-flash`.
2. From **Provider**, select **Gemini**.
3. For **Provider API key**, select **Env var** and enter `GEMINI_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-gemini.png" >}}
{{% /tab %}}
{{% tab name="Vertex AI" %}}
1. For **Incoming model match**, enter `gemini-2.5-flash`.
2. From **Provider**, select **Gemini Enterprise (GCP Vertex)**.
3. Keep **Google credentials** set to **ADC**.
4. For **Vertex project**, enter your Google Cloud project ID. For **Vertex region**, enter `us-central1` or your region.
5. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-vertex.png" >}}
{{% /tab %}}
{{% tab name="Amazon Bedrock" %}}
1. For **Incoming model match**, enter `amazon.nova-lite-v1:0`.
2. From **Provider**, select **Amazon Bedrock**.
3. Keep **AWS credentials** set to **Ambient**.
4. For **AWS region**, enter `us-west-2` or your region.
5. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-bedrock.png" >}}
{{% /tab %}}
{{% tab name="Azure" %}}
1. For **Incoming model match**, enter `gpt-4.1`.
2. From **Provider**, select **Azure**.
3. For **Azure credentials**, select **API key**. Then select **Env var** and enter `AZURE_API_KEY`.
4. For **Azure resource name**, enter your Azure OpenAI resource name.
5. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-azure.png" >}}
{{% /tab %}}
{{% tab name="GitHub Copilot" %}}
1. For **Incoming model match**, enter `gpt-4.1`.
2. From **Provider**, select **GitHub Copilot**.
3. For **Provider API key**, select **Env var** and enter `GH_COPILOT_TOKEN`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-copilot.png" >}}
{{% /tab %}}
{{% tab name="Custom" %}}
1. For **Incoming model match**, enter `my-model`.
2. From **Provider**, select **Custom**.
3. For **Provider API key**, select **Env var** and enter `CUSTOM_PROVIDER_API_KEY`.
4. For **Base URL**, enter your provider's base URL, such as `https://llm.example.com/v1`. Keep **Chat completions** selected.
5. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-custom.png" >}}
{{% /tab %}}
{{% tab name="Baseten" %}}
1. For **Incoming model match**, enter `openai/gpt-oss-120b`.
2. From **Provider**, select **Baseten**.
3. For **Provider API key**, select **Env var** and enter `BASETEN_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-baseten.png" >}}
{{% /tab %}}
{{% tab name="Cerebras" %}}
1. For **Incoming model match**, enter `gpt-oss-120b`.
2. From **Provider**, select **Cerebras**.
3. For **Provider API key**, select **Env var** and enter `CEREBRAS_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-cerebras.png" >}}
{{% /tab %}}
{{% tab name="Cohere" %}}
1. For **Incoming model match**, enter `command-a-03-2025`.
2. From **Provider**, select **Cohere**.
3. For **Provider API key**, select **Env var** and enter `COHERE_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-cohere.png" >}}
{{% /tab %}}
{{% tab name="DeepInfra" %}}
1. For **Incoming model match**, enter `Qwen/Qwen3-32B`.
2. From **Provider**, select **DeepInfra**.
3. For **Provider API key**, select **Env var** and enter `DEEPINFRA_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-deepinfra.png" >}}
{{% /tab %}}
{{% tab name="DeepSeek" %}}
1. For **Incoming model match**, enter `deepseek-v4-flash`.
2. From **Provider**, select **DeepSeek**.
3. For **Provider API key**, select **Env var** and enter `DEEPSEEK_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-deepseek.png" >}}
{{% /tab %}}
{{% tab name="Fireworks AI" %}}
1. For **Incoming model match**, enter `accounts/fireworks/models/gpt-oss-120b`.
2. From **Provider**, select **Fireworks AI**.
3. For **Provider API key**, select **Env var** and enter `FIREWORKS_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-fireworks.png" >}}
{{% /tab %}}
{{% tab name="Groq" %}}
1. For **Incoming model match**, enter `llama-3.1-8b-instant`.
2. From **Provider**, select **Groq**.
3. For **Provider API key**, select **Env var** and enter `GROQ_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-groq.png" >}}
{{% /tab %}}
{{% tab name="Hugging Face" %}}
1. For **Incoming model match**, enter `Qwen/Qwen3-32B`.
2. From **Provider**, select **Hugging Face**.
3. For **Provider API key**, select **Env var** and enter `HUGGINGFACE_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-huggingface.png" >}}
{{% /tab %}}
{{% tab name="Meta" %}}
1. For **Incoming model match**, enter `muse-spark-1.3`, or a model that your Meta account can access.
2. From **Provider**, select **Meta**.
3. For **Provider API key**, select **Env var** and enter `META_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-meta.png" srcDark="img/ui-llm-add-model-meta-dark.png" alt="Add model form with Meta selected, muse-spark-1.3 as the incoming model match, and META_API_KEY as the credential environment variable" >}}
{{% /tab %}}
{{% tab name="Mistral AI" %}}
1. For **Incoming model match**, enter `mistral-small-latest`.
2. From **Provider**, select **Mistral AI**.
3. For **Provider API key**, select **Env var** and enter `MISTRAL_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-mistral.png" >}}
{{% /tab %}}
{{% tab name="Ollama" %}}
1. For **Incoming model match**, enter `llama3.2`.
2. From **Provider**, select **Ollama**.
3. Keep **Provider API key** set to **Unset**.
4. For **Base URL**, use `http://localhost:11434/v1` or the URL of your Ollama server.
5. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-ollama.png" >}}
{{% /tab %}}
{{% tab name="OpenRouter" %}}
1. For **Incoming model match**, enter `anthropic/claude-haiku-4.5`.
2. From **Provider**, select **OpenRouter**.
3. For **Provider API key**, select **Env var** and enter `OPENROUTER_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-openrouter.png" >}}
{{% /tab %}}
{{% tab name="Together AI" %}}
1. For **Incoming model match**, enter `meta-llama/Llama-3.3-70B-Instruct-Turbo`.
2. From **Provider**, select **Together AI**.
3. For **Provider API key**, select **Env var** and enter `TOGETHER_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-togetherai.png" >}}
{{% /tab %}}
{{% tab name="xAI" %}}
1. For **Incoming model match**, enter `grok-4.3`.
2. From **Provider**, select **xAI (Grok)**.
3. For **Provider API key**, select **Env var** and enter `XAI_API_KEY`.
4. Click **Save model**.

{{< reuse-image src="img/ui-llm-add-model-xai.png" >}}
{{% /tab %}}
{{< /tabs >}}

**Incoming model match** matches the request's `model` field. This quick start uses an exact name.

If you leave the field empty, selecting a provider adds a prefix such as `openai/*` and a transformation to strip it. This exposes all models from that provider.
{{< /version >}}
{{< version exclude-if="1.6.x,1.7.x,1.8.x" >}}
To read an API key from an environment variable, open the list at the start of the key field, which shows **Value**, **Env**, or **None**. Then select **Read from an environment variable**. If the variable was set when you started agentgateway, the UI might already select it for you.

**Save and test** saves the model and sends a test request to the provider. If the test fails, the model is still saved, so you can fix the problem and click **Retry test**. To save without a test request, open the list next to the button, select **Save model**, and then click **Save model**.

{{< tabs >}}
{{% tab name="OpenAI" %}}
1. Under **Provider**, click **OpenAI**.

   {{< reuse-image src="img/ui-llm-add-model-step-provider.png" srcDark="img/ui-llm-add-model-step-provider-dark.png" alt="Provider step of the Add model drawer, with a grid of LLM providers such as OpenAI, Anthropic, and Gemini" >}}

2. For **Credentials**, select **Read from an environment variable** and enter `OPENAI_API_KEY`. Then click **Continue**.

   {{< reuse-image src="img/ui-llm-add-model-step-connect.png" srcDark="img/ui-llm-add-model-step-connect-dark.png" alt="Connect step of the Add model drawer for OpenAI, with the credentials read from the OPENAI_API_KEY environment variable" >}}

3. Under **Models**, select **Custom**. For **Incoming model match**, enter `{{< reuse "agw-docs/snippets/openai-model.md" >}}`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Anthropic" %}}
1. Under **Provider**, click **Anthropic**.
2. For **Credentials**, select **Read from an environment variable** and enter `ANTHROPIC_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `claude-haiku-4-5`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Gemini" %}}
1. Under **Provider**, click **Gemini**.
2. For **Credentials**, select **Read from an environment variable** and enter `GEMINI_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `gemini-2.5-flash`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Vertex AI" %}}
1. Under **Provider**, click **Gemini Enterprise (GCP Vertex)**.
2. Keep **Google credentials** set to **Application Default Credentials**. For **Vertex project**, enter your Google Cloud project ID. For **Vertex region**, enter `us-central1` or your region. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `gemini-2.5-flash`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Amazon Bedrock" %}}
1. Under **Provider**, click **Amazon Bedrock**.
2. Keep **AWS credentials** set to **Ambient**. For **AWS region**, enter `us-west-2` or your region. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `amazon.nova-lite-v1:0`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Azure" %}}
1. Under **Provider**, click **Azure**.
2. For **Azure credentials**, select **API key**. Then select **Read from an environment variable** and enter `AZURE_API_KEY`. For **Azure resource name**, enter your Azure OpenAI resource name. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `gpt-4.1`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="GitHub Copilot" %}}
1. Under **Provider**, click **GitHub Copilot**.
2. For **Credentials**, select **API key**. Then select **Read from an environment variable** and enter `GH_COPILOT_TOKEN`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `gpt-4.1`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Custom" %}}
1. Under **Provider**, click **Custom**.
2. For **Credentials**, select **Read from an environment variable** and enter `CUSTOM_PROVIDER_API_KEY`. For **Base URL**, enter your provider's base URL, such as `https://llm.example.com/v1`. Keep **Chat completions** selected. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `my-model`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Baseten" %}}
1. Under **Provider**, click **Baseten**.
2. For **Credentials**, select **Read from an environment variable** and enter `BASETEN_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `openai/gpt-oss-120b`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Cerebras" %}}
1. Under **Provider**, click **Cerebras**.
2. For **Credentials**, select **Read from an environment variable** and enter `CEREBRAS_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `gpt-oss-120b`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Cohere" %}}
1. Under **Provider**, click **Cohere**.
2. For **Credentials**, select **Read from an environment variable** and enter `COHERE_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `command-a-03-2025`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="DeepInfra" %}}
1. Under **Provider**, click **DeepInfra**.
2. For **Credentials**, select **Read from an environment variable** and enter `DEEPINFRA_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `Qwen/Qwen3-32B`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="DeepSeek" %}}
1. Under **Provider**, click **DeepSeek**.
2. For **Credentials**, select **Read from an environment variable** and enter `DEEPSEEK_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `deepseek-v4-flash`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Fireworks AI" %}}
1. Under **Provider**, click **Fireworks AI**.
2. For **Credentials**, select **Read from an environment variable** and enter `FIREWORKS_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `accounts/fireworks/models/gpt-oss-120b`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Groq" %}}
1. Under **Provider**, click **Groq**.
2. For **Credentials**, select **Read from an environment variable** and enter `GROQ_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `llama-3.1-8b-instant`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Hugging Face" %}}
1. Under **Provider**, click **Hugging Face**.
2. For **Credentials**, select **Read from an environment variable** and enter `HUGGINGFACE_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `Qwen/Qwen3-32B`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Meta" %}}
1. Under **Provider**, click **Meta**.
2. For **Credentials**, select **Read from an environment variable** and enter `META_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `muse-spark-1.3`, or a model that your Meta account can access.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Mistral AI" %}}
1. Under **Provider**, click **Mistral AI**.
2. For **Credentials**, select **Read from an environment variable** and enter `MISTRAL_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `mistral-small-latest`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Ollama" %}}
1. Under **Provider**, click **Ollama**.
2. Keep **Credentials** set to **No authentication**. For **Base URL**, use `http://localhost:11434/v1` or the URL of your Ollama server. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `llama3.2`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="OpenRouter" %}}
1. Under **Provider**, click **OpenRouter**.
2. For **Credentials**, select **Read from an environment variable** and enter `OPENROUTER_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `anthropic/claude-haiku-4.5`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="Together AI" %}}
1. Under **Provider**, click **Together AI**.
2. For **Credentials**, select **Read from an environment variable** and enter `TOGETHER_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `meta-llama/Llama-3.3-70B-Instruct-Turbo`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{% tab name="xAI" %}}
1. Under **Provider**, click **xAI (Grok)**.
2. For **Credentials**, select **Read from an environment variable** and enter `XAI_API_KEY`. Then click **Continue**.
3. Under **Models**, select **Custom**. For **Incoming model match**, enter `grok-4.3`.
4. Click **Save and test**. Then click **Done**.
{{% /tab %}}
{{< /tabs >}}

Selecting **Custom** and entering an exact name in **Incoming model match** exposes only that model name. To expose every model from the provider, select **All models** instead. The UI then matches a prefix such as `openai/*` and strips the prefix before it forwards the request.
{{< /version >}}

{{< reuse "agw-docs/snippets/model-exposure-patterns-tip.md" >}}

### Step 5: Send a chat completion request

From another terminal, send a request to the chat completions endpoint.

{{< tabs >}}
{{% tab name="OpenAI" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "{{< reuse "agw-docs/snippets/openai-model.md" >}}",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: OpenAI through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Anthropic" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "claude-haiku-4-5",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Anthropic through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Gemini" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "gemini-2.5-flash",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Gemini through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Vertex AI" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "gemini-2.5-flash",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Vertex AI through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Amazon Bedrock" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "amazon.nova-lite-v1:0",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Amazon Bedrock through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Azure" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "gpt-4.1",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Azure through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="GitHub Copilot" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "gpt-4.1",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: GitHub Copilot through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Custom" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "my-model",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Custom through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Baseten" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "openai/gpt-oss-120b",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Baseten through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Cerebras" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "gpt-oss-120b",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Cerebras through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Cohere" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "command-a-03-2025",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Cohere through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="DeepInfra" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "Qwen/Qwen3-32B",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: DeepInfra through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="DeepSeek" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "deepseek-v4-flash",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: DeepSeek through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Fireworks AI" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "accounts/fireworks/models/gpt-oss-120b",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Fireworks AI through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Groq" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "llama-3.1-8b-instant",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Groq through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Hugging Face" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "Qwen/Qwen3-32B",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Hugging Face through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Meta" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "muse-spark-1.3",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Meta through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Mistral AI" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "mistral-small-latest",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Mistral AI through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Ollama" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "llama3.2",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Ollama through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="OpenRouter" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "anthropic/claude-haiku-4.5",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: OpenRouter through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="Together AI" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: Together AI through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{% tab name="xAI" %}}
```sh
curl http://localhost:4000/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{
    "model": "grok-4.3",
    "messages": [
      {
        "role": "user",
        "content": "Reply with exactly: xAI through agentgateway works"
      }
    ]
  }'
```
{{% /tab %}}
{{< /tabs >}}

You can send the same request from the built-in playground.

{{< tabs >}}
{{% tab name="OpenAI" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `{{< reuse "agw-docs/snippets/openai-model.md" >}}`.
3. In **User message**, enter `Reply with exactly: OpenAI through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Anthropic" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `claude-haiku-4-5`.
3. In **User message**, enter `Reply with exactly: Anthropic through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Gemini" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `gemini-2.5-flash`.
3. In **User message**, enter `Reply with exactly: Gemini through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Vertex AI" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `gemini-2.5-flash`.
3. In **User message**, enter `Reply with exactly: Vertex AI through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Amazon Bedrock" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `amazon.nova-lite-v1:0`.
3. In **User message**, enter `Reply with exactly: Amazon Bedrock through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Azure" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `gpt-4.1`.
3. In **User message**, enter `Reply with exactly: Azure through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="GitHub Copilot" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `gpt-4.1`.
3. In **User message**, enter `Reply with exactly: GitHub Copilot through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Custom" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `my-model`.
3. In **User message**, enter `Reply with exactly: Custom through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Baseten" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `openai/gpt-oss-120b`.
3. In **User message**, enter `Reply with exactly: Baseten through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Cerebras" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `gpt-oss-120b`.
3. In **User message**, enter `Reply with exactly: Cerebras through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Cohere" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `command-a-03-2025`.
3. In **User message**, enter `Reply with exactly: Cohere through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="DeepInfra" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `Qwen/Qwen3-32B`.
3. In **User message**, enter `Reply with exactly: DeepInfra through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="DeepSeek" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `deepseek-v4-flash`.
3. In **User message**, enter `Reply with exactly: DeepSeek through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Fireworks AI" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `accounts/fireworks/models/gpt-oss-120b`.
3. In **User message**, enter `Reply with exactly: Fireworks AI through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Groq" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `llama-3.1-8b-instant`.
3. In **User message**, enter `Reply with exactly: Groq through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Hugging Face" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `Qwen/Qwen3-32B`.
3. In **User message**, enter `Reply with exactly: Hugging Face through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Meta" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `muse-spark-1.3`, or the model that you configured.
3. In **User message**, enter `Reply with exactly: Meta through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Mistral AI" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `mistral-small-latest`.
3. In **User message**, enter `Reply with exactly: Mistral AI through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Ollama" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `llama3.2`.
3. In **User message**, enter `Reply with exactly: Ollama through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="OpenRouter" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `anthropic/claude-haiku-4.5`.
3. In **User message**, enter `Reply with exactly: OpenRouter through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="Together AI" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `meta-llama/Llama-3.3-70B-Instruct-Turbo`.
3. In **User message**, enter `Reply with exactly: Together AI through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{% tab name="xAI" %}}
1. Open the [LLM playground](http://localhost:4000/ui/llm/playground/).
2. From **Model**, select `grok-4.3`.
3. In **User message**, enter `Reply with exactly: xAI through agentgateway works`.
4. Click **Send**.
{{% /tab %}}
{{< /tabs >}}

Example successful playground requests:

{{< tabs >}}
{{% tab name="OpenAI" %}}
{{< reuse-image src="img/ui-llm-playground.png" srcDark="img/ui-llm-playground-dark.png" >}}
{{% /tab %}}
{{% tab name="Anthropic" %}}
{{< reuse-image src="img/ui-llm-playground-anthropic.png" >}}
{{% /tab %}}
{{< /tabs >}}
{{% /steps %}}
