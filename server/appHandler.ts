import { nativeCRMResponse } from './crm/native.js';
import { crmResponse } from './crm/handler.js';
import legacyAuth, { validSession } from './pinEntry.js';
import { json, boundedText } from './pinGate.js';
import { publicReader } from './publicWebFetch.js';
import { discoverWhatsApp, enrichWhatsApp, sourceCatalogue } from './engine/whatsappCampaign.js';
import { wassengerRequest } from './sources/wassenger.js';
import { accountContacts } from './sources/accountContacts.js';
import { runBuyerResearch } from './sales/buyerResearch.js';
export function createApp(assets: Record<string, { body: string; type: string; encoding?: string }> = {}) {
  return {
    async fetch(request: Request, env: any, ctx: any) {
      try {
        const url = new URL(request.url),
          path = url.pathname;
        if (path.startsWith('/api/auth/') || path === '/api/health') return legacyAuth.fetch(request, env, ctx);
        if (path.startsWith('/api/')) {
          if (!(await validSession(request, env))) return json({ error: 'Workspace is locked. Enter your PIN.' }, 401);
          if (path.startsWith('/api/crm/')) return nativeCRMResponse(request, env);
          if (path.startsWith('/api/v1/crm-comparison/')) return crmResponse(request);
          const origin = request.headers.get('origin');
          if (request.method === 'POST' && origin && origin !== url.origin) return json({ error: 'Invalid origin.' }, 403);
          const defaults = { brave: env.BRAVE_SEARCH_API_KEY || '', serper: env.SERPER_API_KEY || '', googlePlaces: env.GOOGLE_PLACES_API_KEY || '', openCorporates: env.OPENCORPORATES_API_KEY || '' };
          if (path === '/api/whatsapp/diagnostics' && request.method === 'GET') {
            const rows = [];
            for (const base of ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter']) {
              const t = Date.now();
              try {
                const r = await fetch(base + '?data=' + encodeURIComponent('[out:json][timeout:5];node(1);out;'), {
                  headers: { 'User-Agent': 'LeadPulse21/2.0 (+https://nextradepro.top)' },
                  signal: AbortSignal.timeout(10000),
                });
                rows.push({ service: base, status: r.status, ms: Date.now() - t, body: (await boundedText(r.body, 64000)).slice(0, 500) });
              } catch (e: any) {
                rows.push({ service: base, error: e.message, ms: Date.now() - t });
              }
            }
            return json(rows);
          }
          if (path === '/api/sales/prospects' && request.method === 'GET') return json((await env.SALES_STORE?.get('buyers:latest', 'json')) || { prospects: [], message: 'No research run yet.' });
          if (path === '/api/whatsapp/sample-results' && request.method === 'GET') {
            if (!env.SALES_STORE) return json({ contacts: [] });
            const id = await env.SALES_STORE.get('sample:latest');
            if (!id) return json({ contacts: [], note: 'No live sample available yet.' });
            const keys = await env.SALES_STORE.list({ prefix: 'sample:' + id + ':', limit: 100 });
            const records = await Promise.all(keys.keys.map((k: any) => env.SALES_STORE.get(k.name, 'json')));
            const contacts = [...new Map(records.flatMap((r: any) => r?.contacts || []).map((c: any) => [c.number, c])).values()];
            return json({ runId: id, contacts, sites: records.length, note: 'Live website sample; published evidence only, not active-account verification.' });
          }
          if (path === '/api/whatsapp/sources' && request.method === 'GET') return json({ sources: sourceCatalogue(defaults) });
          if (request.method !== 'POST' || !request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON POST required.' }, 415);
          const limit = await env.SCAN_LIMIT.limit({ key: 'whatsapp:' + request.headers.get('cf-connecting-ip') });
          if (!limit.success) return json({ error: 'Please slow down and retry in one minute.' }, 429);
          let data: any;
          try {
            data = JSON.parse(await boundedText(request.body, 64000));
          } catch {
            return json({ error: 'Invalid request body.' }, 400);
          }
          if (path === '/api/sales/run') return json(await runBuyerResearch({ city: data.city, country: data.country }, env.SALES_STORE));
          if (path === '/api/whatsapp/discover') {
            const keys = { ...defaults };
            for (const k of Object.keys(keys)) if (typeof data.keys?.[k] === 'string' && data.keys[k].length <= 1000 && data.keys[k]) keys[k] = data.keys[k];
            const result = await discoverWhatsApp(data.filters, keys, Array.isArray(data.selected) ? data.selected : undefined, data.batchIndex);
            if (env.SALES_STORE)
              ctx.waitUntil(
                env.SALES_STORE.put(
                  'scan:metrics:' + crypto.randomUUID(),
                  JSON.stringify({
                    at: new Date().toISOString(),
                    coverage: result.coverage,
                    durationMs: result.discoveryDurationMs,
                    candidates: result.candidates.length,
                    publicContacts: result.contacts.length,
                    logs: result.logs,
                  }),
                  { expirationTtl: 2592000 }
                )
              );
            const failed = result.logs.length && result.logs.every((l) => l.level === 'error');
            return json(
              failed
                ? { ...result, code: 'DISCOVERY_UNAVAILABLE', retryAfterSeconds: 180, error: 'The selected listing services could not be reached. Scan known business websites below, or retry discovery in 3 minutes.' }
                : result,
              failed ? 503 : 200
            );
          }
          if (path === '/api/whatsapp/scan-site') {
            if (typeof data.url !== 'string' || data.url.length > 2048) throw Error('Enter a public website address.');
            const target = new URL(/^https?:/i.test(data.url) ? data.url : 'https://' + data.url);
            const started = Date.now();
            const result = await enrichWhatsApp(
              {
                candidateId: crypto.randomUUID(),
                businessName: target.hostname,
                country: '',
                city: '',
                category: 'Website scan',
                address: '',
                source: 'Direct website scan',
                sourceUrl: target.href,
                website: target.href,
              },
              publicReader()
            );
            return json({ ...result, durationMs: Date.now() - started, availabilityVerified: false });
          }
          if (path === '/api/whatsapp/enrich') {
            const result = await enrichWhatsApp(data.candidate, publicReader());
            if (env.SALES_STORE && typeof data.sampleRunId === 'string' && /^[0-9a-f-]{36}$/i.test(data.sampleRunId)) {
              await env.SALES_STORE.put('sample:' + data.sampleRunId + ':' + crypto.randomUUID(), JSON.stringify(result), { expirationTtl: 2592000 });
              await env.SALES_STORE.put('sample:latest', data.sampleRunId);
            }
            return json(result);
          }
          if (path === '/api/whatsapp/wassenger') return json(await wassengerRequest(data.action, data, data.token || env.WASSENGER_API_KEY || ''));
          if (path === '/api/whatsapp/account-contacts') return json(await accountContacts(data));
          return json({ error: 'API route not found.' }, 404);
        }
        if (!['GET', 'HEAD'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
        if (path === '/downloads/leadpulse21-crm-fixed.tar.gz' && !(await validSession(request, env))) return json({ error: 'Unlock the workspace before downloading the source package.' }, 401);
        const asset = assets[path === '/' ? '/index.html' : path];
        if (!asset) return json({ error: 'Not found.' }, 404);
        return new Response(request.method === 'HEAD' ? null : asset.encoding === 'base64' ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0)) : asset.body, {
          headers: {
            'Content-Type': asset.type,
            'Cache-Control': path.startsWith('/assets/') ? 'public,max-age=31536000,immutable' : 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'X-Frame-Options': 'DENY',
            ...(['application/pdf', 'application/gzip', 'application/zip'].includes(asset.type) ? { 'Content-Disposition': 'attachment; filename=' + path.split('/').pop() } : {}),
          },
        });
      } catch (error: any) {
        return json({ error: error.message || 'Unable to process the request.' }, 400);
      }
    },
  };
}
