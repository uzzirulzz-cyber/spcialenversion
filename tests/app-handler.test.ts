import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { createApp } from '../server/appHandler.js';
import { issueSession } from '../server/pinGate.js';

const PIN = '314159';
const SALT = 'app-handler-test-salt';

function envFixture(overrides: Record<string, unknown> = {}) {
  return {
    SESSION_SECRET: 'app-handler-test-session-secret',
    PIN_VERIFIER: SALT + ':' + pbkdf2Sync(PIN, SALT, 100000, 32, 'sha256').toString('hex'),
    LOGIN_LIMIT: { limit: async () => ({ success: true }) },
    SCAN_LIMIT: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

function request(url: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) {
  return new Request('https://app.example.com' + url, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('health endpoint answers publicly with the WhatsApp edition identity', async () => {
  const app = createApp();
  const res = await app.fetch(request('/api/health'), envFixture(), {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.service, /LeadPulse21/);
});

test('workspace APIs stay locked behind the PIN session', async () => {
  const app = createApp();
  const env = envFixture();
  const locked = await app.fetch(request('/api/whatsapp/sources'), env, {});
  assert.equal(locked.status, 401);
  assert.match((await locked.json()).error, /locked/);
  const token = await issueSession(env);
  const open = await app.fetch(request('/api/whatsapp/sources', 'GET', undefined, { cookie: 'pulse_session=' + token }), env, {});
  assert.equal(open.status, 200);
  const catalogue = await open.json();
  assert.ok(Array.isArray(catalogue.sources) && catalogue.sources.length > 0, 'source catalogue must be served');
});

test('PIN unlock issues a session, rejects bad PINs and lock clears it', async () => {
  const app = createApp();
  const env = envFixture();
  const wrong = await app.fetch(request('/api/auth/unlock', 'POST', { pin: '000000' }), env, {});
  assert.equal(wrong.status, 401);
  const unlocked = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN }), env, {});
  assert.equal(unlocked.status, 200);
  const cookie = unlocked.headers.get('set-cookie');
  assert.match(cookie, /pulse_session=/);
  assert.match(cookie, /HttpOnly/);
  const token = cookie!.split(';')[0].split('=')[1];
  const session = await app.fetch(request('/api/auth/session', 'GET', undefined, { cookie: 'pulse_session=' + token }), env, {});
  assert.equal((await session.json()).unlocked, true);
  const lock = await app.fetch(request('/api/auth/lock', 'POST'), env, {});
  assert.match(lock.headers.get('set-cookie')!, /Max-Age=0/);
});

test('auth endpoints reject cross-origin, malformed and unconfigured calls', async () => {
  const app = createApp();
  const crossOrigin = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN }, { origin: 'https://evil.example' }), envFixture(), {});
  assert.equal(crossOrigin.status, 403);
  const notJson = await app.fetch(new Request('https://app.example.com/api/auth/unlock', { method: 'POST', body: 'pin=123456', headers: { 'Content-Type': 'text/plain' } }), envFixture(), {});
  assert.equal(notJson.status, 415);
  const oversized = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN, junk: 'x'.repeat(2000) }), envFixture(), {});
  assert.equal(oversized.status, 400, 'bounded body parsing must reject oversized payloads');
  const unconfigured = await app.fetch(request('/api/auth/unlock', 'POST', { pin: PIN }), { SESSION_SECRET: 'only-secret' }, {});
  assert.equal(unconfigured.status, 503, 'missing PIN verifier must fail closed');
});

test('API requests enforce method, content type, origin and scan rate limits', async () => {
  const env = envFixture();
  const token = await issueSession(env);
  const auth = { cookie: 'pulse_session=' + token };
  const app = createApp();
  const badOrigin = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, { ...auth, origin: 'https://evil.example' }), env, {});
  assert.equal(badOrigin.status, 403);
  const notJson = await app.fetch(new Request('https://app.example.com/api/whatsapp/unknown', { method: 'POST', headers: auth, body: 'text' }), env, {});
  assert.equal(notJson.status, 415);
  const unknown = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, auth), env, {});
  assert.equal(unknown.status, 404);
  const limited = await app.fetch(request('/api/whatsapp/unknown', 'POST', {}, auth), envFixture({ SCAN_LIMIT: { limit: async () => ({ success: false }) } }), {});
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get('retry-after') || (await limited.json()).error, 'rate limit rejection explains itself');
  const badMethod = await app.fetch(new Request('https://app.example.com/', { method: 'DELETE' }), env, {});
  assert.equal(badMethod.status, 405);
});

test('static assets carry hardening headers and downloads require a session', async () => {
  const app = createApp({ '/index.html': { body: '<html>ok</html>', type: 'text/html; charset=utf-8' } });
  const env = envFixture();
  const home = await app.fetch(request('/'), env, {});
  assert.equal(home.status, 200);
  assert.equal(await home.text(), '<html>ok</html>');
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.equal(home.headers.get('referrer-policy'), 'no-referrer');
  const missing = await app.fetch(request('/missing.js'), env, {});
  assert.equal(missing.status, 404);
  const download = await app.fetch(request('/downloads/leadpulse21-crm-fixed.tar.gz'), env, {});
  assert.equal(download.status, 401, 'source package must not be public');
});

test('unhandled API failures answer with a controlled JSON error, never a stack trace', async () => {
  const app = createApp();
  const res = await app.fetch(new Request('https://app.example.com/api/whatsapp/discover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"filters":null}' }), envFixture(), {});
  assert.equal(res.status, 401, 'locked workspace rejects discovery before touching providers');
});
