// Todas las conexiones en una sola función (el plan gratuito de Vercel admite 12).
//   /api/whoop/login|callback|sync      → Whoop (se mantiene la URL para no tocar la app de Whoop)
//   /api/connect/<app>/login?u=ID       → apps con OAuth (Strava, banco)
//   /api/connect/<app>/callback         → vuelta del OAuth
//   POST /api/connect/<app>/save {u, values}  → apps con clave (se guarda en Storage privado, nunca vuelve)
//   POST /api/connect/<app>/remove {u}  · GET /api/connect/<app>/sync?u=ID
//   GET  /api/connect/bank/banks?country=ES → lista de bancos
import { db, send, redirect, query, body, ID_RE, whoopAuthUrl, whoopExchange, whoopSync } from './_lib.js';
import { PROVIDERS, syncConns, saveConn, removeConn, saveOAuth, syncPrices, searchSymbols } from './_conns.js';

export default async function handler(req, res) {
  const q = query(req); const p = q.p || 'whoop'; const a = q.a || q.action;
  try {
    if (p === 'whoop') return whoop(req, res, q, a);
    if (p === 'prices') {
      if (a === 'search') return send(res, 200, { results: await searchSymbols(String(q.q || '').slice(0, 40), q.kind) });
      if (!ID_RE.test(q.u || '')) return send(res, 400, { error: 'ID no válido' });
      const user = await db.getUser(q.u); if (!user) return send(res, 404, { error: 'Sin datos' });
      const W = await syncPrices(user, { force: true }); return send(res, 200, { prices: W?.ext?.prices || {}, history: W?.history || {} });
    }
    const P = PROVIDERS[p]; if (!P) return send(res, 404, { error: 'App desconocida' });
    if (a === 'login') {
      if (!ID_RE.test(q.u || '')) return send(res, 400, 'ID no válido', 'text/plain; charset=utf-8');
      if (P.env && !P.env.every(k => process.env[k])) return send(res, 500, `Falta ${P.env.join(' y ')} en Vercel (mira la guía en Ajustes → Conexiones).`, 'text/plain; charset=utf-8');
      return redirect(res, await P.authUrl(req, q.u, q));
    }
    if (a === 'callback') {
      const u = String(q.state || ''); if (q.error || !ID_RE.test(u) || !q.code) return redirect(res, `/?u=${u}#/ajustes`);
      await saveOAuth(u, p, await P.exchange(req, q.code));
      const user = await db.getUser(u); if (user) await syncConns(user, { force: true, only: p });
      return redirect(res, `/?u=${u}#/ajustes`);
    }
    if (a === 'banks') {
      const r = await fetch(`https://api.enablebanking.com/aspsps?country=${encodeURIComponent(q.country || 'ES')}&psu_type=personal`, { headers: { Authorization: `Bearer ${(await import('./_conns.js')).ebToken()}` } });
      const d = await r.json(); return send(res, 200, { banks: (d.aspsps || []).map(b => b.name) });
    }
    const b = req.method === 'POST' ? await body(req) : q; const u = b.u;
    if (!ID_RE.test(u || '')) return send(res, 400, { error: 'ID no válido' });
    if (a === 'save') { await saveConn(u, p, b.values); const user = await db.getUser(u); const W = await syncConns(user || { id: u }, { force: true, only: p }); return send(res, 200, { ext: W?.ext?.[p] || null }); }
    if (a === 'remove') { await removeConn(u, p); return send(res, 200, { ok: true }); }
    if (a === 'sync') { const user = await db.getUser(u); const W = await syncConns(user, { force: true }); return send(res, 200, { whoop: W }); }
    send(res, 404, { error: 'Acción desconocida' });
  } catch (e) { send(res, 500, { error: String(e.message).slice(0, 200) }); }
}

async function whoop(req, res, q, action) {
  if (action === 'login') {
    if (!ID_RE.test(q.u || '')) return send(res, 400, { error: 'ID no válido' });
    if (!process.env.WHOOP_CLIENT_ID) return send(res, 500, 'Falta WHOOP_CLIENT_ID en Vercel.', 'text/plain; charset=utf-8');
    return redirect(res, whoopAuthUrl(req, q.u));
  }
  if (action === 'callback') {
    if (q.error) return redirect(res, '/#/ajustes');
    const u = String(q.state || '').split('.')[0];
    if (!ID_RE.test(u) || !q.code) return send(res, 400, { error: 'Respuesta de Whoop no válida' });
    const tokens = await whoopExchange(req, q.code);
    const user = (await db.getUser(u)) || { id: u };
    await db.saveWhoop(u, user.whoop || null, tokens);
    try { await whoopSync({ ...user, id: u, whoop_tokens: tokens }); } catch { /* se sincroniza en el próximo minuto */ }
    return redirect(res, `/?u=${u}#/hoy`);
  }
  if (action === 'sync') {
    if (!ID_RE.test(q.u || '')) return send(res, 400, { error: 'ID no válido' });
    const user = await db.getUser(q.u); if (!user?.whoop_tokens) return send(res, 404, { error: 'Whoop no conectado' });
    return send(res, 200, { whoop: await whoopSync(user) });
  }
  send(res, 404, { error: 'Acción desconocida' });
}
