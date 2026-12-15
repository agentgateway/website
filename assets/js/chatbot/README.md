# Chatbot Module

A modular, Alpine.js-based chatbot widget for the agentgateway documentation site.

## Architecture

The chatbot has been refactored into a clean, modular structure following modern JavaScript practices:

```
assets/js/chatbot/
├── index.js      # Main entry point - Alpine.js component initialization
├── stream.js     # Server-Sent Events (SSE) streaming logic
├── ui.js         # UI utilities, animations, and markdown rendering
└── markdown.js   # Markdown configuration and parsing
```

### Module Responsibilities

**index.js** - Alpine.js Component
- Initializes the chatbot Alpine.js component
- Manages state (open/closed, messages, input, etc.)
- Orchestrates user interactions
- Coordinates between streaming, UI, and markdown modules

**stream.js** - ChatStreamer Class
- Handles EventSource connections to the agent endpoint
- Parses SSE events (token, stage, done, error)
- Provides clean callback interface for streaming events
- Isolated from UI concerns - purely data/network layer

**ui.js** - UI Utilities
- `ThinkingAnimator`: Manages bouncing character animations during "thinking" states
- `MarkdownRenderer`: Buffers and renders streaming markdown with code block support
- SVG icon constants for UI buttons
- Pure utility functions without Alpine.js dependencies

**markdown.js** - Markdown Configuration
- Configures marked.js for GFM and syntax highlighting
- Integrates with highlight.js for code block highlighting
- Provides parseMarkdown function used by the renderer
- Expects marked and hljs to be loaded globally

## Dependencies

The chatbot requires the following external libraries loaded via CDN:

1. **Alpine.js** (v3.x) - Reactive component framework
2. **marked.js** (v11.1.1) - Markdown parsing
3. **highlight.js** (v11.9.0) - Code syntax highlighting

These are loaded in `layouts/partials/chatbot.html` before the bundled chatbot script.

## Build Process

Hugo Pipes with esbuild compiles the modular JavaScript:

```go
{{- $opts := dict "targetPath" "js/chatbot.bundle.js" "minify" hugo.IsProduction "target" "es2015" -}}
{{- $js := resources.Get "js/chatbot/index.js" | js.Build $opts | fingerprint -}}
```

This bundles all modules (index, stream, ui, markdown) into a single `chatbot.bundle.js` file.

## Usage

The chatbot is included in documentation pages via the partial:

```go
{{ partial "chatbot.html" . }}
```

No additional configuration is needed. The chatbot automatically:
- Loads on documentation pages
- Connects to the agent endpoint
- Streams responses with markdown rendering
- Handles errors gracefully

## Styling

Styles are in `assets/css/chatbot.css` and use Tailwind utility classes in the HTML for most styling. The CSS file contains:
- Animation keyframes
- Component-specific state classes
- Scrollbar styling
- Markdown content styling for responses

## Customization

### Changing the Agent Endpoint

Edit the `AGENT_ENDPOINT` constant in `index.js`:

```javascript
const AGENT_ENDPOINT = 'https://your-agent-endpoint.com';
```

### Modifying Thinking Stages

Edit the `STAGE_MESSAGES` object in `index.js`:

```javascript
const STAGE_MESSAGES = {
  'contextualize': '...your message',
  'search': '...your message',
  'expand': '...your message',
  'generate': '...your message'
};
```

### Adjusting Animations

Animation timing and keyframes are in `chatbot.css`. Key animations:
- `dialogSlideIn` - Dialog appearance
- `messageSlideIn` - Message appearance
- `spin` - Avatar loading spinner
- `bounceSingle` - Thinking character bounce
- `blink` - Code cursor blink
- `codeLine` - Code line reveal


## Browser proof (Cloudflare Turnstile)

`browser-proof.js` proves to the assistant backend that a real browser on this
site sends the requests. It is off until the site config has a Turnstile site
key; with no key the widget loads nothing from Cloudflare and behaves as before.

How it works:

1. When the visitor opens the chat, the widget calls `prepareBrowserProof()`.
   The module loads
   `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`
   and runs one challenge (`turnstile.render` with `appearance:
   'interaction-only'`, so nothing shows unless Cloudflare asks the visitor to
   interact). Nothing is loaded from Cloudflare before the chat opens.
