// Utilidades del servidor: base de datos (Supabase), notificaciones push y Whoop.
import webpush from 'web-push';
import fs from 'node:fs';
import * as E from '../public/engine.js';

export const ID_RE = /^[a-z0-9]{16,64}$/;
const SB = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
export const hasDB = !!(SB && KEY);

// ───────── Supabase Storage (fotos) ─────────
export const BUCKET = 'lifeos';
export async function storage(path, { method = 'GET', data, type = 'application/json', raw } = {}) {
  return fetch(`${SB}/storage/v1/${path}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': type, 'x-upsert': 'true' }, body: raw ?? (data !== undefined ? JSON.stringify(data) : undefined) });
}
export const storageBase = () => `${SB}/storage/v1`;

// ───────── respuesta ─────────
export function send(res, code, data, type) {
  res.statusCode = code;
  res.setHeader('Cache-Control', 'no-store');
  if (type) { res.setHeader('Content-Type', type); return res.end(String(data)); }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}
export function redirect(res, url) { res.statusCode = 302; res.setHeader('Location', url); res.end(); }
export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString(); return raw ? JSON.parse(raw) : {};
}
export function query(req) { return req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams); }
export function origin(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

// ───────── Supabase (REST) ─────────
async function sb(path, { method = 'GET', data, prefer } = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, {
    method,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
    body: data !== undefined ? JSON.stringify(data) : undefined,
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const enc = encodeURIComponent;

// almacén local para probar sin Supabase (npm run dev)
const DEV = process.env.LIFEOS_DEV_DB || '/tmp/lifeos-dev.json';
const dl = () => { try { return JSON.parse(fs.readFileSync(DEV, 'utf8')); } catch { return { users: {}, subs: {}, sent: {}, opens: [] }; } };
const ds = (d) => fs.writeFileSync(DEV, JSON.stringify(d));

export const db = {
  async getUser(id) {
    if (!hasDB) return dl().users[id] || null;
    return (await sb(`users?id=eq.${enc(id)}&select=*`))[0] || null;
  },
  async listUsers() {
    if (!hasDB) return Object.values(dl().users);
    return sb('users?select=id,state,whoop,whoop_tokens&state=not.is.null');
  },
  async saveState(id, state) {
    if (!hasDB) { const d = dl(); d.users[id] = { ...(d.users[id] || { id }), state }; return ds(d); }
    await sb('users?on_conflict=id', { method: 'POST', data: { id, state, updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates,return=minimal' });
  },
  async saveWhoop(id, whoop, whoop_tokens) {
    const patch = { whoop, ...(whoop_tokens !== undefined ? { whoop_tokens } : {}) };
    if (!hasDB) { const d = dl(); d.users[id] = { ...(d.users[id] || { id }), ...patch }; return ds(d); }
    await sb('users?on_conflict=id', { method: 'POST', data: { id, ...patch }, prefer: 'resolution=merge-duplicates,return=minimal' });
  },
  async addSub(id, sub) {
    if (!hasDB) { const d = dl(); d.subs[sub.endpoint] = { user_id: id, sub }; return ds(d); }
    await sb('push_subs?on_conflict=endpoint', { method: 'POST', data: { endpoint: sub.endpoint, user_id: id, sub }, prefer: 'resolution=merge-duplicates,return=minimal' });
  },
  async subsFor(id) {
    if (!hasDB) return Object.entries(dl().subs).filter(([, v]) => v.user_id === id).map(([endpoint, v]) => ({ endpoint, sub: v.sub }));
    return sb(`push_subs?user_id=eq.${enc(id)}&select=endpoint,sub`);
  },
  async delSub(endpoint) {
    if (!hasDB) { const d = dl(); delete d.subs[endpoint]; return ds(d); }
    await sb(`push_subs?endpoint=eq.${enc(endpoint)}`, { method: 'DELETE' });
  },
  async sentKeys(id, keys) {
    if (!keys.length) return new Set();
    if (!hasDB) { const s = dl().sent[id] || []; return new Set(keys.filter(k => s.includes(k))); }
    const list = keys.map(k => `"${k.replace(/"/g, '')}"`).join(',');
    const rows = await sb(`notif_log?user_id=eq.${enc(id)}&key=in.(${enc(list)})&select=key`);
    return new Set(rows.map(r => r.key));
  },
  async markSent(id, keys) {
    if (!keys.length) return;
    if (!hasDB) { const d = dl(); d.sent[id] = [...(d.sent[id] || []), ...keys].slice(-3000); return ds(d); }
    await sb('notif_log?on_conflict=user_id,key', { method: 'POST', data: keys.map(key => ({ user_id: id, key })), prefer: 'resolution=ignore-duplicates,return=minimal' });
  },
  async cleanup() {
    if (!hasDB) return;
    const week = new Date(Date.now() - 7 * 86400000).toISOString(); const month = new Date(Date.now() - 35 * 86400000).toISOString();
    await sb(`notif_log?sent_at=lt.${enc(week)}`, { method: 'DELETE' });
    await sb(`app_opens?at=lt.${enc(month)}`, { method: 'DELETE' });
  },
  async addOpen(id, app, date) {
    if (!hasDB) { const d = dl(); d.opens.push({ user_id: id, app, local_date: date, at: new Date().toISOString() }); return ds(d); }
    await sb('app_opens', { method: 'POST', data: { user_id: id, app, local_date: date }, prefer: 'return=minimal' });
  },
  async opensList(id, from, to = from) {
    if (!hasDB) return dl().opens.filter(o => o.user_id === id && o.local_date >= from && o.local_date <= to);
    return sb(`app_opens?user_id=eq.${enc(id)}&local_date=gte.${enc(from)}&local_date=lte.${enc(to)}&select=app,at,local_date&order=at.asc&limit=5000`);
  },
  async opensCount(id, date) {
    if (!hasDB) return dl().opens.filter(o => o.user_id === id && o.local_date === date && !String(o.app).includes(':')).length;
    return (await sb(`app_opens?user_id=eq.${enc(id)}&local_date=eq.${enc(date)}&app=not.like.*:*&select=id`)).length;
  },
};

