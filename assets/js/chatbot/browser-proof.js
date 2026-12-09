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
 *      about 30 minutes and buys a limited number of requests
 *      (`{ pass, expiresIn, maxRequests }`). Every request to the assistant
 *      carries the pass in the `X-Docs-Assistant-Pass` header.
 *
 * The feature is off while no site key is configured: `proofFetch` is then a
 * plain `fetch`, and nothing is loaded from Cloudflare.
 *
 * When the pass is made:
 *
 *   - The page calls `prepareBrowserProof()` when the visitor opens the chat.
 *     That loads Turnstile and makes a pass while the visitor types, so the
 *     first question already has one. Nothing is loaded on page load.
 *   - A request that finds no pass waits for the one in progress (or starts
 *     one, even shortly after a failure). It waits at most PASS_WAIT_MS until the backend has once answered
 *     `browser_proof_required`; from then on it waits until the challenge
 *     ends, because a request without a pass can only be refused. While a
 *     request waits, the page hears `checking`, so it can say so.
 *   - The widget counts the requests each pass has made. When a pass is near
 *     its end (RENEW_BEFORE_MS before it expires, or RENEW_REMAINING requests
 *     left), it makes the next one in the background while the chat is open,
 *     so a request does not go out with a pass the backend refuses.
 *   - When the backend still answers 403 with the code
 *     `browser_proof_required`, `proofFetch` takes a new pass and repeats the
 *     request once.
 *
 * When a check fails (Turnstile cannot load, its challenge fails or times out,
 * or the backend refuses the token):
 *
 *   - The page hears `failed` at once, with a message that says what to do,
 *     and shows it with a "Try again" button (`retryBrowserProof()`). A
 *     question that waited for the check gets a 403 that points to the button.
 *   - After MAX_AUTO_CHECKS failed checks in a row in one page, nothing starts
 *     a check but the visitor: the button, or a reload. Without this stop, a
 *     visitor whose browser Cloudflare does not accept gets a new checkbox
 *     with every question, and each one fails.
 *   - The widget tells the backend how the check ended
 *     (`POST <endpoint>/browser-pass/report?outcome=...`, no body, at most
 *     MAX_REPORTS per tab). A check that fails here never reaches the backend,
 *     so this is the only way to count the real visitors who get stuck. A
 *     solved check says the same in the body of `POST /browser-pass`.
 *
 * The page decides where the checkbox shows. Turnstile renders into an
 * element with the attribute `data-proof-slot`, or, if the page has none, into
 * the bottom right corner. The page hears about the proof through the
 * `docs-assistant-proof` event on window, in `detail.state`:
 *
 *   checking     a request waits for a pass (shown after CHECKING_DELAY_MS)
 *   checked      that request has stopped waiting
 *   interactive  Cloudflare asks the visitor to click the checkbox
 *   done         the challenge has ended
 *   failed       a check ended without a pass, and the page has none.
 *                `detail.message` says what to do; `detail.stopped` is true
 *                when only the visitor can start the next check
 *   passed       the page has a pass (again)
 *
 * The chat widgets show the slot as a card on a dark overlay over the chat,
 * only between `interactive` and `done`. If the slot leaves the page during a
 * challenge (the visitor closes the chat), a new widget renders into the slot
 * when it comes back. A background renewal runs only while the slot is laid
 * out, that is while the chat is open.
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
const REQUIRED_KEY = 'docs-assistant-proof-required';
const FAILURES_KEY = 'docs-assistant-proof-failures';
const REPORTS_KEY = 'docs-assistant-proof-reports';

/**
 * How long a request waits for a pass that is not ready, until the backend
 * has said that it requires one. A backend that only reports (or has the
 * proof off) answers without a pass, so a slow challenge must not hold the
 * question for long.
 */
const PASS_WAIT_MS = 20000;
/** Say `checking` only when a request has waited this long: no flash. */
const CHECKING_DELAY_MS = 400;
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
/**
 * After a failure, do not renew a pass in the background for this long. A
 * question, or the visitor opening the chat, still starts a new challenge.
 */
const RETRY_AFTER_MS = 5 * 60 * 1000;
/** Stop using a pass this long before it expires. */
const EXPIRY_MARGIN_MS = 30 * 1000;
/** Make the next pass this long before the current one expires... */
const RENEW_BEFORE_MS = 5 * 60 * 1000;
/** ...or when it has this many requests left. */
const RENEW_REMAINING = 3;

