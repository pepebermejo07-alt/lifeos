// Conexiones con otras apps. Cada una vuelca números diarios en el mismo historial que Whoop
// (users.whoop.history[fecha][métrica]) y un resumen en users.whoop.ext[app].
// Las claves secretas se guardan aparte, en Storage privado (conns/<id>.json), y nunca vuelven al móvil.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { db, storage, BUCKET, origin } from './_lib.js';
import * as E from '../public/engine.js';

const hasDB = !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
const DEV = process.env.LIFEOS_DEV_FILE || '/tmp/lifeos-dev.json';

// ───────── secretos por usuario ─────────
export const secrets = {
  async get(u) {
    if (!hasDB) { try { return JSON.parse(fs.readFileSync(DEV)).conns?.[u] || {}; } catch { return {}; } }
    const r = await storage(`object/${BUCKET}/conns/${u}.json`); if (!r.ok) return {};
    try { return await r.json(); } catch { return {}; }
  },
  async set(u, obj) {
    if (!hasDB) { const d = JSON.parse(fs.readFileSync(DEV)); (d.conns ??= {})[u] = obj; return fs.writeFileSync(DEV, JSON.stringify(d)); }
    let r = await storage(`object/${BUCKET}/conns/${u}.json`, { method: 'POST', data: obj });
    if (r.status === 404 || r.status === 400) { await storage('bucket', { method: 'POST', data: { id: BUCKET, name: BUCKET, public: false } }); r = await storage(`object/${BUCKET}/conns/${u}.json`, { method: 'POST', data: obj }); }
    if (!r.ok) throw new Error(`No se pudo guardar la clave (${r.status})`);
  },
};

// ───────── utilidades ─────────
const T = 9000;
async function j(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(T), headers: { 'User-Agent': 'LifeOS/1.0', Accept: 'application/json', ...(opt.headers || {}) } });
  const txt = await r.text(); if (!r.ok) throw new Error(`${r.status} ${txt.slice(0, 120)}`);
  try { return { data: JSON.parse(txt), headers: r.headers }; } catch { return { data: txt, headers: r.headers }; }
}
const tz = (st) => st?.profile?.tz || 'Europe/Madrid';
const dateOf = (iso, st) => E.logicalNow(E.localNow(tz(st), new Date(iso))).date;
const today = (st) => E.logicalNow(E.localNow(tz(st))).date;
const r1 = (x) => Math.round(x * 10) / 10;
// suma en el historial solo los días que la app ha devuelto enteros (para no duplicar)
function putDays(H, days, keys) { for (const [d, v] of Object.entries(days)) { H[d] = { ...(H[d] || {}) }; for (const k of keys) H[d][k] = v[k] != null ? r1(v[k]) : 0; } }

