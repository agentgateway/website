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
 * message for the visitor. A request also waits at most FIRST_PASS_WAIT_MS
 * for a pass that is still being made: it then goes out without one, and the
 * challenge goes on in the background for the next request. The exception is
 * a challenge that asks the visitor to click a checkbox (a Managed widget can):
 * the request then waits until the challenge ends.
 *
 * The page decides where the checkbox shows. Turnstile renders into an
 * element with the attribute `data-proof-slot`, or, if the page has none, into
 * the bottom right corner. The page hears about the challenge through the
 * `docs-assistant-proof` event on window: `detail.state` is `interactive` when
 * Cloudflare asks the visitor to click, and `done` when the challenge ends.
 * The chat widgets show the slot as a card on a dark overlay over the chat,
 * only between those two events. If the slot leaves the page during a
 * challenge (the visitor closes the chat), a new widget renders into the slot
 * when it comes back.
 *
 * On a local host (localhost, 127.0.0.1, *.localhost) only Cloudflare's test
 * site keys are used: the production widget does not list those hosts, so its
 * challenge always fails there.
 *
 * This file is the same in solo-io/docs, agentgateway/website and
 * agentregistry-dev/website. Change all three together.
 */

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const PASS_HEADER = 'X-Docs-Assistant-Pass';
const PROOF_REQUIRED_CODE = 'browser_proof_required';
const TURNSTILE_ACTION = 'docs-assistant';
const STORAGE_KEY = 'docs-assistant-pass';

/**
 * How long a request waits for a pass that is not ready. Under enforce, the
 * 403 that follows a request without a pass waits for the same challenge.
 */
const FIRST_PASS_WAIT_MS = 3000;
/** Cloudflare's test site keys (1x, 2x, 3x then 20 zeros): any host. */
const TEST_SITE_KEY = /^[123]x0{20}[A-Z]{2}$/;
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
/** The pass when sessionStorage cannot hold it (storage blocked). */
let memoryPass = null;
/**
 * True from the moment Cloudflare asks the visitor to click the checkbox until
 * the pass request ends: a request waits for the pass all that time.
 */
let visitorAsked = false;
/** Gives each Turnstile container its own element id. */
let widgetCount = 0;

/**
 * Set the assistant endpoint and the Turnstile site key. An empty site key
 * leaves the feature off.
 */
export function configureBrowserProof(options) {
  endpoint = (options && options.endpoint) || '';
  siteKey = ((options && options.siteKey) || '').trim();
  if (siteKey && isLocalHost() && !TEST_SITE_KEY.test(siteKey)) siteKey = '';
}

function isLocalHost() {
  try {
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ||
      host.endsWith('.localhost');
  } catch (_) {
    return false;
  }
}

/**
 * `fetch` for a request to the assistant: adds the pass, and on a 403 with the
 * code `browser_proof_required` takes a new pass and repeats the request once.
 */
export async function proofFetch(url, init) {
  if (!siteKey) return fetch(url, init);

  const attempt = startPass(false);
  const pass = await waitForPass(attempt.promise);
  const response = await fetch(url, withPass(init, pass));
  if (response.status !== 403 || !(await isProofRequired(response))) {
    return response;
  }

  if (pass) clearPass(pass);
  // This request already ran a challenge, and it failed: a second one would
  // only make the visitor wait again. The 403 carries the message.
  if (!pass && attempt.attempted && attempt.failed) return response;
  // Otherwise: a refused pass, a challenge still running (wait for it), or
  // none tried lately (try one now).
  const freshPass = await getPass(true);
  // No new pass: the 403 carries the message for the visitor.
  if (!freshPass) return response;
  return fetch(url, withPass(init, freshPass));
}

/**
 * The pass, or null if it takes longer than FIRST_PASS_WAIT_MS. Once the
 * visitor has a checkbox to click, the deadline waits for the pass request
 * to end: its own timeouts (CHALLENGE_TIMEOUT_MS, PASS_TIMEOUT_MS) end it.
 */
