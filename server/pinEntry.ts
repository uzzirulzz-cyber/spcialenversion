import { json, boundedText, validSession, verifyPin, issueSession, cookie } from './pinGate.js';
export { validSession };
export default {
  async fetch(request: Request, env: any, _ctx?: any) {
    const url = new URL(request.url),
      path = url.pathname;
    if (path === '/api/health') return json({ ok: true, service: 'LeadPulse21 WhatsApp Edition' });
    if (path === '/api/auth/session' && request.method === 'GET') return json({ unlocked: await validSession(request, env) });
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return json({ error: 'Invalid origin.' }, 403);
    if (path === '/api/auth/lock' && request.method === 'POST') return json({ success: true }, 200, { 'Set-Cookie': cookie('', true) });
    if (path === '/api/auth/unlock' && request.method === 'POST') {
      if (!env.SESSION_SECRET || !env.PIN_VERIFIER || !env.LOGIN_LIMIT) return json({ error: 'Workspace access is not configured.' }, 503);
      if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON required.' }, 415);
      if (!(await env.LOGIN_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success) return json({ error: 'Too many attempts. Try again in a minute.' }, 429, { 'Retry-After': '60' });
      let data: any;
      try {
        data = JSON.parse(await boundedText(request.body, 1000));
      } catch {
        return json({ error: 'Invalid request.' }, 400);
      }
      if (!(await verifyPin(data.pin, env))) return json({ error: 'Incorrect PIN. Please try again.' }, 401);
      return json({ success: true }, 200, { 'Set-Cookie': cookie(await issueSession(env)) });
    }
    return json({ error: 'Not found.' }, 404);
  },
};
