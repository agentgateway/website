#!/usr/bin/env bash
# Stand up a UI that a gateway serves, the way that readers open it, for the captures in
# setup/ui/launch-ui and setup/ui/secure-ui that depend on the gateway address or on a sign-in:
#   1. mock-oidc (host :8089) -> the identity provider for ui-gateway in fixtures/signin.yaml
#   2. the UI image with fixtures/$FIXTURE, serving the UI on the gateway ports 4000 and 4001.
#      The admin port still serves it at http://localhost:15100/ui/, for the readiness check.
#
# The gateway ports are published as they are, because the UI prints them (for example, in the
# Client Setup commands), and the OIDC redirect URI has to match the address in the browser.
#
#   one command:  npm run test:client-setup   or   npm run test:signin
#   manual:       FIXTURE=signin.yaml ./scripts/serve-gateway-ui.sh
#
# Ctrl-C (or Playwright's webServer teardown) tears everything down. Requires Docker + Node 18+.
set -euo pipefail

IMAGE="${AGW_IMAGE:-$(cd "$(dirname "$0")/.." && node -e 'import("./scripts/resolve-image.mjs").then(m=>console.log(m.resolveImage(process.env.DOC_VERSION||"latest")))')}"
UI_PORT="${UI_HOST_PORT:-15100}"
FIXTURE="${FIXTURE:?set FIXTURE to a file in fixtures/}"
OIDC_PORT=8089         # must match the issuer below
ISSUER_URL="http://keycloak.example.com:$OIDC_PORT/realms/agentgateway"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
CFG_DIR="${AGW_RUNTIME_DIR:-$HERE}/.agw-fixture-runtime-$UI_PORT"
NAME="agw-ui-gateway-$UI_PORT"
NODE="${NODE_BIN:-node}"

if [[ ! -f "$HERE/fixtures/$FIXTURE" ]]; then
  echo "ERROR: fixtures/$FIXTURE does not exist." >&2
  exit 1
fi

rm -rf "$CFG_DIR"
mkdir -p "$CFG_DIR"
cp "$HERE/fixtures/$FIXTURE" "$CFG_DIR/config.yaml"
chmod 777 "$CFG_DIR"
chmod 666 "$CFG_DIR/config.yaml"

cleanup() {
  echo "→ stopping…"
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  [[ -n "${OIDC_PID:-}" ]] && kill "$OIDC_PID" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM
docker rm -f "$NAME" >/dev/null 2>&1 || true

echo "→ starting mock-oidc on :$OIDC_PORT"
PORT=$OIDC_PORT ISSUER="$ISSUER_URL" "$NODE" "$HERE/scripts/mock-oidc.mjs" >/tmp/mock-oidc.log 2>&1 &
OIDC_PID=$!
# agentgateway fetches the discovery document at startup, so the provider has to answer first.
until curl -sf -o /dev/null "http://localhost:$OIDC_PORT/realms/agentgateway/.well-known/openid-configuration"; do
  if ! kill -0 "$OIDC_PID" 2>/dev/null; then
    echo "ERROR: mock-oidc exited. Is port $OIDC_PORT in use?" >&2
    cat /tmp/mock-oidc.log >&2
    exit 1
  fi
  sleep 0.2
done

echo "→ starting agentgateway UI ($IMAGE) with fixtures/$FIXTURE on :$UI_PORT, :4000, and :4001"
# The cookie key and client secret are throwaway values that protect only the mock sign-in.
docker run -d --name "$NAME" --user "$(id -u):$(id -g)" \
  --add-host=keycloak.example.com:host-gateway \
  -e ADMIN_ADDR=0.0.0.0:15000 \
  -e ADMIN_UI_ENABLED=true \
  -e OIDC_COOKIE_SECRET=000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f \
  -e ISSUER_URL="$ISSUER_URL" \
  -e UI_CLIENT_ID=agentgateway-ui \
  -e UI_CLIENT_SECRET=mock-client-secret \
  -e REDIRECT_URI=http://localhost:4001/oauth/callback \
  -v "$CFG_DIR:/config" \
  -p "$UI_PORT:15000" -p 4000:4000 -p 4001:4001 \
  "$IMAGE" -f /config/config.yaml >/dev/null

echo "→ waiting for UI…"
until curl -sf -o /dev/null "http://localhost:$UI_PORT/ui/"; do
  if [[ "$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null)" != "true" ]]; then
    echo "ERROR: the agentgateway container exited before the UI answered:" >&2
    docker logs "$NAME" 2>&1 | tail -20 >&2 || true
    exit 1
  fi
  sleep 1
done
echo "✓ UI ready at http://localhost:$UI_PORT/ui/ (fixtures/$FIXTURE)"
# In the background, so that the trap runs as soon as this script is stopped.
docker logs -f "$NAME" &
wait $!