// ───────── adaptadores ─────────
// fields: lo que pide el formulario (secret: se guarda en Storage). every: minutos entre sincronizaciones.
export const PROVIDERS = {
  duolingo: {
    name: 'Duolingo', every: 30, fields: [{ k: 'username', label: 'Tu nombre de usuario', secret: false }],
    async sync(c, st, H) {
      const { data } = await j(`https://www.duolingo.com/2017-06-30/users?username=${encodeURIComponent(c.username)}&fields=streak,totalXp,streakData,learningLanguage,courses`);
      const u = data?.users?.[0]; if (!u) throw new Error('No encuentro ese usuario (¿perfil privado?)');
      const t = today(st); const prev = Object.keys(H).filter(d => d < t && H[d].duoTotal != null).sort().at(-1);
      const base = prev ? H[prev].duoTotal : u.totalXp; H[t] = { ...(H[t] || {}), duoTotal: u.totalXp, duoXp: Math.max(0, u.totalXp - base), duoStreak: u.streak };
      const ext = u.streakData?.currentStreak?.endDate === t || (H[t].duoXp > 0);
      return { streak: u.streak, totalXp: u.totalXp, today: ext, xpToday: H[t].duoXp, lang: u.learningLanguage };
    },
  },
  strava: {
    name: 'Strava', every: 60, oauth: true, env: ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET'],
    authUrl: (req, u) => `https://www.strava.com/oauth/authorize?${new URLSearchParams({ client_id: process.env.STRAVA_CLIENT_ID, redirect_uri: `${origin(req)}/api/connect/strava/callback`, response_type: 'code', approval_prompt: 'auto', scope: 'activity:read_all', state: u })}`,
    async exchange(req, code) { const { data } = await j('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: process.env.STRAVA_CLIENT_ID, client_secret: process.env.STRAVA_CLIENT_SECRET, code, grant_type: 'authorization_code' }) }); return { access: data.access_token, refresh: data.refresh_token, exp: data.expires_at }; },
    async sync(c, st, H, save) {
      if (!c.exp || c.exp * 1000 < Date.now() + 60000) { const { data } = await j('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: process.env.STRAVA_CLIENT_ID, client_secret: process.env.STRAVA_CLIENT_SECRET, refresh_token: c.refresh, grant_type: 'refresh_token' }) }); Object.assign(c, { access: data.access_token, refresh: data.refresh_token, exp: data.expires_at }); await save(); }
      const after = Math.floor((Date.now() - 14 * 86400000) / 1000);
      const { data } = await j(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=60`, { headers: { Authorization: `Bearer ${c.access}` } });
      const days = {}; for (let i = 0; i < 14; i++) days[E.addDays(today(st), -i)] = { runKmW: 0, rideKm: 0 };
      const list = [];
      for (const a of data || []) { const d = dateOf(a.start_date, st); if (!days[d]) continue; const km = (a.distance || 0) / 1000; if (/Run/.test(a.sport_type || a.type)) days[d].runKmW += km; if (/Ride/.test(a.sport_type || a.type)) days[d].rideKm += km; list.push({ id: 'strava-' + a.id, date: d, startMin: E.localNow(tz(st), new Date(a.start_date)).min, sport: a.sport_type || a.type, km: r1(km) }); }
      putDays(H, days, ['runKmW', 'rideKm']);
      return { workouts: list.filter(w => w.date >= E.addDays(today(st), -7)), noAI: true };
    },
  },
  zotero: {
    name: 'Zotero', every: 180, fields: [{ k: 'userId', label: 'User ID (número)', secret: false }, { k: 'key', label: 'API key', secret: true }], help: 'zotero.org/settings/keys → «Your userID» y «Create new private key» (solo lectura).',
    async sync(c, st, H) {
      const { data, headers } = await j(`https://api.zotero.org/users/${encodeURIComponent(c.userId)}/items/top?sort=dateAdded&direction=desc&limit=50&format=json`, { headers: { 'Zotero-API-Key': c.key, 'Zotero-API-Version': '3' } });
      const days = {}; for (let i = 0; i < 30; i++) days[E.addDays(today(st), -i)] = { papers: 0 };
      for (const it of data || []) { const d = dateOf(it.data?.dateAdded || it.meta?.dateAdded || new Date().toISOString(), st); if (days[d]) days[d].papers++; }
      putDays(H, days, ['papers']);
      return { total: Number(headers.get('total-results')) || (data || []).length, recent: (data || []).slice(0, 3).map(it => it.data?.title).filter(Boolean) };
    },
  },
  github: {
    name: 'GitHub', every: 120, fields: [{ k: 'username', label: 'Usuario', secret: false }, { k: 'token', label: 'Token (opcional, para repos privados)', secret: true, optional: true }],
    async sync(c, st, H) {
      const { data } = await j(`https://api.github.com/users/${encodeURIComponent(c.username)}/events?per_page=100`, { headers: c.token ? { Authorization: `Bearer ${c.token}` } : {} });
      const days = {}; for (let i = 0; i < 14; i++) days[E.addDays(today(st), -i)] = { commits: 0 };
      for (const ev of data || []) if (ev.type === 'PushEvent') { const d = dateOf(ev.created_at, st); if (days[d]) days[d].commits += ev.payload?.size || ev.payload?.distinct_size || 1; }
      putDays(H, days, ['commits']);
      return { repos: [...new Set((data || []).filter(e => e.type === 'PushEvent').map(e => e.repo?.name))].slice(0, 3) };
    },
  },
  trading212: {
    name: 'Trading 212', every: 240, fields: [{ k: 'key', label: 'API key', secret: true }, { k: 'secret', label: 'API secret', secret: true }], help: 'App de Trading 212 → Ajustes → API (Beta) → Generar clave. Marca solo permisos de lectura (cuenta y cartera).',
    async sync(c, st, H) {
      const auth = { Authorization: 'Basic ' + Buffer.from(`${c.key}:${c.secret}`).toString('base64') };
      let a; try { a = (await j('https://live.trading212.com/api/v0/equity/account/summary', { headers: auth })).data; } catch { a = (await j('https://live.trading212.com/api/v0/equity/account/cash', { headers: auth })).data; }
      const total = a.totalValue ?? a.total ?? null; const ppl = a.investments?.unrealizedProfitLoss ?? a.ppl ?? null; const cash = a.cash?.availableToTrade ?? a.free ?? null;
      const t = today(st); if (total != null) H[t] = { ...(H[t] || {}), portfolio: r1(total) };
      return { total, ppl, cash, currency: a.currency || 'EUR' };
    },
  },
  bank: {
    name: 'Banco (Revolut y otros)', every: 360, oauth: true, env: ['EB_APP_ID', 'EB_PRIVATE_KEY'],
    async authUrl(req, u, q) {
      const { data } = await j('https://api.enablebanking.com/auth', { method: 'POST', headers: { Authorization: `Bearer ${ebJwt()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ access: { valid_until: new Date(Date.now() + 89 * 86400000).toISOString() }, aspsp: { name: q.bank || 'Revolut', country: q.country || 'ES' }, state: u, redirect_url: `${origin(req)}/api/connect/bank/callback`, psu_type: 'personal' }) });
      return data.url;
    },
    async exchange(req, code) { const { data } = await j('https://api.enablebanking.com/sessions', { method: 'POST', headers: { Authorization: `Bearer ${ebJwt()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }); return { session: data.session_id, accounts: (data.accounts || []).map(a => a.uid), until: data.access?.valid_until }; },
    async sync(c, st, H) {
      const h = { Authorization: `Bearer ${ebJwt()}` }; const from = E.addDays(today(st), -30);
      const days = {}; for (let i = 0; i < 30; i++) days[E.addDays(today(st), -i)] = { spend: 0, income: 0 };
      let balance = 0; const merch = {};
      for (const acc of c.accounts || []) {
        const { data: b } = await j(`https://api.enablebanking.com/accounts/${acc}/balances`, { headers: h });
        const bal = (b.balances || []).find(x => /CLAV|ITAV|XPCD|ITBD|CLBD/.test(x.balance_type)) || b.balances?.[0]; if (bal) balance += Number(bal.balance_amount?.amount || 0);
        let key = null, pages = 0;
        do {
          const { data: t } = await j(`https://api.enablebanking.com/accounts/${acc}/transactions?date_from=${from}${key ? `&continuation_key=${encodeURIComponent(key)}` : ''}`, { headers: h });
          for (const x of t.transactions || []) {
            const d = x.booking_date || x.value_date || x.transaction_date; if (!days[d]) continue; const amt = Number(x.transaction_amount?.amount || 0);
            const who = x.creditor?.name || x.debtor?.name || (x.remittance_information || [])[0] || '';
            if (/revolut|transfer|traspaso|savings|ahorro|hucha|vault/i.test(who) && !x.creditor?.name) continue; // movimientos entre tus cuentas
            if (x.credit_debit_indicator === 'DBIT') { days[d].spend += amt; if (d >= E.addDays(today(st), -6)) merch[who || 'Otros'] = (merch[who || 'Otros'] || 0) + amt; } else days[d].income += amt;
          }
          key = t.continuation_key; pages++;
        } while (key && pages < 5);
      }
      putDays(H, days, ['spend', 'income']); const t = today(st); H[t] = { ...(H[t] || {}), balance: Math.round(balance) };
      return { balance: Math.round(balance), week: Math.round(Object.values(merch).reduce((a, b) => a + b, 0)), top: Object.entries(merch).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [k.slice(0, 28), Math.round(v)]), until: c.until };
    },
  },
};
export const ebToken = () => ebJwt();
function ebJwt() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000);
  const head = b64({ typ: 'JWT', alg: 'RS256', kid: process.env.EB_APP_ID }), body = b64({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 3600 });
  const key = String(process.env.EB_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  return `${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
}

// Sincroniza las apps que toquen (o todas con force). Devuelve el objeto whoop actualizado.
export async function syncConns(user, { force = false, only } = {}) {
  const sec = await secrets.get(user.id); const names = Object.keys(sec).filter(p => PROVIDERS[p] && (!only || p === only));
  if (!names.length) return user.whoop;
  const W = { ...(user.whoop || {}) }; W.history = { ...(W.history || {}) }; W.ext = { ...(W.ext || {}) };
  let dirtySec = false;
  const due = names.filter(p => force || !W.ext[p]?.at || Date.now() - W.ext[p].at > PROVIDERS[p].every * 60000 - 30000);
  if (!due.length) return user.whoop;
  await Promise.all(due.map(async (p) => {
    const P = PROVIDERS[p];
    if (P.env && !P.env.every(k => process.env[k])) { W.ext[p] = { ...(W.ext[p] || {}), at: Date.now(), error: `Falta ${P.env.join(' y ')} en Vercel` }; return; }
    try { const r = await P.sync(sec[p], user.state, W.history, async () => { dirtySec = true; }); W.ext[p] = { ...r, at: Date.now(), ok: true }; }
    catch (e) { W.ext[p] = { ...(W.ext[p] || {}), at: Date.now(), ok: false, error: String(e.message).slice(0, 140) }; }
  }));
  if (dirtySec) await secrets.set(user.id, sec);
  await db.saveWhoop(user.id, W); return W;
}
export async function saveConn(u, p, values) {
  const P = PROVIDERS[p]; if (!P) throw new Error('App desconocida');
  const sec = await secrets.get(u); const prev = sec[p] || {}; const c = { ...prev };
  for (const f of P.fields || []) { const v = String(values?.[f.k] ?? '').trim(); if (v) c[f.k] = v; else if (!f.optional && !prev[f.k]) throw new Error(`Falta: ${f.label}`); }
  sec[p] = c; await secrets.set(u, sec);
}
export async function removeConn(u, p) {
  const sec = await secrets.get(u); delete sec[p]; await secrets.set(u, sec);
  const user = await db.getUser(u); if (user?.whoop?.ext?.[p]) { const W = { ...user.whoop, ext: { ...user.whoop.ext } }; delete W.ext[p]; await db.saveWhoop(u, W); }
}
export async function saveOAuth(u, p, tokens) { const sec = await secrets.get(u); sec[p] = tokens; await secrets.set(u, sec); }


// ───────── precios de la cartera (sin claves: Yahoo Finance y CoinGecko) ─────────
const YH = 'https://query1.finance.yahoo.com/v8/finance/chart/';
async function yquote(sym) {
  const { data } = await j(`${YH}${encodeURIComponent(sym)}?range=5d&interval=1d`);
  const m = data?.chart?.result?.[0]?.meta; if (!m || m.regularMarketPrice == null) throw new Error('sin precio');
  let price = m.regularMarketPrice, prev = m.chartPreviousClose ?? m.previousClose ?? price, cur = m.currency || 'EUR';
  if (cur === 'GBp' || cur === 'GBX') { price /= 100; prev /= 100; cur = 'GBP'; }
  return { price, prev, cur, name: m.longName || m.shortName || sym };
}
export async function syncPrices(user, { force = false } = {}) {
  const pos = (user.state?.finance?.positions || []).filter(p => p.kind !== 'efectivo' && (p.price == null || p.price === '') && p.symbol && !user.state?.deleted?.[p.id]);
  const W = { ...(user.whoop || {}) }; W.ext = { ...(W.ext || {}) }; W.history = { ...(W.history || {}) };
  const P = { ...(W.ext.prices || {}) }; if (!force && P._at && Date.now() - P._at < 55 * 60000) return user.whoop;
  const fx = { EUR: 1 }; const getFx = async (cur) => { if (fx[cur] != null) return fx[cur]; try { fx[cur] = (await yquote(`${cur}EUR=X`)).price; } catch { fx[cur] = null; } return fx[cur]; };
  const crypto = pos.filter(p => p.kind === 'cripto'); const rest = pos.filter(p => p.kind !== 'cripto');
  await Promise.all(rest.slice(0, 25).map(async (p) => {
    try { const q = await yquote(p.symbol); const r = await getFx(q.cur); P[p.symbol] = { price: q.price, cur: q.cur, eur: r != null ? q.price * r : null, prevEur: r != null ? q.prev * r : null, chg: q.prev ? (q.price - q.prev) / q.prev * 100 : null, at: Date.now(), name: q.name }; }
    catch (e) { P[p.symbol] = { ...(P[p.symbol] || {}), error: String(e.message).slice(0, 60) }; }
  }));
  if (crypto.length) {
    try {
      const ids = [...new Set(crypto.map(p => (p.cgId || p.symbol).toLowerCase()))].join(',');
      const { data } = await j(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=eur&include_24hr_change=true`);
      for (const p of crypto) { const v = data[(p.cgId || p.symbol).toLowerCase()]; if (v?.eur != null) P[p.symbol] = { price: v.eur, cur: 'EUR', eur: v.eur, prevEur: v.eur / (1 + (v.eur_24h_change || 0) / 100), chg: v.eur_24h_change ?? null, at: Date.now() }; else P[p.symbol] = { ...(P[p.symbol] || {}), error: 'no encontrado' }; }
    } catch (e) { for (const p of crypto) P[p.symbol] = { ...(P[p.symbol] || {}), error: String(e.message).slice(0, 60) }; }
  }
  P._at = Date.now(); W.ext.prices = P;
  const pf = E.portfolio(user.state, P); const t = today(user.state);
  if (pf.rows.length && !pf.missing) W.history[t] = { ...(W.history[t] || {}), portfolio: Math.round(pf.total), ...(pf.plPct != null ? { portfolioRet: Math.round(pf.plPct * 10) / 10 } : {}) };
  await db.saveWhoop(user.id, W); return W;
}
export async function searchSymbols(q, kind) {
  if (kind === 'cripto') { const { data } = await j(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`); return (data.coins || []).slice(0, 8).map(c => ({ symbol: c.symbol.toUpperCase(), cgId: c.id, name: c.name, kind: 'cripto' })); }
  const { data } = await j(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&lang=es-ES&region=ES`);
  const K = { EQUITY: 'accion', ETF: 'etf', MUTUALFUND: 'fondo', CRYPTOCURRENCY: 'cripto' };
  return (data.quotes || []).filter(x => x.symbol).slice(0, 8).map(x => ({ symbol: x.symbol, name: x.longname || x.shortname || x.symbol, kind: K[x.quoteType] || 'accion', exch: x.exchDisp || x.exchange }));
}