/**
 * After this many failed checks in a row in one page, only the visitor starts
 * the next one (`retryBrowserProof()`, or a reload).
 */
const MAX_AUTO_CHECKS = 2;
/**
 * Reports to the backend per tab. A report counts against the visitor's
 * request quota at the gateway, so a visitor who keeps trying must not spend
 * it on reports.
 */
const MAX_REPORTS = 8;
/** Turnstile's error codes for a challenge, or a click, that took too long. */
const TIMEOUT_CODES = ['110600', '110620'];

const MESSAGE_SCRIPT =
  'The assistant could not load its browser check from challenges.cloudflare.com. ' +
  'If a firewall, VPN, proxy or content blocker blocks that site, allow it, then try again.';
const MESSAGE_FAILED =
  'The assistant could not verify your browser. ' +
  'If a firewall, VPN, proxy or content blocker blocks challenges.cloudflare.com, allow it, then try again.';
/** For the question that waited for a failed check: the page shows the cause. */
const MESSAGE_NO_ANSWER =
  'The assistant did not answer, because the browser check did not pass. ' +
  'Select "Try again" above the message box, then send your question again.';

let endpoint = '';
let siteKey = '';
let scriptPromise = null;
let passPromise = null;
let noPassUntil = 0;
let renewTimer = null;
/** The pass when sessionStorage cannot hold it (storage blocked). */
let memoryPass = null;
/** True once the backend has answered `browser_proof_required` in this tab. */
let proofRequired = false;
/** Why the last pass attempt failed: 'script', 'challenge' or 'pass'. Null after a success. */
let lastFailure = null;
/**
 * True from the moment Cloudflare asks the visitor to click the checkbox until
 * the pass request ends: a request waits for the pass all that time.
 */
let visitorAsked = false;
/** Gives each Turnstile container its own element id. */
let widgetCount = 0;
/** Failed checks in a row in this page. A pass sets it to 0, and so does a reload. */
let failedInPage = 0;
/**
 * Failed checks in a row in this tab, reloads included. The backend hears it
 * as `attempt`: the check after one failure is attempt 2.
 */
let failureStreak = 0;
/** Reports sent from this page, for when sessionStorage cannot count them. */
let reportsInPage = 0;

/**
 * Set the assistant endpoint and the Turnstile site key. An empty site key
 * leaves the feature off.
 */
export function configureBrowserProof(options) {
  endpoint = (options && options.endpoint) || '';
  siteKey = ((options && options.siteKey) || '').trim();
  if (siteKey && isLocalHost() && !TEST_SITE_KEY.test(siteKey)) siteKey = '';
  try {
    proofRequired = sessionStorage.getItem(REQUIRED_KEY) === '1';
    failureStreak = parseInt(sessionStorage.getItem(FAILURES_KEY) || '0', 10) || 0;
  } catch (_) { /* no storage */ }
}

/**
 * Call when the visitor opens the chat (after the chat, and its proof slot,
 * are in the page). Loads Turnstile and makes a pass if there is none, or
 * renews one that is near its end. Does nothing when the feature is off.
 */
export function prepareBrowserProof() {
  if (!siteKey) return;
  const record = usableRecord();
  if (!record) {
    startPass(true);
    return;
  }
  scheduleRenewal(record);
  if (nearEnd(record)) renewInBackground();
}

/**
 * Call when the visitor asks for another check: the "Try again" button that
 * the page shows after `failed`. The page hears `passed` or `failed` again.
 */
export function retryBrowserProof() {
  if (!siteKey) return;
  if (usableRecord()) {
    emit('passed');
    return;
  }
  startPass(true, true);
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

  let pass = takePass();
  let attempt = null;
  if (!pass) {
    // A question always tries for a pass, even shortly after a failure: the
    // visitor is waiting for this answer.
    attempt = startPass(true);
    pass = await waitForPass(attempt.promise, proofRequired ? 0 : PASS_WAIT_MS);
    if (pass) countUse(pass);
  }
  const response = await fetch(url, withPass(init, pass));
  if (response.status !== 403 || !(await isProofRequired(response))) {
    renewIfNeeded();
    return response;
  }

  markProofRequired();
  if (pass) clearPass(pass);
  // This request already waited for a challenge, and it failed: a second one
  // would only make the visitor wait again.
  if (!pass && attempt && attempt.attempted && attempt.failed) return explain(response);
  // Otherwise: a refused pass, a challenge still running (wait for it), or
  // none tried lately (try one now).
  const freshPass = await waitForPass(getPass(true), 0);
  if (!freshPass) return explain(response);
  countUse(freshPass);
  const retried = await fetch(url, withPass(init, freshPass));
  if (retried.status === 403 && (await isProofRequired(retried))) clearPass(freshPass);
  return retried;
}