function waitForPass(promise) {
  let timer;
  const deadline = new Promise((resolve) => {
    const expire = () => {
      if (visitorAsked) timer = setTimeout(expire, 250);
      else resolve(null);
    };
    timer = setTimeout(expire, FIRST_PASS_WAIT_MS);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

/** Tell the page about the challenge (see the top of this file). */
function emit(state) {
  try {
    window.dispatchEvent(new CustomEvent('docs-assistant-proof', { detail: { state } }));
  } catch (_) { /* no CustomEvent */ }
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
  let stored = null;
  try {
    stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
  } catch (_) { /* no storage, or not JSON */ }
  for (const candidate of [stored, memoryPass]) {
    if (candidate && candidate.pass && candidate.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return candidate.pass;
    }
  }
  return null;
}

function storePass(pass, expiresInSeconds) {
  memoryPass = { pass, expiresAt: Date.now() + expiresInSeconds * 1000 };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(memoryPass));
  } catch (_) { /* no storage: memoryPass holds it for this page */ }
}

/** Forget the stored pass if it is still the one the backend refused. */
function clearPass(refused) {
  if (!refused || (memoryPass && memoryPass.pass === refused)) memoryPass = null;
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (!refused || (stored && stored.pass === refused)) sessionStorage.removeItem(STORAGE_KEY);
  } catch (_) { /* no storage */ }
}

/**
 * The stored pass, or a new one. Resolves to null when no pass can be had.
 * `force` tries again even shortly after a failure: the backend has just said
 * that it requires one.
 */
function getPass(force) {
  return startPass(force).promise;
}

/**
 * Like getPass, and says whether this call waits for a challenge
 * (`attempted`) and, once that has settled without a pass, `failed`.
 */
function startPass(force) {
  const stored = readPass();
  if (stored) return { promise: Promise.resolve(stored), attempted: false, failed: false };
  if (!force && Date.now() < noPassUntil) {
    return { promise: Promise.resolve(null), attempted: false, failed: false };
  }
  if (!passPromise) {
    passPromise = requestPass()
      .catch((err) => {
        console.warn('Chatbot: browser verification failed', err);
        noPassUntil = Date.now() + RETRY_AFTER_MS;
        return null;
      })
      .then((pass) => {
        passPromise = null;
        visitorAsked = false;
        return pass;
      });
  }
  const attempt = { attempted: true, failed: false };
  attempt.promise = passPromise.then((pass) => {
    if (!pass) attempt.failed = true;
    return pass;
  });
  return attempt;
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
 * own element, in the page's `data-proof-slot` or else in the bottom right
 * corner, and removed afterwards. It shows nothing unless Cloudflare asks the
 * visitor to interact (a widget in Managed mode can; one in Invisible mode
 * never does).
 */
async function runChallenge() {
  const turnstile = await loadTurnstile();
  let container = null;
  let widgetId;
  let options;
  let observer = null;
  // Turnstile can call back after the widget is removed: ignore that, or
  // the page would show the overlay again for a challenge that has ended.
  let ended = false;

  const mount = () => {
    container = document.createElement('div');
    container.id = `docs-assistant-turnstile-${++widgetCount}`;
    const slot = document.querySelector('[data-proof-slot]');
    if (slot) {
      slot.appendChild(container);
    } else {
      container.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
      document.body.appendChild(container);
    }
    widgetId = turnstile.render(`#${container.id}`, options);
  };
  const unmount = () => {
    try {
      if (widgetId !== undefined) turnstile.remove(widgetId);
    } catch (_) { /* already gone */ }
    widgetId = undefined;
    if (container) container.remove();
  };

  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Turnstile challenge timed out')), CHALLENGE_TIMEOUT_MS);
      const fail = (reason) => {
        clearTimeout(timer);
        reject(new Error(`Turnstile challenge failed: ${reason}`));
        // Handled: Turnstile does not log the error a second time.
        return true;
      };
      options = {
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
        'timeout-callback': () => fail('timeout'),
        'before-interactive-callback': () => {
          if (ended) return;
          visitorAsked = true;
          emit('interactive');
        }
      };
      mount();
      // A chat can remove its slot, for example when the visitor closes the
      // chat. A widget in a removed element can never pass, so render a new
      // one when a slot is in the page again. The challenge timeout still runs.
      if (container.parentNode !== document.body) {
        observer = new MutationObserver(() => {
          if (ended || container.isConnected) return;
          if (!document.querySelector('[data-proof-slot]')) return;
          unmount();
          try {
            mount();
          } catch (err) {
            fail(err && err.message ? err.message : 'render');
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    });
  } finally {
    ended = true;
    if (observer) observer.disconnect();
    unmount();
    emit('done');
  }
}
