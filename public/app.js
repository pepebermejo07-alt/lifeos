import * as E from './engine.js';
import { presetPepe, presetBlank } from './presets.js';

const LS = 'lifeos';
const qs = new URLSearchParams(location.search);
const DEBUG_NOW = qs.get('now'); // p. ej. ?now=2027-01-19T10:40 para probar
const T0 = Date.now();
const ED = () => S?.edition || 2027; const ED2 = (y = ED()) => String(y).slice(2);
let S = load();
let SERVER = { whoop: null, opensToday: 0, online: false };
let pulled = false; let viewDate = null; let expanded = null; let lastMinute = -1;

// ───────── identidad y almacenamiento ─────────
function uidGet() {
  if (qs.get('u')) localStorage.setItem(LS + ':uid', qs.get('u'));
  let id = localStorage.getItem(LS + ':uid');
  if (!id) { const a = new Uint8Array(16); crypto.getRandomValues(a); id = [...a].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 24); localStorage.setItem(LS + ':uid', id); }
  return id;
}
const UID = uidGet();
function load() { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }
let syncT = null;
function save(render = true) {
  S.updatedAt = Date.now();
  localStorage.setItem(LS, JSON.stringify(S));
  clearTimeout(syncT); syncT = setTimeout(pushState, 800);
  if (render) draw();
}
async function api(path, opts = {}) {
  const r = await fetch('/api/' + path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) throw new Error(await r.text());
  return r.headers.get('content-type')?.includes('json') ? r.json() : r.text();
}
async function pushState() { try { await api('state', { method: 'PUT', body: { u: UID, state: S } }); SERVER.online = true; } catch { SERVER.online = false; } }
async function pullState() {
  try {
    const r = await api('state?u=' + UID + '&date=' + now().date);
    SERVER = { ...SERVER, whoop: r.whoop, opensToday: r.opensToday || 0, online: true };
    if (r.state && (!S || (r.state.updatedAt || 0) > (S.updatedAt || 0))) { S = r.state; localStorage.setItem(LS, JSON.stringify(S)); }
    else if (S && (!r.state || (S.updatedAt || 0) > (r.state.updatedAt || 0))) pushState();
    applyWhoopWorkouts();
    draw();
  } catch { SERVER.online = false; }
  if (!pulled) { pulled = true; draw(); }
}

// ───────── tiempo ─────────
function realNow() {
  if (DEBUG_NOW) { const [d, t] = DEBUG_NOW.split('T'); const m = E.hm(t) + Math.floor((Date.now() - T0) / 60000); return { date: d, min: m, sec: Math.floor((Date.now() - T0) / 1000) % 60, dow: E.isoDow(d) }; }
  return E.localNow(S?.profile?.tz || 'Europe/Madrid');
}
const now = () => E.logicalNow(realNow());
const ctx = () => ({ whoop: SERVER.whoop, opens: SERVER.opensToday });
const plan = (d) => E.buildDay(S, d, ctx());

// ───────── utilidades UI ─────────
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fc = (f) => E.FACTIONS[f]?.color || '#8E8E93';
const I = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  week: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8.5" cy="14.5" r=".6" fill="currentColor"/><circle cx="12" cy="14.5" r=".6" fill="currentColor"/><circle cx="15.5" cy="14.5" r=".6" fill="currentColor"/></svg>',
  year: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 13.5a7.6 7.6 0 000-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 00-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 007 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 000 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 002.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 002.6-1.5l2.4 1 2-3.4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4.5" y="10.5" width="15" height="10.5" rx="3"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.6 3.9 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.3 0 5.6 3.1 4.4 6.6-1.7 4.8-9.2 9.4-9.2 9.4z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 22a2.5 2.5 0 002.4-2h-4.8A2.5 2.5 0 0012 22zm7-6V11a7 7 0 00-5.5-6.8V3.5a1.5 1.5 0 00-3 0v.7A7 7 0 005 11v5l-2 2v1h18v-1z"/></svg>',
  person: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c.8-4.5 4.3-7 8.5-7s7.7 2.5 8.5 7z"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 006.4 0l3.2-3.2a4.5 4.5 0 00-6.4-6.4L12 5.6"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3.2 3.2a4.5 4.5 0 006.4 6.4l1.2-1.2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 2h2v2h6V2h2v2h1.5A2.5 2.5 0 0121 6.5v12a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 18.5v-12A2.5 2.5 0 015.5 4H7zm-2 7v9.5c0 .3.2.5.5.5h13c.3 0 .5-.2.5-.5V9z"/></svg>',
  dumbbell: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 10h2V7h3v10H4v-3H2zm20 0h-2V7h-3v10h3v-3h2zM8 11h8v2H8z"/></svg>',
  shortcut: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 3l13 6.5L8 16zM3 9l4 2v9z" opacity=".9"/></svg>',
  data: '<svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 8.5c0 1.7 3.6 3 8 3s8-1.3 8-3V12c0 1.7-3.6 3-8 3s-8-1.3-8-3zm0 6c0 1.7 3.6 3 8 3s8-1.3 8-3V18c0 1.7-3.6 3-8 3s-8-1.3-8-3z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h2v2H4zm4 0h12v2H8zM4 11h2v2H4zm4 0h12v2H8zm-4 6h2v2H4zm4 0h12v2H8z"/></svg>',
};