/**
 * The pass, or null if it takes longer than `limitMs` (0: no limit, the
 * attempt's own timeouts end it). Once the visitor has a checkbox to click,
 * the deadline waits for the pass request to end. Tells the page `checking`
 * while the request waits.
 */
function waitForPass(promise, limitMs) {
  let deadlineTimer;
  let checkingTimer;
  let saidChecking = false;
  checkingTimer = setTimeout(() => {
    saidChecking = true;
    emit('checking');
  }, CHECKING_DELAY_MS);
  const racers = [promise];
  if (limitMs > 0) {
    racers.push(new Promise((resolve) => {
      const expire = () => {
        if (visitorAsked) deadlineTimer = setTimeout(expire, 250);
        else resolve(null);
      };
      deadlineTimer = setTimeout(expire, limitMs);
    }));
  }
  return Promise.race(racers).finally(() => {
    clearTimeout(deadlineTimer);
    clearTimeout(checkingTimer);
    if (saidChecking) emit('checked');
  });
}

/** Tell the page about the proof (see the top of this file). */
function emit(state, more) {
  try {
    const detail = Object.assign({ state }, more);
    window.dispatchEvent(new CustomEvent('docs-assistant-proof', { detail }));
  } catch (_) { /* no CustomEvent */ }
}

/** True when checks keep failing: only the visitor starts the next one. */
function isStopped() {
  return failedInPage >= MAX_AUTO_CHECKS;
}

/** Tell the page that it has no pass, and what the visitor can do. */
function announceFailure() {
  emit('failed', {
    message: lastFailure === 'script' ? MESSAGE_SCRIPT : MESSAGE_FAILED,
    stopped: isStopped()
  });
}

function setFailureStreak(count) {
  failureStreak = count;
  try {
    if (count) sessionStorage.setItem(FAILURES_KEY, String(count));
    else sessionStorage.removeItem(FAILURES_KEY);
  } catch (_) { /* no storage */ }
}

/**
 * Tell the backend how a check ended without a pass: `outcome` is `failed`,
 * `timeout`, `script`, `exchange` or `abandoned`, `attempt` its place in a row
 * of checks without a pass. The request has no body and no custom header, so
 * the browser sends no preflight, and `keepalive` lets it leave a page that
 * closes. Nothing waits for it, and an error is ignored.
 */
function report(outcome, code, attempt) {
  if (!endpoint || reportsInPage >= MAX_REPORTS) return;
  reportsInPage += 1;
  try {
    const sent = parseInt(sessionStorage.getItem(REPORTS_KEY) || '0', 10) || 0;
    if (sent >= MAX_REPORTS) return;
    sessionStorage.setItem(REPORTS_KEY, String(sent + 1));
  } catch (_) { /* no storage: reportsInPage counts */ }
  try {
    const query = new URLSearchParams({
      outcome,
      interactive: visitorAsked ? '1' : '0',
      attempt: String(attempt)
    });
    if (/^\d{6}$/.test(String(code || ''))) query.set('code', String(code));
    fetch(`${endpoint}/browser-pass/report?${query}`, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true
    }).catch(() => { /* the backend is older, or the network is down */ });
  } catch (_) { /* no fetch or URLSearchParams */ }
}

