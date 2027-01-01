// Se llama cada minuto (pg_cron de Supabase). Envía los avisos que tocan y avisa de bloqueos.
import { db, send, query, sendPush, pushReady, whoopSync, usageFor } from './_lib.js';
import { syncConns, PROVIDERS, syncPrices } from './_conns.js';
import * as E from '../public/engine.js';

export default async function handler(req, res) {
  const key = query(req).key || req.headers['x-cron-key'];
  if (!process.env.CRON_SECRET || key !== process.env.CRON_SECRET) return send(res, 401, { error: 'Clave incorrecta' });
  const out = [];
  try {
    pushReady();
    for (const u of await db.listUsers()) {
      try { out.push(await tickUser(u)); } catch (e) { out.push({ id: u.id.slice(0, 6), error: e.message }); }
    }
    if (new Date().getUTCMinutes() === 7) await db.cleanup().catch(() => {});
    send(res, 200, { ok: true, users: out });
  } catch (e) { send(res, 500, { error: e.message }); }
}

export async function tickUser(u, at = new Date()) {
  const st = u.state; if (!st?.profile || st.version !== 2) return { id: u.id.slice(0, 6), skip: true };
  let whoop = u.whoop;
  if (u.whoop_tokens && process.env.WHOOP_CLIENT_ID && (!whoop?.updatedAt || Date.now() - whoop.updatedAt > 15 * 60000)) {
    try { whoop = await whoopSync(u); } catch { /* se reintenta al minuto siguiente */ }
  }
  const ext = whoop?.ext || {};
  if (Object.entries(ext).some(([p, v]) => PROVIDERS[p] && (!v?.at || Date.now() - v.at > PROVIDERS[p].every * 60000))) {
    try { whoop = await syncConns({ ...u, whoop }); } catch { /* siguiente minuto */ }
  }
  if (st.finance?.positions?.length && (!whoop?.ext?.prices?._at || Date.now() - whoop.ext.prices._at > 60 * 60000)) { try { whoop = await syncPrices({ ...u, whoop }); } catch { /* siguiente hora */ } }
  if (whoop && (E.applyWhoopWorkouts(st, whoop) | E.applyExt(st, whoop, E.logicalNow(E.localNow(st.profile.tz || 'Europe/Madrid', at))))) { st.updatedAt = Date.now(); await db.saveState(u.id, st); }
  E.setWhoop(whoop);
  const ln = E.logicalNow(E.localNow(st.profile.tz || 'Europe/Madrid', at));
  const usage = (await usageFor(u.id, ln.date)).today;
  const opens = usage.opens;
  const ctx = { whoop, opens, usage };
  const plan = E.buildDay(st, ln.date, ctx);
  const due = E.notificationsFor(st, plan, ctx).filter(n => n.at <= ln.min && n.at > ln.min - 10)
    .filter(n => !(n.pending && E.isDoneLike(plan.blocks.find(b => b.id === n.pending)?.status)));
  const lock = E.lockStatus(st, ln, { ...ctx, plan });
  for (const r of lock.reasons) due.push({ key: `lock:${r.key}`, title: 'Móvil bloqueado', body: `${r.title}. Hazlo o justifícalo para desbloquear.`, url: `/?u=${u.id}#/justify` });
  const UL = st.settings?.lock?.usageLimit;
  if (UL && usage.minutes >= UL * .8 && usage.minutes < UL) due.push({ key: `usage80:${ln.date}`, title: `Llevas ${usage.minutes} min de pantalla`, body: `Te quedan ${UL - usage.minutes} min antes del bloqueo.`, url: '#/hoy' });
  if (!due.length) return { id: u.id.slice(0, 6), sent: 0, locked: lock.locked };
  const already = await db.sentKeys(u.id, due.map(n => n.key));
  const todo = due.filter(n => !already.has(n.key));
  let sent = 0;
  for (const n of todo) sent += await sendPush(u.id, { title: n.title, body: n.body, url: n.url, tag: n.key });
  await db.markSent(u.id, todo.map(n => n.key));
  return { id: u.id.slice(0, 6), due: todo.map(n => n.title), sent, locked: lock.locked };
}
