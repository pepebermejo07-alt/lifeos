import { skyColors, arcPt, arcPath, sunTone } from './sky.js';
import * as E from './engine.js';
import * as B from './bank.js';
import { remindersOn, repLabel } from './reminders.js';
import { ICADE_2C, VOLUNTARIADO, TRAFFIC_ICADE, FACTION_IDEAS } from './presets.js';

const LS = 'lifeos';
const qs = new URLSearchParams(location.search);
const DEBUG_NOW = qs.get('now'); // ?now=2027-01-19T10:40 para pruebas
const T0 = Date.now();
let S = load();
let SERVER = { whoop: null, opensToday: 0, online: false, ai: false };
let pulled = false, viewDate = null, expanded = null, lastMinute = -1, saludTab = null, PL = null, planDay = null;

// ───────── identidad y datos ─────────
function uidGet() {
  if (qs.get('u')) localStorage.setItem(LS + ':uid', qs.get('u'));
  let id = localStorage.getItem(LS + ':uid');
  if (!id) { const a = new Uint8Array(16); crypto.getRandomValues(a); id = [...a].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 24); localStorage.setItem(LS + ':uid', id); }
  return id;
}
const UID = uidGet();
setTimeout(() => { try { pushState0().then(v => { const was = localStorage.getItem('lifeos:push'); localStorage.setItem(LS + ':push', v === 'on' ? 'on' : 'off'); if ((v === 'on') !== (was === 'on') && typeof draw === 'function' && S) draw(); }); } catch { } }, 1500);
function load() { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }
let syncT = null;
function save(render = true) {
  S.updatedAt = Date.now(); localStorage.setItem(LS, JSON.stringify(S));
  clearTimeout(syncT); syncT = setTimeout(pushState, 700);
  if (render) draw();
}
async function api(path, opts = {}) {
  const r = await fetch('/api/' + path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) { let m = await r.text(); try { m = JSON.parse(m).error || m; } catch {} throw new Error(m); }
  return r.headers.get('content-type')?.includes('json') ? r.json() : r.text();
}
let serverVer = Number(localStorage.getItem(LS + ':ver')) || null;
const setVer = (v) => { serverVer = v || serverVer; if (serverVer) localStorage.setItem(LS + ':ver', serverVer); };
async function pushState(retry = 0) {
  if (!S) return;
  try {
    const r = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ u: UID, state: S, base: serverVer }) });
    if (r.status === 409 && retry < 2) { const { state: remote, guarded } = await r.json(); if (guarded) { S = remote; setVer(remote.updatedAt); localStorage.setItem(LS, JSON.stringify(S)); draw(); toast('Recuperados tus datos del servidor'); return; } S = E.mergeStates(remote, S); S.updatedAt = Date.now(); setVer(remote.updatedAt); localStorage.setItem(LS, JSON.stringify(S)); draw(); return pushState(retry + 1); }
    if (r.ok) { setVer(S.updatedAt); SERVER.online = true; if (S.restoreOf) { delete S.restoreOf; localStorage.setItem(LS, JSON.stringify(S)); } } else SERVER.online = false;
  } catch { SERVER.online = false; }
}
const tomb = (id) => { S.deleted ??= {}; S.deleted[id] = Date.now(); };
async function pullState() {
  try {
    const r = await api('state?u=' + UID);
    SERVER = { ...SERVER, whoop: r.whoop, opensToday: r.opensToday || 0, usage: r.usage || null, online: true, ai: !!r.ai }; E.setWhoop(r.whoop);
    if (r.state && S && (r.state.updatedAt || 0) > (S.updatedAt || 0)) { S = (S.updatedAt || 0) > (serverVer || 0) ? E.mergeStates(r.state, S) : r.state; setVer(r.state.updatedAt); localStorage.setItem(LS, JSON.stringify(S)); if (S !== r.state) pushState(); }
    else if (r.state && !S) { S = r.state; setVer(r.state.updatedAt); localStorage.setItem(LS, JSON.stringify(S)); }
    else if (S && (!r.state || (S.updatedAt || 0) > (r.state.updatedAt || 0))) { if (r.state) setVer(r.state.updatedAt); pushState(); }
    else if (r.state) setVer(r.state.updatedAt);
    migrate();
    if (S?.version === 2 && SERVER.whoop && (E.applyWhoopWorkouts(S, SERVER.whoop) | E.applyExt(S, SERVER.whoop, now()))) save(false);
  } catch { SERVER.online = false; }
  pulled = true; draw();
}
function migrate() {
  if (S?.profile && !S.m_nc) { S.m_nc = true; S.profile.commuteMin = 0; if (S.training) S.training.gymTravel = 0; }
  if (S?.version === 2 && S.appearance?.today && !S.appearance.today.some(c => c.id === 'panel')) { S.appearance.today.unshift({ id: 'panel', on: true }); const r = S.appearance.today.find(c => c.id === 'rings'); if (r) r.on = false; }
  // 1 de enero de 2027: todo lo del curso espera al 18. Hasta entonces solo libro, creatina, finanzas, francés y los exámenes
  if (S?.version === 2 && S.setupDone && !S.m_soft && now().date < '2027-01-18' && (S.training?.routines || []).length && (S.schedule?.terms || []).some(t => t.from === '2027-01-18')) {
    const D = '2027-01-18'; S.m_soft = true; S.settings.softUntil = D; const t = Date.now();
    for (const r of S.recurring || []) if (!r.from || r.from < D) { r.from = D; r.updatedAt = t; }
    for (const h of S.habits || []) if (!h.critical && (!h.from || h.from < D)) { h.from = D; h.updatedAt = t; }
    for (const q of S.programs || []) if (['run', 'write'].includes(q.type) && (!q.start || q.start < D)) { q.start = D; q.updatedAt = t; }
    if (S.profile?.wake) S.profile.wake.from = D; save(false);
  }
  if (S?.version === 2 && S.setupDone && !S.mass) { S.mass = { on: true }; save(false); } // misa en San Fernando, la pidió el 1 de enero de 2027
  if (S?.version === 2 && S.setupDone && !S.m_auto) { S.m_auto = true; S.settings.autoWeek = true; save(false); } // el plan sale solo cada semana
  if (S?.version === 2 && S.setupDone && !S.m_book) { S.m_book = true; for (const h of S.habits || []) if (h.link?.metric === 'duoXp') { delete h.link; h.updatedAt = Date.now(); } // libros que se guardaron como tarea
    for (const t of (S.tasks || []).filter(t => !t.done && !S.deleted?.[t.id] && t.type === 'tarea')) { const b = E.parseBook(t.title); if (!b) continue; E.applyCapture(S, b, now().date); tomb(t.id); S.tasks = S.tasks.filter(x => x.id !== t.id); if (!b.pages) bookPages(b.title); } save(false); }
  triMigrate();
  // Solo la primerísima versión (sin número) se rehace, y antes se guarda una copia. Versiones nuevas nunca borran nada.
  if (S && !S.version) {
    try { localStorage.setItem(LS + ':backup-v1', JSON.stringify(S)); } catch { }
    const name = S.profile?.name || '';
    S = E.blankState({ name, tz: S.profile?.tz || 'Europe/Madrid', start: '2027-01-03' });
    save(false);
  }
}

// Tres facciones y nada de Duolingo (1 de enero de 2027). Los ids son fijos para que todos los dispositivos lleguen a lo mismo
const TRI = [{ id: 'fisico', name: 'Físico', color: '#FF6B6B', prio: 'high' }, { id: 'personal', name: 'Personal', color: '#F5A524' }, { id: 'profesional', name: 'Profesional', color: '#5AA9FF', prio: 'high' }];
const isTri = () => S.factions?.some(f => f.id === 'fisico');
function triMigrate(force) {
  if (!S?.setupDone || S.version !== 2 || (S.m_tri && !force)) return; const t = Date.now(); S.m_tri = true;
  const duo = (x) => /duolingo/i.test(x.title || ''); const gone = new Set((S.habits || []).filter(duo).map(h => h.id));
  for (const g of S.goals || []) if (duo(g) || gone.has(String(g.auto?.prefix || g.auto?.id || '').replace(/^habit:/, '')) || /^duo/.test(g.auto?.metric || '')) tomb(g.id);
  for (const id of gone) tomb(id); S.habits = (S.habits || []).filter(h => !gone.has(h.id)); S.goals = (S.goals || []).filter(g => !S.deleted?.[g.id]);
  for (const k of ['duoXp', 'duoStreak']) if (S.metrics?.[k]) delete S.metrics[k];
  const old = Object.fromEntries((S.factions || []).map(f => [f.id, E.norm(f.name)]));
  const FIS = /gym|gimnas|entren|corr(er|o)|carrera|run|creatin|dorm|sue[nñ]o|salud|deporte|p[aá]del|nataci|yoga|estir|pasos|peso|fuerza/i, PRO = /estudi|examen|clase|media|nota|apuntes|icade|univers|trabajo|pr[aá]cticas|carrera profes|ingl[eé]s|cv|linkedin/i;
  const to = (x, ttl) => { const f = old[x.faction] || ''; if (TRI.some(z => z.id === x.faction)) return x.faction; if (/salud|deport|fisic|gym|cuerpo/.test(f)) return 'fisico'; if (/estudi|univers|carrera|trabaj|profes/.test(f)) return 'profesional'; const s = ttl ?? x.title ?? x.name ?? ''; return /caf[eé]|misa|volunt/i.test(s) ? 'personal' : FIS.test(s) ? 'fisico' : PRO.test(s) ? 'profesional' : 'personal'; };
  for (const k of ['habits', 'goals', 'recurring', 'projects']) for (const x of S[k] || []) { x.faction = to(x); x.updatedAt = t; }
  for (const q of S.programs || []) { q.faction = q.type === 'run' ? 'fisico' : ['study', 'exam'].includes(q.type) ? 'profesional' : 'personal'; q.updatedAt = t; }
  for (const g of S.goals || []) { if (g.auto?.type === 'composite') { g.faction = 'fisico'; const C = g.auto.components || []; if (C.length >= 5) for (const c of E.HEALTHSPAN_TEMPLATE.components) if (!C.some(x => x.metric === c.metric)) C.push({ ...c }); } else if (/booksDone|pages/.test(g.auto?.metric || '') || g.auto?.type === 'cushion') g.faction = 'personal'; else if (['gym', 'run'].includes(g.auto?.prefix) || g.auto?.type === 'runLong') g.faction = 'fisico'; }
  const MF = { wake: 'fisico', training: 'fisico', nutrition: 'fisico', study: 'profesional', aptitude: 'profesional', projects: 'profesional', habits: 'personal', finance: 'personal', close: null }; for (const [k, f] of Object.entries(MF)) if (S.modules?.[k]) S.modules[k].faction = f;
  for (const L of Object.values(S.extraBlocks || {})) for (const b of L || []) b.faction = to(b); for (const w of Object.values(S.weeks || {})) for (const d of Object.values(w.days || {})) for (const f of d.fixed || []) f.faction = to(f);
  for (const f of S.factions || []) if (!TRI.some(z => z.id === f.id)) tomb(f.id);
  S.factions = TRI.map(f => ({ ...f, updatedAt: t })); for (const x of S.supps || []) if (/creatina/i.test(x.name) && x.when !== 'at') { x.when = 'auto'; x.updatedAt = t; }
  S.creatineWhen = 'auto'; if (!S.creatineOff && !B.hasSupp(S, B.SUPPS[0]) && B.suppGate(S, now().date).ok) addCreatine(true);
  for (const b of S.reading?.books || []) if (b.cover) { delete b.cover; b.updatedAt = t; }
  save(false);
}

// ───────── tiempo ─────────
function realNow() {
  if (DEBUG_NOW) { const [d, t] = DEBUG_NOW.split('T'); const el = Math.floor((Date.now() - T0) / 1000); return { date: d, min: E.hm(t) + Math.floor(el / 60), sec: el % 60, dow: E.isoDow(d) }; }
  return E.localNow(S?.profile?.tz || 'Europe/Madrid');
}
const now = () => E.logicalNow(realNow());
const ctx = () => ({ whoop: SERVER.whoop, opens: SERVER.opensToday, usage: SERVER.usage?.today, nowMin: now().min });
const plan = (d) => E.buildDay(S, d, ctx());

// ───────── apariencia ─────────
const mq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const a = S?.appearance || {}; const t = a.theme || 'auto';
  const theme = t === 'auto' ? (mq.matches ? 'dark' : 'light') : t;
  { const hh = Math.floor((realNow().min % 1440) / 60); document.documentElement.dataset.phase = hh >= 5 && hh < 10 ? 'dawn' : hh < 17 && hh >= 10 ? 'day' : hh >= 17 && hh < 21 ? 'dusk' : 'night'; }
  document.documentElement.dataset.theme = theme; document.documentElement.dataset.style = a.style || 'solid';
  document.documentElement.style.setProperty('--accent', a.accent || '#0A84FF');
  document.documentElement.dataset.bg = a.bg ? '1' : ''; const wall = document.querySelector('.wall');
  if (wall) wall.style.backgroundImage = a.bg && UID ? `url("${`/api/photo?u=${UID}&path=${encodeURIComponent(a.bg)}`}")` : '';
  { const n0 = now(); const k = skyColors(n0.date, n0.min); const R = document.documentElement; k.c.forEach((x, i) => R.style.setProperty('--k' + i, x)); R.dataset.night = k.night ? '1' : '';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', k.c[0]); }
}
mq.addEventListener?.('change', () => { applyTheme(); });

// ───────── utilidades UI ─────────
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fc = (id) => id ? E.fColor(S, id) : 'var(--accent)';
// Iconos de línea propios: mismo trazo, mismo tamaño, color de la facción (sin emojis)
const KI = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1"/>',
  moon: '<path d="M19.5 14.2A7.5 7.5 0 119.8 4.5a6 6 0 009.7 9.7z"/>',
  fork: '<path d="M7 3v7.5a2 2 0 002 2V21M11 3v7.5M7 7h4M17 3c-1.6 0-2.8 2-2.8 4.8s1.2 3.9 2.8 3.9V21"/>',
  lift: '<path d="M6.5 7v10M17.5 7v10M4 9.5v5M20 9.5v5M6.5 12h11"/>',
  run: '<circle cx="14.5" cy="4.5" r="1.6"/><path d="M8 20.5l3-5.5 3 2.5 1-5.5M6.5 10.5l3.5-2 4 1 2.5 3.5 2.5.5M11 15l-2-3"/>',
  core: '<circle cx="12" cy="5" r="1.8"/><path d="M5 11.5c2.5-1 4.5-1.5 7-1.5s4.5.5 7 1.5M12 10v5M8.5 20l3.5-5 3.5 5"/>',
  book: '<path d="M12 6.5C10.3 5.2 8 4.5 4.5 4.5v13.5c3.5 0 5.8.7 7.5 2 1.7-1.3 4-2 7.5-2V4.5c-3.5 0-5.8.7-7.5 2zM12 6.5V20"/>',
  cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.6v4.1c1.5 1.2 3.4 1.8 5.5 1.8s4-.6 5.5-1.8v-4.1M21.5 9.5v5"/>',
  pen: '<path d="M4 20l1-4.2L15.6 5.2a2 2 0 012.8 0l.4.4a2 2 0 010 2.8L8.2 19 4 20zM13.5 7.3l3.2 3.2"/>',
  car: '<path d="M5 16.5V12l1.8-4.5a1.5 1.5 0 011.4-1h7.6a1.5 1.5 0 011.4 1L19 12v4.5M5 12h14M4 16.5h16v2H4z"/><circle cx="8" cy="14.3" r=".6"/><circle cx="16" cy="14.3" r=".6"/>',
  dot: '<circle cx="12" cy="12" r="7.5"/><path d="M8.5 12.2l2.4 2.4 4.6-4.9"/>',
  puzzle: '<path d="M9.5 4.5h-4v4a2 2 0 110 4v4h4a2 2 0 104 0h4v-4a2 2 0 100-4v-4h-4a2 2 0 10-4 0z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  closeday: '<path d="M4 17.5h16M7 17.5a5 5 0 0110 0M12 7.5v2M6.3 10.2l1.3 1.3M17.7 10.2l-1.3 1.3"/>',
  drop: '<path d="M12 3.5s-5.5 6-5.5 10.2a5.5 5.5 0 0011 0C17.5 9.5 12 3.5 12 3.5z"/>',
  bell: '<path d="M6.5 16v-5a5.5 5.5 0 0111 0v5l1.5 1.5h-14zM10.2 20a2 2 0 003.6 0"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.3l2.4 2.4 4.6-4.9"/>',
  glass: '<path d="M7 3.5h10l-1 6.5a4 4 0 01-8 0zM12 14v6M8.5 20.5h7"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0113 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  cup: '<path d="M5 8.5h11v5.5a4.5 4.5 0 01-4.5 4.5h-2A4.5 4.5 0 015 14zM16 10h1.5a2.5 2.5 0 010 5H16M8 3.5v2M11 3.5v2"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z"/>',
  hands: '<path d="M7 12.5l3.2-3.2a2 2 0 012.8 0l4.5 4.5M3.5 13.5l4 4a3 3 0 004.2 0l5.8-5.8M14 7.5l2-2 4.5 4.5-2 2"/>',
  chart: '<path d="M4 19.5h16M6.5 15.5l4-4.5 3 2.5 5-6"/><path d="M15.5 7.5h3v3"/>',
  spark: '<path d="M12 3.5l1.8 4.9 4.9 1.8-4.9 1.8L12 17l-1.8-5-4.9-1.8 4.9-1.8z"/>',
  repeat: '<path d="M17 3.5l3 3-3 3M20 6.5H8a4 4 0 00-4 4v1M7 20.5l-3-3 3-3M4 17.5h12a4 4 0 004-4v-1"/>',
  chat: '<path d="M5 18.5l-1.5 2V7a3 3 0 013-3h11a3 3 0 013 3v8.5a3 3 0 01-3 3z"/><path d="M8 9.5h8M8 13h5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 01-17 0zM9 7.5c0-1.2 1-1.5 1-2.7M13.5 7.5c0-1.2 1-1.5 1-2.7"/>',
};
const KIND_ICO = { after: 'dot', fast: 'bowl', wake: 'sun', sleep: 'moon', meal: 'fork', gym: 'lift', workout: 'lift', run: 'run', core: 'core', study: 'book', class: 'cap', exam: 'pen', commute: 'car', habit: 'dot', project: 'puzzle', aptitud: 'spark', plan: 'cal', close: 'closeday', water: 'drop', reminder: 'bell', remind: 'bell', task: 'check', party: 'glass', goal: 'target', cal: 'cal', fixed: 'pin', read: 'book', free: 'cup', meet: 'hands', write: 'pen' };
const icoK = (k) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${KI[k] || KI.dot}</svg>`;
const emo = (b) => icoK(/volunt/i.test(b.title) ? 'hands' : /lectur|leer|libro/i.test(b.title) ? 'book' : /idioma|franc[eé]s|ingl[eé]s/i.test(b.title) ? 'globe' : /invers|ahorro|aportaci/i.test(b.title) ? 'chart' : /entrevista|reuni[oó]n|llamada/i.test(b.title) ? 'hands' : /correr|carrera/i.test(b.title) ? 'run' : /escrib|art[ií]culo/i.test(b.title) ? 'pen' : KIND_ICO[b.kind] || 'dot');
const fn = (id) => id ? E.fName(S, id) : '';
const ED = () => S?.edition || 2027;
const ic = (p, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I = {
  book: ic('<path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5"/>'),
  coin: ic('<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.8-1.5-1.3-2.8-1.3-1.7 0-2.8.8-2.8 2 0 2.9 5.8 1.5 5.8 4.3 0 1.2-1.2 2-2.9 2-1.4 0-2.5-.5-3-1.4M12 6.3v1.6M12 16.2v1.6"/>'),
  cap: ic('<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.2c1.5 1.3 3.4 2 5.5 2s4-.7 5.5-2v-4.2M21.5 9.5v5"/>'),
  today: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  week: ic('<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  year: ic('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>'),
  heart: ic('<path d="M12 20s-7.5-4.6-9.1-9.3C1.7 7.3 4 4.5 7.1 4.5c2 0 3.7 1.1 4.9 2.8 1.2-1.7 2.9-2.8 4.9-2.8 3.1 0 5.4 2.8 4.2 6.2C19.5 15.4 12 20 12 20z"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 000-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 00-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 007 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 000 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 002.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 002.6-1.5l2.4 1 2-3.4z"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>', 2.2),
  check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 3),
  lock: ic('<rect x="4.5" y="10.5" width="15" height="10.5" rx="3"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/>', 2),
  moon: ic('<path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/>'),
  bolt: ic('<path d="M13 2L4 14h6l-1 8 9-12h-6z"/>'),
  person: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.4 4.3-6.5 8-6.5s7 2.1 8 6.5"/>'),
  bell: ic('<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20.5a2 2 0 004 0"/>'),
  cal: ic('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  list: ic('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', 2.2),
  dumbbell: ic('<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>', 2.2),
  fork: ic('<path d="M7 3v8a2 2 0 002 2v8M11 3v8M7 7h4M17 3c-1.7 0-3 2-3 5s1.3 4 3 4v9"/>'),
  camera: ic('<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  link: ic('<path d="M10 14a4.5 4.5 0 006.4 0l3.2-3.2a4.5 4.5 0 00-6.4-6.4L12 5.6M14 10a4.5 4.5 0 00-6.4 0l-3.2 3.2a4.5 4.5 0 006.4 6.4l1.2-1.2"/>'),
  data: ic('<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
  palette: ic('<path d="M12 3a9 9 0 100 18c1.2 0 1.6-.9 1.2-1.8-.5-1.1.2-2.2 1.4-2.2H17a4 4 0 004-4c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="10" cy="7" r="1" fill="currentColor"/><circle cx="15" cy="7.5" r="1" fill="currentColor"/>'),
  grid: ic('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
  spark: ic('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>'),
  mic: ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/>'),
  drop: ic('<path d="M12 3s-6 6.5-6 11a6 6 0 0012 0c0-4.5-6-11-6-11z"/>'),
  flag: ic('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  up: ic('<path d="M6 15l6-6 6 6"/>', 2.2), down: ic('<path d="M6 9l6 6 6-6"/>', 2.2),
};
const svgS = (svg, n) => svg.replace('<svg', `<svg width="${n}" height="${n}"`);
function ring(pct, color, size, sw, track = .16) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.min(1, pct / 100));
  return `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-opacity="${track}" stroke-width="${sw}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset 1s cubic-bezier(.32,.72,0,1)"/>`;
}
function rings(by, size = 108) {
  const ks = Object.keys(by).filter(k => by[k].total).slice(0, 5); const sw = 10; let svg = '';
  ks.forEach((k, i) => { const inner = size - i * (sw + 3) * 2; if (inner > 24) svg += `<g transform="translate(${i * (sw + 3)} ${i * (sw + 3)})">${ring(by[k].done / by[k].total * 100, k === '_' ? 'var(--accent)' : fc(k), inner, sw)}</g>`; });
  return `<svg width="${size}" height="${size}">${svg}</svg>`;
}
function toast(msg, undo) { document.querySelectorAll('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; if (undo) { const b = document.createElement('button'); b.textContent = 'Deshacer'; b.onclick = () => { undo(); t.remove(); }; t.append(b); t.classList.add('und'); } document.body.appendChild(t); setTimeout(() => t.remove(), undo ? 6000 : 2300); }
function sheet(html) {
  closeSheet(true);
  const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.onclick = () => closeSheet();
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.innerHTML = `<div class="grab"></div>${html}`;
  document.body.append(bg, sh); return sh;
}
function closeSheet(instant) {
  const els = document.querySelectorAll('.sheet,.sheet-bg'); if (!els.length) return;
  if (instant) return els.forEach(x => x.remove());
  els.forEach(x => x.classList.add('closing')); setTimeout(() => els.forEach(x => x.remove()), 260);
}
const route = () => (location.hash.replace(/^#\/?/, '') || 'hoy').split('?')[0];
const go = (r) => { if (location.hash === '#/' + r) draw(); else location.hash = '#/' + r; };
const greet = (min) => { const m = min % 1440; return m < 5 * 60 ? 'Buenas noches' : m < 13 * 60 ? 'Buenos días' : m < 21 * 60 ? 'Buenas tardes' : 'Buenas noches'; };
const first = () => (S.profile.name || '').split(' ')[0];
const logDay = (d) => { S.log ??= {}; S.log[d] ??= { blocks: {} }; S.log[d].blocks ??= {}; return S.log[d]; };
const factionOpts = (sel, none = 'Sin facción') => `<option value="">${none}</option>` + S.factions.map(f => `<option value="${f.id}" ${sel === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
const daysPicker = (name, sel = []) => `<div class="btns">${E.DOW_SHORT.map((x, i) => `<label class="chip ${sel.includes(i + 1) ? 'on' : ''}" style="min-width:40px;justify-content:center"><input type="checkbox" name="${name}${i + 1}" ${sel.includes(i + 1) ? 'checked' : ''} class="vh" onchange="this.parentNode.classList.toggle('on',this.checked)">${x}</label>`).join('')}</div>`;
const daysFrom = (data, name = 'd') => [1, 2, 3, 4, 5, 6, 7].filter(i => data[name + i]);
const bindVal = (path) => path.split('.').reduce((o, k) => o?.[k], S);
const bind = (path, type = 'text', extra = '') => { const v = bindVal(path); return type === 'checkbox' ? `<input class="toggle" type="checkbox" data-bind="${path}" ${v ? 'checked' : ''} ${extra}>` : `<input type="${type}" data-bind="${path}" value="${esc(v ?? '')}" ${extra}>`; };
const li = (icon, color, label, control = '', cls = 'ic') => `<div class="li ${icon ? cls : ''}">${icon ? `<div class="ico" style="--c:${color}">${icon}</div>` : ''}<div class="grow">${label}</div>${control}</div>`;
function setStatus(d, id, status, extra = {}) {
  if (!status) tomb(`log:${d}:${id}`); else if (S.deleted) delete S.deleted[`log:${d}:${id}`];
  if (id === 'comp:gym' && status === 'done' && !extra.routineId) { const g = plan(d).blocks.find(x => x.id === id); if (g?.routineId) extra = { ...extra, routineId: g.routineId }; }
  E.setBlock(S, d, id, status, extra);
  const b = plan(d).blocks.find(x => x.id === id);
  if (b?.taskId && status === 'done' && (id.startsWith('due:') || id.startsWith('task:'))) { const t = S.tasks.find(t => t.id === b.taskId); if (t) t.done = true; }
}
function addExcuse(key, text, temp) {
  const n = now(); S.excuses ??= [];
  S.excuses.push({ key, text, at: E.isoOf(n.date, n.min), until: temp ? E.isoOf(n.date, n.min + (S.settings.lock.excuseMinutes || 90)) : null });
}

// ───────── cromo común ─────────
function tabbar(r) {
  const tabs = [['hoy', 'Hoy', I.today], ['semana', 'Calendario', I.cal], ['ano', String(ED()), I.year]];
  if (E.mod(S, 'training') || E.mod(S, 'nutrition') || SERVER.whoop) tabs.push(['salud', 'Salud', I.heart]);
  tabs.push(['ajustes', 'Ajustes', I.gear]);
  return `<nav class="tabbar">${tabs.map(([k, l, i]) => `<button class="tab ${r === k || (k === 'hoy' && r.startsWith('f/')) ? 'on' : ''}" data-go="${k}">${i}<span>${l}</span></button>`).join('')}</nav>
    ${r === 'semana' && semTab !== 'mes' && E.isActive(S, now().date) ? `<button class="fab" data-a="ev-new" aria-label="Añadir al calendario">${I.plus}</button>` : ''}`;
}
function header(eyebrow, title) {
  const ini = (S.profile.name || '·').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const coachBtn = route() === 'hoy' && S.setupDone ? `<button class="avatar" style="color:var(--accent)" data-go="coach" aria-label="Coach">${svgS(I.spark, 18)}</button>` : '';
  return `<div class="head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1 class="title">${esc(title)}</h1></div><div class="row" style="gap:8px">${coachBtn}<button class="avatar" data-go="ajustes">${esc(ini)}</button></div></div>`;
}

// ───────── HOY ─────────
// Sin fecha elegida, LifeOS empieza el 1 de enero de la edición (o hoy, si el año ya ha empezado)
function ensureStart() { if (S.settings.startDate) return; const y = `${ED()}-01-01`, t = now().date; if (!S.setupDone) S.settings.startDate = t < y ? y : t; else if (t < y) S.settings.startDate = y; }
function viewHoy() {
  ensureStart(); const n = now(); const d = viewDate || n.date; const isToday = d === n.date; const p = plan(d);
  const scenic = isToday && !p.paused && !p.unplanned;
  let h = scenic ? skyScene(p, n) : header(E.prettyDate(d), isToday ? `${greet(n.min % 1440)}${first() ? ', ' + first() : ''}` : (d > n.date ? 'Plan' : 'Registro'));
  if (p.paused) {
    const sd = E.startDate(S); const left = sd ? E.diffDays(sd, n.date) : 0;
    h += `<div class="card fade-in"><div class="kicker">${svgS(I.flag, 14)} LifeOS ${String(ED()).slice(2)}</div><h2 style="font-size:24px;margin:10px 0 6px">${sd ? `Empieza el ${E.prettyDate(sd)}` : 'Aún no has elegido fecha de inicio'}</h2>
      <div class="sub">${sd ? `${left === 1 ? 'Queda 1 día' : `Quedan ${left} días`}. ` : ''}Hasta entonces no hay bloqueos ni más avisos que tus recordatorios.${sd && left <= 7 && !E.weekApproved(S, sd) ? ' Puedes dejar ya planificada la primera semana.' : ''}</div>
      ${S.setupDone && sd && left <= 7 ? `<div style="margin-top:16px"><button class="btn ${E.weekApproved(S, sd) ? 'tint' : 'primary'} block" data-go="plan">${E.weekApproved(S, sd) ? 'Primera semana lista. Repasarla' : `Planificar desde el ${E.prettyDate(sd, { dow: false })}`}</button></div>` : ''}
      ${S.setupDone ? `<div class="li" style="padding:14px 0 0;border:0"><div class="grow">Empieza el</div>${bind('settings.startDate', 'date')}</div><div class="tiny">Las clases y el horario de sueño pueden empezar más tarde: cada uno tiene su propia fecha.</div>` : ''}
      ${!S.setupDone ? `<div style="margin-top:16px"><button class="btn primary block" data-go="setup">${S.setupStep ? 'Seguir preparando' : 'Preparar'} ${ED()}</button><button class="btn block" style="margin-top:10px" data-a="cfg">Pegar mi configuración</button></div>${!S.setupStep ? `<div class="linkbox"><b>¿Ya usas LifeOS en otro dispositivo?</b><div class="sub">No prepares otro: allí ve a Ajustes → Usar en otro dispositivo, copia el enlace y pégalo aquí.</div><div class="row" style="gap:8px;margin-top:10px"><input class="field" id="lnk" placeholder="https://…/?u=…" style="flex:1"><button class="btn tint" data-a="link-paste">Conectar</button></div></div>` : ''}` : `<div class="btns" style="margin-top:14px"><button class="btn tint" data-go="ano">Revisar objetivos</button><button class="btn" data-a="cfg">Pegar mi configuración</button></div>`}</div>`;
    if (S.setupDone && isToday) h += healthBlock(p, n);
    if (S.setupDone && !B.hasSupp(S, B.SUPPS[0])) h += `<div class="card advice"><b>Creatina desde el primer día</b><p>Cuánta, cuándo y con qué fuentes. ${sd ? `La dejas puesta hoy y te avisa desde el ${E.prettyDate(sd, { dow: false })}.` : 'La dejas puesta y te avisa cada día.'}</p><button class="btn primary" data-a="supp-info" data-id="creatina">Ver y añadir</button></div>`;
    if (S.setupDone) { try { h += `<div style="margin-top:12px">${WIDGETS.capture.render(p, n, d, true)}</div>`; if ((S.reminders || []).some(r => !S.deleted?.[r.id])) h += remindersBlock(n); } catch (e) { console.error(e); } }
    return h;
  }
  if (p.unplanned) {
    h += `<button class="banner info fade-in" data-go="plan">${svgS(I.week, 24)}<div class="grow"><b>${E.isoDow(d) === 7 ? '¿Cómo se presenta la semana?' : 'Planifica esta semana'}</b><br>Exámenes, días cargados y foco. Sin plan solo suenan tus recordatorios.</div><span class="muted">›</span></button>` + officialRibbon(E.officialDay(S, d));
    try { const pv = E.buildDay(S, d, { ...ctx(), preview: true }); const B = (pv.blocks || []).filter(b => b.kind !== 'plan');
      if (B.length) h += `<div class="section">Así quedaría ${isToday ? 'hoy' : 'este día'} <small>borrador</small></div><div class="card pvcard">${B.map(b => `<div class="pv"><span class="num">${E.fmt(b.start % 1440)}</span><span class="pvdot" style="--c:${b.faction ? fc(b.faction) : 'var(--label3)'}"></span><span class="grow">${esc(b.title)}</span></div>`).join('')}<div class="tiny" style="margin-top:10px">Cuando planifiques la semana lo ajustas y empiezan los avisos.</div></div>`; } catch (e) { console.error(e); }
    if (isToday) h += `<div style="margin-top:18px">${WIDGETS.capture.render(p, n, d, true)}</div>` + ((S.reminders || []).some(r => !S.deleted?.[r.id]) ? remindersBlock(n) : '') + healthBlock(p, n);
    return h;
  }
  const simple = !S.ui?.full; if (scenic && !simple) h += vitals(p, n);
  const lock = isToday ? E.lockStatus(S, n, { ...ctx(), plan: p }) : { locked: false };
  const BN = []; const bpush = (x) => x && BN.push(x);
  if (lock.locked) bpush(`<button class="banner" data-go="lock">${svgS(I.lock, 22)}<div class="grow"><b>Móvil bloqueado</b><br>${esc(lock.reasons[0].title)}${lock.reasons.length > 1 ? ` y ${lock.reasons.length - 1} más` : ''}</div><span class="muted">›</span></button>`);
  if (!isToday) h += `<div class="btns" style="margin:-4px 0 12px"><button class="btn sm" data-a="today">Volver a hoy</button></div>`;
  if (!simple) h += `<div class="chips"><button class="chip on" data-a="mode-pick" data-d="${d}">${p.official?.holiday && p.mode === 'finde' ? 'Festivo' : E.MODES[p.mode] || 'Normal'} ${svgS(I.down, 12)}</button><button class="chip ${p.party ? 'on' : ''}" data-a="party" data-d="${d}">${svgS(I.moon, 14)} ${p.party ? 'Salgo' : 'Salgo esta noche'}</button>${isToday ? `<button class="chip" data-go="focus">${svgS(I.bolt, 14)} Enfoque</button>` : ''}</div>`;
  if (!simple) h += officialRibbon(p.official || E.officialDay(S, d));
  if (!simple && E.softOn(S, d)) h += `<div class="card softc"><div class="grow"><b>Solo lo básico hasta el ${E.prettyDate(E.addDays(S.settings.softUntil, -1), { dow: false })}</b><div class="sub">Lo demás empieza el ${E.prettyDate(S.settings.softUntil)}. Lo que apuntes tú sí sale.</div></div></div>`;
  if (!simple && p.notes.length) h += `<details class="card notes"><summary><span class="wh">${svgS(I.spark, 14)}<span>Plan ajustado</span></span><span class="sub" style="margin-left:8px">${p.notes.length} cambio${p.notes.length > 1 ? 's' : ''} por tu semana y tus objetivos</span><span class="right muted">›</span></summary>${p.notes.map(x => `<div class="note">• ${esc(x)}</div>`).join('')}</details>`;
  if (isToday) { const pend = (S.meetings || []).filter(m => !S.deleted?.[m.id] && !m.followed && (m.date < n.date || (m.date === n.date && E.hm(m.start) + (Number(m.minutes) || 60) <= n.min)) && m.date >= E.addDays(n.date, -3)); if (pend[0]) bpush(`<button class="banner info" data-a="meet-follow" data-id="${pend[0].id}">${svgS(I.spark, 22)}<div class="grow"><b>¿Algo nuevo de ${pend[0].kind === 'entrevista' ? 'la entrevista' : 'la reunión'}${pend[0].with ? ' con ' + esc(pend[0].with) : ''}?</b><br>Tareas, cosas que delegas o próximos pasos</div><span class="muted">›</span></button>`); if (p.trip) h += `<div class="note">${svgS(I.flag, 14)} Modo viaje · ${esc(p.trip.dest)} hasta el ${E.prettyDate(p.trip.to, { dow: false })}</div>`; }
  if (isToday) { const ex = (S.tasks || []).find(t => ['examen', 'parcial'].includes(t.type) && t.date && !S.deleted?.[t.id] && examGrade(t) == null && !t.gradeAsked && (t.date < n.date ? E.diffDays(n.date, t.date) <= 4 : t.date === n.date && n.min > E.hm(t.time || '09:00') + 150));
    if (ex) bpush(`<button class="banner info" data-a="exam-grade" data-id="${ex.id}">${svgS(I.cap || I.spark, 22)}<div class="grow"><b>¿Qué tal ${ex.type === 'parcial' ? 'el parcial' : 'el examen'} de ${esc(ex.subject || ex.title)}?</b><br>Cuando sepas la nota, apúntala y recalculo tu media</div><span class="muted">›</span></button>`); }
  if (isToday && !simple) h += startCard(n);
  if (isToday && !simple) bpush(overdueBanner(p, n));
  if (BN.length) h += `<div class="bstack">${BN[0]}${BN.length > 1 ? `<details class="bmore"><summary>${BN.length - 1} aviso${BN.length > 2 ? 's' : ''} más</summary>${BN.slice(1).join('')}</details>` : ''}</div>`;
  if (simple) { const r = (k) => { try { return WIDGETS[k].render(p, n, d, isToday); } catch (e) { console.error(k, e); return ''; } }; h += `<div class="simple">${isToday ? (isTri() ? board(p, n) : r('capture')) : ''}${r('plan')}</div>`; } else h += bento(p, n, d, isToday);
  if (isToday) h += `<button class="more" data-a="ui-full">${simple ? 'Ver más' : 'Ver menos'}</button>`;
  return scenic ? h.replace('<!--sheet-->', '<div class="ground">') + '</div>' : h;
}
// ───────── LA ESCENA: tu día es un cielo, y tus bloques van sobre el arco ─────────
function dayT(p, n) {
  const B = p.blocks; const a = p.wake ?? B[0]?.start ?? 480; let b = p.bed ?? Math.max(...B.map(x => x.end), a + 600); if (b <= a) b += 1440;
  const f = (m) => Math.max(0, Math.min(1, (m - a) / (b - a))); f.a = a; f.b = b; return f;
}
function skyScene(p, n) {
  const f = dayT(p, n); const k = skyColors(n.date, n.min); const t = f(n.min); const out = n.min < f.a || n.min > f.b; SUN.f = out ? null : f; SUN.date = n.date; const shown = !out && SUN.run ? SUN.t : t; const [sx, sy] = out ? [82, 26] : arcPt(shown), tn = sunTone(n.date, n.min);
  const ini = (S.profile.name || '·').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  // solo una marca fina en lo principal: lo crítico y lo que has elegido como importante
  const seen = new Set(); const beads = p.blocks.filter(b => b.checkable && (b.critical || b.highlight) && !['plan', 'close', 'wake', 'supp', 'remind'].includes(b.kind) && b.id !== 'wake' && !seen.has(b.title) && seen.add(b.title)).slice(0, 5).map(b => { const [x, y] = arcPt(f(b.start)); return `<i class="mark" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%" title="${E.fmt(b.start)} ${esc(b.title)}"></i>`; }).join('');
  arcBlocks = p.blocks.filter(b => b.checkable && b.kind !== 'plan').map(b => [arcPt(f(b.start))[0], b.id]);
  return `<section class="sky ${k.night ? 'isnight' : ''}" style="--sx:${sx.toFixed(2)}%;--sy:${sy.toFixed(2)}%;--sc:${tn.core};--sg:${tn.glow};--ss:${tn.size}"><div class="stars ${k.night ? 'on' : ''}"></div>
    <div class="skytop"><div><b>${esc(E.prettyDate(n.date).replace(/^./, x => x.toUpperCase()))}</b><span>${esc(cheer(p, n))}</span></div><button class="skyb" data-go="coach" aria-label="Coach">${svgS(I.spark, 18)}</button><button class="skyb" data-go="ajustes" aria-label="Ajustes">${esc(ini)}</button></div>
    <div id="live">${liveCard(p, n)}</div>
    <div class="arc" id="arc" role="img" aria-label="Tu día de ${E.fmt(f.a)} a ${E.fmt(f.b)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="a0" d="${arcPath(0, 1)}"/>${!out && t > 0 ? `<path class="a1" d="${arcPath(0, shown)}"/>` : ''}</svg>${beads}<div class="orb s ${k.sun ? 'on' : ''}"></div><div class="orb m ${k.sun ? '' : 'on'}"></div></div>
  </section><!--sheet-->`;
}
let earlierOpen = false, arcBlocks = [];
// El sol recorre el arco de verdad: al abrir, el día pasa desde que te levantas hasta ahora; después avanza solo, segundo a segundo
const SUN = { f: null, date: null, t: 0, run: 0, last: 0 };
function sunAt(t, min, sky) {
  const el = $('.sky'); if (!el || !$('#arc')) return false; SUN.t = t; const [x, y] = arcPt(t), k = skyColors(SUN.date, min), c = sunTone(SUN.date, min), st = el.style;
  st.setProperty('--sx', x.toFixed(3) + '%'); st.setProperty('--sy', y.toFixed(3) + '%'); st.setProperty('--sc', c.core); st.setProperty('--sg', c.glow); st.setProperty('--ss', c.size);
  k.c.forEach((v, i) => sky ? st.setProperty('--k' + i, v) : st.removeProperty('--k' + i));
  el.querySelector('.orb.s')?.classList.toggle('on', k.sun); el.querySelector('.orb.m')?.classList.toggle('on', !k.sun); el.querySelector('.stars')?.classList.toggle('on', k.night);
  el.querySelector('.a1')?.setAttribute('d', arcPath(0, Math.max(.001, t))); return true;
}
const minNow = () => { const r = realNow(); return now().min + (r.sec ?? new Date().getSeconds()) / 60; };
function sunPlay() {
  SUN.last = Date.now(); if (!SUN.f || SUN.run || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const f = SUN.f, end = f(minNow()); if (end < .02) return; const D = 1300 + 1100 * end; let t0 = null; SUN.run = 1; sunAt(0, f.a, true);
  const step = (ts) => { t0 ??= ts; const x = Math.min(1, (ts - t0) / D), e = x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2, t = end * e; const ok = sunAt(t, f.a + t * (f.b - f.a), x < 1); if (ok && x < 1) requestAnimationFrame(step); else SUN.run = 0; };
  requestAnimationFrame(step);
}
const sunTick = () => { if (!document.hidden) { if (Date.now() - SUN.last < 20 * 60000) SUN.last = Date.now(); else if (route() === 'hoy' && !viewDate) { sunPlay(); return; } } if (SUN.f && !SUN.run && route() === 'hoy' && !viewDate && !document.hidden) { const m = minNow(); if (m <= SUN.f.b) sunAt(SUN.f(m), m, false); } };
function wireArc() {
  const ed = $('.earlier'); if (ed) ed.ontoggle = () => { earlierOpen = ed.open; };
  const el = $('#arc'); if (!el) return; if (Date.now() - SUN.last > 20 * 60000) sunPlay(); // al abrir, no en cada cambio de pestaña
  el.onclick = (e) => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * 100; const best = arcBlocks.slice().sort((p, q) => Math.abs(p[0] - x) - Math.abs(q[0] - x))[0];
    if (!best) return; const id = best[1]; expanded = now().date + id; draw(); document.querySelector(`.item[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
}
// ───────── TU GRAN OBJETIVO: las métricas de Whoop que cuentan, al bajar en Hoy ─────────
const nf = (v) => v == null ? '–' : v >= 1000 ? Math.round(v).toLocaleString('es-ES') : String(Math.round(v * 10) / 10).replace('.', ',');
const HSHORT = { sleepConsistency: 'Regularidad', sleepHours: 'Sueño', z13: 'Zonas 1 a 3', z45: 'Zonas 4 y 5', strengthMin: 'Fuerza', steps: 'Pasos', vo2max: 'VO₂ máx', rhr: 'Pulso reposo', leanMass: 'Masa magra', hrv: 'VFC', recovery: 'Recuperación' };
function bigGoal() { return (S.goals || []).find(g => g.auto?.type === 'composite' && !S.deleted?.[g.id]) || null; }
function healthComps(n) { const g = bigGoal(); return { g, comps: (g?.auto.components || E.HEALTHSPAN_TEMPLATE.components).map(c => E.componentStatus(S, c, n.date, ctx())) }; }
// Lo que más te acerca hoy: la métrica más lejos de su meta, dicha como algo que puedes hacer
function healthNext(comps, p, n) {
  const rank = comps.filter(c => c.state === 'behind' && !c.manual && c.target).map(c => ({ c, r: c.week != null ? Math.min(c.week / Math.max(1, c.expected), 1) : c.down ? c.target / c.value : c.value / c.target })).sort((a, b) => a.r - b.r);
  const last = 8 - E.isoDow(n.date); const each = (c) => Math.max(5, Math.ceil(Math.max(0, c.target - c.week) / last / 5) * 5);
  for (const { c } of rank) {
    if (['z13', 'z45', 'strengthMin'].includes(c.metric)) { const falta = Math.max(0, c.target - c.week); if (!falta) continue; const k = { z13: 'a ritmo suave', z45: 'a tope', strengthMin: 'de fuerza' }[c.metric]; return last === 1 ? `Te faltan ${falta} min ${k} para cerrar la semana.` : `Te faltan ${falta} min ${k} esta semana: unos ${each(c)} al día.`; }
    if (c.metric === 'sleepHours') return c.max && c.value > c.max ? `Duermes ${nf(c.value)} h de media, por encima de tu tope de ${nf(c.max)}.` : `Duermes ${nf(c.value)} h de media y tu meta es ${nf(c.target)}.${p.bed != null ? ` Hoy, a la cama a las ${E.fmt(p.bed)}.` : ''}`;
    if (c.metric === 'sleepConsistency') return `Tu regularidad va por el ${nf(c.value)} %.${p.bed != null ? ` Lo que más la sube: acostarte hoy a las ${E.fmt(p.bed)}.` : ' La sube acostarte y levantarte siempre a la misma hora.'}`;
    if (c.metric === 'steps') return `Vas por ${nf(c.value)} pasos de media. Un paseo de 20 minutos suma unos 2.000.`;
    if (c.metric === 'rhr') return `Tu pulso en reposo es de ${nf(c.value)}. Baja con meses de cardio suave y buen sueño, no en un día.`;
  }
  return comps.some(c => c.state === 'ok') ? 'Todo lo que se mide va en su sitio. Hoy, mantener.' : '';
}
const healthCell = (c) => { const v = c.week != null ? c.week : c.value; const pct = v == null ? 0 : Math.max(3, Math.min(100, (c.down ? c.target / v : v / (c.target || 1)) * 100)); const u = E.METRICS[c.metric]?.unit || '';
    return `<button class="hm ${c.state}" data-a="hmetric" data-v="${c.metric}"><span class="hmn">${HSHORT[c.metric] || esc(c.name)}</span><b class="num">${nf(v)}</b><i class="hmb"><i style="width:${pct}%"></i></i><small>${c.down ? 'máx. ' : c.week != null ? 'de ' : 'meta '}${nf(c.target)}${/^min/.test(u) ? ' min' : u === 'h' ? ' h' : u === '%' ? ' %' : ''}</small></button>`; };
function healthBlock(p, n, full) {
  const W = SERVER.whoop; const { g, comps } = healthComps(n); if (!W && !g) return ''; const T = W?.history?.[n.date] || {}; const rec = W?.recovery?.date === n.date ? W.recovery : null, sl = W?.sleep?.date === n.date ? W.sleep : null;
  const day = [rec && ['Recuperación', nf(rec.score) + ' %'], rec && ['VFC', nf(rec.hrv) + ' ms'], rec && ['Pulso', nf(rec.rhr)], !rec && sl && ['Sueño', nf(sl.hours) + ' h'], T.strain != null && ['Esfuerzo', nf(T.strain)]].filter(Boolean);
  const known = comps.filter(c => c.state !== 'nodata').length, ok = comps.filter(c => c.state === 'ok').length; const nx = healthNext(comps, p, n);
  // en Hoy, solo lo que llega solo de Whoop; las que se apuntan a mano y los pasos se ven dentro del objetivo
  const few = full ? comps : comps.filter(c => !c.manual && c.metric !== 'steps').slice(0, 6);
  return `<section class="hgoal"><div class="row hgh"><div class="grow"><b>${esc(g ? g.title.replace(/^.*·\s*/, '').replace(/^WHOOP /i, '') : 'Healthspan')}</b><span class="sub">${known ? `${ok} de ${comps.length} van bien` : 'Esperando los primeros datos'}</span></div>${g ? full ? `<button class="btn sm" data-a="goal-edit" data-id="${g.id}">Metas</button>` : `<button class="btn sm" data-a="hs-all">Ver las ${comps.length}</button>` : ''}</div>
    ${nx ? `<p class="hnx">${esc(nx)}</p>` : ''}<div class="hgrid">${few.map(healthCell).join('')}</div>
    ${day.length && !full ? `<div class="hday">${day.map(([k, v]) => `<span>${k} <b class="num">${v}</b></span>`).join('')}</div>` : ''}
    ${g ? '' : `<button class="btn tint block" data-a="hs-goal" style="margin-top:12px">Hacerlo mi gran objetivo</button>`}
    ${!W ? `<button class="btn sm" data-go="ajustes" style="margin-top:12px">Conectar Whoop</button>` : W.updatedAt ? `<div class="sub" style="font-size:13px;margin-top:10px">Whoop, actualizado ${(() => { const m = Math.round((Date.now() - W.updatedAt) / 60000); return m < 2 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; })()}</div>` : ''}</section>`;
}
const HWHY = {
  sleepConsistency: 'Mide si te acuestas y te levantas a horas parecidas.', sleepHours: 'Media de los últimos 30 días.', z13: 'Minutos suaves y moderados de tus entrenos esta semana.', z45: 'Minutos intensos de tus entrenos esta semana.', strengthMin: 'Minutos de entrenos de fuerza esta semana.',
  steps: 'Media de 30 días. Si Whoop no comparte tus pasos, apúntalos aquí.', vo2max: 'Whoop no lo comparte con otras apps. Míralo allí y apúntalo cuando cambie.', leanMass: 'Whoop no la comparte con otras apps. Apúntala cuando te midas.', rhr: 'Media de 30 días. Cuanto más bajo, mejor suele estar tu forma.',
};
function healthMetric(k) {
  const n = now(); const c = healthComps(n).comps.find(x => x.metric === k) || (S.goals || []).filter(g => g.auto?.type === 'composite').flatMap(g => g.auto.components.map(c => E.componentStatus(S, c, n.date, ctx()))).find(x => x.metric === k); if (!c) return; const m = E.METRICS[k]; const u = (m.unit || '').replace('/sem', '').replace('/día', ''); const H = SERVER.whoop?.history || {}; let pts, sub;
  if (m.manual) { pts = (S.metrics?.[k] || []).slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-12).map(x => ({ v: x.value, label: E.prettyDate(x.date, { dow: false }) })); sub = 'Tus anotaciones'; }
  else if (m.week) { pts = Array.from({ length: 8 }, (_, i) => { const mon = E.addDays(E.mondayOf(n.date), -7 * (7 - i)); const any = Array.from({ length: 7 }, (_, j) => H[E.addDays(mon, j)]?.[k]).some(v => v != null); return { v: any ? E.weekSum(k, i === 7 ? n.date : E.addDays(mon, 6), ctx()) : null, label: 'Semana del ' + E.prettyDate(mon, { dow: false }) }; }); sub = 'Últimas 8 semanas'; }
  else { pts = Array.from({ length: 30 }, (_, i) => { const d = E.addDays(n.date, i - 29); return { v: E.whoopValue(k, d, 1, ctx()), label: E.prettyDate(d, { dow: false }) }; }); sub = 'Últimos 30 días'; }
  const v = c.week != null ? c.week : c.value; const canSet = m.manual || (k === 'steps' && !Object.values(H).some(x => x.steps != null));
  sheet(`<h3>${esc(m.name)}</h3><div class="row" style="align-items:baseline;gap:8px;margin:6px 0 2px"><b class="num" style="font-size:44px;letter-spacing:-.03em">${nf(v)}</b><span class="sub">${esc(u)}</span><span class="right hst ${c.state}">${c.state === 'ok' ? 'Va bien' : c.state === 'behind' ? 'Por debajo de lo previsto' : 'Sin datos'}</span></div>
    <div class="sub">Meta: ${c.down ? 'como mucho ' : ''}${nf(c.target)}${c.max ? ' a ' + nf(c.max) : ''} ${esc(u)}${c.week != null ? `. A estas alturas de la semana, ${nf(c.expected)}` : ''}</div>
    <div style="margin:16px 0 6px">${lineChart(pts, { unit: ' ' + u, c: c.state === 'ok' ? 'var(--green)' : 'var(--accent)' })}</div><div class="sub">${sub}. ${HWHY[k] || ''}</div>
    ${canSet ? `<button class="btn primary block" style="margin-top:16px" data-a="metric-set" data-v="${k}">Apuntar</button>` : ''}`);
}
function vitals(p, n) {
  const pr = E.dayProgress(S, p); const w = SERVER.whoop; const rec = p.recovery || (w?.recovery?.date === n.date ? w.recovery : null); const sl = p.sleep || (w?.sleep?.date === n.date ? w.sleep : null); const fw = E.focusWeek(S, n.date);
  const V = [[`${pr.done}<small> de ${pr.total}</small>`, 'hechas hoy', '', '']];
  if (rec) V.push([`${rec.score}<small> %</small>`, 'recuperación', 'salud', rec.score >= 67 ? 'var(--green)' : rec.score >= 34 ? 'var(--orange)' : 'var(--red)']);
  if (sl) V.push([`${String(sl.hours).replace('.', ',')}<small> h</small>`, 'dormidas', 'salud', '']); else if (p.bed != null) V.push([E.fmt(p.bed), 'a dormir', 'salud', '']);
  if (V.length < 3) V.push([`${String(Math.round(fw.total / 6) / 10).replace('.', ',')}<small> h</small>`, 'de enfoque', 'focus', '']);
  return `<div class="vitals">${V.map(([v, l, g, c]) => `<button ${g ? `data-go="${g}"` : 'data-a="arc-plan"'}><b class="num"${c ? ` style="color:${c}"` : ''}>${v}</b><span>${l}</span></button>`).join('')}</div>`;
}
// Primeros días: qué falta para que todo funcione en este dispositivo (desaparece solo)
function startCard(n) { if (E.softOn(S, now().date)) return '';
  const sd = E.startDate(S); if (!sd || S.startCardOff || E.diffDays(n.date, sd) > 10 || n.date < sd) return '';
  const H = SERVER.usage?.health || {}; const dev = devName();
  const items = [
    [standalone() || dev === 'Mac' && matchMedia('(display-mode: standalone)').matches, `Instalada en este ${dev}`, 'Safari → Compartir → Añadir a pantalla de inicio (en Mac: Archivo → Añadir al Dock)', 'dev-link'],
    [localStorage.getItem(LS + ':push') === 'on', `Avisos en este ${dev}`, 'Ajustes → Avisos → Activar', 'push'],
    [E.weekApproved(S, n.date), 'Semana planificada', 'Revisa la propuesta y apruébala', 'go:plan'],
    [!!S.health?.asked, 'Programa de suplementos', 'Cuatro preguntas y te digo qué te sirve y cuánto', 'health'],
    [!!SERVER.whoop, 'Whoop conectado', 'Ajustes → Conexiones', 'go:ajustes'],
    [!!H.open, 'Atajo de bloqueo funcionando', 'Ajustes → Atajos y Siri', 'go:atajos'],
  ];
  const left = items.filter(x => !x[0]); if (!left.length) return '';
  return `<div class="card startc"><div class="row"><b>Para empezar bien</b><span class="tiny right">${items.length - left.length}/${items.length}</span><button class="btn sm" data-a="start-off" style="margin-left:8px">Ocultar</button></div>${items.map(([ok, t, how, a]) => `<button class="li stli ${ok ? 'ok' : ''}" ${ok ? 'disabled' : a.startsWith('go:') ? `data-go="${a.slice(3)}"` : `data-a="${a}"`} style="width:100%;text-align:left"><span class="sck">${ok ? icoK('dot') : ''}</span><div class="grow"><div>${t}</div>${ok ? '' : `<div class="sub">${how}</div>`}</div></button>`).join('')}</div>`;
}
function officialRibbon(o) {
  if (!o) return ''; const bits = [];
  if (o.holiday) bits.push(`<span class="ofh ${o.holiday.scope}">Festivo ${o.holiday.scope} · ${esc(o.holiday.name)}</span>`);
  if (o.uni && !o.holiday) bits.push(`<span class="ofu">${esc(o.uni.name)}</span>`);
  if (o.mark) bits.push(`<span class="ofu">${esc(o.mark)}</span>`);
  for (const x of o.saints || []) bits.push(`<span class="ofs">${esc(x)}</span>`);
  return `<div class="ofrib">${bits.join('')}</div>`;
}
function cheer(p, n) {
  const hl = p.blocks.find(b => b.highlight && !E.isDoneLike(b.status)); if (hl) return `Lo importante: ${hl.title}, ${E.fmt(hl.start)}`;
  const inD = (d) => { const k = E.diffDays(d, n.date); return k === 0 ? 'hoy' : k === 1 ? 'mañana' : `en ${k} días`; };
  if (p.exam) return `${p.exam.subject || p.exam.title || 'Examen'}, ${inD(p.exam.date)}`;
  if (p.trip) return `Viaje: ${p.trip.dest}`; if (p.party) return 'Hoy sales';
  const t = (S.tasks || []).filter(t => !t.done && !S.deleted?.[t.id] && t.date >= n.date && E.diffDays(t.date, n.date) <= 7).sort((a, b) => a.date.localeCompare(b.date))[0]; if (t) return `${t.title || t.subject}, ${inD(t.date)}`;
  const o = E.officialDay(S, n.date); if (o?.name) return o.name; return '';
}
function liveCard(p, n) {
  const fa = S.focus?.active;
  if (fa) { const el = E.focusElapsed(fa); const goal = fa.minutes; const left = goal ? Math.max(0, goal - el) : null; const mm = Math.floor(goal ? left : el), ss = Math.floor(((goal ? left : el) * 60) % 60);
    return `<div data-go="focus"><div class="lk">${fa.pausedAt ? 'Enfoque en pausa' : 'Enfoque'}, redes bloqueadas</div><h1>${esc(fa.subject || 'Sesión de enfoque')}</h1><div class="ld">${goal ? `${goal} minutos` : 'Sin límite'}</div></div><div class="lrow"><div class="count">${mm}:${String(ss).padStart(2, '0')}</div><button class="sbtn" data-a="focus-pause">${fa.pausedAt ? 'Seguir' : 'Pausa'}</button><button class="sbtn main" data-a="focus-stop">Terminar</button></div>`; }
  const { cur, next } = E.currentBlock(p, n.min); const T = (m) => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}` : `${m} min`;
  if (!cur) {
    if (!next) return `<div class="lk">Día terminado</div><h1>${p.nextWake != null ? `Mañana, a las ${E.fmt(p.nextWake)}` : 'Hasta mañana'}</h1><div class="ld">${E.dayProgress(S, p).done} de ${E.dayProgress(S, p).total} hechas</div>`;
    return `<div class="lk">Libre ${T(Math.max(1, next.start - n.min))}</div><h1>${esc(next.title)}</h1><div class="ld">A las ${E.fmt(next.start)}${next.detail && S.ui?.full ? '. ' + esc(next.detail) : ''}</div>`;
  }
  const left = Math.max(0, (cur.end - n.min) * 60 - (n.sec || 0)), mm = Math.floor(left / 60), ss = left % 60; const st = cur.status;
  return `<div class="lk">Ahora, hasta las ${E.fmt(cur.end)}</div><h1>${esc(cur.title)}</h1>${cur.detail && (S.ui?.full || cur.kind === 'read') ? `<div class="ld">${esc(cur.detail)}</div>` : ''}
    <div class="lrow"><div class="count">${mm >= 60 ? Math.floor(mm / 60) + ':' + String(mm % 60).padStart(2, '0') : mm}:${String(ss).padStart(2, '0')}</div>
    ${cur.checkable ? (E.isDoneLike(st) ? `<button class="sbtn" data-a="done" data-id="${cur.id}" data-d="${p.date}">Hecho</button>` : `${focusable(cur) ? `<button class="sbtn" data-a="focus-block" data-id="${cur.id}" data-d="${p.date}">Enfoque</button>` : B.swappable(cur) ? `<button class="sbtn" data-a="swap" data-id="${esc(cur.id)}" data-d="${p.date}">Cambiar</button>` : ''}<button class="sbtn main" data-a="done" data-id="${cur.id}" data-d="${p.date}">Hecho</button>`) : cur.url ? `<a class="sbtn" href="${esc(cur.url)}">Abrir</a>` : ''}</div>
    ${next ? `<div class="lnext">Después, ${esc(next.title)} a las ${E.fmt(next.start)}</div>` : ''}`;
}
function ringsCard(p) {
  const pr = E.dayProgress(S, p); if (!pr.total) return '';
  return `<div class="card rings"><div class="ringstack">${rings(pr.by)}<div class="pct"><div><b>${pr.pct}%</b><span>${pr.done}/${pr.total}</span></div></div></div>
    <div class="legend">${Object.keys(pr.by).filter(k => pr.by[k].total).slice(0, 5).map(k => `<div class="l"><span class="dot" style="--c:${k === '_' ? 'var(--accent)' : fc(k)}"></span>${k === '_' ? 'General' : esc(fn(k))}<b>${pr.by[k].done}/${pr.by[k].total}</b></div>`).join('')}</div></div>`;
}
function whoopWidgets(p) {
  const w = SERVER.whoop; const rec = p.recovery || w?.recovery; const sl = p.sleep || w?.sleep;
  const rc = rec?.score >= 67 ? 'var(--green)' : rec?.score >= 34 ? 'var(--yellow)' : rec ? 'var(--red)' : 'var(--label2)';
  return `<div class="widgets"><div class="widget"><div class="k">${svgS(I.heart, 14)} Recuperación</div><div class="v" style="color:${rc}">${rec?.score ?? '–'}<small>%</small></div><div class="sub">VFC ${rec?.hrv ?? '–'} · FC ${rec?.rhr ?? '–'}</div></div>
    <div class="widget"><div class="k">${svgS(I.moon, 14)} Sueño</div><div class="v">${sl?.hours ? String(sl.hours).replace('.', ',') : '–'}<small>h</small></div><div class="sub">Rendimiento ${sl?.performance ?? '–'} %</div></div></div>`;
}
function nutritionCard(d) {
  const N = S.nutrition || {}; const log = N.log?.[d] || []; const prot = log.reduce((t, x) => t + (Number(x.protein) || 0), 0); const kcal = log.reduce((t, x) => t + (Number(x.kcal) || 0), 0);
  const water = N.water?.[d] || 0; const T = N.targets || {};
  return `<div class="card"><div class="row" style="margin-bottom:12px"><div class="kicker" style="color:var(--label)">${svgS(I.fork, 16)} Nutrición</div><button class="btn sm tint right" data-a="meal-add">${svgS(I.camera, 15)} Añadir</button></div>
    <div class="kv"><div><b>${prot}${T.protein ? `<small class="muted" style="font-size:14px">/${T.protein}</small>` : ''}</b><span>Proteína (g)</span></div><div><b>${kcal || '–'}</b><span>kcal</span></div><div><b>${(water / 1000).toFixed(1).replace('.', ',')}</b><span>Agua (L)</span></div></div>
    ${T.protein ? `<div class="bar" style="margin-top:14px;--c:var(--green)"><i style="width:${Math.min(100, prot / T.protein * 100)}%"></i></div>` : ''}
    <div class="btns" style="margin-top:12px"><button class="btn sm" data-a="water" data-v="250">+ 250 ml</button><button class="btn sm" data-a="water" data-v="500">+ 500 ml</button><span class="sub right" style="align-self:center">${log.length} comida${log.length === 1 ? '' : 's'}</span></div></div>`;
}
function itemRow(b, d, nowMin, opts = {}) {
  const st = b.status; const done = E.isDoneLike(st); const dur = b.end - b.start;
  const isNow = !opts.edit && b.start <= nowMin && b.end > nowMin; const past = !opts.edit && b.end <= nowMin;
  const cls = ['item', past ? 'past' : '', isNow ? 'now' : '', done ? 'done' : '', b.checkable ? '' : 'passive', b.highlight ? 'hlrow' : ''].join(' ');
  const open = !opts.edit && expanded === d + b.id; if (b.kind === 'gym') b = { ...b, detail: '' }; const items = (b.detail || '').split(' · ');
  const prog = isNow ? Math.round((nowMin - b.start) / (dur || 1) * 100) : done ? 100 : 0;
  const right = opts.edit ? (b.kind === 'plan' ? '<span></span>' : `<button class="btn sm" data-a="pl-rm" data-id="${b.id}" data-d="${d}">Quitar</button>`)
    : b.checkable ? `<button class="check ${done ? (st === 'excused' ? 'ex' : 'on') : ''}" data-a="${b.kind === 'plan' ? 'goplan' : 'done'}" data-id="${b.id}" data-d="${d}" aria-label="Marcar">${st === 'done' ? I.check.replace('currentColor', '#fff') : ''}</button>` : '<span></span>';
  const src = st === 'done' && S.log?.[d]?.blocks?.[b.id]?.source;
  const h = Math.round(Math.min(132, Math.max(54, 40 + dur * .55)));
  return `<div class="${cls}" style="--c:${fc(b.faction)};--h:${h}px;--p:${prog}%" ${opts.edit ? '' : `data-a="expand" data-id="${b.id}" data-d="${d}"`}>
    <div class="t">${E.fmt(b.start)}${dur >= 10 ? `<small>${dur >= 60 ? Math.floor(dur / 60) + ' h' + (dur % 60 ? ' ' + dur % 60 : '') : dur + ' min'}</small>` : ''}</div>
    <div class="node"><span>${emo(b)}</span></div>
    <div class="grow body"><div class="name">${esc(b.title)}${b.highlight ? `<span class="tag hl">${icoK('spark')} Lo importante</span>` : ''}${b.critical && !done && !b.highlight && S.ui?.full ? '<span class="tag">Crítico</span>' : ''}${b.moved && !done ? '<span class="tag b">Movido</span>' : ''}${st === 'excused' ? '<span class="tag y">Justificado</span>' : ''}${src ? `<span class="tag g">${E.SOURCES[src] || 'Auto'}</span>` : ''}</div>${b.detail && !open && (S.ui?.full || ['read', 'exam', 'supp'].includes(b.kind) || b.id === 'misa') ? `<div class="det ellipsis">${esc(b.detail)}</div>` : ''}${isNow ? `<div class="det num" style="color:var(--c)">quedan ${b.end - nowMin} min</div>` : ''}</div>${right}
    ${open ? `<div class="expand">${S.ui?.full ? `<div class="why">${svgS(I.spark, 13)} ${esc(explainBlock(b, d))}</div>` : ''}${items.length > 2 ? `<ul>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(b.detail || '')}
      <div class="btns" style="margin-top:8px">${ownOf(b.id, d) ? `<button class="btn sm tint" data-a="blk-edit" data-id="${esc(b.id)}" data-d="${d}">Editar</button>` : ''}${['sleep', 'wake', 'remind', 'plan'].includes(b.kind) ? '' : `<button class="btn sm danger" data-a="blk-del" data-id="${esc(b.id)}" data-d="${d}">Quitar</button>`}${focusable(b) && !done ? `<button class="btn sm primary" data-a="focus-block" data-id="${b.id}" data-d="${d}">Empezar enfoque</button>` : ''}${b.url && /maps\.apple\.com/.test(b.url) ? `<a class="btn sm tint" href="${esc(b.url)}" target="_blank" rel="noopener">Cómo llegar</a>` : ''}${b.id === 'wake' ? `<button class="btn sm" data-a="wake-routine">Mi rutina</button>` : ''}${b.kind === 'class' && !b.id.startsWith('class:x:') ? (b.changed ? `<button class="btn sm" data-a="cls-undo" data-id="${esc(b.id)}" data-d="${d}">Como siempre</button>` : `<button class="btn sm" data-a="cls-move" data-id="${esc(b.id)}" data-d="${d}">Cambia de hora</button><button class="btn sm" data-a="cls-off" data-id="${esc(b.id)}" data-d="${d}">Hoy no hay</button>`) : ''}${S.ui?.full && b.checkable && !done && !['plan', 'close', 'remind'].includes(b.kind) ? `<button class="btn sm ${b.highlight ? 'tint' : ''}" data-a="hl" data-id="${esc(b.id)}" data-d="${d}">${b.highlight ? 'Lo importante de hoy' : 'Hacerlo lo importante'}</button>` : ''}${b.checkable && !done && !['plan', 'close', 'wake', 'class', 'exam', 'remind'].includes(b.kind) ? `<button class="btn sm" data-a="mv-later" data-id="${esc(b.id)}" data-d="${d}">Más tarde</button><button class="btn sm" data-a="mv-at" data-id="${esc(b.id)}" data-d="${d}">A otra hora</button>${b.moved ? `<button class="btn sm" data-a="mv-undo" data-id="${esc(b.id)}" data-d="${d}">Donde estaba</button>` : ''}${b.taskId ? `<button class="btn sm" data-a="mv-tomorrow" data-id="${esc(b.taskId)}" data-d="${d}">Mañana</button>` : ''}` : ''}${b.kind === 'remind' ? `${done ? '' : `<button class="btn sm" data-a="rem-snooze" data-id="${b.id}" data-d="${d}" data-v="60">En 1 hora</button>`}<button class="btn sm" data-a="rem-edit" data-id="${b.id.slice(4)}">Editar</button>` : ''}${B.swappable(b) && !done ? `<button class="btn sm" data-a="swap" data-id="${esc(b.id)}" data-d="${d}">${b.kind === 'gym' ? 'No puedo ir' : 'Cambiar por…'}</button>` : ''}${b.kind === 'meal' && E.mod(S, 'nutrition') ? `<button class="btn sm" data-a="hunger">Tengo hambre</button>` : ''}${(b.critical || S.ui?.full || ['read', 'study'].includes(b.kind)) && b.checkable && !done && b.kind !== 'plan' && b.kind !== 'remind' ? `<button class="btn sm" data-a="excuse-block" data-id="${b.id}" data-d="${d}">Justificar</button>` : ''}${b.kind === 'gym' && E.mod(S, 'training') ? `<button class="btn sm tint" data-a="session" data-r="${b.routineId || ''}">Registrar series</button>` : ''}${b.kind === 'fast' && !done ? `<button class="btn sm" data-a="fast-skip" data-id="${b.id}" data-d="${d}">Me lo he saltado</button>` : ''}${b.kind === 'study' && !b.programId ? `<button class="btn sm" data-a="srs-from" data-v="${esc(b.title.replace(/^Estudio · /, ''))}">Añadir a repaso</button>` : ''}${b.programId ? `<button class="btn sm" data-a="prog-edit" data-id="${b.programId}">Programa</button>` : ''}${b.kind === 'meal' && E.mod(S, 'nutrition') ? `<button class="btn sm tint" data-a="meal-add" data-m="${esc(b.title)}">Registrar comida</button>` : ''}${b.url && !/maps\.apple/.test(b.url) ? `<a class="btn sm" href="${esc(b.url)}">Abrir</a>` : ''}${b.projectId ? `<button class="btn sm" data-a="proj-log" data-id="${b.projectId}">Registrar avance</button>` : ''}</div></div>` : ''}</div>`;
}
const focusable = (b) => b.checkable && ['study', 'project', 'aptitud', 'habit', 'task'].includes(b.kind) && !/volunt/i.test(b.title);

// ───────── TABLERO: tres facciones, un vistazo ─────────
const nextExam = (n) => (S.tasks || []).filter(t => ['examen', 'parcial'].includes(t.type) && !t.done && !S.deleted?.[t.id] && t.date >= n.date).sort((a, b) => a.date.localeCompare(b.date))[0];
const inDays = (d, n) => { const k = E.diffDays(d, n.date); return k === 0 ? 'hoy' : k === 1 ? 'mañana' : `en ${k} días`; };
function todayMove(p) { const g = p.blocks.find(b => b.kind === 'gym'), r = p.blocks.find(b => b.kind === 'run'); return { g, r, main: g || r || p.blocks.find(b => b.kind === 'workout') }; }
function gauge10(v) { const L = Math.PI * 46; return `<svg class="g10" viewBox="0 0 108 62" role="img" aria-label="${v == null ? 'Sin notas' : `Media ${nf(v)}`}"><path class="tr" d="M8 56A46 46 0 01100 56"/>${v == null ? '' : `<path class="vl" d="M8 56A46 46 0 01100 56" stroke-dasharray="${(Math.max(0, Math.min(10, v)) / 10 * L).toFixed(1)} 400"/>`}<text x="54" y="55">${v == null ? '–' : nf(v)}</text></svg>`; }
function board(p, n) {
  const { comps } = healthComps(n); const ok = comps.filter(c => c.state === 'ok').length, any = comps.some(c => c.state !== 'nodata'); const M = todayMove(p); const add = E.healthAdds(S, p)[0];
  const mv = M.main ? `${esc(M.main.title)}${E.isDoneLike(M.main.status) ? ', hecho' : `, ${E.fmt(M.main.start)}`}` : add ? esc(add.t) : 'Hoy, descanso';
  const b = E.readingStats(S, n.date).reading[0]; const fh = finHabit(); let fd = null; if (fh) for (let i = 0; i < 8; i++) { const d = E.addDays(n.date, i); if (E.habitOn(fh, d) && !(i === 0 && S.log?.[d]?.blocks?.['habit:' + fh.id]?.status === 'done')) { fd = d; break; } }
  const gp = E.gpa(S), ex = nextExam(n); const c = (f) => `--c:${fc(f)}`;
  return `<div class="tri"><button class="tc tc-f" style="${c('fisico')}" data-go="f/fisico"><span class="tn">Físico</span><span class="tv num">${ok}<small> de ${comps.length}</small></span><span class="segs">${comps.map(x => `<i class="${x.state}"></i>`).join('')}</span><span class="ts">${any ? '' : 'Esperando datos. '}${mv}</span><span class="tb">${bodyFig(p, n, true)}</span></button>
    <button class="tc" style="${c('personal')}" data-go="f/personal"><span class="tn">Personal</span>${b ? `<span class="tt">${esc(b.title)}</span><span class="bar"><i style="width:${b.pages ? Math.min(100, (b.cur || 0) / b.pages * 100) : 0}%"></i></span><span class="ts num">${b.cur || 0}${b.pages ? ` de ${b.pages}` : ''} páginas</span>` : '<span class="tt">Sin libro este mes</span>'}${fd ? `<span class="ts">Finanzas, ${E.diffDays(fd, n.date) < 2 ? inDays(fd, n) : E.DOWS[E.isoDow(fd) - 1].toLowerCase()}</span>` : ''}</button>
    <button class="tc" style="${c('profesional')}" data-go="f/profesional"><span class="tn">Profesional</span>${gauge10(gp.current)}<span class="ts">${gp.current == null ? 'Media, sin notas aún' : 'Media actual'}</span>${ex ? `<span class="ts">${esc(ex.subject || ex.title)}, ${inDays(ex.date, n)}</span>` : ''}</button></div>`;
}
function goalRows(fid, n) {
  const L = (S.goals || []).filter(g => g.faction === fid && g.auto?.type !== 'composite' && !g.private && !S.deleted?.[g.id]); if (!L.length) return '';
  return `<div class="section">Objetivos</div><div class="list">${L.map(g => { const q = E.goalProgress(S, g, n.date); return `<button class="li gr" style="--c:${fc(fid)}" data-a="goal-edit" data-id="${g.id}"><div class="grow"><div class="row"><b>${esc(g.title)}</b><span class="right num sub">${nf(q.current ?? 0)} de ${nf(q.target)} ${esc(g.unit || '')}</span></div><div class="bar"><i style="width:${q.pct || 0}%"></i></div></div></button>`; }).join('')}</div>`;
}
function viewFaccion(fid) {
  const n = now(), p = plan(n.date), f = S.factions.find(x => x.id === fid); if (!f) return viewHoy();
  let h = header(E.prettyDate(n.date), f.name); const nav = (go_, t, s = '') => `<button class="li navli" data-go="${go_}"><div class="grow"><b>${t}</b>${s ? `<div class="sub">${s}</div>` : ''}</div><span class="chev">›</span></button>`;
  if (fid === 'fisico') { const A = E.healthAdds(S, p); let sh = []; for (let i = 0; i < 7; i++) sh.push(...E.healthShifts(S, E.addDays(n.date, -i), ctx()).map(x => ({ ...x, d: E.addDays(n.date, -i) })));
    const sn = new Set(); sh = sh.filter(x => !sn.has(x.metric) && sn.add(x.metric));
    h += gymToday(p, n) + healthBlock(p, n, true); if (A.length || sh.length) h += `<div class="section">Cambios</div><div class="list">${A.map(x => `<div class="li"><div class="grow"><b>${esc(x.t)}</b><div class="sub">Hoy, porque ${esc(x.why)}</div></div></div>`).join('')}${sh.map(x => `<div class="li"><div class="grow"><b>${esc(x.name)}</b><div class="sub">${x.up ? 'Ya en tu meta' : 'Por debajo de tu meta'}</div></div><span class="val">${E.prettyDate(x.d, { dow: false })}</span></div>`).join('')}</div>`;
    return h + goalRows(fid, n) + `<div class="section"></div><div class="list">${nav('salud', 'Rutinas, sueño y cuerpo')}</div>`; }
  if (fid === 'personal') { const b = E.readingStats(S, n.date).reading[0]; h += b ? `<div class="card" style="--c:${fc(fid)}"><b style="font-size:20px">${esc(b.title)}</b><div class="bar" style="margin:14px 0 8px"><i style="width:${b.pages ? Math.min(100, (b.cur || 0) / b.pages * 100) : 0}%"></i></div><div class="row"><span class="sub num">${b.cur || 0}${b.pages ? ` de ${b.pages}` : ''} páginas</span><button class="btn sm tint right" data-a="book-page" data-id="${b.id}">Voy por…</button></div></div>` : `<button class="btn primary block" data-a="book-add">Añadir el libro del mes</button>`;
    return h + accountsBlock() + goalRows(fid, n) + `<div class="section"></div><div class="list">${nav('lectura', 'Lectura')}${nav('cartera', 'Dinero')}</div>`; }
  const gp = E.gpa(S), EX = (S.tasks || []).filter(t => ['examen', 'parcial'].includes(t.type) && !t.done && !S.deleted?.[t.id] && t.date >= n.date).sort((a, b) => a.date.localeCompare(b.date)); const G = (S.grades?.subjects || []).filter(x => !S.deleted?.[x.id]);
  h += `<button class="card media" style="--c:${fc(fid)}" data-go="notas">${gauge10(gp.current)}<div><b>Media actual</b><div class="sub">${gp.current == null ? 'Se llena con tu primera nota' : `${G.filter(x => E.subjectGrade(x).cur != null).length} de ${G.length} asignaturas con nota`}</div></div></button>`;
  if (EX.length) h += `<div class="section">Exámenes</div><div class="list">${EX.slice(0, 8).map(t => `<button class="li" style="width:100%;text-align:left" data-a="cal-row" data-id="exam:${t.id}" data-d="${t.date}"><div class="grow"><b>${esc(t.subject || t.title)}</b><div class="sub">${E.prettyDate(t.date)}${t.time ? ', ' + t.time : ''}</div></div><span class="val num">${inDays(t.date, n)}</span></button>`).join('')}</div>`;
  const g0 = G.map(x => [x, E.subjectGrade(x)]).filter(([, g]) => g.cur != null).sort((a, b) => a[1].cur - b[1].cur); if (g0.length) h += `<div class="section">Asignaturas</div><div class="list">${g0.map(([x, g]) => `<div class="li gr" style="--c:${fc(fid)}"><div class="grow"><div class="row"><b>${esc(x.name)}</b><span class="right num">${nf(g.cur)}</span></div><div class="bar"><i style="width:${g.cur * 10}%"></i></div></div></div>`).join('')}</div>`;
  return h + goalRows(fid, n) + `<div class="section"></div><div class="list">${nav('notas', 'Apuntar una nota')}${nav('focus', 'Enfoque')}</div>`;
}
// ───────── CALENDARIO ─────────
const calMain = (b) => ['gym', 'run', 'workout', 'exam', 'cal', 'meeting', 'fixed', 'party', 'project'].includes(b.kind) || b.id === `habit:${finHabit()?.id}`;
const calDots = (d) => { const every = new Set((S.recurring || []).filter(r => r.days?.length === 7).map(r => 'rec:' + r.id)); const B = plan(d).blocks.filter(b => calMain(b) && b.kind !== 'plan' && b.id !== 'goal:walk' && !every.has(b.id)); const due = E.allMilestones(S).filter(m => m.due === d); return { B, due, col: [...new Set([...B.map(b => b.faction), ...due.map(m => m.faction)])], ex: B.some(b => b.kind === 'exam') }; };
function viewMes(n) {
  const M = calM || n.date.slice(0, 7), sel = calD || (M === n.date.slice(0, 7) ? n.date : M + '-01'), first_ = M + '-01', a = E.addDays(first_, 1 - E.isoDow(first_)); const [y, m] = M.split('-').map(Number);
  let g = ''; for (let i = 0; i < 42; i++) { const d = E.addDays(a, i); if (i >= 28 && d.slice(0, 7) !== M && E.isoDow(d) === 1) break; const out = d.slice(0, 7) !== M, x = out ? { B: [], col: [], due: [] } : calDots(d), hol = !out && E.officialDay(S, d)?.holiday;
    const tp = (S.trips || []).find(z => !S.deleted?.[z.id] && z.from <= d && z.to >= d);
    g += `<button class="cd${tp ? ` trp${tp.from === d ? ' ta' : ''}${tp.to === d ? ' tz' : ''}` : ''}${out ? ' out' : ''}${d === n.date ? ' tod' : ''}${d === sel ? ' sel' : ''}${hol ? ' hol' : ''}" data-a="cal-d" data-d="${d}" aria-label="${E.prettyDate(d)}"><span class="cn num">${Number(d.slice(8))}</span><span class="cdots">${x.col.slice(0, 3).map(f => `<i style="--c:${fc(f)}"></i>`).join('')}</span><span class="cts">${tp && !out ? `<i style="--c:${fc('personal')}">${esc(tp.dest)}</i>` : ''}${x.B.filter(b => !b.trip).slice(0, 3).map(b => `<i style="--c:${fc(b.faction)}">${esc(b.title.replace(/^(Examen|Parcial) · /, ''))}</i>`).join('')}</span></button>`; }
  const trips = (d) => (S.trips || []).filter(x => !S.deleted?.[x.id] && x.from <= d && x.to >= d), TR = trips(sel);
  const P = plan(sel), L = P.blocks.filter(b => !b.trip && !['commute', 'wake', 'sleep', 'after', 'plan', 'close'].includes(b.kind)); const due = E.allMilestones(S).filter(x => x.due === sel).map(x => x.title).concat((S.goals || []).filter(x => x.deadline === sel).map(x => x.title)); const hol = E.officialDay(S, sel)?.holiday;
  return `<div class="calw"><div class="row calh"><b>${E.cap1(E.MONTHS[m - 1])} ${y}</b><div class="btns right">${M !== n.date.slice(0, 7) ? `<button class="btn sm" data-a="cal-m" data-v="0">Hoy</button>` : ''}<button class="btn sm" data-a="cal-m" data-v="-1" aria-label="Mes anterior">‹</button><button class="btn sm" data-a="cal-m" data-v="1" aria-label="Mes siguiente">›</button></div></div>
    <div class="calg hd">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('')}</div><div class="calg">${g}</div></div>
    <div class="section">${E.cap1(E.prettyDate(sel))}<button class="btn sm tint" data-a="ev-new">Añadir</button></div>
    <div class="list">${TR.map(x => `<button class="li calr" style="--c:${fc('personal')}" data-a="cal-row" data-id="trip:${x.id}" data-d="${sel}"><span class="num">Viaje</span><i></i><div class="grow"><b>${esc(x.dest)}</b></div><span class="val">${Number(x.from.slice(8))}–${E.prettyDate(x.to, { dow: false })}</span></button>`).join('')}${hol ? `<div class="li calr" style="--c:var(--red)"><span class="num">Fiesta</span><i></i><div class="grow"><b>${esc(hol.name || 'Festivo')}</b></div></div>` : ''}${due.map(t => `<div class="li calr"><span class="num">Meta</span><i></i><div class="grow"><b>${esc(t)}</b></div></div>`).join('')}${L.map(b => `<button class="li calr" style="--c:${fc(b.faction)}" data-a="cal-row" data-id="${b.id}" data-d="${sel}"><span class="num">${E.fmt(b.start % 1440)}</span><i></i><div class="grow"><b>${esc(b.title)}</b></div>${E.isDoneLike(b.status) ? svgS(I.check, 16) : ''}</button>`).join('')}${!L.length && !due.length && !hol && !TR.length ? '<div class="empty">Nada este día.</div>' : ''}</div>`;
}

// ───────── SEMANA ─────────
function viewSemana() {
  const n = now(); const mon = E.mondayOf(n.date);
  let h = header(semTab === 'mes' ? String(ED()) : `Semana ${E.weekKey(n.date).slice(-2)}`, semTab === 'evo' ? 'Evolución' : semTab === 'mes' ? 'Calendario' : 'Semana');
  h += `<div class="seg" style="margin-bottom:16px"><button class="${semTab === 'mes' ? 'on' : ''}" data-a="sem-tab" data-v="mes">Mes</button><button class="${semTab === 'semana' ? 'on' : ''}" data-a="sem-tab" data-v="semana">Semana</button><button class="${semTab === 'evo' ? 'on' : ''}" data-a="sem-tab" data-v="evo">Evolución</button></div>`;
  if (semTab === 'evo') return h + viewEvolucion(); if (semTab === 'mes') return h + viewMes(n);
  if (!E.isActive(S, n.date)) return h + `<div class="card empty">La planificación semanal empieza el ${E.startDate(S) ? E.prettyDate(E.startDate(S)) : '—'}.</div>`;
  if (!E.weekApproved(S, n.date)) h += `<button class="banner info" data-go="plan">${svgS(I.week, 24)}<div class="grow"><b>Esta semana no está planificada</b><br>Dime exámenes, carga de cada día y foco.</div><span class="muted">›</span></button>`;
  else {
    const W = E.weekOf(S, n.date); const comp = E.weekCompliance(S, n.date, ctx());
    if (W.focus) h += `<div class="card"><div class="kicker">${svgS(I.flag, 14)} Foco de la semana</div><div style="font-size:19px;font-weight:600;margin-top:6px">${esc(W.focus)}</div></div>`;
    h += `<div class="card weekstrip" style="padding:14px 8px">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = E.addDays(mon, i); const pr = E.dayProgress(S, plan(d)); const load = W.days?.[d]?.load;
      const col = d > n.date ? 'var(--label4)' : pr.pct >= 80 ? 'var(--green)' : pr.pct >= 50 ? 'var(--orange)' : 'var(--red)';
      return `<button class="${d === n.date ? 'today' : ''}" data-a="day" data-d="${d}">${E.DOW_SHORT[i]}<svg width="32" height="32">${ring(d > n.date ? 0 : pr.pct, col, 32, 4)}</svg><span>${Number(d.slice(8))}${load === 'lleno' ? ' ●' : ''}</span></button>`; }).join('')}</div>`;
    h += `<div class="card"><div class="row"><b style="font-size:17px">Cumplimiento</b><span class="right num" style="font-weight:700;font-size:20px">${comp.total ? comp.pct + '%' : '—'}</span></div>${comp.total ? '' : '<div class="sub" style="margin-top:6px">Se calcula a partir de mañana.</div>'}`;
    for (const [k, g] of Object.entries(comp.by)) { const pc = Math.round(g.done / g.total * 100); h += `<div style="margin-top:12px"><div class="row sub"><span>${k === '_' ? 'General' : esc(fn(k))}</span><span class="right num">${pc}%</span></div><div class="bar" style="--c:${k === '_' ? 'var(--accent)' : fc(k)};margin-top:6px"><i style="width:${pc}%"></i></div></div>`; }
    h += `<div class="btns" style="margin-top:16px"><button class="btn sm" data-go="plan">Editar semana</button></div></div>`;
  }
  const recs = E.recommendations(S, n.date, ctx());
  if (recs.length) { h += `<div class="section">Sugerencias</div>`; for (const r of recs) h += `<div class="card"><div style="font-size:17px;font-weight:600">${esc(r.title)}</div><div class="sub" style="margin-top:4px">${esc(r.body)}</div><div class="btns" style="margin-top:12px"><button class="btn sm primary" data-a="rec-ok" data-id="${r.id}">Sí</button><button class="btn sm" data-a="rec-no" data-id="${r.id}">No</button></div></div>`; }
  { const isStart = (x) => x.uni && (x.date === n.date || E.officialDay(S, E.addDays(x.date, -1))?.uni?.name !== x.uni.name); const L = E.officialList(S, n.date, E.addDays(n.date, 45)).filter(x => x.holiday || x.mark || isStart(x) || x.saints.length).map(x => ({ ...x, uniShow: isStart(x) }));
    if (L.length) h += `<div class="section">Festivos y fechas <small>próximas 6 semanas</small></div><div class="list">${L.slice(0, 10).map(x => `<div class="li"><span class="dot" style="--c:${x.holiday ? 'var(--red)' : x.uni || x.mark ? 'var(--accent)' : 'var(--label3)'}"></span><div class="grow"><div style="font-weight:${x.holiday ? 700 : 500}">${esc(x.holiday?.name || x.mark || (x.uniShow ? x.uni.name : '') || x.saints.join(' · '))}</div><div class="sub">${E.prettyDate(x.date)}${x.holiday ? ' · festivo ' + x.holiday.scope : x.uniShow ? ' · Comillas' + (E.officialList(S, x.date, E.addDays(x.date, 60)).find((y, i, A) => y.uni?.name === x.uni.name && A[i + 1]?.uni?.name !== x.uni.name) ? ' · hasta el ' + E.prettyDate(E.officialList(S, x.date, E.addDays(x.date, 60)).find((y, i, A) => y.uni?.name === x.uni.name && A[i + 1]?.uni?.name !== x.uni.name).date, { dow: false }) : '') : ''}${(x.holiday || x.uniShow) && x.saints.length ? ' · ' + esc(x.saints.join(' · ')) : ''}</div></div></div>`).join('')}</div>`; }
  if (E.mod(S, 'study')) {
    const isEx = (t) => ['examen', 'parcial'].includes(t.type); const past = (S.tasks || []).filter(t => isEx(t) && t.date && t.date < n.date && !S.deleted?.[t.id]).sort((a, b) => b.date.localeCompare(a.date));
    const tasks = (S.tasks || []).filter(t => !t.done && !(isEx(t) && t.date && t.date < n.date) && t.type !== 'tarea').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
    h += `<div class="section">Exámenes y entregas <button class="btn sm tint" data-a="ev-new" data-k="exam">Añadir</button></div><div class="list">`;
    if (!tasks.length) h += `<div class="empty">Nada pendiente.</div>`;
    const pastHtml = past.length ? `<details class="bmore" style="margin-top:10px"><summary>Exámenes hechos · ${past.length}</summary><div class="list">${past.map(t => { const g = examGrade(t); return `<button class="li" style="width:100%;text-align:left" data-a="exam-grade" data-id="${t.id}"><div class="grow"><b>${esc(t.subject || t.title)}</b><div class="sub">${E.prettyDate(t.date, { dow: false })}</div></div><span class="num" style="font-weight:700">${g != null ? String(g).replace('.', ',') : 'Poner nota'}</span></button>`; }).join('')}</div></details>` : '';
    for (const t of tasks) { const left = t.date ? E.diffDays(t.date, n.date) : null; const ex = ['examen', 'parcial'].includes(t.type);
      h += `<div class="li"><button class="check" style="--c:var(--accent)" data-a="task-toggle" data-id="${t.id}"></button><div class="grow"><div style="font-weight:600">${esc(t.subject || t.title)}<span class="tag ${ex ? '' : 'b'}">${t.type}</span></div><div class="sub ellipsis">${t.date ? E.prettyDate(t.date) : ''}${t.time ? ' · ' + t.time : ''}${ex ? ` · ${E.examSessions(S, t).length} sesiones` : ''}</div></div><div class="val num" style="font-weight:700;color:${left != null && left <= 3 ? 'var(--red)' : 'var(--label2)'}">${left == null ? '' : left === 0 ? 'Hoy' : left + ' d'}</div><button class="btn sm" data-a="task-del" data-id="${t.id}">${icoK('x')}</button></div>`; }
    h += `</div>` + pastHtml;
  }
  return h;
}

// ───────── PLANIFICAR LA SEMANA (domingo) ─────────
function startPlan() {
  const n = now(); const sd = E.startDate(S); const pre = sd && n.date < sd;
  const w = pre ? { monday: E.mondayOf(sd), key: E.weekKey(sd), fromDate: sd } : E.weekToPlan(S, n.date); const ex = S.weeks?.[w.key];
  const days = {}; for (let i = 0; i < 7; i++) { const d = E.addDays(w.monday, i); if (w.fromDate && d < w.fromDate) continue; days[d] = structuredClone(ex?.days?.[d] || { load: 'normal', fixed: [] }); }
  const prevKey = E.weekKey(E.addDays(w.monday, -1)); const needReview = !!S.weeks?.[prevKey]?.approved && !S.reviews?.[prevKey]?.done;
  PL = { step: needReview ? 0 : 1, key: w.key, monday: w.monday, prevKey, needReview, draft: { days, focus: ex?.focus || '', protect: ex?.protect || [], park: ex?.park || [], removed: structuredClone(ex?.removed || {}) } };
  planDay = Object.keys(days)[0];
}
function draftState() { return { ...S, weeks: { ...S.weeks, [PL.key]: { ...PL.draft, approved: true } } }; }
function viewPlan() {
  if (!PL) startPlan();
  const steps = [PL.needReview ? 'Balance' : null, 'Exámenes', 'Días', 'Foco', 'Propuesta'].filter(Boolean);
  const idx = PL.step - (PL.needReview ? 0 : 1);
  const end = E.addDays(PL.monday, 6);
  let h = `<div class="wiz"><div class="row"><button class="btn sm" data-a="pl-close">Cerrar</button><span class="sub right">Semana del ${E.prettyDate(Object.keys(PL.draft.days)[0], { dow: false })} al ${E.prettyDate(end, { dow: false })}</span></div>
    <div class="progress">${steps.map((_, i) => `<i class="${i <= idx ? 'on' : ''}"></i>`).join('')}</div>`;
  if (PL.step === 0) {
    const comp = E.weekCompliance(S, E.addDays(PL.monday, 0), ctx());
    h += `<h1>¿Qué tal la semana?</h1><p class="lead">Cumplimiento: <b>${comp.pct}%</b>. Dos minutos de balance antes de planificar la siguiente.</p><button class="btn tint" style="margin-bottom:8px" data-a="wrapped" data-v="w:${E.addDays(PL.monday, -7)}">${svgS(I.spark, 15)} Ver el Wrapped de la semana</button>
      <form id="review"><label class="lab">Nota de la semana (1-10)</label><input class="field" name="score" type="number" min="1" max="10" required>
      <label class="lab">Lo mejor <span class="tiny">· opcional</span></label><input class="field" name="win"><label class="lab">Lo que falló y por qué <span class="tiny">· opcional</span></label><textarea class="field" name="fail"></textarea>
      ${[...new Set((S.goals || []).flatMap(g => g.auto?.type === 'composite' ? g.auto.components.map(c => c.metric) : []).filter(k => E.WHOOP_METRICS[k]?.manual))].map(k => `<label class="lab">${E.WHOOP_METRICS[k].name} (${E.WHOOP_METRICS[k].unit}) · opcional, míralo en Whoop</label><input class="field" name="m_${k}" inputmode="decimal" placeholder="${E.manualValue(S, k, now().date) ?? ''}">`).join('')}
      ${E.mod(S, 'finance') ? `<label class="lab">Saldo de ahorro (€)</label><input class="field" name="cushion" type="number" value="${S.finance?.cushion || ''}">` : ''}
      <div class="wizbar"><button class="btn primary grow">Seguir</button></div></form>`;
  } else if (PL.step === 1) {
    const upcoming = (S.tasks || []).filter(t => !t.done && t.date && E.diffDays(t.date, PL.monday) < 21 && t.date >= now().date).sort((a, b) => a.date.localeCompare(b.date));
    h += `<h1>Exámenes y entregas</h1><p class="lead">¿Qué tienes estas semanas? Si hay examen, el estudio manda y lo demás se recorta.</p>
      <div class="list">${upcoming.length ? upcoming.map(t => `<div class="li"><div class="grow"><div style="font-weight:600">${esc(t.subject || t.title)} <span class="tag ${['examen', 'parcial'].includes(t.type) ? '' : 'b'}">${t.type}</span></div><div class="sub">${E.prettyDate(t.date)}${t.time ? ' · ' + t.time : ''}</div></div><button class="btn sm" data-a="task-del" data-id="${t.id}">${icoK('x')}</button></div>`).join('') : '<div class="empty">Nada apuntado todavía.</div>'}</div>
      <button class="btn tint block" data-a="ev-new" data-k="exam">Añadir</button>
      <div class="wizbar">${PL.needReview ? '<button class="btn" data-a="pl-back">Atrás</button>' : ''}<button class="btn primary grow" data-a="pl-next">Seguir</button></div>`;
  } else if (PL.step === 2) {
    const DR = E.reviewDraft(S, PL.monday, ctx()); PL.dr = DR;
    h += `<h1>¿Cómo va cada día?</h1><p class="lead">Marca lo cargado que está cada día y añade planes fijos (cenas, viajes, citas).</p>`;
    if (DR.lines.length) h += `<div class="card draft"><div class="row"><b>${svgS(I.spark, 15)} Borrador de LifeOS</b>${SERVER.ai ? `<button class="btn sm right" data-a="pl-ai">Mejorar con IA</button>` : ''}</div>${DR.lines.map(l => `<div class="pline">${esc(l.t)}${l.up ? ` <button class="btn sm" data-a="pl-up" data-i="${DR.lines.indexOf(l)}">Subir</button>` : ''}</div>`).join('')}${PL.ai ? `<div class="aitxt">${esc(PL.ai).replace(/\n/g, '<br>')}</div>` : ''}${Object.keys(DR.loads).length ? `<button class="btn sm tint" style="margin-top:10px" data-a="pl-draft">Aplicar cargas sugeridas (${Object.keys(DR.loads).map(d => E.DOW_SHORT[E.isoDow(d) - 1]).join(', ')})</button>` : ''}</div>`;
    h += `<div class="list">`;
    for (const [d, v] of Object.entries(PL.draft.days)) {
      const ex = (S.tasks || []).filter(t => t.date === d && !t.done);
      h += `<div class="dayrow"><div class="row"><b style="font-size:17px;text-transform:capitalize">${E.DOWS[E.isoDow(d) - 1]} ${Number(d.slice(8))}</b>${ex.map(t => `<span class="tag">${t.type}</span>`).join('')}${(() => { const o = E.officialDay(S, d); return o?.holiday ? `<span class="tag hol">${esc(o.holiday.name)}</span>` : o?.uni ? `<span class="tag b">${esc(o.uni.name)}</span>` : ''; })()}
        <button class="chip right ${v.party ? 'on' : ''}" style="height:28px" data-a="pl-party" data-d="${d}">${svgS(I.moon, 13)} Salgo</button></div>
        <div class="seg" style="margin-top:10px">${Object.entries(E.LOADS).map(([k, l]) => `<button class="${(v.load || 'normal') === k ? 'on' : ''}" data-a="pl-load" data-d="${d}" data-v="${k}">${l}</button>`).join('')}</div>
        ${(v.fixed || []).map(f => `<div class="row sub" style="margin-top:8px"><span class="num">${f.start}${f.end ? '–' + f.end : ''}</span><span class="grow">${esc(f.title)}</span><button class="btn sm" data-a="pl-fixdel" data-d="${d}" data-id="${f.id}">${icoK('x')}</button></div>`).join('')}
        <button class="btn link" style="margin-top:10px;font-size:15px" data-a="pl-fixadd" data-d="${d}">+ Plan fijo</button></div>`;
    }
    h += `</div><div class="wizbar"><button class="btn" data-a="pl-back">Atrás</button><button class="btn primary grow" data-a="pl-next">Seguir</button></div>`;
  } else if (PL.step === 3) {
    const mods = Object.entries(E.MODULES).filter(([k]) => E.mod(S, k) && !['close', 'wake'].includes(k));
    h += `<h1>Foco de la semana</h1><p class="lead">Lo más importante, y lo que puedes aparcar sin culpa.</p>
      <label class="lab">Lo más importante esta semana</label><input class="field" data-pl="focus" value="${esc(PL.draft.focus)}" placeholder="Aprobar Macro con nota">
      <label class="lab">Aparcar esta semana</label><div class="btns">${mods.map(([k, m]) => `<button class="chip ${PL.draft.park.includes(k) ? 'on' : ''}" data-a="pl-park" data-v="${k}">${m.name}</button>`).join('') || '<span class="sub">No hay módulos que aparcar.</span>'}</div>
      <div class="tiny" style="margin-top:10px">Lo aparcado no aparece en el plan ni cuenta en el cumplimiento.</div>
      <div class="wizbar"><button class="btn" data-a="pl-back">Atrás</button><button class="btn primary grow" data-a="pl-next">Ver propuesta</button></div>`;
  } else {
    const DS = draftState(); const ds = Object.keys(PL.draft.days); if (!ds.includes(planDay)) planDay = ds[0];
    const p = E.buildDay(DS, planDay, ctx());
    const fit = E.weekFit(DS, PL.monday).filter(x => x.items.length);
    h += `<h1>Tu semana</h1><p class="lead">Revisa cada día y quita lo que no vaya a pasar. Cuando la apruebes, empiezan los avisos.</p>${fit.length ? `<div class="card warnc"><b>No cabe todo</b>${fit.map(x => `<div class="pline">${E.DOWS[E.isoDow(x.date) - 1]}: ${esc(x.items.map(i => i.title.replace(/ · .*$/, '')).slice(0, 3).join(', '))}${x.items.length > 3 ? '…' : ''}</div>`).join('')}<div class="tiny" style="margin-top:6px">Quita algo ese día, márcalo como libre o aparca un módulo en el paso anterior.</div></div>` : ''}
      <div class="daytabs">${ds.map(d => `<button class="${d === planDay ? 'on' : ''}" data-a="pl-day" data-d="${d}">${E.DOW_SHORT[E.isoDow(d) - 1]}<b>${Number(d.slice(8))}</b></button>`).join('')}</div>
      ${p.notes.map(x => `<div class="note">${esc(x)}</div>`).join('')}
      <div class="timeline">${p.blocks.map(b => itemRow(b, planDay, -1, { edit: true })).join('') || '<div class="empty">Día vacío.</div>'}</div>
      ${(PL.draft.removed[planDay] || []).length ? `<div class="btns" style="margin-top:10px"><button class="btn sm" data-a="pl-restore" data-d="${planDay}">Recuperar lo quitado (${PL.draft.removed[planDay].length})</button></div>` : ''}
      <div class="wizbar"><button class="btn" data-a="pl-back">Atrás</button><button class="btn primary grow" data-a="pl-approve">Aprobar semana</button></div>`;
  }
  return h + '</div>';
}

// ───────── AÑO ─────────
function viewAno() {
  const n = now(); const yp = Math.max(0, Math.min(100, Math.round(E.diffDays(n.date, `${ED()}-01-01`) / 365 * 100)));
  let h = header(`LifeOS ${String(ED()).slice(2)} · ${yp}% del año`, `Mi ${ED()}`);
  if (E.isActive(S, n.date) || Object.keys(S.weeks || {}).length) h += `<div class="card"><div class="wh">${svgS(I.cal, 14)}<span>${ED()} en días</span><span class="right">${yp}%</span></div><div style="margin-top:10px">${yearInDays(n)}</div></div>` + lifeWheel(n);
  { const R = E.readingStats(S, n.date); const fw = E.focusWeek(S, n.date); let fy = 0; for (const x of S.focus?.sessions || []) if (x.date.startsWith(String(ED()))) fy += x.min;
    const pf = (S.finance?.positions || []).length ? E.portfolio(S, SERVER.whoop?.ext?.prices || {}) : null; const row = (go_, ic, t, sub, v) => `<button class="li navli" data-go="${go_}"><span class="nico">${svgS(ic, 19)}</span><div class="grow"><b>${t}</b><div class="sub ellipsis">${sub}</div></div><span class="nval num">${v}</span></button>`;
    const pg = (S.programs || []).filter(x => !S.deleted?.[x.id]);
    h += `<div class="list navlist">${row('lectura', I.book, 'Lectura', R.reading[0] ? esc(R.reading[0].title) : 'Tu biblioteca', `${R.year} libro${R.year === 1 ? '' : 's'}`)}${row('focus', I.bolt, 'Enfoque', `${String(Math.round(fw.total / 6) / 10).replace('.', ',')} h esta semana`, `${Math.round(fy / 60)} h`)}${row('programas', I.flag, 'Programas', esc(pg.map(x => x.title).join(', ') || 'Correr, leer, publicar…'), pg.filter(x => x.active !== false).length)}${row('notas', I.cap, 'Notas', (S.grades?.subjects || []).length ? S.grades.subjects.length + ' asignaturas' : 'Porcentajes y qué necesitas', E.gpa(S).current != null ? String(E.gpa(S).current).replace('.', ',') : '')}${row('agenda', I.today, 'Agenda', `Recordatorios, reuniones y viajes`, (S.meetings || []).filter(m => m.date >= n.date && !S.deleted?.[m.id]).length || '')}${row('cartera', I.coin, 'Cartera', pf ? (pf.dayPct != null ? 'Hoy ' + pct(pf.dayPct) : 'Tus posiciones') : 'Añade tus inversiones', pf ? Math.round(pf.total).toLocaleString('es-ES') + ' €' : '')}</div>`; }
  h += achievementsBlock();
  if ((S.goalsClosed || []).length) h += `<details class="bmore" style="margin-top:14px"><summary>Objetivos cerrados · ${S.goalsClosed.length}</summary><div class="list">${S.goalsClosed.slice().reverse().map(g => `<div class="li"><div class="grow"><b>${esc(g.title)}</b><div class="sub">Cerrado el ${E.prettyDate(g.closedAt, { dow: false })}</div></div><span class="num" style="font-weight:700">${g.final?.pct ?? 0} %</span></div>`).join('')}</div></details>`;
  h += `<div class="section">Objetivos <button class="btn sm tint" data-a="goal-new">Añadir</button></div>`;
  const gs = S.goals || [];
  if (!gs.length) h += `<div class="card empty">Aún no hay objetivos. Los pones tú: por ejemplo «Leer 10 libros» o «Correr 10 km».</div>`;
  const groups = [...S.factions.map(f => f.id), null];
  for (const fid of groups) {
    const list = gs.filter(g => (g.faction || null) === fid && !g.private); if (!list.length) continue;
    h += `<div class="sub" style="margin:14px 6px 8px;font-weight:700;color:${fid ? fc(fid) : 'var(--label2)'}">${fid ? esc(fn(fid)) : 'Sin facción'}</div><div class="list">`;
    for (const g of list) { const pr = E.goalProgress(S, g, n.date);
      if (pr.composite) { h += compositeCard(g, pr); continue; }
      if (pr.whoop) { h += `<div class="goal" style="--c:${fc(g.faction)}"><div class="row"><div class="grow"><b style="font-size:17px">${esc(g.title)}</b><div class="sub">${E.WHOOP_METRICS[g.auto.metric]?.name} · ${pr.week ? 'esta semana' : 'media ' + (g.auto.window || 7) + ' días'} · ${E.SOURCES[E.srcOf(g.auto.metric)]}</div>${stateChip(pr)}</div>${gauge(pr, g)}</div><div class="btns" style="margin-top:6px"><button class="btn sm right" data-a="goal-edit" data-id="${g.id}">Editar</button></div></div>`; continue; }
      h += `<div class="goal" style="--c:${fc(g.faction)}"><div class="top"><b>${esc(g.title)}</b><span>${String(pr.current).replace('.', ',')} / ${String(pr.target).replace('.', ',')} ${esc(g.unit || '')}</span></div><div class="bar"><i style="width:${pr.pct}%"></i></div>${pr.expected != null && pr.state !== 'done' ? `<div class="row tiny" style="margin-top:6px"><span>A estas alturas deberías ir por ${pr.target >= 20 ? Math.round(pr.expected) : String(pr.expected).replace('.', ',')}</span><span class="right">${stateChip(pr, true)}</span></div>` : ''}
        <div class="btns" style="margin-top:10px">${g.auto ? `<span class="tiny" style="align-self:center">Automático${g.auto.type === 'whoop' ? ' · ' + E.SOURCES[E.srcOf(g.auto.metric)] : ''}</span>` : `<button class="btn sm" data-a="goal-inc" data-id="${g.id}" data-v="-1">−</button><button class="btn sm" data-a="goal-inc" data-id="${g.id}" data-v="1">+</button><button class="btn sm" data-a="goal-set" data-id="${g.id}">Valor</button>`}<button class="btn sm right" data-a="goal-edit" data-id="${g.id}">Editar</button></div></div>`; }
    h += `</div>`;
  }
  const ms = E.allMilestones(S).filter(m => !m.done).sort((a, b) => (a.due || '').localeCompare(b.due || '')).slice(0, 10);
  if (ms.length) {
    h += `<div class="section">Hitos</div><div class="list">`;
    for (const m of ms) { const left = m.due ? E.diffDays(m.due, n.date) : null;
      h += `<div class="li"><button class="check" style="--c:${fc(m.faction)}" data-a="ms-toggle" data-id="${m.id}"></button><div class="grow"><div style="font-weight:600">${esc(m.title)}</div><div class="sub">${esc(m.parent)}${m.due ? ' · ' + E.prettyDate(m.due, { dow: false }) : ''}</div></div><button class="chip ${m.important ? 'on' : ''}" style="height:28px;font-size:12px" data-a="ms-imp" data-id="${m.id}">${m.important ? 'Bloquea' : 'No bloquea'}</button><span class="val num" style="font-weight:700;color:${left < 0 ? 'var(--red)' : 'var(--label2)'}">${left == null ? '' : left < 0 ? 'Vencido' : left + ' d'}</span></div>`; }
    h += `</div>`;
  }
  if (E.mod(S, 'projects')) {
    h += `<div class="section">Proyectos <button class="btn sm tint" data-a="proj-new">Añadir</button></div>`;
    const ps = S.projects || []; if (!ps.length) h += `<div class="card empty">Sin proyectos.</div>`;
    for (const [k, l] of [['activo', 'Activos'], ['desarrollo', 'En desarrollo'], ['vision', 'Visión futura']]) {
      const list = ps.filter(p => p.level === k); if (!list.length) continue;
      h += `<div class="sub" style="margin:14px 6px 8px;font-weight:700">${l}</div><div class="list">`;
      for (const p of list) { const m = p.metric; const pc = m?.target ? Math.min(100, Math.round((m.current || 0) / m.target * 100)) : null; const last = (p.log || []).at(-1);
        h += `<div class="goal" style="--c:${fc(p.faction)}"><div class="top"><span class="dot" style="align-self:center"></span><b>${esc(p.name)}</b>${p.cadence && k === 'activo' ? `<span>${p.cadence.days.map(x => E.DOW_SHORT[x - 1]).join(' ')} · ${p.cadence.minutes}′</span>` : ''}</div>
          ${p.next ? `<div class="sub">Siguiente: ${esc(p.next)}</div>` : ''}${m?.target ? `<div class="bar" style="margin-top:10px"><i style="width:${pc}%"></i></div><div class="tiny" style="margin-top:4px">${(m.current || 0).toLocaleString('es')} / ${m.target.toLocaleString('es')} ${esc(m.unit || '')}</div>` : ''}
          ${last ? `<div class="tiny" style="margin-top:6px">Último: ${esc(last.text)}</div>` : ''}
          <div class="btns" style="margin-top:10px"><button class="btn sm" data-a="proj-log" data-id="${p.id}">Registrar</button><button class="btn sm" data-a="proj-edit" data-id="${p.id}">Editar</button></div></div>`; }
      h += `</div>`;
    }
  }
  if (E.mod(S, 'aptitude')) {
    const apt = E.currentAptitude(S, n.date); const m = n.date.slice(0, 7);
    h += `<div class="section">Habilidad del mes <button class="btn sm tint" data-a="apt-edit" data-m="${m}">${apt ? 'Editar' : 'Elegir'}</button></div>`;
    if (apt) { const wk = Math.min(apt.steps.length || 1, Math.ceil(Number(n.date.slice(8)) / 7.75));
      h += `<div class="card"><div class="row"><b style="font-size:19px">${esc(apt.title)}</b>${apt.completed ? '<span class="tag g right">Dominada</span>' : `<button class="btn sm tint right" data-a="apt-done">Dominada</button>`}</div><ul class="steps">${apt.steps.map((x, i) => `<li class="${i + 1 === wk ? 'cur' : i + 1 < wk ? 'past' : ''}"><span class="n">${i + 1}</span>${esc(x)}</li>`).join('')}</ul></div>`; }
    else h += `<div class="card empty">Elige qué quieres aprender este mes.</div>`;
  }
  if (E.mod(S, 'finance')) {
    const F = S.finance || {};
    h += `<div class="section">Finanzas <button class="btn sm tint" data-a="fin-set">Actualizar</button></div><div class="card" style="--c:${fc(E.mod(S, 'finance').faction)}"><div class="row"><b>Ahorro</b><span class="right num" style="font-weight:700">${(F.cushion || 0).toLocaleString('es')}${F.cushionTarget ? ' / ' + F.cushionTarget.toLocaleString('es') : ''} €</span></div>
      ${F.cushionTarget ? `<div class="bar" style="margin:12px 0"><i style="width:${Math.min(100, (F.cushion || 0) / F.cushionTarget * 100)}%"></i></div>` : ''}<div class="tiny">Solo registro y seguimiento.</div></div>`;
  }
  h += `<div class="section">Ambiciones <button class="btn sm tint" data-a="amb-add">Añadir</button></div>`;
  h += (S.ambitions || []).length ? `<div class="list">${S.ambitions.map((a, i) => `<div class="li"><span class="dot" style="--c:var(--accent)"></span><div class="grow">${esc(a)}</div><button class="btn sm" data-a="amb-del" data-i="${i}">${icoK('x')}</button></div>`).join('')}</div>` : `<div class="card empty">Las ambiciones marcan la dirección; los proyectos son cómo llegas.</div>`;
  const arch = Object.entries(S.archive || {});
  if (arch.length) h += `<div class="section">Ediciones anteriores</div><div class="list">${arch.map(([y, a]) => `<div class="li"><span class="badge">LifeOS ${String(y).slice(2)}</span><div class="grow">${(a.goals || []).filter(g => g.final?.pct >= 100).length}/${(a.goals || []).length} objetivos cumplidos</div></div>`).join('')}</div>`;
  return h;
}

// ───────── SALUD ─────────
function viewSalud() {
  const segs = []; if (E.mod(S, 'training')) segs.push(['entreno', 'Entreno']); if (E.mod(S, 'nutrition')) segs.push(['nutri', 'Nutrición']); if (SERVER.whoop || E.mod(S, 'wake')) segs.push(['sueno', 'Sueño']); segs.push(['cuerpo', 'Cuerpo']);
  if (!segs.length) return header('Salud', 'Salud') + `<div class="card empty">Activa Entreno o Nutrición en Ajustes → Módulos.</div>`;
  if (!segs.some(s => s[0] === saludTab)) saludTab = segs[0][0];
  let h = header('Salud', segs.find(s => s[0] === saludTab)[1]);
  if (segs.length > 1) h += `<div class="seg" style="margin-bottom:16px">${segs.map(([k, l]) => `<button class="${saludTab === k ? 'on' : ''}" data-a="salud-tab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (saludTab === 'entreno') h += viewEntreno(); else if (saludTab === 'nutri') h += viewNutri(); else if (saludTab === 'cuerpo') h += viewCuerpo(); else h += viewSueno();
  return h;
}

function viewEntreno() {
  const T = S.training; const n = now(); const mon = E.mondayOf(n.date);
  const done = { gym: 0, run: 0, core: 0 };
  for (let d = mon; d <= n.date; d = E.addDays(d, 1)) for (const [id, v] of Object.entries(S.log?.[d]?.blocks || {})) if (v.status === 'done') { if (id === 'gym' || id.startsWith('gym:') || id.startsWith('comp:gym') || id === 'comp:home') done.gym++; else if (id === 'run' || id.startsWith('run:')) done.run++; else if (id.startsWith('core') || id === 'comp:core') done.core++; }
  const plan = { gym: Object.values(T.days || {}).filter(x => x?.startsWith('r:')).length, run: Object.values(T.days || {}).filter(x => x === 'run').length, core: (T.coreDays || []).length };
  let h = gymToday(E.buildDay(S, n.date, ctx()), n); const H0 = h; h = `<div class="kv" style="padding:6px 0 14px"><div><b>${done.gym}/${plan.gym}</b><span>Gym</span></div><div><b>${done.run}/${plan.run}</b><span>Carreras</span></div><div><b>${done.core}/${plan.core}</b><span>Core</span></div></div>`;
  h = `<div class="list">`;
  h += `${li('', '', 'Tu gimnasio<div class="sub">Suma la ida y la vuelta que pusiste en el lugar</div>', `<select data-bind="training.gymPlaceId">${placeOpts(T.gymPlaceId)}</select>`, '')}${li('', '', 'Prefiero entrenar', `<select data-bind="training.gymWhen"><option value="" ${!T.gymWhen ? 'selected' : ''}>Por la mañana</option><option value="tarde" ${T.gymWhen === 'tarde' ? 'selected' : ''}>Por la tarde</option></select>`, '')}${li('', '', 'A esta hora (opcional)', bind('training.gymAt', 'time'), '')}${li('', '', 'Distancia de carrera (km)', bind('training.runKm', 'number', 'step="0.5"'), '')}${li('', '', 'Duración si la rutina no la dice (min)', bind('training.gymMin', 'number'), '')}${li('', '', 'Ducha y cambiarte al volver (min)', bind('training.afterMin', 'number'), '')}</div>`;
  const setup = h, dn = (id) => [1, 2, 3, 4, 5, 6, 7].filter(d => T.days?.[d] === 'r:' + id), RT = (T.routines || []).filter(r => !S.deleted?.[r.id]).map(r => ({ r, ds: dn(r.id) })).sort((a, b) => (a.ds[0] || 9) - (b.ds[0] || 9)); const hoy = E.isoDow(n.date);
  const rut = `<div class="section">Rutinas <button class="btn sm tint" data-a="routine-new">Añadir</button></div><div class="list">${RT.map(({ r, ds }) => `<button class="li" style="width:100%;text-align:left" data-a="routine-edit" data-id="${r.id}"><div class="grow"><b>${esc(r.name)}</b></div><span class="val">${ds.map(d => E.cap1(E.DOWS[d - 1].toLowerCase())).join(', ') || 'Sin día'}</span><span class="chev">›</span></button>`).join('') || '<div class="empty">Aún no hay rutinas.</div>'}</div>`; h = '';
  const hist = [];
  for (const s of T.sessions || []) hist.push({ date: s.date, title: s.routine || 'Sesión', sub: `${s.exercises.length} ejercicios · ${Math.round(s.exercises.reduce((t, e) => t + e.sets.reduce((a, x) => a + (Number(x.kg) || 0) * (Number(x.reps) || 0), 0), 0)).toLocaleString('es')} kg de volumen` });
  for (const [d, v] of Object.entries(S.log || {})) for (const [id, x] of Object.entries(v.blocks || {})) if (/:(hevy|strava)-/.test(id)) hist.push({ date: d, title: (x.sport || 'Entreno'), sub: `${x.source === 'hevy' ? 'Hevy' : 'Strava'}${x.volume ? ' · ' + x.volume.toLocaleString('es-ES') + ' kg' : ''}${x.km ? ' · ' + String(x.km).replace('.', ',') + ' km' : ''}` }); else if (id.includes(':whoop:')) hist.push({ date: d, title: (x.sport || 'Entreno').replace(/-/g, ' '), sub: `Whoop${x.strain != null ? ' · esfuerzo ' + Number(x.strain).toFixed(1).replace('.', ',') : ''}` });
  hist.sort((a, b) => b.date.localeCompare(a.date));
  const ST = strengthTrend(); if (ST.length) h += `<div class="section">Fuerza</div><div class="list">${ST.slice(0, 8).map(x => { const vs = x.L.slice(-12).map(z => z.v), lo = Math.min(...vs), hi = Math.max(...vs); const pts = vs.map((v, i) => `${(2 + i * 56 / Math.max(1, vs.length - 1)).toFixed(1)},${(20 - (hi > lo ? (v - lo) / (hi - lo) : .5) * 16).toFixed(1)}`).join(' '); return `<div class="li"><div class="grow"><div style="font-weight:600">${esc(x.n)}</div><div class="sub">Mejor: ${nf(x.best.kg)} kg × ${x.best.r}</div></div>${vs.length > 1 ? `<svg class="spk" viewBox="0 0 60 24" aria-hidden="true"><polyline points="${pts}"/></svg><span class="val num">${x.pct > 0 ? '+' : ''}${x.pct} %</span>` : ''}</div>`; }).join('')}</div>`;
  h += `<div class="section">Historial</div><div class="list">${hist.length ? hist.slice(0, 25).map(x => `<div class="li"><div class="grow"><div style="font-weight:600;text-transform:capitalize">${esc(x.title)}</div><div class="sub">${esc(x.sub)}</div></div><span class="val">${E.prettyDate(x.date, { dow: false })}</span></div>`).join('') : '<div class="empty">Tus sesiones y los entrenos de Whoop aparecerán aquí.</div>'}</div>`;
  const fold = (t, x) => `<details class="gfold"><summary><b>${t}</b><span class="chev">›</span></summary>${x}</details>`; return H0 + rut + `<div class="gfolds" style="margin-top:26px">${fold('Historial', h)}${fold('Ajustes del gimnasio', setup)}</div>`;
}
const photoUrl = (path) => `/api/photo?u=${UID}&path=${encodeURIComponent(path)}`;
function viewNutri() {
  const n = now(); const d = n.date; const N = S.nutrition; const log = N.log?.[d] || [];
  let h = nutritionCard(d);
  h += `<button class="card hungry" data-a="hunger"><b>Tengo hambre</b><span class="sub">Qué comer ahora, según lo que llevas hoy</span></button>`;
  h += `<div class="section">Hoy <button class="btn sm tint" data-a="meal-add">${svgS(I.camera, 15)} Añadir</button></div><div class="list">`;
  h += log.length ? log.map(m => `<div class="meal"><div class="ph" ${m.photo ? `style="background-image:url('${photoUrl(m.photo)}')"` : ''}>${m.photo ? '' : svgS(I.fork, 22)}</div><div><div style="font-weight:600">${esc(m.meal || 'Comida')}</div><div class="sub ellipsis">${esc(m.text || '')}</div><div class="tiny">${m.protein ? m.protein + ' g proteína' : ''}${m.kcal ? ' · ' + m.kcal + ' kcal' : ''}${m.source === 'ia' ? ' · estimado' : ''}</div></div><button class="btn sm" data-a="meal-del" data-id="${m.id}">${icoK('x')}</button></div>`).join('') : '<div class="empty">Haz una foto o escribe lo que has comido.</div>';
  h += `</div><div class="section">Mi dieta <button class="btn sm tint" data-a="dmeal-new">Añadir comida</button></div><div class="list">`;
  h += (N.meals || []).length ? N.meals.map(m => `<div class="li"><span class="num" style="font-weight:700;min-width:48px">${m.time || ''}</span><div class="grow"><div style="font-weight:600">${esc(m.name)}</div><div class="sub">${esc(m.plan || '')}</div></div><button class="btn sm" data-a="dmeal-edit" data-id="${m.id}">Editar</button></div>`).join('') : '<div class="empty">Si sigues una dieta, añade cada comida con su hora y te la recordaré.</div>';
  h += `</div>`;
  h += `<div class="list">${N.dietPhoto ? `<img src="${photoUrl(N.dietPhoto)}" style="width:100%;max-height:340px;object-fit:cover">` : ''}<div class="li"><div class="grow">Foto de la dieta</div><button class="btn sm" data-a="diet-photo">${N.dietPhoto ? 'Cambiar' : 'Subir'}</button>${N.dietPhoto && SERVER.ai ? `<button class="btn sm tint" data-a="diet-ai">Leer con IA</button>` : ''}</div></div>`;
  h += dietsBlock();
  h += `<div class="section">Objetivos diarios</div><div class="list">${li('', '', 'Proteína (g)', bind('nutrition.targets.protein', 'number'), '')}${li('', '', 'Calorías (kcal)', bind('nutrition.targets.kcal', 'number'), '')}${li('', '', 'Agua (ml)', bind('nutrition.targets.water', 'number', 'step="250"'), '')}</div>
    <div class="tiny" style="padding:0 6px">${SERVER.ai ? 'Estimación con IA activada: al hacer una foto te propone calorías y macros.' : 'Para estimar calorías con IA desde la foto, añade ANTHROPIC_API_KEY en Vercel (mira Ajustes → Conexiones).'}</div>`;
  return h;
}
function viewSueno() {
  const w = SERVER.whoop; const n = now(); const p = plan(n.date);
  let h = whoopWidgets(p) + sleepDeep();
  const wg = (S.goals || []).filter(g => g.auto?.type === 'whoop');
  if (wg.length) h += `<div class="list">${wg.map(g => { const pr = E.goalProgress(S, g, n.date); return `<div class="goal"><div class="row"><div class="grow"><b>${esc(g.title)}</b><div class="sub">media ${g.auto.window || 7} días</div>${stateChip(pr)}</div>${gauge(pr, g, 100)}</div></div>`; }).join('')}</div>`;
  if (w?.strain != null) h += `<div class="card"><div class="row"><b>Esfuerzo de hoy</b><span class="right num" style="font-weight:700;font-size:22px">${Number(w.strain).toFixed(1).replace('.', ',')}</span></div></div>`;
  if (!w) h += `<div class="card empty">Conecta Whoop en Ajustes → Conexiones para ver recuperación y sueño.</div>`;
  if (E.mod(S, 'wake') && p.nextWake != null) h += `<div class="card"><div class="row"><div><div class="sub">Esta noche</div><div style="font-size:28px;font-weight:700" class="num">${E.fmt(p.bed)}</div></div><div class="right" style="text-align:right"><div class="sub">Mañana</div><div style="font-size:28px;font-weight:700" class="num">${E.fmt(p.nextWake)}</div></div></div></div>`;
  return h;
}

// ───────── AJUSTES ─────────
const openSet = new Set();
// Cada apartado de Ajustes es una fila que se abre: se ve la lista entera de un vistazo
function foldSections(h) {
  const P = h.split('<div class="section">'); const out = [P[0], '<div class="folds">']; P.slice(1).forEach((x) => { const e = x.indexOf('</div>'); const head = x.slice(0, e), rest = x.slice(e + 6); const title = head.replace(/<button[\s\S]*$/, '').replace(/<small[\s\S]*$/, '').trim(); const btn = (head.match(/<button[\s\S]*<\/button>/) || [''])[0];
    out.push(`<details class="fold" data-fold="${esc(title)}" ${openSet.has(title) ? 'open' : ''}><summary>${title}<span class="chev">›</span></summary><div class="foldin">${btn ? `<div class="btns" style="justify-content:flex-end;margin-bottom:8px">${btn}</div>` : ''}${rest}</div></details>`); }); return out.join('') + '</div>';
}
function viewAjustes() {
  ensureWidgets(); const base = location.origin; const A = S.appearance;
  let h = header('LifeOS ' + String(ED()).slice(2), 'Ajustes');
  h += `<button class="banner info" data-a="cfg">${svgS(I.flag, 22)}<div class="grow"><b>Pegar mi configuración</b><br>Un texto y queda todo puesto.</div><span class="muted">›</span></button>`;
  if (!S.setupDone) h += `<button class="banner info" data-go="setup">${svgS(I.flag, 22)}<div class="grow"><b>Preparar ${ED()}</b><br>Termina el asistente de inicio.</div><span class="muted">›</span></button>`;
  h += `<div class="section">Apariencia</div><div class="list"><div class="li"><div class="grow"><div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => `<button class="${(A.theme || 'auto') === k ? 'on' : ''}" data-a="theme" data-v="${k}">${l}</button>`).join('')}</div></div></div>
    <div class="li"><div class="grow"><div class="sub" style="margin-bottom:10px">Color de acento</div><div class="swatches">${Object.entries(E.ACCENTS).map(([k, c]) => `<button class="swatch ${A.accent === c ? 'on' : ''}" style="--c:${c}" title="${k}" data-a="accent" data-v="${c}"></button>`).join('')}</div></div></div></div>
    <div class="list" style="margin-top:12px"><div class="li"><div class="grow">Foto de fondo<div class="sub">${S.appearance.bg ? 'Tu foto, con tarjetas de cristal' : 'Un paisaje tuyo detrás de todo'}</div></div>${S.appearance.bg ? '<button class="btn sm" data-a="bg-clear">Quitar</button>' : ''}<button class="btn sm tint" data-a="bg-photo">${S.appearance.bg ? 'Cambiar' : 'Elegir'}</button></div></div>
    <div class="sub" style="margin:14px 6px 8px;font-weight:600">Estilos</div><div class="chips" style="margin-bottom:6px">${Object.keys(LOOKS).map(k => `<button class="chip" data-a="look" data-v="${k}"><span class="sw" style="--c:${LOOKS[k].accent}"></span>${k}</button>`).join('')}</div>
    <div class="list"><div class="li"><div class="grow">Tarjetas</div><div class="seg" style="width:190px">${[['solid', 'Sólidas'], ['glass', 'Cristal']].map(([k, l]) => `<button class="${(A.style || 'solid') === k ? 'on' : ''}" data-a="cstyle" data-v="${k}">${l}</button>`).join('')}</div></div></div>
    <div class="sub" style="margin:14px 6px 8px;font-weight:600">Widgets en Hoy</div><div class="list">${A.today.map((c, i) => `<div class="li"><div class="grow">${(WIDGETS[c.id]?.name || c.id)}</div><button class="btn sm" data-a="card-up" data-i="${i}" ${i === 0 ? 'disabled style="opacity:.3"' : ''}>${svgS(I.up, 14)}</button><button class="btn sm" data-a="card-down" data-i="${i}" ${i === A.today.length - 1 ? 'disabled style="opacity:.3"' : ''}>${svgS(I.down, 14)}</button><input class="toggle" type="checkbox" data-a="card-on" data-i="${i}" ${c.on ? 'checked' : ''}></div>`).join('')}</div>`;
  h += `<div class="section">Dispositivos</div><div class="list">${li(I.link, '#0A84FF', 'Usar en iPad o Mac<div class="sub">Mismos datos en todos tus dispositivos</div>', `<button class="btn sm tint" data-a="devices">Vincular</button>`)}</div>`;
  h += `<div class="section">Tú</div><div class="list">${li(I.person, '#8E8E93', 'Nombre', bind('profile.name'))}
</div>`;
  h += `<div class="section">Facciones <button class="btn sm tint" data-a="faction-new">Añadir</button></div><div class="list">${S.factions.length ? S.factions.map(f => `<div class="li"><span class="dot" style="--c:${f.color};width:12px;height:12px"></span><div class="grow">${esc(f.name)}${f.prio ? `<div class="sub">${f.prio === 'high' ? 'A tope' : 'Suave'}</div>` : ''}</div><button class="btn sm" data-a="faction-edit" data-id="${f.id}">Editar</button></div>`).join('') : '<div class="empty">Sin facciones.</div>'}</div>`;
  h += `<div class="section">Módulos</div><div class="list">${Object.entries(E.MODULES).map(([k, m]) => `<div class="li"><div class="grow"><div>${m.name}</div><div class="sub">${m.desc}</div>${S.modules[k]?.on ? `<select data-bind="modules.${k}.faction" style="text-align:left;max-width:100%;margin-top:6px;font-size:15px;color:var(--accent)">${factionOpts(S.modules[k].faction)}</select>` : ''}</div>${bind(`modules.${k}.on`, 'checkbox')}</div>`).join('')}</div>`;
  h += `<div class="section">Lugares <button class="btn sm tint" data-a="place-new">Añadir</button></div><div class="list">${(S.places || []).filter(p => !S.deleted?.[p.id]).map(p => `<button class="li" style="width:100%;text-align:left" data-a="place-edit" data-id="${p.id}"><div class="grow"><div>${esc(p.name)}</div><div class="sub">${p.go || 0} min ida · ${p.back ?? p.go ?? 0} min vuelta${p.address ? ' · ' + esc(p.address) : ''}</div></div><span class="chev">›</span></button>`).join('') || '<div class="li"><div class="grow sub">Tus sitios (universidad, gimnasio, voluntariado) con lo que tardas en ir y volver.</div></div>'}${li('', '', 'Las clases son en', `<select data-bind="profile.uniPlaceId">${placeOpts(S.profile?.uniPlaceId)}</select>`, '')}</div>`;
  h += `<div class="section">Calendario oficial</div><div class="list">${li('', '', 'Misa domingos y días de precepto<div class="sub">San Fernando, Alberto Alcocer 9</div>', bind('mass.on', 'checkbox'), '')}${li('', '', 'Festivos de Madrid 2027', bind('settings.official.on', 'checkbox', S.settings?.official?.on === false ? '' : 'checked'), '')}${li('', '', 'Locales de la ciudad (San Isidro, Almudena)', bind('settings.official.local', 'checkbox', S.settings?.official?.local === false ? '' : 'checked'), '')}${li('', '', 'Calendario de Comillas (vacaciones y exámenes)', bind('settings.official.uni', 'checkbox', S.settings?.official?.uni === false ? '' : 'checked'), '')}${li('', '', 'Santos y fechas señaladas', bind('settings.official.saints', 'checkbox', S.settings?.official?.saints === false ? '' : 'checked'), '')}</div><div class="tiny" style="margin:6px 4px 0">BOCM (Decreto 82/2026), Ayuntamiento de Madrid y calendario académico de Comillas 2026-27. Los festivos quitan las clases y el día pasa a modo libre.</div>`;
  h += `<div class="section">Planificación</div><div class="list">${li(I.flag, '#5E5CE6', 'Empieza el', bind('settings.startDate', 'date'))}${li('', '', 'Plan automático cada semana', bind('settings.autoWeek', 'checkbox'), '')}${li('', '', 'Solo lo básico hasta el<div class="sub">Sin gimnasio, estudio, comidas ni bloqueos. Vacío: todo activo</div>', bind('settings.softUntil', 'date'), '')}${li(I.week, '#5E5CE6', 'Planificar los domingos a las', bind('settings.planningAt', 'time'))}${li(I.week, '#5E5CE6', 'Modo examen (días antes)', bind('settings.examWindow', 'number', 'min="0" max="7"'))}</div>`;
  if (E.mod(S, 'study') || (S.schedule?.terms || []).length || (S.recurring || []).length) {
    h += `<div class="section">Horario <button class="btn sm tint" data-a="rec-new">Bloque fijo</button></div><div class="list">`;
    for (const t of S.schedule?.terms || []) h += `<button class="li" style="width:100%;text-align:left" data-a="term-edit" data-id="${esc(t.name)}"><div class="grow"><div>${esc(t.name)}</div><div class="sub">${E.prettyDate(t.from, { dow: false })} – ${E.prettyDate(t.to, { dow: false })} · ${t.blocks.length} clases</div></div><span class="chev">›</span></button>`;
    h += `<button class="li" style="width:100%;text-align:left" data-a="term-new"><div class="grow" style="color:var(--accent)">+ Nuevo cuatrimestre o curso</div></button>`;
    if (!(S.schedule?.terms || []).length) h += `<div class="li"><div class="grow">Horario ICADE 2º cuatrimestre</div><button class="btn sm tint" data-a="icade">Importar</button></div>`;
    for (const r of S.recurring || []) h += `<div class="li"><div class="grow"><div>${esc(r.title)}</div><div class="sub">${r.days.map(d => E.DOW_SHORT[d - 1]).join(' ')} · ${r.start}–${r.end}</div></div><button class="btn sm" data-a="rec-del" data-id="${r.id}">${icoK('x')}</button></div>`;
    h += `${li('', '', 'Trayecto a clase (min)', bind('profile.commuteMin', 'number'), '')}${li('', '', 'Enlace de tráfico', bind('profile.trafficUrl', 'url'), '')}</div>`;
  }
  if (E.mod(S, 'wake')) h += `<div class="section">Despertar y sueño</div><div class="list">${li('', '', 'Dormir lo que pida Whoop<div class="sub">Si no hay datos, las horas que pongas</div>', bind('profile.sleepAuto', 'checkbox'), '')}${li('', '', `Horario de sueño desde<div class="sub">${S.profile?.wake?.from ? '' : E.sleepFrom(S) ? 'Con las clases: ' + E.prettyDate(E.sleepFrom(S), { dow: false }) : 'Desde que empiezas'}</div>`, bind('profile.wake.from', 'date'), '')}${li('', '', 'Objetivo', bind('profile.wake.target', 'time'), '')}${li('', '', 'Rampa desde la hora', bind('profile.wake.startTime', 'time'), '')}${li('', '', 'Rampa desde el día', bind('profile.wake.startDate', 'date'), '')}${li('', '', 'Llegar el día', bind('profile.wake.reachBy', 'date'), '')}${li('', '', 'Fin de semana', bind('profile.weekendWake', 'time'), '')}${li('', '', 'Horas de sueño', bind('profile.sleepHours', 'number', 'step="0.25"'), '')}</div>`;
  if (E.mod(S, 'habits')) h += habitsList();
  if (E.mod(S, 'finance')) h += `<div class="section">Finanzas</div><div class="list">${li('', '', 'Objetivo de ahorro (€)', bind('finance.cushionTarget', 'number'), '')}${li('', '', 'Aportación semanal (€)', bind('finance.weeklyAmount', 'number'), '')}${li('', '', 'Nota (dónde)', bind('finance.weeklyNote'), '')}</div>`;
  h += `<div class="section">Avisos</div><div class="list">${li(I.bell, '#FF3B30', `Notificaciones en este ${devName()}<div class="sub" id="pushst">${standalone() || devName() === 'Mac' ? 'Comprobando…' : 'Ábrelo desde el icono de inicio para activarlas'}</div>`, `<button class="btn sm tint" data-a="push" id="pushbtn">Activar</button>`)}
    <div class="li"><div class="grow"><div class="seg">${['constante', 'moderada', 'clave'].map(k => `<button class="${S.settings.notify.intensity === k ? 'on' : ''}" data-a="intensity" data-v="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div></div></div>`;
  h += `<div class="section">Bloqueo</div><div class="list">${li(I.lock, '#FF3B30', 'Activado', bind('settings.lock.enabled', 'checkbox'))}${li('', '', 'Solo por mis hábitos críticos<div class="sub">Lo demás de esta lista no bloquea</div>', bind('settings.lock.onlyMine', 'checkbox'), '')}${S.settings.lock.onlyMine ? li('', '', 'Si a esta hora no están hechos', bind('settings.lock.mineAt', 'time'), '') + li('', '', 'También si no leo', bind('settings.lock.mine.read', 'checkbox'), '') + li('', '', 'También si no estudio', bind('settings.lock.mine.study', 'checkbox'), '') + li('', '', 'También si no hago el artículo', bind('settings.lock.mine.write', 'checkbox'), '') : ''}${li('', '', 'Si fallo un bloque crítico', bind('settings.lock.weekdayCritical', 'checkbox'), '')}${li('', '', 'Si vence un hito que bloquea', bind('settings.lock.milestones', 'checkbox'), '')}${li('', '', 'Margen tras el bloque (min)', bind('settings.lock.graceMin', 'number'), '')}${li('', '', 'Mínimo semanal (%)', bind('settings.lock.weeklyMin', 'number'), '')}${li('', '', 'Aperturas al día', bind('settings.lock.opensLimit', 'number'), '')}${li('', '', 'Minutos de pantalla al día (0 = sin límite)', bind('settings.lock.usageLimit', 'number'), '')}${li('', '', 'Cuando sales, hora de volver', bind('settings.party.back', 'time'), '')}${li('', '', 'Modo dormir: bloquear redes antes de acostarte', bind('settings.lock.night', 'checkbox'), '')}${li('', '', 'Minutos antes de dormir', bind('settings.lock.nightMin', 'number', 'placeholder="60"'), '')}${li('', '', 'Pausa consciente antes de abrir redes', bind('settings.lock.pause', 'checkbox'), '')}${li('', '', 'Tras la pausa, no preguntar en (min)', bind('settings.lock.passMin', 'number', 'placeholder="10"'), '')}${li('', '', 'Bloquear redes con el enfoque en marcha', `<input class="toggle" type="checkbox" data-bind="settings.lock.focusTimerLock" ${S.settings.lock.focusTimerLock !== false ? 'checked' : ''}>`, '')}${li('', '', 'Bloquear redes en bloques de estudio y críticos', bind('settings.lock.focusLock', 'checkbox'), '')}${li('', '', 'Domingo sin planificar, desde', bind('settings.lock.sundayAt', 'time'), '')}${li('', '', 'Una excusa desbloquea (min)', bind('settings.lock.excuseMinutes', 'number'), '')}</div>`;
  const lockUrl = `${base}/api/lock?u=${UID}&app=`; const vu = `${base}/api/voice?u=${UID}&cmd=`;
  const copyRow = (label, v) => `<label class="lab">${label}</label><div class="row"><input class="field" readonly value="${esc(v)}"><button class="btn sm" data-a="copy" data-v="${esc(v)}">Copiar</button></div>`;
  const hc = shortcutHealth(); const okN = hc.filter(x => x.t).length;
  h += `<div class="section">Atajos y Siri</div><div class="list"><button class="li ic" style="width:100%;text-align:left" data-go="atajos"><div class="ico" style="--c:#FF375F">${I.bolt}</div><div class="grow">Configurar y comprobar<div class="sub">${okN ? `${okN} de ${hc.length} funcionando` : 'Bloqueo, pausa, tiempo de uso y Siri'}</div></div><span class="chev">›</span></button></div>`;
  const byArea = {}; for (const C of CONNS) (byArea[C.area] ??= []).push(C);
  h += `<div class="section">Conexiones <small>${CONNS.filter(C => connStatus(C.p)).length + (SERVER.whoop?.updatedAt ? 1 : 0)} conectadas</small></div><div class="list">${li(I.heart, '#30D158', `Whoop<div class="sub">${SERVER.whoop?.updatedAt ? 'Recuperación, sueño y entrenos · ' + ago(SERVER.whoop.updatedAt) : 'Recuperación, sueño y entrenos'}</div>`, `<a class="btn sm" href="/api/whoop/login?u=${UID}">${SERVER.whoop?.updatedAt ? 'Reconectar' : 'Conectar'}</a>`)}
    ${CONNS.map(C => { const st = connStatus(C.p); return `<div class="li tap" data-a="conn" data-id="${C.p}"><span class="ico" style="--c:${C.c}">${svgS(I[C.icon], 16)}</span><div class="grow">${E.SOURCES[C.p]} <span class="tiny">· ${C.area}</span><div class="sub ellipsis" ${st?.bad ? 'style="color:var(--red)"' : ''}>${st ? esc(st.t) : esc(C.what)}</div></div><span class="btn sm">${st ? (st.bad ? 'Revisar' : 'Ver') : 'Conectar'}</span></div>`; }).join('')}
    ${li(I.cal, '#FF3B30', 'Calendario (.ics)', bind('calendar.icsUrl', 'url', 'placeholder="webcal://…"'))}<div class="li"><div class="grow sub">${(S.calendar?.events || []).length} eventos importados</div><button class="btn sm" data-a="ics">Importar</button></div>
    ${li(I.spark, '#BF5AF2', `IA para fotos de comida<div class="sub">${SERVER.ai ? 'Activada' : 'Añade ANTHROPIC_API_KEY en Vercel y vuelve a publicar'}</div>`, '')}</div>`;
  h += `<div class="section">Datos</div><div class="list">${li(I.data, '#8E8E93', `Tu ID<div class="sub" style="font-family:ui-monospace,monospace">${UID}</div>`, `<button class="btn sm" data-a="copy" data-v="${UID}">Copiar</button>`)}
    ${li(I.link, '#8E8E93', 'Vincular otro dispositivo', `<button class="btn sm" data-a="link">Usar ID</button>`)}${li(I.data, '#8E8E93', 'Exportar copia', `<button class="btn sm" data-a="export">Exportar</button>`)}${li(I.data, '#8E8E93', 'Importar copia', `<button class="btn sm" data-a="import">Importar</button>`)}${li(I.data, '#34C759', 'Copias automáticas<div class="sub">Una al día en tu servidor, 60 días. Las actualizaciones de la app no tocan tus datos.</div>', `<button class="btn sm" data-a="backups">Ver</button>`)}
    ${li(I.flag, '#5E5CE6', 'Asistente de inicio', `<button class="btn sm" data-a="setup-open">Abrir</button>`)}${li(I.spark, '#5E5CE6', `Nueva edición<div class="sub">Cerrar LifeOS ${String(ED()).slice(2)} y empezar ${String(ED() + 1).slice(2)}</div>`, `<button class="btn sm" data-a="edition">Empezar</button>`)}
    ${li(I.data, '#FF3B30', 'Empezar de cero', `<button class="btn sm danger" data-a="reset">Borrar</button>`)}</div>
    <div class="tiny center" style="margin-top:18px">LifeOS ${String(ED()).slice(2)} · tuyo, en tu servidor · ${!pulled ? 'conectando…' : SERVER.online ? 'sincronizado' : 'sin conexión'}</div>`;
  return foldSections(h);
}
function habitsList() {
  return `<div class="section">Hábitos <button class="btn sm tint" data-a="habit-new">Añadir</button></div><div class="list">${(S.habits || []).length ? S.habits.map(x => `<div class="li"><span class="dot" style="--c:${fc(x.faction)}"></span><div class="grow"><div>${esc(x.title)}${x.private ? '<span class="tag b">Privado</span>' : ''}${x.critical ? '<span class="tag">Crítico</span>' : ''}${x.always ? '<span class="tag b">Siempre</span>' : ''}</div><div class="sub">${x.check ? 'Comprobación al cierre' : `${x.minutes || 15} min${x.when === 'night' ? ' · antes de dormir' : ''}`}${x.days ? ' · ' + x.days.map(d => E.DOW_SHORT[d - 1]).join(' ') : ''}</div></div><button class="btn sm" data-a="habit-edit" data-id="${x.id}">Editar</button><button class="btn sm" data-a="habit-del" data-id="${x.id}">${icoK('x')}</button></div>`).join('') : '<div class="empty">Sin hábitos.</div>'}</div>`;
}

// ───────── ASISTENTE «PREPARAR» ─────────
const STEPS = ['hola', 'tu', 'facciones', 'modulos', 'horario', 'despertar', 'objetivos', 'habitos', 'entreno', 'nutricion', 'avisos', 'listo'];
function stepOn(id) { return !({ despertar: 'wake', habitos: 'habits', entreno: 'training', nutricion: 'nutrition' }[id]) || E.mod(S, { despertar: 'wake', habitos: 'habits', entreno: 'training', nutricion: 'nutrition' }[id]); }
function viewSetup() { ensureStart();
  const i = Math.min(S.setupStep || 0, STEPS.length - 1); const id = STEPS[i]; const vis = STEPS.filter(stepOn); const vi = vis.indexOf(id);
  let h = `<div class="wiz">${i ? `<div class="row"><button class="btn sm" data-a="wz-exit">Guardar y salir</button></div>` : ''}<div class="progress">${vis.map((_, k) => `<i class="${k <= vi ? 'on' : ''}"></i>`).join('')}</div><div class="fade-in">`;
  const nav = (next = 'Seguir') => `<div class="wizbar">${i ? '<button class="btn" data-a="wz-back">Atrás</button>' : ''}<button class="btn primary grow" data-a="wz-next">${next}</button></div>`;
  if (id === 'hola') h += `<div style="margin-top:12vh"><div class="logo">LifeOS <span>${String(ED()).slice(2)}</span></div><h1 style="margin-top:22px">Prepara tu ${ED()}</h1><p class="lead">Empezamos en blanco. Tú decides tus facciones, tus objetivos y qué quieres que la app siga. Nada viene puesto.<br><br>El plan arranca el domingo que elijas, preguntándote cómo se presenta la semana.</p></div>` + nav('Empezar');
  if (id === 'tu') h += `<h1>Sobre ti</h1><p class="lead">Lo básico y cómo quieres verla.</p>
    <label class="lab">Nombre</label><input class="field" data-bind="profile.name" value="${esc(S.profile.name)}">
    <label class="lab">Apariencia</label><div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => `<button class="${S.appearance.theme === k ? 'on' : ''}" data-a="theme" data-v="${k}">${l}</button>`).join('')}</div>
    <label class="lab">Color</label><div class="swatches">${Object.entries(E.ACCENTS).map(([k, c]) => `<button class="swatch ${S.appearance.accent === c ? 'on' : ''}" style="--c:${c}" data-a="accent" data-v="${c}"></button>`).join('')}</div>` + nav();
  if (id === 'facciones') h += `<h1>Tus facciones</h1><p class="lead">Las áreas de tu vida que quieres seguir. Toca para añadir, o crea las tuyas.</p>
    <div class="btns">${FACTION_IDEAS.map(x => { const on = S.factions.some(f => f.name === x); return `<button class="chip ${on ? 'on' : ''}" data-a="fac-toggle" data-v="${esc(x)}">${esc(x)}</button>`; }).join('')}</div>
    <div class="list" style="margin-top:18px">${S.factions.map(f => `<div class="li"><span class="dot" style="--c:${f.color};width:12px;height:12px"></span><div class="grow">${esc(f.name)}</div><button class="btn sm" data-a="faction-edit" data-id="${f.id}">Editar</button></div>`).join('') || '<div class="empty">Ninguna todavía.</div>'}</div>
    <button class="btn tint" data-a="faction-new">+ Crear otra</button>` + nav();
  if (id === 'modulos') h += `<h1>¿Qué quieres que siga?</h1><p class="lead">Activa solo lo que vayas a usar. Cada módulo cuenta para la facción que elijas.</p>
    <div class="list">${Object.entries(E.MODULES).map(([k, m]) => `<div class="li"><div class="grow"><div style="font-weight:600">${m.name}</div><div class="sub">${m.desc}</div>${S.modules[k]?.on && S.factions.length ? `<select data-bind="modules.${k}.faction" style="text-align:left;max-width:100%;margin-top:6px;font-size:15px;color:var(--accent)">${factionOpts(S.modules[k].faction, 'Elegir facción')}</select>` : ''}</div>${bind(`modules.${k}.on`, 'checkbox')}</div>`).join('')}</div>` + nav();
  if (id === 'horario') h += `<h1>Horario fijo</h1><p class="lead">Lo que se repite cada semana: clases, trabajo, actividades.</p>
    <div class="list">${(S.schedule.terms || []).map(t => `<div class="li"><div class="grow"><div>${esc(t.name)}</div><div class="sub">${t.blocks.length} clases · desde el ${E.prettyDate(t.from, { dow: false })}</div></div><button class="btn sm" data-a="term-del" data-id="${esc(t.name)}">${icoK('x')}</button></div>`).join('')}
      ${!(S.schedule.terms || []).length ? `<div class="li"><div class="grow"><div>Tu horario ICADE (2º cuatrimestre)</div><div class="sub">El de la captura que me pasaste</div></div><button class="btn sm tint" data-a="icade">Importar</button></div>` : ''}
      ${(S.recurring || []).map(r => `<div class="li"><div class="grow"><div>${esc(r.title)}</div><div class="sub">${r.days.map(d => E.DOW_SHORT[d - 1]).join(' ')} · ${r.start}–${r.end}</div></div><button class="btn sm" data-a="rec-del" data-id="${r.id}">${icoK('x')}</button></div>`).join('')}
      ${!(S.recurring || []).some(r => r.title === VOLUNTARIADO.title) ? `<div class="li"><div class="grow"><div>Voluntariado jueves 11:00</div></div><button class="btn sm tint" data-a="volun">Añadir</button></div>` : ''}</div>
    <button class="btn tint" data-a="rec-new">+ Otro bloque fijo</button>
    <label class="lab">Minutos de trayecto a clase</label><input class="field" type="number" data-bind="profile.commuteMin" value="${S.profile.commuteMin}">` + nav();
  if (id === 'despertar') h += `<h1>Despertar</h1><p class="lead">A qué hora quieres despertarte y cómo llegar poco a poco.</p>
    <div class="grid2"><div><label class="lab">Ahora me despierto a las</label><input class="field" type="time" data-bind="profile.wake.startTime" value="${S.profile.wake.startTime || ''}"></div><div><label class="lab">Quiero despertarme a las</label><input class="field" type="time" data-bind="profile.wake.target" value="${S.profile.wake.target || ''}"></div></div>
    <div class="grid2"><div><label class="lab">Empezar a adelantar el</label><input class="field" type="date" data-bind="profile.wake.startDate" value="${S.profile.wake.startDate || ''}"></div><div><label class="lab">Conseguirlo el</label><input class="field" type="date" data-bind="profile.wake.reachBy" value="${S.profile.wake.reachBy || ''}"></div></div>
    <div class="grid2"><div><label class="lab">Fin de semana</label><input class="field" type="time" data-bind="profile.weekendWake" value="${S.profile.weekendWake || ''}"></div><div><label class="lab">Horas de sueño</label><input class="field" type="number" step="0.25" data-bind="profile.sleepHours" value="${S.profile.sleepHours}"></div></div>` + nav();
  if (id === 'objetivos') h += `<h1>Tus objetivos ${ED()}</h1><p class="lead">Escríbelos tú. Puedes ponerles número, fecha y hitos, y si quieres que se sigan solos (por ejemplo, días con un hábito).</p>
    <div class="list">${(S.goals || []).map(g => `<div class="li"><span class="dot" style="--c:${fc(g.faction)}"></span><div class="grow"><div style="font-weight:600">${esc(g.title)}</div><div class="sub">${g.target} ${esc(g.unit || '')}${g.deadline ? ' · ' + E.prettyDate(g.deadline, { dow: false }) : ''}</div></div><button class="btn sm" data-a="goal-edit" data-id="${g.id}">Editar</button></div>`).join('') || '<div class="empty">Ninguno todavía.</div>'}</div>
    <button class="btn tint" data-a="goal-new">+ Añadir objetivo</button>` + nav();
  if (id === 'habitos') h += `<h1>Hábitos</h1><p class="lead">Lo que quieres hacer a diario o ciertos días. Los críticos bloquean el móvil si no los haces.</p>${habitsList()}` + nav();
  if (id === 'entreno') h += `<h1>Entreno</h1><p class="lead">Crea tus rutinas (o copia una plantilla) y asígnalas a cada día. Luego registrarás series y pesos.</p>${viewEntreno().split('<div class="section">Mejores marcas')[0].split('<div class="section">Historial')[0].replace(/<div class="card">[\s\S]*?Registrar sesión<\/button><\/div><\/div>/, '')}` + nav();
  if (id === 'nutricion') h += `<h1>Nutrición</h1><p class="lead">Objetivos diarios y, si sigues una dieta, tus comidas con hora. Te las recordaré.</p>
    <div class="list">${li('', '', 'Proteína (g)', bind('nutrition.targets.protein', 'number'), '')}${li('', '', 'Calorías (kcal)', bind('nutrition.targets.kcal', 'number'), '')}${li('', '', 'Agua (ml)', bind('nutrition.targets.water', 'number', 'step="250"'), '')}</div>
    <div class="list">${(S.nutrition.meals || []).map(m => `<div class="li"><span class="num" style="font-weight:700">${m.time || ''}</span><div class="grow"><div>${esc(m.name)}</div><div class="sub">${esc(m.plan || '')}</div></div><button class="btn sm" data-a="dmeal-edit" data-id="${m.id}">Editar</button></div>`).join('') || '<div class="empty">Sin comidas fijas.</div>'}</div>
    <button class="btn tint" data-a="dmeal-new">+ Añadir comida</button>` + nav();
  if (id === 'avisos') h += `<h1>Avisos y bloqueo</h1><p class="lead">Cuánto quieres que insista y cuándo empieza todo.</p>
    <label class="lab">Intensidad de los avisos</label><div class="seg">${['constante', 'moderada', 'clave'].map(k => `<button class="${S.settings.notify.intensity === k ? 'on' : ''}" data-a="intensity" data-v="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
    <div class="list" style="margin-top:16px">${li('', '', 'Bloquear el móvil si no cumplo', bind('settings.lock.enabled', 'checkbox'), '')}${li('', '', 'Planificar los domingos a las', bind('settings.planningAt', 'time'), '')}${li('', '', 'Empieza el', bind('settings.startDate', 'date'), '')}</div>
    <div class="tiny">El primer día te preguntaré cómo se presenta la semana. Hasta entonces, nada de avisos.</div>` + nav();
  if (id === 'listo') h += `<div style="margin-top:10vh"><h1>Listo</h1><p class="lead">${S.settings.startDate ? `LifeOS empieza el ${E.prettyDate(S.settings.startDate)}.` : ''} Ese día te preguntaré cómo se presenta la semana.<br><br>Todo se puede cambiar en Ajustes y en ${ED()}.</p>
    <div class="list">${li(I.bell, '#FF3B30', 'Notificaciones', `<button class="btn sm tint" data-a="push">Activar</button>`)}</div></div>` + `<div class="wizbar"><button class="btn" data-a="wz-back">Atrás</button><button class="btn primary grow" data-a="wz-finish">Terminar</button></div>`;
  return h + '</div></div>';
}

// ───────── BLOQUEO Y CIERRE ─────────
function viewLock() {
  const n = now(); const st = E.lockStatus(S, n, ctx()); const rn = realNow();
  let h = `<div class="lockscreen"><div class="lockicon" style="${st.locked ? '' : 'background:color-mix(in srgb,var(--green) 15%,transparent);color:var(--green)'}">${I.lock}</div>
    <div class="clock">${E.fmt(rn.min)}</div><div class="center" style="font-size:19px;font-weight:600;margin-bottom:26px">${st.locked ? 'Bloqueado hasta que cumplas' : 'Desbloqueado'}</div>`;
  if (!st.locked) h += `<div class="card center"><div style="font-size:17px">Todo en orden.</div><div class="btns" style="justify-content:center;margin-top:14px"><button class="btn primary" data-go="hoy">Ir a Hoy</button></div></div>`;
  for (const r of st.reasons) {
    h += `<div class="card"><div style="font-weight:600;font-size:17px">${esc(r.title)}</div>${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ''}<div class="btns" style="margin-top:12px">`;
    if (r.blockId) h += `<button class="btn primary sm" data-a="done" data-id="${r.blockId}" data-d="${n.date}">Ya lo he hecho</button>`;
    if (r.msId) h += `<button class="btn primary sm" data-a="ms-toggle" data-id="${r.msId}">Hito cumplido</button>`;
    if (r.action) h += `<a class="btn primary sm" href="${r.action}">Hacerlo ahora</a>`;
    if (r.excusable) h += `<button class="btn sm" data-a="excuse" data-k="${esc(r.key)}" data-temp="${r.temp ? 1 : 0}" data-ms="${r.msId || ''}" data-block="${r.blockId || ''}">Justificar</button>`;
    h += `</div></div>`;
  }
  if (st.locked) h += `<button class="btn tint block" style="margin-top:6px" data-go="justify">${svgS(I.mic, 18)} Justificar hablando</button>`;
  return h + `<div class="tiny center" style="margin-top:auto;padding-top:20px">Las excusas quedan registradas y aparecen en el balance del domingo.</div></div>`;
}
function viewClose() {
  const n = now(); const d = n.date; const p = plan(d);
  const pending = p.blocks.filter(b => b.checkable && !E.isDoneLike(b.status) && b.start <= n.min && !['close', 'plan'].includes(b.kind));
  const checks = E.mod(S, 'habits') ? (S.habits || []).filter(h => h.check) : [];
  let h = header(E.prettyDate(d), 'Cierre del día');
  h += daySummary(p);
  const L0 = S.log?.[d] || {}; const MO = ['Mal', 'Regular', 'Normal', 'Bien', 'Genial'], EN = ['Sin pilas', 'Baja', 'Normal', 'Alta', 'A tope'];
  h += `<div class="section">¿Cómo ha ido?</div><div class="card"><div class="sub">Ánimo</div><div class="moods big">${MO.map((m, i) => `<button class="${L0.mood === i + 1 ? 'on' : ''}" data-a="close-mood" data-v="${i + 1}" aria-label="${m}"><i style="--k:${i}"></i><span>${m}</span></button>`).join('')}</div><div class="sub" style="margin-top:12px">Energía</div><div class="moods big">${EN.map((m, i) => `<button class="${L0.energy === i + 1 ? 'on' : ''}" data-a="close-energy" data-v="${i + 1}" aria-label="${m}"><i class="en" style="--k:${i}"></i><span>${m}</span></button>`).join('')}</div></div>
  <div class="section">Pendiente</div><div class="timeline">${pending.length ? pending.map(b => itemRow(b, d, n.min)).join('') : '<div class="empty">Todo marcado.</div>'}</div>`;
  if (checks.length) h += `<div class="section">Comprobaciones</div><div class="list">${checks.map(c => { const on = S.log?.[d]?.blocks?.['check:' + c.id]?.status === 'done'; return `<div class="li"><div class="grow">${esc(c.title)}</div><button class="check ${on ? 'on' : ''}" style="--c:${fc(c.faction)}" data-a="check" data-id="${c.id}">${on ? I.check.replace('currentColor', '#fff') : ''}</button></div>`; }).join('')}</div>`;
  h += `<div style="margin-top:18px"><button class="btn tint block" data-a="ev-new">Añadir algo</button></div>`;
  const tp = plan(E.addDays(d, 1));
  if (!tp.paused && !tp.unplanned) h += `<div class="section">Mañana</div><div class="card"><div class="row"><b>${tp.wake != null ? 'Despertar ' + E.fmt(tp.wake) : E.prettyDate(tp.date)}</b><span class="right sub">${E.MODES[tp.mode] || ''}</span></div><div class="sub" style="margin-top:6px">${tp.blocks.filter(b => b.critical).map(b => esc(b.title)).join(' · ')}</div></div>`;
  h += `<div class="btns" style="margin-top:14px"><button class="btn ${p.party ? 'tint' : ''}" data-a="party" data-d="${d}">${svgS(I.moon, 15)} ${p.party ? 'Salgo esta noche' : 'Salgo esta noche'}</button></div>
    <div style="margin-top:16px"><button class="btn primary block" data-a="close-done">Cerrar el día</button></div>`;
  return h;
}


// ───────── PANEL (Hoy, de un vistazo) ─────────
function tile(label, value, sub, opts = {}) {
  return `<button class="widget tile" ${opts.go ? `data-go="${opts.go}"` : ''} style="text-align:left;${opts.c ? `--c:${opts.c}` : ''}"><div class="k">${opts.icon ? svgS(opts.icon, 14) : ''}${esc(label)}</div><div><div class="v" style="${opts.c ? 'color:var(--c);' : ''}font-size:${opts.small ? 22 : 30}px;line-height:1.1">${value}</div>${sub ? `<div class="sub ellipsis">${sub}</div>` : ''}</div></button>`;
}
function panelCard(p, n) {
  const pr = E.dayProgress(S, p); const { cur, next } = E.currentBlock(p, n.min); const W = E.weekOf(S, n.date);
  const comp = E.weekCompliance(S, n.date, ctx()); const streak = E.streakDays(S, n.date);
  const exam = (S.tasks || []).filter(t => !t.done && ['examen', 'parcial'].includes(t.type) && t.date >= n.date).sort((a, b) => a.date.localeCompare(b.date))[0];
  const w = SERVER.whoop; const rec = p.recovery || w?.recovery;
  let h = `<div class="card hero"><div class="ringstack" style="width:96px;height:96px"><svg width="96" height="96">${ring(pr.pct, 'var(--accent)', 96, 11)}</svg><div class="pct"><div><b>${pr.pct}%</b></div></div></div>
    <div class="grow"><div style="font-size:19px;font-weight:700">${pr.done} de ${pr.total} hechos</div><div class="sub">${E.MODES[p.mode] || ''}${cur ? ` · ahora ${esc(cur.title)}` : next ? ` · luego ${esc(next.title)} a las ${E.fmt(next.start)}` : ''}</div>
    ${W?.focus ? `<div class="sub" style="margin-top:6px">${svgS(I.flag, 12)} ${esc(W.focus)}</div>` : ''}</div></div><div class="widgets">`;
  h += tile('Semana', comp.total ? comp.pct + '%' : '—', comp.total ? `${comp.done}/${comp.total} bloques` : 'empieza hoy', { go: 'semana', icon: I.week });
  h += tile('Racha', `${streak}<small> d</small>`, 'días ≥ 80 %', { icon: I.bolt });
  if (rec) h += tile('Recuperación', `${rec.score}<small>%</small>`, `sueño ${String(p.sleep?.hours || w?.sleep?.hours || '–').replace('.', ',')} h`, { c: rec.score >= 67 ? 'var(--green)' : rec.score >= 34 ? 'var(--yellow)' : 'var(--red)', icon: I.heart, go: 'salud' });
  if (exam) { const left = E.diffDays(exam.date, n.date); h += tile(exam.type === 'parcial' ? 'Parcial' : 'Examen', left === 0 ? 'Hoy' : `${left}<small> d</small>`, esc(exam.subject || exam.title), { c: left <= 3 ? 'var(--red)' : undefined, icon: I.cal, go: 'semana' }); }
  if (E.mod(S, 'nutrition')) { const nl = S.nutrition.log?.[n.date] || []; const prot = nl.reduce((t, x) => t + (Number(x.protein) || 0), 0); h += tile('Proteína', `${prot}<small> g</small>`, S.nutrition.targets?.protein ? `de ${S.nutrition.targets.protein} g` : `${nl.length} comidas`, { icon: I.fork, go: 'salud' }); }
  const goal = (S.goals || [])[0]; if (goal) { const gp = E.goalProgress(S, goal, n.date); h += tile('Objetivo', `${gp.pct}%`, esc(goal.title), { icon: I.year, go: 'ano', c: fc(goal.faction) }); }
  return h + '</div>';
}
function overdueBanner(p, n) { if (E.softOn(S, now().date)) return '';
  const missed = p.blocks.filter(b => b.checkable && !E.isDoneLike(b.status) && b.end <= n.min && b.kind !== 'remind' && b.kind !== 'plan' && b.kind !== 'close');
  if (!missed.length) return '';
  return `<div class="banner info" style="justify-content:space-between">${svgS(I.today, 22)}<div class="grow"><b>${missed.length === 1 ? '1 bloque' : missed.length + ' bloques'} sin hacer</b><br>${esc(missed.map(b => b.title).slice(0, 2).join(', '))}${missed.length > 2 ? '…' : ''}</div><button class="btn sm primary" data-a="reflow">Reajustar</button></div>`;
}

// ───────── RESUMEN DE LA MAÑANA ─────────
function viewBrief() {
  const n = now(); const p = plan(n.date); const w = SERVER.whoop; const rec = p.recovery || w?.recovery; const sl = p.sleep || w?.sleep; const W = E.weekOf(S, n.date);
  S.lastBrief = n.date; localStorage.setItem(LS, JSON.stringify(S));
  const crit = p.blocks.filter(b => b.critical && b.kind !== 'plan');
  const exams = (S.tasks || []).filter(t => !t.done && t.date >= n.date && E.diffDays(t.date, n.date) <= 7).sort((a, b) => a.date.localeCompare(b.date));
  const k = skyColors(n.date, n.min);
  let h = `<div class="wiz"><section class="sky bsky ${k.night ? 'isnight' : ''}">${k.night ? '<div class="stars"></div>' : ''}<div class="skytop"><div><b>${E.prettyDate(n.date).replace(/^./, x => x.toUpperCase())}</b></div><button class="sbtn sm" data-go="hoy">Cerrar</button></div>
    <h1>${greet(n.min % 1440)}${first() ? ', ' + esc(first()) : ''}</h1><p class="ld">${p.unplanned ? 'Esta semana aún no está planificada.' : E.healthAdds(S, p).length ? E.healthAdds(S, p).map(x => esc(x.t)).join('. ') + '.' : (t => t === 1 ? 'Una cosa por delante.' : `${t} cosas por delante.`)(E.dayProgress(S, p).total)}</p>
    ${rec || sl ? `<div class="bstat">${rec ? `<div><b class="num">${rec.score}<small> %</small></b><span>recuperación${rec.score < 34 ? ', hoy suave' : ''}</span></div>` : ''}${sl ? `<div><b class="num">${String(sl.hours).replace('.', ',')}<small> h</small></b><span>dormidas</span></div>` : ''}</div>` : ''}
    <div class="rise ${k.sun || n.min > 300 ? 'sun' : 'moon'}"></div></section><div class="ground">`;
  if (W?.focus) h += `<div class="card"><div class="kicker">${svgS(I.flag, 14)} Foco de la semana</div><div style="font-size:19px;font-weight:600;margin-top:6px">${esc(W.focus)}</div></div>`;
  if (crit.length) h += `<div class="section">Lo que no se negocia</div><div class="list">${crit.map(b => `<div class="li"><span class="num" style="font-weight:700;min-width:52px">${E.fmt(b.start)}</span><span class="dot" style="--c:${fc(b.faction)}"></span><div class="grow">${esc(b.title)}</div></div>`).join('')}</div>`;
  if (exams.length) h += `<div class="section">Esta semana</div><div class="list">${exams.map(t => `<div class="li"><div class="grow"><b>${esc(t.subject || t.title)}</b> <span class="tag">${t.type}</span></div><span class="val">${t.date === n.date ? 'hoy' : E.prettyDate(t.date)}</span></div>`).join('')}</div>`;
  { const C = p.blocks.filter(b => b.checkable && !['plan', 'close', 'wake'].includes(b.kind) && !E.isDoneLike(b.status)).sort((x, y) => (y.critical ? 60 : 0) + (y.end - y.start) - ((x.critical ? 60 : 0) + (x.end - x.start))).slice(0, 4);
    if (C.length) h += `<div class="section">Si solo haces una cosa hoy</div><div class="chips" style="flex-wrap:wrap">${C.map(b => `<button class="chip ${b.highlight ? 'on' : ''}" data-a="hl" data-id="${esc(b.id)}" data-d="${n.date}">${esc(b.title)}</button>`).join('')}</div>`; }
  const wake = p.blocks.find(b => b.id === 'wake' && !E.isDoneLike(b.status));
  h += `</div><div class="wizbar"><button class="btn primary grow" data-a="brief-go">${wake ? 'Estoy en pie, empezar' : 'Empezar el día'}</button></div></div>`;
  return h;
}
function daySummary(p) {
  const pr = E.dayProgress(S, p); if (!pr.total) return '';
  return `<div class="card rings"><div class="ringstack">${rings(pr.by)}</div><div><div style="font-size:19px;font-weight:700">${pr.done} de ${pr.total}. ${pr.pct >= 85 ? 'Día redondo' : pr.pct >= 60 ? 'Buen día' : pr.pct >= 40 ? 'Día a medias' : 'Día flojo'}</div><div class="sub" style="margin-top:4px">${Object.keys(pr.by).filter(k => pr.by[k].total).map(k => `${k === '_' ? 'General' : esc(fn(k))} ${pr.by[k].done}/${pr.by[k].total}`).join(' · ')}</div></div></div>`;
}

// ───────── EVOLUCIÓN ─────────
let semTab = 'mes', calM = null, calD = null;
function barChart(items, opts = {}) {
  const W = 320, H = opts.h || 120, pad = 18, n = items.length; if (!n) return '';
  const max = opts.max || Math.max(1, ...items.map(i => i.v || 0)); const bw = Math.max(4, (W - 8) / n - 4);
  let g = `<line x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}" stroke="var(--sep)"/>`;
  if (opts.target) { const ty = H - pad - (opts.target / max) * (H - pad - 8); g += `<line x1="0" x2="${W}" y1="${ty}" y2="${ty}" stroke="var(--label3)" stroke-dasharray="3 4"/><text x="${W}" y="${ty - 4}" text-anchor="end" font-size="10" fill="var(--label2)">objetivo ${opts.target}</text>`; }
  items.forEach((it, i) => { const x = 4 + i * (bw + 4); const hgt = it.v == null ? 0 : Math.max(2, (it.v / max) * (H - pad - 8)); const y = H - pad - hgt;
    g += `<g><title>${esc(it.label)}: ${it.v == null ? 'sin datos' : it.v + (opts.unit || '')}</title><rect x="${x - 2}" y="0" width="${bw + 4}" height="${H}" fill="transparent"/>${it.v == null ? `<rect x="${x}" y="${H - pad - 3}" width="${bw}" height="3" rx="1.5" fill="var(--fill2)"/>` : `<path d="M${x},${H - pad} v-${hgt - Math.min(4, hgt / 2)} q0,-${Math.min(4, hgt / 2)} ${Math.min(4, bw / 2)},-${Math.min(4, hgt / 2)} h${bw - 2 * Math.min(4, bw / 2)} q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, hgt / 2)} v${hgt - Math.min(4, hgt / 2)} z" fill="${it.c || 'var(--accent)'}"/>`}</g>`;
    if (opts.labels && (n <= 14 || i % Math.ceil(n / 8) === 0)) g += `<text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="10" fill="var(--label2)">${esc(it.short ?? it.label)}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;overflow:visible" role="img" aria-label="${esc(opts.aria || '')}">${g}</svg>`;
}
function lineChart(pts, opts = {}) {
  const W = 320, H = opts.h || 110, pad = 16; const vals = pts.filter(p => p.v != null); if (vals.length < 2) return `<div class="sub" style="padding:10px 0">Aún no hay datos suficientes.</div>`;
  const lo = opts.min ?? Math.min(...vals.map(p => p.v)), hi = opts.max ?? Math.max(...vals.map(p => p.v)); const sx = (i) => 6 + i * (W - 12) / Math.max(1, pts.length - 1); const sy = (v) => H - pad - ((v - lo) / Math.max(1e-6, hi - lo)) * (H - pad - 10);
  let d = '', g = `<line x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}" stroke="var(--sep)"/>`;
  pts.forEach((p, i) => { if (p.v == null) return; d += (d ? 'L' : 'M') + sx(i).toFixed(1) + ',' + sy(p.v).toFixed(1); });
  g += `<path d="${d}" fill="none" stroke="${opts.c || 'var(--accent)'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  pts.forEach((p, i) => { if (p.v != null) g += `<g><title>${esc(p.label)}: ${String(p.v).replace('.', ',')}${opts.unit || ''}</title><circle cx="${sx(i)}" cy="${sy(p.v)}" r="10" fill="transparent"/><circle cx="${sx(i)}" cy="${sy(p.v)}" r="${i === pts.length - 1 ? 4 : 0}" fill="${opts.c || 'var(--accent)'}" stroke="var(--card)" stroke-width="2"/></g>`; });
  const last = vals.at(-1); g += `<text x="${W}" y="${sy(last.v) - 8}" text-anchor="end" font-size="11" font-weight="600" fill="var(--label)">${String(last.v).replace('.', ',')}${opts.unit || ''}</text>`;
  g += `<text x="0" y="${H - 2}" font-size="10" fill="var(--label2)">${esc(pts[0].label)}</text><text x="${W}" y="${H - 2}" text-anchor="end" font-size="10" fill="var(--label2)">${esc(pts.at(-1).label)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;overflow:visible" role="img" aria-label="${esc(opts.aria || '')}">${g}</svg>`;
}
function heatmap(days) {
  const cols = Math.ceil(days.length / 7); const c = 14, gap = 3; let g = '';
  days.forEach((x, i) => { const col = Math.floor(i / 7), row = i % 7; const op = x.pct == null ? 0 : .18 + .82 * x.pct / 100;
    g += `<rect x="${col * (c + gap)}" y="${row * (c + gap)}" width="${c}" height="${c}" rx="3.5" fill="${x.pct == null ? 'var(--fill2)' : 'var(--accent)'}" fill-opacity="${x.pct == null ? 1 : op.toFixed(2)}"><title>${E.prettyDate(x.d)}: ${x.pct == null ? 'sin plan' : x.pct + '%'}</title></rect>`; });
  const w = cols * (c + gap); return `<svg viewBox="-16 0 ${w + 16} ${7 * (c + gap)}" width="100%" style="display:block;max-width:${(w + 16) * 1.3}px">${['L', '', 'X', '', 'V', '', 'D'].map((l, i) => `<text x="-4" y="${i * (c + gap) + 11}" text-anchor="end" font-size="9" fill="var(--label2)">${l}</text>`).join('')}${g}</svg>`;
}
function viewEvolucion() {
  const n = now(); let h = '';
  h += `<div class="section" style="margin-top:6px">Wrapped</div><div class="chips">${E.periodList(S, n.date).map(p => `<button class="chip" data-a="wrapped" data-v="${p.id}">${esc(p.name)}</button>`).join('')}</div>`;
  const weeks = []; for (let i = 11; i >= 0; i--) { const mon = E.addDays(E.mondayOf(n.date), -7 * i); const st = E.periodStats(S, mon, E.addDays(mon, 6), { today: E.addDays(n.date, -1) }); weeks.push({ label: `Semana del ${E.prettyDate(mon, { dow: false })}`, short: Number(mon.slice(8)) + '/' + Number(mon.slice(5, 7)), v: st.pct }); }
  h += `<div class="section">Cumplimiento semanal</div><div class="card">${barChart(weeks, { max: 100, unit: '%', labels: true, aria: 'Cumplimiento por semana', h: 130 })}</div>`;
  const days = []; const start = E.addDays(E.mondayOf(n.date), -7 * 11); for (let d = start; d <= E.addDays(E.mondayOf(n.date), 6); d = E.addDays(d, 1)) days.push({ d, pct: d > n.date ? null : (E.dayScore(S, d)?.pct ?? null) });
  h += `<div class="section">Cada día <small>12 semanas</small></div><div class="card">${heatmap(days)}<div class="tiny" style="margin-top:8px">Más intenso = más cumplido. Gris = sin plan.</div></div>`;
  const month = E.periodStats(S, E.addDays(n.date, -27), E.addDays(n.date, -1), { today: n.date });
  const fac = Object.entries(month.by).filter(([k, v]) => v.total);
  if (fac.length) h += `<div class="section">Por facción <small>28 días</small></div><div class="card">${fac.map(([k, v]) => { const pc = Math.round(v.done / v.total * 100); return `<div style="margin:6px 0 12px"><div class="row sub"><span>${k === '_' ? 'General' : esc(fn(k))}</span><span class="right num" style="color:var(--label);font-weight:600">${pc}%</span></div><div class="bar" style="--c:${k === '_' ? 'var(--accent)' : fc(k)};margin-top:6px"><i style="width:${pc}%"></i></div></div>`; }).join('')}</div>`;
  const hist = SERVER.whoop?.history || {}; const hd = []; for (let i = 29; i >= 0; i--) { const d = E.addDays(n.date, -i); hd.push({ d, label: E.prettyDate(d, { dow: false }), rec: hist[d]?.recovery ?? null, sl: hist[d]?.sleepHours ?? null }); }
  if (hd.some(x => x.rec != null)) {
    h += `<div class="section">Recuperación <small>30 días</small></div><div class="card">${lineChart(hd.map(x => ({ label: x.label, v: x.rec })), { min: 0, max: 100, unit: '%', c: 'var(--green)', aria: 'Recuperación Whoop' })}</div>`;
    h += `<div class="section">Sueño <small>30 días</small></div><div class="card">${lineChart(hd.map(x => ({ label: x.label, v: x.sl })), { unit: ' h', c: '#5E5CE6', aria: 'Horas de sueño' })}</div>`;
  }
  const ses = S.training?.sessions || [];
  if (ses.length) { const counts = {}; for (const s of ses) for (const e of s.exercises) counts[e.name] = (counts[e.name] || 0) + 1; const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
    h += `<div class="section">Fuerza</div>`; for (const ex of top) { const pts = ses.filter(s => s.exercises.some(e => e.name === ex)).slice(-12).map(s => ({ label: E.prettyDate(s.date, { dow: false }), v: Math.max(...s.exercises.find(e => e.name === ex).sets.map(x => Number(x.kg) || 0)) }));
      h += `<div class="card"><div style="font-weight:600;margin-bottom:8px">${esc(ex)} <span class="sub">· kg máximo</span></div>${lineChart(pts, { unit: ' kg', c: fc(E.mod(S, 'training')?.faction), aria: ex })}</div>`; } }
  if (E.mod(S, 'nutrition')) { const pd = []; for (let i = 13; i >= 0; i--) { const d = E.addDays(n.date, -i); const nl = S.nutrition.log?.[d]; pd.push({ label: E.prettyDate(d, { dow: false }), short: E.DOW_SHORT[E.isoDow(d) - 1], v: nl?.length ? nl.reduce((t, x) => t + (Number(x.protein) || 0), 0) : null }); }
    if (pd.some(x => x.v != null)) h += `<div class="section">Proteína <small>14 días</small></div><div class="card">${barChart(pd, { unit: ' g', labels: true, target: S.nutrition.targets?.protein || null, c: 'var(--green)', aria: 'Proteína diaria' })}</div>`; }
  const ud = SERVER.usage?.days || {}; if (Object.keys(ud).length) { const pts = []; for (let i = 13; i >= 0; i--) { const d = E.addDays(n.date, -i); pts.push({ label: E.prettyDate(d, { dow: false }), short: E.DOW_SHORT[E.isoDow(d) - 1], v: ud[d]?.minutes ?? null }); }
    h += `<div class="section">Tiempo de pantalla <small>14 días</small></div><div class="card">${barChart(pts, { unit: ' min', labels: true, target: S.settings.lock.usageLimit || null, aria: 'Minutos de pantalla al día' })}</div>`; }
  const ins = E.insights(S, n.date, ctx());
  h += patternsBlock();
  h += `<div class="section">Qué te sienta bien <small>${ins.need ? '' : ins.days + ' días'}</small></div><div class="card">${ins.need ? `<div class="sub">Apunta cómo estás al cerrar el día (o en el widget de Ánimo). Con ${ins.need} día${ins.need === 1 ? '' : 's'} más te enseño qué acompaña a tus mejores días.</div>` : ins.list.length ? ins.list.slice(0, 5).map(x => `<div class="ins"><span class="grow">${esc(x.name)}</span><span class="num tiny">${String(x.yes).replace('.', ',')} vs ${String(x.no).replace('.', ',')}</span><b class="num" style="color:${x.diff >= 0 ? 'var(--green)' : 'var(--red)'}">${x.diff > 0 ? '+' : ''}${String(x.diff).replace('.', ',')}</b></div>`).join('') + `<div class="tiny" style="margin-top:8px">Ánimo medio (1–5) los días con y sin cada cosa. Correlación, no causa.</div>` : '<div class="sub">Aún no hay suficiente variedad para comparar.</div>'}</div>`;
  const HX = { ...(SERVER.whoop?.history || {}) }; for (const [dd, v] of Object.entries(E.localHist(S))) HX[dd] = { ...(HX[dd] || {}), ...v };
  for (const [k, label, conv, unit] of [['studyMin', 'Enfoque', v => Math.round(v / 6) / 10, ' h'], ['mood', 'Ánimo', v => v, ''], ['pages', 'Páginas leídas', v => v, ' pág'], ['papers', 'Papers', v => v, ''], ['commits', 'Commits', v => v, ''], ['spend', 'Gasto', v => Math.round(v), ' €'], ['spendCard', 'Gasto con tarjeta', v => Math.round(v), ' €']]) {
    if (!Object.values(HX).some(d => d[k])) continue; if (k === 'pages' || k === 'studyMin' || k === 'mood') { /* datos propios */ } const pts = []; for (let i = 13; i >= 0; i--) { const d = E.addDays(n.date, -i); pts.push({ label: E.prettyDate(d, { dow: false }), short: E.DOW_SHORT[E.isoDow(d) - 1], v: HX[d]?.[k] != null ? conv(HX[d][k]) : null }); }
    h += `<div class="section">${label} <small>14 días · ${E.SOURCES[E.srcOf(k)]}</small></div><div class="card">${barChart(pts, { unit, labels: true, aria: label + ' por día' })}</div>`;
  }
  const HB = (S.habits || []).filter(x => !x.passive && !x.action && !S.deleted?.[x.id]);
  if (E.mod(S, 'habits') && HB.length) h += `<div class="section">Hábitos <small>30 días</small></div><div class="list">${HB.map(x => { const id = (x.check ? 'check:' : 'habit:') + x.id; let c = 0; for (let i = 1; i <= 30; i++) if (S.log?.[E.addDays(n.date, -i)]?.blocks?.[id]?.status === 'done') c++; return `<div class="li"><span class="dot" style="--c:${fc(x.faction)}"></span><div class="grow">${esc(x.title)}</div><span class="val num"><b style="color:var(--label)">${c}</b>/30 · racha ${E.streakOf(S, id, n.date)}</span></div>`; }).join('')}</div>`;
  return h;
}

// ───────── WRAPPED ─────────
let WR = null;
function openWrapped(id) {
  const n = now(); const p = E.periodList(S, n.date).find(x => x.id === id) || E.periodList(S, n.date)[0];
  const st = E.periodStats(S, p.from, p.to, { today: n.date, whoop: SERVER.whoop }); WR = { p, st, i: 0, line: null };
  if (SERVER.ai && st.pct != null) api('coach', { method: 'POST', body: { u: UID, mode: 'wrapped', stats: { periodo: p.name, cumplimiento: st.pct, gym: st.gym, carreras: st.runs, estudioHoras: Math.round(st.study / 60), examenes: st.exams.length, excusas: st.excuses, mejorFaccion: st.topFaction && fn(st.topFaction.k), recuperacion: st.avgRecovery, sueno: st.avgSleep } } }).then(r => { if (WR) { WR.line = r.text; if (route() === 'wrapped') draw(); } }).catch(() => {});
  go('wrapped');
}
function wrappedSlides() {
  const { p, st } = WR; const S2 = [];
  const big = (v, l) => `<div style="font-size:84px;font-weight:800;line-height:1;letter-spacing:-.02em">${v}</div><div style="font-size:20px;font-weight:600;margin-top:10px;opacity:.85">${l}</div>`;
  S2.push(`<div class="eyebrow" style="color:inherit;opacity:.8">LifeOS ${String(ED()).slice(2)} · Wrapped</div><h1 style="font-size:40px;margin:14px 0 30px">${esc(p.name)}</h1>${big(st.pct == null ? '—' : st.pct + '%', 'de lo planificado, hecho')}<div style="margin-top:28px;font-size:22px;font-weight:700">«${esc(WR.line || st.title)}»</div>`);
  if (st.best) S2.push(`${big(st.best.pct + '%', 'tu mejor día')}<div style="font-size:20px;margin-top:14px">${E.prettyDate(st.best.d)}</div>${st.worst && st.worst.d !== st.best.d ? `<div style="margin-top:34px;opacity:.85;font-size:17px">El más flojo: ${E.prettyDate(st.worst.d)} (${st.worst.pct}%)</div>` : ''}`);
  if (st.gym || st.runs || st.volume) S2.push(`${big(st.gym, st.gym === 1 ? 'sesión de gym' : 'sesiones de gym')}<div style="font-size:20px;margin-top:22px;line-height:1.6">${st.runs ? `${st.runs} carrera${st.runs > 1 ? 's' : ''}${st.km ? ` · ${Math.round(st.km * 10) / 10} km` : ''}<br>` : ''}${st.volume ? `${Math.round(st.volume).toLocaleString('es')} kg levantados<br>` : ''}${st.prs.length ? `Nuevas marcas: ${st.prs.slice(0, 3).map(x => `${esc(x.name)} ${x.kg} kg`).join(', ')}` : ''}</div>`);
  if (st.study || st.exams.length) S2.push(`${big(Math.round(st.study / 60 * 10) / 10 + ' h', 'de estudio cumplido')}${st.exams.length ? `<div style="font-size:20px;margin-top:22px">${st.exams.length} examen${st.exams.length > 1 ? 'es' : ''}: ${st.exams.map(t => esc(t.subject || t.title)).join(', ')}</div>` : ''}`);
  if (st.avgRecovery != null || st.avgSleep != null) S2.push(`${big(st.avgSleep != null ? String(st.avgSleep).replace('.', ',') + ' h' : st.avgRecovery + '%', st.avgSleep != null ? 'de sueño de media' : 'de recuperación media')}${st.avgRecovery != null && st.avgSleep != null ? `<div style="font-size:20px;margin-top:22px">Recuperación media: ${st.avgRecovery}%</div>` : ''}`);
  if (st.avgProtein != null) S2.push(`${big(Math.round(st.avgProtein) + ' g', 'de proteína al día')}${S.nutrition?.targets?.protein ? `<div style="font-size:20px;margin-top:22px">Objetivo: ${S.nutrition.targets.protein} g</div>` : ''}`);
  if (st.topHabit) S2.push(`${big(st.topHabit.days, 'días con ' + esc(st.topHabit.title))}`);
  if (st.topFaction) S2.push(`<div style="font-size:20px;font-weight:600;opacity:.85">Tu facción más fuerte</div><div style="font-size:56px;font-weight:800;margin:12px 0">${esc(fn(st.topFaction.k))}</div><div style="font-size:24px">${st.topFaction.pct}%</div>${st.lowFaction ? `<div style="margin-top:34px;font-size:18px;opacity:.85">A mejorar: ${esc(fn(st.lowFaction.k))} (${st.lowFaction.pct}%)</div>` : ''}`);
  S2.push(`${big(st.excuses, st.excuses === 1 ? 'excusa' : 'excusas')}<div style="font-size:20px;margin-top:22px;line-height:1.6">${st.partyNights ? `${st.partyNights} noche${st.partyNights > 1 ? 's' : ''} fuera<br>` : ''}${st.projectLogs ? `${st.projectLogs} avances en proyectos` : ''}</div><div style="margin-top:40px"><button class="btn" style="background:rgba(255,255,255,.2);color:#fff" data-a="wr-share">Compartir</button></div>`);
  return S2;
}
function viewWrapped() {
  if (!WR) { openWrapped(); return ''; }
  const sl = wrappedSlides(); WR.i = Math.min(WR.i, sl.length - 1);
  const ac = S.appearance?.accent || '#0A84FF';
  return `<div class="wrapped" style="background:radial-gradient(120% 80% at 20% 0%, ${ac}, #000 75%)"><div class="wr-bars">${sl.map((_, k) => `<i class="${k <= WR.i ? 'on' : ''}"></i>`).join('')}</div>
    <button class="wr-close" data-a="wr-close">${icoK('x')}</button><div class="wr-slide fade-in" data-a="wr-next">${sl[WR.i]}</div><button class="wr-prev" data-a="wr-prev" aria-label="Anterior"></button></div>`;
}

// ───────── COACH ─────────
let coachBusy = false;
function viewCoach() {
  const msgs = S.coach?.messages || [];
  let h = `<div class="chat"><div class="head" style="padding-top:6px"><div><div class="eyebrow">Con tus datos de hoy</div><h1 class="title">Coach</h1></div><button class="btn sm" data-go="hoy">Cerrar</button></div>`;
  if (!SERVER.ai) return h + `<div class="card"><div style="font-weight:600;font-size:17px">Activa el coach</div><div class="sub" style="margin-top:6px">Necesita tu propia clave de IA:<br>1. console.anthropic.com → API Keys → crea una (pon un límite de gasto bajo en Billing).<br>2. Vercel → Environment Variables → <b>ANTHROPIC_API_KEY</b>.<br>3. Vuelve a publicar.</div></div></div>`;
  if (!msgs.length) h += `<div class="empty">Pregúntame cómo vas, pídeme que reorganice el día o cuéntame qué ha cambiado.</div><div class="btns" style="justify-content:center">${['¿Cómo voy esta semana?', 'Voy con retraso, reorganiza el día', 'Tengo un examen el jueves', '¿Qué debería priorizar hoy?'].map(q => `<button class="chip" data-a="coach-q" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
  for (const [i, m] of msgs.entries()) {
    h += `<div class="msg ${m.role}">${esc(m.content).replace(/\n/g, '<br>')}</div>`;
    for (const [k, a] of (m.actions || []).entries()) h += `<div class="action"><div class="grow"><b>${esc(actionLabel(a))}</b></div>${a.applied ? '<span class="tag g">Hecho</span>' : `<button class="btn sm primary" data-a="coach-apply" data-i="${i}" data-k="${k}">Aplicar</button>`}</div>`;
  }
  if (coachBusy) h += `<div class="msg assistant"><span class="typing"><i></i><i></i><i></i></span></div>`;
  h += `</div><form class="chatbar" data-sheet="coach"><input class="field" name="q" placeholder="Escribe al coach…" autocomplete="off" ${coachBusy ? 'disabled' : ''}><button class="btn primary" ${coachBusy ? 'disabled' : ''}>Enviar</button></form>`;
  return h;
}
function actionLabel(a) {
  const x = a.input || {};
  return { reajustar_dia: 'Reajustar el resto del día', anadir_bloque: `Añadir «${x.titulo}» ${x.fecha === now().date ? 'hoy' : x.fecha}${x.hora ? ' a las ' + x.hora : ''} (${x.minutos} min)`, quitar_bloque: `Quitar «${(plan(x.fecha).blocks.find(b => b.id === x.id) || {}).title || x.id}»`, marcar_hecho: `Marcar hecho «${(plan(x.fecha).blocks.find(b => b.id === x.id) || {}).title || x.id}»`, anadir_tarea: `Apuntar ${x.tipo} de ${x.asignatura || '—'} el ${x.fecha}${x.hora ? ' ' + x.hora : ''}`, cambiar_modo: `Modo ${E.MODES[x.modo] || x.modo} el ${x.fecha}` }[a.name] || a.name;
}
function applyAction(a) {
  const x = a.input || {}; const n = now();
  if (a.name === 'reajustar_dia') { S.reflow ??= {}; S.reflow[n.date] = { from: n.min, at: Date.now() }; }
  if (a.name === 'anadir_bloque') { S.extraBlocks ??= {}; (S.extraBlocks[x.fecha] ??= []).push({ id: 'coach:' + E.uid(), kind: 'fixed', title: x.titulo, minutes: x.minutos || 30, start: x.hora || undefined, critical: !!x.critico, checkable: true, faction: null }); }
  if (a.name === 'quitar_bloque') { const w = S.weeks?.[E.weekKey(x.fecha)]; if (w) { (w.removed ??= {}); (w.removed[x.fecha] ??= []).push(x.id); } }
  if (a.name === 'marcar_hecho') setStatus(x.fecha, x.id, 'done', { source: 'coach' });
  if (a.name === 'anadir_tarea') S.tasks.push({ id: E.uid(), type: x.tipo, subject: x.asignatura || null, title: `${x.tipo} ${x.asignatura || ''}`.trim(), date: x.fecha, time: x.hora || null, created: n.date });
  if (a.name === 'cambiar_modo') { S.overrides ??= {}; S.overrides[x.fecha] = { mode: x.modo }; }
  a.applied = true;
}
async function askCoach(q) {
  S.coach ??= { messages: [] }; S.coach.messages.push({ role: 'user', content: q }); coachBusy = true; save(false); await pushState(); draw(); scrollChat();
  try { const r = await api('coach', { method: 'POST', body: { u: UID, messages: S.coach.messages.map(m => ({ role: m.role, content: m.content })) } }); S.coach.messages.push({ role: 'assistant', content: r.text || '(sin texto)', actions: r.actions || [] }); }
  catch (e) { S.coach.messages.push({ role: 'assistant', content: 'No he podido responder: ' + e.message.slice(0, 120) }); }
  S.coach.messages = S.coach.messages.slice(-30); coachBusy = false; save(false); draw(); scrollChat();
}
const scrollChat = () => setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 50);


function stateChip(pr, inline) {
  const m = { ok: ['g', 'En ritmo'], done: ['g', 'Conseguido'], behind: ['', 'Por detrás'], late: ['', 'Fecha pasada'], nodata: ['b', 'Sin datos aún'] }[pr.state]; if (!m) return '';
  return `<span class="tag ${m[0]}" style="${inline ? '' : 'margin:8px 0 0;display:inline-block'}">${m[1]}</span>`;
}
function gauge(pr, g, size = 116) {
  const r = size / 2 - 10, c = size / 2, L = Math.PI * r; const p = Math.min(1, (pr.pct || 0) / 100);
  const col = pr.state === 'ok' ? 'var(--green)' : pr.state === 'behind' ? 'var(--orange)' : 'var(--label3)';
  return `<svg width="${size}" height="${size * .66}" viewBox="0 0 ${size} ${size * .66}" style="flex:none;overflow:visible"><path d="M10,${c} A${r},${r} 0 0 1 ${size - 10},${c}" fill="none" stroke="var(--fill2)" stroke-width="10" stroke-linecap="round"/><path d="M10,${c} A${r},${r} 0 0 1 ${size - 10},${c}" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - p)}" style="transition:stroke-dashoffset 1s var(--ease)"/>
    <text x="${c}" y="${c - 8}" text-anchor="middle" font-size="22" font-weight="700" fill="var(--label)">${pr.current == null ? '–' : String(pr.current).replace('.', ',')}</text><text x="${c}" y="${c + 10}" text-anchor="middle" font-size="11" fill="var(--label2)">${pr.down ? '≤' : '≥'} ${String(pr.target).replace('.', ',')} ${esc(g.unit || '')}</text></svg>`;
}

// ───────── OBJETIVO COMPUESTO ─────────
function compRow(c, i) {
  const m = E.WHOOP_METRICS[c.metric] || {};
  return `<div class="comprow" data-i="${i}"><div class="row"><b class="grow">${esc(m.name || c.metric)}</b><span class="tiny">${esc(m.unit || '')}${' · ' + E.SOURCES[E.srcOf(c.metric)]}</span><button type="button" class="btn sm" data-rm="${i}">${icoK('x')}</button></div>
    <div class="grid2" style="grid-template-columns:1fr 1fr 1fr;margin-top:8px"><div><label class="lab" style="margin:0 0 4px">${(c.dir || m.dir) === 'down' ? 'Máximo' : 'Mínimo'}</label><input class="field" name="t_${i}" inputmode="decimal" value="${c.target ?? ''}"></div>
    <div><label class="lab" style="margin:0 0 4px">Techo (opcional)</label><input class="field" name="x_${i}" inputmode="decimal" value="${c.max ?? ''}"></div>
    <div><label class="lab" style="margin:0 0 4px">${m.week ? 'Por semana' : m.manual ? 'Último valor' : 'Media de'}</label>${m.week || m.manual ? `<input class="field" disabled value="${m.week ? 'semana' : '—'}">` : `<select class="field" name="w_${i}">${[7, 14, 30, 90, 180].map(w => `<option value="${w}" ${(c.window || 30) === w ? 'selected' : ''}>${w} días</option>`).join('')}</select>`}</div></div></div>`;
}
function compositeSheet(g, tpl) {
  const base = g ? { title: g.title, components: structuredClone(g.auto.components), deadline: g.deadline, faction: g.faction, adapt: g.adapt } : { ...tpl, adapt: true };
  const draw2 = () => {
    const sh = sheet(`<h3>${g ? 'Editar objetivo compuesto' : 'Objetivo compuesto'}</h3><div class="sub">Se cumple cuando todas sus métricas llegan al umbral. Si una va por detrás, el plan se adapta.</div>
      ${SERVER.ai && !g ? `<details class="card" style="margin-top:12px;padding:14px"><summary class="wh" style="cursor:pointer">${svgS(I.spark, 14)}<span>Crear desde un texto (IA)</span></summary><textarea class="field" id="aitxt" style="margin-top:10px" placeholder="Pega aquí la descripción del objetivo…"></textarea><button type="button" class="btn sm tint" id="aigo" style="margin-top:8px">Convertir</button></details>` : ''}
      <form data-sheet="composite" data-id="${g?.id || ''}"><label class="lab">Nombre</label><input class="field" name="title" value="${esc(base.title || '')}" required>
      <div class="grid2"><div><label class="lab">Facción</label><select class="field" name="faction">${factionOpts(base.faction)}</select></div><div><label class="lab">Fecha</label><input class="field" type="date" name="deadline" value="${base.deadline || ''}"></div></div>
      <label class="lab">Métricas</label><div id="comps">${base.components.map(compRow).join('') || '<div class="sub">Añade al menos una.</div>'}</div>
      <div class="row" style="margin-top:10px"><select class="field" id="addm">${Object.entries(E.WHOOP_METRICS).filter(([k]) => !base.components.some(c => c.metric === k)).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join('')}</select><button type="button" class="btn sm" id="addc">Añadir</button></div>
      <div class="li" style="padding:14px 0"><div class="grow">Que el plan se adapte<div class="sub">Misma hora de dormir, cardio, intervalos, fuerza o paseos según lo que falle</div></div><input class="toggle" type="checkbox" name="adapt" ${base.adapt === false ? '' : 'checked'}></div>
      <button class="btn primary block">Guardar</button>${g ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="cdel">Eliminar</button></div>` : ''}</form>`);
    const sync = () => { const f = sh.querySelector('form'); base.title = f.title.value; base.deadline = f.deadline.value; base.faction = f.faction.value; base.components.forEach((c, i) => { c.target = Number(String(f[`t_${i}`]?.value).replace(',', '.')); const x = f[`x_${i}`]?.value; c.max = x ? Number(String(x).replace(',', '.')) : undefined; if (f[`w_${i}`]) c.window = Number(f[`w_${i}`].value); }); };
    sh.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { sync(); base.components.splice(Number(b.dataset.rm), 1); draw2(); });
    sh.querySelector('#addc').onclick = () => { sync(); const k = sh.querySelector('#addm').value; if (k) base.components.push({ metric: k, target: 0 }); draw2(); };
    sh.querySelector('#cdel')?.addEventListener('click', () => { tomb(g.id); S.goals = S.goals.filter(x => x.id !== g.id); closeSheet(); save(); });
    sh.querySelector('#aigo')?.addEventListener('click', async () => { const t = sh.querySelector('#aitxt').value.trim(); if (!t) return; toast('Leyendo el objetivo…'); try { const r = await api('coach', { method: 'POST', body: { u: UID, mode: 'goal', text: t } }); base.title = r.title || base.title; base.components = (r.components || []).filter(c => E.WHOOP_METRICS[c.metric]); draw2(); toast(`${base.components.length} métricas`); } catch (e) { toast('IA: ' + e.message.slice(0, 50)); } });
    sh.querySelector('form')._base = base;
  };
  draw2();
}
function compositeCard(g, pr) {
  const n = now(); let p = {}; try { p = plan(n.date); } catch { } const nx = healthNext(pr.composite, p, n);
  return `<section class="hfull"><div class="row hgh"><div class="grow"><b>${esc(g.title)}</b><span class="sub">${pr.current} de ${pr.target} van bien</span></div><button class="btn sm" data-a="goal-edit" data-id="${g.id}">Metas</button></div>
    <div class="hsteps">${pr.composite.map(c => `<i class="${c.state}"></i>`).join('')}</div>${nx ? `<p class="hnx">${esc(nx)}</p>` : ''}<div class="hgrid flat">${pr.composite.map(healthCell).join('')}</div></section>`;
}

// ───────── CONEXIONES ─────────
const CONNS = [
  { p: 'zotero', icon: 'list', c: '#CC2936', area: 'Investigación', what: 'Papers que guardas cada semana y tu biblioteca total.', fields: [{ k: 'userId', label: 'User ID (número)' }, { k: 'key', label: 'API key', secret: true }], steps: ['zotero.org/settings/keys → arriba sale «Your userID».', '«Create new private key» → marca solo lectura → guarda.'], link: 'https://www.zotero.org/settings/keys' },
  { p: 'github', icon: 'grid', c: '#8E8E93', area: 'Proyectos', what: 'Commits por semana en tus proyectos.', fields: [{ k: 'username', label: 'Usuario de GitHub' }, { k: 'token', label: 'Token (opcional)', secret: true, optional: true }], steps: ['Con el usuario basta para repos públicos.', 'Para privados: GitHub → Settings → Developer settings → Fine-grained token de solo lectura.'] },
  { p: 'strava', icon: 'bolt', c: '#FC4C02', area: 'Entreno', oauth: true, env: 'STRAVA_CLIENT_ID y STRAVA_CLIENT_SECRET', what: 'Km corriendo y en bici. Por sus normas, el coach IA no ve estos datos.', steps: ['Desde 2026 Strava pide suscripción para usar su API.', 'strava.com/settings/api → crea una app. «Authorization Callback Domain»: lifeos-sage-eight.vercel.app', 'Copia Client ID y Client Secret en Vercel (Settings → Environment Variables) como STRAVA_CLIENT_ID y STRAVA_CLIENT_SECRET y vuelve a publicar.', 'Vuelve aquí y pulsa Conectar.'], link: 'https://www.strava.com/settings/api' },
  { p: 'bank', icon: 'coin', c: '#0A84FF', area: 'Finanzas', oauth: true, bank: true, env: 'EB_APP_ID y EB_PRIVATE_KEY', what: 'Saldo y gasto diario de tu cuenta (Revolut u otro banco), en solo lectura.', steps: ['Revolut no tiene API para cuentas personales; se entra por banca abierta (PSD2) con Enable Banking, gratis para tus propias cuentas.', 'enablebanking.com → Sign up → Control Panel → «Register new application», entorno Production. Redirect URL: https://lifeos-sage-eight.vercel.app/api/connect/bank/callback', 'Te descarga una clave privada (.pem). En Vercel crea EB_APP_ID (el id de la app) y EB_PRIVATE_KEY (pega el .pem entero) y vuelve a publicar.', 'En el Control Panel pulsa «Activate by linking accounts» y vincula tu Revolut.', 'Vuelve aquí, elige el banco y pulsa Conectar. Caduca a los 90 días; te avisaré.'], link: 'https://enablebanking.com/cp/applications' },
  { p: 'trading212', icon: 'up', c: '#1BA6E8', area: 'Inversión', what: 'Valor de tu cartera y beneficio.', fields: [{ k: 'key', label: 'API key', secret: true }, { k: 'secret', label: 'API secret', secret: true }], steps: ['Solo si inviertes en Trading 212 (Revolut no tiene API; para Revolut apunta el valor a mano o con Atajos).', 'App de Trading 212 → Ajustes → API (Beta) → Generar. Marca solo lectura de cuenta y cartera.'] },
];
const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
function connStatus(p) {
  const x = SERVER.whoop?.ext?.[p]; if (!x) return null;
  if (x.ok === false) return { bad: true, t: x.error || 'Error' };
  const sum = { zotero: () => `${x.total} en tu biblioteca`, github: () => `${E.metricValue('commits', now().date)} commits esta semana`, strava: () => `${E.metricValue('runKmW', now().date)} km esta semana`, bank: () => `${fmtEur(x.balance)} · ${fmtEur(x.week)} gastados en 7 días`, trading212: () => x.total != null ? `Cartera ${fmtEur(x.total)}` : 'Conectado' }[p];
  return { t: (sum ? sum() : 'Conectado') + ' · ' + ago(x.at) };
}
const fmtEur = (v) => v == null ? '—' : Math.round(v).toLocaleString('es-ES') + ' €';
function connSheet(p) {
  const C = CONNS.find(c => c.p === p); const st = connStatus(p);
  const sh = sheet(`<div class="row"><span class="ico" style="--c:${C.c}">${svgS(I[C.icon], 18)}</span><h3 style="margin:0">${E.SOURCES[p] || p}</h3></div><div class="sub" style="margin:8px 0 4px">${C.what}</div>
    ${st ? `<div class="tag ${st.bad ? 'r' : 'g'}" style="margin:6px 0">${esc(st.t)}</div>` : ''}
    <ol class="howto">${C.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>${C.link ? `<a class="btn sm" href="${C.link}" target="_blank" rel="noopener">Abrir ${new URL(C.link).hostname.replace('www.', '')}</a>` : ''}
    <form data-conn="${p}" style="margin-top:14px">${(C.fields || []).map(f => `<label class="lab">${f.label}</label><input class="field" name="${f.k}" ${f.secret ? 'type="password" autocomplete="off"' : ''} placeholder="${st && f.secret ? '•••••• (guardado; déjalo vacío para mantenerlo)' : esc(f.ph || '')}">`).join('')}
      ${C.bank ? `<div class="grid2"><div><label class="lab">País</label><select class="field" name="country">${['ES', 'LT', 'GB', 'PT', 'FR', 'DE', 'IT', 'NL', 'IE'].map(c => `<option>${c}</option>`).join('')}</select></div><div><label class="lab">Banco</label><input class="field" name="bank" value="Revolut" list="banklist"><datalist id="banklist"></datalist></div></div>` : ''}
      ${C.fields ? `<div class="tiny" style="margin-top:8px">La clave va directa a tu servidor y se guarda cifrada en reposo en tu Supabase. No vuelve nunca al móvil.</div>` : `<div class="tiny" style="margin-top:8px">Necesita ${C.env} en Vercel.</div>`}
      <div style="margin-top:16px"><button class="btn primary block">${C.oauth ? 'Conectar' : st ? 'Guardar y sincronizar' : 'Conectar'}</button></div>
      ${st ? `<div class="btns" style="margin-top:10px"><button type="button" class="btn grow" data-a="conn-sync">Sincronizar ahora</button><button type="button" class="btn danger grow" data-a="conn-del" data-id="${p}">Desconectar</button></div>` : ''}</form>`);
  const f = sh.querySelector('form');
  if (C.bank) { const load = async () => { try { const r = await api(`connect/bank/banks?country=${f.country.value}`); sh.querySelector('#banklist').innerHTML = r.banks.map(b => `<option value="${esc(b)}">`).join(''); } catch { } }; f.country.onchange = load; load(); }
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (C.oauth) { location.href = `/api/connect/${p}/login?u=${UID}${C.bank ? `&country=${f.country.value}&bank=${encodeURIComponent(f.bank.value)}` : ''}`; return; }
    const values = Object.fromEntries((C.fields || []).map(x => [x.k, f[x.k].value.trim()])); toast('Conectando…');
    try { const r = await api(`connect/${p}/save`, { method: 'POST', body: { u: UID, values } }); await pullState(); closeSheet(); toast(r.ext?.ok ? `${E.SOURCES[p]} conectado` : `Guardado, pero: ${(r.ext?.error || 'sin datos').slice(0, 60)}`); draw(); } catch (err) { toast(err.message.slice(0, 70)); }
  };
}

// ───────── PROGRAMAS ─────────
const DOWS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'], DOWL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const dayChips = (name, sel = []) => `<div class="dchips" data-dcg="${name}">${DOWS.map((l, i) => `<button type="button" class="dc ${sel.includes(i + 1) ? 'on' : ''}" data-dc="${i + 1}" aria-label="${DOWL[i]}">${l}</button>`).join('')}<input type="hidden" name="${name}" value="${sel.join(',')}"></div>`;
function wireChips(root) { root.querySelectorAll('[data-dcg]').forEach(g => g.querySelectorAll('[data-dc]').forEach(b => b.onclick = () => { b.classList.toggle('on'); g.querySelector('input').value = [...g.querySelectorAll('.dc.on')].map(x => x.dataset.dc).join(','); })); }
const daysOf = (v) => String(v || '').split(',').map(Number).filter(Boolean);
function viewProgramas() {
  const n = now(); const P = (S.programs || []).filter(p => !S.deleted?.[p.id]);
  let h = header('2027', 'Programas');
  h += `<div class="sub" style="margin:-6px 4px 16px">Planes que añades tú. Meten bloques en tu día y se ajustan solos a lo que haces, a tu recuperación y a tus exámenes.</div>`;
  if (!P.length) h += `<div class="card empty" style="text-align:left"><b>Aún no tienes programas.</b><div class="sub" style="margin-top:6px">Por ejemplo: empezar a correr hasta 30 minutos seguidos, un libro al mes, publicar los viernes, ayuno sin cena lunes y miércoles o repasar los temas de Macro.</div></div>`;
  for (const p of P) h += programCard(p, n);
  h += `<div class="section">Añadir</div><div class="ptypes">${Object.entries(E.PROGRAM_TYPES).map(([k, t]) => `<button class="ptype" data-a="prog-new" data-v="${k}"><span class="pe">${icoK(t.icon)}</span><b>${t.name}</b><span class="sub">${t.what}</span></button>`).join('')}</div>`;
  return h;
}
function programCard(p, n) {
  const T = E.PROGRAM_TYPES[p.type] || {}; const off = p.active === false; let body = '';
  const nextDays = (fn, k = 7) => { const L = []; for (let i = 0; i < 14 && L.length < k; i++) { const d = E.addDays(n.date, i); const b = plan(d).blocks.find(x => x.programId === p.id); if (b) L.push({ d, b }); } return L; };
  if (p.type === 'run') {
    const W = E.runWeek(S, p, n.date, ctx()); const done = E.runHistory(S, n.date, ctx(), 7).filter(x => x.date >= E.mondayOf(n.date)).reduce((a, x) => a + x.km, 0);
    body += W.stage ? `<div class="row"><b class="v2" style="margin:0">${W.stage}<small>/9</small></b><span class="sub" style="margin-left:8px">nivel · semana ${W.wk}</span></div><div class="dashes" style="margin:10px 0">${Array.from({ length: 9 }, (_, i) => `<i class="${i < W.stage ? 'on' : ''}"></i>`).join('')}</div><div class="tiny">Subes de nivel si completas 2 sesiones en la semana.</div>`
      : `<div class="row"><b class="v2" style="margin:0">${String(Math.round(done * 10) / 10).replace('.', ',')}<small> / ${String(W.target).replace('.', ',')} km</small></b><span class="right tiny">semana ${W.wk} de ${W.total}</span></div><div class="bar" style="margin-top:10px"><i style="width:${Math.min(100, done / (W.target || 1) * 100)}%"></i></div>${W.acwr ? `<div class="tiny" style="margin-top:8px">Carga 7 días vs 4 semanas: ${String(W.acwr).replace('.', ',')}${W.acwr > 1.5 ? ' · alta, bajo un poco' : W.acwr < 0.8 ? ' · baja, puedes subir' : ' · en buen rango'}</div>` : '<div class="tiny" style="margin-top:8px">Con tus carreras de Whoop ajusto el volumen cada semana.</div>'}`;
  } else if (p.type === 'read') {
    const r = E.readTarget(S, p, n.date);
    body += r.need ? `<div class="sub">Falta elegir libro.</div><button class="btn sm tint" style="margin-top:8px" data-go="lectura">Ir a Lectura</button>` : r.done ? `<div class="sub">¡${esc(r.book.title)} terminado!</div>` : `<div class="row" style="gap:12px;align-items:flex-start">${cover(r.book, 44)}<div class="grow"><b>${esc(r.book.title)}</b><div class="sub">Hoy: ${r.unit === 'chapters' ? `capítulos ${r.from}–${r.to}` : `pág. ${r.from}–${r.to}`} · ${r.per}${r.unit === 'chapters' ? ' cap.' : ' pág.'}</div><div class="tiny">${r.left} días hasta el ${E.prettyDate(r.deadline, { dow: false })}</div></div></div>`;
  } else if (p.type === 'write') {
    const st = E.writeStreak(S, p, n.date);
    body += `<div class="row"><b class="v2" style="margin:0">${st}<small> ${st === 1 ? 'semana' : 'semanas'} seguidas</small></b><span class="right tiny">publicas los ${DOWL[(p.config?.publishDow || 5) - 1]}</span></div>`;
  } else if (p.type === 'fast') {
    const fs = E.fastStats(S, p, n.date); const c = p.config || {};
    body += `<div class="row"><b class="v2" style="margin:0">${fs.ok}<small> cumplidos</small></b><span class="right tiny">${fs.skip} saltados · 30 días</span></div><div class="tiny" style="margin-top:6px">${c.kind === 'window' ? `Comes de ${c.from} a ${c.to}` : 'Sin cena'} · ${(c.days?.length ? c.days : [1, 2, 3, 4, 5, 6, 7]).map(d => DOWS[d - 1]).join(' ')}</div>`;
  } else if (p.type === 'srs') {
    const due = E.srsDue(p, n.date); const items = (p.items || []).filter(x => !x.doneAll);
    body += `<div class="row"><b class="v2" style="margin:0">${due.length}<small> para hoy</small></b><span class="right tiny">${items.length} temas en repaso</span></div><form class="row" data-sheet="srs-add" data-id="${p.id}" style="margin-top:10px;gap:8px"><input class="field" name="title" placeholder="Tema que acabas de estudiar" style="flex:1"><button class="btn sm primary">Añadir</button></form>${items.slice(0, 6).map(it => `<div class="srow"><span class="grow ellipsis">${esc(it.title)}</span><span class="tiny">${E.prettyDate(E.addDays(it.last || it.added, E.SRS_STEPS[Math.min(it.step || 0, 4)]), { dow: false })}</span></div>`).join('')}`;
  } else if (p.type === 'people') {
    body += (p.items || []).map(x => `<div class="srow"><span class="grow">${esc(x.how || 'Hablar con')} ${esc(x.name)}</span><span class="tiny">${x.last ? 'hace ' + E.diffDays(n.date, x.last) + ' d' : 'nunca'} · cada ${x.every} d</span></div>`).join('') || '<div class="sub">Añade personas al editar.</div>';
  }
  const nx = nextDays(); const up = nx.length ? `<div class="pnext">${nx.slice(0, 4).map(({ d, b }) => `<div class="pn ${E.isDoneLike(b.status) ? 'done' : ''}"><span>${d === n.date ? 'Hoy' : DOWS[E.isoDow(d) - 1] + ' ' + Number(d.slice(8))}</span><b class="ellipsis">${esc(b.title.replace(/ · .*$/, '') === b.title ? b.title : b.title)}</b></div>`).join('')}</div>` : '';
  return `<div class="card prog ${off ? 'off' : ''}"><div class="row"><span class="pe sm">${icoK(T.icon)}</span><div class="grow"><b style="font-size:18px">${esc(p.title)}</b><div class="tiny">${T.name}${off ? ' · en pausa' : ''}</div></div><button class="btn sm" data-a="prog-edit" data-id="${p.id}">Editar</button></div><div style="margin-top:14px">${body}</div>${off ? '' : up}</div>`;
}
function programSheet(type, p) {
  const T = E.PROGRAM_TYPES[type]; const c = p?.config || {}; const n = now(); let f = '';
  const start = p?.start || n.date;
  if (type === 'run') {
    const sug = E.suggestRunDays(S, c.days?.length || 3, n.date);
    f += `<label class="lab">Objetivo</label><select class="field" name="goal">${Object.entries(E.RUN_GOALS).map(([k, g]) => `<option value="${k}" ${(c.goal || '30min') === k ? 'selected' : ''}>${g.name}</option>`).join('')}</select>
      <div class="grid2"><div><label class="lab">Fecha de la carrera (opcional)</label><input class="field" type="date" name="target" value="${c.target || ''}"></div><div><label class="lab">Nivel</label><select class="field" name="level"><option value="nuevo" ${c.level === 'nuevo' ? 'selected' : ''}>Empiezo de cero</option><option value="cero" ${c.level === 'cero' ? 'selected' : ''}>De cero, andando y corriendo</option><option value="base" ${c.level === 'base' ? 'selected' : ''}>Ya corro algo</option></select></div></div>
      <label class="lab">Km por semana (si el objetivo es km)</label><input class="field" type="number" name="km" value="${c.km || ''}" placeholder="15">
      <label class="lab">Días</label>${dayChips('days', c.days || sug)}<div class="tiny" style="margin-top:6px">Te propongo ${sug.map(d => DOWL[d - 1]).join(', ')}: los días con menos carga y sin dos seguidos.</div>`;
  } else if (type === 'read') {
    const books = (S.reading?.books || []).filter(b => !S.deleted?.[b.id] && b.status !== 'done');
    f += `<label class="lab">Reto</label><select class="field" name="cadence"><option value="book" ${c.cadence !== 'month' ? 'selected' : ''}>Un libro antes de una fecha</option><option value="month" ${c.cadence === 'month' ? 'selected' : ''}>Un libro al mes</option></select>
      <label class="lab">Libro</label><select class="field" name="bookId"><option value="">${c.cadence === 'month' ? 'El que esté leyendo o el siguiente pendiente' : 'Elige…'}</option>${books.map(b => `<option value="${b.id}" ${c.bookId === b.id ? 'selected' : ''}>${esc(b.title)}</option>`).join('')}</select><button type="button" class="btn sm" style="margin-top:6px" data-a="book-add">Añadir libro</button>
      <div class="grid2"><div><label class="lab">Fecha límite</label><input class="field" type="date" name="deadline" value="${c.deadline || ''}"></div><div><label class="lab">Repartir por</label><select class="field" name="unit"><option value="pages">Páginas</option><option value="chapters" ${c.unit === 'chapters' ? 'selected' : ''}>Capítulos</option></select></div></div>
      <label class="lab">Capítulos del libro (si repartes por capítulos)</label><input class="field" type="number" name="chapters" value="${c.chapters || ''}">
      <label class="lab">Cuándo</label><select class="field" name="when"><option value="night" ${c.when !== 'any' && c.when !== 'morning' ? 'selected' : ''}>Antes de dormir</option><option value="morning" ${c.when === 'morning' ? 'selected' : ''}>Por la mañana</option><option value="any" ${c.when === 'any' ? 'selected' : ''}>Donde quepa</option></select>
      <label class="lab">Días</label>${dayChips('days', c.days || [1, 2, 3, 4, 5, 6, 7])}`;
  } else if (type === 'write') {
    f += `<div class="grid2"><div><label class="lab">Día de publicar</label><select class="field" name="publishDow">${DOWL.map((l, i) => `<option value="${i + 1}" ${(c.publishDow || 5) === i + 1 ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label class="lab">Hora (opcional)</label><input class="field" type="time" name="publishTime" value="${c.publishTime || ''}"></div></div>
      <label class="lab">Pasos antes de publicar (uno por línea, con minutos)</label><textarea class="field" name="steps" style="min-height:96px">${(c.steps || [{ t: 'Idea y esquema', m: 30 }, { t: 'Borrador', m: 60 }, { t: 'Edición', m: 40 }]).map(x => `${x.t} ${x.m}${x.d ? ' ' + E.DOWS[x.d - 1] : ''}`).join('\n')}</textarea><div class="tiny" style="margin-top:6px">Puedes poner el día al final (Escribir 90 miércoles). Si no, uno por día antes de publicar, en tu pico de energía si hay hueco. Lo que no hagas pasa al día siguiente.</div>`;
  } else if (type === 'fast') {
    f += `<label class="lab">Tipo</label><select class="field" name="kind"><option value="nodinner">Sin cena</option><option value="window" ${c.kind === 'window' ? 'selected' : ''}>Ventana de comidas</option></select>
      <div class="grid2"><div><label class="lab">Comes desde</label><input class="field" type="time" name="from" value="${c.from || '12:00'}"></div><div><label class="lab">Hasta</label><input class="field" type="time" name="to" value="${c.to || '20:00'}"></div></div>
      <label class="lab">Días</label>${dayChips('days', c.days || [1, 3])}<div class="tiny" style="margin-top:6px">Quita esas comidas del plan y deja un bloque para marcar si lo cumpliste o te lo saltaste.</div>`;
  } else if (type === 'srs') {
    f += `<label class="lab">Temas al día como máximo</label><input class="field" type="number" name="perDay" value="${c.perDay || 3}">${p ? '' : `<label class="lab">Temas para empezar (uno por línea)</label><textarea class="field" name="items" style="min-height:90px" placeholder="Macro · Tema 1&#10;Macro · Tema 2"></textarea>`}<div class="tiny" style="margin-top:6px">Cada tema vuelve a 1, 3, 7, 16 y 35 días. En semana de examen pasa a crítico.</div>`;
  } else if (type === 'people') {
    f += `<label class="lab">Personas (una por línea: cómo · nombre · cada cuántos días)</label><textarea class="field" name="items" style="min-height:110px" placeholder="Llamar a · la abuela · 7&#10;Escribir a · Jaime · 14">${(p?.items || []).map(x => `${x.how || 'Hablar con'} · ${x.name} · ${x.every}`).join('\n')}</textarea>`;
  }
  const sh = sheet(`<div class="row"><span class="pe sm">${icoK(T.icon)}</span><h3 style="margin:0">${p ? 'Editar' : T.name}</h3></div><div class="sub" style="margin:8px 0 6px">${T.what}</div><form data-sheet="program" data-type="${type}" data-id="${p?.id || ''}">
    <label class="lab">Nombre</label><input class="field" name="title" value="${esc(p?.title || ({ run: 'Empezar a correr', read: 'Un libro al mes', write: 'Artículo semanal', fast: 'Sin cena', srs: 'Repaso', people: 'Personas' })[type])}" required>
    ${f}
    <div class="grid2"><div><label class="lab">Empieza</label><input class="field" type="date" name="start" value="${start}"></div><div><label class="lab">Termina (opcional)</label><input class="field" type="date" name="end" value="${p?.end || ''}"></div></div>
    <div class="li" style="padding:14px 0 0"><div class="grow">Crítico<div class="sub">Si no lo haces, cuenta para el bloqueo</div></div><input class="toggle" type="checkbox" name="critical" ${p?.critical ? 'checked' : ''}></div>
    <div style="margin-top:18px"><button class="btn primary block">${p ? 'Guardar' : 'Añadir programa'}</button></div>
    ${p ? `<div class="btns" style="margin-top:10px"><button type="button" class="btn grow" data-a="prog-pause" data-id="${p.id}">${p.active === false ? 'Reanudar' : 'Pausar'}</button><button type="button" class="btn danger grow" data-a="prog-del" data-id="${p.id}">Quitar</button></div>` : ''}</form>`);
  wireChips(sh);
}
function saveProgram(f, data) {
  const type = f.dataset.type; const id = f.dataset.id; S.programs ??= [];
  const p = id ? S.programs.find(x => x.id === id) : { id: E.uid(), type, active: true, items: [] };
  p.title = data.title.trim(); p.start = data.start || now().date; p.end = data.end || undefined; p.critical = !!data.critical; p.updatedAt = Date.now();
  const c = p.config || {};
  if (type === 'run') Object.assign(c, { goal: data.goal, target: data.target || null, level: data.level, km: Number(data.km) || null, days: daysOf(data.days) });
  if (type === 'read') Object.assign(c, { cadence: data.cadence === 'month' ? 'month' : 'book', bookId: data.bookId || null, deadline: data.deadline || null, unit: data.unit, when: data.when, days: daysOf(data.days) });
  if (type === 'read' && data.chapters && data.bookId) { const b = S.reading?.books?.find(x => x.id === data.bookId); if (b) { b.chapters = Number(data.chapters); b.updatedAt = Date.now(); } }
  if (type === 'write') Object.assign(c, { publishDow: Number(data.publishDow) || 5, publishTime: data.publishTime || null, steps: String(data.steps || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const di = E.DOWS.findIndex(w => new RegExp(`[\\s,]+${E.norm(w)}$`).test(E.norm(l))); const dw = di >= 0 ? di + 1 : undefined; if (dw) l = l.replace(/[\s,]+\S+$/, ''); const m = l.match(/^(.*?)\s+(\d+)\s*(min)?$/); return m ? { t: m[1], m: Number(m[2]), d: dw } : { t: l, m: 45, d: dw }; }) });
  if (type === 'fast') Object.assign(c, { kind: data.kind, from: data.from, to: data.to, days: daysOf(data.days) });
  if (type === 'srs') { c.perDay = Number(data.perDay) || 3; if (data.items) for (const l of String(data.items).split('\n').map(x => x.trim()).filter(Boolean)) E.srsAdd(p, l, now().date); }
  if (type === 'people') p.items = String(data.items || '').split('\n').map(l => l.split('·').map(x => x.trim())).filter(x => x.length >= 2).map(([how, name, every], i) => { const old = (p.items || []).find(o => o.name === (name || how)); return { id: old?.id || E.uid(), how: name ? how : 'Hablar con', name: name || how, every: Number(every) || 7, last: old?.last || null }; });
  p.config = c; if (!id) S.programs.push(p);
}

// ───────── CARTERA ─────────
const KINDS = { accion: 'Acción', etf: 'ETF', fondo: 'Fondo', cripto: 'Cripto', efectivo: 'Efectivo' };
const eur = (v, d = 0) => v == null ? '—' : v.toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: d }) + ' €';
const pct = (v) => v == null ? '' : `${v >= 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')} %`;
const eur2 = (v) => v == null ? '—' : eur(v, Number.isInteger(v) ? 0 : 2);
const finHabit = () => (S.habits || []).find(h => h.action === 'finanzas' && !S.deleted?.[h.id]);
function accSheet() {
  const A = E.accountsOf(S); if (!A.length) { go('cartera'); return; }
  sheet(`<h3>Actualizar finanzas</h3><div class="sub">Copia el saldo que ves ahora en cada cuenta. Las que dejes vacías se quedan como estaban.</div><form data-sheet="accounts">${A.map(a => `<label class="lab">${esc(a.name)}${a.at ? ` <span class="tiny">antes ${eur2(a.v)}</span>` : ''}</label><input class="field" name="a_${a.id}" inputmode="decimal" placeholder="0,00 €" value="">`).join('')}<div style="margin-top:18px"><button class="btn primary block">Guardar</button></div></form>`);
}
function accountsBlock() {
  const A = E.accountsOf(S); if (!A.length) return ''; const K = A.filter(a => a.v != null); const tot = K.reduce((t, a) => t + a.v, 0), pt = K.reduce((t, a) => t + (a.prev ?? a.v), 0), df = Math.round((tot - pt) * 100) / 100; const last = K.map(a => a.at).sort().at(-1);
  return `<div class="card"><div class="row"><div class="grow"><div class="eyebrow">Entre todas</div><div class="display num">${K.length ? eur2(Math.round(tot * 100) / 100) : '—'}</div><div class="tiny" style="margin-top:6px">${last ? `${df ? `${df > 0 ? '+' : '−'}${eur2(Math.abs(df))} desde la vez anterior. ` : ''}Actualizado el ${E.prettyDate(last, { dow: false })}` : 'Aún sin datos'}</div></div><button class="btn sm tint" data-a="acc-up">Actualizar</button></div></div>
    <div class="list" style="margin-top:12px">${A.map(a => `<div class="li"><div class="grow"><b>${esc(a.name)}</b>${a.note ? `<div class="sub">${esc(a.note)}</div>` : ''}</div><span class="nval num">${eur2(a.v)}</span></div>`).join('')}</div>`;
}
function viewCartera() {
  if (E.autoMoves(S, now().date, SERVER.whoop?.ext?.prices || {})) save(false);
  const n = now(); const pf = E.portfolio(S, SERVER.whoop?.ext?.prices || {}); const at = SERVER.whoop?.ext?.prices?._at;
  const hasA = E.accountsOf(S).length; let h = header('Finanzas', hasA ? 'Mi dinero' : 'Cartera') + accountsBlock(); if (hasA && !pf.rows.length) return h + `<div class="section">Posiciones <button class="btn sm tint" data-a="pos-add">Añadir</button></div><div class="card empty">Tus ETF y acciones uno a uno, si quieres ver cómo va cada uno.</div>` + recurringBlock();
  h += `<div class="card"><div class="row"><div class="grow"><div class="eyebrow">Valor total</div><div class="display num">${eur(pf.total)}</div><div class="row tiny" style="margin-top:6px;gap:14px">${pf.day != null ? `<span style="color:${pf.day >= 0 ? 'var(--green)' : 'var(--red)'}">Hoy ${pf.day >= 0 ? '+' : ''}${eur(pf.day)} (${pct(pf.dayPct)})</span>` : ''}${pf.pl != null ? `<span>Total ${pf.pl >= 0 ? '+' : ''}${eur(pf.pl)} (${pct(pf.plPct)})</span>` : ''}</div></div><button class="btn sm" data-a="pf-refresh" aria-label="Actualizar precios">${svgS(I.refresh || I.bolt, 16)}</button></div>`;
  const tot = Object.values(pf.by).reduce((a, b) => a + b, 0); const KC = { accion: 'var(--accent)', etf: 'var(--green)', fondo: '#64D2FF', cripto: 'var(--orange)', efectivo: 'var(--label3)' };
  if (tot) h += `<div class="alloc">${Object.entries(pf.by).map(([k, v]) => `<i style="flex:${v};background:${KC[k]}"></i>`).join('')}</div><div class="row tiny" style="flex-wrap:wrap;gap:12px">${Object.entries(pf.by).map(([k, v]) => `<span><span class="dot" style="--c:${KC[k]}"></span> ${KINDS[k]} ${Math.round(v / tot * 100)} %</span>`).join('')}</div>`;
  h += `<div class="tiny" style="margin-top:10px">${at ? `Precios ${ago(at)} · se actualizan cada hora` : 'Los precios se actualizan cada hora'} · Solo datos, no es consejo de inversión.</div></div>`;
  const H = SERVER.whoop?.history || {}; const pts = Object.keys(H).filter(d => H[d].portfolio != null).sort().slice(-90).map(d => ({ label: E.prettyDate(d, { dow: false }), short: d.slice(8), v: H[d].portfolio }));
  if (pts.length >= 2) h += `<div class="section">Evolución <small>${pts.length} días</small></div><div class="card">${lineChart(pts, { unit: ' €' })}</div>`;
  h += `<div class="section">Posiciones <button class="btn sm tint" data-a="pos-add">Añadir</button></div>`;
  h += pf.rows.length ? `<div class="list">${pf.rows.map(r => `<button class="li" style="width:100%;text-align:left" data-a="pos-edit" data-id="${r.id}"><div class="grow"><div style="font-weight:600" class="ellipsis">${esc(r.name || r.symbol || KINDS[r.kind])}</div><div class="sub">${esc(r.symbol || '')}${r.symbol ? ' · ' : ''}${String(r.qty).replace('.', ',')} ${r.kind === 'efectivo' ? '€' : 'uds'}${r.native != null && r.nativeCur !== 'EUR' ? ` · ${r.native.toLocaleString('es-ES', { maximumFractionDigits: 2 })} ${r.nativeCur}` : ''}${SERVER.whoop?.ext?.prices?.[r.symbol]?.error && r.price == null ? ' · <span style="color:var(--red)">sin precio</span>' : ''}</div></div><div style="text-align:right"><b class="num">${eur(r.value)}</b><div class="tiny" style="color:${(r.chg ?? 0) >= 0 ? 'var(--green)' : 'var(--red)'}">${r.chg != null ? pct(r.chg) : r.pl != null ? (r.pl >= 0 ? '+' : '') + eur(r.pl) : ''}</div></div></button>`).join('')}</div>`
    : `<div class="card empty">Añade lo que tienes (acciones, ETF, cripto, fondos o efectivo). Para Revolut, busca el mismo ticker o pon el precio a mano.</div>`;
  h += recurringBlock();
  return h;
}
function posSheet(p) {
  const sh = sheet(`<h3>${p ? 'Editar posición' : 'Añadir posición'}</h3><form data-sheet="pos" data-id="${p?.id || ''}">
    <label class="lab">Tipo</label><select class="field" name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${(p?.kind || 'etf') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="lab">Buscar (nombre o ticker)</label><input class="field" name="q" autocomplete="off" placeholder="MSCI World, Apple, Bitcoin…" value="${esc(p?.name || '')}"><div id="psr" class="olres"></div>
    <div class="grid2"><div><label class="lab">Ticker</label><input class="field" name="symbol" value="${esc(p?.symbol || '')}" placeholder="IWDA.AS"></div><div><label class="lab">Cantidad</label><input class="field" name="qty" type="number" step="any" value="${p?.qty ?? ''}" required></div></div>
    <div class="grid2"><div><label class="lab">Invertido en total (€)</label><input class="field" name="cost" type="number" step="any" value="${p?.cost ?? ''}"></div><div><label class="lab">Precio manual (€, opcional)</label><input class="field" name="price" type="number" step="any" value="${p?.price ?? ''}"></div></div>
    <input type="hidden" name="name" value="${esc(p?.name || '')}"><input type="hidden" name="cgId" value="${esc(p?.cgId || '')}">
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${p ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="pdel">Quitar</button></div>` : ''}</form>`);
  const f = sh.querySelector('form'); let t;
  f.q.oninput = () => { clearTimeout(t); const q = f.q.value.trim(); if (q.length < 2 || f.kind.value === 'efectivo') return; t = setTimeout(async () => { try { const r = await api(`connect/prices/search?q=${encodeURIComponent(q)}&kind=${f.kind.value}`); $('#psr').innerHTML = r.results.map((x, i) => `<button type="button" class="olr" data-i="${i}"><span class="grow"><b>${esc(x.name)}</b><br><span class="tiny">${esc(x.symbol)}${x.exch ? ' · ' + esc(x.exch) : ''} · ${KINDS[x.kind] || ''}</span></span></button>`).join(''); $('#psr').querySelectorAll('.olr').forEach(el => el.onclick = () => { const x = r.results[Number(el.dataset.i)]; f.symbol.value = x.symbol; f.name.value = x.name; f.q.value = x.name; f.cgId.value = x.cgId || ''; if (x.kind && KINDS[x.kind]) f.kind.value = x.kind; $('#psr').innerHTML = ''; }); } catch { $('#psr').innerHTML = '<div class="tiny">No puedo buscar ahora. Escribe el ticker a mano.</div>'; } }, 350); };
  const del = sh.querySelector('#pdel'); if (del) del.onclick = () => { tomb(p.id); S.finance.positions = S.finance.positions.filter(x => x.id !== p.id); closeSheet(); save(); };
}

// ───────── ENTRENO: banco, plan B, sugerencias y músculos ─────────
const MUSCLES = ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Cuádriceps', 'Femoral y glúteo', 'Core', 'Gemelos'];
const GUESS = [[/press cerrado|agarre cerrado/i, ['Tríceps', 'Pecho']], [/press (de )?(hombro|militar)|arnold|lateral|p[aá]jaro|posterior|face pull/i, ['Hombros']], [/jal[oó]n|dominad|remo|pulldown|pull.?up/i, ['Espalda', 'Bíceps']], [/rumano|peso muerto/i, ['Femoral y glúteo', 'Espalda']], [/curl femoral|hip thrust|gl[uú]teo|aductor|abductor/i, ['Femoral y glúteo']], [/extensi[oó]n de cu/i, ['Cuádriceps']], [/sentadilla|prensa|zancada|hack|squat|bulgar|step/i, ['Cuádriceps', 'Femoral y glúteo']], [/tr[ií]ceps|franc[eé]s|dips|patada/i, ['Tríceps']], [/curl|b[ií]ceps/i, ['Bíceps']], [/banca|press|aperturas|fondos|flexiones|push.?up|pec ?deck|cruce/i, ['Pecho', 'Tríceps']], [/plancha|crunch|abdominal|core|rueda|hollow|elevaci[oó]n de piernas/i, ['Core']], [/gemelo|pantorrilla|calf/i, ['Gemelos']]];
function musclesOf(name) { const b = (S.training.bank || []).find(x => x.name.toLowerCase() === String(name).toLowerCase()); if (b?.muscles?.length) return b.muscles; for (const [re, m] of GUESS) if (re.test(name)) return m; return []; }
const BANK_BASE = [['Press banca', 'Pecho,Tríceps', 'gym'], ['Press inclinado con mancuernas', 'Pecho,Hombros', 'mancuernas'], ['Flexiones', 'Pecho,Tríceps', 'peso corporal'], ['Flexiones declinadas', 'Pecho,Hombros', 'peso corporal'], ['Fondos en paralelas', 'Pecho,Tríceps', 'peso corporal'], ['Dominadas', 'Espalda,Bíceps', 'peso corporal'], ['Remo con barra', 'Espalda,Bíceps', 'gym'], ['Remo con mancuerna', 'Espalda', 'mancuernas'], ['Jalón al pecho', 'Espalda,Bíceps', 'gym'], ['Remo invertido en mesa', 'Espalda,Bíceps', 'peso corporal'], ['Remo con goma', 'Espalda', 'gomas'], ['Press militar', 'Hombros,Tríceps', 'gym'], ['Elevaciones laterales', 'Hombros', 'mancuernas'], ['Pike push-up', 'Hombros,Tríceps', 'peso corporal'], ['Face pull con goma', 'Hombros,Espalda', 'gomas'], ['Curl con barra', 'Bíceps', 'gym'], ['Curl martillo', 'Bíceps', 'mancuernas'], ['Curl con goma', 'Bíceps', 'gomas'], ['Extensión de tríceps en polea', 'Tríceps', 'gym'], ['Fondos en banco', 'Tríceps', 'peso corporal'], ['Sentadilla', 'Cuádriceps,Femoral y glúteo', 'gym'], ['Sentadilla goblet', 'Cuádriceps,Femoral y glúteo', 'mancuernas'], ['Sentadilla búlgara', 'Cuádriceps,Femoral y glúteo', 'peso corporal'], ['Zancadas', 'Cuádriceps,Femoral y glúteo', 'peso corporal'], ['Prensa', 'Cuádriceps', 'gym'], ['Peso muerto rumano', 'Femoral y glúteo,Espalda', 'gym'], ['Hip thrust', 'Femoral y glúteo', 'gym'], ['Puente de glúteo a una pierna', 'Femoral y glúteo', 'peso corporal'], ['Curl femoral', 'Femoral y glúteo', 'gym'], ['Plancha', 'Core', 'peso corporal'], ['Plancha lateral', 'Core', 'peso corporal'], ['Elevación de piernas', 'Core', 'peso corporal'], ['Dead bug', 'Core', 'peso corporal'], ['Rueda abdominal', 'Core', 'gym'], ['Elevación de gemelos', 'Gemelos', 'peso corporal'], ['Burpees', 'Cuádriceps,Pecho,Core', 'peso corporal']];
function weekMuscles(n) { const mon = E.mondayOf(n.date); const sets = Object.fromEntries(MUSCLES.map(m => [m, 0])); for (const s of S.training.sessions || []) if (s.date >= mon && s.date <= n.date) for (const e of s.exercises || []) { const k = (e.sets || []).filter(x => Number(x.reps) > 0).length; musclesOf(e.name).forEach((m, i) => { sets[m] = (sets[m] || 0) + (i ? k / 2 : k); }); } return sets; }
// Silueta de atleta. Los músculos de hoy van encendidos; los entrenados se apagan cada día. El corazón late a tu pulso en reposo y el contorno toma el color de tu recuperación
const BODY = {"b":["M0 8C10 8 15.5 15 15 27C14.5 38 8 50 0 52Z","M0 44L9.5 44C9.5 54 11 61 17 64.5C26 69 36 69 45 73C57 78 64 88 65.5 101C68.5 117 73 131 74 147C80 159 82.5 177 83.5 196C84 209 88.5 219 90 231C91 242 87 251 82.5 252C78 252 77.5 243 76.5 234C75.5 224 75.5 215 73.5 206C68 190 62 174 58.5 157C54 143 50.5 128 47.5 116C46.5 136 38 160 32.5 184C32 196 36.5 210 40 225C45.5 246 45.5 272 39.5 298C36.5 311 34.5 322 35 332C38.5 346 38.5 362 33 384C29.5 398 26 408 25.5 417C28 425 31.5 431 29.5 435C25 438 15 438 11.5 434C10.5 428 13.5 422 13.5 415C13.5 400 9 382 9.5 362C9.700 350 14 340 13.5 328C12.5 314 8.5 296 6.5 276C5 260 4 242 2 226L0 224Z"],"f":{"Hombros":["M38.5 74.5C50 74 61 83 64 98C64.5 105 63 110 59.5 114C56 105 52 95 46 88C41.5 84 38.5 80 38.5 74.5Z"],"Pecho":["M2 84C10 76.5 24 75 33 79C42 86 48.5 97 50 108C43 119 27 124 13 119.5C5 117 2 112 2 105Z"],"Bíceps":["M57.5 118C62 113.5 67 114.5 68.5 120C71.5 131 73 141 71.5 150C67.5 157 62.5 153 60 146C56.5 136 53.5 126 57.5 118Z"],"Core":["M2 126C7 123.5 13 124.5 16.5 127L16 138.5C11 140.5 6 140.5 2 139.5Z","M2 143C7 142 12 142.5 15.8 142L15 155C11 157 6 157 2 156.5Z","M2 160C6 159.5 11 160 14.8 159L14.5 173C10 175 6 175 2 174.5Z","M2 178.5C6 178 11 178.5 14.5 177C15 190 11 205 4 217L2 218Z","M20.5 127C30 127 39 122 45.5 117C45 134 37 155 31 175C31 187 32 196 33.5 203C27 207 21 208 17 207C19 195 19.5 180 19 165C19 150 20.5 138 20.5 127Z"],"Cuádriceps":["M38.5 229C44 250 43.5 275 37.5 298C35.5 307 33 314 30.5 316C27 303 27 262 38.5 229Z","M35.5 224C27.5 250 24.5 285 27 312C22.5 313 20 304 18.5 294C13.5 272 13 246 20 226C25 220 32 219.5 35.5 224Z","M12 276C14 290 17.5 305 22 316C20.5 325 14.5 324 13.5 315C11.5 303 10.5 288 12 276Z"],"Gemelos":["M32.5 335C38 350 36.5 366 30.5 388C27 380 26 352 32.5 335Z","M17 338C11 353 11 368 16.5 388C20 374 21 354 17 338Z"]},"k":{"Espalda":["M1.5 58C5 63 9 66 14 68C21 71 28 73 34 75.5C27 82 19 92 14.5 104C11.5 120 7 134 1.5 144Z","M18 105C27 98 38 99 47.5 110C48.5 128 41 152 32 173C22 170 11 161 4.5 149C10.5 137 15 121 18 105Z","M1.5 154C8 164 18 173 30 178C29.5 186 30 191 31 196C21 197 9 201 1.5 208Z"],"Hombros":["M38 75.5C51 74 61 84 64 99C64 105 62 109 59 112C52 103 43 97 31.5 95C31 87 33 80 38 75.5Z"],"Tríceps":["M54 111C59 114 65 113 67.5 118C71.5 130 73 139 72 147C69 154 63 148 59.5 139C55.5 129 52.5 119 54 111Z"],"Femoral y glúteo":["M1.5 213C10 203 24 199 33 203C39 213 43 228 41 241C33 252 13 252 1.5 243Z","M40.5 248C44.5 266 42 292 35.5 319C30 317 27.5 303 26.5 288C26 270 29 255 40.5 248Z","M22.5 253C22 273 22 296 24.5 319C19 322 15.5 315 14 303C11 284 8.5 266 9 250C13 252 18 253 22.5 253Z"],"Gemelos":["M33 332C39.5 347 38.5 364 31 383C26 379 24 361 25 343C27 336 30 332 33 332Z","M21 336C23 352 22 370 18 387C12 375 10.5 356 15 340C17 336 19 335 21 336Z"]}};
function bodyFig(p, n, mini) {
  const { heat, today } = E.muscleHeat(S, n.date, ctx(), musclesOf, p); const W = SERVER.whoop, rec = W?.recovery?.date === n.date ? W.recovery : null; const tone = !rec ? '' : rec.score < 34 ? 'var(--red)' : rec.score < 67 ? 'var(--orange)' : 'var(--green)';
  const two = (L) => L.map(d => `<path d="${d}"/><path transform="scale(-1 1)" d="${d}"/>`).join('');
  const fig = (M, t, front) => `<svg viewBox="-98 0 196 444" role="img" aria-label="${t}">${tone ? `<g class="aura" style="stroke:${tone}">${two(BODY.b)}</g>` : ''}<g class="bod">${two(BODY.b)}</g>${Object.entries(M).map(([m, L]) => { const hoy = today[m] && !(heat[m] >= .99), v = Math.max((heat[m] || 0) ** 1.6, today[m] || 0); return `<g class="mus${hoy ? ' hoy' : ''}" ${v ? `style="fill:var(--mc);fill-opacity:${(.14 + .86 * v).toFixed(2)}"` : ''}><title>${m}</title>${two(L)}</g>`; }).join('')}${front && rec?.rhr ? `<path class="heart" d="M10 109C2 102 0 98 0 94.500C0 91 2.500 89 5 89C7.200 89 9 90.300 10 92.300C11 90.300 12.800 89 15 89C17.500 89 20 91 20 94.500C20 98 18 102 10 109Z" style="animation-duration:${(60 / rec.rhr).toFixed(2)}s"/>` : ''}</svg>`;
  return `<span class="bodymap${mini ? ' mini' : ''}">${fig(BODY.f, 'Músculos de frente', true)}${fig(BODY.k, 'Músculos de espaldas')}</span>`;
}
// Solo lo que toca hoy, con el peso de cada ejercicio
function gymToday(p, n) {
  const { g, r, main } = todayMove(p); const R = g && routineById(g.routineId); const W = SERVER.whoop, rec = W?.recovery?.date === n.date ? W.recovery : null, sl = W?.sleep?.date === n.date ? W.sleep : null; const done = main && E.isDoneLike(main.status);
  const facts = [rec && `Recuperación <b class="num">${nf(rec.score)} %</b>`, rec?.rhr && `Pulso <b class="num">${nf(rec.rhr)}</b>`, sl && `Sueño <b class="num">${nf(sl.hours)} h</b>`].filter(Boolean);
  return `<section class="gymd" style="--c:${fc('fisico')}"><div class="row"><div class="grow"><h2>${main ? esc(main.title) : 'Hoy, descanso'}</h2>${main ? `<span class="sub">${done ? 'Hecho' : `Hoy a las ${E.fmt(main.start)}`}${g && r ? `. Después, ${esc(r.title.replace(/^.* · /, '').toLowerCase())} a las ${E.fmt(r.start)}` : ''}</span>` : ''}</div></div>${bodyFig(p, n)}${facts.length ? `<div class="hday">${facts.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
    ${R && !done ? `<button class="btn block" data-a="session">Apuntar pesos</button>` : ''}</section>`;
}
// Fuerza estimada (fórmula de Epley) de la mejor serie de cada sesión
function strengthTrend() {
  const by = {}; for (const x of [...(S.training.sessions || [])].sort((a, b) => a.date.localeCompare(b.date))) for (const e of x.exercises || []) { const k = E.exOf(e.name).name; let top = null; for (const st of e.sets || []) { const kg = Number(st.kg), r = Number(st.reps); if (!kg || !r || r > 15) continue; const v = kg * (1 + r / 30); if (!top || v > top.v) top = { v, kg, r, date: x.date }; } if (top) (by[k] ??= []).push(top); }
  return Object.entries(by).map(([n, L]) => ({ n, L, best: L.reduce((a, b) => b.v > a.v ? b : a), pct: L.length > 1 ? Math.round((L.at(-1).v / L[0].v - 1) * 100) : null })).sort((a, b) => b.L.length - a.L.length || b.best.v - a.best.v);
}
function progressionTips() {
  const by = {}; for (const s of S.training.sessions || []) for (const e of s.exercises || []) { const st = (e.sets || []).filter(x => Number(x.reps) > 0); if (st.length) (by[e.name] ??= []).push({ date: s.date, top: Math.max(...st.map(x => Number(x.kg) || 0)), reps: st.map(x => Number(x.reps)), minReps: Math.min(...st.map(x => Number(x.reps))) }); }
  const tips = [];
  for (const [name, L] of Object.entries(by)) {
    const a = L.at(-1), b = L.at(-2), c = L.at(-3); if (!a || !b) continue;
    if (a.top === b.top && a.minReps >= 10 && b.minReps >= 10 && a.top > 0) tips.push({ name, t: `Sube a ${String(a.top + (a.top >= 40 ? 2.5 : 1)).replace('.', ',')} kg`, why: `Dos sesiones con todas las series de ${a.minReps}+ repeticiones a ${String(a.top).replace('.', ',')} kg`, good: true });
    else if (c && a.top <= b.top && b.top <= c.top && Math.max(...a.reps) <= Math.max(...c.reps)) tips.push({ name, t: 'Cambia la variante o haz una semana de descarga', why: 'Tres sesiones sin subir peso ni repeticiones' });
    else if (a.top === 0 && a.minReps >= 15) tips.push({ name, t: 'Hazlo más difícil: lastre, tempo lento o variante', why: `Llegas a ${a.minReps} repeticiones en todas las series`, good: true });
  }
  return tips.slice(0, 6);
}
function planBSheet(d) {
  const p = plan(d); const g = p.blocks.find(b => b.kind === 'gym'); const R = (S.training.routines || []).filter(r => r.where && r.where !== 'gym');
  const want = new Set((routineById(g?.routineId)?.exercises || []).flatMap(musclesOf)); const pool = (S.training.bank || []).filter(x => x.equip !== 'gym');
  const gen = pool.filter(x => !want.size || x.muscles.some(m => want.has(m))).slice(0, 6);
  sheet(`<h3>Plan B para hoy</h3><div class="sub" style="margin-bottom:12px">Cambia el entreno de hoy por otro que puedas hacer donde estés.</div><div class="list">${R.map(r => `<button class="li" style="width:100%;text-align:left" data-a="planb-set" data-id="${r.id}" data-d="${d}"><div class="grow"><b>${esc(r.name)}</b><div class="sub ellipsis">${esc((r.exercises || []).join(' · '))}</div></div><span class="tag">${esc(r.where)}</span></button>`).join('')}
    ${gen.length ? `<button class="li" style="width:100%;text-align:left" data-a="planb-gen" data-d="${d}"><div class="grow"><b>Generar con mi banco</b><div class="sub ellipsis">${esc(gen.map(x => x.name).join(' · '))}</div></div><span class="tag g">sin gym</span></button>` : ''}
    ${!R.length && !gen.length ? `<div class="empty">Crea una rutina «En casa» u «Hotel», o añade ejercicios sin máquinas al banco.</div>` : ''}${S.planB?.[d] ? `<button class="li" style="width:100%;text-align:left" data-a="planb-clear" data-d="${d}"><div class="grow">Volver a la rutina normal</div></button>` : ''}</div>`);
}
const routineById = (id) => (S.training.routines || []).find(r => r.id === id);
function bankSheet(x) {
  const sh = sheet(`<h3>${x ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h3><form data-sheet="bank" data-id="${x?.id || ''}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(x?.name || '')}" required>
    <label class="lab">Músculos</label><div class="chips wrap" id="bm">${MUSCLES.map(m => `<button type="button" class="chip ${x?.muscles?.includes(m) ? 'on' : ''}" data-m="${m}">${m}</button>`).join('')}</div><input type="hidden" name="muscles" value="${esc((x?.muscles || []).join(','))}">
    <label class="lab">Material</label><select class="field" name="equip">${['gym', 'mancuernas', 'gomas', 'peso corporal'].map(e => `<option ${x?.equip === e ? 'selected' : ''}>${e}</option>`).join('')}</select>
    <label class="lab">Notas (técnica, variante…)</label><input class="field" name="notes" value="${esc(x?.notes || '')}">
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${x ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="bdel2">Quitar</button></div>` : ''}</form>`);
  const f = sh.querySelector('form'); sh.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { b.classList.toggle('on'); f.muscles.value = [...sh.querySelectorAll('[data-m].on')].map(z => z.dataset.m).join(','); });
  const del = sh.querySelector('#bdel2'); if (del) del.onclick = () => { tomb(x.id); S.training.bank = S.training.bank.filter(z => z.id !== x.id); closeSheet(); save(); };
}
function entrenoExtras() {
  const n = now(); const T = S.training; let h = '';
  const ms = weekMuscles(n); const any = Object.values(ms).some(Boolean);
  h += `<div class="section">Series por músculo <small>esta semana</small></div><div class="card">${MUSCLES.map(m => { const v = ms[m] || 0; return `<div class="mrow"><span>${m}</span><div class="mtrack"><i class="mzone"></i><i class="mfill" style="width:${Math.min(100, v / 22 * 100)}%;background:${v >= 10 ? 'var(--green)' : v ? 'var(--accent)' : 'transparent'}"></i></div><b class="num">${nf(v)}</b></div>`; }).join('')}</div>`;
  const tips = progressionTips(); if (tips.length) h += `<div class="section">Sugerencias</div><div class="list">${tips.map(t => `<div class="li"><span class="dot" style="--c:${t.good ? 'var(--green)' : 'var(--orange)'}"></span><div class="grow"><b>${esc(t.name)}</b> · ${esc(t.t)}<div class="sub">${esc(t.why)}</div></div></div>`).join('')}</div>`;
  const bank = (T.bank || []).filter(x => !S.deleted?.[x.id]);
  h += `<div class="section">Banco de ejercicios <button class="btn sm tint" data-a="bank-new">Añadir</button></div>`;
  if (!bank.length) h += `<div class="card empty" style="text-align:left">Tus ejercicios con músculos y material. Sirven para ver qué trabajas y para el plan B cuando no puedes ir al gym.<div class="btns" style="margin-top:12px"><button class="btn sm" data-a="bank-base">Importar una base de ${BANK_BASE.length} ejercicios</button></div></div>`;
  else { const eqs = ['peso corporal', 'gomas', 'mancuernas', 'gym']; h += `<div class="list">${eqs.map(e => { const L = bank.filter(x => x.equip === e); return L.length ? `<details class="li bankg"><summary class="row" style="width:100%"><div class="grow"><b style="text-transform:capitalize">${e}</b> <span class="tiny">${L.length}</span></div><span class="chev">›</span></summary><div class="bankl">${L.map(x => `<button class="srow" style="width:100%;text-align:left" data-a="bank-edit" data-id="${x.id}"><span class="grow">${esc(x.name)}</span><span class="tiny">${esc(x.muscles.join(', '))}</span></button>`).join('')}</div></details>` : ''; }).join('')}</div>`; }
  return h;
}

// ───────── DIETAS GUARDADAS ─────────
function dietsBlock() {
  const D = (S.diets || []).filter(x => !S.deleted?.[x.id]); const fasts = (S.programs || []).filter(p => p.type === 'fast' && !S.deleted?.[p.id]);
  let h = `<div class="section">Mis dietas <button class="btn sm tint" data-a="diet-save">Guardar la actual</button></div>`;
  h += D.length ? `<div class="list">${D.map(x => `<div class="li"><div class="grow"><b>${esc(x.name)}</b><div class="sub">${esc(x.goal || '')}${x.targets?.kcal ? ' · ' + x.targets.kcal + ' kcal' : ''}${x.targets?.protein ? ' · ' + x.targets.protein + ' g prot.' : ''} · ${(x.meals || []).length} comidas</div></div>${S.nutrition.activeDiet === x.id ? '<span class="tag g">En uso</span>' : `<button class="btn sm" data-a="diet-use" data-id="${x.id}">Usar</button>`}<button class="btn sm" data-a="diet-days" data-id="${x.id}">Unos días</button><button class="btn sm" data-a="diet-del" data-id="${x.id}" aria-label="Quitar">${svgS(I.x || I.close || I.check, 14)}</button></div>`).join('')}</div>`
    : `<div class="card empty">Guarda tu dieta de ahora (comidas y objetivos) con un nombre: volumen, definición, exámenes… y cambia entre ellas con un toque.</div>`;
  { const DP = (S.dietPlan || []).filter(p => !S.deleted?.[p.id] && p.to >= now().date); if (DP.length) h += `<div class="list" style="margin-top:10px">${DP.map(p => `<div class="li"><div class="grow"><b>${esc(D.find(x => x.id === p.dietId)?.name || 'Dieta')}</b><div class="sub">Del ${E.prettyDate(p.from, { dow: false })} al ${E.prettyDate(p.to, { dow: false })}</div></div><button class="btn sm" data-a="dietplan-del" data-id="${p.id}">Quitar</button></div>`).join('')}</div>`; }
  h += `<div class="list" style="margin-top:10px"><button class="li" style="width:100%;text-align:left" data-a="${fasts.length ? 'prog-edit' : 'prog-new'}" data-id="${fasts[0]?.id || ''}" data-v="fast"><span class="pe sm">${icoK('bowl')}</span><div class="grow">Ayuno<div class="sub">${fasts.length ? esc(fasts[0].title) + (fasts[0].active === false ? ' · en pausa' : '') : 'Sin cena o ventana de comidas'}</div></div><span class="chev">›</span></button></div>`;
  return h;
}

// ───────── TIRA DE LA SEMANA (widget) ─────────
function weekStrip(n) {
  const mon = E.mondayOf(n.date); let h = '';
  for (let i = 0; i < 7; i++) { const d = E.addDays(mon, i); const p = plan(d); const cb = p.blocks.filter(b => b.checkable && b.kind !== 'plan'); const dn = cb.filter(b => E.isDoneLike(b.status)).length; const k = Math.min(5, cb.length);
    const dots = Array.from({ length: k }, (_, j) => `<i class="${j < Math.round(dn / (cb.length || 1) * k) ? 'on' : d < n.date ? 'miss' : ''}"></i>`).join('');
    h += `<button class="sday ${d === n.date ? 'today' : ''} ${d < n.date ? 'past' : ''}" data-a="day" data-d="${d}"><span>${d === n.date ? 'Hoy' : DOWS[i]}</span><b class="${E.officialDay(S, d)?.holiday ? 'hol' : ''}">${Number(d.slice(8))}</b><div class="sdots">${dots || '<i class="none"></i>'}</div></button>`; }
  return `<div class="strip">${h}</div>`;
}

// ───────── POR QUÉ ESTÁ AQUÍ ESTE BLOQUE ─────────
function explainBlock(b, d) {
  const p = plan(d); const id = b.id; const W = SERVER.whoop; const rec = p.recovery?.score;
  const tail = [p.mode === 'examen' ? 'semana de examen: lo demás se recorta' : null, p.load === 'lleno' ? 'marcaste el día como lleno' : null, rec != null ? `recuperación ${rec} %` : null].filter(Boolean);
  let t = '';
  if (id === 'wake') t = 'Tu hora objetivo de despertar para hoy (va adelantándose hasta la que marcaste).';
  else if (id === 'sleep') t = `Para dormir ${String(Math.round(E.sleepWant(S, d, ctx()) * 10) / 10).replace('.', ',')} h${S.profile?.sleepAuto ? ', lo que te pide Whoop,' : ''} antes de levantarte mañana a las ${p.nextWake != null ? E.fmt(p.nextWake % 1440) : '—'}.`;
  else if (id === 'close') t = 'El cierre diario: marcas lo hecho y vacías la cabeza antes de dormir.';
  else if (id === 'gym') t = S.planB?.[d] ? 'Plan B de hoy: cambiaste el gym por otra rutina.' : `Tu semana tipo pone ${b.title} los ${E.DOWS[E.isoDow(d) - 1]}.`;
  else if (id.startsWith('comp:')) t = 'Compensación: esta semana te falta una sesión de las que planificaste.';
  else if (id.startsWith('goal:')) t = 'Lo pone uno de tus objetivos de Whoop, que va por detrás.';
  else if (id.startsWith('study:x:')) t = 'Preparación del examen que tienes cerca.';
  else if (/^study:[^:]+:\d+$/.test(id)) t = 'Sesión repartida antes de un examen o parcial apuntado.';
  else if (id.startsWith('study:rep:')) t = `Repaso de lo que diste, por la mañana si cabe. Los minutos salen de tus notas: más en lo que llevas peor, menos en lo que llevas bien.`;
  else if (id.startsWith('study:')) t = 'Estudio diario para llevar las asignaturas al día.';
  else if (id.startsWith('task:') || id.startsWith('due:')) t = 'Una entrega o tarea con fecha cercana.';
  else if (id.startsWith('habit:')) t = 'Uno de tus hábitos para este día.';
  else if (id.startsWith('proj:')) t = 'La cadencia que diste a este proyecto.';
  else if (id === 'aptitud') t = 'Tu habilidad del mes, con su hueco reservado.';
  else if (id.startsWith('prog:')) { const pr = (S.programs || []).find(x => x.id === b.programId); t = pr ? `Programa «${pr.title}» (${E.PROGRAM_TYPES[pr.type]?.name.toLowerCase()}).` : 'De uno de tus programas.'; if (b.kind === 'run') { const rw = E.runWeek(S, pr, d, ctx()); t += ` Semana ${rw.wk}${rw.total ? ' de ' + rw.total : ''}${rw.target ? `, ${String(rw.target).replace('.', ',')} km objetivo` : ''}.`; } }
  else if (id.startsWith('meet')) t = 'De tu agenda: reuniones y entrevistas traen preparación y seguimiento.';
  else if (id.startsWith('dele:')) t = 'Algo que delegaste: toca preguntar.';
  else if (id.startsWith('fin:')) t = 'Un movimiento periódico que te marcaste.';
  else if (b.kind === 'class') t = 'Tu horario de clases del cuatrimestre.';
  else if (b.kind === 'commute') t = 'Trayecto calculado con tu tiempo de viaje.';
  else if (b.kind === 'meal') t = E.mod(S, 'nutrition') && (S.nutrition.meals || []).length ? 'De tu dieta.' : 'Hueco para comer entre lo demás.';
  else t = 'Lo pusiste tú o viene de tu calendario.';
  return t + (tail.length && b.checkable ? ` Hoy: ${tail.join(' · ')}.` : '');
}

// ───────── NOTAS ─────────
// La nota de un examen vive en Notas: la asignatura con su parte «Final» o «Parcial»
function examGrade(t) { const sb = (S.grades?.subjects || []).find(x => !S.deleted?.[x.id] && E.norm(x.name) === E.norm(t.subject || t.title)); const it = sb?.items?.find(i => i.examId === t.id) || sb?.items?.find(i => E.norm(i.name).startsWith(t.type === 'parcial' ? 'parcial' : 'final') || E.norm(i.name).startsWith('examen')); return it?.grade ?? null; }
function examGradeSheet(t) {
  const name = t.subject || t.title; const sb = (S.grades?.subjects || []).find(x => !S.deleted?.[x.id] && E.norm(x.name) === E.norm(name));
  sheet(`<h3>${esc(name)}</h3><div class="sub">${t.type === 'parcial' ? 'Parcial' : 'Examen'} del ${E.prettyDate(t.date, { dow: false })}. ${sb ? 'La guardo en tus notas de esta asignatura.' : 'Creo la asignatura en Notas; luego ajustas los porcentajes.'}</div>
    <form data-sheet="examgrade" data-id="${t.id}"><label class="lab">Nota (0–10)</label><input class="field" name="g" inputmode="decimal" placeholder="7,5" autofocus>
    <div style="margin-top:18px"><button class="btn primary block">Guardar nota</button></div><div style="margin-top:10px"><button type="button" class="btn block" id="egl">Aún no la sé</button></div></form>`);
  $('#egl').onclick = () => { t.gradeAsked = true; t.updatedAt = Date.now(); closeSheet(); save(); };
}
function viewNotas() {
  const G = S.grades?.subjects?.filter(x => !S.deleted?.[x.id]) || []; const gp = E.gpa(S); const n = now();
  let h = header('Estudios', 'Notas');
  h += `<div class="card"><div class="kv"><div><b>${gp.current != null ? String(gp.current).replace('.', ',') : '—'}</b><span>media actual</span></div><div><b>${gp.final != null ? String(gp.final).replace('.', ',') : '—'}</b><span>media cerrada</span></div><div><b>${G.length}</b><span>asignaturas</span></div></div></div>`;
  if (!G.length) { const t = E.activeTerm(S, n.date); h += `<div class="card empty" style="text-align:left">Añade cada asignatura con sus porcentajes (parcial, prácticas, final…) y tu nota objetivo. Según metas notas te digo qué necesitas en lo que queda.${t?.subjects?.length ? `<div class="btns" style="margin-top:12px"><button class="btn sm tint" data-a="gr-fromterm">Crear desde mis ${t.subjects.length} asignaturas</button></div>` : ''}</div>`; }
  for (const sb of G) {
    const g = E.subjectGrade(sb); const state = g.final != null ? (g.final >= g.target ? 'ok' : g.final >= 5 ? 'meh' : 'bad') : g.need == null ? '' : g.need > 10 ? 'bad' : g.need <= 0 ? 'ok' : g.need >= 8.5 ? 'meh' : 'ok';
    h += `<div class="card subj"><div class="row"><div class="grow"><b style="font-size:18px">${esc(sb.name)}</b><div class="tiny">${sb.credits || 6} créditos</div></div><button class="btn sm" data-a="gr-edit" data-id="${sb.id}">Editar</button></div>
      <div class="gbar">${(sb.items || []).map(it => `<i style="flex:${Number(it.weight) || 0}" class="${it.grade != null && it.grade !== '' ? (Number(it.grade) >= 5 ? 'ok' : 'bad') : ''}" title="${esc(it.name)}"></i>`).join('')}</div>
      <div class="gitems">${(sb.items || []).map(it => `<label class="gi"><span>${esc(it.name)}${Number(it.weight) ? ` · ${it.weight} %` : ''}${it.min ? ` · mín. ${it.min}` : ''}</span><input class="gin num" type="text" inputmode="decimal" placeholder="—" data-gr="${sb.id}:${it.id}" value="${it.grade != null && it.grade !== '' ? String(it.grade).replace('.', ',') : ''}" aria-label="Nota de ${esc(it.name)}"></label>`).join('') || `<div class="tiny">Añade cómo se evalúa en «Editar».</div>`}</div>
      <div class="gverdict ${state}">${g.final != null ? `Nota final: <b>${String(g.final).replace('.', ',')}</b>` : g.need == null ? 'Añade porcentajes' : g.need > 10 ? `Para un ${g.target} necesitarías ${String(g.need).replace('.', ',')} en lo que queda: no llega. Para aprobar: ${String(Math.max(0, Math.round((5 - g.pts) / (g.rem / 100) * 100) / 100)).replace('.', ',')}.` : g.need <= 0 ? `Tu ${g.target} está asegurado. Llevas ${String(g.pts).replace('.', ',')} puntos.` : `Necesitas un <b>${String(g.need).replace('.', ',')}</b> de media en el ${g.rem} % que queda.`}${g.failsMin.length ? ` · Ojo: ${g.failsMin.map(x => x.name).join(', ')} por debajo del mínimo.` : ''}${!g.weightsOk ? ` · Los porcentajes suman ${g.W} %.` : ''}</div>
      ${(sb.sims || []).length ? `<div class="tiny" style="margin-top:8px">Simulacros: ${sb.sims.slice(-4).map(x => String(x.grade).replace('.', ',')).join(' · ')}</div>` : ''}</div>`;
  }
  h += `<div class="btns" style="margin-top:12px"><button class="btn tint" data-a="gr-new">Añadir asignatura</button><button class="btn" data-a="sim-go">Simulacro de examen</button></div>`;
  return h;
}
const giRow = (it) => `<div class="girow" data-iid="${it.id || ''}"><input class="field" name="in" placeholder="Parcial" value="${esc(it.name || '')}"><input class="field" name="iw" inputmode="decimal" placeholder="%" value="${it.weight ?? ''}"><input class="field" name="im" inputmode="decimal" placeholder="mín." value="${it.min ?? ''}"><button type="button" class="gidel" aria-label="Quitar">×</button></div>`;
function gradeSheet(sb) {
  const items = sb?.items?.length ? sb.items : [{ name: 'Parcial', weight: 30 }, { name: 'Prácticas', weight: 20 }, { name: 'Final', weight: 50, min: 4 }];
  sheet(`<h3>${sb ? 'Editar asignatura' : 'Nueva asignatura'}</h3><form data-sheet="grade" data-id="${sb?.id || ''}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(sb?.name || '')}" required>
    <div class="grid2"><div><label class="lab">Créditos</label><input class="field" type="number" name="credits" value="${sb?.credits || 6}"></div><div><label class="lab">Nota objetivo</label><input class="field" type="number" step="0.1" name="target" value="${sb?.target || 7}"></div></div>
    <label class="lab">Cómo se evalúa</label><div class="girows" id="girows">${items.map(it => giRow(it)).join('')}</div>
    <div class="row" style="margin-top:8px"><button type="button" class="btn sm tint" id="giadd">Añadir parte</button><span class="tiny right" id="gisum"></span></div><div class="tiny" style="margin-top:6px">El % de cada parte y, si la hay, la nota mínima para que haga media.</div>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${sb ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="gdel">Quitar</button></div>` : ''}</form>`);
  const sum = () => { const t = [...document.querySelectorAll('#girows [name="iw"]')].reduce((a, x) => a + (Number(String(x.value).replace(',', '.')) || 0), 0); const e = $('#gisum'); if (e) { e.textContent = `Suma ${t} %`; e.style.color = t === 100 ? 'var(--green)' : 'var(--orange)'; } };
  $('#girows').addEventListener('input', sum); sum(); $('#giadd').onclick = () => { $('#girows').insertAdjacentHTML('beforeend', giRow({ name: '', weight: '' })); sum(); };
  $('#girows').addEventListener('click', (e) => { const x = e.target.closest('.gidel'); if (x) { x.closest('.girow').remove(); sum(); } });
  const del = document.querySelector('#gdel'); if (del) del.onclick = () => { tomb(sb.id); S.grades.subjects = S.grades.subjects.filter(x => x.id !== sb.id); closeSheet(); save(); };
}

// ───────── AGENDA ─────────
function viewAgenda() {
  const n = now(); let h = header('Recordatorios, reuniones y viajes', 'Agenda');
  const M = (S.meetings || []).filter(m => !S.deleted?.[m.id]).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const pend = M.filter(m => !m.followed && (m.date < n.date || (m.date === n.date && E.hm(m.start) + (Number(m.minutes) || 60) <= n.min)));
  h += remindersBlock(n);
  if (pend.length) h += `<div class="section">Pendiente de seguimiento</div><div class="list">${pend.map(m => `<button class="li" style="width:100%;text-align:left" data-a="meet-follow" data-id="${m.id}"><span class="dot" style="--c:var(--orange)"></span><div class="grow"><b>${esc(meetLbl(m))}</b><div class="sub">${E.prettyDate(m.date)} · ¿algo nuevo? tareas, delegado, próximos pasos</div></div><span class="chev">›</span></button>`).join('')}</div>`;
  const up = M.filter(m => m.date >= n.date && !pend.includes(m));
  h += `<div class="section">Reuniones y entrevistas <button class="btn sm tint" data-a="meet-new">Añadir</button></div>`;
  h += up.length ? `<div class="list">${up.slice(0, 12).map(m => `<button class="li" style="width:100%;text-align:left" data-a="meet-edit" data-id="${m.id}"><div class="grow"><b>${esc(meetLbl(m))}</b><div class="sub">${E.prettyDate(m.date)} · ${m.start}${m.kind === 'entrevista' ? ' · preparación el día antes' : ''}</div></div><span class="chev">›</span></button>`).join('')}</div>` : `<div class="card empty">Escribe en Hoy «entrevista con JP Morgan el jueves a las 10» y aparece aquí con su preparación y su seguimiento.</div>`;
  const D = E.delegatedOpen(S);
  h += `<div class="section">Delegado <button class="btn sm tint" data-a="dele-new">Añadir</button></div>`;
  h += D.length ? `<div class="list">${D.map(x => `<div class="li"><button class="check" data-a="dele-done" data-id="${x.id}" aria-label="Hecho"></button><div class="grow"><b>${esc(x.who)}</b> · ${esc(x.what)}<div class="sub">${x.due ? (x.due < n.date ? 'Pasado: ' : 'Preguntar el ') + E.prettyDate(x.due, { dow: false }) : 'Sin fecha'}</div></div></div>`).join('')}</div>` : `<div class="card empty">«delegar a Marta: diapositivas del caso» y te recuerdo preguntar.</div>`;
  const T = (S.trips || []).filter(t => !S.deleted?.[t.id] && t.to >= n.date).sort((a, b) => a.from.localeCompare(b.from));
  h += `<div class="section">Viajes <button class="btn sm tint" data-a="trip-new">Añadir</button></div>`;
  h += T.length ? T.map(t => { const left = (t.packing || []).filter(x => !x.done).length; return `<div class="card"><div class="row"><div class="grow"><b style="font-size:18px">${esc(t.dest)}</b><div class="tiny">${E.prettyDate(t.from, { dow: false })} – ${E.prettyDate(t.to, { dow: false })} · modo viaje${t.routineId ? ' · rutina de hotel' : ''}</div></div><button class="btn sm" data-a="trip-edit" data-id="${t.id}">Editar</button></div>${(t.packing || []).length ? `<div class="pack">${t.packing.map(x => `<button class="pk ${x.done ? 'on' : ''}" data-a="pack-tick" data-id="${t.id}" data-v="${x.id}">${esc(x.t)}</button>`).join('')}</div><div class="tiny" style="margin-top:6px">${left ? `Faltan ${left}` : 'Maleta lista'}</div>` : ''}</div>`; }).join('') : `<div class="card empty">Destino y fechas: esos días quito clases y trayectos, te pongo la rutina de hotel y te recuerdo la maleta el día antes.</div>`;
  const Gf = (S.gifts || []).filter(g => !S.deleted?.[g.id] && !g.bought);
  h += `<div class="section">Regalos <button class="btn sm tint" data-a="gift-new">Añadir</button></div>`;
  h += Gf.length ? `<div class="list">${Gf.map(g => `<div class="li"><button class="check" data-a="gift-done" data-id="${g.id}" aria-label="Comprado"></button><div class="grow"><b>${esc(g.who)}</b>${g.idea ? ' · ' + esc(g.idea) : ''}<div class="sub">${g.occasion ? esc(g.occasion) + ' · ' : ''}${g.date ? E.prettyDate(g.date, { dow: false }) : 'sin fecha'}</div></div><button class="btn sm" data-a="gift-edit" data-id="${g.id}">Editar</button></div>`).join('')}</div>` : `<div class="card empty">«regalo para mamá: libro de cocina». Con fecha, te aviso una semana antes.</div>`;
  return h;
}
const meetLbl = (m) => `${{ entrevista: 'Entrevista', llamada: 'Llamada', reunion: 'Reunión' }[m.kind || 'reunion']}${m.with ? ' · ' + m.with : ''}`;
function meetSheet(m) {
  sheet(`<h3>${m ? 'Editar' : 'Nueva reunión'}</h3><form data-sheet="meet" data-id="${m?.id || ''}"><div class="grid2"><div><label class="lab">Tipo</label><select class="field" name="kind">${[['reunion', 'Reunión'], ['entrevista', 'Entrevista'], ['llamada', 'Llamada']].map(([k, l]) => `<option value="${k}" ${(m?.kind || 'reunion') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label class="lab">Con</label><input class="field" name="with" value="${esc(m?.with || '')}"></div></div>
    <div class="grid2"><div><label class="lab">Día</label><input class="field" type="date" name="date" value="${m?.date || now().date}" required></div><div><label class="lab">Hora</label><input class="field" type="time" name="start" value="${m?.start || '10:00'}" required></div></div>
    <label class="lab">Duración (min)</label><input class="field" type="number" name="minutes" value="${m?.minutes || 60}"><label class="lab">Preparación</label><input class="field" name="prep" value="${esc(m?.prep || '')}" placeholder="Objetivo, preguntas, documentos">
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${m ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="mdel2">Quitar</button></div>` : ''}</form>`);
  const del = document.querySelector('#mdel2'); if (del) del.onclick = () => { tomb(m.id); S.meetings = S.meetings.filter(x => x.id !== m.id); closeSheet(); save(); };
}
function followSheet(m) {
  sheet(`<h3>${esc(meetLbl(m))}</h3><div class="sub">¿Ha salido algo nuevo? Lo que escribas va a tu plan.</div><form data-sheet="follow" data-id="${m.id}">
    <label class="lab">Notas y decisiones</label><textarea class="field" name="notes" style="min-height:80px">${esc(m.notes || '')}</textarea>
    <label class="lab">Tareas tuyas (una por línea, con fecha si la hay)</label><textarea class="field" name="tasks" placeholder="enviar propuesta el viernes&#10;preparar números para el lunes"></textarea>
    <label class="lab">Delegado (persona: qué · fecha opcional)</label><textarea class="field" name="dele" placeholder="Marta: diapositivas del caso el jueves"></textarea>
    ${m.kind === 'entrevista' ? `<label class="lab">¿Cómo fue? (1–5)</label><input class="field" type="number" min="1" max="5" name="rate" value="${m.rate || ''}">` : ''}
    <div style="margin-top:18px"><button class="btn primary block">Guardar y cerrar</button></div><div style="margin-top:10px"><button type="button" class="btn block" id="fnone">No hay nada nuevo</button></div></form>`);
  document.querySelector('#fnone').onclick = () => { m.followed = true; m.updatedAt = Date.now(); const d0 = m.date; S.log ??= {}; E.setBlock(S, d0, `meetf:${m.id}`, 'done'); closeSheet(); save(); };
}
function tripSheet(t) {
  const R = (S.training?.routines || []).filter(r => r.where && r.where !== 'gym');
  sheet(`<h3>${t ? 'Editar viaje' : 'Nuevo viaje'}</h3><form data-sheet="trip" data-id="${t?.id || ''}"><label class="lab">Destino</label><input class="field" name="dest" value="${esc(t?.dest || '')}" required>
    <div class="grid2"><div><label class="lab">Desde</label><input class="field" type="date" name="from" value="${t?.from || ''}" required></div><div><label class="lab">Hasta</label><input class="field" type="date" name="to" value="${t?.to || ''}" required></div></div>
    <label class="lab">Rutina para esos días</label><select class="field" name="routineId"><option value="">Ninguna</option>${R.map(r => `<option value="${r.id}" ${t?.routineId === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
    <label class="lab">Lista de maleta (una cosa por línea)</label><textarea class="field" name="packing" style="min-height:120px">${esc(((t?.packing?.length ? t.packing.map(x => x.t) : S.packingTemplate) || ['Cargador', 'Documentación', 'Ropa de entreno', 'Neceser']).join('\n'))}</textarea>
    <div class="li" style="padding:12px 0 0"><div class="grow">Guardar esta lista para próximos viajes</div><input class="toggle" type="checkbox" name="tpl"></div>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${t ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="tdel">Quitar</button></div>` : ''}</form>`);
  const del = document.querySelector('#tdel'); if (del) del.onclick = () => { tomb(t.id); S.trips = S.trips.filter(x => x.id !== t.id); closeSheet(); save(); };
}
function giftSheet(g) {
  sheet(`<h3>${g ? 'Editar regalo' : 'Idea de regalo'}</h3><form data-sheet="gift" data-id="${g?.id || ''}"><div class="grid2"><div><label class="lab">Para</label><input class="field" name="who" value="${esc(g?.who || '')}" required></div><div><label class="lab">Ocasión</label><input class="field" name="occasion" value="${esc(g?.occasion || '')}" placeholder="Cumpleaños"></div></div>
    <label class="lab">Idea</label><input class="field" name="idea" value="${esc(g?.idea || '')}"><label class="lab">Fecha (opcional)</label><input class="field" type="date" name="date" value="${g?.date || ''}">
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div></form>`);
}

// ───────── MOVIMIENTOS PERIÓDICOS ─────────
const RK = { aportacion: 'Aportación', ahorro: 'Ahorro', ingreso: 'Ingreso', gasto: 'Pago fijo' };
function recurringBlock() {
  const n = now(); const R = (S.finance?.recurring || []).filter(r => !S.deleted?.[r.id]); const mm = E.moneyMonth(S, n.date);
  let h = `<div class="section">Movimientos periódicos <button class="btn sm tint" data-a="frec-new">Añadir</button></div>`;
  h += `<div class="card"><div class="kv"><div><b>${eur(mm.aportacion)}</b><span>aportado este mes</span></div><div><b>${eur(mm.ahorro)}</b><span>ahorrado</span></div><div><b>${eur(mm.gasto)}</b><span>pagos fijos</span></div></div></div>`;
  h += R.length ? `<div class="list">${R.map(r => `<button class="li" style="width:100%;text-align:left" data-a="frec-edit" data-id="${r.id}"><div class="grow"><b>${RK[r.kind]} · ${eur(Number(r.amount))}</b><div class="sub">${r.name ? esc(r.name) + ' · ' : ''}${r.every === 'week' ? 'los ' + DOWL[(Number(r.dow) || 1) - 1] : 'el día ' + (r.day || 1) + ' de cada mes'}${r.positionId ? ' · suma a tu cartera' : ''}</div></div><span class="chev">›</span></button>`).join('')}</div>` : `<div class="card empty">«100 € el día 1 al MSCI World»: el día que toca te lo recuerdo, lo marcas y queda apuntado (y sumado a tu posición).</div>`;
  return h;
}
function recSheet(r) {
  const P = (S.finance?.positions || []).filter(p => !S.deleted?.[p.id] && p.kind !== 'efectivo');
  sheet(`<h3>${r ? 'Editar movimiento' : 'Movimiento periódico'}</h3><form data-sheet="rec" data-id="${r?.id || ''}"><div class="grid2"><div><label class="lab">Tipo</label><select class="field" name="kind">${Object.entries(RK).map(([k, l]) => `<option value="${k}" ${(r?.kind || 'aportacion') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label class="lab">Importe (€)</label><input class="field" type="number" step="any" name="amount" value="${r?.amount || ''}" required></div></div>
    <label class="lab">Concepto</label><input class="field" name="name" value="${esc(r?.name || '')}" placeholder="MSCI World, hucha, gimnasio…">
    <div class="grid2"><div><label class="lab">Cada</label><select class="field" name="every"><option value="month">Mes</option><option value="week" ${r?.every === 'week' ? 'selected' : ''}>Semana</option></select></div><div><label class="lab">Día del mes o semana (1–31 / 1–7)</label><input class="field" type="number" name="day" value="${r?.every === 'week' ? r?.dow || 1 : r?.day || 1}"></div></div>
    <label class="lab">Sumar a la posición (aportaciones)</label><select class="field" name="positionId"><option value="">No</option>${P.map(p => `<option value="${p.id}" ${r?.positionId === p.id ? 'selected' : ''}>${esc(p.name || p.symbol)}</option>`).join('')}</select>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${r ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="rdel2">Quitar</button></div>` : ''}</form>`);
  const del = document.querySelector('#rdel2'); if (del) del.onclick = () => { tomb(r.id); S.finance.recurring = S.finance.recurring.filter(x => x.id !== r.id); closeSheet(); save(); };
}

// ───────── CUERPO ─────────
const SW = { wake: 'Al levantarte', breakfast: 'Con el desayuno', lunch: 'Con la comida', dinner: 'Con la cena', pregym: 'Antes del gym', postgym: 'Después del gym', bed: 'Antes de dormir', at: 'A una hora', auto: 'La app elige la hora cada día' };
function suppSheet(sp) {
  sheet(`<h3>${sp ? 'Editar' : 'Nuevo suplemento'}</h3><div class="sub">Lo que tomas, cuánto y cuándo: te aviso en ese momento y lo marcas. Sigue la etiqueta o lo que te haya dicho tu médico.</div><form data-sheet="supp" data-id="${sp?.id || ''}">
    <div class="grid2"><div><label class="lab">Qué</label><input class="field" name="name" value="${esc(sp?.name || '')}" placeholder="Creatina" required></div><div><label class="lab">Cuánto</label><input class="field" name="dose" value="${esc(sp?.dose || '')}" placeholder="5 g"></div></div>
    <label class="lab">Cuándo</label><select class="field" name="when">${Object.entries(SW).map(([k, l]) => `<option value="${k}" ${(sp?.when || 'wake') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="lab">Hora (si eliges «A una hora»)</label><input class="field" type="time" name="at" value="${sp?.at || ''}">
    <div class="li" style="padding:12px 0"><div class="grow">También los días sin gym<div class="sub">Para «antes/después del gym»: esos días te aviso por la mañana</div></div><input class="toggle" type="checkbox" name="restDays" ${sp?.restDays ? 'checked' : ''}></div>
    <label class="lab">Días (vacío = todos)</label>${daysPicker('sd', sp?.days || [])}
    <div style="margin-top:16px"><button class="btn primary block">Guardar</button></div>${sp ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="spdel">Quitar</button></div>` : ''}</form>`);
  document.querySelector('#spdel')?.addEventListener('click', () => { tomb(sp.id); S.supps = S.supps.filter(x => x.id !== sp.id); closeSheet(); save(); });
}
const lvlDots = (l) => `<span class="lvl" aria-label="${B.LVL[l]}">${[1, 2, 3].map(i => `<i class="${i <= l ? 'on' : ''}"></i>`).join('')}</span>`;
function suppProgram(n) {
  const SP = (S.supps || []).filter(x => !S.deleted?.[x.id]); const g = B.suppGate(S, n.date); const adv = B.suppAdvice(S, n.date, ctx());
  let h = `<div class="section" id="supps">Suplementos <button class="btn sm tint" data-a="supp-new">Añadir otro</button></div>`;
  if (!g.ok) h += `<div class="card advice"><b>${g.why === 'faltan' ? 'Monta tu programa' : 'Primero, tu médico'}</b><p>${g.t}</p><button class="btn ${g.why === 'faltan' ? 'primary' : ''}" data-a="health">${g.why === 'faltan' ? 'Contestar' : 'Cambiar mis respuestas'}</button></div>`;
  for (const x of adv) { const b = x.add || x.see ? B.SUPPS.find(z => z.id === (x.add || x.see)) : null;
    h += `<div class="card advice"><b>${esc(x.t)}</b><p>${esc(x.b)}</p><div class="btns">${x.add ? `<button class="btn primary" data-a="supp-add" data-id="${x.add}">Añadir${B.suppStart(S, n.date) > n.date ? ' desde el ' + E.prettyDate(B.suppStart(S, n.date), { dow: false }) : ''}</button>` : ''}${b ? `<button class="btn" data-a="supp-info" data-id="${b.id}">Cuánto y cómo</button>` : ''}${x.keep ? `<button class="btn primary" data-a="supp-keep" data-id="${x.keep}">Seguir</button>` : ''}${x.move ? `<button class="btn" data-a="supp-edit" data-id="${x.move}">Cambiar hora</button>` : ''}${x.stop ? `<button class="btn" data-a="supp-stop" data-id="${x.stop}">Dejarlo</button>` : ''}</div></div>`; }
  { let P = []; try { P = plan(n.date < (E.startDate(S) || '') ? E.startDate(S) : n.date).blocks; } catch { }
    for (const b of P.filter(b => b.spaced || b.warn)) h += `<div class="card advice"><b>${esc(b.title)}, a las ${E.fmt(b.start)}</b><p>${b.spaced ? `La he movido a esta hora para separarla ${b.spaced}.` : esc(b.warn) + '. La hora la fijaste tú, así que no la toco.'}</p></div>`;
    for (const b of P.filter(b => b.late)) h += `<div class="card advice"><b>${esc(b.title)}, a las ${E.fmt(b.start)}</b><p>Con tu hora de dormir, el último café mejor antes de las ${E.fmt(b.late)}.</p></div>`; }
  if (SP.length) h += `<div class="list">${SP.map(x => `<button class="li" style="width:100%;text-align:left" data-a="supp-edit" data-id="${x.id}"><div class="grow"><b>${esc(x.name)}</b><div class="sub">${[esc(x.dose || ''), x.when === 'at' ? 'a las ' + x.at : (SW[x.when] || '').toLowerCase(), x.from && x.from > n.date ? 'desde el ' + E.prettyDate(x.from, { dow: false }) : ''].filter(Boolean).join(', ')}</div></div><span class="chev">›</span></button>`).join('')}</div>`;
  h += `<div class="list">${B.SUPPS.filter(b => !B.hasSupp(S, b)).map(b => `<button class="li" style="width:100%;text-align:left" data-a="supp-info" data-id="${b.id}"><div class="grow"><b>${b.name}</b><div class="sub">${b.para}</div></div>${lvlDots(b.lvl)}</button>`).join('')}</div>
    <div class="sub" style="margin:10px 4px">Los puntos indican cuánta evidencia hay. Se revisa cada 4 semanas con tu peso, tu sueño y lo que entrenas. Es información general, no un diagnóstico: el Whoop no detecta carencias, eso lo dice una analítica.</div>`;
  return h;
}
function suppInfo(id) {
  const b = B.SUPPS.find(x => x.id === id), n = now(), g = B.suppGate(S, n.date), k = E.bodyStats(S, n.date, ctx()).last?.v; let bed = null; try { bed = plan(n.date).bed; } catch { } const own = B.hasSupp(S, b); const st = B.suppStart(S, n.date);
  sheet(`<h3>${b.name}</h3><div class="row" style="gap:8px;margin:2px 0 14px">${lvlDots(b.lvl)}<span class="sub">${B.LVL[b.lvl]}</span></div>
    <div class="facts"><div><span>Para qué</span><p>${b.para}</p></div>${g.ok && !b.medical ? `<div><span>Cuánto</span><p><b>${b.dose(k)}</b></p></div>` : ''}<div><span>Cómo</span><p>${g.ok || b.medical ? b.how(k, { bed }) : g.t}</p></div>${b.junta ? `<div><span>Con qué juntarlo y con qué no</span><p>${b.junta}</p></div>` : ''}${g.ok || !/mg/.test(b.ojo) ? `<div><span>Ojo</span><p>${b.ojo}</p></div>` : ''}<div><span>Fuentes</span><p>${B.srcOfSupp(b).map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(', ')}</p></div></div>
    <div style="margin-top:18px">${own ? `<button class="btn block" data-a="supp-edit" data-id="${own.id}">Ya lo tomas: editar</button>` : b.medical ? '' : b.key && g.ok ? '<div class="sub">Úsalo solo los días clave. Por eso no lo pongo a diario en tu plan.</div>' : g.ok ? `<button class="btn primary block" data-a="supp-add" data-id="${b.id}">Añadir${st > n.date ? ' desde el ' + E.prettyDate(st, { dow: false }) : ' a mi día'}</button>` : `<button class="btn primary block" data-a="health" data-id="${b.id}">${g.why === 'faltan' ? 'Contestar cuatro preguntas' : 'Cambiar mis respuestas'}</button>`}</div>`);
}
function healthSheet(then) {
  const H = S.health || {}; const q = (k, t, d = '') => `<div class="li" style="padding:12px 0"><div class="grow">${t}${d ? `<div class="sub">${d}</div>` : ''}</div><input class="toggle" type="checkbox" name="${k}" ${H[k] ? 'checked' : ''}></div>`;
  sheet(`<h3>Antes de hablar de cantidades</h3><div class="sub">Marca solo lo que sea verdad. Se guarda con tus datos y no sale de LifeOS.</div><form data-sheet="health" data-then="${then || ''}"><label class="lab">Fecha de nacimiento</label><input class="field" type="date" name="birth" value="${H.birth || ''}" required>
    ${q('kidney', 'Tengo un problema de riñón o de hígado')}${q('meds', 'Tomo medicación')}${q('other', 'Otra enfermedad, embarazo o alergia', 'Algo que un médico querría saber')}
    <div style="margin-top:16px"><button class="btn primary block">Guardar</button></div></form>`);
}
function swapSheet(d, id) {
  const b = plan(d).blocks.find(x => x.id === id); if (!b) return; const src = b.swapped ? { ...b, title: b.was } : b; const L = B.swapsFor(src, S);
  sheet(`<h3>Cambiar ${esc(src.title)}</h3><div class="sub">Cuenta igual como hecho. Mejor esto que nada.</div><div class="list" style="margin-top:14px">${L.map((x, i) => `<button class="li" style="width:100%;text-align:left" data-a="swap-set" data-id="${esc(id)}" data-d="${d}" data-i="${i}"><div class="grow"><b>${esc(x.title)}</b>${x.detail ? `<div class="sub">${esc(x.detail)}</div>` : ''}</div><span class="num muted">${x.min} min</span></button>`).join('')}</div>${b.swapped ? `<button class="btn block" data-a="swap-undo" data-id="${esc(id)}" data-d="${d}">Volver a ${esc(b.was)}</button>` : ''}${b.kind === 'study' || b.kind === 'habit' || b.kind === 'project' ? '' : `<div class="tiny" style="margin-top:10px">Si te duele algo o estás enfermo, descansar también es la opción correcta.</div>`}`);
}
function hungerSheet() {
  const n = now(); const got = (S.nutrition.log?.[n.date] || []).reduce((t, x) => t + (Number(x.protein) || 0), 0), T = S.nutrition.targets?.protein || 0; const low = T && got < T; const L = B.HUNGER.map((x, i) => ({ ...x, i })); if (low) L.sort((a, b) => b.p - a.p);
  sheet(`<h3>Tengo hambre</h3><div class="sub">${low ? `Llevas ${got} de ${T} g de proteína: arriba, lo que más te acerca.` : 'Opciones rápidas que llenan.'} Valores aproximados por ración.</div><div class="list" style="margin-top:14px">${L.map(x => `<button class="li" style="width:100%;text-align:left" data-a="hunger-add" data-i="${x.i}"><div class="grow"><b>${x.name}</b></div><span class="sub num">${x.p} g prot.</span></button>`).join('')}</div>`);
}
function dietDaysSheet(id) {
  const x = S.diets.find(z => z.id === id), n = now();
  sheet(`<h3>${esc(x.name)}, unos días</h3><div class="sub">Al terminar vuelves solo a tu dieta de siempre.</div><form data-sheet="dietdays" data-id="${id}"><div class="grid2"><div><label class="lab">Desde</label><input class="field" type="date" name="from" value="${n.date}" required></div><div><label class="lab">Hasta</label><input class="field" type="date" name="to" value="${E.addDays(n.date, 6)}" required></div></div><div style="margin-top:16px"><button class="btn primary block">Guardar</button></div></form>`);
}
function viewCuerpo() {
  const n = now(); const b = E.bodyStats(S, n.date, ctx()); const P = S.profile || {};
  let h = `<div class="card"><div class="row" style="align-items:flex-end"><div class="grow"><div class="eyebrow">Peso</div><div class="display num">${b.last ? String(b.last.v).replace('.', ',') + '<small style="font-size:20px"> kg</small>' : '—'}</div><div class="tiny">${b.last ? E.prettyDate(b.last.date, { dow: false }) : 'Apunta tu peso'}${b.slope != null ? ` · ${b.slope > 0 ? '+' : ''}${String(b.slope).replace('.', ',')} kg/semana` : ''}</div></div>${b.bmi != null ? `<div style="text-align:right"><div class="v2" style="margin:0">${String(b.bmi).replace('.', ',')}</div><div class="tiny">IMC · ${b.cat}</div></div>` : ''}</div>
    <form data-sheet="weight" class="row" style="gap:8px;margin-top:14px"><input class="field" name="w" type="number" step="0.1" inputmode="decimal" placeholder="Peso de hoy (kg)" style="flex:1"><button class="btn primary">Apuntar</button></form></div>`;
  if (b.goal) { const first = b.pts[0]?.v ?? b.last?.v; const pct = first != null && b.last && first !== b.goal ? Math.max(0, Math.min(100, (first - b.last.v) / (first - b.goal) * 100)) : 0;
    h += `<div class="card"><div class="row"><b>Objetivo: ${String(b.goal).replace('.', ',')} kg</b><span class="right tiny">IMC ${b.goalBmi != null ? String(b.goalBmi).replace('.', ',') : '—'}</span></div><div class="bar" style="margin-top:10px"><i style="width:${pct}%"></i></div><div class="tiny" style="margin-top:8px">${b.last ? `Te faltan ${String(Math.abs(Math.round((b.last.v - b.goal) * 10) / 10)).replace('.', ',')} kg. ` : ''}${b.eta ? `A este ritmo, hacia el ${E.prettyDate(b.eta, { dow: false })}.` : b.slope != null ? 'A este ritmo no te acercas: revisa dieta o entreno.' : 'Con 3 pesos en un mes calculo cuándo llegas.'}</div></div>`; }
  const pts = b.pts.slice(-60).map(x => ({ label: E.prettyDate(x.date, { dow: false }), short: x.date.slice(8), v: x.v }));
  if (pts.length >= 2) h += `<div class="section">Evolución</div><div class="card">${lineChart(pts, { unit: ' kg' })}</div>`;
  h += `<div class="section">Datos</div><div class="list">${li('', '', 'Altura (cm)', bind('profile.heightCm', 'number'), '')}${li('', '', 'Peso objetivo (kg)', bind('body.goalWeight', 'number', 'step="0.1"'), '')}</div><div class="tiny" style="margin:8px 4px">El IMC es orientativo: con mucho músculo sale alto aunque estés bien. Si Whoop tiene tu peso, también lo uso.</div>`;
  h += suppProgram(n);
  return h;
}

// ───────── LOGROS ─────────
function achievementsBlock() {
  const A = S.achievements || {}; const got = E.ACHIEVEMENTS.filter(a => A[a[0]]); const ups = E.levelUps(S, now().date);
  let h = '';
  if (ups.length) h += `<div class="section">Vas sobrado</div><div class="list">${ups.slice(0, 4).map((u, i) => `<div class="li"><span class="dot" style="--c:var(--green)"></span><div class="grow">${esc(u.t)}</div><button class="btn sm tint" data-a="lvl-up" data-i="${i}">Subir</button></div>`).join('')}</div>`;
  if (got.length) h += `<div class="section">Logros <small>${got.length}</small></div><div class="achs">${got.map(a => `<div class="ach" title="${esc(a[2])}"><b>${esc(a[1])}</b><span>${E.prettyDate(A[a[0]], { dow: false })}</span></div>`).join('')}</div>`;
  return h;
}
function burst(el, color) {
  if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const r = el.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + Math.random() * .4, d = 22 + Math.random() * 26; const sp = document.createElement('i'); sp.className = 'spark'; sp.style.cssText = `left:${cx}px;top:${cy}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--c:${i % 3 ? color : 'var(--yellow)'}`; document.body.appendChild(sp); setTimeout(() => sp.remove(), 800); }
  navigator.vibrate?.(10);
}
let _achDay = null; function checkAch() { if (!S?.setupDone) return; const d = now().date; if (_achDay === d) return; _achDay = d; const got = E.checkAchievements(S, d, ctx()); if (got.length) { save(false); setTimeout(() => toast(`Logro: ${got[0].name}`), 900); } }

// ───────── PATRONES (Evolución) ─────────
function patternsBlock() {
  const n = now(); const P = E.excusePatterns(S, n.date, 42);
  if (!P.total && !P.worst) return `<div class="section">Tus patrones</div><div class="card"><div class="sub">Cuando algo se caiga varias veces te diré qué, qué día y por qué.</div></div>`;
  let h = `<div class="section">Tus patrones <small>6 semanas</small></div><div class="card">`;
  h += `<div class="dowbars">${[1, 2, 3, 4, 5, 6, 7].map(d => { const v = P.byDow[d]; return `<div class="db ${P.worst?.dow === d ? 'worst' : ''}"><i style="height:${v == null ? 4 : Math.max(6, v)}%"></i><span>${DOWS[d - 1]}</span></div>`; }).join('')}</div>`;
  if (P.worst) h += `<div class="pline"><b>Los ${DOWL[P.worst.dow - 1]}</b> cumples un ${P.worst.pct} % (media ${P.avg} %).</div>`;
  for (const b of P.blocks) h += `<div class="pline">«${esc(b.title)}» se te cae los ${DOWL[b.dow - 1]} · ${b.n} veces${b.habitId ? ` <button class="btn sm" data-a="pat-drop" data-id="${b.habitId}" data-d="${b.dow}">Quitar ese día</button>` : ''}</div>`;
  for (const r of P.reasons.filter(r => r.tip)) h += `<div class="pline">Excusa de <b>${r.key}</b> (${r.n}): ${esc(r.tip)}</div>`;
  return h + `</div>`;
}

// ───────── SUEÑO a fondo ─────────
function sleepDeep() {
  const n = now(); const H = SERVER.whoop?.history || {}; const need = S.profile?.sleepHours || 8; let h = '';
  const nights = []; for (let i = 13; i >= 0; i--) { const d = E.addDays(n.date, -i); nights.push({ d, h: H[d]?.sleepHours ?? null, bed: H[d]?.bedMin ?? null, wake: H[d]?.wakeMin ?? null, c: H[d]?.sleepConsistency ?? null, steps: H[d]?.steps ?? null }); }
  const hs = nights.filter(x => x.h != null); if (!hs.length) return '';
  const avg = hs.slice(-7).reduce((a, x) => a + x.h, 0) / Math.min(7, hs.length); const debt = E.sleepDebt(ctx(), n.date, need);
  const beds = nights.filter(x => x.bed != null).map(x => x.bed); const mean = beds.length ? beds.reduce((a, b) => a + b, 0) / beds.length : null; const sd = beds.length > 2 ? Math.sqrt(beds.reduce((a, b) => a + (b - mean) ** 2, 0) / beds.length) : null;
  const cons = nights.filter(x => x.c != null).slice(-7); const cAvg = cons.length ? Math.round(cons.reduce((a, x) => a + x.c, 0) / cons.length) : null;
  h += `<div class="section">Sueño <small>14 noches</small></div><div class="card"><div class="kv"><div><b>${String(Math.round(avg * 10) / 10).replace('.', ',')} h</b><span>media 7 días</span></div><div><b>${debt ? String(debt.hours).replace('.', ',') + ' h' : '—'}</b><span>deuda</span></div><div><b>${cAvg != null ? cAvg + ' %' : sd != null ? '±' + Math.round(sd) + ' min' : '—'}</b><span>${cAvg != null ? 'constancia' : 'hora de acostarte'}</span></div></div>`;
  h += `<div style="margin-top:14px">${barChart(nights.map(x => ({ label: E.prettyDate(x.d, { dow: false }), short: DOWS[E.isoDow(x.d) - 1], v: x.h })), { unit: ' h', labels: true, target: need, aria: 'Horas de sueño' })}</div>`;
  if (mean != null) h += `<div class="tiny" style="margin-top:8px">Te acuestas de media a las ${E.fmt(((Math.round(mean) % 1440) + 1440) % 1440)}${sd != null ? `, con ±${Math.round(sd)} min de diferencia entre noches${sd > 45 ? ': más regular = mejor recuperación' : ''}` : ''}.</div>`;
  h += `</div>`;
  const st = nights.filter(x => x.steps != null); if (st.length) { const goal = (S.goals || []).find(g => g.auto?.metric === 'steps')?.target || 10000; h += `<div class="section">Pasos <small>14 días</small></div><div class="card">${barChart(nights.map(x => ({ label: E.prettyDate(x.d, { dow: false }), short: DOWS[E.isoDow(x.d) - 1], v: x.steps })), { unit: '', labels: true, target: goal, aria: 'Pasos' })}</div>`; }
  return h;
}

// ───────── ATAJOS ─────────
function shortcutHealth() {
  const H = SERVER.usage?.health || {};
  return [['open', 'Bloqueo y pausa al abrir'], ['close', 'Tiempo de uso al cerrar'], ['pass', 'Pausa consciente'], ['call:excuse', 'Siri · Justifica'], ['call:now', 'Siri · Qué me toca'], ['call:done', 'Siri · Hecho'], ['call:add', 'Siri · Apunta'], ['call:focus', 'Siri · Enfoque'], ['call:page', 'Siri · Página del libro'], ['call:mood', 'Siri · Cómo estoy'], ['call:wake', 'Alarma automática'], ['call:log', 'Datos automáticos']].map(([k, name]) => ({ k, name, t: H[k] || (k === 'pass' ? H.skip : 0) || 0 }));
}
const sa = (c, name, param = '') => `<div class="sa"><span class="sai" style="--c:${c}"></span><b>${name}</b>${param ? `<span class="sap">${param}</span>` : ''}</div>`;
const saIn = (inner) => `<div class="sain">${inner}</div>`;
function viewAtajos() {
  const base = location.origin; const lu = `${base}/api/lock?u=${UID}`; const vu = `${base}/api/voice?u=${UID}&cmd=`;
  const copy = (label, v) => `<div class="cprow"><span class="tiny">${label}</span><code class="ellipsis">${esc(v.replace(base, ''))}</code><button class="btn sm" data-a="copy" data-v="${esc(v)}">Copiar</button></div>`;
  const hc = shortcutHealth(); const B = '#0A84FF', G = '#8E8E93', O = '#FF9F0A', R = '#FF375F', P = '#5E5CE6';
  let h = header('Ajustes', 'Atajos y Siri');
  h += `<div class="card"><div class="row"><div class="grow"><b>Comprobación</b><div class="sub">Cada vez que un atajo llama a LifeOS queda apuntado aquí.</div></div><button class="btn sm tint" data-a="test-lock">Probar ahora</button></div><div class="hlist">${hc.map(x => `<div class="hrow"><span class="hdot ${x.t ? 'ok' : ''}"></span><span class="grow">${x.name}</span><span class="tiny">${x.t ? ago(x.t) : 'sin usar'}</span></div>`).join('')}</div></div>`;
  h += `<div class="banner info" style="cursor:default">${svgS(I.spark, 22)}<div class="grow"><b>Antes de empezar</b><br>En cada automatización marca <b>Ejecutar inmediatamente</b> y desactiva <b>Notificar al ejecutar</b>. Las URL llevan tu ID: no las compartas.</div></div>`;

  h += `<div class="section">1 · Pausa y bloqueo <small>automatización</small></div><div class="card"><div class="sub">Al abrir Instagram, TikTok… LifeOS decide: si toca bloquear, te saca; si tienes la <b>pausa consciente</b> activada, te enseña qué toca y te pregunta para qué entras. Si eliges entrar, no vuelve a preguntar en ${S.settings.lock.passMin || 10} min.</div>
    <div class="tiny" style="margin:12px 0 6px">Atajos → Automatización → + → <b>App</b> → elige las apps → <b>Se abre</b> → Siguiente → Nueva automatización en blanco:</div>
    <div class="sflow">${sa(B, 'Obtener contenido de URL', 'URL de abajo')}${sa(G, 'Si', 'Contenido de URL · contiene · LOCKED')}${saIn(sa(R, 'Mostrar notificación', 'Contenido de URL') + sa(G, 'Ir a la pantalla de inicio'))}${sa(G, 'De lo contrario')}${saIn(sa(G, 'Si', 'Contenido de URL · contiene · PAUSE') + saIn(sa(O, 'Elegir del menú', 'Contenido de URL · «Entrar» / «Mejor no»') + `<div class="tiny" style="margin:4px 0 2px 6px">Entrar:</div>` + saIn(sa(O, 'Solicitar entrada', '¿Para qué entras?') + sa(G, 'Codificar URL', 'Entrada proporcionada') + sa(B, 'Obtener contenido de URL', 'URL de «entrar» + URL codificada')) + `<div class="tiny" style="margin:4px 0 2px 6px">Mejor no:</div>` + saIn(sa(B, 'Obtener contenido de URL', 'URL de «mejor no»') + sa(R, 'Mostrar notificación', 'Contenido de URL') + sa(G, 'Ir a la pantalla de inicio')) + sa(G, 'Fin del menú')) + sa(G, 'Fin de si'))}${sa(G, 'Fin de si')}</div>
    ${copy('Comprobar', `${lu}&app=Instagram`)}${copy('Entrar', `${lu}&app=Instagram&ev=pass&why=`)}${copy('Mejor no', `${lu}&app=Instagram&ev=skip`)}
    <div class="tiny" style="margin-top:8px">Cambia <code>Instagram</code> por el nombre de cada app (una automatización por app, o una para todas con <code>app=Redes</code>). Si no quieres la pausa, basta con la parte del «Si … LOCKED».</div></div>`;
  h += `<div class="section">2 · Tiempo de uso <small>automatización</small></div><div class="card"><div class="sub">iOS no deja leer Tiempo de uso. Con la hora de apertura y de cierre calculo los minutos de cada app.</div>
    <div class="tiny" style="margin:12px 0 6px">Automatización → + → <b>App</b> → las mismas apps → solo <b>Se cierra</b>:</div><div class="sflow">${sa(B, 'Obtener contenido de URL', 'URL de abajo')}</div>${copy('Cerrar', `${lu}&app=Instagram&ev=close`)}</div>`;
  const siri = [['«Justifica en LifeOS»', [sa(O, 'Dictar texto'), sa(G, 'Codificar URL', 'Texto dictado'), sa(B, 'Obtener contenido de URL', 'URL + URL codificada'), sa(P, 'Mostrar resultado', 'Contenido de URL')], `${vu}excuse&text=`],
    ['«Qué me toca»', [sa(B, 'Obtener contenido de URL'), sa(P, 'Mostrar resultado')], `${vu}now`], ['«Hecho en LifeOS»', [sa(B, 'Obtener contenido de URL'), sa(P, 'Mostrar resultado')], `${vu}done`],
    ['«Apunta en LifeOS»', [sa(O, 'Dictar texto'), sa(G, 'Codificar URL'), sa(B, 'Obtener contenido de URL'), sa(P, 'Mostrar resultado')], `${vu}add&text=`],
    ['«Empieza a estudiar»', [sa(O, 'Dictar texto', 'opcional: la asignatura'), sa(G, 'Codificar URL'), sa(B, 'Obtener contenido de URL', '…&min=50 si quieres límite'), sa(P, 'Mostrar resultado')], `${vu}focus&text=`],
    ['«Para el enfoque»', [sa(B, 'Obtener contenido de URL'), sa(P, 'Mostrar resultado')], `${vu}stop`],
    ['«Voy por la página»', [sa(O, 'Solicitar entrada', 'Número'), sa(B, 'Obtener contenido de URL', 'URL + Entrada proporcionada'), sa(P, 'Mostrar resultado')], `${vu}page&v=`],
    ['«Cómo estoy»', [sa(O, 'Elegir del menú', '1 · 2 · 3 · 4 · 5'), sa(B, 'Obtener contenido de URL', 'URL + Elemento elegido'), sa(P, 'Mostrar resultado')], `${vu}mood&v=`],
    ['«Cuánto móvil llevo»', [sa(B, 'Obtener contenido de URL'), sa(P, 'Mostrar resultado')], `${vu}usage`]];
  h += `<div class="section">3 · Siri <small>CarPlay y Watch también</small></div><div class="sub" style="margin:-4px 4px 10px">Un atajo por frase: el nombre del atajo es lo que dices. Siri lee la respuesta en voz alta.</div>${siri.map(([name, fl, url]) => `<details class="card shc"><summary><b>${name}</b><span class="right muted">›</span></summary><div class="sflow" style="margin-top:10px">${fl.join('')}</div>${copy('URL', url)}</details>`).join('')}`;
  h += `<div class="section">4 · Modo dormir y alarma <small>automatización</small></div><div class="card"><div class="sub">Con <b>Modo dormir</b> activado (Ajustes → Bloqueo), las apps vigiladas se bloquean ${S.settings.lock.nightMin || 60} min antes de tu hora de dormir y hasta que te levantas. Puedes justificar 15 min si de verdad lo necesitas.</div>
    <div class="tiny" style="margin:12px 0 6px">Alarma puesta sola con tu hora de mañana: Automatización → <b>Hora del día</b> 21:30 → Ejecutar inmediatamente:</div>
    <div class="sflow">${sa(B, 'Obtener contenido de URL', 'URL de abajo')}${sa(G, 'Obtener fechas de la entrada', 'Contenido de URL')}${sa(O, 'Crear alarma', 'Hora: Fechas · Nombre: LifeOS')}</div>${copy('URL', `${vu}wake`)}
    <div class="tiny" style="margin-top:10px">Para bloquear de verdad todo menos el Reloj y las llamadas: Ajustes del iPhone → Tiempo de uso → <b>Tiempo de inactividad</b>, con la hora a la que te acuestas.</div></div>`;
  h += `<div class="section">5 · Datos automáticos</div><div class="card"><div class="sub"><b>Gasto con Apple Pay</b>: Automatización → <b>Transacción</b> → tus tarjetas.</div><div class="sflow" style="margin-top:8px">${sa(B, 'Obtener contenido de URL', 'v = Importe · note = Comercio')}</div>${copy('URL', `${vu}log&k=spendCard&v=&note=`)}
    <div class="sub" style="margin-top:14px"><b>Mindfulness de Salud</b>: Automatización → <b>Hora del día</b> 23:00.</div><div class="sflow" style="margin-top:8px">${sa('#FF2D55', 'Buscar muestras de salud', 'Atención plena · hoy')}${sa(G, 'Calcular estadísticas', 'Suma')}${sa(B, 'Obtener contenido de URL', 'v = Suma')}</div>${copy('URL', `${vu}log&k=mindful&v=`)}</div>
    <div class="tiny center" style="margin:16px 0">Botón en la pantalla de inicio: mantén pulsado el fondo → Editar → Añadir widget → Atajos.</div>`;
  return h;
}

// ───────── ENFOQUE ─────────
const FX = { subject: '', min: 25 };
function focusRing(pct, size = 264) { const sw = 14, r = (size - sw) / 2, c = 2 * Math.PI * r; return `<svg width="${size}" height="${size}" class="fring"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="${sw}"/><circle id="farc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#fg)" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, pct / 100))}" transform="rotate(-90 ${size / 2} ${size / 2})"/><defs><linearGradient id="fg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs></svg>`; }
function focusParts() { const fa = S.focus?.active; const el = E.focusElapsed(fa); const goal = fa?.minutes; const t = goal ? Math.max(0, goal - el) : el; return { fa, el, goal, pct: goal ? el / goal * 100 : (el % 60) / 60 * 100, mm: Math.floor(t), ss: Math.floor((t * 60) % 60) }; }
function updateFocusClock() { const f = focusParts(); if (!f.fa) return; const el = $('#fclock'); if (el) el.textContent = `${f.mm}:${String(f.ss).padStart(2, '0')}`; const arc = $('#farc'); if (arc) { const c = Number(arc.getAttribute('stroke-dasharray')); arc.setAttribute('stroke-dashoffset', c * (1 - Math.min(1, f.pct / 100))); } if (f.goal && f.el >= f.goal && !FX.rang) { FX.rang = true; navigator.vibrate?.([30, 60, 30]); toast('Enfoque completado · descansa'); } }
function viewFocus() {
  const n = now(); const f = focusParts(); const fw = E.focusWeek(S, n.date); const subs = E.focusSubjects(S, n.date);
  const { cur } = E.currentBlock(plan(n.date), n.min); if (!f.fa) FX.rang = false;
  if (!f.fa && !FX.subject && cur && focusable(cur)) FX.subject = cur.subjectName || cur.title;
  let h = `<div class="focusv"><div class="row"><button class="btn sm glassbtn" data-go="hoy">Cerrar</button><span class="right tiny" style="color:rgba(255,255,255,.6)">${Math.round(fw.total / 6) / 10} h esta semana</span></div>
    <div class="fcenter">${focusRing(f.fa ? f.pct : 0)}<div class="fin"><div class="fsub">${f.fa ? (f.fa.pausedAt ? 'En pausa' : esc(f.fa.subject || 'Enfoque')) : 'Listo para empezar'}</div><div class="fclock num" id="fclock">${f.fa ? `${f.mm}:${String(f.ss).padStart(2, '0')}` : (FX.min ? FX.min + ':00' : '0:00')}</div><div class="fsub">${f.fa ? (f.goal ? `de ${f.goal} min` : 'sin límite') : FX.min ? FX.min + ' minutos' : 'cronómetro libre'}</div></div></div>`;
  if (f.fa) h += `<div class="btns center" style="justify-content:center;gap:12px"><button class="btn glassbtn big" data-a="focus-pause">${f.fa.pausedAt ? 'Seguir' : 'Pausa'}</button><button class="btn big" style="background:#fff;color:#000" data-a="focus-stop">Terminar</button></div>
    <div class="tiny center" style="color:rgba(255,255,255,.55);margin-top:16px">Instagram, TikTok y las demás apps vigiladas están bloqueadas mientras dure.${f.fa.blockId ? ' Al terminar se marca el bloque.' : ''}</div>`;
  else h += `<div class="fpick"><div class="fl">¿En qué?</div><div class="chips" style="margin:0 -22px 10px;padding:2px 22px">${subs.map(x => `<button class="chip glasschip ${FX.subject === x ? 'on' : ''}" data-a="fx-subj" data-v="${esc(x)}">${esc(x)}</button>`).join('') || ''}</div>
      <input class="field glassfield" id="fsubj" placeholder="O escribe: Macro tema 3, Andiron…" value="${esc(subs.includes(FX.subject) ? '' : FX.subject)}">
      <div class="fl" style="margin-top:18px">¿Cuánto?</div><div class="seg glassseg">${[[25, '25'], [50, '50'], [90, '90'], [0, 'Libre']].map(([m, l]) => `<button class="${(FX.min || 0) === m ? 'on' : ''}" data-a="fx-min" data-v="${m}">${l}${m ? ' min' : ''}</button>`).join('')}</div>
      <div class="li" style="padding:14px 2px 0;border:0"><div class="grow" style="color:#fff">Simulacro de examen<div class="sub" style="color:rgba(255,255,255,.55)">Duración real, todo bloqueado y al final te pones nota</div></div><input class="toggle" type="checkbox" id="fsim" ${FX.sim ? 'checked' : ''}></div>
      <button class="btn block" style="margin-top:22px;background:#fff;color:#000" data-a="focus-go">Empezar${FX.sim ? ' simulacro' : ''}</button></div>`;
  const by = Object.entries(fw.by); if (by.length) { const mx = Math.max(...by.map(x => x[1])); h += `<div class="fweek"><div class="fl">Esta semana</div>${by.slice(0, 6).map(([k, v]) => `<div class="fbar"><span class="ellipsis">${esc(k)}</span><i style="width:${Math.max(6, v / mx * 100)}%"></i><b class="num">${Math.round(v / 6) / 10} h</b></div>`).join('')}</div>`; }
  return h + `</div>`;
}

// ───────── LECTURA ─────────
const cover = (b, w = 56) => `<div class="cover ph" style="width:${w}px;--c:${fc('personal')}"><span>${esc((b?.title || '?').slice(0, 1).toUpperCase())}</span></div>`;
function viewLectura() {
  const n = now(); const R = E.readingStats(S, n.date);
  let h = header('Lectura', 'Biblioteca');
  h += `<div class="card"><div class="kv"><div><b>${R.year}</b><span>libros ${n.date.slice(0, 4)}</span></div><div><b>${R.week}</b><span>páginas semana</span></div><div><b>${R.streak}</b><span>días seguidos</span></div></div></div>`;
  h += `<div class="section">Leyendo <button class="btn sm tint" data-a="book-add">Añadir</button></div>`;
  h += R.reading.length ? R.reading.map(b => { const pct = b.pages ? Math.round((b.cur || 0) / b.pages * 100) : 0; const left = b.pages ? b.pages - (b.cur || 0) : null; const days = left && R.avgDay ? Math.ceil(left / R.avgDay) : null;
    return `<div class="card bookc"><div class="row" style="align-items:flex-start;gap:16px">${cover(b, 72)}<div class="grow"><div style="font-weight:700;font-size:18px;line-height:1.2">${esc(b.title)}</div>${b.author ? `<div class="sub">${esc(b.author)}</div>` : ''}<div class="row tiny" style="margin-top:12px"><span class="num">pág. ${b.cur || 0}${b.pages ? ' / ' + b.pages : ''}</span><span class="right">${pct}%</span></div><div class="bar" style="margin-top:6px;--c:var(--orange)"><i style="width:${pct}%"></i></div>${days ? `<div class="tiny" style="margin-top:6px">A tu ritmo, lo acabas en ${days} día${days === 1 ? '' : 's'}</div>` : ''}</div></div>
      <div class="btns" style="margin-top:14px"><button class="btn sm primary" data-a="book-page" data-id="${b.id}">Voy por la página…</button><button class="btn sm" data-a="book-edit" data-id="${b.id}">Editar</button></div></div>`; }).join('') : `<div class="card empty">Nada empezado. Añade lo que lees y apunta por qué página vas: el resto lo cuenta LifeOS.</div>`;
  if (R.queue.length) h += `<div class="section">Pendientes</div><div class="list">${R.queue.map(b => `<div class="li">${cover(b, 34)}<div class="grow"><div class="ellipsis">${esc(b.title)}</div></div><button class="btn sm" data-a="book-start" data-id="${b.id}">Empezar</button></div>`).join('')}</div>`;
  if (R.done.length) h += `<div class="section">Terminados</div><div class="shelf">${R.done.slice().reverse().map(b => `<button class="shelfb" data-a="book-edit" data-id="${b.id}">${cover(b, 64)}<span class="tiny ellipsis">${esc(b.title)}</span></button>`).join('')}</div>`;
  const pts = []; for (let i = 13; i >= 0; i--) { const dd = E.addDays(n.date, -i); pts.push({ label: E.prettyDate(dd, { dow: false }), short: E.DOW_SHORT[E.isoDow(dd) - 1], v: S.reading?.log?.[dd] ?? null }); }
  if (pts.some(x => x.v)) h += `<div class="section">Páginas <small>14 días</small></div><div class="card">${barChart(pts, { unit: ' pág', labels: true, aria: 'Páginas por día' })}</div>`;
  return h;
}
function bookSheet(b) {
  const sh = sheet(`<h3>${b ? 'Editar libro' : 'Añadir libro'}</h3><form data-sheet="book" data-id="${b?.id || ''}">
    <label class="lab">Título</label><input class="field" name="title" value="${esc(b?.title || '')}" required autocomplete="off">
    <label class="lab">Autor (opcional)</label><input class="field" name="author" value="${esc(b?.author || '')}" autocomplete="off">
    <div class="grid2"><div><label class="lab">Páginas</label><input class="field" name="pages" type="number" inputmode="numeric" value="${b?.pages || ''}"></div><div><label class="lab">Estado</label><select class="field" name="status">${[['reading', 'Leyendo'], ['queue', 'Pendiente'], ['done', 'Terminado']].map(([k, l]) => `<option value="${k}" ${(b?.status || 'reading') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${b ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="bdel">Quitar de la biblioteca</button></div>` : ''}</form>`);
  const del = sh.querySelector('#bdel'); if (del) del.onclick = () => { tomb(b.id); S.reading.books = S.reading.books.filter(x => x.id !== b.id); closeSheet(); save(); };
}
function pageSheet(id) {
  const b = (S.reading?.books || []).find(x => x.id === id); if (!b) return;
  const sh = sheet(`<h3>${esc(b.title)}</h3><div class="sub">Ibas por la página ${b.cur || 0}${b.pages ? ' de ' + b.pages : ''}.</div><form data-sheet="page" data-id="${b.id}"><label class="lab">¿Por qué página vas?</label><input class="field" name="page" type="number" inputmode="numeric" value="${(b.cur || 0) + 20}" style="font-size:28px;text-align:center;font-weight:700">
    <div class="btns" style="margin-top:10px;justify-content:center">${[10, 20, 30, 50].map(k => `<button type="button" class="btn sm" data-plus="${k}">+${k}</button>`).join('')}${b.pages ? `<button type="button" class="btn sm tint" data-plus="end">Terminado</button>` : ''}</div><div style="margin-top:16px"><button class="btn primary block">Apuntar</button></div></form>`);
  const f = sh.querySelector('form'); f.page.select?.();
  sh.querySelectorAll('[data-plus]').forEach(x => x.onclick = () => { f.page.value = x.dataset.plus === 'end' ? b.pages : (b.cur || 0) + Number(x.dataset.plus); });
}

// ───────── JUSTIFICAR (por voz o texto) ─────────
let rec = null;
function listen(ta, btn) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) { ta.focus(); toast('Usa el micrófono del teclado para dictar'); return; }
  if (rec) { rec.stop(); return; }
  const base = ta.value ? ta.value + ' ' : ''; rec = new R(); rec.lang = 'es-ES'; rec.interimResults = true; rec.continuous = true;
  rec.onresult = (e) => { ta.value = base + [...e.results].map(x => x[0].transcript).join(' '); };
  rec.onend = () => { rec = null; btn.classList.remove('rec'); btn.innerHTML = `${svgS(I.mic, 22)}`; };
  rec.onerror = () => { toast('No te he oído. Prueba con el micrófono del teclado.'); };
  rec.start(); btn.classList.add('rec'); btn.innerHTML = `<span class="recdot"></span>`;
}
function viewJustify() {
  const n = now(); const st = E.lockStatus(S, n, { ...ctx(), app: 'LifeOS' }); const p = plan(n.date);
  const miss = p.blocks.filter(b => b.critical && b.checkable && b.end <= n.min && !E.isDoneLike(b.status) && b.kind !== 'plan' && !st.reasons.some(r => r.blockId === b.id));
  const items = [...st.reasons.filter(r => r.excusable), ...miss.map(b => ({ key: `block:${n.date}:${b.id}`, blockId: b.id, title: `${b.title} sin completar` }))];
  let h = `<div class="wiz"><div class="row"><span class="eyebrow">${E.fmt(realNow().min)}</span><button class="btn sm right" data-go="hoy">Cerrar</button></div><h1 style="margin-top:14px">${items.length ? 'Justificar' : 'Todo en orden'}</h1>`;
  if (!items.length) return h + `<p class="lead">No hay nada pendiente ni bloqueado ahora mismo.</p></div>`;
  h += `<p class="lead">Cuéntalo hablando o escribiendo. Queda registrado y lo verás en el balance del domingo.</p><div class="list">${items.map(r => `<div class="li"><span class="dot" style="--c:var(--orange)"></span><div class="grow">${esc(r.title)}</div>${r.blockId && !r.focus ? `<button class="btn sm" data-a="done" data-id="${r.blockId}" data-d="${n.date}">Hecho</button>` : ''}</div>`).join('')}</div>
    <div class="voicebox"><textarea class="field" id="jtxt" placeholder="Qué ha pasado (mínimo ${S.settings.lock.minExcuseChars || 20} caracteres)"></textarea><button class="micbtn" id="jmic" aria-label="Dictar">${svgS(I.mic, 22)}</button></div>
    <div class="wizbar"><button class="btn primary grow" data-a="justify-go">Justificar${items.length > 1 ? ' todo' : ''}</button></div></div>`;
  return h;
}

// ───────── WIDGETS (Hoy) ─────────
const W_ = (size, inner, cls = '', attrs = '') => `<section class="w w-${size} card ${cls}" ${attrs}>${inner}</section>`;
const wHead = (icon, label, right = '') => `<div class="wh">${svgS(icon, 14)}<span>${esc(label)}</span>${right ? `<span class="right">${right}</span>` : ''}</div>`;
const WIDGETS = {
  hero: { name: 'Resumen del día', size: 'l', render(p, n) {
    const pr = E.dayProgress(S, p); const cb = p.blocks.filter(b => b.checkable && b.kind !== 'plan');
    const dash = cb.map(b => { const st = E.isDoneLike(b.status) ? (b.status === 'excused' ? 'ex' : 'on') : b.end <= n.min ? 'miss' : b.start <= n.min ? 'cur' : ''; return `<i class="${st}" style="--c:${fc(b.faction)}" title="${esc(b.title)}"></i>`; }).join('');
    const head = pr.pct >= 100 ? 'Día completo' : pr.pct >= 50 ? 'Más de la mitad' : pr.done ? 'En marcha' : n.min < (p.wake ?? 0) + 60 ? 'Empieza el día' : 'A por ello';
    const w = SERVER.whoop; const rec = p.recovery || (w?.recovery?.date === n.date ? w.recovery : null); const sl = p.sleep || (w?.sleep?.date === n.date ? w.sleep : null);
    const fw = E.focusWeek(S, n.date); const hab = (S.habits || []).length ? (() => { const ids = S.habits.filter(h => !h.passive && !h.action).map(h => (h.check ? 'check:' : 'habit:') + h.id).filter(id => id.startsWith('check:') || p.blocks.some(b => b.id === id)); if (!ids.length) return null; const dn = ids.filter(id => S.log?.[n.date]?.blocks?.[id]?.status === 'done').length; return { pct: dn / ids.length * 100, txt: `${dn}/${ids.length}` }; })() : null;
    const R = [{ k: 'Plan', pct: pr.pct, v: pr.pct + '%', c: 'var(--accent)' }];
    if (rec) R.push({ k: 'Recuperación', pct: rec.score, v: rec.score + '%', c: rec.score >= 67 ? 'var(--green)' : rec.score >= 34 ? 'var(--yellow)' : 'var(--red)' });
    else if (hab) R.push({ k: 'Hábitos', pct: hab.pct, v: hab.txt, c: 'var(--green)' });
    if (sl) R.push({ k: 'Sueño', pct: Math.min(100, sl.hours / 8 * 100), v: String(sl.hours).replace('.', ',') + ' h', c: '#64D2FF' });
    else R.push({ k: 'Enfoque', pct: Math.min(100, fw.total / 600 * 100), v: Math.round(fw.total / 6) / 10 + ' h', c: '#64D2FF' });
    return W_('l', `<div class="hero4"><div class="grow"><div class="eyebrow">${E.MODES[p.mode] || ''}${E.weekOf(S, n.date)?.focus ? ' · ' + esc(E.weekOf(S, n.date).focus) : ''}</div><div class="display">${head}</div>
      <div class="row tiny" style="margin:8px 0 6px"><span><b class="num" style="color:var(--label)">${pr.done}/${pr.total}</b> hechos</span><span class="right">${cb.filter(b => !E.isDoneLike(b.status) && b.end > n.min).length} por delante</span></div><div class="dashes">${dash}</div></div>
      <div class="trio">${R.map(r => `<div class="r3"><svg width="62" height="62">${ring(r.pct, r.c, 62, 7)}</svg><b class="num">${r.v}</b><span>${r.k}</span></div>`).join('')}</div></div>`, 'hero-w');
  } },
  now: { name: 'Ahora', size: 'm', render(p, n) { return `<section class="w w-m" id="live">${liveCard(p, n)}</section>`; } },
  top3: { name: 'Lo crítico', size: 'm', render(p, n) {
    const c = p.blocks.filter(b => b.critical && b.checkable && b.kind !== 'plan');
    const list = c.filter(b => !E.isDoneLike(b.status)).slice(0, 4);
    return W_('m', wHead(I.flag, 'Lo crítico', `${c.filter(b => E.isDoneLike(b.status)).length}/${c.length}`) + (list.length ? list.map(b => `<div class="wl"><button class="check" style="--c:${fc(b.faction)}" data-a="done" data-id="${b.id}" data-d="${p.date}"></button><div class="grow ellipsis">${esc(b.title)}</div><span class="tiny num">${E.fmt(b.start)}</span></div>`).join('') : `<div class="empty" style="padding:16px 0">Todo lo crítico, hecho.</div>`));
  } },
  capture: { name: 'Vaciar la cabeza', size: 'm', render() {
    return `<button class="btn tint block" data-a="ev-new">Añadir</button>`;
  } },
  plan: { name: 'Plan del día', size: 'l', render(p, n, d, isToday) {
    return `<section class="w w-l w-tall"><div class="row" style="margin:0 4px 10px"><b style="font-size:22px;letter-spacing:-.01em">Plan</b><span class="sub" style="margin-left:6px">${E.softOn(S, p.date) ? '' : `${E.fmt(p.wake ?? p.blocks[0]?.start ?? 0)}–${p.bed != null ? E.fmt(p.bed) : ''}`}</span><div class="btns right"><button class="btn sm tint" data-a="ev-new" data-d="${d}">Añadir</button><button class="btn sm" data-a="day" data-d="${E.addDays(d, -1)}">‹</button><button class="btn sm" data-a="day" data-d="${E.addDays(d, 1)}">›</button></div></div><div class="timeline">${(() => { const row = (b) => itemRow(b, d, isToday ? n.min : (d < n.date ? 99999 : -1)); if (!isToday) return p.blocks.map(row).join(''); const old = p.blocks.filter(b => b.end <= n.min && (E.isDoneLike(b.status) || !b.checkable)); if (old.length < 3) return p.blocks.map(row).join(''); const O = new Set(old.map(b => b.id)); return `<details class="earlier" ${old.some(b => expanded === d + b.id) || earlierOpen ? 'open' : ''}><summary>Lo anterior, ${old.length} bloques</summary>${old.map(row).join('')}</details>` + p.blocks.filter(b => !O.has(b.id)).map(row).join(''); })()}</div></section>`;
  } },
  water: { name: 'Agua', size: 's', need: () => E.mod(S, 'nutrition'), render(p, n) {
    const ml = S.nutrition.water?.[n.date] || 0; const target = S.nutrition.targets?.water || 2000; const glasses = Math.max(4, Math.min(12, Math.round(target / 250))); const full = Math.floor(ml / 250);
    return W_('s', wHead(I.drop, 'Agua', `${(ml / 1000).toFixed(1).replace('.', ',')} / ${(target / 1000).toFixed(1).replace('.', ',')} L`) + `<div class="glasses">${Array.from({ length: glasses }, (_, i) => `<button class="glass-b ${i < full ? 'on' : ''}" data-a="glass" data-i="${i}" aria-label="Vaso ${i + 1}"></button>`).join('')}</div>`);
  } },
  nutrition: { name: 'Proteína', size: 's', need: () => E.mod(S, 'nutrition'), render(p, n) {
    const nl = S.nutrition.log?.[n.date] || []; const prot = nl.reduce((t, x) => t + (Number(x.protein) || 0), 0); const T = S.nutrition.targets?.protein || 0;
    return W_('s', wHead(I.fork, 'Proteína', `${nl.length} comida${nl.length === 1 ? '' : 's'}`) + `<div class="v2">${prot}<small> g${T ? ' / ' + T : ''}</small></div>${T ? `<div class="bar" style="--c:var(--green);margin-top:8px"><i style="width:${Math.min(100, prot / T * 100)}%"></i></div>` : ''}<button class="btn sm tint" style="margin-top:12px" data-a="meal-add">${svgS(I.camera, 14)} Añadir</button>`);
  } },
  sleep: { name: 'Sueño', size: 's', need: () => SERVER.whoop || E.mod(S, 'wake'), render(p, n) { if (!SERVER.whoop && p.bed == null) return '';
    const H = SERVER.whoop?.history || {}; const days = Array.from({ length: 7 }, (_, i) => E.addDays(n.date, i - 6)); const hrs = days.map(d => H[d]?.sleepHours ?? null); const mx = Math.max(9, ...hrs.filter(Boolean));
    const rec = p.recovery || SERVER.whoop?.recovery; const today = p.sleep?.hours ?? SERVER.whoop?.sleep?.hours;
    return W_('s', wHead(I.moon, 'Sueño', rec ? `<span style="color:${rec.score >= 67 ? 'var(--green)' : rec.score >= 34 ? 'var(--yellow)' : 'var(--red)'}">${rec.score}%</span>` : '') + (today != null ? `<div class="v2">${String(today).replace('.', ',')}<small> h</small></div>` : `<div class="v2">${p.bed != null ? E.fmt(p.bed) : '–'}<small> a dormir</small></div>`) +
      (hrs.some(Boolean) ? `<div class="sbars">${hrs.map((h, i) => `<i title="${E.prettyDate(days[i], { dow: false })}: ${h ?? '–'} h" style="height:${h ? Math.max(8, h / mx * 100) : 6}%;${i === 6 ? 'background:var(--accent)' : ''}"></i>`).join('')}</div>` : `<div class="tiny" style="margin-top:8px">${p.nextWake != null ? 'Mañana ' + E.fmt(p.nextWake) : ''}</div>`), '', 'data-go="salud"');
  } },
  move: { name: 'Entreno', size: 's', need: () => E.mod(S, 'training'), render(p, n) {
    const b = p.blocks.find(x => ['gym', 'run', 'workout'].includes(x.kind)); const mon = E.mondayOf(n.date); let done = 0;
    for (let d = mon; d <= n.date; d = E.addDays(d, 1)) for (const [id, v] of Object.entries(S.log?.[d]?.blocks || {})) if (v.status === 'done' && (id === 'gym' || id === 'run' || id.startsWith('gym:') || id.startsWith('run:') || id.startsWith('comp:'))) done++;
    const planned = Object.values(S.training.days || {}).filter(Boolean).length || 1;
    return W_('s', wHead(I.dumbbell, 'Entreno', `${done}/${planned} semana`) + `<div class="row" style="margin-top:6px"><div class="ringstack" style="width:58px;height:58px"><svg width="58" height="58">${ring(done / planned * 100, fc(E.mod(S, 'training').faction), 58, 7)}</svg></div><div class="grow"><div style="font-weight:600" class="ellipsis">${b ? esc(b.title) : 'Descanso'}</div><div class="tiny">${b ? (E.isDoneLike(b.status) ? 'Hecho' : E.fmt(b.start)) : 'Hoy no toca'}</div></div></div>${b?.kind === 'gym' ? `<button class="btn sm tint" style="margin-top:10px" data-a="session" data-r="${b.routineId || ''}">Registrar series</button>` : ''}`);
  } },
  week: { name: 'Semana', size: 'm', render(p, n) {
    const mon = E.mondayOf(n.date); const comp = E.weekCompliance(S, n.date, ctx());
    return W_('m', wHead(I.week, 'Semana', comp.total ? comp.pct + '%' : '') + `<div class="weekstrip" style="padding:8px 0 0">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = E.addDays(mon, i); const sc = d <= n.date ? E.dayScore(S, d) : null; const col = !sc ? 'var(--label4)' : sc.pct >= 80 ? 'var(--green)' : sc.pct >= 50 ? 'var(--orange)' : 'var(--red)';
      return `<button class="${d === n.date ? 'today' : ''}" data-a="day" data-d="${d}">${E.DOW_SHORT[i]}<svg width="30" height="30">${ring(sc?.pct || 0, col, 30, 4)}</svg></button>`; }).join('')}</div>`, '', 'data-go="semana"');
  } },
  screen: { name: 'Tiempo de pantalla', size: 's', need: () => SERVER.usage && (SERVER.usage.today.opens || S.settings.lock.usageLimit), render() {
    const u = SERVER.usage.today; const L = S.settings.lock.usageLimit; const top = Object.entries(u.apps || {}).filter(([, v]) => v.opens).sort((a, b) => b[1].minutes - a[1].minutes).slice(0, 2);
    return W_('s', wHead(I.lock, 'Pantalla', `${u.opens} aperturas`) + `<div class="v2">${u.minutes}<small> min${L ? ' / ' + L : ''}</small></div>${L ? `<div class="bar" style="margin-top:8px;--c:${u.minutes > L * .8 ? 'var(--red)' : 'var(--accent)'}"><i style="width:${Math.min(100, u.minutes / L * 100)}%"></i></div>` : ''}${top.length ? `<div class="tiny" style="margin-top:8px">${top.map(([a, v]) => `${esc(a)} ${v.minutes}′`).join(' · ')}</div>` : ''}`);
  } },
  money: { name: 'Dinero', size: 's', need: () => connected('bank') || connected('trading212') || connected('atajos'), render(p, n) {
    const x = SERVER.whoop.ext; const sp = connected('bank') ? E.metricValue('spend', n.date) : E.metricValue('spendCard', n.date);
    const g = (S.goals || []).find(g => ['spend', 'spendCard'].includes(g.auto?.metric)); const lim = g?.target;
    return W_('s', wHead(I.coin, 'Dinero', 'semana') + `<div class="v2">${fmtEur(sp)}</div>${lim ? `<div class="bar" style="margin-top:8px;--c:${sp > lim ? 'var(--red)' : 'var(--accent)'}"><i style="width:${Math.min(100, sp / lim * 100)}%"></i></div>` : ''}<div class="tiny" style="margin-top:8px">${[x.bank?.ok ? 'Saldo ' + fmtEur(x.bank.balance) : '', x.trading212?.ok && x.trading212.total != null ? 'Cartera ' + fmtEur(x.trading212.total) : ''].filter(Boolean).join(' · ') || 'gastado'}</div>`);
  } },
  strip: { name: 'Semana', size: 'l', render(p, n) { return W_('l', weekStrip(n), 'strip-w'); } },
  energy: { name: 'Energía', size: 'm', render(p, n) { if (E.softOn(S, n.date)) return '';
    const en = E.energyNow(S, n, ctx()); const W = 320, H = 86, a = en.wake - 30, b = en.wake + 17 * 60; const X = (m) => (m - a) / (b - a) * W, Y = (v) => H - 8 - v * (H - 22);
    let d = ''; for (let m = a; m <= b; m += 15) d += (m === a ? 'M' : 'L') + X(m).toFixed(1) + ' ' + Y(E.energyLevel(en.wake, m)).toFixed(1);
    const nx = X(Math.min(b, Math.max(a, n.min))), ny = Y(en.level); const col = { groggy: '#64D2FF', peak: 'var(--green)', dip: 'var(--orange)', peak2: 'var(--accent)', wind: '#64D2FF' };
    const z = en.zone || en.next; const debt = E.sleepDebt(ctx(), n.date, S.settings?.sleepNeed || 8);
    return W_('m', wHead(I.bolt, 'Energía', en.real ? `despertaste ${E.fmt(en.wake)}` : `según tu plan · ${E.fmt(en.wake)}`) +
      `<svg viewBox="0 0 ${W} ${H}" class="ecurve" preserveAspectRatio="none" role="img" aria-label="Curva de energía del día"><line x1="0" x2="${W}" y1="${H - 4}" y2="${H - 4}" stroke="var(--fill2)" stroke-width="6" stroke-linecap="round"/>${en.zones.map(zz => `<line x1="${X(zz.from) + 3}" x2="${X(zz.to) - 3}" y1="${H - 4}" y2="${H - 4}" stroke="${col[zz.k]}" stroke-width="6" stroke-linecap="round" opacity="${en.zone === zz ? 1 : .55}"/>`).join('')}<line x1="${nx}" x2="${nx}" y1="${ny + 8}" y2="${H - 10}" stroke="var(--label4)" stroke-width="1.5" stroke-dasharray="2 3"/><path d="${d}" fill="none" stroke="var(--label3)" stroke-width="2" stroke-linecap="round"/><circle cx="${nx}" cy="${ny}" r="5.5" fill="${z ? col[z.k] : 'var(--accent)'}" stroke="var(--card)" stroke-width="2.5"/></svg>
      <div class="row" style="margin-top:6px"><div class="grow"><b>${en.zone ? en.zone.name : z ? 'Luego: ' + z.name : 'Fin del día'}</b><span class="sub"> · ${en.zone ? `hasta ${E.fmt(en.zone.to)}` : z ? `${E.fmt(z.from)}` : ''}</span><div class="tiny">${z ? z.tip : ''}</div></div>${debt ? `<div class="center"><div class="v2" style="margin:0;font-size:22px;${debt.hours >= 5 ? 'color:var(--orange)' : ''}">${String(debt.hours).replace('.', ',')}<small> h</small></div><div class="tiny">deuda de sueño</div></div>` : ''}</div>`);
  } },
  read: { name: 'Lectura', size: 's', render(p, n) {
    const R = E.readingStats(S, n.date); const b = R.reading[0];
    if (!b) return W_('s', wHead(I.book, 'Lectura', R.year ? `${R.year} este año` : '') + `<div class="tiny" style="margin:10px 0">¿Qué estás leyendo?</div><button class="btn sm tint" data-a="book-add">Añadir libro</button>`, '', 'data-go="lectura"');
    const pct = b.pages ? Math.round((b.cur || 0) / b.pages * 100) : 0;
    return W_('s', wHead(I.book, 'Lectura', R.streak ? `${R.streak} días seguidos` : `${R.year} este año`) + `<div class="row" style="margin-top:8px;align-items:flex-start">${cover(b, 40)}<div class="grow"><div class="ellipsis" style="font-weight:600">${esc(b.title)}</div><div class="tiny">pág. ${b.cur || 0}${b.pages ? ' de ' + b.pages : ''}</div></div></div><div class="bar" style="margin-top:10px;--c:var(--orange)"><i style="width:${pct}%"></i></div><button class="btn sm tint" style="margin-top:10px" data-a="book-page" data-id="${b.id}">Voy por…</button>`, '', 'data-go="lectura"');
  } },
  focus: { name: 'Enfoque', size: 's', render(p, n) {
    const fw = E.focusWeek(S, n.date); const top = Object.entries(fw.by).slice(0, 2);
    return W_('s', wHead(I.bolt, 'Enfoque', 'semana') + `<div class="v2">${Math.round(fw.total / 6) / 10}<small> h</small></div><div class="tiny ellipsis" style="margin-top:4px">${top.length ? top.map(([k, v]) => `${esc(k)} ${Math.round(v / 6) / 10} h`).join(' · ') : 'Cronometra lo que estudias'}</div><button class="btn sm ${S.focus?.active ? 'tint' : 'primary'}" style="margin-top:10px" data-go="focus">${S.focus?.active ? 'En marcha' : 'Empezar'}</button>`);
  } },
  mood: { name: 'Ánimo', size: 's', need: () => now().min >= 17 * 60 || S.log?.[now().date]?.mood, render(p, n) {
    const m = S.log?.[n.date]?.mood; const F = ['Mal', 'Regular', 'Normal', 'Bien', 'Genial'];
    return W_('s', wHead(I.heart, 'Cómo estás', m ? 'apuntado' : 'hoy') + `<div class="moods">${F.map((f, i) => `<button class="${m === i + 1 ? 'on' : ''}" data-a="mood" data-v="${i + 1}" aria-label="${f}"><i style="--k:${i}"></i></button>`).join('')}</div><div class="tiny" style="margin-top:8px">${m ? 'Con 8 días verás qué te sienta bien.' : 'Un toque. Te enseñaré qué acompaña a tus mejores días.'}</div>`);
  } },
  streak: { name: 'Racha', size: 's', render(p, n) { const s = E.streakDays(S, n.date); return W_('s', wHead(I.bolt, 'Racha') + `<div class="v2">${s}<small> días</small></div><div class="tiny">seguidos por encima del 80 %</div>`); } },
  exam: { name: 'Próximo examen', size: 's', need: () => E.mod(S, 'study'), render(p, n) {
    const t = (S.tasks || []).filter(t => !t.done && ['examen', 'parcial'].includes(t.type) && t.date >= n.date).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!t) return W_('s', wHead(I.cal, 'Exámenes') + `<div class="tiny" style="margin-top:10px">Nada a la vista.</div>`);
    const left = E.diffDays(t.date, n.date); return W_('s', wHead(I.cal, t.type === 'parcial' ? 'Parcial' : 'Examen') + `<div class="v2" style="${left <= 3 ? 'color:var(--red)' : ''}">${left === 0 ? 'Hoy' : left}<small>${left === 0 ? '' : ' días'}</small></div><div class="sub ellipsis">${esc(t.subject || t.title)}</div>`, '', 'data-go="semana"');
  } },
  goal: { name: 'Objetivos', size: 's', need: () => (S.goals || []).length, render(p, n) {
    return W_('s', wHead(I.year, 'Objetivos') + S.goals.slice(0, 3).map(g => { const gp = E.goalProgress(S, g, n.date); return `<div style="margin-top:8px"><div class="row tiny"><span class="ellipsis grow" style="color:var(--label)">${esc(g.title)}</span><span style="${gp.state === 'behind' ? 'color:var(--orange);font-weight:700' : ''}">${gp.composite ? `${gp.current}/${gp.target}` : gp.whoop ? (gp.current ?? '–') + ' ' + esc(g.unit || '') : gp.pct + '%'}</span></div><div class="bar" style="height:4px;margin-top:4px;--c:${fc(g.faction)}"><i style="width:${gp.pct}%"></i></div></div>`; }).join(''), '', 'data-go="ano"');
  } },
};
const DEFAULT_WIDGETS = ['capture', 'hero', 'now', 'strip', 'top3', 'plan', 'energy', 'focus', 'read', 'mood', 'water', 'nutrition', 'sleep', 'move', 'money', 'screen', 'week', 'streak', 'exam', 'goal'];
function ensureWidgets() {
  const t = S.appearance.today || [];
  if (!t.some(c => c.id === 'hero')) { S.appearance.today = DEFAULT_WIDGETS.map(id => ({ id, on: true })); return; }
  for (const id of DEFAULT_WIDGETS) if (!t.some(c => c.id === id)) t.push({ id, on: false });
  S.appearance.today = t.filter(c => WIDGETS[c.id]);
  if (!S.appearance.w3) { S.appearance.w3 = true; if (!S.appearance.today.some(c => c.id === 'strip')) { const i = S.appearance.today.findIndex(c => c.id === 'now'); S.appearance.today.splice(i + 1, 0, { id: 'strip', on: true }); } }
  if (!S.appearance.w4) { S.appearance.w4 = true; const keep = ['capture', 'hero', 'now', 'strip', 'plan', 'sleep', 'energy', 'focus', 'read', 'exam']; const seen = new Set(); S.appearance.today = S.appearance.today.filter(c => !seen.has(c.id) && seen.add(c.id)); for (const c of S.appearance.today) c.on = keep.includes(c.id); S.appearance.w2 = true; S.appearance.w3 = true; }
  if (!S.appearance.w2) { S.appearance.w2 = true; for (const id of ['energy', 'focus', 'read', 'mood']) { const c = S.appearance.today.find(x => x.id === id); if (c) c.on = true; } }
}
function bento(p, n, d, isToday) {
  ensureWidgets();
  const on = S.appearance.today.filter(c => c.on && WIDGETS[c.id] && (!WIDGETS[c.id].need || WIDGETS[c.id].need())).filter(c => isToday ? !['hero', 'now'].includes(c.id) : c.id === 'plan');
  const MAIN = ['capture', 'hero', 'now', 'strip', 'plan']; const seen = new Set(); const uniq = on.filter(c => !seen.has(c.id) && seen.add(c.id));
  const main = uniq.filter(c => MAIN.includes(c.id)), side = uniq.filter(c => !MAIN.includes(c.id));
  const r = (c, i) => { try { return WIDGETS[c.id].render(p, n, d, isToday).replace(/^<(\w+) class="/, `<$1 style="--i:${i}" class="`); } catch (e) { console.error(c.id, e); return ''; } };
  return `<div class="today2"><div class="tmain">${main.map(r).join('')}${isToday ? healthBlock(p, n) : ''}</div>${side.length ? `<aside class="tside"><div class="bento">${side.map((c, i) => r(c, i + main.length)).join('')}</div><button class="btn sm wedit" data-a="w-sheet">Elegir qué ver aquí</button></aside>` : ''}</div>`;
}

// ───────── AÑO EN DÍAS Y RUEDA ─────────
function yearInDays(n) {
  const y = n.date.slice(0, 4); const start = `${y}-01-01`; const off = E.isoDow(start) - 1; const c = 11, g = 3; let s = '';
  for (let i = 0; i < 366; i++) { const d = E.addDays(start, i); if (d.slice(0, 4) !== y) break; const k = i + off; const col = Math.floor(k / 7), row = k % 7;
    const sc = d < n.date ? E.dayScore(S, d) : null; const op = sc ? .18 + .82 * sc.pct / 100 : 1;
    s += `<rect x="${col * (c + g)}" y="${row * (c + g)}" width="${c}" height="${c}" rx="3" fill="${sc ? 'var(--accent)' : d === n.date ? 'var(--label3)' : 'var(--fill2)'}" fill-opacity="${op.toFixed(2)}"><title>${E.prettyDate(d)}${sc ? ': ' + sc.pct + '%' : ''}</title></rect>`; }
  return `<svg viewBox="0 0 ${54 * (c + g)} ${7 * (c + g)}" width="100%" style="display:block">${s}</svg>`;
}
function lifeWheel(n) {
  const st = E.periodStats(S, E.addDays(n.date, -27), E.addDays(n.date, -1), { today: n.date });
  const fs = S.factions.map(f => ({ f, v: st.by[f.id]?.total ? st.by[f.id].done / st.by[f.id].total : null })).filter(x => x.v != null);
  if (fs.length < 3) return '';
  const R = 110, C = 150; const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / fs.length; return [C + Math.cos(a) * r, C + Math.sin(a) * r]; };
  let g = [.25, .5, .75, 1].map(k => `<polygon points="${fs.map((_, i) => pt(i, R * k).join(',')).join(' ')}" fill="none" stroke="var(--sep)"/>`).join('');
  g += `<polygon points="${fs.map((x, i) => pt(i, R * Math.max(.04, x.v)).join(',')).join(' ')}" fill="var(--accent)" fill-opacity=".22" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`;
  g += fs.map((x, i) => { const [px, py] = pt(i, R * Math.max(.04, x.v)); const [lx, ly] = pt(i, R + 24); return `<circle cx="${px}" cy="${py}" r="4" fill="${x.f.color}" stroke="var(--card)" stroke-width="2"><title>${esc(x.f.name)}: ${Math.round(x.v * 100)}%</title></circle><text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" font-size="12" font-weight="600" fill="var(--label)">${esc(x.f.name)} <tspan fill="var(--label2)">${Math.round(x.v * 100)}%</tspan></text>`; }).join('');
  return `<div class="section">Rueda de facciones <small>28 días</small></div><div class="card"><svg viewBox="0 ${fs.length === 3 ? "10 300 225" : "0 300 300"}" width="100%" style="max-width:360px;display:block;margin:0 auto;overflow:visible">${g}</svg></div>`;
}

// ───────── DISPOSITIVOS ─────────
async function deviceSheet() {
  const link = `${location.origin}/?u=${UID}`;
  const sh = sheet(`<h3>Usar en otro dispositivo</h3><div class="sub">Abre este enlace en el iPad o el Mac y tendrás tus mismos datos, sincronizados.</div>
    <div id="qr" style="background:#fff;border-radius:18px;padding:16px;width:220px;margin:18px auto"></div>
    <div class="row"><input class="field" readonly value="${esc(link)}"><button class="btn sm" data-a="copy" data-v="${esc(link)}">Copiar</button></div>
    ${navigator.share ? `<div style="margin-top:10px"><button class="btn block" id="shr">Compartir (AirDrop)</button></div>` : ''}
    <div class="list" style="margin-top:18px">
      <div class="li"><div class="grow"><b>iPhone y iPad</b><div class="sub">Abre el enlace en Safari (o escanea el código con la cámara). Desde esa misma página: Compartir → Añadir a pantalla de inicio. Así el icono ya lleva tus datos.</div></div></div>
      <div class="li"><div class="grow"><b>Mac</b><div class="sub">Pega el enlace en Safari (con la copia universal te llega desde el iPhone). Desde esa página: Archivo → Añadir al Dock. Se abre como una app, con sus avisos.</div></div></div>
      <div class="li"><div class="grow"><b>Comprobar</b><div class="sub">En cada uno, Ajustes debe mostrar tu nombre y tus objetivos. Si sale vacío, pega el enlace en la pantalla de inicio de LifeOS.</div></div></div>
      <div class="li"><div class="grow"><b>Avisos</b><div class="sub">Actívalos solo en los dispositivos donde los quieras (Ajustes → Avisos).</div></div></div></div>
    <div class="tiny" style="margin-top:10px">Este enlace lleva tu ID: no lo compartas con nadie.</div>`);
  sh.querySelector('#shr')?.addEventListener('click', () => navigator.share({ title: 'LifeOS', url: link }).catch(() => {}));
  try { const { default: qrcode } = await import('./vendor/qrcode.mjs'); const q = qrcode(0, 'M'); q.addData(link); q.make(); sh.querySelector('#qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch { sh.querySelector('#qr').remove(); }
}
const LOOKS = {
  'Grafito': { theme: 'dark', accent: '#8E8E93', style: 'solid' }, 'Medianoche': { theme: 'dark', accent: '#5E5CE6', style: 'glass' },
  'Brasa': { theme: 'dark', accent: '#FF6B2C', style: 'glass' }, 'Océano': { theme: 'dark', accent: '#0A84FF', style: 'glass' },
  'Menta': { theme: 'dark', accent: '#30D158', style: 'solid' }, 'Papel': { theme: 'light', accent: '#0A84FF', style: 'solid' },
  'Arena': { theme: 'light', accent: '#FF9F0A', style: 'solid' }, 'Lavanda': { theme: 'light', accent: '#7D7AFF', style: 'glass' },
};

// ───────── dibujo ─────────
function draw() {
  setTimeout(async () => { const st = document.getElementById('pushst'); if (!st || st.dataset.done) return; st.dataset.done = 1; const v = await pushState0(); const b = document.getElementById('pushbtn'); if (v === 'on') { localStorage.setItem(LS + ':push', 'on'); st.textContent = 'Activadas'; if (b) { b.textContent = 'Probar'; b.dataset.a = 'push-test'; } } else if (v === 'denied') st.textContent = 'Bloqueadas: actívalas en Ajustes del sistema → Notificaciones → LifeOS'; else if (v === 'none') st.textContent = 'Este navegador no las admite: ábrelo desde el icono de inicio'; else st.textContent = 'Sin activar'; }, 50);
  applyTheme(); if (S) { E.bindState(S); try { checkAch(); } catch { } } E.setToday(now().date);
  const r = route(); const app = $('#app');
  if (!S && !pulled) { app.innerHTML = ''; return; }
  if (!S) { S = E.blankState({ start: null }); save(false); }
  if (!S.setupDone && !['setup', 'ajustes', 'ano', 'hoy'].includes(r)) { location.hash = '#/setup'; return; }
  const views = { hoy: viewHoy, semana: viewSemana, ano: viewAno, salud: viewSalud, ajustes: viewAjustes, lock: viewLock, close: viewClose, setup: viewSetup, plan: viewPlan, brief: viewBrief, wrapped: viewWrapped, coach: viewCoach, justify: viewJustify, focus: viewFocus, lectura: viewLectura, atajos: viewAtajos, programas: viewProgramas, cartera: viewCartera, notas: viewNotas, agenda: viewAgenda };
  if (r === 'hoy' && !viewDate && S.setupDone && S.lastBrief !== now().date && !E.softOn(S, now().date) && now().min < 13 * 60) { const p0 = plan(now().date); if (!p0.paused && !p0.unplanned) { location.hash = '#/brief'; return; } }
  const v = r.startsWith('f/') ? () => viewFaccion(r.slice(2)) : views[r] || viewHoy; const full = ['lock', 'setup', 'plan', 'brief', 'wrapped', 'coach', 'justify', 'focus'].includes(r);
  const scroll = window.scrollY;
  app.innerHTML = v() + (full ? '' : tabbar(r));
  app.className = full ? (r === 'coach' ? 'app' : '') : 'app'; document.documentElement.dataset.route = r;
  window.scrollTo(0, scroll); wireArc();
  const wire = (ta, prev) => { if (ta) ta.oninput = () => { $(prev).innerHTML = splitCapture(ta.value).map(l => capChip(E.parseCapture(l, S, now().date, now().min))).join(''); }; };
  const jm = $('#jmic'); if (jm) jm.onclick = () => listen($('#jtxt'), jm);
  wire($('#closecap'), '#closeprev'); wire($('#plcap'), '#plprev'); wire($('#wcap'), '#wcapprev');
}
function capChip(x) {
  const D = (d) => d ? E.prettyDate(d, { dow: true }) : '';
  const L = { reminder: () => `Te aviso ${repLabel(x)} a las ${x.time} · ${x.title}`, task: () => x.type === 'tarea' ? `Tarea · ${x.title}${x.date ? ' · ' + D(x.date) : ' · hoy'}` : `${E.cap ? '' : ''}${x.type[0].toUpperCase() + x.type.slice(1)} · ${x.subject || x.title} · ${D(x.date)}${x.time ? ' ' + x.time : ''}`,
    event: () => `${x.title} · ${D(x.date)} ${x.start}${x.minutes ? ` (${x.minutes} min)` : ''}`, recurring: () => `${x.title} · cada ${x.days.map(d => E.DOWS[d - 1]).join(', ')} ${x.start}–${x.end}${x.to ? `, hasta el ${E.prettyDate(x.to, { dow: false })}` : ''}`, habit: () => `${x.title}, ${x.minutes} min${x.to ? ` hasta el ${E.prettyDate(x.to, { dow: false })}` : ''}`,
    trip: () => `Viaje · ${x.dest} · ${E.prettyDate(x.from, { dow: false })} – ${E.prettyDate(x.to, { dow: false })}`, meeting: () => `${x.mkind} · ${x.with || '¿con quién?'} · ${D(x.date)}${x.time ? ' ' + x.time : ''}`,
    delegate: () => `Delegar a ${x.who} · ${x.what}`, gift: () => `${x.occasion || 'Regalo'} · ${x.who}${x.date ? ' · ' + D(x.date) : ''}`, meal: () => `${x.meal}${x.text ? ' · ' + x.text : ''}${x.protein ? ' · ' + x.protein + ' g' : ''}`,
    book: () => `Libro: ${x.title}${x.pages ? `, ${x.pages} páginas` : ''}`, water: () => `Agua · ${x.ml} ml`, party: () => 'Noche fuera', goal: () => `Objetivo · ${x.title}`, projectLog: () => 'Avance de proyecto', error: () => x.msg, none: () => '' };
  const t = (L[x.kind] || (() => x.kind))(); if (!t) return '';
  return `<span class="chip ${x.kind === 'error' ? 'err' : ''}" style="height:auto;padding:6px 12px;white-space:normal">${esc(t)}</span>`;
}
// Separa «gym a las 7, examen el martes, comprar leche» sin romper «cena con Ana el viernes, 21:30»
// El libro es lo que tú escribes: título y páginas. Si faltan las páginas, se piden una vez
function bookPages(title) {
  const b = E.readingOf(S).books.find(x => E.norm(x.title) === E.norm(title)); if (!b || b.pages) return; const v = prompt(`¿Cuántas páginas tiene ${title}?`, ''); const k = Number(v); if (k > 0) { b.pages = k; b.updatedAt = Date.now(); save(); }
}
function splitCapture(text) {
  const out = []; for (const part of String(text || '').split(/\n|;/)) { if (E.parseBook(part)) { out.push(part.trim()); continue; } for (const bit of part.split(',')) { const b = bit.trim(); if (!b) continue; const onlyWhen = /^(el |a las |de |del |hoy|mañana|manana|pasado|\d)/i.test(b) && !/[a-záéíóúñ]{4,}/i.test(b.replace(/\b(el|a las|de|del|hoy|mañana|pasado|lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|que viene|las)\b/gi, ''));
      if (onlyWhen && out.length) out[out.length - 1] += ', ' + b; else out.push(b); } }
  return out;
}
const applyCap = (x) => E.applyCapture(S, x, now().date);
function liveTick() {
  sunTick();
  if (!S?.setupDone && route() !== 'hoy') return;
  const n = now();
  if (n.min !== lastMinute) { lastMinute = n.min; if (['hoy', 'lock'].includes(route()) && !document.querySelector('.sheet') && !document.activeElement?.matches('input,textarea,select')) draw(); return; }
  if (route() === 'focus') { const el = $('#fclock'); if (el) updateFocusClock(); return; }
  if (route() === 'hoy' && !viewDate) { const el = $('#live'); if (el) { const p = plan(n.date); if (!p.paused && !p.unplanned) el.innerHTML = liveCard(p, n); } }
}
let _entT; function navigate() { document.documentElement.dataset.enter = '1'; clearTimeout(_entT); _entT = setTimeout(() => delete document.documentElement.dataset.enter, 900); expanded = null; if (route() !== 'plan') PL = null; const run = () => { draw(); window.scrollTo(0, 0); }; if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = document.startViewTransition(run); for (const k of ['ready', 'finished', 'updateCallbackDone']) t[k]?.catch?.(() => {}); } else run(); }

// ───────── eventos ─────────
document.addEventListener('toggle', (e) => { const k = e.target?.dataset?.fold; if (k) e.target.open ? openSet.add(k) : openSet.delete(k); }, true);
document.addEventListener('click', async (ev) => {
  const a0 = ev.target.closest('[data-a]'); const g = ev.target.closest('[data-go]'); if (g && !(a0 && g.contains(a0))) { viewDate = null; go(g.dataset.go); return; }
  const a = a0; if (!a || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox')) return;
  const { a: act, id, d, v } = a.dataset; if (act !== 'expand') ev.stopPropagation();
  const n = now();
  switch (act) {
    case 'arc-plan': document.querySelector('.timeline')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'expand': { const eb = plan(d).blocks.find(x => x.id === id); if (eb?.kind === 'read' && /^Elige/.test(eb.title)) { bookSheet(); break; } } expanded = expanded === d + id ? null : d + id; draw(); break;
    case 'acc-up': accSheet(); break;
    case 'done': { { const eb = plan(d).blocks.find(x => x.id === id); if (eb?.kind === 'read' && /^Elige/.test(eb.title)) { bookSheet(); break; } } if (finHabit() && id === `habit:${finHabit().id}` && S.log?.[d]?.blocks?.[id]?.status !== 'done') { accSheet(); break; } if (id.startsWith('meetf:')) { const m = (S.meetings || []).find(x => x.id === id.slice(6)); if (m) followSheet(m); break; }
      if (id.startsWith('fin:rec:') && S.log?.[d]?.blocks?.[id]?.status !== 'done') E.financeDone(S, d, id.slice(8), SERVER.whoop?.ext?.prices || {});
      if (id.startsWith('dele:') && S.log?.[d]?.blocks?.[id]?.status !== 'done') { const x = (S.delegated || []).find(z => z.id === id.slice(5)); if (x && confirm(`¿${x.who} ya lo ha hecho?\n\n${x.what}`)) x.done = true; else if (x) x.due = E.addDays(d, 2); }
      const cur = S.log?.[d]?.blocks?.[id]?.status; const bb = plan(d).blocks.find(x => x.id === id); if (cur !== 'done') { burst(a, bb?.faction ? fc(bb.faction) : 'var(--green)'); setTimeout(() => { document.querySelectorAll(`[data-a="done"][data-id="${CSS.escape(id)}"]`).forEach(x => x.classList.add('done-pop')); const pr = E.dayProgress(S, plan(d)); if (pr.total && pr.done === pr.total) toast('Día completo'); }, 30); } setStatus(d, id, cur === 'done' ? null : 'done', bb?.kind === 'run' ? { km: bb.km ?? S.training?.runKm } : {}); if (cur !== 'done' && bb?.programId) E.programDone(S, d, bb); save(); if (cur !== 'done' && bb?.kind === 'gym' && bb.routineId && d === n.date) setTimeout(() => sessionSheet(bb.routineId), 500); if (cur !== 'done') navigator.vibrate?.(12); break; }
    case 'goplan': go('plan'); break;
    case 'wcap': { const ta = $('#wcap'); const lines = splitCapture(ta?.value); if (!lines.length) break; const R = lines.map(l => ({ l, x: E.parseCapture(l, S, n.date, now().min) })); const bad = R.filter(r => r.x.kind === 'error'), ok = R.filter(r => !['error', 'none'].includes(r.x.kind)); const msgs = ok.map(r => applyCap(r.x)); if (ok.length) save(); { const nb = ok.find(r => r.x.kind === 'book' && !r.x.pages); if (nb) bookPages(nb.x.title); } if (bad.length) { setTimeout(() => { const t2 = $('#wcap'); if (t2) { t2.value = bad.map(r => r.l).join('\n'); t2.focus(); } }, 60); toast(bad[0].x.msg); } else toast(msgs.length === 1 ? msgs[0] : `${msgs.length} cosas ordenadas`); break; }
    case 'glass': { S.nutrition.water ??= {}; const i = Number(a.dataset.i); const cur = Math.floor((S.nutrition.water[n.date] || 0) / 250); S.nutrition.water[n.date] = (i + 1 === cur ? i : i + 1) * 250; save(); navigator.vibrate?.(8); break; }
    case 'hab': { if (finHabit() && id === `habit:${finHabit().id}` && S.log?.[n.date]?.blocks?.[id]?.status !== 'done') { accSheet(); break; } const on = S.log?.[n.date]?.blocks?.[id]?.status === 'done'; if (!on) burst(a, 'var(--green)'); setStatus(n.date, id, on ? null : 'done'); save(); break; }
    case 'devices': deviceSheet(); break;
    case 'bg-photo': { const f = await pickPhoto(); if (!f) break; toast('Subiendo…'); try { const data = await compress(f, 2200); const r = await api('photo', { method: 'POST', body: { u: UID, data, kind: 'bg' } }); S.appearance.bg = r.path; S.appearance.style = 'glass'; save(); toast('Fondo puesto'); } catch (e) { toast('No se pudo subir: ' + e.message.slice(0, 40)); } break; }
    case 'bg-clear': S.appearance.bg = null; save(); break;
    case 'mode-pick': { const cur = plan(d).mode; const sh = sheet(`<h3>Modo del día</h3><div class="sub" style="margin-bottom:12px">Cambia cómo se reparte el día. Solo afecta a ${d === n.date ? 'hoy' : E.prettyDate(d)}.</div><div class="list">${Object.entries(E.MODES).map(([k, l]) => `<button class="li" style="width:100%;text-align:left" data-a="mode" data-v="${k}" data-d="${d}"><div class="grow">${l}</div>${cur === k ? `<span style="color:var(--accent)">${svgS(I.check, 18)}</span>` : ''}</button>`).join('')}</div>`); sh.addEventListener('click', (e) => { if (e.target.closest('[data-a=mode]')) setTimeout(() => closeSheet(), 0); }); break; }
    case 'focus-block': { const b = plan(d).blocks.find(x => x.id === id); E.focusStart(S, n, { subject: b?.subjectName || b?.title || '', blockId: id, minutes: b ? Math.min(90, b.end - Math.max(b.start, n.min)) : null }); save(false); go('focus'); break; }
    case 'focus-go': { const subj = ($('#fsubj')?.value || '').trim() || FX.subject || ''; const m = FX.min || null; const p0 = plan(n.date); const { cur } = E.currentBlock(p0, n.min); const blockId = cur && focusable(cur) && !E.isDoneLike(cur.status) && (!subj || cur.title.toLowerCase().includes(subj.toLowerCase().slice(0, 5))) ? cur.id : null; E.focusStart(S, n, { subject: subj, blockId, minutes: m }); if ($('#fsim')?.checked) S.focus.active.sim = true; FX.sim = false; save(false); draw(); navigator.vibrate?.(12); break; }
    case 'focus-pause': E.focusPause(S); save(false); draw(); break;
    case 'focus-stop': { const wasSim = S.focus?.active?.sim; const subj0 = S.focus?.active?.subject; const r = E.focusStop(S, n); if (wasSim && r?.min) { const g = prompt('Simulacro terminado. ¿Qué nota te pondrías (0–10)?'); if (g) { S.grades ??= { subjects: [] }; let sb = S.grades.subjects.find(x => subj0 && x.name.toLowerCase().includes(subj0.toLowerCase().slice(0, 5))); if (!sb && subj0) { sb = { id: E.uid(), name: subj0, credits: 6, target: 7, items: [] }; S.grades.subjects.push(sb); } if (sb) { (sb.sims ??= []).push({ date: n.date, grade: Number(g.replace(',', '.')), min: r.min }); sb.updatedAt = Date.now(); } } } save(false); toast(r?.min ? `${r.min} min${r.subject ? ' de ' + r.subject : ''}${r.marked ? ' · bloque hecho' : ''}` : 'Parado'); draw(); break; }
    case 'fx-subj': FX.subject = v; draw(); break;
    case 'fx-min': FX.min = Number(v) || null; draw(); break;
    case 'book-add': bookSheet(); break;
    case 'gr-fromterm': { const t = E.activeTerm(S, n.date); S.grades ??= { subjects: [] }; for (const x of t?.subjects || []) { const nm = typeof x === 'string' ? x : x.name; if (!S.grades.subjects.some(z => z.name === nm)) S.grades.subjects.push({ id: E.uid(), name: nm, credits: 6, target: 7, items: [] }); } save(); toast('Asignaturas creadas. Pon en cada una cómo se evalúa'); break; }
    case 'exam-grade': { const t = (S.tasks || []).find(x => x.id === id); if (t) examGradeSheet(t); break; }
    case 'gr-new': gradeSheet(); break;
    case 'gr-edit': gradeSheet(S.grades.subjects.find(x => x.id === id)); break;
    case 'gr-item': { const sb = S.grades.subjects.find(x => x.id === id); const it = sb.items.find(x => x.id === v); const g = prompt(`Nota de ${it.name} (${sb.name}), sobre 10. Vacío para quitarla.`, it.grade ?? ''); if (g === null) break; it.grade = g.trim() === '' ? null : Math.max(0, Math.min(10, Number(g.replace(',', '.')))); sb.updatedAt = Date.now(); save(); break; }
    case 'sim-go': FX.sim = true; FX.min = 90; go('focus'); break;
    case 'meet-new': meetSheet(); break;
    case 'meet-edit': meetSheet(S.meetings.find(x => x.id === id)); break;
    case 'meet-follow': { const m = (S.meetings || []).find(x => x.id === id); if (m) followSheet(m); break; }
    case 'dele-new': { const t = prompt('Persona: qué (p. ej. Marta: diapositivas del caso el jueves)'); if (!t) break; const x = E.parseCapture('delegar a ' + t, S, n.date, now().min); if (x.kind === 'delegate') { toast(E.applyCapture(S, x, n.date)); save(); } else toast('Escríbelo como «persona: qué»'); break; }
    case 'dele-done': { const x = S.delegated.find(z => z.id === id); x.done = true; x.updatedAt = Date.now(); save(); toast('Hecho'); break; }
    case 'trip-new': eventSheet({ trip: true, date: n.date }); break;
    case 'trip-edit': tripSheet(S.trips.find(x => x.id === id)); break;
    case 'pack-tick': { const t = S.trips.find(x => x.id === id); const k = t.packing.find(x => x.id === v); k.done = !k.done; t.updatedAt = Date.now(); save(); break; }
    case 'gift-new': giftSheet(); break;
    case 'gift-edit': giftSheet(S.gifts.find(x => x.id === id)); break;
    case 'gift-done': { const g = S.gifts.find(x => x.id === id); g.bought = true; g.updatedAt = Date.now(); save(); toast('Comprado'); break; }
    case 'frec-new': recSheet(); break;
    case 'frec-edit': recSheet(S.finance.recurring.find(x => x.id === id)); break;
    case 'lvl-up': { const u = E.levelUps(S, n.date)[Number(a.dataset.i)]; if (u) { E.applyLevelUp(S, u); save(); toast('Listón subido'); } break; }
    case 'pl-up': { const l = PL.dr?.lines?.[Number(a.dataset.i)]; if (l?.up) { E.applyLevelUp(S, l.up); save(false); toast('Listón subido'); draw(); } break; }
    case 'pl-draft': { for (const [dd, ld] of Object.entries(PL.dr?.loads || {})) if (PL.draft.days[dd]) PL.draft.days[dd].load = ld; draw(); toast('Cargas aplicadas'); break; }
    case 'pl-ai': { toast('Pensando…'); try { const r = await api('coach', { method: 'POST', body: { u: UID, mode: 'review', draft: PL.dr } }); PL.ai = r.text; draw(); } catch (e) { toast('IA: ' + e.message.slice(0, 50)); } break; }
    case 'pat-drop': { const h0 = S.habits.find(x => x.id === id); const dw = Number(a.dataset.d); if (!h0) break; h0.days = (h0.days || [1, 2, 3, 4, 5, 6, 7]).filter(x => x !== dw); save(); toast(`${h0.title}: fuera los ${DOWL[dw - 1]}`); break; }
    case 'prog-new': programSheet(v); break;
    case 'prog-edit': { const p = (S.programs || []).find(x => x.id === id); if (p) programSheet(p.type, p); else if (v) programSheet(v); break; }
    case 'prog-pause': { const p = S.programs.find(x => x.id === id); p.active = p.active === false; p.updatedAt = Date.now(); closeSheet(); save(); break; }
    case 'prog-del': { if (!confirm('¿Quitar este programa? Lo hecho queda en tu historial.')) break; tomb(id); S.programs = S.programs.filter(x => x.id !== id); closeSheet(); save(); break; }
    case 'pf-refresh': { toast('Actualizando precios…'); try { const r = await api(`connect/prices/refresh?u=${UID}`); SERVER.whoop = { ...(SERVER.whoop || {}), ext: { ...(SERVER.whoop?.ext || {}), prices: r.prices }, history: r.history }; draw(); const bad = Object.entries(r.prices || {}).filter(([k, x]) => k !== '_at' && x.error).length; toast(bad ? `${bad} sin precio: ponlo a mano` : 'Precios al día'); } catch (e) { toast('No se pudo: ' + e.message.slice(0, 40)); } break; }
    case 'pos-add': posSheet(); break;
    case 'pos-edit': posSheet((S.finance?.positions || []).find(x => x.id === id)); break;
    case 'planb': planBSheet(d); break;
    case 'planb-set': { const r = routineById(id); S.planB ??= {}; S.planB[d] = { id: r.id, name: r.name, exercises: r.exercises, min: r.min || 45 }; closeSheet(); save(); toast('Plan B para hoy'); break; }
    case 'planb-gen': { const p0 = plan(d); const g = p0.blocks.find(b => b.kind === 'gym'); const want = new Set((routineById(g?.routineId)?.exercises || []).flatMap(musclesOf)); const ex = (S.training.bank || []).filter(x => x.equip !== 'gym' && !S.deleted?.[x.id] && (!want.size || x.muscles.some(m => want.has(m)))).slice(0, 6).map(x => x.name); S.planB ??= {}; S.planB[d] = { name: 'Sin gym', exercises: ex, min: 40 }; closeSheet(); save(); toast('Plan B para hoy'); break; }
    case 'planb-clear': delete S.planB[d]; closeSheet(); save(); break;
    case 'bank-new': bankSheet(); break;
    case 'bank-edit': bankSheet((S.training.bank || []).find(x => x.id === id)); break;
    case 'bank-base': { S.training.bank ??= []; const have = new Set(S.training.bank.map(x => x.name.toLowerCase())); for (const [name, m, equip] of BANK_BASE) if (!have.has(name.toLowerCase())) S.training.bank.push({ id: E.uid(), name, muscles: m.split(','), equip }); save(); toast(`${BANK_BASE.length} ejercicios importados · edítalos a tu gusto`); break; }
    case 'diet-save': { const name = prompt('Nombre de la dieta (p. ej. Definición, Volumen, Exámenes)'); if (!name) break; const goal = prompt('Objetivo (opcional)', '') || ''; S.diets ??= []; const x = { id: E.uid(), name, goal, targets: { ...(S.nutrition.targets || {}) }, meals: (S.nutrition.meals || []).map(m => ({ ...m })), at: Date.now() }; S.diets.push(x); S.nutrition.activeDiet = x.id; save(); toast('Dieta guardada'); break; }
    case 'diet-use': { const x = S.diets.find(z => z.id === id); if (!confirm(`¿Usar «${x.name}»? Cambia tus comidas fijas y objetivos.`)) break; S.nutrition.meals = x.meals.map(m => ({ ...m, id: E.uid() })); S.nutrition.targets = { ...(S.nutrition.targets || {}), ...x.targets }; S.nutrition.activeDiet = x.id; save(); toast(`Dieta: ${x.name}`); break; }
    case 'diet-del': { if (!confirm('¿Quitar esta dieta guardada?')) break; tomb(id); S.diets = S.diets.filter(z => z.id !== id); save(); break; }
    case 'fast-skip': { setStatus(d, id, 'skip', { note: 'saltado' }); save(); toast('Apuntado. Mañana otra vez.'); break; }
    case 'srs-from': { const P = (S.programs || []).filter(p => p.type === 'srs' && !S.deleted?.[p.id]); const t = prompt('Tema para repasar', v || ''); if (!t) break; let p = P[0]; if (!p) { S.programs ??= []; p = { id: E.uid(), type: 'srs', title: 'Repaso', active: true, start: n.date, config: { perDay: 3 }, items: [] }; S.programs.push(p); } E.srsAdd(p, t, n.date); p.updatedAt = Date.now(); save(); toast('Lo repasarás mañana, en 3, 7, 16 y 35 días'); break; }
    case 'book-edit': bookSheet((S.reading?.books || []).find(b => b.id === id)); break;
    case 'book-page': pageSheet(id); break;
    case 'book-start': { const b = E.readingOf(S).books.find(x => x.id === id); if (b) { b.status = 'reading'; b.start ??= n.date; b.updatedAt = Date.now(); save(); } break; }
    case 'mood': { E.setMood(S, n.date, Number(v)); save(); navigator.vibrate?.(8); toast('Apuntado'); break; }
    case 'justify-go': { const t = ($('#jtxt')?.value || '').trim(); if (t.length < (S.settings.lock.minExcuseChars || 20)) { toast(`Cuéntalo un poco más (mín. ${S.settings.lock.minExcuseChars || 20} caracteres)`); break; } rec?.stop(); const st = E.lockStatus(S, n, { ...ctx(), app: 'LifeOS' }); const msg = E.applyExcuse(S, n, t, st.reasons); save(false); toast(msg.split('.')[0]); go('hoy'); break; }
    case 'test-lock': { try { const r = await api(`lock?u=${UID}&app=&format=json`); toast(r.locked ? `Bloqueado: ${r.reasons[0].title}` : 'Funciona: ahora mismo no estás bloqueado'); } catch { toast('No conecta con el servidor'); } break; }
    case 'metric-set': { const m = E.WHOOP_METRICS[v]; const val = prompt(`${m.name} (${m.unit})`, E.manualValue(S, v, n.date) ?? ''); if (val != null && val !== '') { S.metrics ??= {}; (S.metrics[v] ??= []).push({ date: n.date, value: Number(String(val).replace(',', '.')) }); save(); toast('Apuntado'); } break; }
    case 'look': Object.assign(S.appearance, LOOKS[v]); save(); break;
    case 'cstyle': S.appearance.style = v; save(); break;
    case 'reflow': S.reflow ??= {}; S.reflow[n.date] = { from: n.min, at: Date.now() }; save(); toast('Día reajustado desde ahora'); break;
    case 'brief-go': { const w = plan(n.date).blocks.find(b => b.id === 'wake' && !E.isDoneLike(b.status)); if (w) setStatus(n.date, 'wake', 'done'); S.lastBrief = n.date; save(false); go('hoy'); break; }
    case 'sem-tab': semTab = v; draw(); break;
    case 'cal-m': { const [y, m] = (calM || n.date.slice(0, 7)).split('-').map(Number); const k = v === '0' ? null : y * 12 + m - 1 + Number(v); calM = k == null ? null : `${Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, '0')}`; calD = calM ? (calM === n.date.slice(0, 7) ? null : calM + '-01') : null; draw(); break; }
    case 'cal-d': calD = d === n.date ? null : d; if (calM || d.slice(0, 7) !== n.date.slice(0, 7)) calM = d.slice(0, 7); draw(); break;
    case 'cal-row': { const o = ownOf(id, d); if (o) editOwn(o, d); else blockSheet(id, d); break; }
    case 'blk-edit': { const o = ownOf(id, d); closeSheet(true); if (o) editOwn(o, d); break; }
    case 'blk-del': delSheet(id, d); break;
    case 'blk-skip': { ((S.skip ??= {})[d] ??= {})[id] = true; closeSheet(); save(); toast('Quitado de este día', () => { S.skip[d][id] = false; save(); }); break; }
    case 'blk-gone': { const o = ownOf(id, d); closeSheet(); if (o) delOwn(o, d); break; }
    case 'blk-see': closeSheet(); viewDate = d === n.date ? null : d; expanded = d + id; go('hoy'); break;
    case 'ev-new': eventSheet({ exam: a.dataset.k === 'exam', date: a.dataset.d || route() === 'semana' && semTab === 'mes' ? (calD || n.date) : n.date }); break;
    case 'ev-del': { const k = a.dataset.k; delOwn({ k, x: { rec: S.recurring, task: S.tasks, trip: S.trips, habit: S.habits }[k]?.find(x => x.id === id) || (S.extraBlocks?.[d] || []).find(x => x.id === id) }, d); closeSheet(); break; }
    case 'wrapped': openWrapped(v); break;
    case 'wr-next': { const len = wrappedSlides().length; if (WR.i < len - 1) { WR.i++; draw(); } break; }
    case 'wr-prev': if (WR.i > 0) { WR.i--; draw(); } break;
    case 'wr-close': WR = null; history.length > 1 ? history.back() : go('semana'); break;
    case 'wr-share': { const st = WR.st; const t = `LifeOS · ${WR.p.name}: ${st.pct ?? '—'}% cumplido, ${st.gym} sesiones de gym, ${Math.round(st.study / 60)} h de estudio. «${WR.line || st.title}»`; if (navigator.share) navigator.share({ text: t }).catch(() => {}); else { navigator.clipboard?.writeText(t); toast('Copiado'); } break; }
    case 'coach-q': askCoach(v); break;
    case 'coach-apply': { const m = S.coach.messages[Number(a.dataset.i)]; applyAction(m.actions[Number(a.dataset.k)]); save(); toast('Aplicado'); break; }
    case 'excuse-block': excuseSheet({ key: `block:${d}:${id}`, blockId: id, date: d, temp: false }); break;
    case 'excuse': excuseSheet({ key: a.dataset.k, temp: a.dataset.temp === '1', msId: a.dataset.ms, blockId: a.dataset.block, date: n.date }); break;
    case 'mode': S.overrides ??= {}; if (S.overrides[d]?.mode === v) delete S.overrides[d]; else S.overrides[d] = { mode: v }; save(); break;
    case 'party': { const L = logDay(d); L.party = !L.party; save(); toast(L.party ? 'Mañana, modo post-fiesta' : 'Noche fuera cancelada'); break; }
    case 'day': viewDate = d === n.date ? null : d; if (route() !== 'hoy') go('hoy'); else { draw(); window.scrollTo(0, 0); } break;
    case 'today': viewDate = null; draw(); break;
    case 'capture': eventSheet({ date: n.date }); break;
    case 'task-toggle': { const t = S.tasks.find(t => t.id === id); t.done = !t.done; save(); break; }
    case 'task-del': tomb(id); S.tasks = S.tasks.filter(t => t.id !== id); save(); break;
    case 'ms-toggle': { for (const c of [...S.projects, ...S.goals]) for (const m of c.milestones || []) if (m.id === id) { m.done = !m.done; m.doneAt = n.date; } save(); break; }
    case 'ms-imp': { for (const c of [...S.projects, ...S.goals]) for (const m of c.milestones || []) if (m.id === id) m.important = !m.important; save(); break; }
    case 'goal-inc': { const x = S.goals.find(g => g.id === id); x.current = Math.max(0, (x.current || 0) + Number(v)); save(); break; }
    case 'goal-set': { const x = S.goals.find(g => g.id === id); const val = prompt(x.title, x.current ?? 0); if (val != null) { x.current = Number(String(val).replace(',', '.')) || 0; save(); } break; }
    case 'cfg': cfgSheet(); break;
    case 'goal-new': goalSheet(); break; case 'goal-edit': goalSheet(S.goals.find(g => g.id === id)); break;
    case 'proj-new': projSheet(); break; case 'proj-edit': projSheet(S.projects.find(p => p.id === id)); break;
    case 'proj-log': projLogSheet(id); break;
    case 'apt-edit': aptSheet(a.dataset.m); break;
    case 'apt-done': { S.aptitude.months[n.date.slice(0, 7)].completed = true; save(); toast('Habilidad conseguida'); break; }
    case 'fin-set': { const val = prompt('Saldo de ahorro (€)', S.finance.cushion || 0); if (val != null) { S.finance.cushion = Number(String(val).replace(',', '.')) || 0; save(); } break; }
    case 'amb-add': { const val = prompt('Ambición'); if (val) { (S.ambitions ??= []).push(val); save(); } break; }
    case 'amb-del': S.ambitions.splice(Number(a.dataset.i), 1); save(); break;
    case 'rec-ok': acceptRec(id); break;
    case 'rec-no': S.dismissedRecs.push(id); save(); break;
    case 'theme': S.appearance.theme = v; save(); break;
    case 'accent': S.appearance.accent = v; save(); break;
    case 'tone': S.profile.tone = v; save(); break;
    case 'card-up': case 'card-down': { const i = Number(a.dataset.i), j = act === 'card-up' ? i - 1 : i + 1; const t = S.appearance.today; [t[i], t[j]] = [t[j], t[i]]; save(); break; }
    case 'wake-routine': { const R = S.profile.wake?.routine || []; const row = (x = {}) => `<div class="wrrow"><input class="field" name="wr" value="${esc(x.t || '')}" placeholder="Agua, luz, cama…">${dayChips('wd' + Math.random().toString(36).slice(2, 6), x.days || [])}</div>`;
      const sh = sheet(`<h3>Al despertar</h3><div class="sub">Lo que tú haces al levantarte, y qué días. Sin días = todos.</div><form data-sheet="wroutine"><div id="wrl">${(R.length ? R : [{}]).map(row).join('')}</div><button type="button" class="btn sm tint" id="wradd" style="margin-top:10px">Añadir</button><div style="margin-top:18px"><button class="btn primary block">Guardar</button></div></form>`);
      wireChips(sh); sh.querySelector('#wradd').onclick = () => { sh.querySelector('#wrl').insertAdjacentHTML('beforeend', row()); wireChips(sh); }; break; }
    case 'push-test': testPush(); break;
    case 'place-new': placeSheet(); break;
    case 'place-edit': placeSheet((S.places || []).find(x => x.id === id)); break;
    case 'supp-new': suppSheet(); break;
    case 'health': healthSheet(id); break;
    case 'supp-info': suppInfo(id); break;
    case 'supp-add': { const g = B.suppGate(S, n.date), b = B.SUPPS.find(x => x.id === id); if (!g.ok) { healthSheet(id); break; } if (B.hasSupp(S, b)) { toast('Ya lo tienes'); break; } const x = B.makeSupp(S, b, n.date); (S.supps ??= []).push(x); closeSheet(); save(); toast(x.from > n.date ? `${b.name}, desde el ${E.prettyDate(x.from, { dow: false })}` : `Listo: ${b.name}`); break; }
    case 'supp-keep': { const x = S.supps.find(z => z.id === id); x.reviewed = n.date; x.updatedAt = Date.now(); save(); toast('Seguimos. Próxima revisión en 4 semanas'); break; }
    case 'supp-stop': { const x = S.supps.find(z => z.id === id); if (!confirm(`¿Dejar ${x.name}?`)) break; if (/creatina/i.test(x.name)) S.creatineOff = true; tomb(id); S.supps = S.supps.filter(z => z.id !== id); save(); break; }
    case 'swap': swapSheet(d, id); break;
    case 'swap-set': { const b = plan(d).blocks.find(x => x.id === id); const x = B.swapsFor(b.swapped ? { ...b, title: b.was } : b, S)[Number(a.dataset.i)]; ((S.swaps ??= {})[d] ??= {})[id] = x; closeSheet(); save(); toast(`Hoy: ${x.title}`); break; }
    case 'swap-undo': S.swaps[d][id] = null; closeSheet(); save(); break;
    case 'hunger': hungerSheet(); break;
    case 'hunger-add': { const x = B.HUNGER[Number(a.dataset.i)]; ((S.nutrition.log ??= {})[n.date] ??= []).push({ id: E.uid(), meal: 'Entre horas', text: x.name, protein: x.p, kcal: x.k, at: Date.now() }); closeSheet(); save(); toast(`Apuntado: ${x.name}`); break; }
    case 'diet-days': dietDaysSheet(id); break; case 'dietplan-del': tomb(id); S.dietPlan = S.dietPlan.filter(x => x.id !== id); save(); break;
    case 'supp-edit': suppSheet((S.supps || []).find(x => x.id === id)); break;
    case 'hl': { const d0 = a.dataset.d || n.date; S.highlight ??= {}; S.highlight[d0] = S.highlight[d0] === id ? null : id; save(); toast(S.highlight[d0] ? 'Si solo haces una cosa hoy, que sea esta' : 'Quitado'); break; }
    case 'mv-later': case 'mv-at': case 'mv-undo': { const d0 = a.dataset.d || n.date; S.moves ??= {}; const M = (S.moves[d0] ??= {}); const P0 = plan(d0); const b0 = P0.blocks.find(x => x.id === id); if (!b0) break;
      if (act === 'mv-undo') { M[id] = null; save(); toast('Vuelve a su hueco'); break; }
      let st; if (act === 'mv-at') { const t = prompt('¿A qué hora? (HH:MM)', E.fmt(Math.max(b0.start, (d0 === n.date ? n.min : 0)) % 1440)); if (!t || !/^\d{1,2}:\d{2}$/.test(t.trim())) break; st = E.hm(t.trim().padStart(5, '0')); if (st < 300 && b0.start > 600) st += 1440; }
      else { const dur = b0.end - b0.start; const from = Math.max(b0.end, d0 === n.date ? n.min + 5 : 0); const busy = P0.blocks.filter(x => x.id !== id && x.kind !== 'sleep' && (x.checkable || ['class', 'fixed', 'cal', 'exam', 'meal', 'commute'].includes(x.kind))); st = Math.ceil(from / 5) * 5;
        for (let k = 0; k < 60; k++) { const c = busy.find(x => x.start < st + dur && x.end > st); if (!c) break; st = Math.ceil((c.end + 5) / 5) * 5; } }
      if (P0.bed != null && st + (b0.end - b0.start) > P0.bed) { toast('Hoy ya no cabe antes de dormir'); break; }
      M[id] = { start: st }; save(); toast(`${b0.title}: a las ${E.fmt(st % 1440)}`); break; }
    case 'mv-tomorrow': { const t = (S.tasks || []).find(x => x.id === id); if (!t) break; t.date = E.addDays(a.dataset.d || n.date, 1); t.updatedAt = Date.now(); save(); toast(`${t.title}: mañana`); break; }
    case 'hs-all': go('f/fisico'); break;
    case 'hmetric': healthMetric(v); break;
    case 'hs-goal': compositeSheet(null, structuredClone(E.HEALTHSPAN_TEMPLATE)); break;
    case 'rem-new': remSheet(); break; case 'rem-edit': closeSheet(); remSheet((S.reminders || []).find(r => r.id === id)); break;
    case 'rem-snooze': { const at = Math.max(n.min, 0) + Number(v); ((S.moves ??= {})[d] ??= {})[id] = { start: at }; save(); toast(`Te aviso a las ${E.fmt(at % 1440)}`); break; }
    case 'ui-full': S.ui = { ...(S.ui || {}), full: !S.ui?.full }; save(false); draw(); break;
    case 'start-off': S.startCardOff = true; save(); break;
    case 'dev-link': deviceSheet(); break;
    case 'link-paste': { const v = ($('#lnk')?.value || '').trim(); const m0 = v.match(/[?&]u=([A-Za-z0-9_-]{12,64})/) || v.match(/^([A-Za-z0-9_-]{16,64})$/); if (!m0) { toast('Pega el enlace completo de «Usar en otro dispositivo»'); break; } localStorage.setItem(LS + ':uid', m0[1]); localStorage.removeItem(LS); location.href = `${location.origin}/?u=${m0[1]}#/hoy`; break; }
    case 'w-sheet': sheet(`<h3>Qué ver en Hoy</h3><div class="sub">Menos es más: deja solo lo que mires cada día.</div><div class="list" style="margin-top:14px">${S.appearance.today.map((c, i) => WIDGETS[c.id] && !['hero', 'now'].includes(c.id) ? `<div class="li"><div class="grow">${WIDGETS[c.id].name}</div><input class="toggle" type="checkbox" data-a="card-on" data-i="${i}" ${c.on ? 'checked' : ''}></div>` : '').join('')}</div>`); break;
    case 'card-on': S.appearance.today[Number(a.dataset.i)].on = a.checked; save(false); break;
    case 'intensity': S.settings.notify.intensity = v; save(); break;
    case 'coreday': { const x = Number(d); const c = S.training.coreDays || []; S.training.coreDays = c.includes(x) ? c.filter(y => y !== x) : [...c, x].sort(); save(); break; }
    case 'faction-new': factionSheet(); break; case 'faction-edit': factionSheet(S.factions.find(f => f.id === id)); break;
    case 'fac-toggle': { const ex = S.factions.find(f => f.name === v); if (ex) S.factions = S.factions.filter(f => f !== ex); else S.factions.push({ id: E.uid(), name: v, color: E.PALETTE[S.factions.length % E.PALETTE.length] }); save(); break; }
    case 'icade': { S.schedule.terms = [structuredClone(ICADE_2C.term)]; S.subjects = structuredClone(ICADE_2C.subjects); S.profile.trafficUrl ||= TRAFFIC_ICADE;  if (!S.modules.study.on) S.modules.study.on = true; save(); toast('Horario importado'); break; }
    case 'volun': { S.recurring.push({ id: E.uid(), ...VOLUNTARIADO, faction: null }); save(); break; }
    case 'term-del': S.schedule.terms = S.schedule.terms.filter(t => t.name !== id); save(); break;
    case 'rec-new': recurringSheet(); break; case 'rec-del': tomb(id); S.recurring = S.recurring.filter(r => r.id !== id); save(); break;
    case 'term-new': termSheet(); break;
    case 'term-edit': termSheet((S.schedule.terms || []).find(t => t.name === id)); break;
    case 'cls-off': case 'cls-move': case 'cls-undo': { const d0 = a.dataset.d || n.date; S.classChanges ??= {}; const c = (S.classChanges[d0] ??= {});
      if (act === 'cls-undo') delete c[id]; else if (act === 'cls-off') c[id] = { off: true }; else { const b0 = plan(d0).blocks.find(x => x.id === id); const st = prompt('Nueva hora de inicio solo ese día (HH:MM)', b0 ? E.fmt(b0.start) : '');
        if (!st || !/^\d{1,2}:\d{2}$/.test(st.trim())) break; const len = b0 ? b0.end - b0.start : 90; c[id] = { start: st.trim().padStart(5, '0'), end: E.fmt(E.hm(st.trim()) + len) }; }
      S.classChanges[d0] = c; save(); toast(act === 'cls-undo' ? 'Como siempre' : 'Cambiado solo ese día'); break; }
    case 'habit-edit': habitSheet(S.habits.find(x => x.id === id)); break;
    case 'habit-new': habitSheet(); break; case 'habit-del': tomb(id); S.habits = S.habits.filter(x => x.id !== id); save(); break;
    case 'check': { const k = 'check:' + id; const on = S.log?.[n.date]?.blocks?.[k]?.status === 'done'; setStatus(n.date, k, on ? null : 'done'); save(); break; }
    case 'routine-paste': sheet(`<h3>Pegar mi rutina</h3><div class="sub">Escríbela o pégala tal cual: cada día con lo que entrenas y debajo los ejercicios.</div><form data-sheet="rpaste"><textarea class="field" name="t" style="min-height:240px;margin-top:12px" placeholder="Lunes: espalda y bíceps&#10;Dominadas 4x8&#10;Remo con barra 4x10&#10;Curl bíceps 3x12&#10;&#10;Martes: pecho y tríceps&#10;Press banca 4x8&#10;…"></textarea><div style="margin-top:14px"><button class="btn primary block">Crear rutinas</button></div></form>`); break;
    case 'routine-new': routineSheet(); break; case 'routine-edit': routineSheet(S.training.routines.find(r => r.id === id)); break;
    case 'routine-tpl': { S.training.routines.push({ id: E.uid(), name: a.dataset.k, exercises: [...E.TEMPLATES[a.dataset.k]] }); save(); break; }
    case 'session': sessionSheet(a.dataset.r); break;
    case 'salud-tab': saludTab = v; draw(); break;
    case 'meal-add': mealSheet(a.dataset.m); break;
    case 'meal-del': { tomb(id); S.nutrition.log[n.date] = (S.nutrition.log[n.date] || []).filter(m => m.id !== id); save(); break; }
    case 'water': applyCap({ kind: 'water', ml: Number(v) }); save(); navigator.vibrate?.(8); break;
    case 'dmeal-new': dietMealSheet(); break; case 'dmeal-edit': dietMealSheet(S.nutrition.meals.find(m => m.id === id)); break;
    case 'diet-photo': { const f = await pickPhoto(); if (!f) break; toast('Subiendo…'); try { const data = await compress(f, 1600); const r = await api('photo', { method: 'POST', body: { u: UID, data, kind: 'diet' } }); S.nutrition.dietPhoto = r.path; save(); toast('Foto guardada'); } catch (e) { toast('No se pudo subir: ' + e.message.slice(0, 40)); } break; }
    case 'diet-ai': { toast('Leyendo la dieta…'); try { const r = await api('food', { method: 'POST', body: { u: UID, path: S.nutrition.dietPhoto, mode: 'diet' } }); for (const m of r.meals || []) S.nutrition.meals.push({ id: E.uid(), name: m.name, time: m.time || '', plan: m.plan || '' }); save(); toast(`${(r.meals || []).length} comidas añadidas`); } catch (e) { toast('IA: ' + e.message.slice(0, 50)); } break; }
    case 'push': enablePush(); break;
    case 'ics': importIcs(); break;
    case 'conn': connSheet(id); break;
    case 'conn-sync': { toast('Sincronizando…'); try { const r = await api(`connect/all/sync?u=${UID}`); SERVER.whoop = r.whoop; E.setWhoop(r.whoop); if (E.applyExt(S, r.whoop, n)) save(false); closeSheet(); draw(); toast('Al día'); } catch (e) { toast(e.message.slice(0, 60)); } break; }
    case 'conn-del': { if (!confirm(`¿Desconectar ${E.SOURCES[id]}? Se borra la clave de tu servidor.`)) break; await api(`connect/${id}/remove`, { method: 'POST', body: { u: UID } }); if (SERVER.whoop?.ext) delete SERVER.whoop.ext[id]; closeSheet(); draw(); toast('Desconectado'); break; }
    case 'goal-tpl': { const T = GOAL_IDEAS[Number(id)]; S.goals ??= []; S.goals.push({ id: E.uid(), title: T.title, target: T.target, unit: E.METRICS[T.metric]?.unit.replace(/\/(sem|día|mes)$/, '') || '', faction: null, deadline: T.deadline ? `${ED()}-12-31` : undefined, auto: { type: 'whoop', metric: T.metric, dir: E.METRICS[T.metric]?.dir, window: 7 } }); closeSheet(); save(); toast('Objetivo creado · ajústalo si quieres'); break; }
    case 'copy': navigator.clipboard?.writeText(v); toast('Copiado'); break;
    case 'link': { const x = prompt('ID del otro dispositivo'); if (x && /^[a-z0-9]{16,64}$/.test(x.trim())) { localStorage.setItem(LS + ':uid', x.trim()); localStorage.removeItem(LS); location.href = '/?u=' + x.trim(); } break; }
    case 'export': { const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }); const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = `lifeos-${n.date}.json`; l.click(); break; }
    case 'import': { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json'; inp.onchange = async () => { try { const x = JSON.parse(await inp.files[0].text()); if (!x?.profile) throw new Error('No es una copia de LifeOS'); if (!confirm('¿Sustituir tus datos actuales por esta copia? Antes guardo una copia de los de ahora.')) return; try { localStorage.setItem(LS + ':before-import', JSON.stringify(S)); } catch { } S = { ...x, updatedAt: Date.now(), restoreOf: 'import' }; save(); toast('Copia importada'); } catch (e) { toast(e.message.slice(0, 60)); } }; inp.click(); break; }
    case 'backups': backupsSheet(); break;
    case 'bk-restore': { if (!confirm(`¿Volver a como estaba el ${E.prettyDate(v, { dow: false })}? Lo de ahora queda guardado en la copia de hoy.`)) break; try { const r = await api(`state?u=${UID}&backup=${v}`); S = { ...r.state, updatedAt: Date.now(), restoreOf: v }; closeSheet(); save(); toast('Restaurado'); } catch (e) { toast('No se pudo: ' + e.message.slice(0, 40)); } break; }
    case 'reset': if (confirm('¿Borrar todo y empezar de cero? Queda una copia automática de hoy por si te arrepientes.')) { S = { ...E.blankState({ start: null }), restoreOf: 'reset' }; save(false); go('setup'); } break;
    case 'edition': editionSheet(); break;
    case 'setup-open': S.setupStep = 1; save(false); go('setup'); break;
    case 'close-mood': { E.setMood(S, n.date, Number(v)); save(false); draw(); break; }
    case 'close-energy': { E.setMood(S, n.date, null, Number(v)); save(false); draw(); break; }
    case 'close-done': { const msgs = ($('#closecap')?.value || '').split('\n').filter(Boolean).map(l => applyCap(E.parseCapture(l, S, n.date, now().min))); setStatus(n.date, 'close', 'done'); save(false); toast(msgs.length ? `${msgs.length} apuntado(s) · día cerrado` : 'Día cerrado'); go('hoy'); break; }
    // asistente
    case 'wz-next': { let i = S.setupStep || 0; do i++; while (i < STEPS.length - 1 && !stepOn(STEPS[i])); if (STEPS[i - 1] === 'facciones' || STEPS[S.setupStep] === 'facciones') autoFactions(); S.setupStep = i; save(false); navigate(); break; }
    case 'wz-back': { let i = S.setupStep || 0; do i--; while (i > 0 && !stepOn(STEPS[i])); S.setupStep = Math.max(0, i); save(false); navigate(); break; }
    case 'wz-exit': save(false); go('hoy'); break;
    case 'wz-finish': S.setupDone = true; save(false); toast('Todo preparado'); go('hoy'); break;
    // planificación
    case 'pl-close': PL = null; go('hoy'); break;
    case 'pl-next': if (PL.step === 1) addPlanTasks(); PL.step++; navigate(); break;
    case 'pl-back': PL.step = Math.max(PL.needReview ? 0 : 1, PL.step - 1); navigate(); break;
    case 'pl-addtasks': addPlanTasks(); draw(); break;
    case 'pl-load': PL.draft.days[d].load = v; draw(); break;
    case 'pl-party': PL.draft.days[d].party = !PL.draft.days[d].party; draw(); break;
    case 'pl-fixadd': fixedSheet(d); break;
    case 'pl-fixdel': PL.draft.days[d].fixed = PL.draft.days[d].fixed.filter(f => f.id !== id); draw(); break;
    case 'pl-park': { const p = PL.draft.park; PL.draft.park = p.includes(v) ? p.filter(x => x !== v) : [...p, v]; draw(); break; }
    case 'pl-day': planDay = d; draw(); break;
    case 'pl-rm': (PL.draft.removed[d] ??= []).push(id); draw(); break;
    case 'pl-restore': PL.draft.removed[d] = []; draw(); break;
    case 'pl-approve': {
      const prev = S.weeks?.[PL.key]; S.weeks ??= {};
      S.weeks[PL.key] = { ...PL.draft, days: { ...(prev?.days || {}), ...PL.draft.days }, approved: true, at: Date.now() };
      if (E.isoDow(n.date) === 7) setStatus(n.date, 'plan', 'done');
      PL = null; save(false); toast('Semana aprobada'); go('hoy'); break;
    }
  }
});
function autoFactions() { /* asigna facciones a módulos sin facción si el nombre coincide */
  const byName = (rx) => S.factions.find(f => rx.test(f.name.toLowerCase()))?.id || null;
  const map = { wake: /f[ií]sico|salud/, training: /f[ií]sico|salud/, nutrition: /f[ií]sico|salud|nutri/, study: /profes|estud/, habits: /mental/, projects: /profes|creat|aptitud/, finance: /finan|personal/, aptitude: /aptitud|creat/, close: /mental/ };
  for (const [k, rx] of Object.entries(map)) if (!S.modules[k].faction) S.modules[k].faction = byName(rx);
}
function addPlanTasks() { const ta = $('#plcap'); if (!ta?.value.trim()) return; const n = now(); for (const l of ta.value.split('\n').filter(Boolean)) applyCap(E.parseCapture(l, S, n.date, now().min)); ta.value = ''; save(false); toast('Añadido'); }
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.a === 'tday') { const d = Number(el.dataset.d); S.training.days ??= {}; if (el.value) S.training.days[d] = el.value; else delete S.training.days[d]; save(); return; }
  if (el.dataset.a === 'card-on') return;
  if (el.dataset.gr) { const [sid, iid] = el.dataset.gr.split(':'); const sb = S.grades?.subjects?.find(x => x.id === sid); const it = sb?.items?.find(x => x.id === iid); if (!it) return; const v = String(el.value).trim().replace(',', '.'); const nv = Number(v); if (v !== '' && !isFinite(nv)) { toast('Escribe una nota de 0 a 10'); el.value = it.grade ?? ''; return; } if (nv > 10) toast('Las notas van de 0 a 10: la dejo en 10'); it.grade = v === '' ? null : Math.max(0, Math.min(10, nv)); sb.updatedAt = Date.now(); save(); return; }
  if (el.dataset.pl) { PL.draft[el.dataset.pl] = el.value; return; }
  const path = el.dataset.bind; if (!path) return;
  const keys = path.split('.'); const last = keys.pop(); const obj = keys.reduce((o, k) => (o[k] ??= {}), S);
  obj[last] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  save(el.type === 'checkbox' || el.tagName === 'SELECT');
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault(); const f = ev.target; const data = Object.fromEntries(new FormData(f));
  if (f.id === 'review') { for (const [k, v] of Object.entries(data)) if (k.startsWith('m_') && v !== '') { S.metrics ??= {}; (S.metrics[k.slice(2)] ??= []).push({ date: now().date, value: Number(String(v).replace(',', '.')) }); }
    S.reviews ??= {}; S.reviews[PL.prevKey] = { ...data, done: true, at: Date.now() }; if (data.cushion !== undefined && data.cushion !== '') S.finance.cushion = Number(data.cushion); save(false); PL.step = 1; navigate(); return; }
  if (f.dataset.sheet === 'coach') { if (data.q?.trim() && !coachBusy) askCoach(data.q.trim()); return; }
  if (f.dataset.sheet) sheetSubmit(f.dataset.sheet, data, f);
});
window.addEventListener('hashchange', navigate);

// ───────── hojas ─────────
function excuseSheet(o) {
  const L = S.settings.lock;
  const sh = sheet(`<h3>Justificar</h3><div class="sub">Queda registrado y lo verás en el balance del domingo.${o.temp ? ` Desbloquea ${L.excuseMinutes} min.` : ''}</div>
    <form data-sheet="excuse"><textarea class="field" name="text" style="margin-top:14px" placeholder="Qué ha pasado (mínimo ${L.minExcuseChars} caracteres)" required minlength="${L.minExcuseChars}"></textarea>
    ${o.msId ? '<label class="lab">O mueve el hito a otra fecha</label><input class="field" name="due" type="date">' : ''}<div style="margin-top:14px"><button class="btn primary block">Guardar</button></div></form>`);
  sh.querySelector('form')._o = o;
}
function remSheet(r, day) {
  const n = now(); const soon = E.fmt((Math.ceil((n.min + 30) / 30) * 30) % 1440); const d0 = r ? (E.hm(r.time) < 240 && !r.rep ? E.addDays(r.date, 1) : r.date) : day || n.date;
  const sh = sheet(`<h3>${r ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h3><form data-sheet="reminder" data-id="${r?.id || ''}"><label class="lab">Qué te recuerdo</label><input class="field" name="title" value="${esc(r?.title || '')}" placeholder="Llamar al banco" required>
    <div class="grid2"><div><label class="lab">Hora</label><input class="field" type="time" name="time" value="${r?.time || soon}" required></div><div><label class="lab">Día</label><input class="field" type="date" name="date" value="${d0}" required></div></div>
    <label class="lab">Repetir</label><select class="field" name="rep">${[['', 'Solo una vez'], ['day', 'Cada día'], ['week', 'Los días que elija'], ['month', 'Cada mes, ese día'], ['year', 'Cada año']].map(([v, l]) => `<option value="${v}" ${(r?.rep || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <div id="rdays" ${r?.rep === 'week' ? '' : 'hidden'} style="margin-top:12px">${daysPicker('rd', r?.days || [])}</div>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${r ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="rmdel">Quitar</button></div>` : ''}</form>`);
  sh.querySelector('[name=rep]').onchange = (e) => { sh.querySelector('#rdays').hidden = e.target.value !== 'week'; };
  const del = sh.querySelector('#rmdel'); if (del) del.onclick = () => { tomb(r.id); S.reminders = S.reminders.filter(x => x.id !== r.id); closeSheet(); save(); };
}
function remindersBlock(n) {
  const R = (S.reminders || []).filter(r => !S.deleted?.[r.id] && (r.rep || r.date >= n.date)).sort((a, b) => (a.rep ? 1 : 0) - (b.rep ? 1 : 0) || (a.date + a.time).localeCompare(b.date + b.time));
  return `<div class="section">Recordatorios <button class="btn sm tint" data-a="rem-new">Añadir</button></div>${R.length ? `<div class="list">${R.map(r => `<button class="li" style="width:100%;text-align:left" data-a="rem-edit" data-id="${r.id}"><div class="grow"><b>${esc(r.title)}</b><div class="sub">${esc(repLabel(r))}</div></div><span class="nval num">${r.time}</span></button>`).join('')}</div>` : `<div class="card empty">Escribe en Hoy «recuérdame llamar al banco mañana a las 10» o añádelo aquí.</div>`}`;
}
function captureSheet() {
  const sh = sheet(`<h3>Apuntar</h3><div class="sub">Examen, entrega, tarea, comida («comida pollo 40 g proteína»), agua, avance de proyecto u objetivo.</div>
    <form data-sheet="capture"><input class="field" name="text" style="margin-top:14px" autocomplete="off" placeholder="examen macro 12 mayo a las 10:00" required><div class="preview" id="capprev"></div><div style="margin-top:14px"><button class="btn primary block">Guardar</button></div></form>`);
  const inp = sh.querySelector('input'); setTimeout(() => inp.focus(), 300);
  inp.oninput = () => { sh.querySelector('#capprev').innerHTML = inp.value ? capChip(E.parseCapture(inp.value, S, now().date, now().min)) : ''; };
}
// Seguimiento de objetivos: pocas opciones, las que tienen sentido para lo que escribes
const TRK_KW = { sleepHours: 'dorm sueño', sleepPerf: 'dorm sueño', sleepConsistency: 'dorm sueño regular constan', steps: 'paso caminar', recovery: 'recup', hrv: 'vfc hrv', rhr: 'pulso reposo', strain: 'esfuerzo strain', weight: 'peso kilo adelgaz', pages: 'leer página lectura', booksDone: 'libro leer lectura', studyMin: 'estudi enfoque concentr', mood: 'ánimo feliz humor', portfolio: 'cartera invert', portfolioRet: 'rentab invert', aport: 'ahorr aport', runKmW: 'correr km carrera', rideKm: 'bici', commits: 'github código', papers: 'paper artículo investig', spend: 'gasto gastar', income: 'ingreso', balance: 'saldo banco', mindful: 'medit mindful' };
function trackOpts() {
  const o = [];
  for (const h of S.habits || []) { o.push({ v: 'count:habit:' + h.id, l: `Días con «${h.title}»`, k: h.title.toLowerCase(), ok: true }); o.push({ v: 'streak:habit:' + h.id, l: `Racha de «${h.title}»`, k: h.title.toLowerCase() + ' racha', ok: true }); }
  if (E.mod(S, 'training')) o.push({ v: 'count:gym', l: 'Sesiones de gym', k: 'gym gimnasio entren fuerza', ok: true }, { v: 'count:run', l: 'Carreras', k: 'correr carrera', ok: true }, { v: 'runLong', l: 'Carrera más larga (km)', k: 'correr km carrera', ok: true }, { v: 'runKm', l: 'Kilómetros corriendo', k: 'correr km carrera', ok: true });
  if (E.mod(S, 'finance')) o.push({ v: 'cushion', l: 'Ahorro (€)', k: 'ahorr colchón', ok: true });
  for (const [k, m] of Object.entries(E.METRICS)) { const src = E.srcOf(k); o.push({ v: 'whoop:' + k, l: m.name + (m.unit ? ` (${m.unit})` : ''), k: (TRK_KW[k] || '') + ' ' + m.name.toLowerCase(), ok: src === 'lifeos' || src === 'manual' || connected(src), src: E.SOURCES[src] }); }
  return o;
}
const trackLabel = (v) => !v ? 'A mano (lo actualizo yo)' : (trackOpts().find(o => o.v === v)?.l || v);
function wireTrack(sh) {
  const inp = sh.querySelector('[name=auto]'); const title = sh.querySelector('[name=title]'); const O = trackOpts();
  const set = (v) => { inp.value = v; sh.querySelector('#trkcur').textContent = trackLabel(v); const un = sh.querySelector('[name=unit]'); const m = v.startsWith('whoop:') ? E.METRICS[v.slice(6)] : null; if (m?.unit && un && !un.value) un.value = m.unit; sug(); };
  const chip = (o) => `<button type="button" class="chip ${inp.value === o.v ? 'on' : ''}" data-tv="${esc(o.v)}">${esc(o.l)}</button>`;
  const STOP = new Set(['horas', 'hora', 'semana', 'media', 'dias', 'días', 'este', 'esta', 'todos', 'todas', 'cada', 'menos', 'llegar', 'tener', 'hacer', 'conseguir', 'quiero', 'antes', 'durante', 'veces', 'minimo', 'mínimo', 'maximo', 'máximo', 'total', 'entre']);
  const sug = () => { const words = (title.value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-zñ]+/).filter(w => w.length > 3 && !STOP.has(w)).map(w => w.slice(0, 5)); const kn = (o) => o.k.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const all = words.length ? O.filter(o => words.some(w => kn(o).split(/\s+/).some(k => k.startsWith(w) || w.startsWith(k.slice(0, 5)) && k.length >= 4))) : []; const hits = all.filter(o => o.ok).slice(0, 3); const miss = !hits.length && all.find(o => !o.ok);
    sh.querySelector('#trksug').innerHTML = hits.map(chip).join('') + (inp.value ? `<button type="button" class="chip" data-tv="">A mano</button>` : '') + (miss ? `<div class="tiny" style="width:100%">Para medirlo solo, conecta ${esc(miss.src)} en Ajustes → Conexiones. Mientras, a mano.</div>` : ''); };
  const list = () => { const q = (sh.querySelector('#trkq').value || '').toLowerCase(); const L = O.filter(o => !q || o.k.includes(q) || o.l.toLowerCase().includes(q)); const on = L.filter(o => o.ok), off = L.filter(o => !o.ok);
    sh.querySelector('#trklist').innerHTML = on.map(o => `<button type="button" class="li trko" data-tv="${esc(o.v)}"><span class="grow">${esc(o.l)}</span>${o.src ? `<span class="tiny">${esc(o.src)}</span>` : ''}</button>`).join('') + (off.length && q ? `<div class="tiny" style="margin:10px 4px 4px">Sin conectar</div>` + off.slice(0, 6).map(o => `<div class="li trko off"><span class="grow">${esc(o.l)}</span><span class="tiny">${esc(o.src)}</span></div>`).join('') : ''); };
  title.addEventListener('input', sug); sh.querySelector('#trkq').addEventListener('input', list); sug(); list();
  sh.addEventListener('click', (e) => { const b = e.target.closest('[data-tv]'); if (b) { e.preventDefault(); set(b.dataset.tv); sh.querySelector('.trkall')?.removeAttribute('open'); } });
}
const isGym = (t) => /\b(gym|gimnasio|pesas|entrenar|entreno)\b/.test(E.norm(t || ''));
function timesUntil(days, to) { const sd = E.startDate(S), t = now().date; let d = sd && sd > t ? sd : t, k = 0; const end = to || `${ED()}-12-31`; for (let i = 0; i < 800 && d <= end; i++, d = E.addDays(d, 1)) if (days.includes(E.isoDow(d))) k++; return Math.max(1, k); }
// Algo que se repite ciertos días: crea el bloque (gym o hábito) y devuelve cómo contarlo
function repeatOf(title, days, minutes, o = {}) {
  if (isGym(title)) { S.modules.training.on = true; if (o.faction && !S.modules.training.faction) S.modules.training.faction = o.faction; S.training.days ??= {}; S.training.routines ??= []; const free = days.filter(d => !S.training.days[d]); if (free.length) { let r = S.training.routines.find(x => x.name === 'Gym'); if (!r) { r = { id: E.uid(), name: 'Gym', exercises: [], where: 'gym', min: minutes }; S.training.routines.push(r); } for (const d of free) S.training.days[d] = 'r:' + r.id; } return { type: 'count', prefix: 'gym' }; }
  S.modules.habits.on = true; let h = S.habits.find(x => !S.deleted?.[x.id] && E.norm(x.title) === E.norm(title)); if (!h) { h = { id: E.uid(), title, critical: false }; S.habits.push(h); } Object.assign(h, { minutes, days: days.length && days.length < 7 ? days : undefined, faction: o.faction || h.faction || null, updatedAt: Date.now() });
  return { type: 'count', prefix: 'habit:' + h.id };
}
// ───────── CONFIGURACIÓN EN UN TEXTO: se pega una vez y deja todo puesto ─────────
function applyConfig(c) {
  const eq = (a, b) => E.norm(a || '') === E.norm(b || ''); const up = (L, x, k = 'title') => { const o = L.find(y => !S.deleted?.[y.id] && eq(y[k], x[k])); if (o) { Object.assign(o, x, { id: o.id, updatedAt: Date.now() }); return o; } const n = { id: E.uid(), ...x, updatedAt: Date.now() }; L.push(n); return n; };
  if (c.limpiar) { for (const k of ['habits', 'goals', 'recurring', 'places', 'reminders', 'factions']) { for (const x of S[k] || []) tomb(x.id); S[k] = []; } for (const r of S.training.routines || []) tomb(r.id); S.training.routines = []; S.training.days = {}; S.nutrition.meals = []; }
  const PAL = E.PALETTE; for (const f of c.facciones || []) { const x = up(S.factions, { name: f.name }, 'name'); x.color = f.color || x.color || (Array.isArray(PAL) ? PAL : Object.values(PAL))[(S.factions.length - 1) % 8]; if (f.prio !== undefined) x.prio = f.prio || undefined; }
  const F = (n) => S.factions.find(x => eq(x.name, n))?.id || null;
  for (const [k, v] of Object.entries(c.modulos || {})) if (S.modules[k]) S.modules[k] = { on: v !== false, faction: typeof v === 'string' ? F(v) : S.modules[k].faction || null };
  for (const [path, v] of Object.entries(c.ajustes || {})) { const ks = path.split('.'); if (!['profile', 'settings', 'training', 'nutrition', 'appearance', 'body'].includes(ks[0]) || ks.some(k => /^(__proto__|constructor|prototype)$/.test(k))) continue; let o = S; for (const k of ks.slice(0, -1)) o = (o[k] ??= {}); o[ks.at(-1)] = v; }
  if (c.icade && !(S.schedule.terms || []).some(t => t.blocks?.length && t.from <= ICADE_2C.term.to && t.to >= ICADE_2C.term.from)) { S.schedule.terms = [structuredClone(ICADE_2C.term)]; S.subjects = structuredClone(ICADE_2C.subjects); S.profile.trafficUrl ||= TRAFFIC_ICADE; S.modules.study.on = true; }
  S.places ??= []; for (const p of c.lugares || []) up(S.places, p, 'name'); const Pl = (n) => S.places.find(x => eq(x.name, n))?.id || null;
  if (c.uni) { S.profile.uniPlaceId = Pl(c.uni); for (const t of S.schedule.terms) t.placeId = Pl(c.uni); } if (c.gimnasio) S.training.gymPlaceId = Pl(c.gimnasio);
  for (const r of c.fijos || []) up(S.recurring, { title: r.title, days: r.days, start: r.start, end: r.end, placeId: Pl(r.lugar), faction: F(r.faccion), critical: !!r.critical, from: r.from, to: r.to });
  for (const h of c.habitos || []) { S.modules.habits.on = true; up(S.habits, { title: h.title, minutes: h.minutes || 5, check: !!h.check, when: h.when, at: h.at, days: h.days, from: h.from, to: h.to, passive: h.passive || undefined, action: h.action, antesDe: h.antesDe, faction: F(h.faccion), critical: !!h.critical, always: !!h.always, ...(h.auto && E.METRICS[h.auto] ? { link: { metric: h.auto } } : {}) }); }
  for (const r of c.rutinas || []) { S.modules.training.on = true; const x = up(S.training.routines, { name: r.name, exercises: r.exercises || [], where: r.where || 'gym', min: r.min || null }, 'name'); for (const d of r.days || []) S.training.days[d] = 'r:' + x.id; }
  for (const [d, v] of Object.entries(c.semana || {})) { if (v) S.training.days[d] = v; else delete S.training.days[d]; }
  if (c.notas) { S.grades ??= { subjects: [] }; for (const nm of [...new Set((S.schedule.terms || []).flatMap(t => t.blocks.map(b => b.subject)))]) if (!S.grades.subjects.some(x => !S.deleted?.[x.id] && eq(x.name, nm))) S.grades.subjects.push({ id: E.uid(), name: nm, credits: 6, target: c.notas.meta || 7, items: [], updatedAt: Date.now() }); else { const g = S.grades.subjects.find(x => eq(x.name, nm)); g.target = c.notas.meta || g.target; g.updatedAt = Date.now(); } }
  for (const q of c.programas || []) { if (!E.PROGRAM_TYPES[q.type]) continue; S.programs ??= []; const o = S.programs.find(x => !S.deleted?.[x.id] && x.type === q.type && (q.type === 'run' || eq(x.title, q.title))); const v = { type: q.type, title: q.title, start: q.start || S.settings.startDate || now().date, active: true, critical: !!q.critical, faction: F(q.faccion), config: q.config || {}, updatedAt: Date.now() }; if (o) Object.assign(o, v); else S.programs.push({ id: E.uid(), items: [], ...v }); }
  if (c.finanzas) { const f = (S.finance ??= {}); S.modules.finance.on = true; f.accounts ??= []; f.recurring ??= []; for (const a of c.finanzas.cuentas || []) { const x = up(f.accounts, { name: a.name }, 'name'); x.note = a.note || ''; x.kind = a.kind || 'corriente'; x.hist ??= []; } for (const r of c.finanzas.periodicos || []) { const x = up(f.recurring, { name: r.name }, 'name'); Object.assign(x, { kind: r.kind || 'aportacion', amount: r.amount, every: 'month', day: r.day, auto: !!r.auto, from: x.from || now().date }); } if (c.finanzas.colchon) f.cushionTarget = c.finanzas.colchon; }
  if (c.core) S.training.coreDays = c.core;
  for (const m of c.comidas || []) { S.modules.nutrition.on = true; up(S.nutrition.meals, { name: m.name, time: m.time, minutes: m.minutes || 30, plan: m.plan || '' }, 'name'); }
  for (const g of c.objetivos || []) {
    if (g.track === 'healthspan') { const t = structuredClone(E.HEALTHSPAN_TEMPLATE); t.components = t.components.filter(x => !(g.sin || []).includes(x.metric)); const old = bigGoal(); const v = { title: g.title || t.title, faction: F(g.faccion), deadline: g.deadline || null, adapt: true, target: t.components.length, unit: 'métricas', auto: { type: 'composite', components: t.components } }; if (old) Object.assign(old, v); else S.goals.push({ id: E.uid(), start: now().date, current: 0, milestones: [], ...v }); continue; }
    let auto = null; const t = String(g.track || ''); if (t.startsWith('habit:')) { const h = S.habits.find(x => eq(x.title, t.slice(6))); if (h) auto = { type: 'count', prefix: 'habit:' + h.id }; } else if (t.startsWith('whoop:') && E.METRICS[t.slice(6)]) auto = { type: 'whoop', metric: t.slice(6), window: g.window || 7, dir: g.dir || E.METRICS[t.slice(6)].dir }; else if (['gym', 'run'].includes(t)) auto = { type: 'count', prefix: t }; else if (t) auto = { type: t };
    up(S.goals, { title: g.title, faction: F(g.faccion), target: g.target || 1, unit: g.unit || '', deadline: g.deadline || null, auto, adapt: g.adapt !== false, start: g.start || now().date, milestones: (g.hitos || []).map(m => ({ id: E.uid(), title: m.title, due: m.due || null })), current: g.current || 0 });
  }
  for (const x of c.examenes || []) { const o = S.tasks.find(t => !S.deleted?.[t.id] && t.date === x.date && ['examen', 'parcial'].includes(t.type) && eq(t.subject || t.title, x.subject)); const v = { type: x.type || 'examen', subject: x.subject, title: x.subject, date: x.date, time: x.time, leave: x.leave, updatedAt: Date.now() }; if (o) Object.assign(o, v); else S.tasks.push({ id: E.uid(), done: false, created: now().date, ...v }); }
  const bad = []; for (const l of c.apuntar || []) { const x = E.parseCapture(l, S, now().date, now().min); if (!x || ['none', 'error'].includes(x.kind)) bad.push(l); else E.applyCapture(S, x, now().date); }
  ensureStart(); S.setupDone = true;
  if (c.creatina) { addCreatine(true); setCreatine('auto'); }
  if (c.facciones) { S.m_tri = false; }
  if (c.aprobar) { const d = S.settings.startDate > now().date ? S.settings.startDate : now().date; const k = E.weekKey(d); S.weeks[k] = { ...(S.weeks[k] || {}), days: S.weeks[k]?.days || {}, approved: true, approvedAt: Date.now() }; }
  return bad;
}
// Creatina: solo con edad y las tres preguntas de salud contestadas. Si faltan, las pide
function addCreatine(quiet) { const b = B.SUPPS.find(x => x.id === 'creatina'), n = now(); if (B.hasSupp(S, b)) return true; if (!B.suppGate(S, n.date).ok) return false; const sp = B.makeSupp(S, b, n.date); if (S.creatineWhen) sp.when = S.creatineWhen; (S.supps ??= []).push(sp); if (!quiet) toast('Creatina puesta, cada día'); return true; }
const setCreatine = (w) => { const x = (S.supps || []).find(z => !S.deleted?.[z.id] && (z.bank === 'creatina' || /creatina/i.test(z.name))); if (x && typeof w === 'string') { x.when = w; x.updatedAt = Date.now(); } else if (typeof w === 'string') S.creatineWhen = w; };
function cfgRead(t) { let x = String(t || '').replace(/[\u201C\u201D\u201E]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/\u00A0/g, ' '); const i = x.indexOf('{'), j = x.lastIndexOf('}'); if (i < 0 || j < i) return null; try { const c = JSON.parse(x.slice(i, j + 1)); return c && c.lifeos ? c : null; } catch { return null; } }
function cfgSheet() {
  const oldOnes = (c) => { if (!c.rutinas) return ''; const has = (L, t) => (L || []).some(x => E.norm(x.title || '') === E.norm(t || '')); const L = [...(S.goals || []).filter(g => !S.deleted?.[g.id] && !has(c.objetivos, g.title) && g.auto?.type !== 'composite').map(g => [g, 'Objetivo']), ...(S.habits || []).filter(h => !S.deleted?.[h.id] && !has(c.habitos, h.title)).map(h => [h, 'Hábito']), ...(S.recurring || []).filter(h => !S.deleted?.[h.id] && !has(c.fijos, h.title)).map(h => [h, 'Fijo'])];
    return L.length ? `<div class="sub" style="margin-top:14px">Ya tenías esto. Marca lo que quieras quitar.</div><div class="list" style="margin-top:8px">${L.map(([x, k]) => `<label class="li"><div class="grow">${esc(x.title)}<div class="sub">${k}</div></div><input class="toggle" type="checkbox" data-old="${x.id}"></label>`).join('')}</div>` : ''; };
  const sh = sheet(`<h3>Pegar mi configuración</h3><div class="sub">Pega el texto entero y pulsa Aplicar. Antes te enseño lo que se va a poner.</div><textarea class="field" id="cfgt" style="min-height:150px;margin-top:14px;font-size:16px" placeholder="{ … }"></textarea><div id="cfgp"></div><button class="btn primary block" id="cfgb" style="margin-top:14px" disabled>Aplicar</button>`);
  let c = null; const ta = sh.querySelector('#cfgt'), bt = sh.querySelector('#cfgb');
  ta.oninput = () => { c = cfgRead(ta.value); bt.disabled = !c; const L = c && [['objetivos', 'Objetivos'], ['rutinas', 'Rutinas', 'name'], ['habitos', 'Hábitos'], ['fijos', 'Horario fijo'], ['examenes', 'Exámenes', 'subject'], ['lugares', 'Lugares', 'name'], ['programas', 'Cada semana'], ['comidas', 'Comidas', 'name']].filter(([k]) => c[k]?.length); sh.querySelector('#cfgp').innerHTML = c ? `<div class="facts" style="margin-top:12px">${L.map(([k, l, p = 'title']) => `<div><span>${l}</span><p>${c[k].map(x => esc(x[p] || 'Healthspan')).join(', ')}</p></div>`).join('')}</div>${c.limpiar ? '<div class="sub">Sustituye lo que ya habías puesto.</div>' : oldOnes(c)}` : ta.value.trim() ? '<div class="sub" style="margin-top:10px">Falta un trozo: copia el texto entero, desde la primera llave hasta la última.</div>' : ''; };
  bt.onclick = () => { if (!c) return; const kill = [...sh.querySelectorAll('[data-old]:checked')].map(x => x.dataset.old); const bad = applyConfig(c); triMigrate(); for (const id of kill) { tomb(id); S.habits = S.habits.filter(x => x.id !== id); S.goals = S.goals.filter(x => x.id !== id); S.recurring = S.recurring.filter(x => x.id !== id); } closeSheet(); save(false); go('hoy'); draw(); if (c.creatina && !addCreatine(true)) { setTimeout(() => healthSheet('auto:creatina'), 450); return; } toast(bad.length ? `Hecho. No entendí: ${bad.join('; ')}` : 'Todo puesto'); };
}
function goalSheet(g) {
  if (g?.auto?.type === 'composite') return compositeSheet(g);
  const habits = S.habits || []; const auto = g?.auto ? (g.auto.type === 'count' ? 'count:' + g.auto.prefix : g.auto.type === 'streak' ? 'streak:' + g.auto.id : g.auto.type === 'whoop' ? 'whoop:' + g.auto.metric : g.auto.type) : '';
  const ms = g?.milestones || [];
  const sh = sheet(`<h3>${g ? 'Editar objetivo' : 'Nuevo objetivo'}</h3>${g ? '' : `<details class="more" style="margin:0 0 6px"><summary>Ideas y plantillas</summary><div class="btns" style="margin-top:8px"><button type="button" class="btn sm tint" id="tplhs">${svgS(I.heart, 14)} WHOOP Healthspan (9 métricas)</button><button type="button" class="btn sm" id="tplcomp">Compuesto vacío</button></div>${(() => { const ideas = GOAL_IDEAS.map((t, i) => [t, i]).filter(([t]) => connected(E.srcOf(t.metric))); return ideas.length ? `<div class="sub" style="margin:12px 0 6px">Con tus apps conectadas</div><div class="btns">${ideas.map(([t, i]) => `<button type="button" class="btn sm" data-a="goal-tpl" data-id="${i}">${esc(t.title)}</button>`).join('')}</div>` : ''; })()}</details>`}<form data-sheet="goal" data-id="${g?.id || ''}">
    <label class="lab">Objetivo</label><input class="field" name="title" value="${esc(g?.title || '')}" placeholder="Escríbelo con tus palabras: dormir 8 horas, leer 12 libros…" required>
    <div class="grid2"><div><label class="lab">Meta</label><input class="field" name="target" type="number" step="any" value="${g?.target ?? 1}"></div><div><label class="lab">Unidad</label><input class="field" name="unit" value="${esc(g?.unit || '')}" placeholder="libros"></div></div>
    ${g ? '' : `<label class="lab">¿Qué días lo haces? (si es algo que se repite)</label>${daysPicker('gd')}<div id="gmin" hidden><label class="lab">Cuántos minutos cada vez</label><input class="field" name="gminutes" type="number" min="1" inputmode="numeric"><div class="sub" id="gsum" style="margin-top:8px"></div></div>`}
    <label class="lab">Fecha límite</label><input class="field" name="deadline" type="date" min="${now().date}" value="${g ? g.deadline || '' : ED() + '-12-31'}">
    <label class="lab">Cómo lo mido</label><input type="hidden" name="auto" value="${esc(auto)}"><div class="trk"><button type="button" class="trkcur" id="trkcur">${esc(trackLabel(auto))}</button><div class="trksug" id="trksug"></div>
      <details class="trkall"><summary>Ver todas</summary><input class="field" id="trkq" placeholder="Buscar: sueño, pasos, libros…" style="margin-top:8px"><div class="trklist" id="trklist"></div></details></div>
    <details class="more"><summary>Más opciones</summary>
    <label class="lab">Facción</label><select class="field" name="faction">${factionOpts(g?.faction)}</select>
    <div class="grid2"><div><label class="lab">Media de</label><select class="field" name="window">${[7, 14, 30].map(w => `<option value="${w}" ${(g?.auto?.window || 7) === w ? 'selected' : ''}>${w} días</option>`).join('')}</select></div><div><label class="lab">Mejor si es</label><select class="field" name="dir"><option value="">Automático</option><option value="up" ${g?.auto?.dir === 'up' ? 'selected' : ''}>Más alto</option><option value="down" ${g?.auto?.dir === 'down' ? 'selected' : ''}>Más bajo</option></select></div></div>
    <div class="li" style="padding:14px 0"><div class="grow">Que el plan se adapte si voy por detrás<div class="sub">Dormir antes, sesión extra, hábito crítico…</div></div><input class="toggle" type="checkbox" name="adapt" ${g?.adapt === false ? '' : 'checked'}></div>
    <label class="lab">Hitos</label><div id="mslist">${ms.map(m => msRow(m)).join('')}</div><button type="button" class="btn link" style="margin-top:8px" onclick="this.previousElementSibling.insertAdjacentHTML('beforeend', window.__msRow())">+ Añadir hito</button></details>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${g ? `<div class="btns" style="margin-top:10px"><button type="button" class="btn grow" data-a="goal-arch-x">Cerrar y guardar en el historial</button><button type="button" class="btn danger" data-a="goal-del-x">Eliminar</button></div>` : ''}</form>`);
  wireTrack(sh);
  if (!g) { const fm = sh.querySelector('form'), T = fm.elements.target; let own = false; T.addEventListener('input', () => { own = true; });
    const upd = () => { const ds = [1, 2, 3, 4, 5, 6, 7].filter(i => fm.elements['gd' + i]?.checked); sh.querySelector('#gmin').hidden = !ds.length; { const tk = sh.querySelector('.trk'); tk.hidden = !!ds.length; tk.style.display = ds.length ? 'none' : ''; tk.previousElementSibling.previousElementSibling.style.display = ds.length ? 'none' : ''; } fm.elements.gminutes.required = !!ds.length; if (!ds.length) return; const n = timesUntil(ds, fm.elements.deadline.value); if (!own) { T.value = n; fm.elements.unit.value = 'días'; } sh.querySelector('#gsum').textContent = isGym(fm.elements.title.value) ? `Sale en tu plan esos días y se cuenta solo. Son ${n} hasta la fecha límite.` : `Lo añado también como hábito: sale en tu plan esos días y se cuenta solo. Son ${n} hasta la fecha límite.`; };
    fm.addEventListener('change', upd); fm.elements.title.addEventListener('input', upd); }
  sh.querySelector('#tplhs')?.addEventListener('click', () => compositeSheet(null, structuredClone(E.HEALTHSPAN_TEMPLATE)));
  sh.querySelector('#tplcomp')?.addEventListener('click', () => compositeSheet(null, { title: '', components: [] }));
  const del = sh.querySelector('[data-a=goal-del-x]'); if (del) del.onclick = (e) => { e.stopPropagation(); if (!confirm(`¿Eliminar «${g.title}»? Si lo cierras en vez de eliminarlo, queda en tu historial.`)) return; tomb(g.id); S.goals = S.goals.filter(x => x.id !== g.id); closeSheet(); save(); };
  const arch = sh.querySelector('[data-a=goal-arch-x]'); if (arch) arch.onclick = (e) => { e.stopPropagation(); const d0 = now().date; S.goalsClosed ??= []; S.goalsClosed.push({ ...g, closedAt: d0, final: E.goalProgress(S, g, d0) }); tomb(g.id); S.goals = S.goals.filter(x => x.id !== g.id); closeSheet(); save(); toast('Guardado en el historial'); };
}
const msRow = (m = {}) => `<div class="grid2" style="grid-template-columns:1fr 130px;margin-top:8px" data-ms="${m.id || ''}"><input class="field" name="ms_t" value="${esc(m.title || '')}" placeholder="Hito"><input class="field" name="ms_d" type="date" value="${m.due || ''}"><label class="row sub" style="grid-column:1/3;gap:8px"><input type="checkbox" name="ms_i" ${m.important ? 'checked' : ''}> Bloquea el móvil si se pasa la fecha</label></div>`;
window.__msRow = () => msRow();
function projSheet(p) {
  const sh = sheet(`<h3>${p ? 'Editar proyecto' : 'Nuevo proyecto'}</h3><form data-sheet="proj" data-id="${p?.id || ''}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(p?.name || '')}" required>
    <label class="lab">Nivel</label><select class="field" name="level">${[['activo', 'Activo'], ['desarrollo', 'En desarrollo'], ['vision', 'Visión futura']].map(([k, l]) => `<option value="${k}" ${p?.level === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="lab">Facción</label><select class="field" name="faction">${factionOpts(p?.faction)}</select>
    <label class="lab">Días de trabajo</label>${daysPicker('d', p?.cadence?.days || [])}<label class="lab">Minutos por sesión</label><input class="field" name="minutes" type="number" value="${p?.cadence?.minutes || 30}">
    <label class="lab">Siguiente paso</label><input class="field" name="next" value="${esc(p?.next || '')}">
    <div class="grid2"><div><label class="lab">Métrica (opcional)</label><input class="field" name="unit" value="${esc(p?.metric?.unit || '')}" placeholder="palabras"></div><div><label class="lab">Meta</label><input class="field" name="target" type="number" value="${p?.metric?.target || ''}"></div></div>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${p ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="pdel">Eliminar</button></div>` : ''}</form>`);
  const del = sh.querySelector('#pdel'); if (del) del.onclick = () => { tomb(p.id); S.projects = S.projects.filter(x => x.id !== p.id); closeSheet(); save(); };
}
function projLogSheet(id) { const p = S.projects.find(p => p.id === id); sheet(`<h3>${esc(p.name)}</h3><form data-sheet="projlog" data-id="${id}"><label class="lab">Qué has hecho</label><input class="field" name="text" required>${p.metric?.unit ? `<label class="lab">${esc(p.metric.unit)}</label><input class="field" name="value" type="number" step="any">` : ''}<div style="margin-top:14px"><button class="btn primary block">Guardar</button></div></form>`); }
function aptSheet(m) { const a = S.aptitude.months[m]; sheet(`<h3>Habilidad de ${E.MONTHS[Number(m.slice(5)) - 1]}</h3><form data-sheet="apt" data-m="${m}"><label class="lab">Qué quieres aprender</label><input class="field" name="title" value="${esc(a?.title || '')}" required><label class="lab">Pasos (uno por línea, uno por semana)</label><textarea class="field" name="steps">${esc((a?.steps || []).join('\n'))}</textarea><label class="lab">Minutos al día</label><input class="field" name="minutes" type="number" value="${a?.minutes || 15}"><div style="margin-top:14px"><button class="btn primary block">Guardar</button></div></form>`); }
function factionSheet(f) {
  const sh = sheet(`<h3>${f ? 'Editar facción' : 'Nueva facción'}</h3><form data-sheet="faction" data-id="${f?.id || ''}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(f?.name || '')}" required>
    <label class="lab">Color</label><div class="swatches">${E.PALETTE.map((c, i) => `<label><input type="radio" name="color" value="${c}" style="display:none" ${(f?.color || E.PALETTE[S.factions.length % E.PALETTE.length]) === c ? 'checked' : ''} onchange="this.closest('.swatches').querySelectorAll('.swatch').forEach(s=>s.classList.remove('on'));this.nextElementSibling.classList.add('on')"><span class="swatch ${(f?.color || E.PALETTE[S.factions.length % E.PALETTE.length]) === c ? 'on' : ''}" style="--c:${c};display:block"></span></label>`).join('')}</div>
    <label class="lab">Cuánto te importa este año</label><div class="prio">${[['high', 'A tope', 'Aguanta exámenes y días cargados'], ['', 'Normal', 'Se ajusta a la semana'], ['soft', 'Suave', 'Nunca bloquea el móvil']].map(([v, t, x]) => `<label><input type="radio" name="prio" value="${v}" ${(f?.prio || '') === v ? 'checked' : ''}><span><b>${t}</b><small>${x}</small></span></label>`).join('')}</div>
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${f ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="fdel">Eliminar</button></div>` : ''}</form>`);
  const del = sh.querySelector('#fdel'); if (del) del.onclick = () => { tomb(f.id); S.factions = S.factions.filter(x => x.id !== f.id); closeSheet(); save(); };
}
const placeOpts = (sel) => `<option value="">Sin lugar</option>${(S.places || []).filter(p => !S.deleted?.[p.id]).map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.name)} · ${p.go || 0}/${p.back ?? p.go ?? 0} min</option>`).join('')}`;
function placeSheet(pl, after) {
  const sh = sheet(`<h3>${pl ? 'Editar lugar' : 'Nuevo lugar'}</h3><div class="sub">Tú dices cuánto tardas en llegar y en volver. LifeOS no lo adivina: lo usa para no ponerte nada encima del trayecto.</div><form data-sheet="place" data-id="${pl?.id || ''}">
    <label class="lab">Nombre</label><input class="field" name="name" value="${esc(pl?.name || '')}" placeholder="ICADE, gimnasio, voluntariado…" required>
    <label class="lab">Dirección (opcional)</label><input class="field" name="address" value="${esc(pl?.address || '')}" placeholder="Calle Alberto Aguilera 23, Madrid">
    <div class="grid2"><div><label class="lab">Ida (min)</label><input class="field" type="number" min="0" name="go" value="${pl?.go ?? ''}" required></div><div><label class="lab">Vuelta (min)</label><input class="field" type="number" min="0" name="back" value="${pl?.back ?? ''}" placeholder="Igual"></div></div>
    ${pl?.address ? `<a class="btn block" style="margin-top:12px" href="${E.mapsUrl(pl)}" target="_blank" rel="noopener">Ver la ruta en Mapas</a>` : ''}
    <div style="margin-top:16px"><button class="btn primary block">Guardar</button></div>${pl ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="pldel">Quitar</button></div>` : ''}</form>`);
  sh.querySelector('#pldel')?.addEventListener('click', () => { tomb(pl.id); S.places = S.places.filter(x => x.id !== pl.id); closeSheet(); save(); });
  window.__placeAfter = after || null;
}
// Lo que has puesto tú: se puede cambiar y quitar desde cualquier sitio
function ownOf(id, d) {
  const e = (S.extraBlocks?.[d] || []).find(z => z.id === id); if (e) return { k: 'cap', x: e }; const f = (L, pre) => id.startsWith(pre) && (L || []).find(z => z.id === id.slice(pre.length) && !S.deleted?.[z.id]); let x;
  if ((x = f(S.recurring, 'rec:'))) return { k: 'rec', x }; if ((x = f(S.habits, 'habit:'))) return { k: 'habit', x }; if ((x = f(S.trips, 'trip:'))) return { k: 'trip', x }; if ((x = f(S.tasks, 'exam:') || f(S.tasks, 'task:'))) return { k: 'task', x }; return null;
}
const editOwn = (o, d) => o.k === 'habit' ? habitSheet(o.x) : o.k === 'task' && !['examen', 'parcial'].includes(o.x.type) ? delSheet('task:' + o.x.id, d) : eventSheet({ rep: o.k === 'rec' ? 'week' : 'once', date: d, e: o.k === 'cap' ? o.x : null, r: o.k === 'rec' ? o.x : null, x: o.k === 'task' ? o.x : null, t: o.k === 'trip' ? o.x : null });
function delOwn(o, d) {
  const x = o.x; if (!x) return; const L = { rec: [S, 'recurring'], habit: [S, 'habits'], trip: [S, 'trips'], task: [S, 'tasks'] }[o.k] || [S.extraBlocks, d]; tomb(x.id); L[0][L[1]] = (L[0][L[1]] || []).filter(z => z.id !== x.id); save();
  toast(`${x.title || x.dest} quitado`, () => { delete S.deleted[x.id]; const c = { ...x, id: (/^cap:/.test(x.id) ? 'cap:' : '') + E.uid(), updatedAt: Date.now() }; (L[0][L[1]] ??= []).push(c); save(); });
}
function delSheet(id, d) {
  const o = ownOf(id, d); if (o && ['cap', 'trip', 'task'].includes(o.k)) { closeSheet(); delOwn(o, d); return; }
  const b = plan(d).blocks.find(x => x.id === id); if (!b) return; if (!o) { ((S.skip ??= {})[d] ??= {})[id] = true; closeSheet(); save(); toast('Quitado de este día', () => { S.skip[d][id] = false; save(); }); return; }
  sheet(`<h3>Quitar ${esc(b.title)}</h3><div style="display:grid;gap:10px;margin-top:16px"><button class="btn block" data-a="blk-skip" data-id="${esc(id)}" data-d="${d}">Solo el ${E.prettyDate(d, { dow: false })}</button><button class="btn danger block" data-a="blk-gone" data-id="${esc(id)}" data-d="${d}">Siempre</button></div>`);
}
function blockSheet(id, d) {
  const b = plan(d).blocks.find(x => x.id === id); if (!b) return;
  sheet(`<h3>${esc(b.title)}</h3><div class="sub">${E.cap1(E.prettyDate(d))}, de ${E.fmt(b.start % 1440)} a ${E.fmt(b.end % 1440)}</div><div style="display:grid;gap:10px;margin-top:16px"><button class="btn block" data-a="blk-see" data-id="${esc(id)}" data-d="${d}">Ver en el plan</button><button class="btn danger block" data-a="blk-skip" data-id="${esc(id)}" data-d="${d}">Quitar este día</button></div>`);
}
// Sitios que ya has usado, para no escribirlos otra vez
const knownPlaces = () => { const M = new Map(); for (const p of S.places || []) if (!S.deleted?.[p.id]) M.set(E.norm(p.name), { name: p.name, go: p.go, back: p.back, id: p.id }); for (const x of [...Object.values(S.extraBlocks || {}).flat(), ...(S.recurring || [])]) if (x?.where?.name && !M.has(E.norm(x.where.name))) M.set(E.norm(x.where.name), x.where); return M; };
// Un solo sitio para añadir: evento, viaje, examen, aviso o libro
function eventSheet(o = {}) {
  const x = o.e || o.r || o.x || o.t || {}, id = x.id || '', rep = o.rep || 'once', typ = o.t || o.trip ? 'tr' : o.x || o.exam ? 'ex' : 'ev', fa = x.faction || (typ === 'ex' ? 'profesional' : 'personal'); const st = o.x ? x.time : x.start, mins = o.x ? (x.duration || x.minutes || 120) : x.minutes; const en = o.r || o.t ? x.end : st ? E.fmt(E.hm(st) + (mins || 60)) : '';
  const pl = E.evPlace(S, x), KP = knownPlaces(); const on = (...k) => `data-t="${k.join(' ')}" ${k.includes(typ) ? '' : 'hidden'}`; const seg = (i, L, v, key) => `<div class="seg" id="${i}">${L.map(([k, l]) => `<button type="button" class="${k === v ? 'on' : ''}" data-${key}="${k}">${l}</button>`).join('')}</div>`; const PH = { ev: 'Comida, misa, voluntariado…', tr: 'Destino', ex: 'Asignatura' };
  const sh = sheet(`<h3>${id ? 'Editar' : 'Añadir'}</h3>${id ? '' : `<div style="margin:14px 0 2px">${seg('evtyp', [['ev', 'Evento'], ['tr', 'Viaje'], ['ex', 'Examen'], ['rem', 'Aviso'], ['book', 'Libro']], typ, 'typ')}</div>`}<form data-sheet="event" data-id="${id}" data-k="${o.r ? 'rec' : o.x ? 'task' : o.t ? 'trip' : o.e ? 'cap' : ''}" data-d="${o.date}" novalidate><input class="field" name="title" value="${esc(o.x ? x.subject || x.title : x.title || x.dest || '')}" placeholder="${PH[typ]}" aria-label="Qué" autocomplete="off" style="margin:12px 0 14px;font-size:19px;font-weight:600">
    <input type="hidden" name="typ" value="${typ}"><input type="hidden" name="rep" value="${rep}"><input type="hidden" name="faction" value="${fa}">
    ${id ? '' : `<div ${on('ev')}>${seg('evrep', [['once', 'Un día'], ['week', 'Cada semana'], ['day', 'Cada día']], rep, 'rep')}</div>`}
    <div ${on('ev', 'ex')}><div data-for="once" ${rep !== 'once' ? 'hidden' : ''}><label class="lab">Día</label><input class="field" type="date" name="date" value="${o.date}"></div>
      <div data-for="week" ${rep !== 'week' ? 'hidden' : ''}><label class="lab">Días</label>${daysPicker('d', x.days || [E.isoDow(o.date)])}</div>
      <div class="grid2"><div><label class="lab">Empieza</label><input class="field" type="time" name="start" value="${typ === 'tr' ? '' : st || ''}"></div><div><label class="lab">Termina</label><input class="field" type="time" name="end" value="${typ === 'tr' ? '' : en}"></div></div></div>
    <div ${on('tr')}><div class="grid2"><div><label class="lab">Sales</label><input class="field" type="date" name="from" value="${o.t?.from || o.date}"></div><div><label class="lab">Hora (opcional)</label><input class="field" type="time" name="tstart" value="${o.t?.start || ''}"></div></div>
      <div class="grid2"><div><label class="lab">Vuelves</label><input class="field" type="date" name="to" value="${o.t?.to || ''}"></div><div><label class="lab">Hora (opcional)</label><input class="field" type="time" name="tend" value="${o.t?.end || ''}"></div></div></div>
    <div ${on('ex')}><label class="lab">Sales de casa (opcional)</label><input class="field" type="time" name="leave" value="${o.x?.leave || ''}"></div>
    <div ${on('ev')}><label class="lab">Dónde (opcional)</label><input class="field" name="where" list="evpl" value="${esc(pl?.name || '')}" placeholder="Sitio o dirección" autocomplete="off"><datalist id="evpl">${[...KP.values()].map(z => `<option value="${esc(z.name)}"></option>`).join('')}</datalist>
      <div class="grid2" id="evgo" ${pl ? '' : 'hidden'}><div><label class="lab">Minutos de ida</label><input class="field" type="number" inputmode="numeric" min="0" name="go" value="${pl?.go ?? ''}"></div><div><label class="lab">Minutos de vuelta</label><input class="field" type="number" inputmode="numeric" min="0" name="back" value="${pl?.back ?? ''}"></div></div></div>
    <div ${on('ev')}><label class="lab">Facción</label>${seg('evfac', S.factions.map(f => [f.id, esc(f.name)]), fa, 'fac')}</div>
    <div style="margin-top:20px"><button class="btn primary block">${id ? 'Guardar' : 'Añadir'}</button></div>${id ? `<button type="button" class="btn danger block" style="margin-top:10px" data-a="${o.r ? 'blk-del' : 'ev-del'}" data-k="${o.x ? 'task' : o.t ? 'trip' : 'cap'}" data-id="${o.r ? 'rec:' : ''}${id}" data-d="${o.date}">Quitar</button>` : ''}</form>`);
  const f = sh.querySelector('form'); const pick = (sel, key, name, cb) => sh.querySelectorAll(sel + ' button').forEach(b => b.onclick = () => { sh.querySelectorAll(sel + ' button').forEach(z => z.classList.toggle('on', z === b)); f[name].value = b.dataset[key]; cb?.(b.dataset[key]); });
  const reps = (v) => sh.querySelectorAll('[data-for]').forEach(z => z.hidden = z.dataset.for !== v);
  pick('#evrep', 'rep', 'rep', reps); pick('#evfac', 'fac', 'faction');
  pick('#evtyp', 'typ', 'typ', (k) => { if (k === 'rem') return remSheet(null, o.date); if (k === 'book') return bookSheet(); f.title.placeholder = PH[k]; sh.querySelectorAll('[data-t]').forEach(z => z.hidden = !z.dataset.t.split(' ').includes(k)); reps(k === 'ev' ? f.rep.value : 'once'); });
  f.where.oninput = () => { const v = f.where.value.trim(), z = KP.get(E.norm(v)); sh.querySelector('#evgo').hidden = !v; if (z) { f.go.value = z.go ?? ''; f.back.value = z.back ?? z.go ?? ''; } };
}
function saveEvent(d, f) {
  const no = (m) => { toast(m); return false; }; const id = f.dataset.id, k = f.dataset.k, title = (d.title || '').trim(), t = Date.now(), typ = d.typ; if (!title) return no(typ === 'tr' ? '¿A dónde vas?' : 'Ponle un nombre');
  if (typ === 'tr') { if (!d.from || !d.to) return no('Pon qué día sales y qué día vuelves'); if (d.to < d.from) return no('La vuelta es antes que la salida'); if (d.from === d.to && d.tstart && d.tend && d.tend <= d.tstart) return no('La vuelta es antes que la salida');
    S.trips ??= []; const x = id ? S.trips.find(z => z.id === id) : { id: E.uid(), packing: [], routineId: null }; Object.assign(x, { dest: title, from: d.from, to: d.to, start: d.tstart || undefined, end: d.tend || undefined, faction: 'personal', updatedAt: t }); if (!id) S.trips.push(x); showDay(d.from); return true; }
  if (!d.start || !d.end) return no('Pon a qué hora empieza y termina'); let mins = E.hm(d.end) - E.hm(d.start); if (mins < 0) mins += 1440; if (!mins) return no('Empieza y termina a la misma hora');
  if (typ === 'ex') { if (!d.date) return no('Pon el día'); S.tasks ??= []; const x = id ? S.tasks.find(z => z.id === id) : { id: E.uid(), type: 'examen', done: false }; Object.assign(x, { title, subject: title, date: d.date, time: d.start, duration: mins, leave: d.leave || undefined, updatedAt: t }); if (!id) S.tasks.push(x); showDay(d.date); return true; }
  const w = (d.where || '').trim(), kp = w && knownPlaces().get(E.norm(w)), num = (v) => v === '' || v == null ? undefined : Math.max(0, Math.min(600, Number(v) || 0)); const go_ = num(d.go), bk = num(d.back); const same = kp?.id && (kp.go ?? 0) === (go_ ?? 0) && (kp.back ?? kp.go ?? 0) === (bk ?? 0);
  const base = { title, faction: d.faction || null, updatedAt: t, placeId: same ? kp.id : null, where: w && !same ? { name: w, address: (kp?.id && S.places.find(z => z.id === kp.id)?.address) || w, go: go_ || 0, back: bk ?? go_ ?? 0 } : undefined };
  if (d.rep === 'week' || d.rep === 'day') { const days = d.rep === 'day' ? [1, 2, 3, 4, 5, 6, 7] : daysFrom(d); if (!days.length) return no('Elige al menos un día'); if (d.end <= d.start) return no('Termina antes de empezar'); const x = id ? S.recurring.find(z => z.id === id) : { id: E.uid(), from: now().date, check: d.rep === 'day' || undefined }; Object.assign(x, base, { days, start: d.start, end: d.end }); if (!id) (S.recurring ??= []).push(x); return true; }
  if (!d.date) return no('Pon el día'); S.extraBlocks ??= {}; const from = f.dataset.d; const o = id ? (S.extraBlocks[from] || []).find(z => z.id === id) : null; const x = { ...(o || {}), ...base, id: id && from === d.date ? id : 'cap:' + E.uid(), kind: 'fixed', start: d.start, minutes: mins }; if (o) { S.extraBlocks[from] = S.extraBlocks[from].filter(z => z.id !== id); if (x.id !== id) tomb(id); } (S.extraBlocks[d.date] ??= []).push(x); showDay(d.date); return true;
}
const showDay = (d) => { if (route() === 'semana') { calD = d === now().date ? null : d; calM = d.slice(0, 7); } };
function recurringSheet() {
  sheet(`<h3>Bloque fijo</h3><form data-sheet="recurring"><label class="lab">Título</label><input class="field" name="title" placeholder="Clase particular" required><label class="lab">Días</label>${daysPicker('d')}
    <div class="grid2"><div><label class="lab">Empieza</label><input class="field" type="time" name="start" required></div><div><label class="lab">Termina</label><input class="field" type="time" name="end" required></div></div>
    <label class="lab">Dónde</label><select class="field" name="placeId">${placeOpts()}</select><div class="tiny" style="margin-top:4px">Añade lugares con su ida y vuelta en Ajustes → Lugares.</div><label class="lab">Facción</label><select class="field" name="faction">${factionOpts()}</select>
    <div class="li" style="padding:14px 0"><div class="grow">Crítico (hay que marcarlo)</div><input class="toggle" type="checkbox" name="critical"></div><label class="lab">Hasta (si no es para siempre)</label><input class="field" type="date" name="to" min="${now().date}"><div style="margin-top:16px"><button class="btn primary block">Añadir</button></div></form>`);
}
// ideas de objetivos con seguimiento automático (solo salen las de apps que tienes conectadas)
const GOAL_IDEAS = [
  { title: 'Leer 24 libros este año', metric: 'booksDone', target: 24, deadline: true }, { title: 'Leer 150 páginas a la semana', metric: 'pages', target: 150 },
  { title: '20 h de enfoque a la semana', metric: 'studyMin', target: 1200 }, { title: 'Guardar 3 papers a la semana', metric: 'papers', target: 3 },
  { title: '10 commits a la semana', metric: 'commits', target: 10 }, { title: '20 km corriendo a la semana', metric: 'runKmW', target: 20 },
  { title: 'Gastar menos de 150 € a la semana', metric: 'spend', target: 150 },
  { title: 'Cartera de 10.000 €', metric: 'portfolio', target: 10000, deadline: true }, { title: 'Rentabilidad del 7 %', metric: 'portfolioRet', target: 7 }, { title: 'Apartar 300 € al mes', metric: 'aport', target: 300 }, { title: 'Saldo de 5.000 €', metric: 'balance', target: 5000, deadline: true },
  { title: 'Menos de 100 € con tarjeta a la semana', metric: 'spendCard', target: 100 }, { title: '60 min de mindfulness a la semana', metric: 'mindful', target: 60 },
];
const connected = (src) => src === 'lifeos' ? true : src === 'atajos' ? !!SERVER.whoop?.ext?.atajos : src === 'whoop' ? !!SERVER.whoop?.updatedAt : !!SERVER.whoop?.ext?.[src]?.ok;
function metricOptions(sel, onlyLinked = false) {
  const groups = {}; for (const [k, m] of Object.entries(E.METRICS)) { const src = E.srcOf(k); if (onlyLinked && (m.manual || m.last || m.year || m.month || !connected(src))) continue; (groups[src] ??= []).push([k, m]); }
  return Object.entries(groups).map(([src, l]) => `<optgroup label="${E.SOURCES[src]}${src !== 'manual' && !connected(src) ? ' (sin conectar)' : ''}">${l.map(([k, m]) => `<option value="${onlyLinked ? k : 'whoop:' + k}" ${sel === (onlyLinked ? k : 'whoop:' + k) ? 'selected' : ''}>${m.name}${m.unit ? ' (' + m.unit + ')' : ''}</option>`).join('')}</optgroup>`).join('');
}
// Cuatrimestres: fechas y clases, una por fila. Sirve para cambios de horario y para el curso de septiembre
const clsRow = (c = {}) => `<div class="clsrow"><select class="field" name="cd">${E.DOW_SHORT.map((x, i) => `<option value="${i + 1}" ${Number(c.dow) === i + 1 ? 'selected' : ''}>${x}</option>`).join('')}</select><input class="field" name="cs" type="time" value="${c.start || ''}"><input class="field" name="ce" type="time" value="${c.end || ''}"><input class="field" name="cn" placeholder="Asignatura" value="${esc(c.subject || '')}"><input class="field" name="cr" placeholder="Aula" value="${esc(c.room || '')}"><button type="button" class="gidel" aria-label="Quitar">×</button></div>`;
function termSheet(t) {
  const sh = sheet(`<h3>${t ? 'Editar horario' : 'Nuevo cuatrimestre'}</h3><div class="sub">${t ? 'Los cambios valen desde hoy para todas las semanas. Para un solo día, abre la clase en Hoy.' : 'Por ejemplo, el primer cuatrimestre de septiembre. Cada uno vale entre sus fechas.'}</div>
    <form data-sheet="term" data-id="${esc(t?.name || '')}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(t?.name || '')}" placeholder="3º · 1er cuatrimestre" required>
    <div class="grid2"><div><label class="lab">Desde</label><input class="field" type="date" name="from" value="${t?.from || ''}" required></div><div><label class="lab">Hasta</label><input class="field" type="date" name="to" value="${t?.to || ''}" required></div></div>
    <label class="lab">Dónde son las clases</label><select class="field" name="placeId">${placeOpts(t?.placeId)}</select>
    <label class="lab">Clases</label><div class="clsl" id="clsl">${(t?.blocks?.length ? t.blocks : [{}]).map(clsRow).join('')}</div><button type="button" class="btn sm tint" id="clsadd" style="margin-top:8px">Añadir clase</button>
    ${t ? `<button type="button" class="btn sm" id="clsdup" style="margin:8px 0 0 6px">Duplicar para otro cuatrimestre</button>` : ''}
    <div style="margin-top:18px"><button class="btn primary block">Guardar</button></div>${t ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="tdel2">Quitar este horario</button></div>` : ''}</form>`);
  sh.querySelector('#clsadd').onclick = () => { const L = sh.querySelector('#clsl'); const last = L.lastElementChild; L.insertAdjacentHTML('beforeend', clsRow({ dow: last?.querySelector('[name=cd]')?.value })); };
  sh.querySelector('#clsl').addEventListener('click', (e) => { const x = e.target.closest('.gidel'); if (x) x.closest('.clsrow').remove(); });
  const dup = sh.querySelector('#clsdup'); if (dup) dup.onclick = () => { closeSheet(); setTimeout(() => termSheet({ ...t, name: '', from: '', to: '', _new: true }), 50); };
  const del = sh.querySelector('#tdel2'); if (del) del.onclick = () => { if (!confirm(`¿Quitar «${t.name}»?`)) return; S.schedule.terms = S.schedule.terms.filter(x => x.name !== t.name); closeSheet(); save(); };
}
function habitSheet(h) {
  const sel = (v) => h ? ((h.check && v === 'check') || (h.when === 'night' && v === 'night') || (!h.check && h.when !== 'night' && v === 'block') ? 'selected' : '') : '';
  sheet(`<h3>${h ? 'Editar hábito' : 'Nuevo hábito'}</h3><form data-sheet="habit" data-id="${h?.id || ''}"><label class="lab">Hábito</label><input class="field" name="title" value="${esc(h?.title || '')}" required><label class="lab">Facción</label><select class="field" name="faction">${factionOpts(h?.faction)}</select>
    <label class="lab">Tipo</label><select class="field" name="type"><option value="block" ${sel('block')}>Bloque con tiempo en el plan</option><option value="night" ${sel('night')}>Antes de dormir</option><option value="check" ${sel('check')}>Comprobación al cierre del día</option></select>
    <div class="grid2"><div><label class="lab">Minutos</label><input class="field" name="minutes" type="number" min="1" value="${h?.minutes || ''}" placeholder="¿Cuánto?" required></div><div><label class="lab">Cuándo</label><select class="field" name="when"><option value="" ${!h?.when && !h?.at ? 'selected' : ''}>Donde encaje</option><option value="morning" ${h?.when === 'morning' ? 'selected' : ''}>Por la mañana</option><option value="evening" ${h?.when === 'evening' ? 'selected' : ''}>Por la tarde</option></select></div></div>
    <label class="lab">A una hora fija (opcional)</label><input class="field" name="at" type="time" value="${h?.at || ''}"><label class="lab">Días (vacío = todos)</label>${daysPicker('d', h?.days || [])}<label class="lab">Hasta (si no es para siempre)</label><input class="field" type="date" name="to" value="${h?.to || ''}">
    <div class="li" style="padding:14px 0 4px"><div class="grow">También en exámenes y días cargados<div class="sub">Por defecto esos días solo quedan los críticos</div></div><input class="toggle" type="checkbox" name="always" ${h?.always ? 'checked' : ''}></div>
    <div class="li" style="padding:10px 0"><div class="grow">Crítico<div class="sub">Si no lo haces, bloquea el móvil</div></div><input class="toggle" type="checkbox" name="critical" ${h?.critical ? 'checked' : ''}></div><div class="li" style="padding:0 0 14px"><div class="grow">Privado (no sale en Hoy)</div><input class="toggle" type="checkbox" name="private" ${h?.private ? 'checked' : ''}></div>
    <label class="lab">Se marca solo con</label><select class="field" name="link"><option value="">Nada (lo marco yo)</option>${metricOptions(h?.link?.metric || '', true)}</select>
    <div class="tiny" style="margin:6px 0 14px">Ej.: Lectura → Páginas leídas; Estudio → Horas de estudio (cuenta 1 minuto o más).</div><button class="btn primary block">${h ? 'Guardar' : 'Añadir'}</button></form>`);
}
function routineSheet(r) {
  const sh = sheet(`<h3>${r ? 'Editar rutina' : 'Nueva rutina'}</h3><form data-sheet="routine" data-id="${r?.id || ''}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(r?.name || '')}" placeholder="Push" required>
    <div class="grid2"><div><label class="lab">Dónde</label><select class="field" name="where">${[['gym', 'Gimnasio'], ['casa', 'En casa'], ['hotel', 'Hotel / viaje'], ['fuera', 'Al aire libre']].map(([k, l]) => `<option value="${k}" ${(r?.where || 'gym') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label class="lab">Minutos</label><input class="field" type="number" name="min" value="${r?.min || ''}" placeholder="${E.routineMinutes({ exercises: r?.exercises || [] }) || 'Calculado'}"></div></div><div class="tiny" style="margin-top:4px">Si lo dejas vacío lo calculo con tus series (4x8…), descansos y calentamiento${r?.exercises?.length ? `: unos ${E.routineMinutes({ exercises: r.exercises })} min` : ''}.</div>
    <label class="lab">Días (cambia tu semana tipo)</label>${daysPicker('rd', r ? Object.entries(S.training?.days || {}).filter(([, v]) => v === 'r:' + r.id).map(([k]) => Number(k)) : [])}
    <label class="lab">Ejercicios (uno por línea)</label><textarea class="field" name="ex" style="min-height:160px" placeholder="Press banca 4x8&#10;Press militar 3x10">${esc((r?.exercises || []).join('\n'))}</textarea>
    <div style="margin-top:14px"><button class="btn primary block">Guardar</button></div>${r ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="rdel">Eliminar</button></div>` : ''}</form>`);
  const del = sh.querySelector('#rdel'); if (del) del.onclick = () => { tomb(r.id); S.training.routines = S.training.routines.filter(x => x.id !== r.id); closeSheet(); save(); };
}
function sessionSheet(rid) {
  const rs = S.training.routines || []; if (!rs.length) { toast('Crea primero una rutina'); saludTab = 'entreno'; go('salud'); return; }
  const gb = plan(now().date).blocks.find(b => b.kind === 'gym' && b.routineId); const r = rs.find(x => x.id === rid) || rs.find(x => x.id === gb?.routineId) || rs[0]; const com = (v) => String(v ?? '').replace('.', ',');
  const sh = sheet(`<h3>Registrar sesión</h3><select class="field" id="srt" aria-label="Rutina" style="margin:10px 0 0">${rs.map(x => `<option value="${x.id}" ${x.id === r.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <form data-sheet="session" data-id="${r.id}">${r.exercises.map((e, i) => { const x = E.exLoad(S, e, now().date), last = x.last || []; const goal = x.lo ? `${x.lo}${x.hi !== x.lo ? '-' + x.hi : ''}` : ''; return `<div style="margin-top:20px"><div class="row"><b class="grow">${esc(x.name)}</b>${x.hi ? `<button type="button" class="btn sm" data-full="${i}" data-hi="${x.hi}">Todas a ${x.hi}</button>` : ''}</div><div class="tiny">${[goal ? `${x.sets} series de ${goal}` : '', last.length ? 'Última: ' + last.map(z => `${z.kg ? com(z.kg) + ' kg × ' : ''}${z.reps || '–'}`).join(', ') : '', ].filter(Boolean).join('. ')}</div>${x.tip ? `<div class="extip ${x.dir > 0 ? 'up' : x.dir < 0 ? 'down' : ''}">${esc(x.tip)}</div>` : ''}
      <div class="sets"><span class="tiny">Serie</span><span class="tiny center">kg</span><span class="tiny center">reps</span>${Array.from({ length: x.sets || 3 }, (_, k) => `<span class="sub">${k + 1}</span><input class="field" name="kg_${i}_${k}" inputmode="decimal" aria-label="Kilos, serie ${k + 1}" value="${x.dir ? com(x.kg) : com(last[k]?.kg || x.kg || '')}"><input class="field" name="r_${i}_${k}" inputmode="numeric" aria-label="Repeticiones, serie ${k + 1}" placeholder="${goal}" value="">`).join('')}</div></div>`; }).join('')}
    <div style="margin-top:20px"><button class="btn primary block">Guardar sesión</button></div></form>`);
  sh.querySelectorAll('[data-full]').forEach(b => b.onclick = () => sh.querySelectorAll(`[name^="r_${b.dataset.full}_"]`).forEach(i => { i.value = b.dataset.hi; }));
  sh.querySelector('#srt').onchange = (e) => sessionSheet(e.target.value);
}
let mealPhoto = null;
function mealSheet(mealName) {
  mealPhoto = null; const names = [...new Set([...(S.nutrition.meals || []).map(m => m.name), 'Desayuno', 'Comida', 'Merienda', 'Cena', 'Snack'])];
  const sh = sheet(`<h3>Añadir comida</h3><button type="button" class="btn block" id="mph" style="margin-top:8px">${svgS(I.camera, 18)} Hacer o elegir foto</button><div id="mprev" style="margin-top:10px"></div>
    <form data-sheet="meal"><label class="lab">Comida</label><select class="field" name="meal">${names.map(x => `<option ${x === mealName ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <label class="lab">Qué has comido</label><input class="field" name="text" placeholder="Pollo con arroz y ensalada">
    <div class="grid2"><div><label class="lab">Proteína (g)</label><input class="field" name="protein" type="number"></div><div><label class="lab">kcal</label><input class="field" name="kcal" type="number"></div></div>
    <input type="hidden" name="carbs"><input type="hidden" name="fat"><input type="hidden" name="source" value="manual">
    <div style="margin-top:16px"><button class="btn primary block">Guardar</button></div></form>`);
  sh.querySelector('#mph').onclick = async () => {
    const f = await pickPhoto(); if (!f) return; const prev = sh.querySelector('#mprev');
    try {
      const data = await compress(f, 1024); prev.innerHTML = `<img src="data:image/jpeg;base64,${data}" style="width:100%;max-height:240px;object-fit:cover;border-radius:16px"><div class="sub" style="margin-top:8px" id="mst">Subiendo…</div>`;
      const r = await api('photo', { method: 'POST', body: { u: UID, data, kind: 'meal' } }); mealPhoto = r.path;
      if (SERVER.ai) {
        sh.querySelector('#mst').textContent = 'Estimando con IA…';
        const est = await api('food', { method: 'POST', body: { u: UID, path: r.path, mode: 'meal' } }); const F = sh.querySelector('form');
        F.text.value = est.name || F.text.value; F.protein.value = est.protein ?? ''; F.kcal.value = est.kcal ?? ''; F.carbs.value = est.carbs ?? ''; F.fat.value = est.fat ?? ''; F.source.value = 'ia';
        sh.querySelector('#mst').textContent = `Estimación: ${est.kcal ?? '?'} kcal · ${est.protein ?? '?'} g proteína${est.notes ? ' · ' + est.notes : ''}. Corrígelo si hace falta.`;
      } else sh.querySelector('#mst').textContent = 'Foto guardada.';
    } catch (e) { prev.insertAdjacentHTML('beforeend', `<div class="sub" style="color:var(--red)">${esc(e.message.slice(0, 80))}</div>`); }
  };
}
function dietMealSheet(m) {
  const sh = sheet(`<h3>${m ? 'Editar comida' : 'Comida de la dieta'}</h3><form data-sheet="dmeal" data-id="${m?.id || ''}"><label class="lab">Nombre</label><input class="field" name="name" value="${esc(m?.name || '')}" placeholder="Desayuno" required>
    <div class="grid2"><div><label class="lab">Hora</label><input class="field" name="time" type="time" value="${m?.time || ''}"></div><div><label class="lab">Minutos</label><input class="field" name="minutes" type="number" value="${m?.minutes || 30}"></div></div>
    <label class="lab">Qué toca</label><textarea class="field" name="plan" placeholder="Avena, 3 claras, fruta">${esc(m?.plan || '')}</textarea>
    <div style="margin-top:14px"><button class="btn primary block">Guardar</button></div>${m ? `<div style="margin-top:10px"><button type="button" class="btn danger block" id="mdel">Eliminar</button></div>` : ''}</form>`);
  const del = sh.querySelector('#mdel'); if (del) del.onclick = () => { tomb(m.id); S.nutrition.meals = S.nutrition.meals.filter(x => x.id !== m.id); closeSheet(); save(); };
}
function fixedSheet(d) { sheet(`<h3>Plan fijo · ${E.prettyDate(d)}</h3><form data-sheet="fixed" data-d="${d}"><label class="lab">Qué</label><input class="field" name="title" placeholder="Cena con amigos" required><div class="grid2"><div><label class="lab">Desde</label><input class="field" type="time" name="start" required></div><div><label class="lab">Hasta</label><input class="field" type="time" name="end"></div></div><div style="margin-top:14px"><button class="btn primary block">Añadir</button></div></form>`); }
function editionSheet() {
  const y = ED(), ny = y + 1;
  sheet(`<h3>Empezar LifeOS ${String(ny).slice(2)}</h3><div class="sub">LifeOS ${String(y).slice(2)} se guarda con sus resultados. Mantienes historial, rutinas, proyectos y ajustes. Los objetivos de ${ny} los pones tú.</div><form data-sheet="edition"><div style="margin-top:18px"><button class="btn primary block">Empezar ${ny}</button></div></form>`);
}
function sheetSubmit(kind, data, f) {
  const n = now(); const id = f.dataset.id;
  if (kind === 'excuse') { const o = f._o; if (data.due && o.msId) { for (const c of [...S.projects, ...S.goals]) for (const m of c.milestones || []) if (m.id === o.msId) { m.due = data.due; (m.history ??= []).push({ at: n.date, text: data.text }); } } else addExcuse(o.key, data.text, o.temp); if (o.blockId) setStatus(o.date, o.blockId, 'excused', { excuse: data.text }); toast('Excusa registrada'); }
  if (kind === 'capture') { const x = E.parseCapture(data.text, S, n.date, now().min); if (x.kind === 'error') { toast(x.msg); return; } if (x.kind === 'none') return; toast(applyCap(x)); }
  if (kind === 'goal') {
    const ts = f.querySelectorAll('[name=ms_t]'), dsx = f.querySelectorAll('[name=ms_d]'), is = f.querySelectorAll('[name=ms_i]'), ids = f.querySelectorAll('[data-ms]');
    const milestones = [...ts].map((t, i) => ({ id: ids[i].dataset.ms || E.uid(), title: t.value.trim(), due: dsx[i].value || null, important: is[i].checked })).filter(m => m.title);
    const prevMs = S.goals.find(g => g.id === id)?.milestones || []; for (const m of milestones) { const p = prevMs.find(x => x.id === m.id); if (p?.done) m.done = true; }
    let auto = null; const av = data.auto;
    if (av?.startsWith('count:')) auto = { type: 'count', prefix: av.slice(6) }; else if (av?.startsWith('streak:')) auto = { type: 'streak', id: av.slice(7) }; else if (av?.startsWith('whoop:')) auto = { type: 'whoop', metric: av.slice(6), window: Number(data.window) || 7, dir: data.dir || E.WHOOP_METRICS[av.slice(6)]?.dir }; else if (av) auto = { type: av };
    const unit = data.unit || (auto?.type === 'whoop' ? E.WHOOP_METRICS[auto.metric].unit : '');
    const prevG = S.goals.find(x => x.id === id); const tgt = Number(String(data.target).replace(',', '.')); const baseline = prevG?.auto?.metric === auto?.metric && prevG?.baseline != null ? prevG.baseline : auto?.type === 'whoop' && !E.WHOOP_METRICS[auto.metric]?.week ? (E.metricValue(auto.metric, now().date, auto.window || 7) ?? null) : null;
    if (auto?.type === 'whoop' && !data.dir && baseline != null && isFinite(tgt)) auto.dir = baseline > tgt ? 'down' : 'up';
    const g = { id: id || E.uid(), title: String(data.title || '').trim() || 'Objetivo', faction: data.faction || null, target: isFinite(tgt) && tgt > 0 ? tgt : 1, unit, baseline, deadline: data.deadline && (id || data.deadline >= now().date) ? data.deadline : null, auto, adapt: !!data.adapt, start: S.goals.find(x => x.id === id)?.start || now().date, milestones, current: S.goals.find(x => x.id === id)?.current || 0 };
    const gd = daysFrom(data, 'gd'); if (!id && gd.length) g.auto = repeatOf(g.title, gd, Number(data.gminutes) || 30, { faction: g.faction });
    if (id) S.goals = S.goals.map(x => x.id === id ? g : x); else S.goals.push(g);
  }
  if (kind === 'composite') {
    const b = f._base; const fm = f; b.components.forEach((c, i) => { c.target = Number(String(fm[`t_${i}`]?.value).replace(',', '.')) || 0; const x = fm[`x_${i}`]?.value; c.max = x ? Number(String(x).replace(',', '.')) : undefined; if (fm[`w_${i}`]) c.window = Number(fm[`w_${i}`].value); c.dir = E.WHOOP_METRICS[c.metric]?.dir; });
    if (!b.components.length) return toast('Añade al menos una métrica');
    const g0 = S.goals.find(x => x.id === id); const g = { ...(g0 || { id: E.uid(), start: now().date }), title: data.title, faction: data.faction || null, deadline: data.deadline || null, adapt: !!data.adapt, target: b.components.length, unit: 'métricas', auto: { type: 'composite', components: b.components } };
    if (g0) S.goals = S.goals.map(x => x.id === id ? g : x); else S.goals.push(g);
    closeSheet(); save(); toast('Objetivo guardado'); return;
  }
  if (kind === 'proj') { const days = daysFrom(data); const p0 = S.projects.find(x => x.id === id); const p = { ...(p0 || { id: E.uid(), milestones: [], log: [] }), name: data.name, level: data.level, faction: data.faction || null, next: data.next, cadence: days.length ? { days, minutes: Number(data.minutes) || 30, title: data.name } : null, metric: data.unit ? { unit: data.unit, name: data.unit, target: Number(data.target) || 0, current: p0?.metric?.current || 0 } : null }; if (p0) S.projects = S.projects.map(x => x.id === id ? p : x); else S.projects.push(p); }
  if (kind === 'projlog') { const p = S.projects.find(p => p.id === id); (p.log ??= []).push({ date: n.date, text: data.text, value: Number(data.value) || null }); if (p.metric && data.value) p.metric.current = (p.metric.current || 0) + Number(data.value); toast('Avance registrado'); }
  if (kind === 'apt') S.aptitude.months[f.dataset.m] = { title: data.title, steps: data.steps.split('\n').map(x => x.trim()).filter(Boolean), minutes: Number(data.minutes) || 15 };
  if (kind === 'faction') { if (id) S.factions = S.factions.map(x => x.id === id ? { ...x, name: data.name, color: data.color, prio: data.prio || undefined, updatedAt: Date.now() } : x); else S.factions.push({ id: E.uid(), name: data.name, color: data.color, prio: data.prio || undefined }); }
  if (kind === 'event') { if (!saveEvent(data, f)) return; }
  if (kind === 'recurring') { const days = daysFrom(data); if (!days.length) return toast('Elige al menos un día'); S.recurring.push({ id: E.uid(), title: data.title, days, start: data.start, end: data.end, placeId: data.placeId || null, faction: data.faction || null, critical: !!data.critical, to: data.to || undefined }); }
  if (kind === 'program') { saveProgram(f, data); }
  if (kind === 'wroutine') { S.profile.wake ??= {}; S.profile.wake.routine = [...f.querySelectorAll('.wrrow')].map(r => ({ t: r.querySelector('[name=wr]').value.trim(), days: (r.querySelector('[data-dcg] input').value || '').split(',').filter(Boolean).map(Number) })).filter(x => x.t); closeSheet(); save(); toast('Rutina guardada'); return; }
  if (kind === 'examgrade') { const t = S.tasks.find(x => x.id === f.dataset.id); const v = Number(String(data.g || '').replace(',', '.')); if (!t || !isFinite(v) || String(data.g).trim() === '' || v < 0 || v > 10) { toast('Escribe una nota de 0 a 10'); return; }
    S.grades ??= { subjects: [] }; const name = t.subject || t.title; let sb = S.grades.subjects.find(x => !S.deleted?.[x.id] && E.norm(x.name) === E.norm(name));
    if (!sb) { sb = { id: E.uid(), name, credits: 6, target: 7, items: [] }; S.grades.subjects.push(sb); }
    let it = sb.items.find(i => i.examId === t.id) || sb.items.find(i => i.grade == null && (E.norm(i.name).startsWith(t.type === 'parcial' ? 'parcial' : 'final') || E.norm(i.name).startsWith('examen')));
    if (!it) { it = { id: E.uid(), name: t.type === 'parcial' ? 'Parcial' : 'Examen final', weight: 0, grade: null }; sb.items.push(it); }
    it.grade = v; it.examId = t.id; sb.updatedAt = Date.now(); t.done = true; t.gradeAsked = true; t.updatedAt = Date.now(); closeSheet(); save();
    const g = E.subjectGrade(sb); toast(g.final != null ? `${name}: ${String(g.final).replace('.', ',')} final` : it.weight ? `Guardado. ${g.need != null && g.need <= 10 ? 'Para tu objetivo necesitas ' + String(g.need).replace('.', ',') + ' en lo que queda' : ''}` : 'Guardado. Pon cuánto vale en Notas'); return; }
  if (kind === 'term') { S.schedule ??= { terms: [] }; S.schedule.terms ??= []; const old = f.dataset.id && S.schedule.terms.find(x => x.name === f.dataset.id);
    const blocks = [...f.querySelectorAll('.clsrow')].map(r => ({ dow: Number(r.querySelector('[name=cd]').value), start: r.querySelector('[name=cs]').value, end: r.querySelector('[name=ce]').value, subject: r.querySelector('[name=cn]').value.trim(), room: r.querySelector('[name=cr]').value.trim() })).filter(c => c.subject && c.start && c.end && c.end > c.start);
    const name = data.name.trim(); if (!name) return; if (data.to < data.from) { toast('La fecha final va después de la de inicio'); return; }
    if ((!old || old.name !== name) && S.schedule.terms.some(x => x.name === name)) { toast('Ya hay un horario con ese nombre'); return; }
    const clash = S.schedule.terms.find(x => x !== old && data.from <= x.to && data.to >= x.from); if (clash && !confirm(`Se solapa con «${clash.name}». Ganará el primero de la lista. ¿Guardar igual?`)) return;
    const tv = { ...(old || {}), name, from: data.from, to: data.to, blocks, placeId: data.placeId || null }; if (old) Object.assign(old, tv); else S.schedule.terms.push(tv);
    S.schedule.terms.sort((a, b) => a.from.localeCompare(b.from)); S.subjects ??= []; for (const c of blocks) if (!S.subjects.some(x => E.norm(x.name) === E.norm(c.subject))) S.subjects.push({ id: E.uid(), name: c.subject });
    closeSheet(); save(); toast(`${name}: ${blocks.length} clases`); return; }
  if (kind === 'place') { S.places ??= []; const id0 = f.dataset.id; const pl = id0 ? S.places.find(x => x.id === id0) : { id: E.uid() }; Object.assign(pl, { name: data.name.trim(), address: data.address.trim(), go: Math.max(0, Number(data.go) || 0), back: String(data.back).trim() === '' ? undefined : Math.max(0, Number(data.back) || 0), updatedAt: Date.now() }); if (!id0) S.places.push(pl); closeSheet(); save(); toast(`${pl.name}: ${pl.go} min de ida${pl.back != null ? ', ' + pl.back + ' de vuelta' : ''}`); return; }
  if (kind === 'accounts') { const V = {}; let bad = false; for (const a of S.finance.accounts || []) { let v = String(data['a_' + a.id] ?? '').replace(/[€\s]/g, ''); if (!v) continue; if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); const x = Number(v); if (!isFinite(x)) { bad = true; continue; } V[a.id] = x; } if (bad) { toast('Revisa los números'); return; } if (!Object.keys(V).length) { toast('Pon al menos un saldo'); return; } E.setAccounts(S, V, n.date); const h = finHabit(); if (h && E.habitOn(h, n.date)) setStatus(n.date, 'habit:' + h.id, 'done'); closeSheet(); save(); toast('Finanzas al día'); return; }
  if (kind === 'health') { S.health = { birth: data.birth, kidney: !!data.kidney, meds: !!data.meds, other: !!data.other, asked: true }; const t = f.dataset.then; if (t === 'auto:creatina') { const ok = addCreatine(); closeSheet(); save(); if (!ok) setTimeout(() => suppInfo('creatina'), 420); return; } closeSheet(); save(); if (t) setTimeout(() => suppInfo(t), 420); return; }
  if (kind === 'dietdays') { if (data.to < data.from) { toast('La fecha final va después'); return; } (S.dietPlan ??= []).push({ id: E.uid(), dietId: f.dataset.id, from: data.from, to: data.to, updatedAt: Date.now() }); }
  if (kind === 'reminder') { S.reminders ??= []; const id0 = f.dataset.id; const r = id0 ? S.reminders.find(x => x.id === id0) : { id: E.uid() }; const days = daysFrom(data, 'rd'); if (data.rep === 'week' && !days.length) { toast('Elige al menos un día'); return; }
    let date = data.date || n.date; if (E.hm(data.time) < 240 && !data.rep) date = E.addDays(date, -1); if (!data.rep && (date < n.date || (date === n.date && (E.hm(data.time) < 240 ? E.hm(data.time) + 1440 : E.hm(data.time)) <= n.min))) { toast('Esa hora ya ha pasado'); return; }
    Object.assign(r, { title: data.title.trim(), time: data.time, date, rep: data.rep || undefined, days: data.rep === 'week' ? days : undefined, dom: data.rep === 'month' ? Number((data.date || n.date).slice(8)) : undefined, updatedAt: Date.now() }); if (!id0) S.reminders.push(r); toast(`Te aviso ${repLabel(r)} a las ${r.time}`); }
  if (kind === 'supp') { S.supps ??= []; const id0 = f.dataset.id; const sp = id0 ? S.supps.find(x => x.id === id0) : { id: E.uid() }; Object.assign(sp, { name: data.name.trim(), dose: data.dose.trim(), when: data.when, at: data.when === 'at' ? data.at : undefined, restDays: !!data.restDays, days: daysFrom(data, 'sd'), updatedAt: Date.now() }); if (!sp.days.length) delete sp.days; if (!id0) S.supps.push(sp); closeSheet(); save(); toast(`${sp.name}: guardado`); return; }
  if (kind === 'grade') { S.grades ??= { subjects: [] }; const id0 = f.dataset.id; const sb = id0 ? S.grades.subjects.find(x => x.id === id0) : { id: E.uid(), items: [] }; const old = sb.items || []; sb.name = data.name.trim(); sb.credits = Number(data.credits) || 6; sb.target = Number(String(data.target).replace(',', '.')) || 5; const num = (v) => { const x = Number(String(v || '').replace(/[^\d.,]/g, '').replace(',', '.')); return isFinite(x) && String(v).trim() !== '' ? x : null; };
    sb.items = [...f.querySelectorAll('.girow')].map(r => ({ iid: r.dataset.iid, nm: r.querySelector('[name="in"]').value.trim(), w: num(r.querySelector('[name="iw"]').value), mn: num(r.querySelector('[name="im"]').value) })).filter(x => x.nm).map(({ iid, nm, w, mn }) => { const o = old.find(z => (iid && z.id === iid) || z.name === nm); return { id: o?.id || E.uid(), name: nm, weight: w || 0, grade: o?.grade ?? null, min: mn }; }); sb.updatedAt = Date.now(); if (!id0) S.grades.subjects.push(sb); }
  if (kind === 'meet') { S.meetings ??= []; const id0 = f.dataset.id; const m = id0 ? S.meetings.find(x => x.id === id0) : { id: E.uid() }; Object.assign(m, { kind: data.kind, with: data.with.trim(), date: data.date, start: data.start, minutes: Number(data.minutes) || 60, prep: data.prep, title: m.title || `${data.kind} con ${data.with}`, updatedAt: Date.now() }); if (!id0) S.meetings.push(m); }
  if (kind === 'follow') { const m = S.meetings.find(x => x.id === f.dataset.id); m.notes = data.notes; m.rate = data.rate ? Number(data.rate) : m.rate; m.followed = true; m.updatedAt = Date.now(); let k = 0; for (const l of String(data.tasks || '').split('\n').map(x => x.trim()).filter(Boolean)) { applyCap(E.parseCapture(l, S, now().date, now().min)); k++; } for (const l of String(data.dele || '').split('\n').map(x => x.trim()).filter(Boolean)) { const x = E.parseCapture('delegar a ' + l, S, now().date, now().min); if (x.kind === 'delegate') { E.applyCapture(S, { ...x }, now().date); S.delegated.at(-1).meetingId = m.id; k++; } } E.setBlock(S, m.date, `meetf:${m.id}`, 'done'); closeSheet(); save(); toast(k ? `${k} cosas al plan` : 'Guardado'); return; }
  if (kind === 'trip') { S.trips ??= []; const id0 = f.dataset.id; const t = id0 ? S.trips.find(x => x.id === id0) : { id: E.uid() }; const lines = String(data.packing || '').split('\n').map(x => x.trim()).filter(Boolean); const old = t.packing || []; Object.assign(t, { dest: data.dest.trim(), from: data.to && data.to < data.from ? data.to : data.from, to: data.to && data.to < data.from ? data.from : (data.to || data.from), routineId: data.routineId || null, packing: lines.map(l => ({ id: old.find(o => o.t === l)?.id || E.uid(), t: l, done: !!old.find(o => o.t === l)?.done })), updatedAt: Date.now() }); if (data.tpl) S.packingTemplate = lines; if (!id0) S.trips.push(t); }
  if (kind === 'gift') { S.gifts ??= []; const id0 = f.dataset.id; const g = id0 ? S.gifts.find(x => x.id === id0) : { id: E.uid(), bought: false }; Object.assign(g, { who: data.who.trim(), idea: data.idea, occasion: data.occasion, date: data.date || null, updatedAt: Date.now() }); if (!id0) S.gifts.push(g); }
  if (kind === 'rec' && !(Number(String(data.amount).replace(',', '.')) > 0)) { toast('Pon un importe mayor que 0'); return; }
  if (kind === 'rec') { S.finance ??= {}; S.finance.recurring ??= []; const id0 = f.dataset.id; const r = id0 ? S.finance.recurring.find(x => x.id === id0) : { id: E.uid() }; Object.assign(r, { kind: data.kind, amount: Number(String(data.amount).replace(',', '.')) || 0, name: data.name, every: data.every, day: data.every === 'month' ? Math.max(1, Math.min(31, Number(data.day) || 1)) : null, dow: data.every === 'week' ? Math.max(1, Math.min(7, Number(data.day) || 1)) : null, positionId: data.positionId || null, updatedAt: Date.now() }); if (!id0) S.finance.recurring.push(r); }
  if (kind === 'weight') { const w = Number(String(data.w).replace(',', '.')); if (!w) return; S.metrics ??= {}; S.metrics.weight ??= []; const d0 = now().date; S.metrics.weight = S.metrics.weight.filter(x => x.date !== d0); S.metrics.weight.push({ date: d0, value: w }); save(); toast('Peso apuntado'); return; }
  if (kind === 'srs-add') { const p = S.programs.find(x => x.id === f.dataset.id); if (data.title?.trim()) { E.srsAdd(p, data.title.trim(), now().date); p.updatedAt = Date.now(); save(); toast('Añadido al repaso'); } return; }
  if (kind === 'pos') { S.finance ??= {}; S.finance.positions ??= []; const id0 = f.dataset.id; const x = id0 ? S.finance.positions.find(z => z.id === id0) : { id: E.uid() }; Object.assign(x, { kind: data.kind, symbol: (data.symbol || '').trim().toUpperCase().replace(/\s/g, ''), name: data.name || data.q || data.symbol, qty: Number(String(data.qty).replace(',', '.')) || 0, cost: data.cost === '' ? null : Number(String(data.cost).replace(',', '.')), price: data.price === '' ? null : Number(String(data.price).replace(',', '.')), cgId: data.cgId || undefined, updatedAt: Date.now() }); if (x.kind === 'cripto' && !x.cgId) x.cgId = x.name?.toLowerCase(); if (!id0) S.finance.positions.push(x); closeSheet(); save(); api(`connect/prices/refresh?u=${UID}`).then(r => { SERVER.whoop = { ...(SERVER.whoop || {}), ext: { ...(SERVER.whoop?.ext || {}), prices: r.prices }, history: r.history }; draw(); }).catch(() => {}); return; }
  if (kind === 'bank') { S.training.bank ??= []; const id0 = f.dataset.id; const x = id0 ? S.training.bank.find(z => z.id === id0) : { id: E.uid() }; Object.assign(x, { name: data.name.trim(), muscles: String(data.muscles || '').split(',').filter(Boolean), equip: data.equip, notes: data.notes, updatedAt: Date.now() }); if (!x.muscles.length) x.muscles = musclesOf(x.name); if (!id0) S.training.bank.push(x); }
  if (kind === 'book') { const R = E.readingOf(S); const id = f.dataset.id; const b = id ? R.books.find(x => x.id === id) : { id: E.uid(), cur: 0 }; Object.assign(b, { title: data.title.trim(), author: (data.author || '').trim(), pages: Number(data.pages) || null, status: data.status, updatedAt: Date.now() }); if (b.status === 'reading') b.start ??= now().date; if (b.status === 'done') { b.end ??= now().date; if (b.pages) b.cur = b.pages; } if (!id) R.books.push(b); }
  if (kind === 'page') { const b = S.reading.books.find(x => x.id === f.dataset.id); const d0 = E.logPage(S, now().date, f.dataset.id, data.page); closeSheet(); save(); toast(b.status === 'done' ? `${b.title}: terminado.` : `+${d0} páginas`); return; }
  if (kind === 'habit') { const days = daysFrom(data); const hx = f.dataset.id && S.habits.find(x => x.id === f.dataset.id); const hv = { id: hx?.id || E.uid(), always: !!data.always, title: data.title, faction: data.faction || null, minutes: Math.max(1, Number(data.minutes) || 0) || 5, check: data.type === 'check', when: data.type === 'night' ? 'night' : (data.when || undefined), at: data.type === 'block' && data.at ? data.at : undefined, days: days.length ? days : undefined, from: hx?.from, to: data.to || undefined, critical: !!data.critical, private: !!data.private, action: hx?.action, passive: hx?.passive, antesDe: hx?.antesDe, link: data.link ? { metric: data.link, min: 1 } : undefined }; if (hx) Object.assign(hx, hv, { updatedAt: Date.now() }); else S.habits.push(hv); }
  if (kind === 'rpaste') { const DN = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']; const nrm = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const groups = []; let cur = null;
    for (const raw of String(data.t || '').split('\n')) { const l = raw.trim(); if (!l) continue; const nl = nrm(l); const hd = nl.match(/^((?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s*(?:,|y|e|-|\/)\s*(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))*)\s*[:\-–]?\s*(.*)$/);
      if (hd) { const days = DN.map((d, i) => new RegExp('\\b' + d + '\\b').test(hd[1]) ? i + 1 : 0).filter(Boolean); const nm = l.slice(l.length - hd[2].length).replace(/^[:\-–\s]+/, '').trim(); cur = { days, name: nm ? nm[0].toUpperCase() + nm.slice(1) : DN[days[0] - 1][0].toUpperCase() + DN[days[0] - 1].slice(1), ex: [] }; groups.push(cur); }
      else if (cur) cur.ex.push(l.replace(/^[-•*·\d.)\s]+(?=\D)/, '').trim()); }
    if (!groups.length) { toast('Empieza cada bloque con el día: «Lunes: espalda y bíceps»'); return; }
    S.training ??= {}; S.training.routines ??= []; S.training.days ??= {};
    for (const g of groups) { if (/^(descanso|libre|off)$/i.test(g.name)) { for (const d of g.days) delete S.training.days[d]; continue; } let r = S.training.routines.find(x => nrm(x.name) === nrm(g.name)); if (!r) { r = { id: E.uid(), name: g.name, exercises: [], where: 'gym', min: null }; S.training.routines.push(r); } if (g.ex.length) r.exercises = g.ex; for (const d of g.days) S.training.days[d] = 'r:' + r.id; }
    if (S.modules?.training) S.modules.training.on = true; closeSheet(); save(); toast(groups.filter(g => !/^(descanso|libre|off)$/i.test(g.name)).map(g => `${g.days.map(d => E.DOW_SHORT[d - 1]).join('/')} ${g.name}`).join(' · ')); return; }
  if (kind === 'routine') { const ex = data.ex.split('\n').map(x => x.trim()).filter(Boolean); const rid = id || E.uid(); if (id) S.training.routines = S.training.routines.map(r => r.id === id ? { ...r, name: data.name, exercises: ex, where: data.where, min: Number(data.min) || null } : r); else S.training.routines.push({ id: rid, name: data.name, exercises: ex, where: data.where, min: Number(data.min) || null });
    const rd = daysFrom(data, 'rd'); S.training.days ??= {}; for (const [k, v] of Object.entries(S.training.days)) if (v === 'r:' + rid && !rd.includes(Number(k))) delete S.training.days[k]; for (const d of rd) S.training.days[d] = 'r:' + rid; if (rd.length && S.modules?.training) S.modules.training.on = true; }
  if (kind === 'session') {
    const r = S.training.routines.find(x => x.id === id);
    const exercises = r.exercises.map((e, i) => ({ name: e, sets: Array.from({ length: 10 }, (_, k) => ({ kg: String(data[`kg_${i}_${k}`] ?? '').replace(',', '.'), reps: data[`r_${i}_${k}`] })).filter(s => s.reps) })).filter(e => e.sets.length);
    (S.training.sessions ??= []).push({ date: n.date, routine: r.name, routineId: r.id, exercises });
    const b = plan(n.date).blocks.find(b => b.kind === 'gym' && !E.isDoneLike(b.status)); if (b) setStatus(n.date, b.id, 'done', { source: 'sesion' });
    toast('Sesión guardada');
  }
  if (kind === 'meal') { S.nutrition.log ??= {}; (S.nutrition.log[n.date] ??= []).push({ id: E.uid(), at: Date.now(), meal: data.meal, text: data.text, protein: Number(data.protein) || null, kcal: Number(data.kcal) || null, carbs: Number(data.carbs) || null, fat: Number(data.fat) || null, photo: mealPhoto, source: data.source });
    const mb = plan(n.date).blocks.find(b => b.kind === 'meal' && b.checkable && b.title === data.meal && !E.isDoneLike(b.status)); if (mb) setStatus(n.date, mb.id, 'done'); toast('Comida guardada'); }
  if (kind === 'dmeal') { const m = { id: id || E.uid(), name: data.name, time: data.time, minutes: Number(data.minutes) || 30, plan: data.plan }; if (id) S.nutrition.meals = S.nutrition.meals.map(x => x.id === id ? m : x); else S.nutrition.meals.push(m); S.nutrition.meals.sort((a, b) => (a.time || '').localeCompare(b.time || '')); }
  if (kind === 'fixed') { const v = PL.draft.days[f.dataset.d]; (v.fixed ??= []).push({ id: E.uid(), title: data.title, start: data.start, end: data.end }); closeSheet(); draw(); return; }
  if (kind === 'edition') { const y = ED(); S.archive ??= {}; S.archive[y] = { closedAt: n.date, goals: (S.goals || []).map(g => ({ ...g, final: E.goalProgress(S, g, n.date) })), reviews: S.reviews }; S.goals = []; S.edition = y + 1; S.setupDone = false; S.setupStep = 6; S.settings.startDate = null; S.restoreOf = 'edition'; closeSheet(); save(false); go('setup'); return; }
  closeSheet(); save();
}
function addBlockToday(b) { const d = now().date; S.extraBlocks ??= {}; (S.extraBlocks[d] ??= []).push(b); save(); toast('Añadido a hoy'); }
function acceptRec(id) {
  const r = E.recommendations(S, now().date, ctx()).find(r => r.id === id); if (!r) return; const x = r.action;
  if (x.type === 'setRunKm') S.training.runKm = x.value;
  if (x.type === 'delayRamp') S.profile.wake.reachBy = E.addDays(S.profile.wake.reachBy, x.days);
  if (x.type === 'setSessions') { const t = S.tasks.find(t => t.id === x.taskId); if (t) t.sessions = x.value; }
  if (x.type === 'prio') { const f = S.factions.find(f => f.id === x.faction); if (f) f.prio = x.value; }
  if (x.type === 'goalTarget') { const g = S.goals.find(g => g.id === x.id); if (g) g.target = x.value; }
  if (x.type === 'suppAdd') { const b = B.SUPPS.find(b => b.id === x.bank); if (!B.hasSupp(S, b)) (S.supps ??= []).push(B.makeSupp(S, b, now().date)); }
  if (x.type === 'go') { S.acceptedRecs.push(id); save(); if (x.route === 'supps') { saludTab = 'cuerpo'; go('salud'); setTimeout(() => document.getElementById('supps')?.scrollIntoView({ behavior: 'smooth' }), 500); } else go(x.route); return; }
  S.acceptedRecs.push(id); if (x.type === 'addBlockToday') return addBlockToday(x.block); save();
}

// ───────── fotos, push, calendario ─────────
function pickPhoto() { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => res(i.files[0] || null); i.click(); }); }
async function compress(file, max = 1024) {
  const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .82).split(',')[1];
}
async function backupsSheet() {
  const sh = sheet(`<h3>Copias automáticas</h3><div class="sub">Cada día se guarda cómo estaba todo. Si algo se rompe o borras algo sin querer, vuelves a ese día.</div><div class="list" id="bkl" style="margin-top:14px"><div class="li"><div class="grow sub">Cargando…</div></div></div>`);
  try { const r = await api(`state?u=${UID}&backups=1`); const L = r.backups || [];
    sh.querySelector('#bkl').innerHTML = L.length ? L.slice(0, 30).map(b => `<div class="li"><div class="grow"><div>${E.prettyDate(b.date)}</div><div class="sub">${Math.max(1, Math.round(b.size / 1024))} KB</div></div><button class="btn sm" data-a="bk-restore" data-v="${b.date}">Volver aquí</button></div>`).join('') : `<div class="li"><div class="grow sub">La primera se hace hoy, en cuanto guardes algo.</div></div>`; }
  catch { sh.querySelector('#bkl').innerHTML = `<div class="li"><div class="grow sub">Sin conexión con el servidor.</div></div>`; }
}
function devName() { const ua = navigator.userAgent; return /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Mac/.test(ua) ? 'Mac' : 'dispositivo'; }
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function testPush() { try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (!sub) return enablePush(); await api('subscribe', { method: 'POST', body: { u: UID, sub, test: true } }); toast('Enviado: debería llegarte en unos segundos'); } catch (e) { toast('No se pudo: ' + e.message.slice(0, 40)); } }
async function pushState0() { try { if (!('PushManager' in window)) return 'none'; if (Notification.permission === 'denied') return 'denied'; const reg = await navigator.serviceWorker.ready; return (await reg.pushManager.getSubscription()) ? 'on' : 'off'; } catch { return 'off'; } }
async function enablePush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toast('Abre LifeOS desde el icono de inicio');
    if (await Notification.requestPermission() !== 'granted') return toast('Permiso denegado');
    const reg = await navigator.serviceWorker.ready; const { publicKey } = await api('vapid');
    const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4)), c => c.charCodeAt(0));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('subscribe', { method: 'POST', body: { u: UID, sub } }); localStorage.setItem(LS + ':push', 'on'); await pushState(); toast('Notificaciones activadas');
  } catch (e) { toast('No se pudo: ' + e.message.slice(0, 40)); }
}
async function importIcs() {
  const url = S.calendar?.icsUrl; if (!url) return toast('Pega primero el enlace .ics');
  try {
    const r = await api('ics?u=' + UID + '&url=' + encodeURIComponent(url)); S.calendar.events = r.events; let added = 0;
    for (const e of r.events) if (/examen|parcial|final|midterm|exam/i.test(e.title) && !S.tasks.some(t => t.uid === e.uid)) { const sub = (S.subjects || []).find(s => [s.name, ...(s.aliases || [])].some(a => e.title.toLowerCase().includes(a.toLowerCase()))); S.tasks.push({ id: E.uid(), uid: e.uid, type: /parcial|midterm/i.test(e.title) ? 'parcial' : 'examen', subject: sub?.name || null, title: e.title, date: e.date, time: e.allDay ? null : e.start }); added++; }
    save(); toast(`${r.events.length} eventos · ${added} exámenes`);
  } catch { toast('No se pudo leer el calendario'); }
}

// ───────── arranque ─────────
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
async function pendingNav() {
  try { const c = await caches.open('lifeos-nav'); const r = await c.match('/__nav'); if (!r) return; const { url, at } = await r.json(); await c.delete('/__nav');
    if (Date.now() - at < 5 * 60000) { const h = url.slice(url.indexOf('#')); if (h.startsWith('#/') && location.hash !== h) location.hash = h; } } catch { }
}
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.nav) { const h = e.data.nav.slice(e.data.nav.indexOf('#')); if (h.startsWith('#/')) location.hash = h; } });
migrate(); applyTheme(); draw(); pullState(); pendingNav();
setInterval(liveTick, 1000); setInterval(() => { if (!document.hidden && !document.activeElement?.matches('input,textarea')) pullState(); }, 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pullState(); pendingNav(); } });
// sin cobertura: lo que marques se guarda en el dispositivo y se sube solo al volver la conexión
window.addEventListener('online', () => { if (S) pushState(); pullState(); });

// La app se queda fija: sin zoom con pellizco
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => e.preventDefault(), { passive: false });