// ───────── push ─────────
export function pushReady() {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:lifeos@example.com', pub, priv);
  return true;
}
export async function sendPush(id, payload) {
  if (!pushReady()) return 0;
  const url = payload.url?.startsWith('#') ? '/' + payload.url : payload.url;
  let n = 0;
  for (const { endpoint, sub } of await db.subsFor(id)) {
    try { await webpush.sendNotification(sub, JSON.stringify({ ...payload, url }), { TTL: 600, urgency: 'high' }); n++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await db.delSub(endpoint); }
  }
  return n;
}

// ───────── Whoop (API v2) ─────────
const W_AUTH = 'https://api.prod.whoop.com/oauth/oauth2/auth';
const W_TOKEN = 'https://api.prod.whoop.com/oauth/oauth2/token';
const W_API = 'https://api.prod.whoop.com/developer/v2';
export const WHOOP_SCOPES = 'offline read:recovery read:cycles read:sleep read:workout read:profile read:body_measurement';
export function whoopAuthUrl(req, u) {
  const p = new URLSearchParams({ response_type: 'code', client_id: process.env.WHOOP_CLIENT_ID || '', redirect_uri: `${origin(req)}/api/whoop/callback`, scope: WHOOP_SCOPES, state: `${u}.${Math.random().toString(36).slice(2, 10)}` });
  return `${W_AUTH}?${p}`;
}
async function tokenCall(params) {
  const r = await fetch(W_TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.WHOOP_CLIENT_ID, client_secret: process.env.WHOOP_CLIENT_SECRET, ...params }) });
  if (!r.ok) throw new Error(`Whoop token ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 };
}
export const whoopExchange = (req, code) => tokenCall({ grant_type: 'authorization_code', code, redirect_uri: `${origin(req)}/api/whoop/callback` });

export async function whoopSync(user) {
  let t = user.whoop_tokens; if (!t?.refresh_token) throw new Error('Whoop sin conectar');
  if (Date.now() > (t.expires_at || 0) - 60000) t = { ...t, ...(await tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh_token, scope: 'offline' })) };
  const get = async (p) => { const r = await fetch(W_API + p, { headers: { Authorization: `Bearer ${t.access_token}` } }); if (!r.ok) throw new Error(`Whoop ${p} ${r.status}`); return r.json(); };
  const tz = user.state?.profile?.tz || 'Europe/Madrid';
  const loc = (iso) => E.localNow(tz, new Date(iso));
  const [rec, sl, cy, wo] = await Promise.all([get('/recovery?limit=25'), get('/activity/sleep?limit=25'), get('/cycle?limit=25'), get('/activity/workout?limit=25')]);
  const whoop = { updatedAt: Date.now(), history: { ...(user.whoop?.history || {}) }, ext: user.whoop?.ext };
  // historial diario (para gráficas y Wrapped)
  const H = whoop.history; const sleepById = {};
  for (const x of sl.records || []) { if (x.nap || x.score_state !== 'SCORED') continue; const d = loc(x.end).date; const st = x.score?.stage_summary || {}; const hrs = Math.round(((st.total_light_sleep_time_milli || 0) + (st.total_slow_wave_sleep_time_milli || 0) + (st.total_rem_sleep_time_milli || 0)) / 36e5 * 10) / 10; H[d] = { ...(H[d] || {}), wakeMin: loc(x.end).min, bedMin: (() => { const b = loc(x.start); return b.date < d ? b.min - 1440 : b.min; })(), sleepHours: hrs, ...(() => { const q = x.score?.sleep_needed; if (!q?.baseline_milli) return {}; const h = ((q.baseline_milli || 0) + (q.need_from_sleep_debt_milli || 0) + (q.need_from_recent_strain_milli || 0) + (q.need_from_recent_nap_milli || 0)) / 36e5; return { sleepNeed: Math.round(h * 100) / 100 }; })(), sleepPerf: Math.round(x.score?.sleep_performance_percentage ?? 0), sleepConsistency: x.score?.sleep_consistency_percentage != null ? Math.round(x.score.sleep_consistency_percentage) : H[d]?.sleepConsistency }; sleepById[x.id] = d; }
  for (const x of rec.records || []) if (x.score) { const d = sleepById[x.sleep_id] || loc(x.created_at).date; H[d] = { ...(H[d] || {}), recovery: Math.round(x.score.recovery_score), hrv: Math.round(x.score.hrv_rmssd_milli), rhr: Math.round(x.score.resting_heart_rate) }; }
  for (const x of cy.records || []) if (x.score) { const d = loc(x.start).date; H[d] = { ...(H[d] || {}), strain: Math.round(x.score.strain * 10) / 10 }; }
  for (const x of cy.records || []) { const st = x.step_count ?? x.score?.step_count; if (st != null) { const d = loc(x.start).date; H[d] = { ...(H[d] || {}), steps: st }; } }
  // minutos por zonas y de fuerza a partir de los entrenos (Healthspan)
  const STR = /strength|weight|lifting|powerlift|functional|crossfit|trainer|gym|pesas|fuerza/i; const zz = {};
  for (const w of wo.records || []) { const d = loc(w.start).date; const z = w.score?.zone_durations || {}; const mn = (k) => (z[k] || 0) / 60000; zz[d] ??= { z13: 0, z45: 0, strengthMin: 0 };
    zz[d].z13 += mn('zone_one_milli') + mn('zone_two_milli') + mn('zone_three_milli'); zz[d].z45 += mn('zone_four_milli') + mn('zone_five_milli');
    if (STR.test(w.sport_name || '')) zz[d].strengthMin += (new Date(w.end) - new Date(w.start)) / 60000; }
  for (const [d, v] of Object.entries(zz)) H[d] = { ...(H[d] || {}), z13: Math.round(v.z13), z45: Math.round(v.z45), strengthMin: Math.round(v.strengthMin) };
  try { const b = await get('/user/measurement/body'); if (b?.weight_kilogram) { whoop.body = { weight: Math.round(b.weight_kilogram * 10) / 10, height: b.height_meter, maxHr: b.max_heart_rate }; const td = loc(new Date().toISOString()).date; H[td] = { ...(H[td] || {}), weight: whoop.body.weight }; } } catch { /* sin permiso de medidas */ }
  for (const k of Object.keys(H).sort().slice(0, -400)) delete H[k];
  const sleep = (sl.records || []).find(s => !s.nap && s.score_state === 'SCORED');
  if (sleep) {
    const e = loc(sleep.end), s = loc(sleep.start); const st = sleep.score?.stage_summary || {};
    const ms = (st.total_light_sleep_time_milli || 0) + (st.total_slow_wave_sleep_time_milli || 0) + (st.total_rem_sleep_time_milli || 0);
    whoop.sleep = { date: e.date, hours: Math.round(ms / 36e5 * 10) / 10, performance: Math.round(sleep.score?.sleep_performance_percentage ?? 0), startMin: s.date === e.date ? s.min : s.min - 1440, endMin: e.min };
  }
  const r0 = (rec.records || [])[0];
  if (r0?.score) whoop.recovery = { date: whoop.sleep?.date || loc(r0.created_at).date, score: Math.round(r0.score.recovery_score), hrv: Math.round(r0.score.hrv_rmssd_milli), rhr: Math.round(r0.score.resting_heart_rate) };
  const c0 = (cy.records || [])[0]; if (c0?.score) whoop.strain = c0.score.strain;
  const fresh = (wo.records || []).map(w => ({ id: w.id, date: loc(w.start).date, startMin: loc(w.start).min, sport: w.sport_name || String(w.sport_id ?? ''), strain: w.score?.strain, km: w.score?.distance_meter ? Math.round(w.score.distance_meter / 100) / 10 : null, min: w.end ? Math.round((new Date(w.end) - new Date(w.start)) / 60000) : null }));
  const keep = new Map([...(user.whoop?.workouts || []), ...fresh].map(w => [w.id || w.date + '-' + w.startMin, w])); // 35 días para el plan de carrera
  whoop.workouts = [...keep.values()].filter(w => w.date >= E.addDays(loc(new Date().toISOString()).date, -35)).sort((a, b) => a.date.localeCompare(b.date));
  await db.saveWhoop(user.id, whoop, t);
  return whoop;
}

// ───────── tiempo de uso (a partir de las automatizaciones «Se abre» / «Se cierra» de Atajos) ─────────
export function usageFrom(rows, nowMs = Date.now()) {
  // filas: «Instagram» (se abre), «close:Instagram» (se cierra), «pass:Instagram|motivo» (sigue tras la pausa),
  // «skip:Instagram» (lo deja tras la pausa), «call:excuse» (un atajo de Siri). Las que llevan «:» no cuentan como aperturas.
  const days = {}; const open = {}; const health = {}; const intents = [];
  for (const r of rows) {
    const d = r.local_date; days[d] ??= { opens: 0, minutes: 0, apps: {}, passes: 0, skips: 0 };
    const raw = String(r.app); const ci = raw.indexOf(':'); const kind = ci > 0 ? raw.slice(0, ci) : 'open'; const rest = ci > 0 ? raw.slice(ci + 1) : raw;
    const [app, why] = rest.split('|'); const t = new Date(r.at).getTime(); health[kind] = Math.max(health[kind] || 0, t);
    if (kind === 'call') { health['call:' + app] = Math.max(health['call:' + app] || 0, t); continue; }
    const A = (days[d].apps[app] ??= { opens: 0, minutes: 0 });
    if (kind === 'open') { days[d].opens++; A.opens++; open[app] = { t, d }; }
    else if (kind === 'close') { if (open[app]) { const m = Math.min(60, (t - open[app].t) / 60000); if (m > 0) { A.minutes += m; days[d].minutes += m; } delete open[app]; } }
    else if (kind === 'pass') { days[d].passes++; if (why) intents.push({ date: d, at: r.at, app, why }); }
    else if (kind === 'skip') days[d].skips++;
  }
  for (const [app, o] of Object.entries(open)) { const m = Math.min(30, (nowMs - o.t) / 60000); if (m > 0 && m < 30) { days[o.d].apps[app].minutes += m; days[o.d].minutes += m; } }
  for (const v of Object.values(days)) { v.minutes = Math.round(v.minutes); for (const a of Object.values(v.apps)) a.minutes = Math.round(a.minutes); }
  Object.defineProperty(days, '_health', { value: health, enumerable: false }); Object.defineProperty(days, '_intents', { value: intents.slice(-40), enumerable: false });
  return days;
}
export async function usageFor(id, date, back = 0) {
  const from = back ? E.addDays(date, -back) : date;
  const rows = await db.opensList(id, from, date); const days = usageFrom(rows);
  return { today: days[date] || { opens: 0, minutes: 0, apps: {}, passes: 0, skips: 0 }, days: { ...days }, health: days._health, intents: days._intents };
}
