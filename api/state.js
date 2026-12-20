// GET ?u=ID → estado guardado + datos de Whoop + aperturas de hoy · PUT {u, state} → guarda
import { db, send, body, query, ID_RE } from './_lib.js';
import * as E from '../public/engine.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const { u } = query(req); if (!ID_RE.test(u || '')) return send(res, 400, { error: 'ID no válido' });
      const user = await db.getUser(u);
      const tz = user?.state?.profile?.tz || 'Europe/Madrid';
      const date = E.logicalNow(E.localNow(tz)).date;
      const opensToday = user ? await db.opensCount(u, date) : 0;
      return send(res, 200, { state: user?.state || null, whoop: user?.whoop || null, opensToday, ai: !!process.env.ANTHROPIC_API_KEY });
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const { u, state } = await body(req);
      if (!ID_RE.test(u || '') || !state?.profile) return send(res, 400, { error: 'Datos no válidos' });
      if (JSON.stringify(state).length > 2_000_000) return send(res, 413, { error: 'Demasiado grande' });
      await db.saveState(u, state);
      return send(res, 200, { ok: true });
    }
    send(res, 405, { error: 'Método no permitido' });
  } catch (e) { send(res, 500, { error: e.message }); }
}
