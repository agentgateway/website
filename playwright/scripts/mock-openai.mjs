// Minimal OpenAI-compatible mock server for deterministic LLM playground captures.
// Returns a fixed chat completion so screenshots never vary (no real key, no cost, CI-safe).
// agentgateway's `openAI` provider with `hostOverride` pointed here forwards requests to it.
// Also answers requests in the Anthropic Messages format, for an `anthropic` provider.
//
//   PORT=8088 node scripts/mock-openai.mjs
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT || 8088);
const REPLY = 'Hello! Agentgateway routed this request to the mock LLM provider.';
const MODEL = 'gpt-4o-mini';

function chatCompletion() {
  return {
    id: 'chatcmpl-mock-0001',
    object: 'chat.completion',
    created: 1700000000,
    model: MODEL,
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: REPLY },
        finish_reason: 'stop',
      },
    ],
    usage: { prompt_tokens: 12, completion_tokens: 16, total_tokens: 28 },
  };
}

// Stream the reply as OpenAI SSE chunks.
function streamChunks(res) {
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const base = { id: 'chatcmpl-mock-0001', object: 'chat.completion.chunk', created: 1700000000, model: MODEL };
  send({ ...base, choices: [{ index: 0, delta: { role: 'assistant' }, finish_reason: null }] });
  for (const word of REPLY.split(' ')) {
    send({ ...base, choices: [{ index: 0, delta: { content: word + ' ' }, finish_reason: null }] });
  }
  send({ ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
  res.write('data: [DONE]\n\n');
  res.end();
}

// The Anthropic Messages API, for the Anthropic tab of the LLM quickstart.
const ANTHROPIC_REPLY = 'Anthropic through agentgateway works';
const anthropicMessage = {
  id: 'msg_mock_0001',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-4-5',
  content: [{ type: 'text', text: ANTHROPIC_REPLY }],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 27, output_tokens: 12 },
};

// Stream the reply as Anthropic SSE events.
function streamAnthropic(res) {
  const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  send('message_start', {
    message: { ...anthropicMessage, content: [], stop_reason: null, usage: { input_tokens: 27, output_tokens: 0 } },
  });
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: ANTHROPIC_REPLY } });
  send('content_block_stop', { index: 0 });
  send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 12 } });
  send('message_stop', {});
  res.end();
}

createServer((req, res) => {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors);
    return res.end();
  }
  // Model list, in case the UI fetches it.
  if (req.method === 'GET' && req.url?.includes('/models')) {
    res.writeHead(200, { 'content-type': 'application/json', ...cors });
    return res.end(JSON.stringify({ object: 'list', data: [{ id: MODEL, object: 'model', owned_by: 'mock' }] }));
  }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    let stream = false;
    try {
      stream = JSON.parse(body || '{}').stream === true;
    } catch {
      /* non-JSON body — treat as non-streaming */
    }
    // With hostOverride, the gateway keeps the client's path, so tell the API by its header.
    const anthropic = Boolean(req.headers['anthropic-version']);
    if (stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', ...cors });
      return anthropic ? streamAnthropic(res) : streamChunks(res);
    }
    res.writeHead(200, { 'content-type': 'application/json', ...cors });
    res.end(JSON.stringify(anthropic ? anthropicMessage : chatCompletion()));
  });
}).listen(PORT, () => console.log(`mock-openai listening on :${PORT}`));
