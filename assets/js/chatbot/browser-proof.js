/**
 * Browser proof for the docs assistant: Cloudflare Turnstile, then a pass.
 *
 * The assistant backend (doc-workflow, `src/browser-proof.ts` in
 * solo-io/agent-framework) can require proof that a real browser on one of the
 * docs sites sends a request. The proof has two steps:
 *
 *   1. Turnstile runs a challenge in this page and gives a token. A token is
 *      single-use and lives 5 minutes.
 *   2. `POST <endpoint>/browser-pass` trades the token for a pass, which lives
 *      about 30 minutes and buys a limited number of requests. Every request
 *      to the assistant carries the pass in the `X-Docs-Assistant-Pass` header.
 *
 * When the backend answers 403 with the code `browser_proof_required` (no
 * pass, pass expired, or its requests used up), `proofFetch` takes a new pass
 * and repeats the request once.
 *
 * The feature is off while no site key is configured: `proofFetch` is then a
 * plain `fetch`, and nothing is loaded from Cloudflare. With a site key, the
 * Turnstile script is loaded on the first request to the assistant, not on
 * page load.
 *
 * The widget never blocks a request because the challenge failed. It sends the
 * request without a pass and lets the backend decide: a backend that does not
 * enforce the proof answers as before, and one that does answers 403 with a
 * message for the visitor.
 *
 * This file is the same in solo-io/docs, agentgateway/website and
 * agentregistry-dev/website. Change all three together.
 */

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const PASS_HEADER = 'X-Docs-Assistant-Pass';
const PROOF_REQUIRED_CODE = 'browser_proof_required';
const TURNSTILE_ACTION = 'docs-assistant';
const STORAGE_KEY = 'docs-assistant-pass';

/** How long to wait for the Turnstile script, and for one challenge. */
const SCRIPT_TIMEOUT_MS = 15000;
const CHALLENGE_TIMEOUT_MS = 60000;
/**
 * How long to wait for POST /browser-pass, its body included. The backend
 * gives Cloudflare's siteverify two tries of 5 seconds each.
 */
const PASS_TIMEOUT_MS = 20000;
/** After a failure, send requests without a pass for this long before trying again. */
const RETRY_AFTER_MS = 5 * 60 * 1000;
/** Stop using a pass this long before it expires. */
const EXPIRY_MARGIN_MS = 30 * 1000;

let endpoint = '';
let siteKey = '';
let scriptPromise = null;
let passPromise = null;
let noPassUntil = 0;

/**
 * Set the assistant endpoint and the Turnstile site key. An empty site key
 * leaves the feature off.
 */
export function configureBrowserProof(options) {
  endpoint = (options && options.endpoint) || '';
  siteKey = ((options && options.siteKey) || '').trim();
}

/**
 * `fetch` for a request to the assistant: adds the pass, and on a 403 with the
 * code `browser_proof_required` takes a new pass and repeats the request once.
 */
export async function proofFetch(url, init) {
  if (!siteKey) return fetch(url, init);

  const pass = await getPass(false);
  const response = await fetch(url, withPass(init, pass));
  if (response.status !== 403 || !(await isProofRequired(response))) {
    return response;
  }

  clearPass(pass);
  const freshPass = await getPass(true);
  // No new pass: the 403 carries the message for the visitor.
  if (!freshPass) return response;
  return fetch(url, withPass(init, freshPass));
}

function withPass(init, pass) {
  if (!pass) return init;
  const headers = Object.assign({}, (init && init.headers) || {});
  headers[PASS_HEADER] = pass;
  return Object.assign({}, init, { headers });
}

async function isProofRequired(response) {
  try {
    const body = await response.clone().json();
    return body && body.code === PROOF_REQUIRED_CODE;
  } catch (_) {
    return false;
  }
}

function readPass() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (stored && stored.pass && stored.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return stored.pass;
    }
  } catch (_) { /* no storage, or not JSON */ }
  return null;
}

function storePass(pass, expiresInSeconds) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      pass,
      expiresAt: Date.now() + expiresInSeconds * 1000
    }));
  } catch (_) { /* no storage: the pass is used for this request only */ }
}

/** Forget the stored pass if it is still the one the backend refused. */
function clearPass(refused) {
  try {
    if (!refused || readPass() === refused) sessionStorage.removeItem(STORAGE_KEY);
  } catch (_) { /* no storage */ }
}

/**
 * The stored pass, or a new one. Resolves to null when no pass can be had.
 * `force` tries again even shortly after a failure: the backend has just said
 * that it requires one.
 */
function getPass(force) {
  const stored = readPass();
  if (stored) return Promise.resolve(stored);
  if (!force && Date.now() < noPassUntil) return Promise.resolve(null);
  if (!passPromise) {
    passPromise = requestPass()
      .catch((err) => {
        console.warn('Chatbot: browser verification failed', err);
        noPassUntil = Date.now() + RETRY_AFTER_MS;
        return null;
      })
      .then((pass) => {
        passPromise = null;
        return pass;
      });
  }
  return passPromise;
}

async function requestPass() {
  const token = await runChallenge();
  // Every request waits for the shared passPromise, so a stalled exchange
  // would stall the chat. The deadline covers the body read too: an abort
  // rejects response.json(), and the request goes out without a pass.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PASS_TIMEOUT_MS);
  try {
    const response = await fetch(`${endpoint}/browser-pass`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      signal: controller.signal
    });
    // 404: the backend has the proof switched off, and needs no pass.
    if (!response.ok) throw new Error(`pass request answered HTTP ${response.status}`);
    const body = await response.json();
    if (!body || !body.pass) throw new Error('pass request answered without a pass');
    storePass(body.pass, body.expiresIn || 0);
    return body.pass;
  } finally {
    clearTimeout(timer);
  }
}

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => reject(new Error('Turnstile script timed out')), SCRIPT_TIMEOUT_MS);
      script.src = TURNSTILE_SRC;
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error('Turnstile script loaded without window.turnstile'));
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Turnstile script could not be loaded'));
      };
      document.head.appendChild(script);
    }).catch((err) => {
      scriptPromise = null;
      throw err;
    });
  }
  return scriptPromise;
}

/**
 * Run one challenge and resolve to its token. The widget is rendered into its
 * own element in the bottom right corner and removed afterwards. It shows
 * nothing unless Cloudflare asks the visitor to interact (a widget in Managed
 * mode can; one in Invisible mode never does).
 */
async function runChallenge() {
  const turnstile = await loadTurnstile();
  const container = document.createElement('div');
  container.id = `docs-assistant-turnstile-${Date.now()}`;
  container.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
  document.body.appendChild(container);

  let widgetId;
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Turnstile challenge timed out')), CHALLENGE_TIMEOUT_MS);
      const fail = (reason) => {
        clearTimeout(timer);
        reject(new Error(`Turnstile challenge failed: ${reason}`));
        // Handled: Turnstile does not log the error a second time.
        return true;
      };
      widgetId = turnstile.render(`#${container.id}`, {
        sitekey: siteKey,
        action: TURNSTILE_ACTION,
        appearance: 'interaction-only',
        retry: 'never',
        'refresh-expired': 'never',
        'response-field': false,
        callback: (token) => {
          clearTimeout(timer);
          resolve(token);
        },
        'error-callback': (code) => fail(code),
        'timeout-callback': () => fail('timeout')
      });
    });
  } finally {
    try {
      if (widgetId !== undefined) turnstile.remove(widgetId);
    } catch (_) { /* already gone */ }
    container.remove();
  }
}
