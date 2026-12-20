// Life OS 27 — motor compartido (navegador y servidor). Sin dependencias.
// Genera el plan del día, notificaciones, reglas de bloqueo y recomendaciones.

export const FACTIONS = {
  fisico:      { name: 'Físico',      color: '#FF6B6B' },
  mental:      { name: 'Mental',      color: '#A78BFA' },
  aptitud:     { name: 'Aptitud',     color: '#F5A524' },
  profesional: { name: 'Profesional', color: '#5AA9FF' },
  personal:    { name: 'Personal',    color: '#4ADE80' },
};

export const MODES = {
  normal:     'Normal',
  vacaciones: 'Vacaciones',
  finde:      'Fin de semana',
  postfiesta: 'Post-fiesta',
  viaje:      'Viaje',
  descanso:   'Descanso',
};

// ───────────────────────── tiempo ─────────────────────────
export const hm = (s) => { if (typeof s === 'number') return s; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
export const fmt = (min) => { min = Math.round(min); const d = ((min % 1440) + 1440) % 1440; return String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0'); };
const D = (s) => new Date(s + 'T12:00:00Z');
const S = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return S(d); };
export const diffDays = (a, b) => Math.round((D(a) - D(b)) / 86400000); // a - b
export const isoDow = (s) => { const g = D(s).getUTCDay(); return g === 0 ? 7 : g; }; // 1 = lunes … 7 = domingo
export const mondayOf = (s) => addDays(s, 1 - isoDow(s));
export function weekKey(s) {
  const d = D(s); const day = isoDow(s); d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear(); const jan1 = new Date(Date.UTC(y, 0, 1, 12));
  const w = Math.ceil(((d - jan1) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
export const isoOf = (date, min) => min >= 1440 ? `${addDays(date, Math.floor(min / 1440))}T${fmt(min)}` : `${date}T${fmt(min)}`;
// El día lógico cambia a las 04:00 (lo que haces a la 01:00 cuenta para el día anterior)
export function logicalNow(n) { return n.min < 240 ? { ...n, date: addDays(n.date, -1), min: n.min + 1440, dow: isoDow(addDays(n.date, -1)) } : n; }
export function localNow(tz = 'Europe/Madrid', d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, min: Number(p.hour) * 60 + Number(p.minute), sec: Number(p.second), dow: isoDow(date) };
}
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DOWS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const DOW_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export function prettyDate(s, opts = {}) {
  const d = D(s); const txt = `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
  return opts.dow === false ? txt : `${DOWS[isoDow(s) - 1]}, ${txt}`;
}
const hash = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return Math.abs(h); };
const pick = (arr, key) => arr[hash(key) % arr.length];
export const uid = () => Math.random().toString(36).slice(2, 10);

// ───────────────────────── estado ─────────────────────────
export function blockStatus(state, date, id) { return state.log?.[date]?.blocks?.[id]?.status || null; }
export const isDoneLike = (st) => st === 'done' || st === 'excused';

export function activeTerm(state, date) {
  return (state.schedule?.terms || []).find(t => date >= t.from && date <= t.to && !(t.breaks || []).some(b => date >= b.from && date <= b.to)) || null;
}

export function wakeTarget(state, date) {
  const w = state.profile.wake;
  const target = hm(w.target);
  if (!w.startDate || date >= w.reachBy) return target;
  const start = hm(w.startTime);
  if (date <= w.startDate) return start;
  const total = diffDays(w.reachBy, w.startDate);
  const done = diffDays(date, w.startDate);
  const v = start + (target - start) * (done / total);
  return Math.round(v / 5) * 5;
}

function whoopToday(ctx, date) {
  const w = ctx.whoop; if (!w) return {};
  const r = w.recovery && w.recovery.date === date ? w.recovery : null;
  const s = w.sleep && w.sleep.date === date ? w.sleep : null;
  return { recovery: r, sleep: s };
}

export function dayMode(state, date, ctx = {}) {
  const o = state.overrides?.[date]?.mode; if (o) return o;
  const prev = addDays(date, -1);
  if (state.log?.[prev]?.party) return 'postfiesta';
  const { sleep } = whoopToday(ctx, date);
  if (sleep && sleep.startMin != null && sleep.startMin >= 180 && sleep.startMin < 600) return 'postfiesta';
  const dow = isoDow(date);
  if (dow >= 6) return 'finde';
  return activeTerm(state, date) ? 'normal' : 'vacaciones';
}

// ───────────────────────── rutinas ─────────────────────────
export const ROUTINES = {
  coreA: { name: 'Core A · 12 min', items: ['Crunch 3×20', 'Plancha 3×45 s', 'Elevación de piernas 3×15', 'Russian twist 3×20', 'Hollow hold 3×30 s'] },
  coreB: { name: 'Core B · 12 min', items: ['Bicicleta 3×30', 'Plancha lateral 3×30 s/lado', 'Dead bug 3×12', 'V-ups 3×12', 'Mountain climbers 3×40 s'] },
  coreC: { name: 'Core C · 10 min', items: ['Toques de talón 3×30', 'Plancha con toque de hombro 3×20', 'Tijeras 3×30 s', 'Crunch inverso 3×15'] },
  fullHome: { name: 'Full body en casa · 25 min', items: ['Flexiones 4×máx', 'Sentadilla búlgara 4×12/pierna', 'Fondos en silla 3×15', 'Zancadas con salto 3×10', 'Burpees 3×10', 'Plancha 3×60 s'] },
  mobility: { name: 'Movilidad · 20 min', items: ['Paseo 10 min', 'Gato-camello 2×10', 'Estiramiento de cadera 2×45 s', 'Torácica en el suelo 2×10', 'Respiración 4-7-8 ×5'] },
  zone2: { name: 'Zona 2 · 40 min', items: ['Bici o cinta a ritmo de conversación', 'Pulso ~60-70 % máx', 'Sin series'] },
  jump: { name: 'Salto · 15 min', items: ['Saltos al cajón 4×5', 'Sentadilla con salto 3×8', 'Saltos de comba 3×60 s', 'Gemelos 3×20'] },
};
export const GYM_SPLITS = {
  Push: ['Press banca 4×6-8', 'Press militar 3×8', 'Press inclinado mancuernas 3×10', 'Elevaciones laterales 4×15', 'Fondos 3×máx', 'Tríceps polea 3×12'],
  Pull: ['Dominadas 4×máx', 'Remo con barra 4×8', 'Jalón 3×10', 'Face pull 3×15', 'Curl bíceps 3×12', 'Curl martillo 3×12'],
  Piernas: ['Sentadilla 4×6-8', 'Peso muerto rumano 3×8', 'Prensa 3×12', 'Curl femoral 3×12', 'Gemelos 4×15', 'Saltos al cajón 4×5'],
  'Torso + core': ['Press banca inclinado 4×8', 'Remo en polea 4×10', 'Press Arnold 3×10', 'Dominadas 3×máx', 'Rueda abdominal 3×10', 'Elevación de piernas colgado 3×12'],
  Completo: ['Sentadilla 3×8', 'Press banca 3×8', 'Remo 3×10', 'Press militar 3×10', 'Plancha 3×60 s'],
};

export const APTITUDE_BANK = [
  { title: 'Magia con cartas', steps: ['Mezcla y doble levantamiento', 'Truco 1: la carta ambiciosa', 'Truco 2: forzaje + revelación', 'Rutina completa delante de alguien'] },
  { title: 'Cubo de Rubik', steps: ['Cruz blanca', 'Primera capa + segunda capa', 'Cruz amarilla y orientación', 'Resolver completo < 2 min'] },
  { title: 'Saltar más alto', steps: ['Medir salto vertical', 'Pliometría 3×/semana', 'Técnica de batida', 'Volver a medir: +5 cm'] },
  { title: 'Bailar (bachata)', steps: ['Paso básico', 'Giros simples', 'Combinación de 4 figuras', 'Bailar una canción entera'] },
  { title: 'Pino (handstand)', steps: ['Pino contra la pared 3×30 s', 'Kick-ups', 'Equilibrio 5 s libre', '15 s libre'] },
  { title: 'Cálculo mental', steps: ['Multiplicar ×11 y cuadrados', '2 cifras × 2 cifras', 'Porcentajes rápidos', 'Ronda cronometrada'] },
  { title: 'Malabares 3 bolas', steps: ['1 bola de mano a mano', '2 bolas', 'Cascada 3 bolas 10 capturas', '1 minuto seguido'] },
  { title: 'Mecanografía 80 ppm', steps: ['Postura y fila base', '40 ppm', '60 ppm', '80 ppm'] },
  { title: 'Oratoria sin papeles', steps: ['Discurso de 1 min grabado', 'Estructura en 3 puntos', '3 min sin muletillas', 'Intervención en clase de Debate'] },
  { title: 'Correr más rápido (5 km)', steps: ['Test 5 km', 'Series 6×400 m', 'Tempo 20 min', 'Nuevo test 5 km'] },
];

// ───────────────────────── planificador ─────────────────────────
function makeWindows(busy, from, to) {
  const b = busy.filter(x => x.end > from && x.start < to).sort((a, c) => a.start - c.start);
  const out = []; let cur = from;
  for (const x of b) { if (x.start > cur) out.push({ start: cur, end: x.start }); cur = Math.max(cur, x.end); }
  if (cur < to) out.push({ start: cur, end: to });
  return out;
}
function placeIn(windows, dur, opts = {}) {
  const gap = opts.gap ?? 5;
  const list = opts.late ? [...windows].reverse() : windows;
  for (const w of list) {
    const lo = Math.max(w.start, opts.minStart ?? -Infinity);
    const hi = Math.min(w.end, opts.maxEnd ?? Infinity);
    if (hi - lo >= dur) {
      const start = opts.late ? hi - dur : lo;
      const end = start + dur;
      // partir la ventana
      const i = windows.indexOf(w); const rep = [];
      if (start - gap - w.start >= 10) rep.push({ start: w.start, end: start - gap });
      if (w.end - (end + gap) >= 10) rep.push({ start: end + gap, end: w.end });
      windows.splice(i, 1, ...rep);
      return { start, end };
    }
  }
  return null;
}

function weekStats(state, date) {
  const mon = mondayOf(date); const s = { gym: 0, run: 0, abs: 0, gymPlan: 0, runPlan: 0, absPlan: 0 };
  const T = state.training || {};
  for (let d = mon; d < date; d = addDays(d, 1)) {
    const dow = isoDow(d); const blocks = state.log?.[d]?.blocks || {};
    if (T.gymDays?.[dow]) s.gymPlan++;
    if (T.runDays?.includes(dow)) s.runPlan++;
    if (T.absDays?.includes(dow)) s.absPlan++;
    for (const [id, v] of Object.entries(blocks)) {
      if (v.status !== 'done') continue;
      if (id.startsWith('gym') || id === 'comp:gym') s.gym++;
      else if (id.startsWith('run')) s.run++;
      else if (id.startsWith('abs') || id === 'comp:abs') s.abs++;
      else if (id === 'comp:home') s.gym++;
    }
  }
  return s;
}

export function examSessions(state, task) {
  const n = task.sessions || (task.type === 'parcial' ? 4 : 6);
  const span = task.span || 14; const out = [];
  for (let i = 0; i < n; i++) {
    const back = Math.max(1, Math.round((n - i) * span / n));
    let d = addDays(task.date, -back);
    while (out.includes(d)) d = addDays(d, 1);
    if (d < task.date) out.push(d);
  }
  return out;
}

function studyQueue(state, date, mode) {
  const q = [];
  for (const t of state.tasks || []) {
    if (t.done || !['examen', 'parcial'].includes(t.type) || t.date <= date) continue;
    const days = examSessions(state, t); const i = days.indexOf(date);
    if (i >= 0) q.push({ id: `study:${t.id}:${i + 1}`, title: `Estudio · ${t.subject || t.title}`, detail: `Sesión ${i + 1}/${days.length} · ${t.type} el ${prettyDate(t.date, { dow: false })}`, critical: true, faction: 'profesional' });
  }
  const pending = (state.tasks || []).filter(t => !t.done && ['entrega', 'tarea', 'trabajo'].includes(t.type) && t.date >= date && diffDays(t.date, date) <= 7)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const t of pending) q.push({ id: `task:${t.id}`, title: `${t.type === 'tarea' ? 'Tarea' : 'Entrega'} · ${t.subject || ''}`.trim(), detail: `${t.title} · ${t.date === date ? 'hoy' : 'para el ' + prettyDate(t.date, { dow: false })}`, critical: diffDays(t.date, date) <= 1, faction: 'profesional', taskId: t.id });
  const term = activeTerm(state, date);
  if (term && mode !== 'vacaciones') {
    const y = addDays(date, -1); const yd = isoDow(y);
    const subs = [...new Set(term.blocks.filter(b => b.dow === yd).map(b => b.subject))];
    if (subs.length) q.push({ id: 'study:repaso', title: 'Repaso de ayer', detail: subs.join(' · '), critical: false, faction: 'profesional' });
    q.push({ id: 'study:libre', title: 'Estudio · asignaturas', detail: 'Apuntes al día y ejercicios', critical: false, faction: 'profesional' });
  } else {
    q.push({ id: 'study:deep', title: 'Trabajo profundo', detail: 'Proyectos activos o preparación del cuatrimestre', critical: false, faction: 'profesional' });
  }
  return q;
}

export function buildDay(state, date, ctx = {}) {
  const P = state.profile; const T = state.training || {}; const dow = isoDow(date);
  const mode = dayMode(state, date, ctx);
  const term = mode === 'viaje' ? null : activeTerm(state, date);
  const { recovery, sleep } = whoopToday(ctx, date);
  const red = recovery && recovery.score < 34; const green = recovery && recovery.score >= 67;
  const blocks = []; const notes = [];
  const push = (b) => { blocks.push({ checkable: true, critical: false, ...b }); return b; };
  const commute = P.commuteMin ?? 40; const buffer = P.commuteBuffer ?? 15;

  // 1) bloques fijos: clases, recurrentes, exámenes, calendario
  const fixed = [];
  if (term) for (const c of term.blocks.filter(b => b.dow === dow))
    fixed.push({ id: `class:${c.subject}:${c.start}`, kind: 'class', start: hm(c.start), end: hm(c.end), title: c.subject, detail: c.room || '', faction: 'profesional', checkable: false, place: 'uni' });
  if (mode !== 'viaje') for (const r of state.recurring || []) {
    if (!r.days?.includes(dow) || (r.from && date < r.from) || (r.to && date > r.to)) continue;
    const s = hm(r.start), e = hm(r.end);
    if (r.commuteMin) fixed.push({ id: `go:${r.id}`, kind: 'commute', start: s - r.commuteMin, end: s, title: `Ir · ${r.place || r.title}`, faction: r.faction, checkable: false });
    fixed.push({ id: `rec:${r.id}`, kind: 'fixed', start: s, end: e, title: r.title, detail: r.detail || '', faction: r.faction || 'personal', critical: !!r.critical, checkable: true });
    if (r.commuteMin) fixed.push({ id: `back:${r.id}`, kind: 'commute', start: e, end: e + r.commuteMin, title: 'Vuelta a casa', faction: r.faction, checkable: false });
  }
  for (const t of state.tasks || []) if (!t.done && t.date === date && t.time && ['examen', 'parcial'].includes(t.type))
    fixed.push({ id: `exam:${t.id}`, kind: 'exam', start: hm(t.time), end: hm(t.time) + (t.duration || 120), title: `Examen · ${t.subject || t.title}`, faction: 'profesional', checkable: false });
  for (const e of state.calendar?.events || []) if (e.date === date && e.start && !e.allDay)
    fixed.push({ id: `cal:${e.uid}`, kind: 'cal', start: hm(e.start), end: hm(e.end || e.start) || hm(e.start) + 60, title: e.title, faction: 'profesional', checkable: false });
  for (const x of state.extraBlocks?.[date] || []) if (x.start)
    fixed.push({ checkable: true, ...x, start: hm(x.start), end: hm(x.start) + x.minutes });

  // trayectos a la uni y comidas
  const classes = fixed.filter(b => b.place === 'uni').sort((a, b) => a.start - b.start);
  let lunch = null, dinnerAt = 21 * 60 + 15;
  if (classes.length) {
    const first = classes[0].start, last = Math.max(...classes.map(c => c.end));
    fixed.push({ id: 'commute:go', kind: 'commute', start: first - commute - buffer, end: first - buffer, title: 'Salir hacia la uni', detail: `${commute} min en coche`, faction: 'profesional', checkable: false, url: P.uniMapsUrl });
    fixed.push({ id: 'commute:back', kind: 'commute', start: last, end: last + commute, title: 'Vuelta a casa', faction: 'profesional', checkable: false });
    for (let i = 0; i < classes.length - 1; i++) {
      const gs = classes[i].end, ge = classes[i + 1].start; if (ge - gs < 40) continue;
      const isLunch = gs <= 15 * 60 && ge >= 13 * 60 + 30;
      fixed.push({ id: `gap:${gs}`, kind: isLunch ? 'meal' : 'study', start: gs + 5, end: ge - 5, title: isLunch ? 'Comida en la uni' : 'Biblioteca · estudio', faction: isLunch ? 'fisico' : 'profesional', checkable: !isLunch });
    }
    if (first >= 14 * 60) lunch = { start: first - commute - buffer - 60, end: first - commute - buffer - 15 };
    dinnerAt = Math.max(last + commute + 10, 20 * 60 + 45);
  } else if (mode !== 'viaje') lunch = { start: 14 * 60, end: 14 * 60 + 45 };
  if (dow === 7 && !classes.length) dinnerAt = 20 * 60 + 15;

  // 2) despertar y dormir
  let wake = wakeTarget(state, date);
  if (mode === 'finde') wake = Math.max(wake, hm(P.weekendWake || '08:30'));
  if (mode === 'viaje' || mode === 'descanso') wake = Math.max(wake, wake + 60);
  if (mode === 'postfiesta') wake = Math.max(wake + 150, hm('10:00'));
  if (red && mode !== 'postfiesta') { wake += 15; notes.push('Recuperación en rojo: +15 min de sueño y entreno suave.'); }
  const firstFixed = Math.min(...fixed.map(b => b.start), 24 * 60);
  if (wake > firstFixed - 60) wake = Math.max(firstFixed - 75, 6 * 60);
  if (mode === 'postfiesta') wake = Math.min(wake, 13 * 60);
  if (sleep?.endMin != null && mode === 'postfiesta') wake = Math.max(wake, Math.min(sleep.endMin, firstFixed - 75));

  const nextDate = addDays(date, 1);
  const nextMode = state.overrides?.[nextDate]?.mode || (isoDow(nextDate) >= 6 ? 'finde' : null);
  let nextWake = wakeTarget(state, nextDate);
  if (nextMode === 'finde') nextWake = Math.max(nextWake, hm(P.weekendWake || '08:30'));
  const party = !!state.log?.[date]?.party;
  let bed = nextWake + 1440 - Math.round((P.sleepHours || 8) * 60) - 15;
  bed = Math.max(bed, 22 * 60 + 30);

  push({ id: 'wake', kind: 'wake', start: wake, end: wake + 20, title: 'Despertar', detail: 'Agua, cama hecha, luz natural. Márcalo.', faction: 'fisico', critical: true });

  if (lunch) fixed.push({ id: 'meal:lunch', kind: 'meal', start: lunch.start, end: lunch.end, title: 'Comida', detail: P.nutritionTip || 'Proteína en cada comida', faction: 'fisico', checkable: false });
  fixed.push({ id: 'meal:dinner', kind: 'meal', start: dinnerAt, end: dinnerAt + 30, title: 'Cena', faction: 'fisico', checkable: false });

  // domingo: balance semanal
  if (dow === 7) {
    const at = hm(state.settings?.lock?.sundayAt || '21:00');
    fixed.push({ id: 'review', kind: 'review', start: at, end: at + 30, title: 'Balance semanal', detail: 'Desbloquea el móvil para la semana', faction: 'mental', critical: true, url: '#/review', checkable: true });
  }

  for (const f of fixed) push(f);

  // 3) huecos libres
  const eveningEnd = party ? 20 * 60 : bed - 30;
  const busy = [...blocks];
  const windows = makeWindows(busy, wake + 25, eveningEnd);
  const flex = (item, dur, opts = {}) => {
    const slot = placeIn(windows, dur, opts);
    if (!slot) { if (item.critical) notes.push(`No cabe hoy: ${item.title}`); return null; }
    return push({ ...item, start: slot.start, end: slot.end });
  };

  // recordatorios rápidos
  if (dow === 1 && state.finance?.weeklyETF) flex({ id: 'fin:etf', kind: 'reminder', title: `Aportación semanal ${state.finance.weeklyETF} € (Revolut)`, detail: (state.finance.etfs || []).join(' · '), faction: 'personal' }, 5);
  if (dow === 7 && Number(date.slice(8)) <= 7 && state.finance) flex({ id: 'fin:month', kind: 'reminder', title: 'Revisión mensual de cartera y gastos', detail: 'Saldo, colchón, aportaciones', faction: 'personal' }, 15, { late: true });
  for (const t of state.tasks || []) if (!t.done && t.date === date && ['entrega', 'tarea', 'trabajo'].includes(t.type))
    flex({ id: `due:${t.id}`, kind: 'reminder', title: `Entrega hoy · ${t.subject || t.title}`, detail: t.title, faction: 'profesional', critical: true, taskId: t.id }, 5);

  // entreno
  const ws = weekStats(state, date);
  const gymSplit = T.gymDays?.[dow];
  const gymDur = (T.gymMin || 75) + (T.gymTravel || 30);
  const isRun = (T.runDays || []).includes(dow);
  let workout = null;
  if (mode === 'postfiesta') {
    workout = { id: 'mob', kind: 'workout', title: 'Paseo + movilidad', detail: ROUTINES.mobility.items.join(' · '), faction: 'fisico', critical: false, dur: 25 };
    if (gymSplit && green) workout = { id: 'gym', kind: 'gym', title: `Gym · ${gymSplit}`, detail: 'Recuperación verde pese a la noche: entrena', faction: 'fisico', critical: true, dur: gymDur, split: gymSplit };
  } else if (gymSplit) {
    workout = red
      ? { id: 'gym', kind: 'gym', title: 'Gym suave · Zona 2', detail: ROUTINES.zone2.items.join(' · '), faction: 'fisico', critical: true, dur: 70 }
      : { id: 'gym', kind: 'gym', title: `Gym · ${gymSplit}`, detail: (green ? 'Verde: sube carga. ' : '') + (GYM_SPLITS[gymSplit] || []).join(' · '), faction: 'fisico', critical: true, dur: gymDur, split: gymSplit, place: P.gymName };
  } else if (isRun) {
    const km = T.runKm || 2;
    workout = red
      ? { id: 'run', kind: 'run', title: 'Caminar 30 min', detail: 'Recuperación baja: sin intensidad', faction: 'fisico', critical: true, dur: 30 }
      : { id: 'run', kind: 'run', title: `Correr ${km.toString().replace('.', ',')} km`, detail: `Ritmo cómodo${green ? ', último km más rápido' : ''}`, faction: 'fisico', critical: true, dur: Math.round(10 + km * 7.5) };
  } else if (ws.gymPlan - ws.gym > 0 && !['viaje'].includes(mode)) {
    workout = { id: 'comp:gym', kind: 'gym', title: 'Gym de compensación', detail: `Te faltan ${ws.gymPlan - ws.gym} sesiones esta semana · ${(GYM_SPLITS.Completo).join(' · ')}`, faction: 'fisico', critical: true, dur: gymDur };
  }
  if (mode === 'viaje' && !workout) workout = { id: 'comp:home', kind: 'gym', title: 'Full body en el hotel', detail: ROUTINES.fullHome.items.join(' · '), faction: 'fisico', critical: false, dur: 25 };
  if (workout) {
    let placed = flex(workout, workout.dur, { maxEnd: 13 * 60 + 30 });
    if (!placed) placed = flex(workout, workout.dur, { maxEnd: 22 * 60 + 30 });
    if (!placed && workout.kind === 'gym' && mode !== 'postfiesta') flex({ id: 'comp:home', kind: 'gym', title: 'Full body en casa (no cabe el gym)', detail: ROUTINES.fullHome.items.join(' · '), faction: 'fisico', critical: true }, 25, { late: true });
  }

  flex({ id: 'breakfast', kind: 'meal', title: 'Desayuno', detail: 'Proteína + fruta', faction: 'fisico', checkable: false }, 20, { maxEnd: 12 * 60 });

  // hábitos diarios
  for (const h of state.habits || []) {
    if (h.private || h.check) continue;
    if (h.days && !h.days.includes(dow)) continue;
    if (h.modes && !h.modes.includes(mode)) continue;
    if (h.when === 'night') continue;
    flex({ id: `habit:${h.id}`, kind: 'habit', title: h.title, detail: h.detail || '', faction: h.faction, critical: !!h.critical }, h.minutes || 15, h.when === 'evening' ? { late: true } : {});
  }

  // estudio (rellena huecos)
  const nStudy = { normal: 2, vacaciones: 2, finde: dow === 6 ? 2 : 1, postfiesta: 1, viaje: 0, descanso: 0 }[mode] ?? 2;
  const q = studyQueue(state, date, mode); let placedStudy = 0;
  for (const item of q) {
    if (placedStudy >= Math.max(nStudy, q.filter(x => x.critical).length)) break;
    if (flex({ ...item, kind: 'study' }, 50)) placedStudy++;
  }

  // proyectos activos
  if (!['postfiesta', 'viaje'].includes(mode)) for (const p of state.projects || []) {
    if (p.level !== 'activo' || !p.cadence?.days?.includes(dow)) continue;
    flex({ id: `proj:${p.id}`, kind: 'project', title: p.cadence.title || p.name, detail: p.next || p.name, faction: p.faction || 'profesional', projectId: p.id }, p.cadence.minutes || 30);
  }

  // aptitud del mes
  const apt = currentAptitude(state, date);
  if (apt && mode !== 'postfiesta') {
    const week = Math.min(apt.steps.length, Math.ceil(Number(date.slice(8)) / 7.75));
    flex({ id: 'aptitud', kind: 'aptitud', title: `Aptitud · ${apt.title}`, detail: `Semana ${week}: ${apt.steps[week - 1] || apt.steps.at(-1)}`, faction: 'aptitud' }, mode === 'viaje' ? 10 : 15);
  }

  // bloques extra añadidos hoy (recomendaciones, rutinas)
  for (const x of state.extraBlocks?.[date] || []) if (!x.start) flex({ checkable: true, ...x }, x.minutes || 20);

  // core en casa
  const absDue = (T.absDays || []).includes(dow) || (ws.absPlan - ws.abs > 0 && !gymSplit);
  if (absDue && mode !== 'postfiesta') {
    const r = ROUTINES[['coreA', 'coreB', 'coreC'][hash(date) % 3]];
    flex({ id: (T.absDays || []).includes(dow) ? 'abs' : 'comp:abs', kind: 'abs', title: `Abdominales · ${r.name}`, detail: r.items.join(' · '), faction: 'fisico', critical: false }, 12, { late: true });
  }

  // noche: cierre, lectura, dormir
  if (!party) {
    const reading = (state.habits || []).find(h => h.when === 'night');
    if (reading && (!reading.days || reading.days.includes(dow))) push({ id: `habit:${reading.id}`, kind: 'habit', start: bed - (reading.minutes || 20) - 5, end: bed - 5, title: reading.title, detail: reading.detail || '', faction: reading.faction, critical: !!reading.critical });
    const closeAt = Math.min(dinnerAt + 35, bed - 60);
    push({ id: 'close', kind: 'close', start: closeAt, end: closeAt + 10, title: 'Cierre del día', detail: 'Marca lo hecho · apunta tareas, entregas y exámenes', faction: 'mental', critical: true, url: '#/close' });
    push({ id: 'sleep', kind: 'sleep', start: bed, end: bed + 5, title: 'A dormir', detail: `Mañana te despiertas a las ${fmt(nextWake)}`, faction: 'fisico', checkable: false });
  } else {
    push({ id: 'party', kind: 'fixed', start: 20 * 60 + 30, end: 20 * 60 + 45, title: 'Noche fuera', detail: 'Agua entre copas. Mañana: modo post-fiesta.', faction: 'personal', checkable: false });
  }

  blocks.sort((a, b) => a.start - b.start || a.end - b.end);
  for (const b of blocks) b.status = blockStatus(state, date, b.id);
  return { date, mode, wake, bed, nextWake, blocks, notes, recovery, sleep, party };
}

export function currentAptitude(state, date) {
  const m = date.slice(0, 7);
  const a = state.aptitude?.months?.[m];
  if (a) return a;
  return null;
}

export function dayProgress(plan) {
  const items = plan.blocks.filter(b => b.checkable);
  const by = {}; let done = 0;
  for (const f of Object.keys(FACTIONS)) by[f] = { done: 0, total: 0 };
  for (const b of items) { const ok = isDoneLike(b.status); if (ok) done++; if (by[b.faction]) { by[b.faction].total++; if (ok) by[b.faction].done++; } }
  return { done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0, by };
}

export function currentBlock(plan, min) {
  const now = plan.blocks.filter(b => b.start <= min && b.end > min && b.kind !== 'sleep');
  const cur = now.sort((a, b) => (b.checkable - a.checkable) || (a.end - b.end))[0] || null;
  const next = plan.blocks.find(b => b.start > min) || null;
  return { cur, next };
}

// ───────────────────────── bloqueo ─────────────────────────
function excused(state, key, nowISO) {
  return (state.excuses || []).some(e => e.key === key && (!e.until || e.until > nowISO));
}
// Hasta la fecha de inicio la app está en pausa: sin plan, sin avisos y sin bloqueo.
export const startDate = (state) => state.settings?.startDate || (state.edition === 2027 ? '2027-01-03' : null);
export const isActive = (state, date) => { const s = startDate(state); return !s || date >= s; };

export function lockStatus(state, now, ctx = {}) {
  if (!isActive(state, now.date)) return { locked: false, reasons: [] };
  const L = state.settings?.lock || {}; if (L.enabled === false || (L.from && now.date < L.from)) return { locked: false, reasons: [] };
  const reasons = []; const { date, min } = now; const dow = isoDow(date);
  const nowISO = isoOf(date, min);
  const grace = L.graceMin ?? 30;
  // 1) balance del domingo
  const sundayAt = hm(L.sundayAt || '21:00');
  const wk = weekKey(date);
  if (dow === 7 && min >= sundayAt && !state.reviews?.[wk]?.done && !excused(state, `review:${wk}`, nowISO))
    reasons.push({ key: `review:${wk}`, title: 'Balance semanal pendiente', action: '#/review', excusable: true, temp: true });
  if (dow === 1) { const pk = weekKey(addDays(date, -1)); if (!state.reviews?.[pk]?.done && !excused(state, `review:${pk}`, nowISO) && state.reviews && Object.keys(state.reviews).length) reasons.push({ key: `review:${pk}`, title: 'Balance de la semana pasada sin hacer', action: '#/review', excusable: true, temp: true }); }
  // 2) bloques críticos de hoy vencidos
  if (L.weekdayCritical !== false) {
    const plan = ctx.plan || buildDay(state, date, ctx);
    for (const b of plan.blocks) {
      if (!b.critical || !b.checkable || b.kind === 'review') continue;
      if (b.end + grace > min) continue;
      if (isDoneLike(b.status)) continue;
      if (excused(state, `block:${date}:${b.id}`, nowISO)) continue;
      reasons.push({ key: `block:${date}:${b.id}`, title: `${b.title} sin completar`, blockId: b.id, excusable: true });
    }
  }
  // 3) hitos importantes vencidos
  if (L.milestones !== false) for (const m of allMilestones(state)) {
    if (m.done || !m.important || !m.due || m.due >= date) continue;
    if (excused(state, `ms:${m.id}`, nowISO)) continue;
    reasons.push({ key: `ms:${m.id}`, title: `Hito vencido: ${m.title}`, sub: m.parent, msId: m.id, excusable: true });
  }
  // 4) cumplimiento semanal bajo (desde el jueves)
  if (dow >= 4 && dow <= 6 && (L.weeklyMin ?? 60) > 0) {
    const c = weekCompliance(state, date, ctx);
    if (c.total >= 6 && c.pct < (L.weeklyMin ?? 60) && !excused(state, `week:${wk}`, nowISO))
      reasons.push({ key: `week:${wk}`, title: `Semana al ${c.pct} % (mínimo ${L.weeklyMin ?? 60} %)`, excusable: true, temp: true });
  }
  // 5) aperturas de apps
  const opens = ctx.opens ?? 0;
  if (L.opensLimit && opens > L.opensLimit && !excused(state, `opens:${date}`, nowISO))
    reasons.push({ key: `opens:${date}`, title: `${opens} aperturas de apps hoy (límite ${L.opensLimit})`, excusable: true, temp: true });
  return { locked: reasons.length > 0, reasons };
}

export function allMilestones(state) {
  const out = [];
  for (const p of state.projects || []) for (const m of p.milestones || []) out.push({ ...m, parent: p.name, parentId: p.id, faction: p.faction });
  for (const g of state.goals || []) for (const m of g.milestones || []) out.push({ ...m, parent: g.title, parentId: g.id, faction: g.faction });
  return out;
}

export function weekCompliance(state, date, ctx = {}) {
  const mon = mondayOf(date); let done = 0, total = 0; const by = {};
  for (const f of Object.keys(FACTIONS)) by[f] = { done: 0, total: 0 };
  for (let d = mon; d < date; d = addDays(d, 1)) {
    const plan = buildDay(state, d, {});
    for (const b of plan.blocks) {
      if (!b.checkable) continue;
      total++; by[b.faction] && by[b.faction].total++;
      if (isDoneLike(b.status)) { done++; by[b.faction] && by[b.faction].done++; }
    }
  }
  return { done, total, pct: total ? Math.round(done / total * 100) : 100, by };
}

// ───────────────────────── notificaciones ─────────────────────────
const LINES = {
  exigente: {
    wake: ['Arriba. Agua, cama hecha y luz. Márcalo en 20 minutos.', 'Hora de levantarse. El yo de verano no se queda en la cama.', 'Despierta. Lo que hagas en la primera hora decide el día.'],
    gym: ['{t}. Bolsa, coche, Vidig. Sin negociar.', '{t}. Nadie va a entrenar por ti.', '{t}. Ve aunque no te apetezca: sobre todo si no te apetece.'],
    run: ['{t}. Zapatillas puestas ya.', '{t}. 15 minutos que nadie te puede quitar.'],
    study: ['{t}. Móvil boca abajo, 50 minutos.', '{t}. Las notas buenas se ganan hoy, no la víspera.'],
    habit: ['{t}. Ahora, no luego.', '{t}. Mantén la racha.'],
    aptitud: ['{t}. 15 minutos de práctica deliberada.'],
    project: ['{t}. Avanza aunque sea un paso.'],
    abs: ['{t}. 12 minutos en el suelo del cuarto. Vamos.'],
    close: ['Cierre del día: marca lo hecho y apunta tareas, entregas y exámenes.'],
    review: ['Balance semanal. Si no lo haces, el móvil se bloquea.'],
    commute: ['Sal ya. {d}.'],
    class: ['En 10 min: {t}{d}.'],
    reminder: ['{t}.'],
    fixed: ['{t}.'],
    missed: ['No has marcado «{t}». Hazlo o justifícalo.', '«{t}» sigue pendiente. ¿Excusa o acción?'],
    final: ['Último aviso: «{t}» sin hacer. Se bloquea el móvil en breve.'],
  },
  mentor: {
    wake: ['Buenos días. Agua, luz y a por el día.'], gym: ['{t}. Tu constancia está construyendo el verano.'], run: ['{t}. Ritmo cómodo y a disfrutar.'],
    study: ['{t}. 50 minutos de foco.'], habit: ['{t}.'], aptitud: ['{t}.'], project: ['{t}.'], abs: ['{t}.'], close: ['Cierre del día: ¿qué tal ha ido?'], review: ['Toca el balance semanal.'],
    commute: ['Hora de salir. {d}.'], class: ['En 10 min: {t}{d}.'], reminder: ['{t}.'], fixed: ['{t}.'], missed: ['«{t}» sigue pendiente.'], final: ['«{t}» pendiente: se bloqueará el móvil si no lo resuelves.'],
  },
};
export function coach(state, kind, b, key) {
  const tone = LINES[state.profile?.tone] ? state.profile.tone : (state.profile?.tone === 'amable' ? 'mentor' : 'exigente');
  const set = LINES[tone][kind] || LINES[tone].fixed;
  return pick(set, key).replace('{t}', b.title || '').replace('{d}', b.detail ? (kind === 'class' ? ' · ' + b.detail : b.detail) : '');
}

export function notificationsFor(state, plan, ctx = {}) {
  if (!isActive(state, plan.date)) return [];
  const N = state.settings?.notify || {}; const intensity = N.intensity || 'constante';
  const after = N.reminderAfter ?? 15, repeat = N.repeatAfter ?? 45;
  const out = []; const d = plan.date; const P = state.profile;
  const name = (P.name || '').split(' ')[0];
  const prog = dayProgress(plan);
  for (const b of plan.blocks) {
    const k = b.kind;
    if (k === 'sleep') { out.push({ key: `${d}:sleep`, at: b.start - 15, title: 'En 15 min, a dormir', body: b.detail, url: '#/hoy' }); continue; }
    if (k === 'meal' && b.id !== 'meal:lunch') continue;
    if (k === 'class') { if (intensity !== 'clave') out.push({ key: `${d}:${b.id}:pre`, at: b.start - 10, title: b.title, body: coach(state, 'class', b, d + b.id), url: '#/hoy' }); continue; }
    if (k === 'commute') {
      if (b.id === 'commute:go' || b.id.startsWith('go:')) {
        out.push({ key: `${d}:${b.id}:pre`, at: b.start - 15, title: 'En 15 min sales', body: `${b.title}. Revisa el tráfico.`, url: P.trafficUrl || '#/hoy' });
        out.push({ key: `${d}:${b.id}`, at: b.start, title: 'Sal ya', body: coach(state, 'commute', b, d + b.id), url: P.trafficUrl || '#/hoy' });
      }
      continue;
    }
    if (k === 'meal') { if (intensity === 'constante') out.push({ key: `${d}:${b.id}`, at: b.start, title: 'Comida', body: b.detail || '', url: '#/hoy' }); continue; }
    if (k === 'wake') {
      out.push({ key: `${d}:wake`, at: b.start, title: `Buenos días${name ? ', ' + name : ''}`, body: `${coach(state, 'wake', b, d)} Hoy: ${MODES[plan.mode]} · ${plan.blocks.filter(x => x.critical).length} críticos${plan.recovery ? ` · Recuperación ${plan.recovery.score} %` : ''}.`, url: '#/hoy' });
    } else if (intensity !== 'clave' || b.critical) {
      out.push({ key: `${d}:${b.id}:start`, at: b.start, title: b.title, body: coach(state, k === 'workout' ? 'habit' : k, b, d + b.id), url: b.url || '#/hoy' });
    }
    if (!b.checkable || isDoneLike(b.status) || b.status === 'skip') continue;
    if (intensity === 'constante' || b.critical) out.push({ key: `${d}:${b.id}:miss`, at: b.end + after, title: 'Pendiente', body: coach(state, 'missed', b, d + b.id + 'm'), url: '#/hoy', pending: b.id });
    if (b.critical) out.push({ key: `${d}:${b.id}:final`, at: b.end + Math.min(repeat, (state.settings?.lock?.graceMin ?? 30) - 5), title: 'Último aviso', body: coach(state, 'final', b, d + b.id + 'f'), url: '#/hoy', pending: b.id });
  }
  // cuentas atrás de exámenes
  for (const t of state.tasks || []) {
    if (t.done || !['examen', 'parcial'].includes(t.type)) continue;
    const left = diffDays(t.date, d);
    if ([14, 7, 3, 1].includes(left)) out.push({ key: `${d}:exam:${t.id}`, at: plan.wake + 30, title: `${left === 1 ? 'Mañana' : 'En ' + left + ' días'}: ${t.type} de ${t.subject || t.title}`, body: 'Tus sesiones de estudio ya están en el plan.', url: '#/semana' });
  }
  if (isoDow(d) === 7) out.push({ key: `${d}:review:pre`, at: hm(state.settings?.lock?.sundayAt || '21:00') - 15, title: 'En 15 min: balance semanal', body: 'Si no lo haces, el móvil se bloquea hasta completarlo.', url: '#/review' });
  if (intensity !== 'clave') out.push({ key: `${d}:midday`, at: 13 * 60 + 15, title: `Mitad del día · ${prog.pct} %`, body: prog.pct >= 50 ? 'Buen ritmo. No aflojes por la tarde.' : 'Vas por detrás. Recupera en el próximo hueco.', url: '#/hoy', dynamic: true });
  return out.sort((a, b) => a.at - b.at);
}

// ───────────────────────── recomendaciones ─────────────────────────
export function recommendations(state, date, ctx = {}) {
  const recs = []; const seen = new Set([...(state.acceptedRecs || []), ...(state.dismissedRecs || [])]);
  const add = (r) => { if (!seen.has(r.id)) recs.push(r); };
  const days = (n) => Array.from({ length: n }, (_, i) => addDays(date, -1 - i));
  const doneCount = (prefix, n) => days(n).filter(d => Object.entries(state.log?.[d]?.blocks || {}).some(([id, v]) => id.startsWith(prefix) && v.status === 'done')).length;
  const T = state.training || {};
  const ws = weekStats(state, date); const dow = isoDow(date);

  const runs = doneCount('run', 14);
  if (runs >= 5) { const km = Math.round(((T.runKm || 2) + (T.runStepKm || 0.25)) * 100) / 100; add({ id: `run-${km}`, faction: 'fisico', title: `Sube la carrera a ${String(km).replace('.', ',')} km`, body: `${runs} carreras en 14 días. Toca progresar.`, action: { type: 'setRunKm', value: km } }); }
  if (dow >= 3 && ws.gymPlan - ws.gym >= 1) add({ id: `comp-${weekKey(date)}-${ws.gym}`, faction: 'fisico', title: ws.gymPlan - ws.gym === 1 ? 'Te falta 1 sesión de gym esta semana' : `Te faltan ${ws.gymPlan - ws.gym} sesiones de gym esta semana`, body: 'Añado un full body de 25 min en casa para hoy.', action: { type: 'addBlockToday', block: { id: 'comp:home', kind: 'gym', title: 'Full body en casa', detail: ROUTINES.fullHome.items.join(' · '), faction: 'fisico', critical: true, minutes: 25 } } });
  if (dow >= 4 && ws.absPlan - ws.abs >= 1) add({ id: `core-${date}`, faction: 'fisico', title: 'Core en casa hoy', body: `${ROUTINES.coreB.name}: ${ROUTINES.coreB.items.slice(0, 3).join(', ')}…`, action: { type: 'addBlockToday', block: { id: 'comp:abs', kind: 'abs', title: `Abdominales · ${ROUTINES.coreB.name}`, detail: ROUTINES.coreB.items.join(' · '), faction: 'fisico', minutes: 12 } } });
  const reads = doneCount('habit:lectura', 14);
  if (reads >= 10 && !(state.goals || []).some(g => g.id === 'g-libros2')) add({ id: 'g-libros2', faction: 'mental', title: 'Nuevo objetivo: 2 libros al mes', body: `Has leído ${reads} de los últimos 14 días.`, action: { type: 'addGoal', goal: { id: 'g-libros2', title: '2 libros al mes', faction: 'mental', unit: 'libros', target: 24, current: 0, deadline: '2027-12-31' } } });
  const duo = doneCount('habit:duolingo', 30);
  if (duo >= 25 && !(state.goals || []).some(g => g.id === 'g-b1')) add({ id: 'g-b1', faction: 'mental', title: 'Objetivo: francés B1 en junio', body: 'Racha sólida en Duolingo. Ponle un examen o un nivel.', action: { type: 'addGoal', goal: { id: 'g-b1', title: 'Francés B1 (test en junio)', faction: 'mental', unit: '%', target: 100, current: 0, deadline: '2027-06-30' } } });
  const wakes = days(7).filter(d => state.log?.[d]?.blocks?.wake?.status === 'done').length;
  const loggedDays = days(7).filter(d => state.log?.[d]).length;
  if (loggedDays >= 5 && wakes < 4 && state.profile.wake?.reachBy > date) add({ id: `ramp-${weekKey(date)}`, faction: 'fisico', title: 'Frena la rampa de madrugar una semana', body: `Solo ${wakes}/7 despertares a tiempo. Mejor consolidar.`, action: { type: 'delayRamp', days: 7 } });
  // aptitud del mes siguiente
  const nextMonth = (() => { const [y, m] = date.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; })();
  if (Number(date.slice(8)) >= 22 && !state.aptitude?.months?.[nextMonth]) {
    const used = Object.values(state.aptitude?.months || {}).map(a => a.title);
    const nxt = APTITUDE_BANK.find(a => !used.includes(a.title));
    if (nxt) add({ id: `apt-${nextMonth}`, faction: 'aptitud', title: `Aptitud de ${MONTHS[Number(nextMonth.slice(5)) - 1]}: ${nxt.title}`, body: nxt.steps.join(' → '), action: { type: 'setAptitude', month: nextMonth, aptitude: nxt } });
  }
  // finanzas
  const F = state.finance || {};
  if (F.cushionTarget && F.cushion >= F.cushionTarget) add({ id: `cushion-${F.cushionTarget}`, faction: 'personal', title: 'Colchón completado', body: `Define el siguiente objetivo de ahorro (p. ej. ${F.cushionTarget * 2} €).`, action: { type: 'setCushion', value: F.cushionTarget * 2 } });
  // exámenes sin margen
  for (const t of state.tasks || []) if (!t.done && ['examen', 'parcial'].includes(t.type)) {
    const left = diffDays(t.date, date);
    if (left > 0 && left <= 10 && !(t.sessions >= 8)) add({ id: `exam8-${t.id}`, faction: 'profesional', title: `${t.subject || t.title} en ${left} días`, body: 'Sube a 8 sesiones de estudio para llegar sobrado.', action: { type: 'setSessions', taskId: t.id, value: 8 } });
  }
  // hábito privado
  const priv = (state.habits || []).find(h => h.private);
  if (priv) { const streak = streakOf(state, `check:${priv.id}`, date); if (streak >= 14) add({ id: `priv-${streak >= 30 ? 30 : 14}`, faction: priv.faction, title: `${streak} días: ${priv.title}`, body: streak >= 30 ? 'Hábito consolidado. Elige el siguiente.' : 'Sube el reto a 30 días.', action: { type: 'none' } }); }
  // recuperación
  if (ctx.whoop?.recovery?.score != null && ctx.whoop.recovery.score < 34) add({ id: `red-${date}`, faction: 'fisico', title: 'Recuperación en rojo', body: 'Hoy el plan ya va suave. Acuéstate 30 min antes.', action: { type: 'none' } });
  // artículo semanal
  const art = (state.projects || []).find(p => p.id === 'andiron' && p.level === 'activo');
  if (art && dow >= 5) { const mon = mondayOf(date); const wrote = (art.log || []).some(l => l.date >= mon); if (!wrote) add({ id: `art-${weekKey(date)}`, faction: 'aptitud', title: 'Columna de la semana sin publicar', body: 'Bloque de 60 min hoy para cerrarla.', action: { type: 'addBlockToday', block: { id: 'proj:andiron:extra', kind: 'project', title: 'Columna J. V. Andiron', detail: 'Escribir y publicar', faction: 'aptitud', minutes: 60, critical: true } } }); }
  return recs;
}

export function goalProgress(state, g, today) {
  const a = g.auto; let current = g.current ?? 0; let target = g.target ?? 1;
  if (a?.type === 'count') {
    current = 0;
    for (const [d, v] of Object.entries(state.log || {})) if ((!a.from || d >= a.from) && Object.entries(v.blocks || {}).some(([id, s]) => id.startsWith(a.prefix) && s.status === 'done')) current++;
  } else if (a?.type === 'streak') current = streakOf(state, a.id, today);
  else if (a?.type === 'cushion') { current = state.finance?.cushion || 0; target = state.finance?.cushionTarget || target; }
  else if (a?.type === 'runKm') current = state.training?.runKm || 0;
  else if (a?.type === 'aptitudes') current = Object.values(state.aptitude?.months || {}).filter(x => x.completed).length;
  else if (a?.type === 'wake') { current = (state.log?.[addDays(today, -1)]?.blocks?.wake?.status === 'done' ? 1 : 0) + streakOf(state, 'wake', addDays(today, -1)); target = a.days || 30; }
  const pct = Math.max(0, Math.min(100, Math.round(current / (target || 1) * 100)));
  return { current: Math.round(current * 100) / 100, target, pct };
}

export function streakOf(state, id, date) {
  let n = 0; let d = date;
  if (!(state.log?.[d]?.blocks?.[id]?.status === 'done')) d = addDays(d, -1);
  while (state.log?.[d]?.blocks?.[id]?.status === 'done') { n++; d = addDays(d, -1); }
  return n;
}

// ───────────────────────── captura rápida ─────────────────────────
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function parseCapture(text, state, today) {
  const raw = text.trim(); const t = norm(raw);
  if (/^(salgo|fiesta|me voy de fiesta)/.test(t)) return { kind: 'party' };
  if (/^(objetivo|meta)[: ]/.test(t)) return { kind: 'goal', title: raw.replace(/^(objetivo|meta)[: ]\s*/i, '') };
  // proyecto: "novela 800 palabras"
  for (const p of state.projects || []) {
    const keys = [p.name, ...(p.aliases || [])].map(norm);
    if (keys.some(k => t.startsWith(k + ' ') || t === k)) {
      const num = t.match(/(\d+(?:[.,]\d+)?)/); return { kind: 'projectLog', projectId: p.id, text: raw, value: num ? Number(num[1].replace(',', '.')) : null };
    }
  }
  let type = 'tarea';
  if (/\b(examen|final)\b/.test(t)) type = 'examen'; else if (/\b(parcial|test|quiz|control)\b/.test(t)) type = 'parcial';
  else if (/\b(entrega|entregar|trabajo|practica|presentacion|ensayo)\b/.test(t)) type = 'entrega';
  // asignatura
  let subject = null;
  for (const s of state.subjects || []) { if ([s.name, ...(s.aliases || [])].map(norm).some(a => t.includes(a))) { subject = s.name; break; } }
  // fecha
  let date = null; const y0 = Number(today.slice(0, 4));
  let m = t.match(/(\d{1,2})\s*(?:de\s*)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)/);
  if (m) { const mi = MONTHS.indexOf(m[2] === 'setiembre' ? 'septiembre' : m[2]); date = `${y0}-${String(mi + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; if (date < today) date = `${y0 + 1}${date.slice(4)}`; }
  if (!date && (m = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/))) { let yy = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : y0; date = `${yy}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; if (!m[3] && date < today) date = `${yy + 1}${date.slice(4)}`; }
  if (!date && /pasado manana/.test(t)) date = addDays(today, 2);
  if (!date && /\bmanana\b/.test(t)) date = addDays(today, 1);
  if (!date && /\bhoy\b/.test(t)) date = today;
  if (!date && (m = t.match(/en (\d+) dias/))) date = addDays(today, Number(m[1]));
  if (!date && /semana que viene|proxima semana/.test(t)) date = addDays(mondayOf(today), 7);
  if (!date) { const dn = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']; for (let i = 0; i < 7; i++) if (new RegExp('\\b' + dn[i] + '\\b').test(t)) { let delta = (i + 1 - isoDow(today) + 7) % 7 || 7; date = addDays(today, delta); break; } }
  const tm = t.match(/\b(?:a las\s*)?(\d{1,2})[:h](\d{2})\b/);
  const time = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : null;
  if (!date) date = type === 'tarea' ? addDays(today, 1) : null;
  return { kind: 'task', type, subject, date, time, title: raw };
}

// ───────── acciones compartidas (app, Siri y servidor) ─────────
export function setBlock(state, date, id, status, extra = {}) {
  state.log ??= {}; const L = (state.log[date] ??= { blocks: {} }); L.blocks ??= {};
  if (!status) delete L.blocks[id]; else L.blocks[id] = { status, at: Date.now(), ...extra };
}

export function applyCapture(state, x, date) {
  if (x.kind === 'party') { (state.log ??= {}); (state.log[date] ??= { blocks: {} }).party = true; return 'Apuntado: noche fuera. Mañana, modo post-fiesta.'; }
  if (x.kind === 'goal') { (state.goals ??= []).push({ id: uid(), title: x.title, faction: 'personal', unit: '', target: 1, current: 0 }); return `Objetivo añadido: ${x.title}.`; }
  if (x.kind === 'projectLog') {
    const p = state.projects.find(p => p.id === x.projectId); (p.log ??= []).push({ date, text: x.text, value: x.value });
    if (p.metric && x.value) p.metric.current = (p.metric.current || 0) + x.value;
    return `Avance registrado en ${p.name}.`;
  }
  const t = { id: uid(), type: x.type, subject: x.subject, title: x.title, date: x.date || addDays(date, 7), time: x.time, created: date };
  (state.tasks ??= []).push(t);
  const what = `${x.type[0].toUpperCase() + x.type.slice(1)} de ${x.subject || x.title}`;
  const when = `${x.date ? ' el ' + prettyDate(t.date, { dow: false }) : ' (sin fecha: te lo pregunto en el cierre del día)'}${x.time ? ' a las ' + x.time : ''}`;
  const extra = ['examen', 'parcial'].includes(x.type) ? ` Te he repartido ${examSessions(state, t).length} sesiones de estudio.` : '';
  return `Guardado: ${what}${when}.${extra}`;
}

const RUN_RE = /run|running|carrera|correr|treadmill|trail/i;
const WALK_RE = /walk|caminar|hiking|senderismo/i;
// Entrenos registrados por Whoop (y por Strava si está sincronizado con Whoop)
export function applyWhoopWorkouts(state, whoop) {
  let changed = false;
  for (const w of whoop?.workouts || []) {
    const isRun = RUN_RE.test(w.sport || ''), isWalk = WALK_RE.test(w.sport || '');
    const key = `${isRun ? 'run' : 'gym'}:whoop:${w.id || w.date + '-' + w.startMin}`;
    if (state.log?.[w.date]?.blocks?.[key]) continue;
    const plan = buildDay(state, w.date, {});
    const b = plan.blocks.find(b => !isDoneLike(b.status) && (isRun ? b.kind === 'run' : isWalk ? b.kind === 'workout' : ['gym', 'workout'].includes(b.kind)));
    const info = { source: 'whoop', sport: w.sport, strain: w.strain, startMin: w.startMin };
    if (b) { setBlock(state, w.date, b.id, 'done', info); setBlock(state, w.date, key, 'linked', info); }
    else setBlock(state, w.date, key, isWalk ? 'linked' : 'done', { ...info, extra: true });
    changed = true;
  }
  return changed;
}

export function voiceNow(state, n, ctx = {}) {
  const p = buildDay(state, n.date, ctx); const { cur, next } = currentBlock(p, n.min); const pr = dayProgress(p);
  let s = `Son las ${fmt(n.min)}. `;
  s += cur ? `Ahora toca ${cur.title}, hasta las ${fmt(cur.end)}${isDoneLike(cur.status) ? ', y ya está hecho' : ''}. ` : 'Ahora tienes un hueco libre. ';
  if (next) s += `Después, ${next.title} a las ${fmt(next.start)}. `;
  s += `Llevas ${pr.done} de ${pr.total}, un ${pr.pct} por ciento del día.`;
  const pend = p.blocks.filter(b => b.critical && b.checkable && b.end <= n.min && !isDoneLike(b.status));
  if (pend.length) s += ` Tienes ${pend.length === 1 ? 'un crítico pendiente' : pend.length + ' críticos pendientes'}: ${pend.map(b => b.title).join(', ')}.`;
  const lk = lockStatus(state, n, { ...ctx, plan: p });
  if (lk.locked) s += ` El móvil está bloqueado: ${lk.reasons[0].title}.`;
  const exam = (state.tasks || []).filter(t => !t.done && ['examen', 'parcial'].includes(t.type) && t.date >= n.date).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (exam && diffDays(exam.date, n.date) <= 7) s += ` ${exam.type === 'parcial' ? 'Parcial' : 'Examen'} de ${exam.subject || exam.title} en ${diffDays(exam.date, n.date)} días.`;
  return s;
}

export function voiceDone(state, n, ctx = {}) {
  const p = buildDay(state, n.date, ctx);
  const open = p.blocks.filter(b => b.checkable && !isDoneLike(b.status));
  const b = open.find(b => b.start <= n.min && b.end > n.min)
    || open.filter(b => b.end <= n.min && n.min - b.end <= 240).sort((a, c) => c.end - a.end)[0]
    || open.find(b => b.start > n.min && b.start - n.min <= 15);
  if (!b) return { changed: false, text: 'No tienes nada pendiente ahora mismo.' };
  setBlock(state, n.date, b.id, 'done', { source: 'siri' });
  const { next } = currentBlock(buildDay(state, n.date, ctx), n.min);
  const pr = dayProgress(buildDay(state, n.date, ctx));
  return { changed: true, text: `Hecho: ${b.title}. Vas al ${pr.pct} por ciento.${next ? ` Siguiente: ${next.title} a las ${fmt(next.start)}.` : ''}` };
}
