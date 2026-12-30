// Deterministic mock OIDC provider for the sign-in captures (CAPTURE_MODE=signin): discovery,
// JWKS, an authorize page with two users to choose from, and a token endpoint that returns a
// signed ID token. No dependencies. It checks nothing (client secret, PKCE), so use it for
// captures only.
//
// ISSUER must be the same URL for the gateway and for the browser. The launcher maps its host
// name to this server for the gateway, and the specs do the same for Chromium.
import { createServer } from 'node:http';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';

const PORT = Number(process.env.PORT || 8089);
const ISSUER = process.env.ISSUER || `http://keycloak.example.com:${PORT}/realms/agentgateway`;
const base = new URL(ISSUER).pathname;

// alice is in the admin group from the Secure the UI guide. bob is not.
const USERS = {
  alice: { sub: '1ed4bac1-9a81-4867-a81f-04cfc58bf0b2', name: 'Alice Admin', email: 'alice@example.com', groups: ['agentgateway-admins'] },
  bob: { sub: '7c0a5f7e-3f0b-4d0e-9d55-6b7f0c2f1a10', name: 'Bob Viewer', email: 'bob@example.com', groups: ['engineering'] },
};

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'mock', use: 'sig', alg: 'RS256' };
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function jwt(claims) {
  const now = Math.floor(Date.now() / 1000);
  const input = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'mock' })}.${b64({ iss: ISSUER, iat: now, exp: now + 3600, ...claims })}`;
  return `${input}.${sign('sha256', Buffer.from(input), privateKey).toString('base64url')}`;
}

const codes = new Map(); // code -> { user, nonce, clientId }

createServer(async (req, res) => {
  const url = new URL(req.url, ISSUER);
  const json = (body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (url.pathname === `${base}/.well-known/openid-configuration`) {
    return json({
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/protocol/openid-connect/auth`,
      token_endpoint: `${ISSUER}/protocol/openid-connect/token`,
      jwks_uri: `${ISSUER}/protocol/openid-connect/certs`,
      response_types_supported: ['code'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    });
  }
  if (url.pathname === `${base}/protocol/openid-connect/certs`) return json({ keys: [jwk] });

  if (url.pathname === `${base}/protocol/openid-connect/auth`) {
    const user = url.searchParams.get('user');
    if (!USERS[user]) {
      // The sign-in form: one link for each user, which comes back here with `user` set.
      const links = Object.entries(USERS).map(([id, { name }]) => {
        const next = new URL(url);
        next.searchParams.set('user', id);
        return `<p><a href="${next.search.replaceAll('&', '&amp;')}">${name}</a></p>`;
      });
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<!doctype html><title>Mock IdP</title><h1>Mock IdP</h1>${links.join('')}`);
    }
    const code = randomUUID();
    codes.set(code, { user, nonce: url.searchParams.get('nonce'), clientId: url.searchParams.get('client_id') });
    const back = new URL(url.searchParams.get('redirect_uri'));
    back.searchParams.set('code', code);
    back.searchParams.set('state', url.searchParams.get('state') ?? '');
    res.writeHead(302, { location: back.href });
    return res.end();
  }

  if (url.pathname === `${base}/protocol/openid-connect/token` && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const code = new URLSearchParams(body).get('code');
    const grant = codes.get(code);
    codes.delete(code);
    if (!grant) return json({ error: 'invalid_grant' }, 400);
    const claims = { aud: grant.clientId, ...USERS[grant.user] };
    return json({
      id_token: jwt({ ...claims, ...(grant.nonce ? { nonce: grant.nonce } : {}) }),
      access_token: jwt(claims),
      token_type: 'Bearer',
      expires_in: 3600,
    });
  }
  json({ error: 'not_found' }, 404);
}).listen(PORT, () => console.log(`mock-oidc listening on :${PORT} (issuer ${ISSUER})`));