2. It sends the token to `POST <endpoint>/browser-pass` and stores the pass
   from the answer (`{ pass, expiresIn, maxRequests }`) in `sessionStorage`,
   with a count of the requests that used it.
3. `proofFetch` — used for `GET /query`, `POST /feedback` and
   `POST /feedback/comment` — sends the pass in the `X-Docs-Assistant-Pass`
   header. A question that finds no pass waits for the challenge in progress,
   and the chat shows "Checking your browser…" next to the thinking dots. It
   waits at most 20 seconds until the backend has once answered
   `browser_proof_required`, and from then on until the challenge ends.
4. While the chat is open, the module makes the next pass in the background 5
   minutes before the current one expires, or when it has 3 requests left. A
   question therefore does not go out with a pass that the backend refuses.
   A short pass is renewed in the last quarter of its life: the backend gives
   a pass of 5 minutes while it cannot reach Cloudflare, and that pass must
   not start its own renewal at once.
5. On a 403 with `"code": "browser_proof_required"` it takes a new pass and
   repeats the request once.
6. On a 404 with `"code": "browser_proof_disabled"` from `POST /browser-pass`,
   the backend has the proof switched off. The module shows no failure, starts
   no more checks in that page, and sends requests without a pass, until the
   backend answers `browser_proof_required`.

If Cloudflare asks the visitor to click a checkbox, the chat dialog shows a
dark overlay with a card, "One quick check", that holds the checkbox. The
question waits until the check ends. Turnstile renders into the element with
`data-proof-slot` in that card, and the widget shows the overlay only between
the `docs-assistant-proof` events `interactive` and `done` on `window`. Most
visitors never see it: for them the check is invisible, and it ends while they
type the first question.

While the overlay shows, it is above every other part of the dialog, the
feedback modal included. The rest of the dialog is `inert`, so the keyboard
cannot reach the controls under the overlay, and the focus moves to the card.
When the check ends, the focus goes back to the question box.

A check can fail: the Turnstile script cannot load, Cloudflare does not accept
the browser or the network (even after a click), the visitor does not click in
time, or the backend refuses the token. Then:

- The chat shows a notice above the message box at once. It says what to do
  (let the network reach `challenges.cloudflare.com`: a firewall, VPN, proxy or
  content blocker can block it) and has a "Try again" button
  (`retryBrowserProof()`).
- A question that waited for the check goes out without a pass. A backend that
  does not enforce the proof answers as before. One that does answers 403, and
  the chat shows a message that points to the button.
- After 2 failed checks in a row in one page, only the button, or a reload,
  starts the next check. Without this stop, a visitor whose browser Cloudflare
  does not accept gets a new checkbox with every question, and each one fails.
- The backend hears nothing of a failed check: a route for that would be open
  to anyone. A solved check says how it went in the body of
  `POST /browser-pass` (`interactive`, `attempt`), next to its token, and the
  backend counts it (`doc_workflow_browser_check_solved_total`,
  solo-io/agent-framework). For the visitors who never pass, read Cloudflare's
  Turnstile analytics.

The site key is public. The matching secret key lives only in the backend
(`TURNSTILE_SECRET_KEY` of doc-workflow, solo-io/agent-framework).

For a local test without a Cloudflare account, use Cloudflare's test site keys:
`1x00000000000000000000BB` (always passes, invisible),
`2x00000000000000000000BB` (always fails, invisible),
`3x00000000000000000000FF` (forces an interactive challenge). They produce the
token `XXXX.DUMMY.TOKEN.XXXX`, which only a backend started with the test
secret `1x0000000000000000000000000000000AA` accepts.
On a local host (`localhost`, `127.0.0.1`, `*.localhost`) the widget uses only
these test site keys and switches the proof off for any other key: the
production widget does not list local hosts, so its challenge fails there.

A Content-Security-Policy on the site must allow
`https://challenges.cloudflare.com` in `script-src` and `frame-src`.

`browser-proof.js` is the same file in solo-io/docs, agentgateway/website and
agentregistry-dev/website. No tool keeps the copies in step: change all three together.