function ring(pct, color, size, sw, track = true) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.min(1, pct / 100));
  return `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-opacity="${track ? .13 : 0}" stroke-width="${sw}"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset .8s"/>`;
}
function rings(by, size = 104) {
  const fs = Object.keys(E.FACTIONS).filter(f => by[f]?.total); let svg = ''; const sw = 6; let s = size;
  fs.forEach((f, i) => { const g = by[f]; const p = g.total ? g.done / g.total * 100 : 0; const inner = s - i * (sw + 4) * 2; if (inner > 20) svg += `<g transform="translate(${i * (sw + 4)} ${i * (sw + 4)})">${ring(p, fc(f), inner, sw)}</g>`; });
  return `<svg width="${size}" height="${size}">${svg}</svg>`;
}
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2200); }
function sheet(html) { closeSheet(); const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.onclick = closeSheet; const sh = document.createElement('div'); sh.className = 'sheet'; sh.innerHTML = `<div class="grab"></div>${html}`; document.body.append(bg, sh); return sh; }
function closeSheet() { document.querySelectorAll('.sheet,.sheet-bg').forEach(x => x.remove()); }
const route = () => (location.hash.replace(/^#\/?/, '') || 'hoy').split('?')[0];
const go = (r) => { location.hash = '#/' + r; };
const greet = (min) => min < 13 * 60 ? 'Buenos días' : min < 21 * 60 ? 'Buenas tardes' : 'Buenas noches';
const first = () => (S.profile.name || '').split(' ')[0];

// ───────── acciones sobre estado ─────────
function logDay(d) { S.log ??= {}; S.log[d] ??= { blocks: {} }; S.log[d].blocks ??= {}; return S.log[d]; }
function setStatus(d, id, status, extra = {}) {
  const L = logDay(d);
  if (!status) delete L.blocks[id]; else L.blocks[id] = { status, at: Date.now(), ...extra };
  const b = plan(d).blocks.find(x => x.id === id);
  if (b?.taskId && status === 'done') { const t = S.tasks.find(t => t.id === b.taskId); if (t && b.id.startsWith('due:')) t.done = true; }
}
function addExcuse(key, text, temp) {
  const n = now(); S.excuses ??= [];
  S.excuses.push({ key, text, at: E.isoOf(n.date, n.min), until: temp ? E.isoOf(n.date, n.min + (S.settings.lock.excuseMinutes || 90)) : null });
}
function applyWhoopWorkouts() { if (S && SERVER.whoop && E.applyWhoopWorkouts(S, SERVER.whoop)) save(false); }

// ───────── vistas ─────────
function tabbar(r) {
  const tabs = [['hoy', 'Hoy', I.today], ['semana', 'Semana', I.week], ['ano', `Mi ${ED()}`, I.year], ['parati', 'Para ti', I.spark], ['ajustes', 'Ajustes', I.gear]];
  return `<nav class="tabbar">${tabs.map(([k, l, i]) => `<button class="tab ${r === k ? 'on' : ''}" data-go="${k}">${i}<span>${l}</span></button>`).join('')}</nav>
  ${['hoy', 'semana'].includes(r) ? `<button class="fab" data-a="capture" aria-label="Capturar">${I.plus}</button>` : ''}`;
}
function header(eyebrow, title) {
  const ini = (S.profile.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return `<div class="head"><div><div class="eyebrow">${esc(eyebrow)}</div><h1 class="title">${esc(title)}</h1></div><button class="avatar" data-go="ajustes">${esc(ini)}</button></div>`;
}

function viewHoy() {
  const n = now(); const d = viewDate || n.date; const isToday = d === n.date;
  if (!E.isActive(S, d)) { const sd = E.startDate(S); return header(E.prettyDate(n.date), 'En pausa') + `<div class="glass card"><div style="font-size:17px;font-weight:500;margin-bottom:6px">Life OS empieza el ${E.prettyDate(sd)}</div><div class="sub">Hasta entonces no hay plan, ni avisos, ni bloqueos. Ese día te preguntaré cómo se presenta la semana y montaremos el plan contigo.</div></div>`; }
  const p = plan(d); const prog = E.dayProgress(p);
  const lock = isToday ? E.lockStatus(S, n, { ...ctx(), plan: p }) : { locked: false, reasons: [] };
  let h = header(E.prettyDate(d), isToday ? `${greet(n.min % 1440)}${first() ? ', ' + first() : ''}` : (d > n.date ? 'Plan' : 'Registro'));
  if (lock.locked) h += `<button class="banner" data-go="lock" style="width:100%;text-align:left">${I.lock.replace('<svg', '<svg width="22" height="22"')}<div class="grow"><b>Móvil bloqueado</b><br>${esc(lock.reasons[0].title)}${lock.reasons.length > 1 ? ` y ${lock.reasons.length - 1} más` : ''}</div><span>›</span></button>`;
  if (!isToday) h += `<div class="btns" style="margin:-4px 0 12px"><button class="btn sm" data-a="today">← Volver a hoy</button></div>`;
  // modo
  h += `<div class="chips">${Object.entries(E.MODES).map(([k, l]) => `<button class="chip ${p.mode === k ? 'on' : ''}" data-a="mode" data-v="${k}" data-d="${d}">${l}</button>`).join('')}
    <button class="chip ${p.party ? 'on' : ''}" data-a="party" data-d="${d}">${I.moon.replace('<svg', '<svg width="14" height="14"')} Salgo esta noche</button></div>`;
  if (isToday) h += `<div id="live">${liveCard(p, n)}</div>`;
  // anillos + whoop
  h += `<div class="glass card rings"><div class="ringstack">${rings(prog.by)}<div class="pct"><div><b id="pct">${prog.pct}%</b><span>${prog.done}/${prog.total}</span></div></div></div>
    <div class="legend">${Object.entries(E.FACTIONS).filter(([f]) => prog.by[f]?.total).map(([f, v]) => `<div class="l"><span class="dot" style="--c:${v.color}"></span>${v.name}<b>${prog.by[f].done}/${prog.by[f].total}</b></div>`).join('')}</div></div>`;
  h += whoopWidgets(p);
  if (p.notes.length) h += p.notes.map(x => `<div class="note">• ${esc(x)}</div>`).join('');
  // línea temporal
  h += `<div class="section">Plan del día <small>${E.MODES[p.mode]} · ${E.fmt(p.wake)}–${E.fmt(p.bed)}</small></div><div class="glass timeline">`;
  for (const b of p.blocks) h += itemRow(b, d, isToday ? n.min : (d < n.date ? 99999 : -1));
  h += `</div>`;
  const nd = E.addDays(d, 1);
  h += `<div class="btns" style="justify-content:center;margin-top:14px"><button class="btn sm" data-a="day" data-d="${E.addDays(d, -1)}">‹ Día anterior</button><button class="btn sm" data-a="day" data-d="${nd}">Día siguiente ›</button></div>`;
  return h;
}
function liveCard(p, n) {
  const { cur, next } = E.currentBlock(p, n.min);
  const secs = n.sec || 0;
  if (!cur) {
    const mins = next ? next.start - n.min : 0;
    return `<div class="glass live" style="--c:${next ? fc(next.faction) : '#8E8E93'}"><div class="kicker"><span class="dot"></span>Hueco libre</div>
      <h2>${next ? `Siguiente: ${esc(next.title)}` : 'Día completado'}</h2>
      ${next ? `<div class="count" id="count">${Math.floor(mins / 60) ? Math.floor(mins / 60) + ' h ' : ''}${mins % 60} min</div><div class="sub">a las ${E.fmt(next.start)}${next.detail ? ' · ' + esc(next.detail) : ''}</div>` : `<div class="sub">Mañana: ${E.fmt(p.nextWake)}</div>`}</div>`;
  }
  const total = (cur.end - cur.start) * 60; const left = Math.max(0, (cur.end - n.min) * 60 - secs);
  const pct = Math.min(100, 100 - left / total * 100);
  const mm = Math.floor(left / 60), ss = left % 60;
  const st = cur.status;
  return `<div class="glass live" style="--c:${fc(cur.faction)}">
    <div class="kicker"><span class="dot pulse"></span>Ahora · ${E.FACTIONS[cur.faction]?.name || ''}${cur.critical ? '<span class="tag">Crítico</span>' : ''}</div>
    <h2>${esc(cur.title)}</h2><div class="sub">${E.fmt(cur.start)}–${E.fmt(cur.end)}${cur.detail ? ' · ' + esc(cur.detail.split(' · ').slice(0, 2).join(' · ')) : ''}</div>
    <div class="bar"><i id="lbar" style="width:${pct}%"></i></div>
    <div class="row"><div class="count" id="count">${mm >= 60 ? Math.floor(mm / 60) + ':' + String(mm % 60).padStart(2, '0') : mm}:${String(ss).padStart(2, '0')}</div>
    <div class="btns right">${cur.checkable ? (E.isDoneLike(st) ? `<button class="btn tint" data-a="done" data-id="${cur.id}" data-d="${p.date}">Hecho ✓</button>` : `<button class="btn" data-a="excuse-block" data-id="${cur.id}" data-d="${p.date}">Justificar</button><button class="btn primary" data-a="done" data-id="${cur.id}" data-d="${p.date}">Hecho</button>`) : ''}${cur.url ? `<a class="btn" href="${esc(cur.url)}">Abrir</a>` : ''}</div></div>
    ${next ? `<div class="next"><span class="dot" style="--c:${fc(next.faction)}"></span>Después: <b style="color:#fff">${esc(next.title)}</b><span class="right">${E.fmt(next.start)}</span></div>` : ''}</div>`;
}
function whoopWidgets(p) {
  const w = SERVER.whoop;
  const rec = p.recovery || w?.recovery; const sl = p.sleep || w?.sleep;
  if (!w) return `<div class="widgets"><button class="glass widget" data-go="ajustes" style="text-align:left"><div class="k">${I.heart.replace('<svg', '<svg width="13" height="13"')} Whoop</div><div class="sub">Conecta Whoop para adaptar el día a tu recuperación</div></button>
    <div class="glass widget"><div class="k">${I.moon.replace('<svg', '<svg width="13" height="13"')} Dormir</div><div class="v">${E.fmt(p.bed)}</div><div class="sub">Despertar ${E.fmt(p.nextWake)}</div></div></div>`;
  const rc = rec?.score >= 67 ? 'var(--green)' : rec?.score >= 34 ? 'var(--yellow)' : 'var(--red)';
  return `<div class="widgets"><div class="glass widget"><div class="k" style="color:${rc}">${I.heart.replace('<svg', '<svg width="13" height="13"')} Recuperación</div><div class="v" style="color:${rc}">${rec?.score ?? '–'}<small>%</small></div><div class="sub">VFC ${rec?.hrv ?? '–'} ms · FC ${rec?.rhr ?? '–'}</div></div>
    <div class="glass widget"><div class="k">${I.moon.replace('<svg', '<svg width="13" height="13"')} Sueño</div><div class="v">${sl?.hours ? sl.hours.toFixed(1).replace('.', ',') : '–'}<small> h</small></div><div class="sub">Rendimiento ${sl?.performance ?? '–'} % · Esfuerzo ${w.strain ? w.strain.toFixed(1).replace('.', ',') : '–'}</div></div></div>`;
}
function itemRow(b, d, nowMin) {
  const st = b.status; const done = E.isDoneLike(st);
  const cls = ['item', b.end <= nowMin ? 'past' : '', b.start <= nowMin && b.end > nowMin ? 'now' : '', done ? 'done' : '', b.checkable ? '' : 'passive'].join(' ');
  const open = expanded === d + b.id;
  const items = (b.detail || '').split(' · ');
  return `<div class="${cls}" style="--c:${fc(b.faction)}" data-a="expand" data-id="${b.id}" data-d="${d}">
    <div class="t">${E.fmt(b.start)}<small>${b.end - b.start >= 10 ? E.fmt(b.end) : ''}</small></div><div class="stripe"></div>
    <div class="grow"><div class="name">${esc(b.title)}${b.critical && !done ? '<span class="tag">Crítico</span>' : ''}${st === 'excused' ? '<span class="tag y">Justificado</span>' : ''}${st === 'done' && logDay(d).blocks[b.id]?.source === 'whoop' ? '<span class="tag g">Whoop</span>' : ''}</div>${b.detail && !open ? `<div class="det ellipsis">${esc(b.detail)}</div>` : ''}</div>
    ${b.checkable ? `<button class="check ${done ? (st === 'excused' ? 'ex' : 'on') : ''}" data-a="done" data-id="${b.id}" data-d="${d}" aria-label="Marcar">${st === 'done' ? I.check : ''}</button>` : '<span></span>'}
    ${open ? `<div class="expand">${items.length > 2 ? `<ul>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(b.detail || '')}
      <div class="btns" style="margin-top:8px">${b.checkable && !done ? `<button class="btn sm" data-a="excuse-block" data-id="${b.id}" data-d="${d}">Justificar / saltar</button>` : ''}${b.url ? `<a class="btn sm" href="${esc(b.url)}">Abrir</a>` : ''}${b.projectId ? `<button class="btn sm" data-a="proj-log" data-id="${b.projectId}">Registrar avance</button>` : ''}</div></div>` : ''}
  </div>`;
}

function viewSemana() {
  const n = now(); const mon = E.mondayOf(n.date);
  const comp = E.weekCompliance(S, n.date, ctx());
  let h = header(`Semana ${E.weekKey(n.date).slice(-2)}`, 'Semana');
  h += `<div class="glass weekstrip">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = E.addDays(mon, i); const p = plan(d); const pr = E.dayProgress(p); const col = d > n.date ? '#48484a' : pr.pct >= 80 ? '#4ADE80' : pr.pct >= 50 ? '#F5A524' : '#FF6B6B';
    return `<button class="${d === n.date ? 'today' : ''}" data-a="day" data-d="${d}">${E.DOW_SHORT[i]}<svg width="30" height="30">${ring(d > n.date ? 0 : pr.pct, col, 30, 2.5)}</svg>${Number(d.slice(8))}</button>`; }).join('')}</div>`;
  h += `<div class="glass card"><div class="row" style="margin-bottom:10px"><b>Cumplimiento</b><span class="right muted">${comp.pct}% · ${comp.done}/${comp.total}</span></div>`;
  for (const [f, v] of Object.entries(E.FACTIONS)) { const g = comp.by[f]; if (!g?.total) continue; const pc = Math.round(g.done / g.total * 100);
    h += `<div style="margin:8px 0"><div class="row sub"><span>${v.name}</span><span class="right">${pc}%</span></div><div class="bar" style="--c:${v.color};margin-top:5px"><i style="width:${pc}%"></i></div></div>`; }
  h += `<div class="tiny" style="margin-top:8px">Desde el jueves, por debajo del ${S.settings.lock.weeklyMin}% se bloquea el móvil.</div></div>`;
  // entrenos
  const T = S.training; const cnt = { gym: 0, run: 0, abs: 0 };
  for (let d = mon; d <= n.date; d = E.addDays(d, 1)) for (const [id, v] of Object.entries(S.log?.[d]?.blocks || {})) if (v.status === 'done') { if (id.startsWith('gym') || id === 'comp:gym' || id === 'comp:home') cnt.gym++; else if (id.startsWith('run')) cnt.run++; else if (id.startsWith('abs') || id === 'comp:abs') cnt.abs++; }
  h += `<div class="glass card"><div class="kv"><div><b style="color:var(--f-fisico)">${cnt.gym}/${Object.keys(T.gymDays || {}).length}</b><span>Gym</span></div><div><b style="color:var(--f-fisico)">${cnt.run}/${(T.runDays || []).length}</b><span>Carreras · ${String(T.runKm).replace('.', ',')} km</span></div><div><b style="color:var(--f-fisico)">${cnt.abs}/${(T.absDays || []).length}</b><span>Core</span></div></div></div>`;
  const wk = [];
  for (let d = mon; d <= n.date; d = E.addDays(d, 1)) for (const [id, v] of Object.entries(S.log?.[d]?.blocks || {})) if (id.includes(':whoop:')) wk.push({ d, ...v });
  if (wk.length) h += `<div class="section">Entrenos registrados <small>Whoop</small></div><div class="glass list">${wk.map(w => `<div class="li"><span class="dot" style="--c:var(--f-fisico)"></span><div class="grow"><div>${esc((w.sport || 'Entreno').replace(/-/g, ' '))}</div><div class="sub">${E.prettyDate(w.d)}${w.startMin != null ? ' · ' + E.fmt(w.startMin) : ''}${w.extra ? ' · extra' : ' · marcado en el plan'}</div></div><div class="val" style="font-family:var(--round);font-weight:600">${w.strain != null ? Number(w.strain).toFixed(1).replace('.', ',') : ''}</div></div>`).join('')}</div>`;
  // exámenes y entregas
  const tasks = (S.tasks || []).filter(t => !t.done).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  h += `<div class="section">Universidad <button class="btn sm" data-a="capture">Añadir</button></div><div class="glass list">`;
  if (!tasks.length) h += `<div class="empty">Sin exámenes ni entregas. Al cierre del día te preguntaré.</div>`;
  for (const t of tasks) { const left = t.date ? E.diffDays(t.date, n.date) : null; const ex = ['examen', 'parcial'].includes(t.type);
    h += `<div class="li"><button class="check" data-a="task-toggle" data-id="${t.id}" style="--c:var(--f-profesional)"></button><div class="grow"><div>${esc(t.subject || t.title)} <span class="tag ${ex ? '' : 'b'}">${t.type}</span></div><div class="sub ellipsis">${esc(t.subject ? t.title : '')}${t.date ? ' · ' + E.prettyDate(t.date) : ''}${t.time ? ' · ' + t.time : ''}${ex ? ` · ${E.examSessions(S, t).length} sesiones de estudio` : ''}</div></div><div class="val" style="font-family:var(--round);font-weight:600;color:${left != null && left <= 3 ? 'var(--red)' : 'var(--label2)'}">${left == null ? '' : left === 0 ? 'Hoy' : left + ' d'}</div><button class="btn sm" data-a="task-del" data-id="${t.id}">✕</button></div>`; }
  h += `</div>`;
  const doneT = (S.tasks || []).filter(t => t.done).slice(-5);
  if (doneT.length) h += `<div class="tiny" style="padding:0 6px">Completadas recientes: ${doneT.map(t => esc(t.subject || t.title)).join(' · ')}</div>`;
  return h;
}

function viewYear() {
  const n = now(); const yearPct = Math.round(Math.max(0, E.diffDays(n.date, `${ED()}-01-01`)) / 365 * 100);
  let h = header(`Life OS ${ED2()} · ${Math.min(100, yearPct)}% del año`, `Mi ${ED()}`);
  h += `<div class="glass card"><div class="bar" style="--c:#fff"><i style="width:${yearPct}%"></i></div><div class="tiny" style="margin-top:8px">Dónde estoy, qué estoy construyendo y qué toca ahora.</div></div>`;
  // metas
  h += `<div class="section">Objetivos <button class="btn sm" data-a="goal-new">Nuevo</button></div>`;
  for (const [f, v] of Object.entries(E.FACTIONS)) {
    const gs = (S.goals || []).filter(g => g.faction === f && !g.private); if (!gs.length) continue;
    h += `<div class="sub" style="margin:12px 6px 6px;color:${v.color};font-weight:600">${v.name}</div><div class="glass list">`;
    for (const g of gs) { const pr = E.goalProgress(S, g, n.date);
      h += `<div class="goal" style="--c:${v.color}"><div class="top"><b>${esc(g.title)}</b><span>${String(pr.current).replace('.', ',')} / ${String(pr.target).replace('.', ',')} ${esc(g.unit || '')}</span></div><div class="bar"><i style="width:${pr.pct}%"></i></div>
        ${g.auto ? '' : `<div class="btns" style="margin-top:8px"><button class="btn sm" data-a="goal-inc" data-id="${g.id}" data-v="-1">−</button><button class="btn sm" data-a="goal-inc" data-id="${g.id}" data-v="1">+</button><button class="btn sm" data-a="goal-set" data-id="${g.id}">Fijar valor</button></div>`}</div>`; }
    h += `</div>`;
  }
  // hitos
  const ms = E.allMilestones(S).filter(m => !m.done).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 8);
  h += `<div class="section">Próximos hitos</div><div class="glass list">`;
  for (const m of ms) { const left = E.diffDays(m.due, n.date);
    h += `<div class="li" style="--c:${fc(m.faction)}"><button class="check" data-a="ms-toggle" data-id="${m.id}"></button><div class="grow"><div>${esc(m.title)}${m.important ? '<span class="tag">Importante</span>' : ''}</div><div class="sub">${esc(m.parent)} · ${E.prettyDate(m.due, { dow: false })}</div></div><button class="chip ${m.important ? 'on' : ''}" style="height:26px;font-size:12px" data-a="ms-imp" data-id="${m.id}">${m.important ? 'Bloquea' : 'No bloquea'}</button><div class="val" style="color:${left < 0 ? 'var(--red)' : left <= 7 ? 'var(--orange)' : 'var(--label2)'};font-family:var(--round);font-weight:600">${left < 0 ? 'Vencido' : left + ' d'}</div></div>`; }
  if (!ms.length) h += `<div class="empty">Sin hitos pendientes.</div>`;
  h += `</div><div class="tiny" style="padding:0 6px">Los hitos en «Bloquea» bloquean el móvil si se pasan de fecha. Toca para cambiarlo.</div>`;
  // proyectos
  const lv = [['activo', 'Activos'], ['desarrollo', 'En desarrollo'], ['vision', 'Visión futura']];
  h += `<div class="section">Proyectos <button class="btn sm" data-a="proj-new">Nuevo</button></div>`;
  for (const [k, l] of lv) {
    const ps = (S.projects || []).filter(p => p.level === k); if (!ps.length) continue;
    h += `<div class="sub" style="margin:12px 6px 6px;font-weight:600">${l}</div><div class="glass list">`;
    for (const p of ps) { const m = p.metric; const pc = m ? Math.min(100, Math.round((m.current || 0) / m.target * 100)) : null; const last = (p.log || []).at(-1);
      h += `<div class="proj" style="--c:${fc(p.faction)}"><div class="row"><span class="dot"></span><b class="grow">${esc(p.name)}</b>${p.cadence && k === 'activo' ? `<span class="badge">${p.cadence.days.map(x => E.DOW_SHORT[x - 1]).join(' ')} · ${p.cadence.minutes}′</span>` : ''}</div>
        ${p.next ? `<div class="sub" style="margin:4px 0 0 20px">Siguiente: ${esc(p.next)}</div>` : ''}
        ${m ? `<div style="margin:8px 0 0 20px"><div class="row tiny"><span>${esc(m.name)}</span><span class="right">${(m.current || 0).toLocaleString('es')} / ${m.target.toLocaleString('es')}</span></div><div class="bar" style="margin-top:4px"><i style="width:${pc}%"></i></div></div>` : ''}
        ${last ? `<div class="tiny" style="margin:6px 0 0 20px">Último registro ${E.prettyDate(last.date, { dow: false })}: ${esc(last.text)}</div>` : ''}
        <div class="btns" style="margin:8px 0 0 20px"><button class="btn sm" data-a="proj-log" data-id="${p.id}">Registrar</button><button class="btn sm" data-a="proj-level" data-id="${p.id}">${k === 'activo' ? 'Pausar' : 'Activar'}</button><button class="btn sm" data-a="proj-next" data-id="${p.id}">Siguiente paso</button></div></div>`; }
    h += `</div>`;
  }
  // finanzas
  const F = S.finance || {}; const etfWeeks = E.goalProgress(S, { auto: { type: 'count', prefix: 'fin:etf', from: `${ED()}-01-01` } }, n.date).current;
  h += `<div class="section">Finanzas</div><div class="glass card" style="--c:var(--f-personal)"><div class="row"><b>Colchón ${F.bank ? '· ' + esc(F.bank) : ''}</b><span class="right" style="font-family:var(--round);font-weight:600">${(F.cushion || 0).toLocaleString('es')} / ${(F.cushionTarget || 0).toLocaleString('es')} €</span></div>
    <div class="bar" style="margin:10px 0"><i style="width:${Math.min(100, (F.cushion || 0) / (F.cushionTarget || 1) * 100)}%"></i></div>
    <div class="sub">Aportación semanal ${F.weeklyETF || 0} € · ${etfWeeks} semanas cumplidas en ${ED()}${F.etfs?.length ? ' · ' + F.etfs.join(', ') : ''}${F.robo ? ' · ' + esc(F.robo) : ''}</div>
    <div class="btns" style="margin-top:10px"><button class="btn sm" data-a="fin-set">Actualizar saldo</button></div><div class="tiny" style="margin-top:8px">Solo registro y seguimiento: no es asesoramiento financiero.</div></div>`;
  // ediciones anteriores
  const arch = Object.entries(S.archive || {});
  if (arch.length) h += `<div class="section">Ediciones anteriores</div><div class="glass list">${arch.map(([y, a]) => { const gs = a.goals || []; const avg = gs.length ? Math.round(gs.reduce((t, g) => t + (g.final?.pct || 0), 0) / gs.length) : 0;
    return `<div class="li"><span class="badge">Life OS ${ED2(y)}</span><div class="grow"><div>${gs.filter(g => g.final?.pct >= 100).length}/${gs.length} objetivos cumplidos</div><div class="sub">${Object.keys(a.reviews || {}).length} balances semanales · media ${avg}%</div></div></div>`; }).join('')}</div>`;
  // ambiciones
  if (S.ambitions?.length) h += `<div class="section">Ambiciones</div><div class="glass list">${S.ambitions.map(a => `<div class="li"><span class="muted">✦</span><div class="grow">${esc(a)}</div></div>`).join('')}</div><div class="tiny" style="padding:0 6px">Una ambición marca la dirección; los proyectos son cómo llegas.</div>`;
  return h;
}

function viewParaTi() {
  const n = now(); const recs = E.recommendations(S, n.date, ctx());
  let h = header('Recomendaciones', 'Para ti');
  if (!recs.length) h += `<div class="glass card empty">Nada nuevo ahora. Vuelve tras unos días de registros.</div>`;
  for (const r of recs) h += `<div class="glass card" style="--c:${fc(r.faction)}"><div class="kicker sub" style="display:flex;gap:6px;align-items:center"><span class="dot"></span>${E.FACTIONS[r.faction]?.name || ''}</div><div style="font-size:17px;font-weight:600;margin:6px 0 4px">${esc(r.title)}</div><div class="sub">${esc(r.body)}</div>
    <div class="btns" style="margin-top:12px">${r.action.type !== 'none' ? `<button class="btn tint" data-a="rec-ok" data-id="${r.id}">Aceptar</button>` : ''}<button class="btn" data-a="rec-no" data-id="${r.id}">${r.action.type === 'none' ? 'Entendido' : 'Descartar'}</button></div></div>`;
  const apt = E.currentAptitude(S, n.date);
  h += `<div class="section">Aptitud del mes</div>`;
  if (apt) { const week = Math.min(apt.steps.length, Math.ceil(Number(n.date.slice(8)) / 7.75));
    h += `<div class="glass card" style="--c:var(--f-aptitud)"><div class="row"><b style="font-size:18px">${esc(apt.title)}</b>${apt.completed ? '<span class="tag g right">Dominada</span>' : `<button class="btn sm tint right" data-a="apt-done">Marcar dominada</button>`}</div>
      <ul class="steps">${apt.steps.map((s, i) => `<li class="${i + 1 === week ? 'cur' : i + 1 < week ? 'past' : ''}"><span class="n">${i + 1}</span>${esc(s)}</li>`).join('')}</ul></div>`;
  } else h += `<div class="glass card"><div class="sub">Sin aptitud este mes.</div><div class="btns" style="margin-top:10px">${E.APTITUDE_BANK.slice(0, 4).map((a, i) => `<button class="btn sm" data-a="apt-pick" data-i="${i}">${esc(a.title)}</button>`).join('')}</div></div>`;
  h += `<div class="section">Rutinas</div><div class="glass list">`;
  for (const [k, r] of Object.entries(E.ROUTINES)) h += `<div class="li" style="--c:var(--f-fisico);flex-wrap:wrap"><div class="ico">${I.dumbbell}</div><div class="grow"><div>${esc(r.name)}</div><div class="sub">${esc(r.items.join(' · '))}</div></div><button class="btn sm" data-a="routine-add" data-k="${k}">Hoy</button></div>`;
  for (const [k, items] of Object.entries(E.GYM_SPLITS)) h += `<div class="li" style="--c:#636366"><div class="ico">${I.dumbbell}</div><div class="grow"><div>Gym · ${esc(k)}</div><div class="sub">${esc(items.join(' · '))}</div></div></div>`;
  h += `</div>`;
  return h;
}

function li(icon, color, label, control) { return `<div class="li" style="--c:${color}"><div class="ico">${icon}</div><div class="grow">${label}</div>${control}</div>`; }
const bindInput = (path, type = 'text', extra = '') => { const v = path.split('.').reduce((o, k) => o?.[k], S); return type === 'checkbox' ? `<input class="toggle" type="checkbox" data-bind="${path}" ${v ? 'checked' : ''} ${extra}>` : `<input type="${type}" data-bind="${path}" value="${esc(v ?? '')}" ${extra}>`; };
function viewAjustes() {
  const base = location.origin;
  let h = header('Configuración', 'Ajustes');
  h += `<div class="glass list">${li(I.person, '#636366', 'Nombre', bindInput('profile.name'))}
    ${li(I.bolt, '#FF9F0A', 'Tono', `<select data-bind="profile.tone">${[['exigente', 'Coach exigente'], ['mentor', 'Mentor'], ['amable', 'Amable']].map(([k, l]) => `<option value="${k}" ${S.profile.tone === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    ${li(I.today, '#FF375F', 'Despertar objetivo', bindInput('profile.wake.target', 'time'))}
    ${li(I.today, '#FF375F', 'Rampa: empezar a las', bindInput('profile.wake.startTime', 'time'))}
    ${li(I.cal, '#FF375F', 'Rampa: desde', bindInput('profile.wake.startDate', 'date'))}
    ${li(I.cal, '#FF375F', 'Rampa: llegar el', bindInput('profile.wake.reachBy', 'date'))}
    ${li(I.moon, '#5E5CE6', 'Horas de sueño', bindInput('profile.sleepHours', 'number', 'step="0.25" min="5" max="10"'))}
    ${li(I.moon, '#5E5CE6', 'Despertar fin de semana', bindInput('profile.weekendWake', 'time'))}
    ${li(I.link, '#0A84FF', 'Trayecto a la uni (min)', bindInput('profile.commuteMin', 'number'))}
    ${li(I.link, '#0A84FF', 'Enlace de tráfico (Waze/Maps)', bindInput('profile.trafficUrl', 'url'))}</div>`;
  // notificaciones
  h += `<div class="section">Notificaciones</div><div class="glass list">
    ${li(I.bell, '#FF453A', 'Avisos en este iPhone', `<button class="btn sm tint" style="--c:var(--red)" data-a="push">Activar</button>`)}
    <div class="li"><div class="grow"><div class="seg">${['constante', 'moderada', 'clave'].map(k => `<button class="${S.settings.notify.intensity === k ? 'on' : ''}" data-a="intensity" data-v="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div></div>
    ${li(I.bell, '#FF453A', 'Recordatorio si no marcas (min)', bindInput('settings.notify.reminderAfter', 'number'))}</div>
    <div class="tiny" style="padding:0 6px">En iPhone los avisos solo funcionan con la app añadida a la pantalla de inicio (Safari → Compartir → Añadir a pantalla de inicio).</div>`;
  // bloqueo
  const L = S.settings.lock;
  h += `<div class="section">Bloqueo</div><div class="glass list">
    ${li(I.lock, '#FF453A', 'Bloqueo activado', bindInput('settings.lock.enabled', 'checkbox'))}
    ${li(I.cal, '#FF453A', 'Activo desde', bindInput('settings.lock.from', 'date'))}
    ${li(I.lock, '#FF453A', 'Si fallo un bloque crítico', bindInput('settings.lock.weekdayCritical', 'checkbox'))}
    ${li(I.lock, '#FF453A', 'Si se vence un hito importante', bindInput('settings.lock.milestones', 'checkbox'))}
    ${li(I.lock, '#FF453A', 'Margen tras el bloque (min)', bindInput('settings.lock.graceMin', 'number'))}
    ${li(I.lock, '#FF453A', 'Mínimo semanal (%)', bindInput('settings.lock.weeklyMin', 'number'))}
    ${li(I.lock, '#FF453A', 'Límite de aperturas al día', bindInput('settings.lock.opensLimit', 'number'))}
    ${li(I.lock, '#FF453A', 'Balance del domingo a las', bindInput('settings.lock.sundayAt', 'time'))}
    ${li(I.lock, '#FF453A', 'Una excusa desbloquea (min)', bindInput('settings.lock.excuseMinutes', 'number'))}</div>`;
  // atajos
  const lockUrl = `${base}/api/lock?u=${UID}&app=`;
  h += `<div class="section">Atajos de iOS</div><div class="glass card"><div class="sub" style="margin-bottom:8px">Así el iPhone te manda a Life OS cuando abres una app y estás bloqueado.</div>
    <ol class="sub" style="padding-left:18px;line-height:1.55;margin:0">
      <li>Atajos → <b>Automatización</b> → <b>+</b> → <b>App</b>.</li>
      <li>Elige las apps a bloquear (Instagram, TikTok, X, YouTube… o todas menos Teléfono, Mensajes y Mapas). Marca <b>Se abre</b> y <b>Ejecutar inmediatamente</b>.</li>
      <li>Acción <b>Obtener contenido de URL</b> con la URL de abajo (añade el nombre de la app al final).</li>
      <li>Acción <b>Si</b>: <i>Contenido de URL</i> <b>contiene</b> <code>LOCKED</code> → <b>Abrir URL</b>: la de desbloqueo.</li></ol>
    <label class="lab">URL de comprobación</label><div class="row"><input class="field" readonly value="${esc(lockUrl)}Instagram"><button class="btn sm" data-a="copy" data-v="${esc(lockUrl)}Instagram">Copiar</button></div>
    <label class="lab">URL de desbloqueo</label><div class="row"><input class="field" readonly value="${esc(base)}/?u=${UID}#/lock"><button class="btn sm" data-a="copy" data-v="${esc(base)}/?u=${UID}#/lock">Copiar</button></div></div>`;
  // Siri, CarPlay y pantalla de inicio
  const vu = `${base}/api/voice?u=${UID}&cmd=`;
  h += `<div class="section">Siri, CarPlay y pantalla de inicio</div><div class="glass card"><div class="sub" style="margin-bottom:8px">Tres atajos que funcionan con «Oye Siri» en el coche (CarPlay), en el Apple Watch y como botón. Créalos en la app Atajos → <b>+</b>. El nombre del atajo es lo que le dices a Siri.</div>
    <b>1 · «Qué me toca»</b><ol class="sub" style="padding-left:18px;line-height:1.5;margin:4px 0 10px"><li><b>Obtener contenido de URL</b> con la URL de abajo.</li><li><b>Mostrar resultado</b> (Siri lo lee en voz alta).</li></ol>
    <div class="row"><input class="field" readonly value="${esc(vu)}now"><button class="btn sm" data-a="copy" data-v="${esc(vu)}now">Copiar</button></div>
    <b style="display:block;margin-top:14px">2 · «Hecho en Life OS»</b><ol class="sub" style="padding-left:18px;line-height:1.5;margin:4px 0 10px"><li><b>Obtener contenido de URL</b> con esta URL.</li><li><b>Mostrar resultado</b>.</li></ol>
    <div class="row"><input class="field" readonly value="${esc(vu)}done"><button class="btn sm" data-a="copy" data-v="${esc(vu)}done">Copiar</button></div>
    <b style="display:block;margin-top:14px">3 · «Apunta en Life OS»</b><ol class="sub" style="padding-left:18px;line-height:1.5;margin:4px 0 10px"><li><b>Solicitar entrada</b> → Texto, pregunta: «¿Qué apunto?».</li><li><b>Codificar URL</b> → <i>Entrada proporcionada</i>.</li><li><b>Texto</b>: pega la URL de abajo y al final inserta la variable <i>Texto codificado</i>.</li><li><b>Obtener contenido de URL</b> → <i>Texto</i>.</li><li><b>Mostrar resultado</b>.</li></ol>
    <div class="row"><input class="field" readonly value="${esc(vu)}add&text="><button class="btn sm" data-a="copy" data-v="${esc(vu)}add&text=">Copiar</button></div>
    <div class="sub" style="margin-top:12px"><b>Botón en la pantalla de inicio:</b> mantén pulsado el fondo → <b>Editar → Añadir widget → Atajos</b> y elige estos tres. Un toque y te responde.</div></div>`;
  // conexiones
  h += `<div class="section">Conexiones</div><div class="glass list">
    ${li(I.heart, '#30D158', `Whoop<div class="sub">${SERVER.whoop ? 'Conectado · ' + (SERVER.whoop.updatedAt ? new Date(SERVER.whoop.updatedAt).toLocaleString('es') : '') : 'Recuperación, sueño y entrenos'}</div>`, `<a class="btn sm" href="/api/whoop/login?u=${UID}">${SERVER.whoop ? 'Reconectar' : 'Conectar'}</a>`)}
    ${li(I.cal, '#FF453A', 'Calendario (enlace .ics)', bindInput('calendar.icsUrl', 'url', 'placeholder="webcal://…"'))}
    <div class="li"><div class="grow sub">${(S.calendar?.events || []).length} eventos importados. Los que digan «examen» o «parcial» se convierten en exámenes con plan de estudio.</div><button class="btn sm" data-a="ics">Importar</button></div></div>`;
  // horario
  h += `<div class="section">Horario <button class="btn sm" data-a="rec-new">Añadir bloque</button></div><div class="glass list">`;
  for (const t of S.schedule?.terms || []) h += `<div class="li"><div class="ico" style="--c:var(--f-profesional)">${I.cal}</div><div class="grow"><div>${esc(t.name)}</div><div class="sub">${E.prettyDate(t.from, { dow: false })} – ${E.prettyDate(t.to, { dow: false })} · ${t.blocks.length} clases/semana</div></div></div>`;
  for (const r of S.recurring || []) h += `<div class="li"><div class="ico" style="--c:${fc(r.faction)}">${I.list}</div><div class="grow"><div>${esc(r.title)}${r.critical ? '<span class="tag">Crítico</span>' : ''}</div><div class="sub">${r.days.map(d => E.DOW_SHORT[d - 1]).join(' ')} · ${r.start}–${r.end}${r.commuteMin ? ` · ${r.commuteMin}′ de trayecto` : ''}</div></div><button class="btn sm" data-a="rec-del" data-id="${r.id}">✕</button></div>`;
  h += `</div><div class="tiny" style="padding:0 6px">Añade aquí las clases particulares cuando sepas los días.</div>`;
  // entreno
  const T = S.training;
  h += `<div class="section">Entreno</div><div class="glass list">`;
  for (let d = 1; d <= 7; d++) h += `<div class="li"><div class="grow">${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][d - 1]}</div>
    <select data-a="gymday" data-d="${d}"><option value="">—</option>${Object.keys(E.GYM_SPLITS).map(k => `<option ${T.gymDays?.[d] === k ? 'selected' : ''}>${k}</option>`).join('')}<option value="__run" ${T.runDays?.includes(d) ? 'selected' : ''}>Correr</option></select>
    <button class="chip ${T.absDays?.includes(d) ? 'on' : ''}" data-a="absday" data-d="${d}">Core</button></div>`;
  h += `${li(I.dumbbell, '#FF375F', 'Distancia de carrera (km)', bindInput('training.runKm', 'number', 'step="0.25"'))}${li(I.dumbbell, '#FF375F', 'Duración gym (min)', bindInput('training.gymMin', 'number'))}</div>`;
  // hábitos
  h += `<div class="section">Hábitos <button class="btn sm" data-a="habit-new">Añadir</button></div><div class="glass list">`;
  for (const x of S.habits || []) h += `<div class="li"><span class="dot" style="--c:${fc(x.faction)}"></span><div class="grow"><div>${esc(x.title)}${x.private ? ' <span class="tag b">Privado</span>' : ''}</div><div class="sub">${x.check ? 'Comprobación en el cierre del día' : `${x.minutes || 15} min${x.when === 'night' ? ' · antes de dormir' : ''}`}${x.critical ? ' · crítico' : ''}</div></div><button class="btn sm" data-a="habit-del" data-id="${x.id}">✕</button></div>`;
  h += `</div>`;
  // datos
  h += `<div class="section">Datos</div><div class="glass list">
    ${li(I.data, '#8E8E93', `Tu ID<div class="sub" style="font-family:ui-monospace,monospace">${UID}</div>`, `<button class="btn sm" data-a="copy" data-v="${UID}">Copiar</button>`)}
    ${li(I.link, '#8E8E93', 'Vincular otro dispositivo', `<button class="btn sm" data-a="link">Usar un ID</button>`)}
    ${li(I.data, '#8E8E93', `Sincronización<div class="sub">${SERVER.online ? 'Conectado al servidor' : 'Sin servidor (solo este dispositivo)'}</div>`, '')}
    ${li(I.data, '#8E8E93', 'Exportar copia (JSON)', `<button class="btn sm" data-a="export">Exportar</button>`)}
    ${li(I.data, '#8E8E93', 'Importar copia', `<button class="btn sm" data-a="import">Importar</button>`)}
    ${li(I.data, '#FF453A', 'Empezar de cero', `<button class="btn sm danger" data-a="reset">Reiniciar</button>`)}
    ${li(I.spark, '#BF5AF2', `Nueva edición<div class="sub">Cierra Life OS ${ED2()} y empieza Life OS ${ED2(ED() + 1)} con tus datos</div>`, `<button class="btn sm" data-a="edition">Empezar ${ED2(ED() + 1)}</button>`)}</div>
    <div class="tiny" style="text-align:center;margin-top:16px">Life OS ${ED2()} · tuyo, en tu servidor</div>`;
  return h;
}

function viewLock() {
  const n = now(); const st = E.lockStatus(S, n, ctx()); const rn = realNow();
  let h = `<div class="lockscreen"><div class="lockicon" style="${st.locked ? '' : 'color:var(--green)'}">${I.lock}</div>
    <div class="clock">${E.fmt(rn.min)}</div><div style="text-align:center;font-size:17px;font-weight:600;margin-bottom:24px">${st.locked ? 'Bloqueado hasta que cumplas' : 'Desbloqueado'}</div>`;
  if (!st.locked) h += `<div class="glass card" style="text-align:center"><div style="font-size:17px">Todo en orden. Ya puedes volver a la app.</div><div class="btns" style="justify-content:center;margin-top:14px"><button class="btn primary" data-go="hoy">Ir a Hoy</button></div></div>`;
  for (const r of st.reasons) {
    h += `<div class="glass reason"><div style="font-weight:600">${esc(r.title)}</div>${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ''}<div class="btns" style="margin-top:10px">`;
    if (r.blockId) h += `<button class="btn primary sm" data-a="done" data-id="${r.blockId}" data-d="${n.date}">Ya lo he hecho</button>`;
    if (r.msId) h += `<button class="btn primary sm" data-a="ms-toggle" data-id="${r.msId}">Hito cumplido</button>`;
    if (r.action) h += `<a class="btn primary sm" href="${r.action}">Hacerlo ahora</a>`;
    if (r.excusable) h += `<button class="btn sm" data-a="excuse" data-k="${esc(r.key)}" data-temp="${r.temp ? 1 : 0}" data-ms="${r.msId || ''}" data-block="${r.blockId || ''}">Justificar</button>`;
    h += `</div></div>`;
  }
  h += `<div class="tiny" style="text-align:center;margin-top:auto;padding-top:20px">Las excusas quedan registradas y aparecen en el balance del domingo.</div></div>`;
  return h;
}

function viewReview() {
  const n = now(); const wk = E.weekKey(n.date); const done = S.reviews?.[wk]?.done;
  const comp = E.weekCompliance(S, E.addDays(n.date, 1), ctx());
  const exc = (S.excuses || []).filter(e => e.at >= E.mondayOf(n.date));
  let h = header(`Semana ${wk.slice(-2)}`, 'Balance semanal');
  if (done) h += `<div class="glass card" style="text-align:center"><div style="font-size:40px">✓</div><div>Balance hecho. Móvil desbloqueado.</div><div class="btns" style="justify-content:center;margin-top:12px"><button class="btn" data-go="hoy">Volver</button></div></div>`;
  h += `<div class="glass card"><div class="row"><b>Cumplimiento</b><span class="right" style="font-family:var(--round);font-size:22px;font-weight:600">${comp.pct}%</span></div>
    ${Object.entries(E.FACTIONS).filter(([f]) => comp.by[f]?.total).map(([f, v]) => { const pc = Math.round(comp.by[f].done / comp.by[f].total * 100); return `<div style="margin:8px 0"><div class="row sub"><span>${v.name}</span><span class="right">${pc}%</span></div><div class="bar" style="--c:${v.color};margin-top:4px"><i style="width:${pc}%"></i></div></div>`; }).join('')}</div>`;
  if (exc.length) h += `<div class="glass card"><b>Excusas de la semana (${exc.length})</b>${exc.map(e => `<div class="sub" style="margin-top:6px">• ${esc(e.text)}</div>`).join('')}</div>`;
  h += `<div class="glass card"><form id="review">
    <label class="lab">Nota de la semana (1-10)</label><input class="field" name="score" type="number" min="1" max="10" required>
    <label class="lab">Mayor victoria</label><input class="field" name="win" required>
    <label class="lab">Qué ha fallado y por qué</label><textarea class="field" name="fail" required></textarea>
    <label class="lab">Foco número 1 de la próxima semana</label><input class="field" name="focus" required>
    <label class="lab">Saldo del colchón (€)</label><input class="field" name="cushion" type="number" value="${S.finance?.cushion || ''}">
    <label class="lab">Libros terminados esta semana</label><input class="field" name="books" type="number" value="0" min="0">
    <label class="lab">Cintura (cm, opcional)</label><input class="field" name="waist" type="number" step="0.5">
    <div style="margin-top:18px"><button class="btn primary block" type="submit">Guardar y desbloquear</button></div></form></div>`;
  return h;
}

function viewClose() {
  const n = now(); const d = n.date; const p = plan(d);
  const pending = p.blocks.filter(b => b.checkable && !E.isDoneLike(b.status) && b.start <= n.min && b.kind !== 'close');
  const checks = (S.habits || []).filter(h => h.check);
  let h = header(E.prettyDate(d), 'Cierre del día');
  h += `<div class="section">Pendiente de marcar</div><div class="glass timeline">${pending.length ? pending.map(b => itemRow(b, d, n.min)).join('') : '<div class="empty">Todo marcado. Bien.</div>'}</div>`;
  h += `<div class="section">Comprobaciones</div><div class="glass list">${checks.map(c => { const on = logDay(d).blocks['check:' + c.id]?.status === 'done';
    return `<div class="li"><span class="dot" style="--c:${fc(c.faction)}"></span><div class="grow">${esc(c.title)}${c.private ? ' <span class="tag b">Privado</span>' : ''}</div><button class="check ${on ? 'on' : ''}" style="--c:${fc(c.faction)}" data-a="check" data-id="${c.id}">${on ? I.check : ''}</button></div>`; }).join('')}</div>`;
  h += `<div class="section">Universidad</div><div class="glass card"><div class="sub" style="margin-bottom:8px">¿Tareas, entregas o exámenes nuevos? Una por línea: «examen macro 12 mayo», «entrega marketing viernes», «tarea conta mañana».</div>
    <textarea class="field" id="closecap" placeholder="examen macro 12 mayo a las 10:00"></textarea><div class="preview" id="closeprev"></div></div>`;
  const tp = plan(E.addDays(d, 1));
  h += `<div class="section">Mañana</div><div class="glass card"><div class="row"><b>Despertar ${E.fmt(tp.wake)}</b><span class="right sub">${E.MODES[tp.mode]}</span></div><div class="sub" style="margin-top:6px">${tp.blocks.filter(b => b.critical).map(b => esc(b.title)).join(' · ')}</div></div>`;
  h += `<div class="btns" style="margin-top:14px"><button class="btn ${p.party ? 'tint' : ''}" data-a="party" data-d="${d}">${p.party ? 'Salgo esta noche ✓' : 'Salgo esta noche'}</button></div>`;
  h += `<div style="margin-top:14px"><button class="btn primary block" data-a="close-done">Cerrar el día</button></div>`;
  return h;
}

function viewOnboarding() {
  return `<div class="onb"><div class="logo">Life OS <span>${ED2(new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0))}</span></div><p class="muted" style="font-size:17px;line-height:1.45">Tu día minuto a minuto, cinco facciones y un coach que no negocia.</p>
    <div style="margin-top:28px;display:grid;gap:10px"><button class="btn primary block" data-a="onb-pepe">Soy Pepe · cargar mi configuración</button><button class="btn block" data-a="onb-new">Crear el mío desde cero</button></div>
    <form id="onb" style="display:none;margin-top:10px">
      <label class="lab">Tu nombre</label><input class="field" name="name" required>
      <label class="lab">¿A qué hora te despiertas ahora?</label><input class="field" name="wakeNow" type="time" value="09:00">
      <label class="lab">¿A qué hora quieres despertarte?</label><input class="field" name="wakeTarget" type="time" value="07:30">
      <label class="lab">Tono</label><select class="field" name="tone"><option value="exigente">Coach exigente</option><option value="mentor">Mentor</option><option value="amable">Amable</option></select>
      <div style="margin-top:18px"><button class="btn primary block">Empezar</button></div>
      <div class="tiny" style="margin-top:10px">Luego añade tu horario, metas y proyectos en Ajustes y Mi año.</div></form></div>`;
}

// ───────── dibujo ─────────
function draw() {
  const r = route(); const app = $('#app');
  if (!S && qs.get('u') && !pulled) { app.innerHTML = '<div class="empty" style="padding-top:40vh">Cargando…</div>'; return; }
  if (!S || !S.onboarded) { app.innerHTML = viewOnboarding(); return; }
  const v = { hoy: viewHoy, semana: viewSemana, '2027': viewYear, ano: viewYear, parati: viewParaTi, ajustes: viewAjustes, lock: viewLock, review: viewReview, close: viewClose }[r] || viewHoy;
  const scroll = window.scrollY;
  app.innerHTML = v() + (['lock'].includes(r) ? '' : tabbar(r));
  app.className = r === 'lock' ? '' : 'app';
  window.scrollTo(0, scroll);
  if (r === 'close') { const ta = $('#closecap'); ta.oninput = () => { $('#closeprev').innerHTML = ta.value.split('\n').filter(Boolean).map(l => capChip(E.parseCapture(l, S, now().date))).join(''); }; }
}
function capChip(x) {
  if (x.kind === 'task') return `<span class="chip on" style="height:auto;padding:6px 10px;white-space:normal">${esc(x.type)} · ${esc(x.subject || '¿asignatura?')} · ${x.date ? E.prettyDate(x.date, { dow: false }) : '¿fecha?'}${x.time ? ' ' + x.time : ''}</span>`;
  if (x.kind === 'projectLog') return `<span class="chip on">Avance · ${esc(S.projects.find(p => p.id === x.projectId)?.name)}${x.value ? ' · ' + x.value : ''}</span>`;
  if (x.kind === 'goal') return `<span class="chip on">Objetivo nuevo · ${esc(x.title)}</span>`;
  return `<span class="chip on">${esc(x.kind)}</span>`;
}
function applyCapture(x) { return E.applyCapture(S, x, now().date).replace(/\.$/, '').split('. ')[0]; }
function liveTick() {
  if (!S?.onboarded) return;
  const n = now();
  if (n.min !== lastMinute) { lastMinute = n.min; if (['hoy', 'lock'].includes(route()) && !document.querySelector('.sheet') && !document.activeElement?.matches('input,textarea,select')) draw(); return; }
  if (route() === 'hoy' && !viewDate) { const el = $('#live'); if (el) el.innerHTML = liveCard(plan(n.date), n); }
}

// ───────── eventos ─────────
document.addEventListener('click', async (ev) => {
  const g = ev.target.closest('[data-go]'); if (g) { viewDate = null; go(g.dataset.go); return; }
  const a = ev.target.closest('[data-a]'); if (!a) return;
  const { a: act, id, d, v } = a.dataset;
  if (act !== 'expand') ev.stopPropagation();
  switch (act) {
    case 'expand': expanded = expanded === d + id ? null : d + id; draw(); break;
    case 'done': { const cur = logDay(d).blocks[id]?.status; setStatus(d, id, cur === 'done' ? null : 'done'); if (id === 'close' && cur !== 'done') toast('Día cerrado'); save(); if (cur !== 'done') navigator.vibrate?.(15); break; }
    case 'excuse-block': excuseSheet({ key: `block:${d}:${id}`, blockId: id, date: d, temp: false }); break;
    case 'excuse': excuseSheet({ key: a.dataset.k, temp: a.dataset.temp === '1', msId: a.dataset.ms, blockId: a.dataset.block, date: now().date }); break;
    case 'mode': S.overrides ??= {}; if (S.overrides[d]?.mode === v) delete S.overrides[d]; else S.overrides[d] = { mode: v }; save(); break;
    case 'party': { const L = logDay(d); L.party = !L.party; save(); toast(L.party ? 'Mañana: modo post-fiesta' : 'Noche fuera cancelada'); break; }
    case 'day': viewDate = d === now().date ? null : d; if (route() !== 'hoy') go('hoy'); else draw(); window.scrollTo(0, 0); break;
    case 'today': viewDate = null; draw(); break;
    case 'capture': captureSheet(); break;
    case 'task-toggle': { const t = S.tasks.find(t => t.id === id); t.done = !t.done; save(); break; }
    case 'task-del': S.tasks = S.tasks.filter(t => t.id !== id); save(); break;
    case 'ms-toggle': { for (const c of [...S.projects, ...S.goals]) for (const m of c.milestones || []) if (m.id === id) { m.done = !m.done; m.doneAt = now().date; } save(); toast('Hito actualizado'); break; }
    case 'ms-imp': { for (const c of [...S.projects, ...S.goals]) for (const m of c.milestones || []) if (m.id === id) m.important = !m.important; save(); break; }
    case 'goal-inc': { const g = S.goals.find(g => g.id === id); g.current = Math.max(0, (g.current || 0) + Number(v)); save(); break; }
    case 'goal-set': { const g = S.goals.find(g => g.id === id); const x = prompt(`${g.title} (${g.unit || ''})`, g.current ?? 0); if (x != null) { g.current = Number(String(x).replace(',', '.')) || 0; save(); } break; }
    case 'goal-new': goalSheet(); break;
    case 'proj-log': projLogSheet(id); break;
    case 'proj-level': { const p = S.projects.find(p => p.id === id); p.level = p.level === 'activo' ? 'desarrollo' : 'activo'; if (p.level === 'activo' && !p.cadence) p.cadence = { days: [6], minutes: 30, title: p.name }; save(); break; }
    case 'proj-next': { const p = S.projects.find(p => p.id === id); const x = prompt('Siguiente paso', p.next || ''); if (x != null) { p.next = x; save(); } break; }
    case 'proj-new': projNewSheet(); break;
    case 'fin-set': { const x = prompt('Saldo actual del colchón (€)', S.finance.cushion || 0); if (x != null) { S.finance.cushion = Number(String(x).replace(',', '.')) || 0; save(); } break; }
    case 'rec-ok': acceptRec(id); break;
    case 'rec-no': S.dismissedRecs.push(id); save(); break;
    case 'apt-done': { const m = now().date.slice(0, 7); S.aptitude.months[m].completed = true; save(); toast('Aptitud dominada'); break; }
    case 'apt-pick': { const m = now().date.slice(0, 7); S.aptitude.months[m] = structuredClone(E.APTITUDE_BANK[Number(a.dataset.i)]); save(); break; }
    case 'routine-add': { const r = E.ROUTINES[a.dataset.k]; addBlockToday({ id: 'extra:' + a.dataset.k, kind: 'workout', title: r.name, detail: r.items.join(' · '), faction: 'fisico', minutes: 20 }); break; }
    case 'intensity': S.settings.notify.intensity = v; save(); break;
    case 'gymday': break;
    case 'absday': { const n = Number(d); const ad = S.training.absDays; S.training.absDays = ad.includes(n) ? ad.filter(x => x !== n) : [...ad, n].sort(); save(); break; }
    case 'push': enablePush(); break;
    case 'ics': importIcs(); break;
    case 'copy': navigator.clipboard?.writeText(v); toast('Copiado'); break;
    case 'link': { const x = prompt('Pega el ID del otro dispositivo'); if (x && /^[a-z0-9]{16,64}$/.test(x.trim())) { localStorage.setItem(LS + ':uid', x.trim()); localStorage.removeItem(LS); location.href = '/?u=' + x.trim(); } break; }
    case 'export': { const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = `lifeos-${now().date}.json`; l.click(); break; }
    case 'import': { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json'; inp.onchange = async () => { S = JSON.parse(await inp.files[0].text()); save(); toast('Copia importada'); }; inp.click(); break; }
    case 'reset': if (confirm('¿Borrar todo y empezar de cero en este dispositivo?')) { localStorage.removeItem(LS); S = null; draw(); } break;
    case 'edition': editionSheet(); break;
    case 'rec-new': recurringSheet(); break;
    case 'rec-del': S.recurring = S.recurring.filter(r => r.id !== id); save(); break;
    case 'habit-new': habitSheet(); break;
    case 'habit-del': S.habits = S.habits.filter(x => x.id !== id); save(); break;
    case 'check': { const k = 'check:' + id; const on = logDay(now().date).blocks[k]?.status === 'done'; setStatus(now().date, k, on ? null : 'done'); save(); break; }
    case 'close-done': {
      const ta = $('#closecap'); const msgs = ta.value.split('\n').filter(Boolean).map(l => applyCapture(E.parseCapture(l, S, now().date)));
      setStatus(now().date, 'close', 'done'); save(false); toast(msgs.length ? `${msgs.length} anotado(s) · día cerrado` : 'Día cerrado'); go('hoy'); break;
    }
    case 'onb-pepe': S = presetPepe(); save(false); go('hoy'); draw(); pushState(); break;
    case 'onb-new': $('#onb').style.display = 'block'; a.style.display = 'none'; break;
  }
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.a === 'gymday') { const d = Number(el.dataset.d); const T = S.training; T.gymDays ??= {}; T.runDays = (T.runDays || []).filter(x => x !== d); delete T.gymDays[d]; if (el.value === '__run') T.runDays = [...T.runDays, d].sort(); else if (el.value) T.gymDays[d] = el.value; save(); return; }
  const path = el.dataset.bind; if (!path) return;
  const keys = path.split('.'); const last = keys.pop(); const obj = keys.reduce((o, k) => (o[k] ??= {}), S);
  obj[last] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
  save(false); toast('Guardado');
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault(); const f = ev.target; const data = Object.fromEntries(new FormData(f));
  if (f.id === 'onb') { S = presetBlank({ name: data.name, wakeNow: data.wakeNow, wakeTarget: data.wakeTarget, tone: data.tone }); save(false); go('ajustes'); draw(); pushState(); }
  if (f.id === 'review') {
    const n = now(); const wk = E.weekKey(n.date); S.reviews ??= {};
    S.reviews[wk] = { ...data, done: true, at: E.isoOf(n.date, n.min) };
    if (data.cushion !== '') S.finance.cushion = Number(data.cushion);
    const books = Number(data.books || 0); const gl = S.goals.find(g => g.id === 'g-libros'); if (gl && books) gl.current = (gl.current || 0) + books;
    if (data.waist) { const gv = S.goals.find(g => g.id === 'g-verano'); if (gv) (gv.log ??= []).push({ date: n.date, waist: Number(data.waist) }); }
    if (E.isoDow(n.date) === 7) setStatus(n.date, 'review', 'done');
    save(false); toast('Balance guardado · desbloqueado'); go('hoy');
  }
  if (f.dataset.sheet) sheetSubmit(f.dataset.sheet, data, f);
});
window.addEventListener('hashchange', () => { expanded = null; draw(); window.scrollTo(0, 0); });

// ───────── hojas ─────────
function excuseSheet(o) {
  const L = S.settings.lock;
  const sh = sheet(`<h3>Justificar</h3><div class="sub">Queda registrado y lo verás en el balance del domingo.${o.temp ? ` Desbloquea ${L.excuseMinutes} min.` : ''}</div>
    <form data-sheet="excuse"><textarea class="field" name="text" style="margin-top:14px" placeholder="Explica qué ha pasado (mínimo ${L.minExcuseChars} caracteres)" required minlength="${L.minExcuseChars}"></textarea>
    ${o.msId ? '<label class="lab">Nueva fecha para el hito (opcional)</label><input class="field" name="due" type="date">' : ''}
    <div style="margin-top:14px"><button class="btn primary block">Guardar excusa</button></div></form>`);
  sh.querySelector('form')._o = o;
}
function captureSheet() {
  const sh = sheet(`<h3>Capturar</h3><div class="sub">Examen, entrega, tarea, avance de proyecto («novela 800 palabras») u «objetivo: …».</div>
    <form data-sheet="capture"><input class="field" name="text" style="margin-top:14px" autocomplete="off" placeholder="examen macro 12 mayo a las 10:00" required><div class="preview" id="capprev"></div>
    <div style="margin-top:14px"><button class="btn primary block">Guardar</button></div></form>`);
  const inp = sh.querySelector('input'); inp.focus();
  inp.oninput = () => { sh.querySelector('#capprev').innerHTML = inp.value ? capChip(E.parseCapture(inp.value, S, now().date)) : ''; };
}
function goalSheet() {
  sheet(`<h3>Nuevo objetivo</h3><form data-sheet="goal"><label class="lab">Objetivo</label><input class="field" name="title" required>
    <label class="lab">Facción</label><select class="field" name="faction">${Object.entries(E.FACTIONS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select>
    <label class="lab">Meta numérica</label><div class="row"><input class="field" name="target" type="number" step="any" value="1"><input class="field" name="unit" placeholder="unidad"></div>
    <label class="lab">Fecha límite</label><input class="field" name="deadline" type="date">
    <label class="lab">Hito importante (opcional)</label><input class="field" name="ms" placeholder="Primer hito"><input class="field" name="msdue" type="date" style="margin-top:6px">
    <div style="margin-top:14px"><button class="btn primary block">Añadir</button></div></form>`);
}
function projLogSheet(id) {
  const p = S.projects.find(p => p.id === id);
  sheet(`<h3>${esc(p.name)}</h3><div class="sub">Registro de avance${p.metric ? ` · ${esc(p.metric.name)}` : ''}</div><form data-sheet="projlog" data-id="${id}">
    <label class="lab">Qué has hecho</label><input class="field" name="text" required>${p.metric ? `<label class="lab">${esc(p.metric.unit)} añadidos</label><input class="field" name="value" type="number" step="any">` : ''}
    <div style="margin-top:14px"><button class="btn primary block">Guardar</button></div></form>`);
}
function projNewSheet() {
  sheet(`<h3>Nuevo proyecto</h3><form data-sheet="projnew"><label class="lab">Nombre</label><input class="field" name="name" required>
    <label class="lab">Nivel</label><select class="field" name="level"><option value="activo">Activo</option><option value="desarrollo">En desarrollo</option><option value="vision">Visión futura</option></select>
    <label class="lab">Facción</label><select class="field" name="faction">${Object.entries(E.FACTIONS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select>
    <label class="lab">Días de trabajo (si está activo)</label><div class="btns">${E.DOW_SHORT.map((x, i) => `<label class="chip"><input type="checkbox" name="d${i + 1}" style="display:none" onchange="this.parentNode.classList.toggle('on',this.checked)">${x}</label>`).join('')}</div>
    <label class="lab">Minutos por sesión</label><input class="field" name="minutes" type="number" value="30">
    <div style="margin-top:14px"><button class="btn primary block">Crear</button></div></form>`);
}
function recurringSheet() {
  sheet(`<h3>Bloque fijo</h3><div class="sub">Clases particulares, trabajo, actividades semanales…</div><form data-sheet="recurring">
    <label class="lab">Título</label><input class="field" name="title" placeholder="Clase particular" required>
    <label class="lab">Días</label><div class="btns">${E.DOW_SHORT.map((x, i) => `<label class="chip"><input type="checkbox" name="d${i + 1}" style="display:none" onchange="this.parentNode.classList.toggle('on',this.checked)">${x}</label>`).join('')}</div>
    <div class="row"><div class="grow"><label class="lab">Empieza</label><input class="field" type="time" name="start" required></div><div class="grow"><label class="lab">Termina</label><input class="field" type="time" name="end" required></div></div>
    <label class="lab">Trayecto (min, 0 si es en casa)</label><input class="field" type="number" name="commute" value="0">
    <label class="lab">Facción</label><select class="field" name="faction">${Object.entries(E.FACTIONS).map(([k, v]) => `<option value="${k}" ${k === 'profesional' ? 'selected' : ''}>${v.name}</option>`).join('')}</select>
    <div class="li" style="padding:12px 0"><div class="grow">Crítico (bloquea si no lo marcas)</div><input class="toggle" type="checkbox" name="critical"></div>
    <button class="btn primary block">Añadir</button></form>`);
}
function habitSheet() {
  sheet(`<h3>Nuevo hábito</h3><form data-sheet="habit"><label class="lab">Hábito</label><input class="field" name="title" required>
    <label class="lab">Facción</label><select class="field" name="faction">${Object.entries(E.FACTIONS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select>
    <label class="lab">Tipo</label><select class="field" name="type"><option value="block">Bloque con tiempo en el plan</option><option value="check">Comprobación al cierre del día</option><option value="night">Antes de dormir</option></select>
    <label class="lab">Minutos</label><input class="field" name="minutes" type="number" value="15">
    <div class="li" style="padding:12px 0"><div class="grow">Crítico</div><input class="toggle" type="checkbox" name="critical"></div>
    <div class="li" style="padding:12px 0"><div class="grow">Privado (no sale en la vista principal)</div><input class="toggle" type="checkbox" name="private"></div>
    <button class="btn primary block">Añadir</button></form>`);
}
const daysFrom = (data) => [1, 2, 3, 4, 5, 6, 7].filter(i => data['d' + i]);
function sheetSubmit(kind, data, f) {
  const n = now();
  if (kind === 'excuse') {
    const o = f._o; if (data.due && o.msId) { for (const c of [...S.projects, ...S.goals]) for (const m of c.milestones || []) if (m.id === o.msId) { m.due = data.due; (m.history ??= []).push({ at: n.date, text: data.text }); } }
    else addExcuse(o.key, data.text, o.temp);
    if (o.blockId) { setStatus(o.date, o.blockId, 'excused', { excuse: data.text }); if (!o.key.startsWith('block:')) addExcuse(`block:${o.date}:${o.blockId}`, data.text, false); }
    toast('Excusa registrada');
  }
  if (kind === 'edition') {
    const y = ED(), ny = y + 1, end = `${y}-12-31`;
    S.archive ??= {};
    S.archive[y] = { closedAt: n.date, goals: (S.goals || []).map(g => ({ ...g, final: E.goalProgress(S, g, n.date) })), reviews: S.reviews, finance: { ...S.finance }, projects: (S.projects || []).map(p => ({ id: p.id, name: p.name, level: p.level, metric: p.metric })) };
    const shift = (d) => d && d <= end ? `${Number(d.slice(0, 4)) + 1}${d.slice(4)}` : d;
    const keep = (S.goals || []).filter(g => g.deadline && g.deadline > end);
    const again = data.repeat ? (S.goals || []).filter(g => !g.deadline || g.deadline <= end).map(g => ({ ...g, id: g.id + '-' + ny, current: 0, deadline: shift(g.deadline), milestones: [], log: [], auto: g.auto?.from ? { ...g.auto, from: `${ny}-01-01` } : g.auto })) : [];
    S.goals = [...keep, ...again]; S.edition = ny; S.acceptedRecs = []; S.dismissedRecs = [];
    toast(`Bienvenido a Life OS ${ED2(ny)}`); closeSheet(); save(); go('ano'); return;
  }
  if (kind === 'capture') { const msg = applyCapture(E.parseCapture(data.text, S, n.date)); toast(msg); }
  if (kind === 'goal') { const g = { id: E.uid(), title: data.title, faction: data.faction, target: Number(data.target) || 1, unit: data.unit, current: 0, deadline: data.deadline, milestones: [] }; if (data.ms && data.msdue) g.milestones.push({ id: E.uid(), title: data.ms, due: data.msdue, important: true }); S.goals.push(g); toast('Objetivo añadido'); }
  if (kind === 'projlog') { const p = S.projects.find(p => p.id === f.dataset.id); (p.log ??= []).push({ date: n.date, text: data.text, value: Number(data.value) || null }); if (p.metric && data.value) p.metric.current = (p.metric.current || 0) + Number(data.value); toast('Avance registrado'); }
  if (kind === 'projnew') { const days = daysFrom(data); S.projects.push({ id: E.uid(), name: data.name, level: data.level, faction: data.faction, cadence: days.length ? { days, minutes: Number(data.minutes) || 30, title: data.name } : null, milestones: [], log: [] }); }
  if (kind === 'recurring') { const days = daysFrom(data); if (!days.length) return toast('Elige al menos un día'); S.recurring.push({ id: E.uid(), title: data.title, days, start: data.start, end: data.end, commuteMin: Number(data.commute) || 0, faction: data.faction, critical: !!data.critical }); }
  if (kind === 'habit') { S.habits.push({ id: E.uid(), title: data.title, faction: data.faction, minutes: Number(data.minutes) || 15, check: data.type === 'check', when: data.type === 'night' ? 'night' : undefined, critical: !!data.critical, private: !!data.private }); }
  closeSheet(); save();
}
function editionSheet() {
  const y = ED(), ny = y + 1;
  sheet(`<h3>Empezar Life OS ${ED2(ny)}</h3><div class="sub">Se guarda Life OS ${ED2(y)} con sus resultados en «Ediciones anteriores». Se mantienen tu historial, proyectos, ambiciones, hábitos, entreno, finanzas y horario.</div>
    <form data-sheet="edition"><div class="li" style="padding:14px 0"><div class="grow">Repetir los objetivos de ${y} para ${ny} (a cero)</div><input class="toggle" type="checkbox" name="repeat" checked></div>
    <button class="btn primary block">Empezar ${ny}</button></form>`);
}
function addBlockToday(b) { const d = now().date; S.extraBlocks ??= {}; (S.extraBlocks[d] ??= []).push({ ...b, flex: true }); save(); toast('Añadido al plan de hoy'); }
function acceptRec(id) {
  const r = E.recommendations(S, now().date, ctx()).find(r => r.id === id); if (!r) return;
  const x = r.action;
  if (x.type === 'setRunKm') S.training.runKm = x.value;
  if (x.type === 'addGoal') S.goals.push(structuredClone(x.goal));
  if (x.type === 'setAptitude') S.aptitude.months[x.month] = structuredClone(x.aptitude);
  if (x.type === 'delayRamp') S.profile.wake.reachBy = E.addDays(S.profile.wake.reachBy, x.days);
  if (x.type === 'setCushion') S.finance.cushionTarget = x.value;
  if (x.type === 'setSessions') { const t = S.tasks.find(t => t.id === x.taskId); if (t) t.sessions = x.value; }
  S.acceptedRecs.push(id);
  if (x.type === 'addBlockToday') return addBlockToday(x.block);
  save(); toast('Hecho');
}

// ───────── push, calendario ─────────
async function enablePush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toast('Añade la app a la pantalla de inicio primero');
    const perm = await Notification.requestPermission(); if (perm !== 'granted') return toast('Permiso denegado');
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await api('vapid');
    const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - publicKey.length % 4) % 4)), c => c.charCodeAt(0));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('subscribe', { method: 'POST', body: { u: UID, sub } });
    await pushState(); toast('Notificaciones activadas');
  } catch (e) { toast('No se pudo: ' + e.message.slice(0, 40)); }
}
async function importIcs() {
  const url = S.calendar?.icsUrl; if (!url) return toast('Pega primero el enlace .ics');
  try {
    const r = await api('ics?u=' + UID + '&url=' + encodeURIComponent(url));
    S.calendar.events = r.events; let added = 0;
    for (const e of r.events) if (/examen|parcial|final|midterm|exam/i.test(e.title) && !S.tasks.some(t => t.uid === e.uid)) {
      const sub = (S.subjects || []).find(s => [s.name, ...(s.aliases || [])].some(a => e.title.toLowerCase().includes(a.toLowerCase())));
      S.tasks.push({ id: E.uid(), uid: e.uid, type: /parcial|midterm/i.test(e.title) ? 'parcial' : 'examen', subject: sub?.name || null, title: e.title, date: e.date, time: e.allDay ? null : e.start }); added++;
    }
    save(); toast(`${r.events.length} eventos · ${added} exámenes`);
  } catch { toast('No se pudo leer el calendario'); }
}

// ───────── arranque ─────────
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
draw(); pullState();
setInterval(liveTick, 1000);
setInterval(pullState, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pullState(); });
