// GET ?u=ID → estado guardado + datos de Whoop + aperturas de hoy · PUT {u, state} → guarda
import { db, send, body, query, ID_RE, usageFor, storage, BUCKET, hasDB } from './_lib.js';
import * as E from '../public/engine.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const { u } = query(req); if (!ID_RE.test(u || '')) return send(res, 400, { error: 'ID no válido' });
      if (query(req).backups) return send(res, 200, { backups: await listBackups(u) });
      if (query(req).backup) { const b = await getBackup(u, query(req).backup); return b ? send(res, 200, { state: b }) : send(res, 404, { error: 'No existe' }); }
      const user = await db.getUser(u);
      const tz = user?.state?.profile?.tz || 'Europe/Madrid';
      const date = E.logicalNow(E.localNow(tz)).date;
      const usage = user ? await usageFor(u, date, 13) : { today: { opens: 0, minutes: 0, apps: {} }, days: {} };
      return send(res, 200, { state: user?.state || null, whoop: user?.whoop || null, opensToday: usage.today.opens, usage, ai: !!process.env.ANTHROPIC_API_KEY });
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const { u, state, base } = await body(req);
      if (!ID_RE.test(u || '') || !state?.profile) return send(res, 400, { error: 'Datos no válidos' });
      if (JSON.stringify(state).length > 2_000_000) return send(res, 413, { error: 'Demasiado grande' });
      // otro dispositivo guardó algo después de lo último que vio este: devolvemos lo del servidor para unirlo
      const cur = await db.getUser(u);
      // otro dispositivo guardó algo después de lo último que vio este: devolvemos lo del servidor para unirlo
      if (base != null && cur?.state?.updatedAt && cur.state.updatedAt > base) return send(res, 409, { state: cur.state });
      // nunca dejar que un dispositivo vacío o recién instalado pise unos datos con contenido
      const weight = (x) => !x ? 0 : (x.setupDone ? 100 : 0) + Object.keys(x.log || {}).length + (x.goals || []).length * 3 + (x.habits || []).length * 2 + (x.tasks || []).length;
      if (cur?.state && !state.restoreOf && weight(cur.state) >= 20 && weight(state) < weight(cur.state) * 0.3) return send(res, 409, { state: cur.state, guarded: true });
      // copia de seguridad diaria del estado anterior (se guardan 60 días)
      if (cur?.state && hasDB) await backup(u, cur.state).catch(() => {});
      delete state.restoreOf;
      await db.saveState(u, state);
      return send(res, 200, { ok: true, updatedAt: state.updatedAt });
    }
    send(res, 405, { error: 'Método no permitido' });
  } catch (e) { send(res, 500, { error: e.message }); }
}

// ───────── copias de seguridad en Storage: backups/<id>/<fecha>.json ─────────
const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
async function backup(u, st) {
  const path = `object/${BUCKET}/backups/${u}/${day()}.json`;
  const head = await storage(path, { method: 'HEAD' }); if (head.ok) return;
  let r = await storage(path, { method: 'POST', data: st });
  if (r.status === 404 || r.status === 400) { await storage('bucket', { method: 'POST', data: { id: BUCKET, name: BUCKET, public: false } }); r = await storage(path, { method: 'POST', data: st }); }
  const L = await listBackups(u); const old = L.slice(60);
  if (old.length) await storage(`object/${BUCKET}`, { method: 'DELETE', data: { prefixes: old.map(x => `backups/${u}/${x.date}.json`) } }).catch(() => {});
}
async function listBackups(u) {
  if (!hasDB) return [];
  const r = await storage(`object/list/${BUCKET}`, { method: 'POST', data: { prefix: `backups/${u}/`, limit: 200, sortBy: { column: 'name', order: 'desc' } } });
  if (!r.ok) return []; const j = await r.json();
  return (j || []).filter(x => /\.json$/.test(x.name)).map(x => ({ date: x.name.replace('.json', ''), size: x.metadata?.size || 0 })).sort((a, b) => b.date.localeCompare(a.date));
}
async function getBackup(u, date) { if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null; const r = await storage(`object/${BUCKET}/backups/${u}/${date}.json`); return r.ok ? r.json() : null; }