/** The outcome to report for the error that ended a check. */
function outcomeOf(err) {
  const kind = err && err.kind;
  if (kind === 'script') return 'script';
  if (kind === 'pass') return 'exchange';
  return err && err.timeout ? 'timeout' : 'failed';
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

function markProofRequired() {
  proofRequired = true;
  try {
    sessionStorage.setItem(REQUIRED_KEY, '1');
  } catch (_) { /* no storage */ }
}

/**
 * The backend's 403, with a message that points to the "Try again" button when
 * this page knows why it has no pass. Without a known cause, the backend's own
 * message stays.
 */
function explain(response) {
  if (!lastFailure) return response;
  // The page shows the cause, with the button, next to the message box.
  announceFailure();
  const message = MESSAGE_NO_ANSWER;
  try {
    return new Response(JSON.stringify({ code: PROOF_REQUIRED_CODE, message }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (_) {
    return response;
  }
}

// ── The stored pass ─────────────────────────────────────────────
// A record is { pass, expiresAt, maxRequests, used }. maxRequests is 0 when
// the backend did not say (no count is kept then).

function readRecord() {
  let stored = null;
  try {
    stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
  } catch (_) { /* no storage, or not JSON */ }
  // The newer of the two: sessionStorage can lag behind when it is blocked.
  if (stored && memoryPass && memoryPass.pass === stored.pass) {
    return (memoryPass.used || 0) >= (stored.used || 0) ? memoryPass : stored;
  }
  return stored || memoryPass;
}

function writeRecord(record) {
  memoryPass = record;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch (_) { /* no storage: memoryPass holds it for this page */ }
}

function isUsable(record) {
  if (!record || !record.pass) return false;
  if (record.expiresAt - EXPIRY_MARGIN_MS <= Date.now()) return false;
  return !record.maxRequests || (record.used || 0) < record.maxRequests;
}

function usableRecord() {
  const record = readRecord();
  return isUsable(record) ? record : null;
}

function nearEnd(record) {
  if (record.expiresAt - RENEW_BEFORE_MS <= Date.now()) return true;
  return !!record.maxRequests && record.maxRequests - (record.used || 0) <= RENEW_REMAINING;
}

/** A usable stored pass, counted as used by one request; or null. */
function takePass() {
  const record = usableRecord();
  if (!record) return null;
  writeRecord(Object.assign({}, record, { used: (record.used || 0) + 1 }));
  return record.pass;
}

/** Count one request on `pass` if it is still the stored one. */
function countUse(pass) {
  const record = readRecord();
  if (record && record.pass === pass) {
    writeRecord(Object.assign({}, record, { used: (record.used || 0) + 1 }));
  }
}

function storePass(body) {
  writeRecord({
    pass: body.pass,
    expiresAt: Date.now() + (body.expiresIn || 0) * 1000,
    maxRequests: body.maxRequests > 0 ? body.maxRequests : 0,
    used: 0
  });
}

/** Forget the stored pass if it is still the one the backend refused. */
function clearPass(refused) {
  if (!refused || (memoryPass && memoryPass.pass === refused)) memoryPass = null;
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (!refused || (stored && stored.pass === refused)) sessionStorage.removeItem(STORAGE_KEY);
  } catch (_) { /* no storage */ }
}

// ── Making a pass ───────────────────────────────────────────────

/**
 * The stored pass, or a new one. Resolves to null when no pass can be had.
 * `force` tries again even shortly after a failure: the backend has said
 * that it requires one.
 */
function getPass(force) {
  return startPass(force).promise;
}

/**
 * Like getPass, and says whether this call waits for a challenge
 * (`attempted`) and, once that has settled without a pass, `failed`.
 * `byVisitor` is the "Try again" button: it starts a check even after
 * MAX_AUTO_CHECKS failed ones.
 */
function startPass(force, byVisitor) {
  const record = usableRecord();
  if (record) return { promise: Promise.resolve(record.pass), attempted: false, failed: false };
  // Checks keep failing: do not show the visitor one more with every question.
  if (isStopped() && !byVisitor && !passPromise) {
    announceFailure();
    return { promise: Promise.resolve(null), attempted: false, failed: false };
  }
  if (!force && !passPromise && Date.now() < noPassUntil) {
    return { promise: Promise.resolve(null), attempted: false, failed: false };
  }
  const attempt = { attempted: true, failed: false };
  attempt.promise = newPass().then((pass) => {
    if (!pass) attempt.failed = true;
    return pass;
  });
  return attempt;
}

/** The pass request in progress, or a new one. Never two at once. */
function newPass() {
  if (!passPromise) {
    passPromise = requestPass()
      .then((pass) => {
        lastFailure = null;
        noPassUntil = 0;
        failedInPage = 0;
        setFailureStreak(0);
        emit('passed');
        return pass;
      })
      .catch((err) => {
        console.warn('Chatbot: browser verification failed', err);
        lastFailure = (err && err.kind) || 'challenge';
        noPassUntil = Date.now() + RETRY_AFTER_MS;
        failedInPage += 1;
        setFailureStreak(failureStreak + 1);
        // `reported`: the visitor left during the check, and that was said then.
        if (!(err && err.reported)) report(outcomeOf(err), err && err.code, failureStreak);
        // A renewal that fails while the old pass still works needs no notice.
        if (!usableRecord()) announceFailure();
        return null;
      })
      .then((pass) => {
        passPromise = null;
        visitorAsked = false;
        if (pass) scheduleRenewal(readRecord());
        return pass;
      });
  }
  return passPromise;
}

/**
 * Make the next pass while the current one still works, when the current one
 * is near its end. Only while the chat is open (its proof slot is laid out):
 * a challenge in a hidden page could ask for a click nobody sees.
 */
function renewIfNeeded() {
  const record = readRecord();
  if (record && isUsable(record) && !nearEnd(record)) return;
  renewInBackground();
}

function renewInBackground() {
  if (passPromise || isStopped() || Date.now() < noPassUntil || !slotLaidOut()) return;
  newPass();
}

/** Renew shortly before the pass expires, if the chat is open then. */
function scheduleRenewal(record) {
  clearTimeout(renewTimer);
  if (!record || !record.expiresAt) return;
  const delay = Math.max(0, record.expiresAt - RENEW_BEFORE_MS - Date.now());
  renewTimer = setTimeout(() => {
    try {
      if (document.visibilityState === 'hidden') return;
    } catch (_) { /* no document */ }
    renewInBackground();
  }, delay);
}

function slotLaidOut() {
  try {
    const slot = document.querySelector('[data-proof-slot]');
    return !!slot && slot.getClientRects().length > 0;
  } catch (_) {
    return false;
  }
}

function failure(kind, message) {
  const err = new Error(message);
  err.kind = kind;
  return err;
}

async function requestPass() {
  const token = await runChallenge();
  // Every request waits for the shared passPromise, so a stalled exchange
  // would stall the chat. The deadline covers the body read too: an abort
  // rejects response.json().
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PASS_TIMEOUT_MS);
  try {
    let response;
    let body;
    try {
      response = await fetch(`${endpoint}/browser-pass`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // How the check went, for the backend's count of solved checks.
        body: JSON.stringify({ token, interactive: visitorAsked, attempt: failureStreak + 1 }),
        signal: controller.signal
      });
      body = response.ok ? await response.json() : null;
    } catch (err) {
      throw failure('pass', `pass request failed: ${err && err.message ? err.message : err}`);
    }
    // 404: the backend has the proof switched off, and needs no pass.
    if (!response.ok) throw failure('pass', `pass request answered HTTP ${response.status}`);
    if (!body || !body.pass) throw failure('pass', 'pass request answered without a pass');
    storePass(body);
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
      const timer = setTimeout(() => reject(failure('script', 'Turnstile script timed out')), SCRIPT_TIMEOUT_MS);
      script.src = TURNSTILE_SRC;
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.turnstile) resolve(window.turnstile);
        else reject(failure('script', 'Turnstile script loaded without window.turnstile'));
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject(failure('script', 'Turnstile script could not be loaded'));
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
  // The visitor left the page while asked to click, and the backend heard it.
  let abandoned = false;
  const onPageHide = () => {
    if (ended || abandoned || !visitorAsked) return;
    abandoned = true;
    report('abandoned', '', failureStreak + 1);
  };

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
      const fail = (reason, timedOut) => {
        clearTimeout(timer);
        const err = failure('challenge', `Turnstile challenge failed: ${reason}`);
        err.code = String(reason);
        err.timeout = !!timedOut || TIMEOUT_CODES.includes(err.code);
        err.reported = abandoned;
        reject(err);
        // Handled: Turnstile does not log the error a second time.
        return true;
      };
      const timer = setTimeout(() => fail('timeout', true), CHALLENGE_TIMEOUT_MS);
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
        'timeout-callback': () => fail('timeout', true),
        'before-interactive-callback': () => {
          if (ended) return;
          visitorAsked = true;
          emit('interactive');
        }
      };
      window.addEventListener('pagehide', onPageHide);
      try {
        mount();
      } catch (err) {
        fail(err && err.message ? err.message : 'render');
        return;
      }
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
    window.removeEventListener('pagehide', onPageHide);
    if (observer) observer.disconnect();
    unmount();
    emit('done');
  }
}
