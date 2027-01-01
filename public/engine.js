// LifeOS · motor compartido (navegador y servidor). Sin dependencias.
// v2: todo lo define el usuario. El plan solo existe cuando la semana está planificada y aprobada.

// ───────────────────────── catálogo ─────────────────────────
import { remindersOn, parseReminder, repLabel, REM_RE } from './reminders.js';
import { suppAdvice, suppGate, goalAdvice, spaceSupps, freeSpot } from './bank.js';
// Dieta para unos días concretos (exámenes, viaje, volumen…): manda sobre la de siempre
export function dietOn(s, date) { const x = (s.dietPlan || []).find(p => !s.deleted?.[p.id] && p.from <= date && p.to >= date); return x ? (s.diets || []).find(d => d.id === x.dietId && !s.deleted?.[d.id]) || null : null; }
export const PALETTE = ['#FF6B6B', '#F5A524', '#FACC15', '#4ADE80', '#2DD4BF', '#5AA9FF', '#A78BFA', '#F472B6', '#A1A1AA'];
export const ACCENTS = { Azul: '#0A84FF', Índigo: '#5E5CE6', Morado: '#BF5AF2', Rosa: '#FF375F', Naranja: '#FF9F0A', Verde: '#30D158', Menta: '#63E6E2', Grafito: '#8E8E93' };
export const MODULES = {
  wake:      { name: 'Despertar y sueño', desc: 'Hora de despertar progresiva y hora de dormir' },
  training:  { name: 'Entreno', desc: 'Tus rutinas por día, carrera, core e historial' },
  study:     { name: 'Estudio y exámenes', desc: 'Horario de clases, exámenes y sesiones de estudio' },
  nutrition: { name: 'Nutrición', desc: 'Comidas con foto, dieta, proteína y agua' },
  habits:    { name: 'Hábitos', desc: 'Hábitos diarios con tiempo o comprobación' },
  projects:  { name: 'Proyectos', desc: 'Seguimiento y registro de proyectos personales' },
  finance:   { name: 'Finanzas', desc: 'Ahorro y aportaciones periódicas' },
  aptitude:  { name: 'Habilidad del mes', desc: 'Algo nuevo que aprender cada mes, con su hueco reservado' },
  close:     { name: 'Cierre del día', desc: 'Repaso nocturno y apuntar lo nuevo' },
};
export const MODES = { normal: 'Normal', vacaciones: 'Vacaciones', finde: 'Fin de semana', examen: 'Examen', postfiesta: 'Post-fiesta', viaje: 'Viaje', descanso: 'Descanso' };
export const LOADS = { libre: 'Libre', normal: 'Normal', lleno: 'Lleno' };

export const factionMap = (s) => Object.fromEntries((s?.factions || []).map(f => [f.id, f]));
export const fColor = (s, id) => factionMap(s)[id]?.color || '#8E8E93';
export const fName = (s, id) => factionMap(s)[id]?.name || '';
export const mod = (s, m) => (s?.modules?.[m]?.on ? s.modules[m] : null);
const mf = (s, m) => s?.modules?.[m]?.faction || null;

// ───────────────────────── tiempo ─────────────────────────
export const hm = (s) => { if (typeof s === 'number') return s; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
export const fmt = (min) => { min = Math.round(min); const d = ((min % 1440) + 1440) % 1440; return String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0'); };
const D = (s) => new Date(s + 'T12:00:00Z');
const S = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return S(d); };
export const diffDays = (a, b) => Math.round((D(a) - D(b)) / 86400000);
export const isoDow = (s) => { const g = D(s).getUTCDay(); return g === 0 ? 7 : g; };
export const mondayOf = (s) => addDays(s, 1 - isoDow(s));
export function weekKey(s) {
  const d = D(s); d.setUTCDate(d.getUTCDate() + 4 - isoDow(s));
  const y = d.getUTCFullYear(); const jan1 = new Date(Date.UTC(y, 0, 1, 12));
  return `${y}-W${String(Math.ceil(((d - jan1) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}
export const isoOf = (date, min) => min >= 1440 ? `${addDays(date, Math.floor(min / 1440))}T${fmt(min)}` : `${date}T${fmt(min)}`;
export function logicalNow(n) { return n.min < 240 ? { ...n, date: addDays(n.date, -1), min: n.min + 1440, dow: isoDow(addDays(n.date, -1)) } : n; }
export function localNow(tz = 'Europe/Madrid', d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, min: Number(p.hour) * 60 + Number(p.minute), sec: Number(p.second), dow: isoDow(date) };
}
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DOWS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const DOW_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export function prettyDate(s, opts = {}) {
  const d = D(s); const txt = `${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
  return opts.dow === false ? txt : `${DOWS[isoDow(s) - 1]}, ${txt}`;
}
const hash = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return Math.abs(h); };
const pick = (arr, key) => arr[hash(key) % arr.length];
export const uid = () => Math.random().toString(36).slice(2, 10);

// ───────────────────────── estado y semana ─────────────────────────
export function blockStatus(s, date, id) { return s.log?.[date]?.blocks?.[id]?.status || null; }
export const isDoneLike = (st) => st === 'done' || st === 'excused';
export const startDate = (s) => s?.settings?.startDate || null;
export const isActive = (s, date) => !!s?.setupDone && (!startDate(s) || date >= startDate(s));
export const weekOf = (s, date) => s.weeks?.[weekKey(date)] || null;
// «Lo básico» hasta una fecha: sin entreno, estudio, comidas ni cierre. Solo lo que has pedido y lo que apuntes tú
export const softOn = (s, date) => !!s?.settings?.softUntil && date < s.settings.softUntil;
export const weekApproved = (s, date) => softOn(s, date) || !!s?.settings?.autoWeek || !!weekOf(s, date)?.approved;
export const planningAt = (s) => hm(s.settings?.planningAt || '19:00');
// Semana que toca planificar: el domingo, la siguiente; si la actual no está aprobada, la actual.
export function weekToPlan(s, date) {
  if (isoDow(date) === 7) return { monday: addDays(date, 1), key: weekKey(addDays(date, 1)) };
  return { monday: mondayOf(date), key: weekKey(date), fromDate: date };
}
export function dayInfo(s, date) {
  const w = weekOf(s, date); const d = w?.days?.[date] || {};
  return { load: d.load || 'normal', party: !!(d.party || s.log?.[date]?.party), fixed: d.fixed || [], note: d.note || '', removed: [...(w?.removed?.[date] || []), ...Object.entries(s.skip?.[date] || {}).filter(([, v]) => v).map(([k]) => k)], park: w?.park || [], protect: w?.protect || [], focus: w?.focus || '' };
}
export function activeTerm(s, date) {
  if (!mod(s, 'study')) return null;
  const o = officialDay(s, date); if (o?.holiday || o?.uni) return null;
  return (s.schedule?.terms || []).find(t => date >= t.from && date <= t.to && !(t.breaks || []).some(b => date >= b.from && date <= b.to)) || null;
}
export function examSoon(s, date) {
  return (s.tasks || []).filter(t => !t.done && ['examen', 'parcial'].includes(t.type) && t.date >= date && diffDays(t.date, date) <= (s.settings?.examWindow ?? 2))
    .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}
// El horario de sueño empieza cuando tú digas; si no dices nada, con las clases (si empiezan después que LifeOS)
export function sleepFrom(s) { const f = s.profile?.wake?.from; if (f) return f; const sd = startDate(s); const t = (s.schedule?.terms || []).map(x => x.from).filter(x => x && (!sd || x > sd)).sort()[0]; return t || null; }
export const sleepOn = (s, date) => { const f = sleepFrom(s); return !f || date >= f; };
export function wakeTarget(s, date) {
  const w = s.profile?.wake || {}; if (!sleepOn(s, date)) return hm(w.free || w.startTime || w.target || '09:00'); const target = hm(w.target || '08:00');
  if (!w.startDate || !w.reachBy || date >= w.reachBy) return target;
  const start = hm(w.startTime || w.target);
  if (date <= w.startDate) return start;
  const v = start + (target - start) * (diffDays(date, w.startDate) / diffDays(w.reachBy, w.startDate));
  return Math.round(v / 5) * 5;
}
// datos de Whoop disponibles para todo el motor (la app y el servidor los fijan al cargar)
let WHOOP = null; export const setWhoop = (w) => { WHOOP = w || null; };
const whoopOf = (ctx = {}) => ctx.whoop || WHOOP;
// Datos que registras en LifeOS (lectura, enfoque, ánimo) junto al historial de Whoop y otras apps
let _LS = null; export const bindState = (s) => { _LS = s; };
export function localHist(s) {
  const H = {}; if (!s) return H; const at = (d) => (H[d] ??= {});
  for (const [d, v] of Object.entries(s.reading?.log || {})) at(d).pages = (at(d).pages || 0) + (Number(v) || 0);
  for (const b of s.reading?.books || []) if (b.status === 'done' && b.end && !s.deleted?.[b.id]) at(b.end).booksDone = (at(b.end).booksDone || 0) + 1;
  for (const x of s.focus?.sessions || []) if (!s.deleted?.[x.id]) at(x.date).studyMin = (at(x.date).studyMin || 0) + x.min;
  for (const [d, v] of Object.entries(s.log || {})) { if (v.mood) at(d).mood = v.mood; if (v.energy) at(d).energyLvl = v.energy; }
  for (const m of s.finance?.moves || []) if (['aportacion', 'ahorro'].includes(m.kind) && !s.deleted?.[m.id]) at(m.date).aport = (at(m.date).aport || 0) + (Number(m.amount) || 0);
  for (const x of s.metrics?.weight || []) at(x.date).weight = Number(x.value);
  for (const x of s.metrics?.steps || []) at(x.date).steps = Number(x.value);
  return H;
}
function histOf(ctx = {}) {
  const base = whoopOf(ctx)?.history || {}; const L = localHist(ctx.s || _LS); if (!Object.keys(L).length) return base;
  const H = { ...base }; for (const [d, v] of Object.entries(L)) H[d] = { ...(H[d] || {}), ...v }; return H;
}
export const WHOOP_METRICS = {
  sleepHours: { name: 'Sueño medio', unit: 'h', dir: 'up' }, sleepPerf: { name: 'Rendimiento del sueño', unit: '%', dir: 'up' },
  recovery: { name: 'Recuperación media', unit: '%', dir: 'up' }, hrv: { name: 'VFC media', unit: 'ms', dir: 'up' },
  rhr: { name: 'FC en reposo', unit: 'lpm', dir: 'down' }, strain: { name: 'Esfuerzo medio diario', unit: '', dir: 'up' }, weight: { name: 'Peso', unit: 'kg', dir: 'down', src: 'lifeos' },
  sleepConsistency: { name: 'Consistencia del sueño', unit: '%', dir: 'up' }, steps: { name: 'Pasos', unit: 'pasos/día', dir: 'up' },
  z13: { name: 'Zonas 1–3', unit: 'min/sem', dir: 'up', week: true }, z45: { name: 'Zonas 4–5', unit: 'min/sem', dir: 'up', week: true }, strengthMin: { name: 'Fuerza', unit: 'min/sem', dir: 'up', week: true },
  vo2max: { name: 'VO₂ máx', unit: 'ml/kg/min', dir: 'up', manual: true }, leanMass: { name: 'Masa magra', unit: '%', dir: 'up', manual: true },
  whoopAge: { name: 'WHOOP Age', unit: 'años', dir: 'down', manual: true }, pace: { name: 'Ritmo de envejecimiento', unit: 'x', dir: 'down', manual: true },
  // otras apps (Ajustes → Conexiones) y Atajos. week: suma semanal · year: suma del año · last: último valor
  
  pages: { name: 'Páginas leídas', unit: 'pág/sem', dir: 'up', week: true, src: 'lifeos' }, booksDone: { name: 'Libros terminados', unit: 'libros', dir: 'up', year: true, src: 'lifeos' },
  studyMin: { name: 'Tiempo de enfoque', unit: 'min/sem', dir: 'up', week: true, src: 'lifeos' }, mood: { name: 'Ánimo', unit: '/5', dir: 'up', src: 'lifeos' },
  papers: { name: 'Papers guardados', unit: '/sem', dir: 'up', week: true, src: 'zotero' }, commits: { name: 'Commits', unit: '/sem', dir: 'up', week: true, src: 'github' },
  runKmW: { name: 'Km corriendo', unit: 'km/sem', dir: 'up', week: true, src: 'strava' }, rideKm: { name: 'Km en bici', unit: 'km/sem', dir: 'up', week: true, src: 'strava' },
  spend: { name: 'Gasto', unit: '€/sem', dir: 'down', week: true, src: 'bank' }, income: { name: 'Ingresos', unit: '€/mes', dir: 'up', month: true, src: 'bank' }, balance: { name: 'Saldo en cuenta', unit: '€', dir: 'up', last: true, src: 'bank' },
  portfolio: { name: 'Valor de la cartera', unit: '€', dir: 'up', last: true, src: 'lifeos' }, portfolioRet: { name: 'Rentabilidad de la cartera', unit: '%', dir: 'up', last: true, src: 'lifeos' }, aport: { name: 'Aportado y ahorrado', unit: '€/mes', dir: 'up', month: true, src: 'lifeos' },
  mindful: { name: 'Mindfulness', unit: 'min/sem', dir: 'up', week: true, src: 'atajos' }, spendCard: { name: 'Gasto con Apple Pay', unit: '€/sem', dir: 'down', week: true, src: 'atajos' },
};
export const METRICS = WHOOP_METRICS;
export const SOURCES = { lifeos: 'LifeOS', whoop: 'Whoop', zotero: 'Zotero', github: 'GitHub', strava: 'Strava', bank: 'Banco', trading212: 'Trading 212', atajos: 'Atajos de iPhone', manual: 'Lo apuntas tú' };
export const srcOf = (k) => WHOOP_METRICS[k]?.manual ? 'manual' : (WHOOP_METRICS[k]?.src || 'whoop');
// valor de una métrica para objetivos y widgets, según su tipo
export function metricValue(metric, date, window = 7, ctx = {}) {
  const m = WHOOP_METRICS[metric] || {}; const H = histOf(ctx);
  if (m.week) return weekSum(metric, date, ctx);
  if (m.year || m.month) { const from = m.year ? date.slice(0, 4) + '-01-01' : date.slice(0, 8) + '01'; let t = 0, any = false; for (const [d, v] of Object.entries(H)) if (d >= from && d <= date && v[metric] != null) { t += v[metric]; any = true; } return any ? Math.round(t * 10) / 10 : (Object.keys(H).length ? 0 : null); }
  if (m.last) { const ds = Object.keys(H).filter(d => d <= date && H[d][metric] != null).sort(); return ds.length ? H[ds.at(-1)][metric] : null; }
  return whoopValue(metric, date, window, ctx);
}
// Plantilla con los umbrales que tú diste para WHOOP Healthspan (puedes cambiarlos al crearla)
export const HEALTHSPAN_TEMPLATE = { title: 'Máximo rejuvenecimiento · WHOOP Healthspan', components: [
  { metric: 'sleepConsistency', target: 85 }, { metric: 'sleepHours', target: 7.5, max: 8.5 }, { metric: 'z13', target: 150 }, { metric: 'z45', target: 25 },
  { metric: 'strengthMin', target: 120 }, { metric: 'steps', target: 10000 }, { metric: 'vo2max', target: 55 }, { metric: 'rhr', target: 50 }, { metric: 'leanMass', target: 80 }] };
export function manualValue(s, metric, date) { const l = (s.metrics?.[metric] || []).filter(x => x.date <= date).sort((a, b) => a.date.localeCompare(b.date)); return l.length ? l.at(-1).value : null; }
export function weekSum(metric, date, ctx = {}) {
  const H = histOf(ctx); const mon = mondayOf(date); let sum = 0, any = false;
  const val = (d) => metric === 'strengthMin' && H[d]?.hevyMin != null ? Math.max(H[d].strengthMin || 0, H[d].hevyMin) : H[d]?.[metric];
  for (let d = mon; d <= date; d = addDays(d, 1)) if (val(d) != null) { sum += val(d); any = true; }
  return any ? Math.round(sum) : 0;
}
export function weekAvg(metric, date, weeks = 4, ctx = {}) {
  const H = histOf(ctx); const out = [];
  for (let w = 1; w <= weeks; w++) { const mon = addDays(mondayOf(date), -7 * w); let sum = 0, any = false; for (let i = 0; i < 7; i++) { const v = H[addDays(mon, i)]?.[metric]; if (v != null) { sum += v; any = true; } } if (any) out.push(sum); }
  return out.length ? Math.round(out.reduce((a, b) => a + b, 0) / out.length) : null;
}
export function componentStatus(s, c, date, ctx = {}) {
  const m = WHOOP_METRICS[c.metric] || {}; const down = (c.dir || m.dir) === 'down';
  const meets = (v) => v != null && (down ? v <= c.target : v >= c.target && (c.max == null || v <= c.max));
  if (m.manual) { const v = manualValue(s, c.metric, date); return { ...c, name: m.name, unit: m.unit, value: v, state: v == null ? 'nodata' : meets(v) ? 'ok' : 'behind', manual: true, down }; }
  if (m.week) {
    const week = weekSum(c.metric, date, ctx), avg = weekAvg(c.metric, date, 4, ctx); const elapsed = isoDow(date); const expected = Math.round(c.target * elapsed / 7);
    const pacingBehind = elapsed >= 3 && week < expected * .8;
    return { ...c, name: m.name, unit: m.unit, value: avg ?? week, week, expected, state: avg == null && !week ? 'nodata' : (meets(avg ?? week) && !pacingBehind) ? 'ok' : 'behind', pacingBehind, down };
  }
  const v = (m.last || m.year || m.month) ? metricValue(c.metric, date, 7, ctx) : whoopValue(c.metric, date, c.window || 30, ctx);
  return { ...c, name: m.name, unit: m.unit, value: v, state: v == null ? 'nodata' : meets(v) ? 'ok' : 'behind', down };
}
export function whoopValue(metric, date, window = 7, ctx = {}) {
  const H = histOf(ctx);
  if (metric === 'weight') { const ds = Object.keys(H).filter(d => d <= date && H[d].weight).sort(); return ds.length ? H[ds.at(-1)].weight : (whoopOf(ctx)?.body?.weight ?? null); }
  const vals = []; for (let i = 0; i < window; i++) { const v = H[addDays(date, -i)]?.[metric]; if (v != null) vals.push(v); }
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null;
}
function whoopToday(ctx, date) {
  const w = whoopOf(ctx); if (!w) return {};
  return { recovery: w.recovery?.date === date ? w.recovery : null, sleep: w.sleep?.date === date ? w.sleep : null };
}
// ───────────────────────── calendario oficial (Madrid y Comillas) ─────────────────────────
// Fuentes: Decreto 82/2026 (BOCM 1-10-2026), festivos locales del Ayuntamiento de Madrid y calendario académico Comillas 2026-27 (modificado el 30-11-2026)
export const OFFICIAL = {
  2027: {
    holidays: [
      ['2027-01-01', 'Año Nuevo', 'nacional'], ['2027-01-06', 'Reyes', 'nacional'], ['2027-03-19', 'San José', 'regional'], ['2027-03-25', 'Jueves Santo', 'regional'],
      ['2027-03-26', 'Viernes Santo', 'nacional'], ['2027-05-01', 'Fiesta del Trabajo', 'nacional'], ['2027-05-15', 'San Isidro', 'local'], ['2027-08-16', 'Asunción (trasladada)', 'nacional'],
      ['2027-10-12', 'Fiesta Nacional de España', 'nacional'], ['2027-11-01', 'Todos los Santos', 'nacional'], ['2027-11-09', 'La Almudena', 'local'], ['2027-12-06', 'Día de la Constitución', 'nacional'],
      ['2027-12-08', 'Inmaculada Concepción', 'nacional'], ['2027-12-25', 'Navidad', 'nacional']],
    // Comillas Madrid: días sin clase además de los festivos
    uni: [
      ['2027-01-01', '2027-01-07', 'Vacaciones de Navidad'], ['2027-01-08', '2027-01-15', 'Exámenes del 1er cuatrimestre'], ['2027-02-15', '2027-02-15', 'No lectivo (Comillas)'],
      ['2027-03-22', '2027-03-29', 'Semana Santa'], ['2027-04-30', '2027-04-30', 'No lectivo (Comillas)'], ['2027-05-03', '2027-05-21', 'Exámenes · convocatoria ordinaria'],
      ['2027-06-10', '2027-06-30', 'Exámenes · convocatoria extraordinaria'], ['2027-07-23', '2027-08-31', 'Vacaciones de verano']],
    uniMarks: [['2027-01-28', 'Día de la Comunidad Universitaria'], ['2027-09-01', 'Empiezan las clases del curso 2027-28']],
    // Santos y fechas señaladas (no son festivos)
    saints: [['2027-01-17', 'San Antonio Abad'], ['2027-01-28', 'Santo Tomás de Aquino'], ['2027-02-02', 'La Candelaria'], ['2027-02-03', 'San Blas'], ['2027-02-10', 'Miércoles de Ceniza'],
      ['2027-02-14', 'San Valentín'], ['2027-03-19', 'Día del Padre'], ['2027-03-21', 'Domingo de Ramos'], ['2027-03-28', 'Domingo de Resurrección'], ['2027-04-23', 'San Jorge · Día del Libro'],
      ['2027-05-02', 'Día de la Comunidad de Madrid · Día de la Madre'], ['2027-05-16', 'Pentecostés'], ['2027-05-27', 'Corpus Christi'], ['2027-06-24', 'San Juan'], ['2027-06-29', 'San Pedro y San Pablo'],
      ['2027-07-25', 'Santiago Apóstol'], ['2027-07-31', 'San Ignacio de Loyola'], ['2027-08-15', 'La Asunción'], ['2027-08-10', 'San Lorenzo'], ['2027-11-02', 'Difuntos'],
      ['2027-12-03', 'San Francisco Javier'], ['2027-12-24', 'Nochebuena'], ['2027-12-28', 'Santos Inocentes'], ['2027-12-31', 'Nochevieja']],
  },
};
// Lugares: los pones tú (nombre, dirección, minutos de ida y de vuelta). Nada se calcula a ojo.
export const placeOf = (s, id) => id ? (s.places || []).find(p => p.id === id && !s.deleted?.[p.id]) || null : null;
export const evPlace = (s, x) => placeOf(s, x?.placeId) || (x?.where?.name ? { address: x.where.name, ...x.where } : null);
export const mapsUrl = (p) => p?.address ? `https://maps.apple.com/?daddr=${encodeURIComponent(p.address)}` : null;
// Duración de una sesión según tu rutina: series × (trabajo + descanso) + calentamiento. Los básicos descansan más.
const BIG = /sentadilla|peso muerto|press banca|press militar|dominad|remo|hip thrust|zancad|prensa|squat|deadlift|bench/i;
export function routineMinutes(r) {
  if (!r) return null; if (Number(r.min)) return Number(r.min); const ex = r.exercises || []; if (!ex.length) return null;
  let sec = 8 * 60; for (const e of ex) { const m = String(e).match(/(\d+)\s*[x×]\s*(\d+)/i); const sets = m ? Math.min(10, Number(m[1])) : 3; const big = BIG.test(e); sec += sets * ((big ? 50 : 40) + (big ? 150 : 90)) + 60; }
  return Math.round(sec / 60 / 5) * 5;
}
// Un ejercicio escrito como «Press banca 3x8-10 40 kg» → nombre, series, repeticiones y peso de partida
export function exOf(e) {
  const m = String(e).match(/^(.*?)[\s,]+(\d+)\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:[\s,]+(\d+(?:[.,]\d+)?)\s*kg)?(.*)$/i); if (!m) return { name: String(e).trim(), sets: null, lo: null, hi: null, kg: null, rest: '' };
  return { name: m[1].trim(), sets: Math.min(10, Number(m[2])), lo: Number(m[3]), hi: Number(m[4] || m[3]), kg: m[5] ? Number(m[5].replace(',', '.')) : null, rest: m[6].trim() };
}
export function lastSetsOf(s, e) { const n = norm(exOf(e).name); for (const x of [...(s.training?.sessions || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)))) { const y = x.exercises?.find(z => norm(exOf(z.name).name) === n); if (y?.sets?.length) return y.sets; } return null; }
// Peso de hoy según lo que has cumplido: subes al llegar al tope de repeticiones en todas las series, repites si aún no,
// bajas un 10 % si te quedas corto dos veces seguidas con el mismo peso, y vuelves más suave tras más de dos semanas parado
const num0 = (v) => Number(String(v ?? '').replace(',', '.')) || 0, kgT = (v) => String(v).replace('.', ',');
export function exHist(s, e) { const n = norm(exOf(e).name); return (s.training?.sessions || []).map(x => ({ date: x.date, sets: x.exercises?.find(z => norm(exOf(z.name).name) === n)?.sets })).filter(x => x.sets?.length).sort((a, b) => String(b.date).localeCompare(String(a.date))); }
export function exLoad(s, e, date) {
  const x = exOf(e); const H = exHist(s, e); const L = H[0]?.sets; const rng = x.lo ? (x.hi !== x.lo ? `${x.lo}-${x.hi}` : `${x.lo}`) : '';
  if (!L) return { ...x, last: null, up: false, dir: 0, tip: x.kg ? `Empieza con ${kgT(x.kg)} kg` : /dominada|fondos|flexion/i.test(x.name) ? '' : `Elige un peso con el que llegues a ${rng || 'tus repeticiones'} dejando una o dos en reserva` };
  const top = (S) => Math.max(...S.map(z => num0(z.kg))); const kg = top(L); const full = !!x.hi && L.length >= (x.sets || 1) && L.every(z => num0(z.reps) >= x.hi && num0(z.kg) >= kg);
  const low = (S) => !!x.lo && S.filter(z => num0(z.reps) < x.lo).length > S.length / 2; const step = /mancuern|martillo|lateral/i.test(x.name) ? (kg >= 10 ? 2 : 1) : kg >= 80 ? 5 : kg >= 15 ? 2.5 : 1; const rd = (v) => Math.max(1, Math.round(v * 2) / 2);
  const gap = date ? diffDays(date, H[0].date) : 0;
  if (!kg) return { ...x, last: L, up: false, dir: 0, tip: full ? 'Llegaste al tope: añade lastre o una serie' : 'Busca una repetición más que la última vez' };
  if (gap > 14) return { ...x, last: L, up: false, dir: -1, kg: rd(kg * .9), tip: `Llevas ${gap} días sin hacerlo: vuelve con ${kgT(rd(kg * .9))} kg` };
  if (full) return { ...x, last: L, up: true, dir: 1, kg: kg + step, tip: `Sube a ${kgT(kg + step)} kg` };
  if (low(L) && H[1] && low(H[1].sets) && top(H[1].sets) >= kg) return { ...x, last: L, up: false, dir: -1, kg: rd(kg * .9), tip: `Dos veces corto: baja a ${kgT(rd(kg * .9))} kg` };
  return { ...x, last: L, up: false, dir: 0, kg, tip: low(L) ? `Repite ${kgT(kg)} kg hasta llegar a ${x.lo}` : `Repite ${kgT(kg)} kg y busca una repetición más` };
}
export function exText(s, e, date) { const x = exLoad(s, e, date); if (!x.sets) return String(e); return `${x.name} ${x.sets}×${x.lo}${x.hi !== x.lo ? '-' + x.hi : ''}${x.kg ? `, ${String(x.kg).replace('.', ',')} kg${x.dir > 0 ? ' (sube)' : x.dir < 0 ? ' (baja)' : ''}` : ''}${x.rest ? ' ' + x.rest : ''}`; }
// Horario del gimnasio: entre semana, fin de semana y festivos, y los días que cierra. Sin horario puesto, no limita nada
export function gymOpen(s, date) {
  const H = s.training?.gymHours; if (!H) return { from: 0, to: 1440 * 2 }; if ((H.closed || []).includes(date.slice(5))) return null;
  const h = isoDow(date) >= 6 || officialDay(s, date)?.holiday ? H.weekend || H.week : H.week; return h ? { from: hm(h[0]), to: hm(h[1]) } : { from: 0, to: 2880 };
}
const MUSC = { pierna: /prensa|sentadilla|hack|femoral|rumano|gemelo|pierna|cu[aá]dric|aductor|abductor|hip/i, pecho: /press (banca|inclin|plano|cerrado)|pec ?deck|apertura|cruce/i, espalda: /remo|jal[oó]n|dominad|pulldown/i, hombro: /lateral|militar|hombro|posterior|face/i, brazo: /curl(?! femoral)|tr[ií]ceps|martillo/i };
const musclesIn = (r) => Object.keys(MUSC).filter(k => (r?.exercises || []).some(e => MUSC[k].test(e)));
// Rutinas de esta semana que no has hecho, primero la que trabaja lo que aún no has tocado
export function missedGym(s, date) {
  const miss = [], cov = new Set(); let extra = 0; const sd = [startDate(s), s.settings?.softUntil].filter(Boolean).sort().at(-1); const comp = [];
  for (let d = mondayOf(date); d < date; d = addDays(d, 1)) {
    if (sd && d < sd) continue; const B = s.log?.[d]?.blocks || {}; const t = trainingFor(s, isoDow(d)); const rid = t?.startsWith('r:') ? t.slice(2) : null;
    if (rid) { if (isDoneLike(B.gym?.status)) { if (B.gym.status === 'done') musclesIn(routineById(s, rid)).forEach(m => cov.add(m)); } else miss.push({ date: d, id: rid }); }
    for (const [id, v] of Object.entries(B)) if (v.status === 'done' && (id === 'comp:gym' || id.startsWith('gym:'))) v.routineId ? comp.push(v.routineId) : extra++;
  }
  for (const c of comp) { const i = miss.findIndex(m => m.id === c); if (i >= 0) { musclesIn(routineById(s, c)).forEach(m => cov.add(m)); miss.splice(i, 1); } }
  const sc = (m) => musclesIn(routineById(s, m.id)).filter(k => !cov.has(k)).length;
  return miss.sort((a, b) => sc(b) - sc(a) || a.date.localeCompare(b.date)).slice(extra);
}
const gTravelOf = (s) => !!placeOf(s, s.training?.gymPlaceId);
// Misa: domingos y fiestas de precepto en España (calendario de la Conferencia Episcopal). Horario publicado por la parroquia de San Fernando
const PRECEPTO = { '01-01': 'Santa María, Madre de Dios', '01-06': 'Epifanía del Señor', '03-19': 'San José', '07-25': 'Santiago Apóstol', '08-15': 'Asunción de la Virgen', '11-01': 'Todos los Santos', '12-08': 'Inmaculada Concepción', '12-25': 'Natividad del Señor' };
export function massOn(s, date) {
  if (!s.mass?.on) return null; const name = PRECEPTO[date.slice(5)] || null; if (!name && isoDow(date) !== 7) return null;
  const y = date.slice(0, 4); let a = `${y}-06-30`; while (isoDow(a) !== 1) a = addDays(a, -1); let b = `${y}-09-01`; while (isoDow(b) !== 6) b = addDays(b, 1); const summer = date >= a && date <= b;
  const o = officialDay(s, date); const t = activeTerm(s, date); const school = isoDow(date) <= 5 && !o?.holiday && !!t?.blocks.some(x => x.dow === isoDow(date)); // lectivo: por la mañana; si no, por la tarde
  return { name, at: school ? (summer ? ['12:30', '20:00'] : ['08:30', '12:30', '19:00']) : summer ? ['20:00', '13:00', '12:00'] : ['19:00', '13:00', '12:00', '11:00'] };
}
export function officialDay(s, date) {
  const C = OFFICIAL[Number(date.slice(0, 4))]; const set = s.settings?.official || {}; if (!C || set.on === false) return null;
  const h = C.holidays.find(x => x[0] === date && (x[2] !== 'local' || set.local !== false));
  const u = set.uni !== false ? C.uni.find(x => date >= x[0] && date <= x[1]) : null; const um = set.uni !== false ? C.uniMarks.find(x => x[0] === date) : null;
  const st = set.saints !== false ? C.saints.filter(x => x[0] === date).map(x => x[1]) : [];
  if (!h && !u && !um && !st.length) return null;
  return { holiday: h ? { name: h[1], scope: h[2] } : null, uni: u ? { name: u[2] } : null, mark: um ? um[1] : null, saints: st };
}
const term0 = (s, date) => (s.schedule?.terms || []).some(t => date >= t.from && date <= t.to);
export function officialList(s, from, to) { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) { const o = officialDay(s, d); if (o) out.push({ date: d, ...o }); } return out; }

export function dayMode(s, date, ctx = {}) {
  const o = s.overrides?.[date]?.mode; if (o) return o;
  { const t = tripOn(s, date); if (t && !(t.from === date && t.start && t.from !== t.to) && !(t.from === t.to && t.start)) return 'viaje'; } // si sales a una hora, hasta entonces el día es normal
  if (mod(s, 'study') && examSoon(s, date)) return 'examen';
  if (dayInfo(s, addDays(date, -1)).party) return 'postfiesta';
  const { sleep } = whoopToday(ctx, date);
  if (sleep?.startMin >= 180 && sleep.startMin < 600) return 'postfiesta';
  if (isoDow(date) >= 6 || officialDay(s, date)?.holiday) return 'finde';
  return activeTerm(s, date) ? 'normal' : 'vacaciones';
}

// ───────────────────────── rutinas de ejemplo (solo si el usuario las copia) ─────────────────────────
export const TEMPLATES = {
  Push: ['Press banca', 'Press militar', 'Press inclinado mancuernas', 'Elevaciones laterales', 'Fondos', 'Tríceps en polea'],
  Pull: ['Dominadas', 'Remo con barra', 'Jalón al pecho', 'Face pull', 'Curl bíceps', 'Curl martillo'],
  Piernas: ['Sentadilla', 'Peso muerto rumano', 'Prensa', 'Curl femoral', 'Gemelos'],
  'Torso': ['Press banca inclinado', 'Remo en polea', 'Press Arnold', 'Dominadas', 'Rueda abdominal'],
  'Full body': ['Sentadilla', 'Press banca', 'Remo', 'Press militar', 'Plancha'],
  'Core en casa': ['Crunch 3×20', 'Plancha 3×45 s', 'Elevación de piernas 3×15', 'Russian twist 3×20', 'Hollow hold 3×30 s'],
};
const LIGHT = { mobility: 'Paseo 20 min y movilidad', walk: 'Caminar 30 min', zone2: 'Cardio suave 30 min (zona 2)' };

// ───────────────────────── planificador ─────────────────────────
function makeWindows(busy, from, to) {
  const b = busy.filter(x => x.end > from && x.start < to).sort((a, c) => a.start - c.start);
  const out = []; let cur = from;
  for (const x of b) { if (x.start > cur) out.push({ start: cur, end: x.start }); cur = Math.max(cur, x.end); }
  if (cur < to) out.push({ start: cur, end: to });
  return out;
}
function placeIn(windows, dur, opts = {}) {
  const gap = 5; const list = opts.late ? [...windows].reverse() : windows;
  for (const w of list) {
    const lo = Math.max(w.start, opts.minStart ?? -Infinity), hi = Math.min(w.end, opts.maxEnd ?? Infinity);
    if (hi - lo < dur) continue;
    const start = opts.late ? hi - dur : lo, end = start + dur;
    const i = windows.indexOf(w); const rep = [];
    if (start - gap - w.start >= 10) rep.push({ start: w.start, end: start - gap });
    if (w.end - (end + gap) >= 10) rep.push({ start: end + gap, end: w.end });
    windows.splice(i, 1, ...rep);
    return { start, end };
  }
  return null;
}
export function routineById(s, id) { return (s.training?.routines || []).find(r => r.id === id) || null; }
function trainingFor(s, dow) { return s.training?.days?.[dow] || null; } // 'run' | 'r:<id>' | null
function weekStats(s, date) {
  const mon = mondayOf(date); const st = { gym: 0, run: 0, core: 0, gymPlan: 0, runPlan: 0, corePlan: 0 };
  const sd0 = [startDate(s), s.settings?.softUntil].filter(Boolean).sort().at(-1);
  for (let d = mon; d < date; d = addDays(d, 1)) {
    if (sd0 && d < sd0) continue; const dow = isoDow(d); const t = trainingFor(s, dow);
    if (t?.startsWith('r:')) st.gymPlan++; if (t === 'run') st.runPlan++; if ((s.training?.coreDays || []).includes(dow)) st.corePlan++;
    for (const [id, v] of Object.entries(s.log?.[d]?.blocks || {})) {
      if (v.status !== 'done') continue;
      if (id === 'gym' || id.startsWith('gym:') || id === 'comp:gym') st.gym++;
      else if (id === 'run' || id.startsWith('run:')) st.run++;
      else if (id === 'core' || id === 'comp:core') st.core++;
    }
  }
  return st;
}
export function examSessions(s, task) {
  const n = task.sessions || (task.type === 'parcial' ? 4 : 6); const span = task.span || 14; const out = [];
  for (let i = 0; i < n; i++) {
    let d = addDays(task.date, -Math.max(1, Math.round((n - i) * span / n)));
    while (out.includes(d)) d = addDays(d, 1);
    if (d < task.date) out.push(d);
  }
  return out;
}
// Asignaturas que tuviste ese día de clase (cuenta festivos, días sin clase y cambios sueltos)
function taughtOn(s, d) { const t = activeTerm(s, d); const C = s.classChanges?.[d] || {}; if (startDate(s) && d < startDate(s)) return []; return [...new Set([...(t && !C._all ? t.blocks.filter(b => b.dow === isoDow(d) && !C[`class:${b.subject}:${b.start}`]?.off).map(b => b.subject) : []), ...(C._extra || []).map(x => x.subject)])]; }
const gradeOf = (s, name) => { const sb = (s.grades?.subjects || []).find(x => !s.deleted?.[x.id] && norm(x.name) === norm(name)); return sb ? { sb, g: subjectGrade(sb) } : null; };
// Cuánto te falta en una asignatura: nota que necesitas en lo que queda (o tu media, si no hay porcentajes) frente a tu meta
function gapOf(s, name) { const x = gradeOf(s, name); if (!x || x.g.cur == null) return null; return x.g.need != null ? x.g.need - x.g.target : x.g.target - x.g.cur; }
// Repaso: 30 min de base; por cada punto que te falte, 10 más; por cada punto que te sobre, 10 menos. Entre 15 y 60
export function reviewMin(s, name) { const base = Number(s.settings?.reviewMin) || 30; const g = gapOf(s, name); return g == null ? base : Math.max(15, Math.min(60, Math.round((base + g * 10) / 5) * 5)); }
function weakSubject(s) { const L = (s.grades?.subjects || []).filter(x => !s.deleted?.[x.id]).map(x => ({ name: x.name, gap: gapOf(s, x.name) })).filter(x => x.gap != null && x.gap > 0).sort((a, b) => b.gap - a.gap); return L[0] || null; }
// Lo que toca repasar hoy: lo de ayer; el lunes, lo del viernes que no repasaras el sábado
export function dayReviews(s, date) {
  if (!mod(s, 'study')) return []; const y = addDays(date, -1); let L = taughtOn(s, y).map(n => ({ n, d: y }));
  if (isoDow(date) === 1) { const f = addDays(date, -3); L.push(...taughtOn(s, f).filter(n => ![addDays(date, -2), addDays(date, -1)].some(d => isDoneLike(blockStatus(s, d, `study:rep:${norm(n)}`)))).map(n => ({ n, d: f }))); }
  return L.map(x => ({ id: `study:rep:${norm(x.n)}`, title: x.n, detail: `Repaso de la clase del ${DOWS[isoDow(x.d) - 1].toLowerCase()}`, subject: x.n, min: reviewMin(s, x.n), gap: gapOf(s, x.n) ?? 0 })).sort((a, b) => b.gap - a.gap);
}
function studyQueue(s, date, mode, exam) {
  const q = [];
  if (exam && exam.date === date) q.push({ id: `study:x:${exam.id}:final`, title: `Repaso final · ${exam.subject || exam.title}`, detail: `${exam.type}${exam.time ? ' a las ' + exam.time : ' hoy'}`, critical: true, maxEnd: exam.time ? hm(exam.time) - 15 : undefined });
  else if (exam && exam.date > date) {
    for (let i = 1; i <= 4; i++) q.push({ id: `study:x:${exam.id}:${i}`, title: `Estudio · ${exam.subject || exam.title}`, detail: `${exam.date === date ? 'Repaso final' : 'Preparación'} · ${exam.type} el ${prettyDate(exam.date)}`, critical: i <= 2 });
  }
  for (const t of s.tasks || []) {
    if (t.done || !['examen', 'parcial'].includes(t.type) || t.date <= date || t === exam) continue;
    const days = examSessions(s, t); const i = days.indexOf(date);
    if (i >= 0) q.push({ id: `study:${t.id}:${i + 1}`, title: `Estudio · ${t.subject || t.title}`, detail: `Sesión ${i + 1}/${days.length} · ${t.type} el ${prettyDate(t.date, { dow: false })}`, critical: true });
  }
  for (const t of (s.tasks || []).filter(t => !t.done && ['entrega', 'trabajo'].includes(t.type) && t.date && t.date >= date && diffDays(t.date, date) <= 7).sort((a, b) => a.date.localeCompare(b.date)))
    q.push({ id: `task:${t.id}`, title: `${t.type === 'tarea' ? 'Tarea' : 'Entrega'} · ${t.subject || t.title}`, detail: `${t.subject ? t.title + ' · ' : ''}${t.date === date ? 'hoy' : 'para el ' + prettyDate(t.date, { dow: false })}`, critical: diffDays(t.date, date) <= 1, taskId: t.id });
  if (activeTerm(s, date) && !dayReviews(s, date).length) { const w = weakSubject(s); q.push({ id: 'study:libre', title: w ? w.name : 'Estudio', detail: w ? 'La que más lo necesita según tus notas' : 'Apuntes al día y ejercicios', min: w ? reviewMin(s, w.name) : 50 }); }
  return q;
}

function planningBlock(s, date, at) {
  return { id: 'plan', kind: 'plan', start: at, end: at + 20, title: isoDow(date) === 7 ? 'Planificar la semana' : 'Planifica esta semana', detail: '¿Cómo se presenta? Exámenes, días cargados y foco', faction: null, critical: true, checkable: true, url: '#/plan' };
}

// Horas de sueño: las que pide Whoop (la última noche para hoy, la media de dos semanas para más adelante) o las que hayas puesto
export function sleepWant(s, date, ctx = {}) {
  const P = s.profile || {}; const own = Number(P.sleepHours) || 8; if (!P.sleepAuto) return own; const H = whoopOf(ctx)?.history || {}; const L = Object.keys(H).filter(d => d <= date && H[d].sleepNeed && diffDays(date, d) <= 60).sort(); if (!L.length) return own;
  const last = L.at(-1); const v = diffDays(date, last) <= 1 ? H[last].sleepNeed : L.slice(-14).reduce((a, d) => a + H[d].sleepNeed, 0) / Math.min(14, L.length); return Math.max(7, Math.min(10, v));
}
export function buildDay(s, date, ctx = {}) {
  const base = { date, blocks: [], notes: [], wake: null, bed: null, nextWake: null, unplaced: [] };
  if (!isActive(s, date)) return { ...base, mode: 'pausa', paused: true };
  if (!ctx.preview && !weekApproved(s, date)) {
    const at = isoDow(date) === 7 ? planningAt(s) : Math.max(hm('09:00'), ctx.nowMin ?? 0);
    const b = { ...planningBlock(s, date, at), checkable: false };
    return { ...base, mode: 'sinplan', unplanned: true, blocks: [b] };
  }
  const soft = softOn(s, date); if (soft) { const M = { ...(s.modules || {}) }; for (const k of ['training', 'study', 'nutrition', 'close', 'projects', 'wake']) M[k] = { ...(M[k] || {}), on: false }; s = { ...s, modules: M }; }
  const P = s.profile || {}; const T = s.training || {}; const dow = isoDow(date);
  const info = dayInfo(s, date); const mode = dayMode(s, date, ctx);
  const exam = mode === 'examen' ? examSoon(s, date) : null;
  const ad = ctx._base || soft ? { bedShift: 0, easy: false, cardio: false, habits: new Set(), extra: null, notes: [] } : goalAdaptations(s, date, ctx);
  const light = info.load === 'lleno' || ['postfiesta', 'viaje', 'descanso'].includes(mode);
  const parked = (m) => info.park.includes(m);
  const term = mode === 'viaje' ? null : activeTerm(s, date);
  const { recovery, sleep } = whoopToday(ctx, date);
  const red = recovery && recovery.score < 34, green = recovery && recovery.score >= 67;
  const blocks = []; const notes = [];
  const gone = new Set(info.removed), out = (id) => gone.has(id) || (/^(go|back):/.test(id) && ['', 'rec:', 'exam:'].some(k => gone.has(k + id.replace(/^(go|back):/, '')))) || (/:after$/.test(id) && gone.has(id.slice(0, -6)));
  const push = (b) => { if (out(b.id)) return null; blocks.push({ checkable: true, critical: false, ...b }); return b; };
  const commute = Number(P.commuteMin) || 0, buffer = commute ? (P.commuteBuffer ?? 10) : 0;

  if (exam && !soft) notes.push(`Modo examen: ${exam.subject || exam.title} el ${prettyDate(exam.date)}. Lo demás se recorta.`);
  if (info.load === 'lleno') notes.push('Día lleno: solo lo imprescindible.');
  if (info.note) notes.push(info.note);

  // 1) bloques fijos
  const fixed = [];
  const CC = s.classChanges?.[date] || {};
  if (term && !CC._all) for (const c of term.blocks.filter(b => b.dow === dow)) { const cid = `class:${c.subject}:${c.start}`; const ch = CC[cid]; if (ch?.off) continue;
    fixed.push({ id: cid, kind: 'class', start: hm(ch?.start || c.start), end: hm(ch?.end || c.end), title: c.subject, detail: [ch ? 'Cambio de hoy' : '', ch?.room || c.room || ''].filter(Boolean).join(' · '), faction: mf(s, 'study'), checkable: false, place: 'uni', changed: !!ch }); }
  for (const x of CC._extra || []) fixed.push({ id: `class:x:${x.id}`, kind: 'class', start: hm(x.start), end: hm(x.end), title: x.subject, detail: ['Clase extra', x.room].filter(Boolean).join(' · '), faction: mf(s, 'study'), checkable: false, place: 'uni', changed: true });
  if (mode !== 'viaje') for (const r of s.recurring || []) {
    if (!r.days?.includes(dow) || (r.from && date < r.from) || (r.to && date > r.to)) continue;
    const st = hm(r.start), en = hm(r.end); const pl = evPlace(s, r); const goM = pl ? Number(pl.go) || 0 : Number(r.commuteMin) || 0, backM = pl ? Number(pl.back ?? pl.go) || 0 : Number(r.commuteMin) || 0;
    if (goM) fixed.push({ id: `go:${r.id}`, kind: 'commute', start: st - goM, end: st, title: `Ir a ${pl?.name || r.title}`, detail: `${goM} min${pl?.address ? ' · ' + pl.address : ''}`, faction: r.faction, checkable: false, url: mapsUrl(pl) });
    fixed.push({ id: `rec:${r.id}`, kind: 'fixed', start: st, end: en, title: r.title, detail: r.detail || (pl ? pl.name : ''), url: mapsUrl(pl) || undefined, faction: r.faction, critical: !!r.critical, checkable: !!r.critical || !!r.check, quick: !!r.check && !pl });
    if (backM) fixed.push({ id: `back:${r.id}`, kind: 'commute', start: en, end: en + backM, title: 'Vuelta', detail: `${backM} min`, faction: r.faction, checkable: false });
  }
  for (const t of s.trips || []) { if (s.deleted?.[t.id] || date < t.from || date > t.to) continue; const a = date === t.from && t.start ? hm(t.start) : null, b = date === t.to && t.end ? hm(t.end) : null;
    if (a != null) for (let i = fixed.length - 1; i >= 0; i--) if (fixed[i].end > a) fixed.splice(i, 1); // desde que sales, ni clases ni fijos
    if (a != null) fixed.push({ id: `trip:${t.id}`, kind: 'fixed', trip: true, start: a, end: b != null && b > a ? b : 23 * 60, title: `Viaje a ${t.dest}`, faction: t.faction || null, checkable: false }); else if (b != null) fixed.push({ id: `trip:${t.id}`, kind: 'fixed', trip: true, start: Math.max(0, b - 60), end: b, title: `Vuelta de ${t.dest}`, faction: t.faction || null, checkable: false }); }
  for (const f of info.fixed) fixed.push({ id: `wk:${f.id}`, kind: 'fixed', start: hm(f.start), end: hm(f.end || f.start) || hm(f.start) + 60, title: f.title, faction: f.faction || null, checkable: false });
  for (const t of s.tasks || []) if (!t.done && t.date === date && t.time && t.leave && ['examen', 'parcial'].includes(t.type)) { const up = placeOf(s, P.uniPlaceId), bk = Number(up?.back ?? up?.go) || 0, en = hm(t.time) + (t.duration || t.minutes || 120);
    fixed.push({ id: `go:${t.id}`, kind: 'commute', start: hm(t.leave), end: hm(t.time), title: 'Salir hacia el examen', detail: 'Con margen para aparcar', faction: mf(s, 'study'), checkable: false, url: mapsUrl(up) }); if (bk) fixed.push({ id: `back:${t.id}`, kind: 'commute', start: en, end: en + bk, title: 'Vuelta', detail: `${bk} min`, faction: mf(s, 'study'), checkable: false }); }
  for (const t of s.tasks || []) if (!t.done && t.date === date && t.time && ['examen', 'parcial'].includes(t.type))
    fixed.push({ id: `exam:${t.id}`, kind: 'exam', start: hm(t.time), end: hm(t.time) + (t.duration || t.minutes || 120), title: `${t.type === 'parcial' ? 'Parcial' : 'Examen'} · ${t.subject || t.title}`, faction: mf(s, 'study'), checkable: false });
  for (const e of s.calendar?.events || []) if (e.date === date && e.start && !e.allDay)
    fixed.push({ id: `cal:${e.uid}`, kind: 'cal', start: hm(e.start), end: e.end ? hm(e.end) : hm(e.start) + 60, title: e.title, faction: null, checkable: false });
  for (const x of s.extraBlocks?.[date] || []) if (x.start) { const st = hm(x.start), en = st + (x.minutes || 60); const pl = evPlace(s, x); const g0 = pl ? Number(pl.go) || 0 : 0, b0 = pl ? Number(pl.back ?? pl.go) || 0 : 0;
    if (g0) fixed.push({ id: `go:${x.id}`, kind: 'commute', start: st - g0, end: st, title: `Ir a ${pl.name}`, detail: `${g0} min${pl.address && pl.address !== pl.name ? ' · ' + pl.address : ''}`, checkable: false, url: mapsUrl(pl) });
    fixed.push({ checkable: true, url: mapsUrl(pl) || undefined, ...x, start: st, end: en, detail: x.detail || (pl ? pl.name : '') });
    if (b0) fixed.push({ id: `back:${x.id}`, kind: 'commute', start: en, end: en + b0, title: 'Vuelta', detail: `${b0} min`, checkable: false }); }
  const later = []; agendaDay(s, date, fixed, later);

  // trayectos y comidas
  const classes = fixed.filter(b => b.place === 'uni').sort((a, b) => a.start - b.start);
  const meals = mod(s, 'nutrition') ? (dietOn(s, date)?.meals || s.nutrition?.meals || []).filter(m => !(s.nutrition?.skipBreakfast && /desayun/i.test(m.name))) : [];
  let lunch = null, dinnerAt = hm('21:15');
  if (classes.length) {
    const first = classes[0].start, last = Math.max(...classes.map(c => c.end));
    const upl = placeOf(s, term?.placeId || P.uniPlaceId); const cGo = upl ? Number(upl.go) || 0 : commute, cBack = upl ? Number(upl.back ?? upl.go) || 0 : commute, cBuf = upl ? (cGo ? 5 : 0) : buffer;
    if (cGo) fixed.push({ id: 'commute:go', kind: 'commute', start: first - cGo - cBuf, end: first - cBuf, title: `Ir a ${upl?.name || 'clase'}`, detail: `${cGo} min${upl?.address ? ' · ' + upl.address : ''}`, faction: mf(s, 'study'), checkable: false, url: mapsUrl(upl) || P.trafficUrl });
    if (cBack) fixed.push({ id: 'commute:back', kind: 'commute', start: last, end: last + cBack, title: 'Vuelta', detail: `${cBack} min`, faction: mf(s, 'study'), checkable: false });
    for (let i = 0; i < classes.length - 1; i++) {
      const gs = classes[i].end, ge = classes[i + 1].start; if (ge - gs < 40) continue;
      const isLunch = gs <= 15 * 60 && ge >= 13 * 60 + 30;
      fixed.push({ id: `gap:${gs}`, kind: isLunch ? 'meal' : 'study', start: gs + 5, end: ge - 5, title: isLunch ? 'Comida' : 'Hueco', faction: isLunch ? mf(s, 'nutrition') : mf(s, 'study'), checkable: false, ghost: !isLunch || !mod(s, 'nutrition') || meals.length > 0 });
    }
    if (first >= 14 * 60) lunch = { start: first - commute - buffer - 60, end: first - commute - buffer - 15 };
    dinnerAt = Math.max(last + commute + 10, hm('20:45'));
  } else if (mode !== 'viaje') lunch = { start: hm('14:00'), end: hm('14:45') };
  const mealFix = (st, dur) => { let x = st; for (const b of [...fixed].filter(b => ['class', 'exam', 'fixed', 'commute'].includes(b.kind)).sort((a, b) => a.start - b.start)) if (x < b.end && x + dur > b.start) x = b.end + 5; return x; }; // si te pilla en clase o en un examen, al salir
  if (dow === 7 && !classes.length) dinnerAt = hm('20:15');
  if (meals.length) {
    for (const m of meals) if (m.time) fixed.push({ id: `meal:${m.id}`, kind: 'meal', start: mealFix(hm(m.time), m.minutes || 30), end: mealFix(hm(m.time), m.minutes || 30) + (m.minutes || 30), title: m.name, detail: m.plan || '', faction: mf(s, 'nutrition'), checkable: true, mealId: m.id });
  } else {
    const gh = !mod(s, 'nutrition');
    if (lunch) fixed.push({ id: 'meal:lunch', kind: 'meal', start: lunch.start, end: lunch.end, title: 'Comida', faction: mf(s, 'nutrition'), checkable: false, ghost: gh });
    fixed.push({ id: 'meal:dinner', kind: 'meal', start: dinnerAt, end: dinnerAt + 30, title: 'Cena', faction: mf(s, 'nutrition'), checkable: false, ghost: gh });
  }

  // 2) despertar y dormir
  const W = mod(s, 'wake');
  let wake = W ? wakeTarget(s, date) : hm(P.dayStart || '08:00');
  if (mode === 'finde' && W && !ad.consistency) wake = Math.max(wake, hm(P.weekendWake || '09:00'));
  if (['viaje', 'descanso'].includes(mode)) wake += 60;
  if (mode === 'postfiesta') wake = Math.max(wake + 150, hm('10:00'));
  if (red && mode !== 'postfiesta') { wake += 15; notes.push('Recuperación baja: 15 min más de sueño y entreno suave.'); }
  const firstFixed = Math.min(...fixed.filter(b => b.kind !== 'meal').map(b => b.start + (b.quick ? 45 : 0)), 24 * 60);
  if (wake > firstFixed - 60) wake = Math.max(firstFixed - 75, 6 * 60);
  const nextDate = addDays(date, 1);
  let nextWake = W ? wakeTarget(s, nextDate) : wake;
  if (W && isoDow(nextDate) >= 6 && !ad.consistency) nextWake = Math.max(nextWake, hm(P.weekendWake || '09:00'));
  let bed = Math.max(nextWake + 1440 - Math.round(sleepWant(s, date, ctx) * 60) - 15, hm('22:30'));
  if (ad.bedShift && !info.party) bed = Math.max(bed + ad.bedShift, hm('22:00'));
  const SO = sleepOn(s, date);
  if (W) push({ id: 'wake', kind: 'wake', start: wake, end: wake + 20, title: 'Despertar', detail: SO ? (P.wake?.routine || []).filter(x => !x.days?.length || x.days.includes(dow)).map(x => x.t).join(' · ') : `Sin horario hasta el ${prettyDate(sleepFrom(s), { dow: false })}`, faction: mf(s, 'wake'), critical: SO, checkable: SO });

  // comidas de la dieta antes de despertar: se mueven a después
  for (const f of fixed) if (f.kind === 'meal' && f.start < wake + 20) { const dur = f.end - f.start; f.start = wake + 25; f.end = f.start + dur; }

  // ayuno: quita las comidas que caen fuera y deja un bloque para marcar si lo cumpliste
  const fastP = fastToday(s, date); let fastBlock = null;
  if (fastP) {
    const c = fastP.config || {}; const win = c.kind === 'window'; const fFrom = hm(c.from || '12:00'), fTo = hm(c.to || '20:00');
    const out = (f) => f.kind === 'meal' && (win ? (f.start < fFrom || f.start >= fTo) : (/cena/i.test(f.title) || f.start >= 19 * 60 + 30));
    for (let i = fixed.length - 1; i >= 0; i--) if (out(fixed[i])) fixed.splice(i, 1);
    const at = win ? fTo : dinnerAt; fastBlock = { id: `prog:${fastP.id}:${date}`, kind: 'fast', start: at, end: at + 5, title: win ? `Ventana de comidas · cierra a las ${fmt(fTo)}` : 'Sin cena · ayuno', detail: win ? `Comes de ${fmt(fFrom)} a ${fmt(fTo)}` : 'Márcalo antes de dormir', faction: fastP.faction || mf(s, 'nutrition'), critical: !!fastP.critical, programId: fastP.id };
  }
  const mass = massOn(s, date);
  if (mass && mode === 'viaje') notes.push(`${mass.name || 'Domingo'}: día de misa, búscala donde estés.`);
  else if (mass) { const go = s.mass.go ?? 15, dur = (s.mass.minutes || 45) + 15; const ok = mass.at.map(hm).find(t => !fixed.some(f => f.start < t + dur && f.end > t - go)) ?? hm(mass.at[0]); fixed.push({ id: 'misa', kind: 'fixed', start: ok - go, end: ok + dur, title: 'Misa', detail: `San Fernando, ${fmt(ok)}`, faction: null, checkable: true, url: mapsUrl({ address: 'Avenida de Alberto Alcocer 9, 28036 Madrid' }) }); }
  // domingo: planificar la semana siguiente
  if (dow === 7 && !s.settings?.autoWeek && !(soft && addDays(date, 1) < s.settings.softUntil)) { let at = planningAt(s); for (const f of [...fixed].sort((x, y) => x.start - y.start)) if (at < f.end && at + 20 > f.start && f.end < 23 * 60) at = f.end + (f.id === 'misa' ? 15 : 5); fixed.push(planningBlock(s, date, at)); } // si tienes algo a esa hora, después
  for (const f of fixed) push(f);
  if (fastBlock) push(fastBlock);

  // 3) huecos
  const eveningEnd = info.party ? hm('20:00') : bed - 30;
  // reajuste en vivo: lo hecho o en curso se queda; lo pendiente se recoloca desde la hora del reajuste
  const R = !ctx._base && s.reflow?.[date]; let frozen = null, from = wake + 25;
  if (R) {
    const fixedIds = new Set(blocks.map(b => b.id)); const base = buildDay(s, date, { ...ctx, _base: true });
    frozen = new Map(base.blocks.filter(b => !fixedIds.has(b.id) && (isDoneLike(b.status) || (b.start < R.from && b.end > R.from))).map(b => [b.id, b]));
    from = Math.max(from, R.from);
    const moved = base.blocks.filter(b => !fixedIds.has(b.id) && !frozen.has(b.id) && b.checkable && b.start < R.from).length;
    if (moved) notes.push(`Día reajustado a las ${fmt(R.from)}: ${moved} bloque${moved > 1 ? 's' : ''} recolocado${moved > 1 ? 's' : ''}.`);
  }
  const windows = makeWindows([...blocks, ...(frozen ? [...frozen.values()] : [])], from, eveningEnd);
  const unplaced = [];
  const flex = (item, dur, opts = {}) => {
    if (info.removed.includes(item.id)) return null;
    if (frozen?.has(item.id)) { const f = frozen.get(item.id); return push({ ...item, start: f.start, end: f.end }); }
    const slot = placeIn(windows, dur, opts);
    if (!slot) { if (opts.maxEnd === undefined && opts.minStart === undefined) { unplaced.push({ title: item.title, critical: !!item.critical, min: dur }); if (item.critical) notes.push(`No cabe hoy: ${item.title}`); } return null; }
    return push({ ...item, start: slot.start, end: slot.end });
  };

  // recordatorios
  const F = mod(s, 'finance');
  if (F && s.finance?.weeklyAmount && dow === (s.finance.weeklyDay || 1)) flex({ id: 'fin:weekly', kind: 'reminder', title: `Aportación semanal · ${s.finance.weeklyAmount} €`, detail: s.finance.weeklyNote || '', faction: mf(s, 'finance') }, 5);
  for (const r of recurringDue(s, date)) flex({ id: `fin:rec:${r.id}`, kind: 'reminder', title: `${{ aportacion: 'Aportación', ahorro: 'Apartar ahorro', ingreso: 'Ingreso', gasto: 'Pago' }[r.kind] || 'Movimiento'} · ${r.amount} €`, detail: r.name || '', faction: mf(s, 'finance'), recId: r.id }, 5);
  for (const t of s.tasks || []) if (!t.done && t.date === date && ['entrega', 'trabajo'].includes(t.type))
    flex({ id: `due:${t.id}`, kind: 'reminder', title: `Entrega hoy · ${t.subject || t.title}`, detail: t.title, faction: mf(s, 'study'), critical: true, taskId: t.id }, 5);

  const env = { red, yellow: !!recovery && !red && !green, green, exam, light, wake, taken: (a, b) => blocks.some(x => x.start < b && x.end > a) };
  // hábitos con hora o «por la mañana»: van antes que el entreno para quedar donde los quieres
  const FP = Object.fromEntries((s.factions || []).map(f => [f.id, f.prio])); const high = (f) => FP[f] === 'high';
  const habitPre = new Set();
  if (mod(s, 'habits') && !parked('habits')) for (const h of s.habits || []) {
    if (h.check || h.when === 'night' || !(h.at || h.when === 'morning')) continue; if (!habitOn(h, date)) continue;
    if (h.antesDe) { if (classes.some(c => c.start === hm(h.antesDe))) push({ id: `habit:${h.id}`, kind: 'habit', start: hm(h.at), end: hm(h.at) + (h.minutes || 5), title: h.title, detail: h.detail || '', faction: h.faction, checkable: !h.passive }); habitPre.add(h.id); continue; } // solo los días con clase a esa hora, aunque estés de camino
    const boosted = ad.habits.has(h.id); if ((light || exam) && !h.critical && !h.always && !boosted && !high(h.faction)) continue;
    const hb = { id: `habit:${h.id}`, kind: 'habit', title: h.title, detail: h.detail || '', faction: h.faction, critical: !!h.critical || boosted, checkable: !h.passive }; const hd = h.minutes || 15;
    const ok = h.at ? (flex(hb, hd, { minStart: hm(h.at), maxEnd: hm(h.at) + hd + 20 }) || flex(hb, hd, { minStart: hm(h.at) - 30, maxEnd: hm(h.at) + hd + 90 })) : flex(hb, hd, { maxEnd: 12 * 60 });
    if (ok) habitPre.add(h.id);
  }
  // entreno (y, al volver, el rato de ducha y cambiarte: una sola vez, después de lo último que hagas)
  const aft = Number(T.afterMin) || 0; const flexA = (item, dur, o, on) => { if (!on || !aft) return flex(item, dur, o); const b0 = flex(item, dur + aft, o); const b = b0 && blocks.find(x => x.id === item.id); if (b) { if (b.end - b.start === dur + aft) b.end -= aft; push({ id: `${item.id}:after`, kind: 'after', start: b.end, end: b.end + aft, title: 'Ducha y cambiarte', faction: item.faction, checkable: false }); } return b; };
  const Tm = mod(s, 'training'); const runP = !parked('training') && mode !== 'viaje' ? programsOf(s, date).find(p => p.type === 'run') : null;
  let bike = false;
  if (Tm && !parked('training')) {
    const plan = trainingFor(s, dow); const ws = weekStats(s, date);
    const gpl = placeOf(s, T.gymPlaceId); const gTravel = gpl ? (Number(gpl.go) || 0) + (Number(gpl.back ?? gpl.go) || 0) : Number(T.gymTravel) || 0; const gymDur = (T.gymMin || 75) + gTravel;
    let w = null;
    // lo que ha quedado sin hacer esta semana, repartido entre los días libres que quedan
    const rt = realToday(s) || date; const free = (d) => !trainingFor(s, isoDow(d)) && gymOpen(s, d) && !isDoneLike(blockStatus(s, d, 'comp:gym')); let miss0 = null;
    if (!plan && date >= rt && free(date) || (!plan && date === rt)) { let k = 0; for (let d = rt < mondayOf(date) ? mondayOf(date) : rt; d < date; d = addDays(d, 1)) if (free(d)) k++; miss0 = missedGym(s, date <= rt ? date : (mondayOf(date) > rt ? mondayOf(date) : rt))[k] || null; }
    const missR = miss0 ? routineById(s, miss0.id) : null;
    const pb = s.planB?.[date] || (tripOn(s, date)?.routineId ? { id: tripOn(s, date).routineId } : null);
    if (mode === 'viaje' && !pb) w = null; // de viaje no hay gimnasio, salvo que elijas una rutina para el viaje
    else if (plan?.startsWith('r:') || pb) { const r = pb ? (routineById(s, pb.id) || pb) : routineById(s, plan.slice(2)); w = { id: 'gym', kind: 'gym', title: r ? (pb ? 'Plan B · ' : '') + r.name : 'Entreno', detail: (green ? 'Recuperación alta: sube carga. ' : '') + (r?.exercises || []).map(e => exText(s, e, date)).join(' · ') + (gTravel && !pb ? ` · incluye ${gTravel} min de ida y vuelta${gpl?.name ? ' a ' + gpl.name : ''}` : ''), critical: true, dur: pb ? (pb.min || routineMinutes(r) || 40) : (routineMinutes(r) || T.gymMin || 75) + gTravel, routineId: r?.id, atGym: !pb && (r?.where || 'gym') === 'gym', url: !pb ? mapsUrl(gpl) : null }; }
    else if (plan === 'run') { const km = T.runKm || 3; w = { id: 'run', kind: 'run', title: `Correr ${String(km).replace('.', ',')} km`, detail: 'Ritmo cómodo', critical: true, dur: Math.round(10 + km * 7.5) }; }
    else if (missR && !light && !exam && T.compensate !== false && !ad.easy) w = { id: 'comp:gym', kind: 'gym', title: missR.name, detail: `Pendiente del ${DOWS[isoDow(miss0.date) - 1].toLowerCase()} · ` + (missR.exercises || []).map(e => exText(s, e, date)).join(' · '), critical: true, dur: (routineMinutes(missR) || T.gymMin || 75) + gTravel, routineId: missR.id, atGym: (missR.where || 'gym') === 'gym', url: mapsUrl(gpl) };
    else if (((ws.gymPlan - ws.gym > 0 && (!realToday(s) || date === realToday(s))) || (ad.extra && !(ad.extra === 'gym' && Object.values(T.days || {}).filter(x => x?.startsWith('r:')).length >= 4))) && !light && !exam && T.compensate !== false && !ad.easy) w = ad.extra === 'run' && !(ws.gymPlan - ws.gym > 0) ? { id: 'comp:run', kind: 'run', title: `Carrera extra · ${String(T.runKm || 3).replace('.', ',')} km`, detail: 'Objetivo por detrás', critical: false, dur: Math.round(10 + (T.runKm || 3) * 7.5) } : { id: 'comp:gym', kind: 'gym', title: 'Entreno de compensación', detail: `Te falta${ws.gymPlan - ws.gym > 1 ? 'n ' + (ws.gymPlan - ws.gym) + ' sesiones' : ' 1 sesión'} esta semana`, critical: true, dur: gymDur };
    const open = gymOpen(s, date);
    if (w?.atGym && !open) { notes.push(`Tu gimnasio cierra hoy: ${w.title} pasa al siguiente día libre.`); w = null; }
    const runToday = runP && runWeek(s, runP, date, ctx).days.includes(dow);
    if (w?.atGym && ad.cardio && T.cardio === 'bici' && !runToday && !red && !light && !exam) { w = { ...w, dur: w.dur + 20, detail: w.detail + ' · Bici estática 20 min, a ritmo de conversación' }; ad.cardio = false; bike = true; }
    if (runP && w?.kind === 'run') w = null; // el plan de carrera manda en los días de correr
    if (w) {
      if (exam && high(mf(s, 'training')) && !red && exam.date !== date) w = { ...w, title: `${w.title} (corto)`, detail: 'Examen cerca: mantienes el entreno, en corto. ' + (w.detail || ''), dur: Math.min(w.dur, 40 + (w.atGym ? gTravel : 0)), critical: false };
      else if (exam) w = { id: w.id, kind: 'workout', title: LIGHT.walk, detail: 'Semana de examen: despeja la cabeza sin cansarte', critical: false, dur: 30 };
      else if (mode === 'postfiesta' && !green) w = { id: w.id, kind: 'workout', title: LIGHT.mobility, detail: '', critical: false, dur: 25 };
      else if (red) w = { ...w, title: w.kind === 'run' ? LIGHT.walk : LIGHT.zone2, detail: 'Recuperación baja', dur: 35 };
      else if (info.load === 'lleno') w = { ...w, title: `${w.title} (corto)`, dur: Math.min(w.dur, 45 + (w.atGym ? gTravel : 0)), critical: false };
      else if (ad.easy && w.kind === 'gym') w = { ...w, detail: 'Objetivo de recuperación por detrás: sin llegar al fallo. ' + (w.detail || '') };
      const item = { ...w, faction: mf(s, 'training') };
      const go = gpl ? Number(gpl.go) || 0 : 0, bk = gpl ? Number(gpl.back ?? gpl.go) || 0 : 0; const put = (o) => flexA(item, item.dur, w.atGym && T.gymHours && open ? { ...o, minStart: Math.max(o.minStart ?? 0, open.from - go), maxEnd: Math.min(o.maxEnd ?? 2880, open.to + bk + aft) } : { ...o, ...(o.maxEnd ? { maxEnd: o.maxEnd + aft } : {}) }, ['gym', 'run'].includes(w.kind));
      const ga = T.gymAt ? hm(T.gymAt) : null, gw = T.gymWhen || '';
      if (ga != null) put({ minStart: ga, maxEnd: ga + item.dur + 45 }) || put({ minStart: ga - 90, maxEnd: ga + item.dur + 150 }) || put({ maxEnd: 22 * 60 + 30 });
      else if (gw === 'tarde') put({ minStart: 15 * 60, maxEnd: 22 * 60 + 30 }) || put({ maxEnd: 22 * 60 + 30 });
      else put({ maxEnd: 13 * 60 + 30 }) || put({ maxEnd: 22 * 60 + 30 });
    }
  }
  if (runP) { const rs = runSessionToday(s, runP, date, env, ctx); if (rs) { const eat = blocks.find(b => b.kind === 'meal' && b.start >= 12 * 60 && b.start < 16 * 60); const noon = Math.min(13 * 60 + 30 + aft, eat ? eat.start : 9999), wet = rs.item.kind === 'run' && !/^Caminar/.test(rs.item.title);
    flexA(rs.item, rs.dur, { maxEnd: noon }, wet) || (eat && flexA(rs.item, rs.dur, { minStart: eat.end + 90, maxEnd: 22 * 60 + aft }, wet)) || flexA(rs.item, rs.dur, { maxEnd: 22 * 60 + 30 + aft }, wet);
    // si sales a correr nada más volver del gimnasio, una sola ducha al final
    const g = blocks.find(b => ['gym', 'comp:gym'].includes(b.id)), ga = g && blocks.findIndex(b => b.id === g.id + ':after'), r = blocks.find(b => b.id === rs.item.id), ra = r && blocks.find(b => b.id === r.id + ':after');
    if (g && ga >= 0 && ra && r.start >= g.end && r.start - blocks[ga].end <= 10) { const d = r.start - (g.end + 5); blocks.splice(ga, 1); for (const b of [r, ra]) { b.start -= d; b.end -= d; } windows.push({ start: ra.end + 5, end: ra.end + d }); windows.sort((a, b) => a.start - b.start); for (let i = windows.length - 1; i > 0; i--) if (windows[i].start - windows[i - 1].end <= 10 && !blocks.some(b => b.start < windows[i].start && b.end > windows[i - 1].end && b.end > b.start)) { windows[i - 1].end = windows[i].end; windows.splice(i, 1); } } notes.push(...rs.notes); } }
  if (!meals.length && mod(s, 'nutrition') === null) { /* sin desayuno explícito */ }
  else if (fastP?.config?.kind === 'window' && hm(fastP.config.from || '12:00') >= 12 * 60) { /* ventana de ayuno: sin desayuno */ }
  else if (s.nutrition?.skipBreakfast) { /* no desayunas */ }
  else if (!meals.length) flex({ id: 'breakfast', kind: 'meal', title: 'Desayuno', faction: mf(s, 'nutrition'), checkable: false, ghost: !mod(s, 'nutrition') }, 20, { maxEnd: 12 * 60 });

  // hábitos
  if (mod(s, 'habits') && !parked('habits')) for (const h of s.habits || []) {
    if (h.check || h.when === 'night' || habitPre.has(h.id)) continue;
    if (!habitOn(h, date) || h.antesDe) continue;
    const boosted = ad.habits.has(h.id);
    if ((light || exam) && !h.critical && !h.always && !boosted && !high(h.faction)) continue;
    const hb = { id: `habit:${h.id}`, kind: 'habit', title: h.title, detail: h.detail || '', faction: h.faction, critical: !!h.critical || boosted, checkable: !h.passive }; const hd = h.minutes || 15;
    if (h.at) { const st = hm(h.at); flex(hb, hd, { minStart: st, maxEnd: st + hd + 20 }) || flex(hb, hd, { minStart: st - 30, maxEnd: st + hd + 90 }) || flex(hb, hd, {}); }
    else if (soft && !h.when) flex(hb, hd, { minStart: 19 * 60 }) || flex(hb, hd, {}); // sin saber nada de tu día, por la tarde
    else if (h.when === 'morning') flex(hb, hd, { maxEnd: 12 * 60 }) || flex(hb, hd, {});
    else flex(hb, hd, h.when === 'evening' ? { late: true } : {});
  }

  // estudio
  if (mod(s, 'study') && !parked('study')) {
    let n = { normal: 2, vacaciones: 1, finde: dow === 6 ? 2 : 1, postfiesta: 1, viaje: 0, descanso: 0, examen: exam?.date === date ? 1 : 4 }[mode] ?? 1;
    if (info.load === 'libre') n++; if (info.load === 'lleno') n = 0;
    if (!exam && !light && info.load !== 'lleno' && mode !== 'viaje') for (const r of dayReviews(s, date)) { const { min, gap, ...it } = r; const x = { ...it, kind: 'study', faction: mf(s, 'study') }; flex(x, min, { maxEnd: 14 * 60 + 30 }) || flex(x, min, {}); }
    const q = studyQueue(s, date, mode, exam); let placed = 0;
    for (const item of q) {
      if (placed >= Math.max(n, q.filter(x => x.critical).length)) break;
      if (flex({ ...item, kind: 'study', faction: mf(s, 'study') }, item.min || 50, item.maxEnd ? { maxEnd: item.maxEnd } : {})) placed++;
    }
  }

  // proyectos y aptitud (se recortan en días ligeros y de examen)
  if (mod(s, 'projects') && !parked('projects') && !light && !exam) for (const p of s.projects || []) {
    if (p.level !== 'activo' || !p.cadence?.days?.includes(dow)) continue;
    flex({ id: `proj:${p.id}`, kind: 'project', title: p.cadence.title || p.name, detail: p.next || '', faction: p.faction, projectId: p.id }, p.cadence.minutes || 30);
  }
  const apt = mod(s, 'aptitude') && !parked('aptitude') && !light && !exam ? currentAptitude(s, date) : null;
  if (apt) { const wk = Math.min(apt.steps.length || 1, Math.ceil(Number(date.slice(8)) / 7.75)); flex({ id: 'aptitud', kind: 'aptitud', title: apt.title, detail: apt.steps[wk - 1] ? `Semana ${wk}: ${apt.steps[wk - 1]}` : '', faction: mf(s, 'aptitude') }, apt.minutes || 15); }

  // programas que has añadido tú (lectura, publicar, repaso, personas)
  programsDay(s, date, ctx, env, flex, push, notes);
  // agenda: preparar entrevistas, preguntar por lo delegado, regalos, maleta
  for (const [it, dur, o] of later) flex({ faction: null, ...it }, dur, o) || (it.critical && flex({ faction: null, ...it }, dur, {}));

  // cardio para el objetivo de esfuerzo
  if (ad.cardio && !(ad.hiit && dow === 6 && !red) && mod(s, 'training') && !parked('training') && !light && !exam && !blocks.some(b => ['gym', 'run', 'workout'].includes(b.kind) && b.id !== 'goal:walk'))
{ const o = gymOpen(s, date), bici = T.cardio === 'bici' && o; const tr = bici && placeOf(s, T.gymPlaceId) ? (Number(placeOf(s, T.gymPlaceId).go) || 0) + (Number(placeOf(s, T.gymPlaceId).back ?? placeOf(s, T.gymPlaceId).go) || 0) : 0;
    flex({ id: 'goal:cardio', kind: 'workout', title: bici ? 'Bici estática en el gimnasio' : 'Cardio suave', detail: '40 min a ritmo de conversación, zonas 1 a 3', faction: mf(s, 'training') }, 40 + tr, bici && T.gymHours ? { late: true, minStart: o.from, maxEnd: o.to } : { late: true }); }

  const hasWorkout = () => blocks.some(b => ['gym', 'run', 'workout'].includes(b.kind));
  if (ad.hiit && mod(s, 'training') && !parked('training') && !light && !exam && !red && !hasWorkout() && [2, 4, 6].includes(dow))
    flex({ id: 'goal:hiit', kind: 'workout', title: 'Intervalos · 20 min (zonas 4–5)', detail: 'Calienta 5 min · 4×4 min fuerte / 3 min suave', faction: mf(s, 'training') }, 30);
  if (ad.walk && !exam) { const wk = (m) => ({ id: 'goal:walk', kind: 'workout', title: `Paseo ${m} min`, detail: 'Para tus pasos diarios', faction: mf(s, 'training') }); flex(wk(20), 20, { minStart: wake + 25 }) || flex(wk(10), 10, { minStart: wake + 25 }); } // si no caben 20, 10

  // extras del día
  for (const x of s.extraBlocks?.[date] || []) if (!x.start) flex({ checkable: true, ...x }, x.minutes || 20);
  // tareas sueltas: el día que tocan; las que no tienen fecha o se han pasado, hoy hasta que las hagas
  for (const t of s.tasks || []) { if (t.done || t.type !== 'tarea' || blockStatus(s, date, `task:${t.id}`) === 'skip') continue; const on = t.date ? (t.date === date || (t.date < date && date === realToday(s))) : (date === realToday(s) && (!t.created || t.created <= date));
    if (!on) continue; const late = t.date && t.date < date; const blk = { id: `task:${t.id}`, kind: 'task', title: t.title, detail: late ? `Pendiente desde el ${prettyDate(t.date, { dow: false })}` : '', faction: t.faction || null, checkable: true, taskId: t.id };
    if (t.time) { const st = hm(t.time); push({ ...blk, start: st, end: st + (t.minutes || 30) }); } else flex(blk, t.minutes || 30); }

  // core
  if (Tm && !parked('training') && !exam && !light) {
    const due = (T.coreDays || []).includes(dow) || (weekStats(s, date).corePlan - weekStats(s, date).core > 0 && !trainingFor(s, dow));
    if (due) { const r = routineById(s, T.coreRoutine); flex({ id: (T.coreDays || []).includes(dow) ? 'core' : 'comp:core', kind: 'core', title: r?.name || 'Core', detail: (r?.exercises || []).join(' · '), faction: mf(s, 'training') }, T.coreMin || 12, { late: true }); }
  }

  // noche
  if (!info.party) {
    const reading = mod(s, 'habits') && !parked('habits') ? (s.habits || []).find(h => h.when === 'night' && !s.deleted?.[h.id] && habitOn(h, date)) : null;
    if (reading) push({ id: `habit:${reading.id}`, kind: 'habit', start: bed - (reading.minutes || 20) - 5, end: bed - 5, title: reading.title, detail: reading.detail || '', faction: reading.faction, critical: !!reading.critical });
    if (mod(s, 'close')) { let at = Math.min(dinnerAt + 35, bed - 60); for (const b of [...blocks].sort((x, y) => x.start - y.start)) if (b.kind !== 'sleep' && !b.ghost && (b.checkable || ['fixed', 'class', 'exam', 'cal'].includes(b.kind)) && b.start < at + 10 && b.end > at) at = b.end + 5; push({ id: 'close', kind: 'close', start: at, end: at + 10, title: 'Cierre del día', detail: 'Marca lo hecho y apunta lo nuevo', faction: mf(s, 'close'), critical: true, url: '#/close' }); }
    if (W && sleepOn(s, nextDate)) push({ id: 'sleep', kind: 'sleep', start: bed, end: bed + 5, title: 'A dormir', detail: `Mañana, ${fmt(nextWake)}`, faction: mf(s, 'wake'), checkable: false });
  } else {
    const PT = s.settings?.party || {}; let back = hm(PT.back || '03:00'); if (back < 12 * 60) back += 1440;
    push({ id: 'party:prep', kind: 'meal', start: hm('20:00'), end: hm('20:20'), title: 'Antes de salir', detail: 'Cena con proteína y dos vasos de agua', faction: mf(s, 'nutrition'), checkable: true });
    push({ id: 'party', kind: 'party', start: hm('20:30'), end: hm('20:40'), title: 'Noche fuera', detail: `Un vaso de agua por copa · vuelta a las ${fmt(back % 1440)}`, faction: null, checkable: false });
    push({ id: 'party:back', kind: 'party', start: back, end: back + 5, title: 'Hora de volver', detail: 'Agua y a dormir: mañana el plan va suave', faction: null, checkable: false });
  }

  const has = (id) => blocks.some(b => b.id === id || b.id.startsWith(id));
  for (const nt of ad.notes) { const ok = { cardio: has('goal:cardio') || bike, hiit: has('goal:hiit'), walk: has('goal:walk'), extra: has('comp:'), bed: !info.party && !!W, consistency: !!W }[nt.k] ?? true; if (ok) notes.push(nt.t); }
  blocks.sort((a, b) => a.start - b.start || a.end - b.end);
  // movidos a mano desde el plan («Más tarde», «A las…»): conservan su duración
  const MV = s.moves?.[date] || {};
  for (const b of blocks) { const m = MV[b.id]; if (m?.start != null && b.kind !== 'class' && b.kind !== 'sleep') { const dur = b.end - b.start; b.start = m.start; b.end = m.start + dur; b.moved = true; } }
  if (Object.keys(MV).length) blocks.sort((a, b) => a.start - b.start);
  const HL = s.highlight?.[date]; for (const b of blocks) if (HL && b.id === HL) b.highlight = true;
  // «Cambiar por…»: mismo hueco y misma casilla, otra forma de hacerlo
  const SWP = s.swaps?.[date] || {};
  for (const b of blocks) { const x = SWP[b.id]; if (x?.title && b.checkable) { b.was = b.title; b.title = x.title; b.detail = x.detail || ''; b.end = Math.min(b.end, b.start + Math.max(5, Number(x.min) || 0)); b.swapped = true; } if (b.critical && b.faction && FP[b.faction] === 'soft' && !['exam', 'class'].includes(b.kind) && !b.taskId) b.critical = false; }
  // ratos fuera de casa: clase con sus huecos, gimnasio, carrera, trayectos y lo que haces en otro sitio
  const awayB = blocks.filter(b => ['gym', 'run', 'workout', 'class', 'exam', 'commute', 'fixed', 'party'].includes(b.kind)).map(b => [b.start, b.end]); { const u = blocks.filter(b => b.place === 'uni' || /^commute:/.test(b.id)); if (u.length) awayB.push([Math.min(...u.map(b => b.start)), Math.max(...u.map(b => b.end))]); }
  const away = awayB.sort((a, b) => a[0] - b[0]).reduce((L, [a, b]) => { const l = L.at(-1); if (l && a <= l[1] + 10) l[1] = Math.max(l[1], b); else L.push([a, b]); return L; }, []);
  const home = (t) => !away.some(([a, b]) => t >= a && t < b);
  // suplementos (creatina, vitaminas…): un recordatorio corto cada uno, en el momento que elijas
  for (const sp of s.supps || []) { if (s.deleted?.[sp.id] || (sp.from && date < sp.from) || (sp.days?.length && !sp.days.includes(dow))) continue;
    const g = blocks.find(b => b.id === 'gym' || b.kind === 'gym'); const mealAt = (id) => blocks.find(b => b.id === id)?.start;
    let at = null; const w = sp.when || 'wake';
    if (w === 'auto') { const at0 = freeSpot(blocks, sp, home, wake, W && sleepOn(s, nextDate) ? bed : null); push({ id: `supp:${sp.id}`, kind: 'supp', start: at0, end: at0 + 5, title: sp.name, detail: sp.dose || '', faction: mf(s, 'nutrition'), checkable: true, critical: false }); continue; }
    if (w === 'at' && sp.at) at = hm(sp.at); else if (w === 'wake') at = (W ? wake + 15 : hm(P.dayStart || '08:30')); else if (w === 'breakfast') at = mealAt('breakfast') ?? (W ? wake + 30 : 9 * 60);
    else if (w === 'lunch') at = mealAt('meal:lunch') ?? 14 * 60; else if (w === 'dinner') at = mealAt('meal:dinner') ?? 21 * 60; else if (w === 'bed') at = W && bed != null ? bed - 30 : 23 * 60;
    else if (w === 'postgym') { if (!g) { if (!sp.restDays) continue; at = (W ? wake + 30 : 9 * 60); } else at = g.end - (gTravelOf(s) ? Number(placeOf(s, s.training?.gymPlaceId)?.back ?? 0) : 0); }
    else if (w === 'pregym') { if (!g) { if (!sp.restDays) continue; at = (W ? wake + 30 : 9 * 60); } else at = Math.max(0, g.start - 30); }
    if (at != null && !['at', 'pregym', 'postgym'].includes(w)) { const o = away.find(([a, b]) => at >= a && at < b); if (o) at = ['wake', 'breakfast'].includes(w) && o[0] - 10 >= wake + 10 ? o[0] - 10 : o[1]; } // siempre en casa: antes de salir o al volver
    if (at == null) continue; push({ id: `supp:${sp.id}`, kind: 'supp', start: at, end: at + 2, title: sp.name, detail: sp.dose || '', faction: mf(s, 'nutrition'), checkable: true, critical: false });
  }
  for (const r of remindersOn(s, date)) push({ id: r.id, kind: 'remind', start: r.at, end: r.at + 1, title: r.title, detail: r.r.rep ? 'Recordatorio, ' + repLabel(r.r) : 'Recordatorio', faction: null, checkable: true, critical: false });
  spaceSupps(blocks, s.supps || [], W && sleepOn(s, date) ? bed : null, home);
  blocks.sort((a, b) => a.start - b.start);
  for (const b of blocks) b.status = blockStatus(s, date, b.id);
  if ((s.factions || []).some(f => f.id === 'personal')) for (const b of blocks) if (!b.faction && ['fixed', 'cal', 'meeting', 'habit', 'read', 'party'].includes(b.kind)) b.faction = 'personal';
  const shown = blocks.filter(b => !b.ghost); const SN = W && sleepOn(s, nextDate);
  return { date, mode, wake, bed: SN ? bed : null, nextWake: SN ? nextWake : null, blocks: shown, notes, official: officialDay(s, date), recovery, sleep, party: info.party, exam, load: info.load, unplaced, trip: tripOn(s, date), healthBed: !!ad.bedShift, _all: blocks };
  return { date, mode, wake, bed: W ? bed : null, nextWake: W ? nextWake : null, blocks, notes, recovery, sleep, party: info.party, exam, load: info.load, unplaced, trip: tripOn(s, date) };
}

export function currentAptitude(s, date) { return s.aptitude?.months?.[date.slice(0, 7)] || null; }

export function dayProgress(s, plan) {
  const items = plan.blocks.filter(b => b.checkable && b.kind !== 'remind');
  const by = {}; let done = 0;
  for (const b of items) {
    const ok = isDoneLike(b.status); if (ok) done++;
    const k = b.faction || '_'; by[k] ??= { done: 0, total: 0 }; by[k].total++; if (ok) by[k].done++;
  }
  return { done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0, by };
}
export function currentBlock(plan, min) {
  const now = plan.blocks.filter(b => b.start <= min && b.end > min && b.kind !== 'sleep');
  return { cur: now.sort((a, b) => (b.checkable - a.checkable) || (a.end - b.end))[0] || null, next: plan.blocks.find(b => b.start > min) || null };
}

// ───────────────────────── bloqueo ─────────────────────────
const excused = (s, key, nowISO) => (s.excuses || []).some(e => e.key === key && (!e.until || e.until > nowISO));
export function lockStatus(s, now, ctx = {}) {
  const L = s.settings?.lock || {}; const { date, min } = now;
  if (L.enabled === false || !isActive(s, date)) return { locked: false, reasons: [] };
  const reasons = []; const nowISO = isoOf(date, min); const grace = L.graceMin ?? 30; const dow = isoDow(date);
  if (softOn(s, date)) { const fa = s.focus?.active; if (fa && ctx.app && L.focusTimerLock !== false && !excused(s, `focusrun:${fa.start}`, nowISO)) reasons.push({ key: `focusrun:${fa.start}`, title: `Estás en enfoque${fa.subject ? ': ' + fa.subject : ''} (${Math.round(focusElapsed(fa, ctx.nowMs))} min)`, excusable: true, temp: true, focus: true }); return { locked: reasons.length > 0, reasons }; } // en «lo básico» solo bloquea el enfoque que tú enciendas
  if (L.onlyMine) { // solo bloquean los hábitos que hayas marcado como críticos
    const plan = weekApproved(s, date) ? (ctx.plan || buildDay(s, date, ctx)) : null;
    for (const h of s.habits || []) { if (!h.critical || s.deleted?.[h.id] || !habitOn(h, date)) continue; const id = `habit:${h.id}`; const b = plan?.blocks.find(x => x.id === id);
      if (isDoneLike(blockStatus(s, date, id)) || Math.max(b ? b.end : 0, hm(L.mineAt || '21:00')) > min || excused(s, `block:${date}:${id}`, nowISO)) continue; reasons.push({ key: `block:${date}:${id}`, title: `${h.title} sin hacer`, blockId: id, excusable: true }); }
    const M = L.mine || {}; const wr = new Set((s.programs || []).filter(p => p.type === 'write').map(p => p.id)); // y, si lo pides, leer, estudiar y el artículo
    for (const b of plan?.blocks || []) { if (!((M.read && b.kind === 'read' && b.bookId) || (M.study && b.kind === 'study' && b.id.startsWith('study:')) || (M.write && wr.has(b.programId)))) continue;
      if (isDoneLike(b.status) || !b.checkable || Math.max(b.end, hm(L.mineAt || '21:00')) > min || excused(s, `block:${date}:${b.id}`, nowISO)) continue; reasons.push({ key: `block:${date}:${b.id}`, title: `${b.title} sin hacer`, blockId: b.id, excusable: true }); }
    // lo que enciendes tú a propósito bloquea siempre: el enfoque en marcha y el modo dormir
    const nw = nightWindow(s, now, ctx); if (nw && ctx.app && !excused(s, `night:${nw.date}`, nowISO)) reasons.push({ key: `night:${nw.date}`, title: `Modo dormir hasta las ${fmt(nw.until % 1440)}`, excusable: true, temp: true, night: true });
    const fa = s.focus?.active; if (fa && ctx.app && L.focusTimerLock !== false && !excused(s, `focusrun:${fa.start}`, nowISO)) reasons.push({ key: `focusrun:${fa.start}`, title: `Estás en enfoque${fa.subject ? ': ' + fa.subject : ''} (${Math.round(focusElapsed(fa, ctx.nowMs))} min)`, excusable: true, temp: true, focus: true });
    return { locked: reasons.length > 0, reasons };
  }
  // semana sin planificar
  if (!weekApproved(s, date) && min >= hm(dow === 7 ? (L.sundayAt || '21:00') : (L.unplannedAt || '12:00')) && !excused(s, `plan:${weekKey(date)}`, nowISO))
    reasons.push({ key: `plan:${weekKey(date)}`, title: 'Semana sin planificar', action: '#/plan', excusable: true, temp: true });
  if (dow === 7 && min >= hm(L.sundayAt || '21:00')) {
    const nk = weekKey(addDays(date, 1));
    if (!s.weeks?.[nk]?.approved && !excused(s, `plan:${nk}`, nowISO)) reasons.push({ key: `plan:${nk}`, title: 'Semana que viene sin planificar', action: '#/plan', excusable: true, temp: true });
  }
  if (weekApproved(s, date)) {
    if (L.weekdayCritical !== false) {
      const plan = ctx.plan || buildDay(s, date, ctx);
      for (const b of plan.blocks) {
        if (!b.critical || !b.checkable || b.kind === 'plan' || b.end + grace > min || isDoneLike(b.status)) continue;
        if (excused(s, `block:${date}:${b.id}`, nowISO)) continue;
        reasons.push({ key: `block:${date}:${b.id}`, title: `${b.title} sin completar`, blockId: b.id, excusable: true });
      }
    }
    if (dow >= 4 && dow <= 6 && (L.weeklyMin ?? 60) > 0) {
      const c = weekCompliance(s, date, ctx);
      if (c.total >= 6 && c.pct < (L.weeklyMin ?? 60) && !excused(s, `week:${weekKey(date)}`, nowISO))
        reasons.push({ key: `week:${weekKey(date)}`, title: `Semana al ${c.pct} % (mínimo ${L.weeklyMin ?? 60} %)`, excusable: true, temp: true });
    }
  }
  if (L.milestones !== false) for (const m of allMilestones(s)) {
    if (m.done || !m.important || !m.due || m.due >= date || excused(s, `ms:${m.id}`, nowISO)) continue;
    reasons.push({ key: `ms:${m.id}`, title: `Hito vencido: ${m.title}`, sub: m.parent, msId: m.id, excusable: true });
  }
  const opens = ctx.opens ?? 0;
  if (L.opensLimit && opens > L.opensLimit && !excused(s, `opens:${date}`, nowISO))
    reasons.push({ key: `opens:${date}`, title: `${opens} aperturas hoy (límite ${L.opensLimit})`, excusable: true, temp: true });
  const mins = ctx.usage?.minutes ?? 0;
  if (L.usageLimit && mins > L.usageLimit && !excused(s, `usage:${date}`, nowISO))
    reasons.push({ key: `usage:${date}`, title: `${mins} min de pantalla hoy (límite ${L.usageLimit})`, excusable: true, temp: true });
  // modo dormir: X minutos antes de acostarte y hasta que te levantas, las apps vigiladas se bloquean
  const nw = nightWindow(s, now, ctx);
  if (nw && ctx.app && !excused(s, `night:${nw.date}`, nowISO)) reasons.push({ key: `night:${nw.date}`, title: `Modo dormir hasta las ${fmt(nw.until % 1440)}`, excusable: true, temp: true, night: true });
  // temporizador de enfoque en marcha: las apps vigiladas se bloquean hasta que lo pares
  const fa = s.focus?.active;
  if (fa && ctx.app && L.focusTimerLock !== false && !excused(s, `focusrun:${fa.start}`, nowISO))
    reasons.push({ key: `focusrun:${fa.start}`, title: `Estás en enfoque${fa.subject ? ': ' + fa.subject : ''} (${Math.round(focusElapsed(fa, ctx.nowMs))} min)`, excusable: true, temp: true, focus: true });
  // modo foco: durante un bloque de estudio o crítico, las apps vigiladas se bloquean aunque vayas al día
  if (L.focusLock && ctx.app && !fa && weekApproved(s, date)) {
    const plan = ctx.plan || buildDay(s, date, ctx); const { cur } = currentBlock(plan, min);
    if (cur && cur.checkable && !isDoneLike(cur.status) && (cur.kind === 'study' || (cur.critical && ['habit', 'project', 'aptitud', 'fixed'].includes(cur.kind))) && !excused(s, `focus:${date}:${cur.id}`, nowISO))
      reasons.push({ key: `focus:${date}:${cur.id}`, title: `Ahora toca ${cur.title} (hasta las ${fmt(cur.end)})`, blockId: cur.id, excusable: true, temp: true, focus: true });
  }
  return { locked: reasons.length > 0, reasons };
}
export function allMilestones(s) {
  const out = [];
  for (const p of s.projects || []) for (const m of p.milestones || []) out.push({ ...m, parent: p.name, faction: p.faction });
  for (const g of s.goals || []) for (const m of g.milestones || []) out.push({ ...m, parent: g.title, faction: g.faction });
  return out;
}
export function weekCompliance(s, date, ctx = {}) {
  const mon = mondayOf(date); let done = 0, total = 0; const by = {};
  for (let d = mon; d < date; d = addDays(d, 1)) {
    for (const b of buildDay(s, d, {}).blocks) {
      if (!b.checkable || b.kind === 'plan') continue;
      const k = b.faction || '_'; by[k] ??= { done: 0, total: 0 }; total++; by[k].total++;
      if (isDoneLike(b.status)) { done++; by[k].done++; }
    }
  }
  return { done, total, pct: total ? Math.round(done / total * 100) : 100, by };
}

// ───────────────────────── notificaciones ─────────────────────────
// Avisos: qué toca y nada más
const LINES = { exigente: { wake: ['Hora de levantarse.'], gym: ['{t}.'], run: ['{t}.'], workout: ['{t}.'], core: ['{t}.'], study: ['{t}.'], habit: ['{t}.'], aptitud: ['{t}.'], project: ['{t}.'], meal: ['{t}{d}.'], close: ['Marca lo hecho y apunta lo nuevo.'], plan: ['Planifica la semana.'],
  commute: ['Hora de salir. {d}.'], class: ['En 10 min: {t}{d}.'], reminder: ['{t}.'], fixed: ['{t}.'], missed: ['Sin marcar: «{t}».'], final: ['«{t}» sin hacer. El móvil se bloquea en breve.'] } };
export function coach(s, kind, b, key) {
  const set = (LINES[s.profile?.tone] || LINES.exigente)[kind] || LINES.exigente.fixed;
  const d = b.detail ? (kind === 'class' ? ' · ' + b.detail : kind === 'meal' ? ': ' + b.detail : b.detail) : '';
  return pick(set, key).replace('{t}', b.title || '').replace('{d}', d);
}
export function notificationsFor(s, plan, ctx = {}) {
  const fx = remindersOn(s, plan.date).filter(r => !r.done).map(r => ({ key: `${plan.date}:${r.id}@${r.at}`, at: r.at, title: r.title, body: r.r.rep ? 'Recordatorio, ' + repLabel(r.r) + '.' : 'Me pediste que te lo recordara.', url: '#/hoy' }));
  if (plan.paused) return fx;
  const fa = s.focus?.active;
  if (fa?.minutes && !fa.pausedAt) { const endMin = fa.startMin + fa.minutes + Math.round((fa.pausedMs || 0) / 60000); if (fa.date === plan.date) fx.push({ key: `focus:${fa.start}`, at: endMin, title: 'Enfoque completado', body: `${fa.minutes} min${fa.subject ? ' de ' + fa.subject : ''}. Para el temporizador y descansa ${fa.minutes >= 50 ? 10 : 5} min.`, url: '#/focus' }); }
  return [...fx, ...healthNotes(s, plan, ctx), ...notificationsForPlan(s, plan, ctx).filter(n => plan.bed == null || plan.party || n.at <= plan.bed + 5)]; // dormido, silencio
}
function notificationsForPlan(s, plan, ctx = {}) {
  plan = { ...plan, blocks: (plan.blocks || []).map(b => b.kind === 'gym' ? { ...b, detail: '' } : b) }; // los ejercicios los sabe la app, no hace falta enseñarlos
  const d = plan.date;
  if (plan.unplanned) {
    const at = isoDow(d) === 7 ? planningAt(s) : hm('10:00');
    return [{ key: `${d}:plan`, at, title: 'Planifica tu semana', body: coach(s, 'plan', {}, d), url: '#/plan' }, { key: `${d}:plan2`, at: at + 120, title: 'Semana sin planificar', body: 'Sin plan no hay LifeOS. Son 3 minutos.', url: '#/plan' }];
  }
  const N = s.settings?.notify || {}; const intensity = N.intensity || 'constante';
  const after = N.reminderAfter ?? 15, repeat = N.repeatAfter ?? 25;
  const out = []; const P = s.profile || {}; const name = (P.name || '').split(' ')[0]; const prog = dayProgress(s, plan);
  for (const b of plan.blocks) {
    const k = b.kind; if (k === 'remind') continue;
    if (k === 'sleep') { out.push({ key: `${d}:sleep`, at: b.start - 15, title: 'En 15 min, a dormir', body: b.detail, url: '#/hoy' }); continue; }
    if (k === 'class') { if (intensity !== 'clave') out.push({ key: `${d}:${b.id}:pre`, at: b.start - 10, title: b.title, body: coach(s, 'class', b, d + b.id), url: '#/hoy' }); continue; }
    if (k === 'commute') { if (b.id === 'commute:go' || b.id.startsWith('go:')) { out.push({ key: `${d}:${b.id}:pre`, at: b.start - 15, title: 'En 15 min sales', body: `${b.title}. Mira el tráfico.`, url: P.trafficUrl || '#/hoy' }); out.push({ key: `${d}:${b.id}`, at: b.start, title: 'Sal ya', body: coach(s, 'commute', b, d + b.id), url: P.trafficUrl || '#/hoy' }); } continue; }
    if (k === 'meal' && !b.checkable) continue;
    if (k === 'wake') out.push({ key: `${d}:wake`, at: b.start, title: `Buenos días${name ? ', ' + name : ''}`, body: `${coach(s, 'wake', b, d)}${b.detail && !/^Sin horario/.test(b.detail) ? ' ' + b.detail + '.' : ''} Hoy: ${MODES[plan.mode] || ''} · ${plan.blocks.filter(x => x.critical).length} críticos${plan.recovery ? ` · recuperación ${plan.recovery.score} %` : ''}.`, url: '#/brief' });
    else if (intensity !== 'clave' || b.critical) { let body = coach(s, k, b, d + b.id); const dur = b.end - b.start; const nx = plan.blocks.find(x => x.start >= b.end && x.checkable && x.kind !== 'sleep');
      if (body.startsWith(b.title + '. ')) body = body.slice(b.title.length + 2);
      if (k === 'supp') body = b.detail ? `${b.detail}.` : 'Tómatelo ahora.';
      if (body.replace(/\.$/, '') === b.title) body = [dur >= 5 ? `${dur} min` : '', b.detail && k !== 'study' ? b.detail : ''].filter(Boolean).join(' · ') || 'Ahora.';
      if (nx && intensity === 'constante') body += ` Después: ${nx.title} a las ${fmt(nx.start % 1440)}.`;
      out.push({ key: `${d}:${b.id}:start@${b.start}`, at: b.start, title: (b.highlight ? 'Lo importante · ' : '') + b.title, body, url: b.url || '#/hoy' }); }
    if (!b.checkable || isDoneLike(b.status) || b.status === 'skip') continue;
    if (intensity === 'constante' || b.critical) out.push({ key: `${d}:${b.id}:miss@${b.end}`, at: b.end + after, title: 'Pendiente', body: coach(s, 'missed', b, d + b.id + 'm') + ' Toca para justificar.', url: '#/justify', pending: b.id });
    if (b.critical && s.settings?.lock?.enabled !== false) out.push({ key: `${d}:${b.id}:final@${b.end}`, at: b.end + Math.min(repeat, (s.settings?.lock?.graceMin ?? 30) - 5), title: 'Último aviso', body: coach(s, 'final', b, d + b.id + 'f'), url: '#/justify', pending: b.id });
  }
  for (const t of s.tasks || []) {
    if (t.done || !['examen', 'parcial'].includes(t.type)) continue;
    const left = diffDays(t.date, d);
    if ([14, 7, 3, 1].includes(left)) out.push({ key: `${d}:exam:${t.id}`, at: (plan.wake ?? hm('09:00')) + 30, title: `${left === 1 ? 'Mañana' : 'En ' + left + ' días'}: ${t.type} de ${t.subject || t.title}`, body: 'El estudio ya está en tu plan.', url: '#/semana' });
  }
  if (mod(s, 'nutrition')) {
    const T = s.nutrition?.targets || {}; const nl = s.nutrition?.log?.[d] || []; const prot = nl.reduce((t, x) => t + (Number(x.protein) || 0), 0); const water = s.nutrition?.water?.[d] || 0;
    if (T.protein && T.protein - prot > 20) out.push({ key: `${d}:protein`, at: hm('20:00'), title: `Te faltan ${T.protein - prot} g de proteína`, body: 'Tenlo en cuenta en la cena.', url: '#/salud' });
    if (T.water && water < T.water / 2) out.push({ key: `${d}:water`, at: hm('17:00'), title: 'Vas corto de agua', body: `${(water / 1000).toFixed(1).replace('.', ',')} de ${(T.water / 1000).toFixed(1).replace('.', ',')} L. Un vaso ahora.`, url: '#/hoy' });
  }
  if (intensity !== 'clave') out.push({ key: `${d}:midday`, at: hm('13:15'), title: `Mitad del día · ${prog.pct} %`, body: prog.pct >= 50 ? 'Quedan ' + (prog.total - prog.done) + '.' : 'Quedan ' + (prog.total - prog.done) + '. Recupera en el próximo hueco.', url: '#/hoy' });
  return out.sort((a, b) => a.at - b.at);
}

// ───────────────────────── sugerencias (siempre las aceptas tú) ─────────────────────────
export function recommendations(s, date, ctx = {}) {
  const recs = []; const seen = new Set([...(s.acceptedRecs || []), ...(s.dismissedRecs || [])]);
  const add = (r) => { if (!seen.has(r.id)) recs.push(r); };
  const days = (n) => Array.from({ length: n }, (_, i) => addDays(date, -1 - i));
  const T = s.training || {}; const dow = isoDow(date);
  if (mod(s, 'training')) {
    const runs = days(14).filter(d => s.log?.[d]?.blocks?.run?.status === 'done').length;
    if (runs >= 5) { const km = Math.round(((T.runKm || 3) + 0.5) * 10) / 10; add({ id: `run-${km}`, title: `¿Subir la carrera a ${String(km).replace('.', ',')} km?`, body: `${runs} carreras en dos semanas.`, action: { type: 'setRunKm', value: km } }); }
    const ws = weekStats(s, date);
    if (dow >= 3 && ws.gymPlan - ws.gym >= 1 && !examSoon(s, date)) add({ id: `comp-${weekKey(date)}-${ws.gym}`, title: 'Vas por detrás en el gym esta semana', body: '¿Añado un full body de 25 min hoy?', action: { type: 'addBlockToday', block: { id: 'comp:home', kind: 'gym', title: 'Full body en casa', minutes: 25, faction: mf(s, 'training'), critical: true } } });
  }
  if (mod(s, 'wake')) {
    const wakes = days(7).filter(d => s.log?.[d]?.blocks?.wake?.status === 'done').length;
    if (days(7).filter(d => s.log?.[d]).length >= 5 && wakes < 4 && s.profile?.wake?.reachBy > date) add({ id: `ramp-${weekKey(date)}`, title: '¿Frenar la rampa de madrugar una semana?', body: `${wakes}/7 despertares a tiempo.`, action: { type: 'delayRamp', days: 7 } });
  }
  for (const t of s.tasks || []) if (!t.done && ['examen', 'parcial'].includes(t.type)) {
    const left = diffDays(t.date, date);
    if (left > 2 && left <= 10 && !(t.sessions >= 8)) add({ id: `exam8-${t.id}`, title: `${t.subject || t.title} en ${left} días`, body: '¿Subir a 8 sesiones de estudio?', action: { type: 'setSessions', taskId: t.id, value: 8 } });
  }
  for (const g of goalAdvice(s, date)) add(g);
  if (suppGate(s, date).ok) for (const x of suppAdvice(s, date, ctx).slice(0, 2)) add({ id: x.id, title: x.t, body: x.b, action: x.add ? { type: 'suppAdd', bank: x.add } : { type: 'go', route: 'supps' } });
  return recs;
}

// ───────────────────────── progreso de objetivos ─────────────────────────
export function streakOf(s, id, date) {
  let n = 0; let d = date;
  if (s.log?.[d]?.blocks?.[id]?.status !== 'done') d = addDays(d, -1);
  while (s.log?.[d]?.blocks?.[id]?.status === 'done') { n++; d = addDays(d, -1); }
  return n;
}
export function goalProgress(s, g, today) {
  bindState(s);
  const a = g.auto; let current = g.current ?? 0; let target = g.target ?? 1;
  if (a?.type === 'count') { current = 0; const from = a.from || `${s.edition || today.slice(0, 4)}-01-01`; for (const [d, v] of Object.entries(s.log || {})) if (d >= from && Object.entries(v.blocks || {}).some(([id, x]) => (id === a.prefix || id.startsWith(a.prefix + ':')) && x.status === 'done')) current++; }
  else if (a?.type === 'streak') current = streakOf(s, a.id, today);
  else if (a?.type === 'cushion') current = s.finance?.cushion || 0;
  else if (a?.type === 'runLong') current = Math.max(g.current || 0, 0, ...runHistory(s, today, {}, 400).map(x => x.km));
  else if (a?.type === 'runKm') current = s.training?.runKm || 0;
  else if (a?.type === 'composite') {
    const comps = (a.components || []).map(c => componentStatus(s, c, today));
    const met = comps.filter(c => c.state === 'ok').length, known = comps.filter(c => c.state !== 'nodata').length;
    return { current: met, target: comps.length, pct: comps.length ? Math.round(met / comps.length * 100) : 0, composite: comps, state: !known ? 'nodata' : met === comps.length ? 'ok' : 'behind' };
  }
  else if (a?.type === 'whoop' && (WHOOP_METRICS[a.metric]?.year || WHOOP_METRICS[a.metric]?.last || WHOOP_METRICS[a.metric]?.month)) {
    current = metricValue(a.metric, today, 7) ?? 0; // acumulados (libros del año, cartera…): usan el ritmo por fecha de abajo
  }
  else if (a?.type === 'whoop') {
    current = WHOOP_METRICS[a.metric]?.week ? metricValue(a.metric, today) : whoopValue(a.metric, today, a.window || 7);
    if (WHOOP_METRICS[a.metric]?.week && current != null) { // semanales: comparamos con lo que tocaría a estas alturas de semana
      const down = (a.dir || WHOOP_METRICS[a.metric]?.dir) === 'down'; const exp = Math.round(target * isoDow(today) / 7);
      const pct = down ? (current <= target ? 100 : Math.round(target / current * 100)) : Math.min(100, Math.round(current / (target || 1) * 100));
      return { current, target, pct, whoop: true, week: true, expected: exp, down, state: down ? (current <= exp ? 'ok' : 'behind') : isoDow(today) < 3 || current >= exp * .85 ? 'ok' : 'behind' };
    }
    const down = (a.dir || WHOOP_METRICS[a.metric]?.dir) === 'down';
    if (current == null) return { current: null, target, pct: 0, whoop: true, down, state: 'nodata' };
    const ok = down ? current <= target : current >= target; const bl = g.baseline;
    const pct = ok ? 100 : (bl != null && bl !== target && (down ? bl > target : bl < target)) ? Math.max(0, Math.min(99, Math.round((current - bl) / (target - bl) * 100))) : down ? Math.min(99, Math.round(target / current * 100)) : Math.min(99, Math.round(current / (target || 1) * 100));
    return { current, target, pct, whoop: true, down, state: ok ? 'ok' : 'behind' };
  }
  const pct = Math.max(0, Math.min(100, Math.round(current / (target || 1) * 100)));
  // ritmo: cuánto deberías llevar a estas alturas si el objetivo tiene fecha
  let expected = null, state = null;
  if (g.deadline && target && !(a?.type === 'streak')) {
    const from = g.start || startDate(s) || `${s.edition || today.slice(0, 4)}-01-01`;
    const total = Math.max(1, diffDays(g.deadline, from)), done = Math.max(0, Math.min(total, diffDays(today, from)));
    expected = Math.round(target * done / total * 10) / 10;
    state = current >= target ? 'done' : today > g.deadline ? 'late' : done < 7 ? 'ok' : current >= expected * .9 ? 'ok' : 'behind';
  }
  return { current: Math.round(current * 100) / 100, target, pct, expected, state };
}

// Objetivos que mueven el plan: si vas por detrás, el día se ajusta.
export function goalAdaptations(s, date, ctx = {}) {
  const ad = { bedShift: 0, easy: false, cardio: false, hiit: false, walk: false, consistency: false, habits: new Set(), extra: null, notes: [] };
  for (const g of s.goals || []) {
    if (g.adapt === false || !g.auto) continue;
    if (g.auto.type === 'composite') { if (realToday(s) && date > addDays(realToday(s), 6)) continue; // más allá de una semana no hay datos con los que decidir
      const y = addDays(date, -1); const comps = (g.auto.components || []).map(c => componentStatus(s, c, y, ctx)).filter(c => c.state === 'behind');
      const short = (c) => c.name.toLowerCase();
      for (const c of comps) {
        if (c.metric === 'sleepConsistency' && !ad.consistency) { ad.consistency = true; ad.notes.push({ k: 'consistency', t: `${g.title}: ${short(c)} baja → misma hora de dormir y despertar todos los días.` }); }
        if (c.metric === 'sleepHours' && !ad.bedShift && !(c.value > (c.max || 99))) { ad.bedShift = -30; ad.notes.push({ k: 'bed', t: `${g.title}: horas de sueño por debajo → a dormir 30 min antes.` }); }
        if (['z13', 'rhr'].includes(c.metric) && !ad.cardio) { ad.cardio = true; ad.notes.push({ k: 'cardio', t: `${g.title}: ${short(c)} por detrás → cardio suave (zona 2) si hay hueco.` }); }
        if (['z45', 'vo2max'].includes(c.metric) && !ad.hiit) { ad.hiit = true; ad.notes.push({ k: 'hiit', t: `${g.title}: ${short(c)} por detrás → intervalos cortos si el cuerpo lo permite.` }); }
        if (['strengthMin', 'leanMass'].includes(c.metric) && !ad.extra) { ad.extra = 'gym'; ad.notes.push({ k: 'extra', t: `${g.title}: ${short(c)} por detrás → sesión de fuerza extra si cabe.` }); }
        if (c.metric === 'steps' && !ad.walk) { ad.walk = true; ad.notes.push({ k: 'walk', t: `${g.title}: pasos por debajo → paseo de 20 min.` }); }
      }
      continue;
    }
    const pr = goalProgress(s, g, addDays(date, -1)); if (pr.state !== 'behind') continue;
    const a = g.auto;
    if (a.type === 'whoop') {
      if (['sleepHours', 'sleepPerf', 'recovery', 'hrv', 'rhr'].includes(a.metric) && !ad.bedShift) { ad.bedShift = -30; ad.notes.push({ k: 'bed', t: `«${g.title}» va por detrás: hoy a dormir 30 min antes.` }); }
      if (['recovery', 'hrv', 'rhr'].includes(a.metric)) ad.easy = true;
      if (a.metric === 'strain') { ad.cardio = true; ad.notes.push({ k: 'cardio', t: `«${g.title}» va por detrás: añado cardio suave si hay hueco.` }); }
    } else if ((a.type === 'count' || a.type === 'streak') && String(a.prefix || a.id).startsWith('habit:')) {
      ad.habits.add(String(a.prefix || a.id).slice(6)); ad.notes.push({ k: 'habit', t: `«${g.title}» va por detrás: hoy ese hábito es crítico.` });
    } else if (a.type === 'count' && ['gym', 'run'].includes(a.prefix) && !ad.extra) { ad.extra = a.prefix; ad.notes.push({ k: 'extra', t: `«${g.title}» va por detrás: sesión extra si hay hueco.` }); }
  }
  return ad;
}

// Músculos: se encienden el día que tocan o que los entrenas y se apagan un poco cada día. Con mala recuperación tardan más en apagarse
export function muscleHeat(s, date, ctx = {}, of = () => [], live = null) {
  const H = histOf(ctx); const heat = {}, today = {}; const put = (L, k, bag) => { for (const [m, w] of Object.entries(L)) bag[m] = Math.max(bag[m] || 0, w * k); };
  const load = (ex) => { const out = {}; for (const e of ex || []) of(e).forEach((m, i) => { out[m] = Math.max(out[m] || 0, i ? .6 : 1); }); return out; };
  const LEG = { 'Cuádriceps': .7, 'Femoral y glúteo': .6, 'Gemelos': .7 }; const list = (rid) => ((s.training?.routines || []).find(r => r.id === rid)?.exercises || []).map(e => exOf(e).name);
  let k = 1;
  for (let i = 0; i < 12; i++) { const d = addDays(date, -i); if (i) { const r = H[addDays(d, 1)]?.recovery; k *= r == null ? .68 : r < 34 ? .8 : r < 67 ? .7 : .6; }
    const ses = (s.training?.sessions || []).filter(x => x.date === d && !s.deleted?.[x.id]); for (const x of ses) put(load((x.exercises || []).map(e => exOf(e.name).name)), k, heat);
    const P = i ? null : live; const B = s.log?.[d]?.blocks || {}; const ids = Object.keys(B).filter(id => B[id].status === 'done');
    if (ids.some(id => id === 'run' || /^run:|^goal:(cardio|hiit)/.test(id) || (/^prog:/.test(id) && (s.programs || []).some(q => q.type === 'run' && id.startsWith(`prog:${q.id}:`))))) put(LEG, k, heat);
    if (!ses.length && ids.some(id => id === 'gym' || id.startsWith('comp:gym'))) { const b = (P || buildDay(s, d, { ...ctx, _base: true })).blocks.find(b => b.kind === 'gym' && isDoneLike(b.status)); if (b?.routineId) put(load(list(b.routineId)), k, heat); }
    if (!i && live) for (const b of live.blocks) { if (b.kind === 'gym') put(load(list(b.routineId)), 1, today); else if (b.kind === 'run') put(LEG, 1, today); } }
  for (const m of Object.keys(heat)) if (heat[m] < .06) delete heat[m];
  return { heat, today };
}
// Lo que el plan ha puesto hoy por tus métricas, dicho en corto
export function healthAdds(s, plan) {
  const out = []; for (const b of plan.blocks || []) if (/^goal:/.test(b.id)) out.push({ k: b.id, t: `${b.title} a las ${fmt(b.start)}`, why: { 'goal:walk': 'vas corto de pasos', 'goal:cardio': 'te falta cardio suave', 'goal:hiit': 'te faltan minutos fuertes' }[b.id] || 'por tus métricas' });
  if (plan.healthBed) out.push({ k: 'bed', t: plan.bed != null ? `A dormir a las ${fmt(plan.bed)}` : 'A dormir antes', why: 'estás durmiendo poco' });
  return out;
}
// Cruces de meta: lo semanal se mira al cerrar la semana; lo demás, ayer contra anteayer
export function healthShifts(s, date, ctx = {}) {
  const g = (s.goals || []).find(x => x.auto?.type === 'composite' && !s.deleted?.[x.id]); if (!g) return [];
  const out = []; const y = addDays(date, -1); const H = histOf(ctx); const nums = Object.keys(H).filter(d => d >= addDays(date, -45)).length; if (nums < 7) return [];
  for (const c of g.auto.components || []) { const m = WHOOP_METRICS[c.metric] || {}; if (m.manual) continue;
    let a, b; if (m.week) { if (isoDow(date) !== 1) continue; const pre = addDays(date, -8); const any = (e) => [0, 1, 2, 3, 4, 5, 6].some(i => H[addDays(e, -i)]?.[c.metric] != null); if (!any(y) || !any(pre)) continue; a = weekSum(c.metric, y, ctx) >= c.target; b = weekSum(c.metric, pre, ctx) >= c.target; }
    else { const A = componentStatus(s, c, y, ctx), B = componentStatus(s, c, addDays(date, -2), ctx); if (A.state === 'nodata' || B.state === 'nodata') continue; a = A.state === 'ok'; b = B.state === 'ok'; }
    if (a !== b) out.push({ metric: c.metric, name: m.name, up: a }); }
  return out;
}
export function healthNotes(s, plan, ctx = {}) {
  const d = plan.date; if (plan.paused || plan.unplanned || !(s.goals || []).some(x => x.auto?.type === 'composite' && !s.deleted?.[x.id])) return [];
  const out = []; const at = Math.max((plan.wake ?? 480) + 30, 480); const url = '#/f/fisico';
  const A = healthAdds(s, plan); const prev = A.length ? healthAdds(s, buildDay(s, addDays(d, -1), ctx)) : []; const had = new Set(prev.map(x => x.k)); const fresh = A.filter(x => !had.has(x.k));
  if (fresh.length) out.push({ key: `hs:plan:${d}`, at, title: 'He cambiado tu agenda', body: fresh.map(x => `${x.t}: ${x.why}.`).join(' '), url });
  const S = healthShifts(s, d, ctx), wk = weekKey(d); const up = S.filter(x => x.up), down = S.filter(x => !x.up);
  if (up.length) out.push({ key: `hs:up:${wk}:${up.map(x => x.metric).sort().join('+')}`, at: at + 1, title: 'Mejora', body: `${up.map(x => x.name).join(' y ')}: ya en tu meta.`, url });
  if (down.length) out.push({ key: `hs:down:${wk}:${down.map(x => x.metric).sort().join('+')}`, at: at + 1, title: 'Por debajo de tu meta', body: `${down.map(x => x.name).join(' y ')}.${softOn(s, d) ? '' : ' Lo tengo en cuenta en tu agenda.'}`, url });
  return out;
}

// ───────────────────────── captura rápida ─────────────────────────
export const norm = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const DOWN = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MRE = '(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)';
const mIdx = (x) => MONTHS.indexOf(x === 'setiembre' ? 'septiembre' : x);
const realDate = (y, m, d) => { const D = new Date(Date.UTC(y, m - 1, d)); return D.getUTCFullYear() === y && D.getUTCMonth() === m - 1 && D.getUTCDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; };
const p_esc = (x) => norm(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const cap1 = (x) => x ? x[0].toUpperCase() + x.slice(1) : x;
// Entiende frases como «examen de macro el martes a las 9», «cena con Ana el viernes 21:30», «gym todos los lunes de 18 a 19:30»
// «pádel los martes a las 19 durante 6 semanas», «meditar 10 min cada día hasta el 30 de marzo»: algo que se repite y luego se acaba
const NUMW = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12 }, MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const habitOn = (h, date) => !(h.days?.length && !h.days.includes(isoDow(date))) && !(h.from && date < h.from) && !(h.to && date > h.to);
function pullPeriod(raw, t, s, today) {
  const WD = '(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)'; if (/^viaje/.test(t)) return null;
  const rep = /\b(cada|todos|todas|a diario|entre semana|laborables|los|de lunes a)\b/.test(t) || new RegExp(`${WD}(\\s*,\\s*${WD})*\\s+y\\s+${WD}`, 'i').test(raw); if (!rep) return null;
  const sd = startDate(s); let from = sd && sd > today ? sd : today, to = null, cut = null, m; const MM = MESES.join('|');
  const day = (d, mo, base) => { const mi = String(MESES.indexOf(norm(mo)) + 1).padStart(2, '0'); let y = Number(base.slice(0, 4)); let x = `${y}-${mi}-${String(d).padStart(2, '0')}`; if (x < base) x = `${y + 1}${x.slice(4)}`; return x; };
  if ((m = raw.match(new RegExp(`\\s*,?\\s*(?:del?|desde el)\\s+(\\d{1,2})\\s+de\\s+(${MM})\\s+(?:al|hasta el)\\s+(\\d{1,2})\\s+de\\s+(${MM})`, 'i')))) { from = day(m[1], m[2], today); to = day(m[3], m[4], from); cut = m[0]; }
  else if ((m = raw.match(new RegExp(`\\s*,?\\s*hasta (?:el )?(\\d{1,2})\\s+de\\s+(${MM})`, 'i')))) { to = day(m[1], m[2], today); cut = m[0]; }
  else if ((m = raw.match(/\s*,?\s*(?:durante|por|en)?\s*(?:los |las )?(?:pr[oó]xim[oa]s |siguientes )?(\d{1,2}|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce)\s+(d[ií]as?|semanas?|mes(?:es)?)\b/i)) && /durante|por|pr[oó]xim|siguiente/i.test(m[0])) { const n = Number(m[1]) || NUMW[m[1].toLowerCase()]; const u = norm(m[2])[0]; if (u === 'd') to = addDays(from, n - 1); else if (u === 's') to = addDays(from, n * 7 - 1); else { const d = new Date(from + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); to = addDays(d.toISOString().slice(0, 10), -1); } cut = m[0]; }
  if (!to) return null; let r = raw.replace(cut, ' ').replace(/\s+/g, ' ').trim(); let days = null;
  if (/\b(entre semana|de lunes a viernes)\b/i.test(r)) { days = [1, 2, 3, 4, 5]; r = r.replace(/\b(entre semana|de lunes a viernes)\b/i, 'cada día'); }
  else if (!/\b(cada|todos los|todas las|a diario)\b/i.test(r)) r = r.replace(new RegExp(`\\b(?:los |las )?(${WD}(?:(?:\\s*,\\s*|\\s+y\\s+)(?:los )?${WD})*)`, 'i'), (a, b) => 'todos los ' + b.replace(/s[aá]bados/i, 'sábado').replace(/domingos/i, 'domingo'));
  if (/todos los .*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)/i.test(r) && !/\ba las|\d[:h]\d|de \d{1,2} a \d/i.test(r) && /\d+\s*(min|h)/i.test(r)) { const tr = norm(r); days = [1, 2, 3, 4, 5, 6, 7].filter(d => tr.includes(norm(DOWS[d - 1]))); r = r.replace(new RegExp(`todos los ${WD}(?:(?:\\s*,\\s*|\\s+y\\s+)(?:los )?${WD})*`, 'i'), 'cada día'); }
  return { r, from, to, days };
}
// Un libro escrito de cualquier manera: «libro Sapiens 450 páginas», «El libro de enero es Sapiens, de 450 pág», «Sapiens 450 páginas»
export function parseBook(raw) {
  const M = MESES.join('|'); let t = String(raw).replace(/[()«»“”"]/g, ' ').replace(/\s+/g, ' ').trim(); if (/\b(cada|diari[oa]|todos los|al d[ií]a|por d[ií]a|examen|entrega|estudiar|repasar|hasta la|voy por|p[aá]gina \d)\b/i.test(t)) return null;
  const pre = t.match(new RegExp(`^(?:mi |el |nuevo |a[ñn]ade |apunta |pon )*libro(?:\\s+(?:de |del |para )?(?:este |el )?(?:mes|${M}))?(?:\\s+(?:de|del)\\s+(?:mes|${M}))?\\s*(?:es|ser[aá]|:|-|=)?\\s*`, 'i')) || t.match(/^(?:estoy leyendo|voy a leer|quiero leer|empiezo a leer|empiezo|leyendo|leer)\s+/i);
  const pm = t.match(/[\s,;:–-]*(?:de |con |tiene |son )*(\d{2,4})\s*(?:p[aá]gs?\b\.?|p[aá]ginas?|p\b\.?)/i) || (pre && /libro/i.test(pre[0]) ? t.match(/[\s,;]+(\d{3,4})$/) : null);
  if (!pm && !(pre && /libro/i.test(pre[0]))) return null; if (!pm && /\b(comprar|devolver|para el|el lunes|el martes|ma[ñn]ana|biblioteca)\b/i.test(t)) return null;
  let x = t; if (pm) x = x.slice(0, pm.index) + ' ' + x.slice(pm.index + pm[0].length); if (pre) x = x.slice(pre[0].length);
  x = x.replace(new RegExp(`\\s+(?:en|para|de)\\s+(?:este mes|${M})\\s*$`, 'i'), '').replace(/^[\s,:;–-]+|[\s,:;–-]+$/g, '').replace(/\s+(de|con|y)$/i, '').trim(); if (x.length < 2 || /^\d{1,2}$/.test(x)) return null;
  return { kind: 'book', title: x[0].toUpperCase() + x.slice(1), pages: pm ? Number(pm[1]) : null };
}
export function parseCapture(text, s, today, nowMin = logicalNow(localNow(s?.profile?.tz || 'Europe/Madrid')).min) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim(); const t = norm(raw);
  if (REM_RE.test(raw)) return parseReminder(raw, today, nowMin);
  if (!raw || !/[a-z0-9]/i.test(t)) return { kind: 'none' };
  { const P = pullPeriod(raw, t, s, today); if (P) { let x = parseCapture(P.r, s, today, nowMin); if (P.days && x.kind === 'habit') x = { ...x, days: P.days }; if (P.days && x.kind === 'recurring') x = { ...x, days: P.days }; if (x.kind === 'habit' && x.at && !x.minutes) x.minutes = 30; if (['habit', 'recurring', 'error'].includes(x.kind)) return x.kind === 'error' ? x : { ...x, from: P.from, to: P.to }; } }
  if (/^(cena|comida|almuerzo|quedada|merienda)\b/.test(t) && /\b(el \d{1,2} de|el (lunes|martes|miercoles|jueves|viernes|sabado|domingo)|manana|pasado manana)\b/.test(t) && !/\ba las? \d|\d[:h.]\d{2}|\d\s*h\b/.test(t)) return { kind: 'error', msg: `¿A qué hora? Por ejemplo: «${raw} a las 21:30».` };
  if (/^(salgo|fiesta|me voy de fiesta)/.test(t)) return { kind: 'party' };
  { const b = parseBook(raw); if (b) return b; }
  let m;
  if ((m = t.match(/^agua\s*(\d+)/))) return { kind: 'water', ml: Number(m[1]) < 10 ? Number(m[1]) * 1000 : Number(m[1]) };
  // comidas: solo para apuntar lo que ya has comido («cena: pasta», «he cenado pasta», «ayer cené pizza»)
  const past = t.match(/^(?:ayer\s+)?(?:he\s+)?(desayunado|comido|almorzado|merendado|cenado|desayune|comi|almorce|merende|cene)\b\s*(.*)$/);
  const mealW = t.match(/^(desayuno|comida|almuerzo|merienda|cena|snack|picoteo)\b\s*(:?)\s*(.*)$/);
  if (past || (mealW && (mealW[2] || !/\b(con|a las|\d{1,2}[:h]\d{2}|lunes|martes|miercoles|jueves|viernes|sabado|domingo|manana|el \d)/.test(mealW[3])))) {
    const word = past ? { desayunado: 'Desayuno', desayune: 'Desayuno', comido: 'Comida', comi: 'Comida', almorzado: 'Comida', almorce: 'Comida', merendado: 'Merienda', merende: 'Merienda', cenado: 'Cena', cene: 'Cena' }[past[1]] : cap1(mealW[1]);
    const txt = past ? raw.replace(/^(ayer\s+)?(he\s+)?\S+\s*/i, '') : raw.replace(/^\S+\s*:?\s*/, '');
    const p = t.match(/(\d+)\s*g?\s*(?:de\s*)?prot/); const k = t.match(/(\d+)\s*kcal/);
    return { kind: 'meal', meal: word, text: txt, protein: p ? Number(p[1]) : null, kcal: k ? Number(k[1]) : null, date: /^ayer\b/.test(t) ? addDays(today, -1) : null };
  }
  if (/^(objetivo|meta)[: ]/.test(t)) { const ti = raw.replace(/^(objetivo|meta)[: ]\s*/i, '').trim(); return ti ? { kind: 'goal', title: ti } : { kind: 'error', msg: 'Escribe el objetivo después de «objetivo:».' }; }
  for (const p of s.projects || []) {
    const keys = [p.name, ...(p.aliases || [])].map(norm);
    if (keys.some(k => t.startsWith(k + ' ') || t === k)) { const num = t.match(/(\d+(?:[.,]\d+)?)/); return { kind: 'projectLog', projectId: p.id, text: raw, value: num ? Number(num[1].replace(',', '.')) : null }; }
  }
  // delegar y regalos
  if ((m = raw.match(/^(?:delegar|delego|encargar|encargo|pedir)\s+(?:a\s+)?(.*)$/i))) {
    const rest = m[1].trim().replace(/^[:,\s]+(?=\S)/, (x) => x); let who, what; const c = rest.match(/^([^:,]+?)\s*[:,]\s*(.*)$/);
    if (c) { who = c[1].trim(); what = c[2].trim(); } else { const w = rest.split(' '); who = w.shift() || ''; what = w.join(' '); }
    who = who.replace(/^[\s:,.;-]+/, ''); if (!who || !/\p{L}/u.test(who)) return { kind: 'error', msg: 'Dime a quién: «delegar a Marta: las diapositivas».' };
    if (!what) return { kind: 'error', msg: `¿Qué le delegas a ${who}? «delegar a ${who}: …»` };
    const dd = findDate(norm(what), today); if (dd === 'bad') return { kind: 'error', msg: 'Esa fecha no existe.' };
    return { kind: 'delegate', who, what: cleanTitle(what), due: dd || addDays(today, 3) };
  }
  if ((m = raw.match(/^(?:regalo|regalar)\s+(?:para|a)\s+(.*)$/i)) || (m = raw.match(/^cumple(?:anos|años)?\s+de\s+(.*)$/i))) {
    const isB = /^cumple/i.test(raw); const rest = m[1].trim(); const c = rest.match(/^([^:,]+?)\s*[:,]\s*(.*)$/); let who = c ? c[1] : rest, idea = c ? c[2] : '';
    const dd = findDate(norm(rest), today); if (dd === 'bad') return { kind: 'error', msg: 'Esa fecha no existe.' };
    who = who.replace(/\s+(el|para el)\s+\d.*$/i, '').replace(new RegExp('\\s+\\d{1,2}\\s*(de\\s*)?' + MRE + '.*$', 'i'), '').trim();
    who = who.replace(/^[\s:,.;-]+/, ''); if (!who || !/\p{L}/u.test(who)) return { kind: 'error', msg: 'Dime para quién: «regalo para mamá: libro».' };
    return { kind: 'gift', who: cap1(who), idea: cleanTitle(idea), date: dd, occasion: isB ? 'Cumpleaños' : '' };
  }
  // viaje: «viaje a Roma del 3 al 5 de enero»
  if ((m = t.match(/^viaje\s+a\s+(.+?)\s+del?\s+(\d{1,2})(?:\s*de\s*([a-z]+))?\s+al?\s+(\d{1,2})\s*(?:de\s*)?([a-z]+)/))) {
    const y0 = Number(today.slice(0, 4)); const mT = mIdx(m[5]); const mF = m[3] ? mIdx(m[3]) : mT; if (mT < 0 || mF < 0) return { kind: 'error', msg: 'No entiendo las fechas del viaje.' };
    let from = realDate(y0, mF + 1, Number(m[2])), to = realDate(y0, mT + 1, Number(m[4])); if (!from || !to) return { kind: 'error', msg: 'Esa fecha no existe.' };
    if (to < today) { from = realDate(y0 + 1, mF + 1, Number(m[2])); to = realDate(y0 + 1, mT + 1, Number(m[4])); }
    if (from > to) from = realDate(Number(to.slice(0, 4)) - (mF > mT ? 1 : 0), mF + 1, Number(m[2]));
    const dest = raw.match(/^viaje\s+a\s+(.+?)\s+del?\s+\d/i)[1]; return { kind: 'trip', dest: cap1(dest), from, to };
  }
  if (/\bno hay clases?\b|\bse cancela|\bsin clases?\b|\b(clase|clases) (cancelada|suspendida)/.test(t) || /\b(clase|clases)\b.*\b(pasa|cambia|se mueve|es)\b.*\b(a las|de \d)/.test(t)) {
    const dd = findDate(t, today); if (dd === 'bad') return { kind: 'error', msg: 'Esa fecha no existe.' }; const day = dd || today; const term = activeTerm(s, day);
    if (!term) return { kind: 'error', msg: `Ese día no tienes clases en tu horario (${prettyDate(day, { dow: false })}).` };
    const list = term.blocks.filter(b => b.dow === isoDow(day)); const hit = list.find(b => t.includes(norm(b.subject)) || norm(b.subject).split(/\s+/).filter(w => w.length > 4).some(w => t.includes(w)));
    const off = /\bno hay|\bse cancela|\bsin clase|cancelada|suspendida/.test(t);
    if (off) return hit ? { kind: 'classChange', date: day, cid: `class:${hit.subject}:${hit.start}`, off: true, label: `Sin ${hit.subject} el ${prettyDate(day, { dow: false })}` } : { kind: 'classChange', date: day, all: true, label: `Sin clases el ${prettyDate(day)}` };
    if (!hit) return { kind: 'error', msg: `¿Qué clase? Ese día tienes ${list.map(b => b.subject).join(', ') || 'ninguna'}.` };
    const tm2 = t.match(/(\d{1,2})(?:[:h.](\d{2}))?\s*(?:a|-|hasta)\s*(?:las\s+)?(\d{1,2})(?:[:h.](\d{2}))?/) || t.match(/a las (\d{1,2})(?:[:h.](\d{2}))?/);
    if (!tm2) return { kind: 'error', msg: '¿A qué hora pasa? «… pasa a las 15».' };
    const st = `${String(tm2[1]).padStart(2, '0')}:${tm2[2] || '00'}`; const len = hm(hit.end) - hm(hit.start); const en = tm2[3] ? `${String(tm2[3]).padStart(2, '0')}:${tm2[4] || '00'}` : fmt(hm(st) + len);
    if (hm(st) > 1439 || hm(en) <= hm(st)) return { kind: 'error', msg: 'Esa hora no cuadra.' };
    return { kind: 'classChange', date: day, cid: `class:${hit.subject}:${hit.start}`, start: st, end: en, label: `${hit.subject} el ${prettyDate(day, { dow: false })}: ${st}–${en}` };
  }
  let type = 'tarea';
  if (/\b(examen|final)\b/.test(t)) type = 'examen'; else if (/\b(parcial|test|quiz|control)\b/.test(t)) type = 'parcial';
  else if (/\b(entrega|entregar|presentacion|ensayo)\b/.test(t)) type = 'entrega';
  let subject = null;
  for (const sb of s.subjects || []) if ([sb.name, ...(sb.aliases || [])].map(norm).some(a => a && t.includes(a))) { subject = sb.name; break; }
  const date = findDate(t, today); if (date === 'bad') return { kind: 'error', msg: 'Esa fecha no existe. Revísala y vuelve a escribirla.' };
  // horas: «a las 9», «9:30», «21h», «de 18 a 19:30», «18:00 - 19:30»
  let time = null, end = null; const H = (h, mi) => (h > 23 || mi > 59) ? 'bad' : `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
  const rg = t.match(/\bde\s+(?:las\s+)?(\d{1,2})(?:[:h.](\d{2}))?\s+a\s+(?:las\s+)?(\d{1,2})(?:[:h.](\d{2}))?\b(?!\s*(?:de\s+)?(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre))/) || t.match(/(?<![\/\d])\b(\d{1,2})(?:[:h.](\d{2}))?\s*(?:-|–|hasta)\s*(\d{1,2})(?:[:h.](\d{2}))?h?\b(?![\/\d])/);
  const tm = t.match(/(?<![\/\d])\b(\d{1,2})[:h.](\d{2})\b/) || t.match(/\ba las (\d{1,2})\b(?![:/\d])()/) || t.match(/(?<![\/\d])\b(\d{1,2})h\b()/);
  if (rg) { time = H(Number(rg[1]), Number(rg[2] || 0)); end = H(Number(rg[3]), Number(rg[4] || 0)); }
  else if (tm) time = H(Number(tm[1]), Number(tm[2] || 0));
  if (time === 'bad' || end === 'bad') return { kind: 'error', msg: 'Esa hora no existe (las horas van de 00:00 a 23:59).' };
  if (time && end && end <= time) end = null;
  // duración: «2 horas», «45 min», «1h30»
  let minutes = null; const du = t.match(/\b(\d+(?:[.,]\d+)?)\s*(?:h|horas?)\b(?:\s*(?:y\s*)?(\d+)\s*(?:min|m)\b)?/) ; const dm = t.match(/\b(\d+)\s*(?:min|minutos)\b/);
  if (du && !/a las/.test(t.slice(Math.max(0, du.index - 7), du.index))) minutes = Math.round(Number(du[1].replace(',', '.')) * 60 + Number(du[2] || 0)); else if (dm) minutes = Number(dm[1]);
  if (time && end) minutes = hm(end) - hm(time);
  if (minutes != null && (minutes < 5 || minutes > 12 * 60)) minutes = null;
  if ((m = t.match(/^(reunion|entrevista|llamada)\b/))) { const w = raw.match(/\bcon\s+([^,]+?)(?=\s+(?:el|este|esta|hoy|mañana|manana|pasado|lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo|a las|de\s+\d|\d)|$)/i); return { kind: 'meeting', mkind: m[1], with: w ? w[1].trim() : '', date: date || today, time, minutes, title: cleanTitle(raw) }; }
  // cada semana: «inglés todos los martes a las 19», «gym cada lunes y jueves de 18 a 19:30»
  if (/\b(creatina|proteina en polvo|whey|batido de proteina|vitamina|omega|magnesio|zinc|ashwagandha|melatonina|colageno|hierro|multivitaminico|suplemento|pre ?entreno)\b/.test(t)) {
    const dose = (raw.match(/\b(\d+(?:[.,]\d+)?\s*(?:g|gr|mg|ml|capsulas?|cápsulas?|pastillas?|comprimidos?|cacitos?|scoops?))\b/i) || [])[1] || '';
    const w = /despues del? (gym|entreno)|post ?entreno|tras el (gym|entreno)/.test(t) ? 'postgym' : /antes del? (gym|entreno)|pre ?entreno/.test(t) ? 'pregym' : /antes de dormir|por la noche|noche/.test(t) ? 'bed' : /desayuno/.test(t) ? 'breakfast' : /comida/.test(t) ? 'lunch' : /cena/.test(t) ? 'dinner' : time ? 'at' : 'wake';
    const name = cap1((raw.match(/\b(creatina|proteína en polvo|proteina en polvo|whey|batido de proteína|vitamina\s*\w+|omega\s*\d*|magnesio|zinc|ashwagandha|melatonina|colágeno|colageno|hierro|multivitamínico|multivitaminico|pre ?entreno|suplemento\s*\w*)/i) || [raw])[1]);
    return { kind: 'supp', name, dose, when: w, at: time };
  }
  // «café 15 min todas las mañanas», «meditar 10 min cada noche» → hábito
  if ((m = t.match(/\b(todas las|cada)\s+(mananas|manana|tardes|tarde|noches|noche)\b/)) || /\b(cada dia|todos los dias|a diario)\b/.test(t) && !/\d{1,2}([:h.]\d{2})?\s*(-|a|hasta)\s*(las\s*)?\d{1,2}([:h.]\d{2})?\b/.test(t)) {
    const w = m ? (m[2].startsWith('man') ? 'morning' : m[2].startsWith('tard') ? 'evening' : 'night') : null; const atM = t.match(/a las (\d{1,2})(?:[:h.](\d{2}))?/);
    if (!minutes) return { kind: 'error', msg: `¿Cuánto tiempo le dedicas? Por ejemplo: «${raw.split(' ')[0]} 10 min ${m ? m[0] : 'cada día'}».` };
    return { kind: 'habit', title: cleanTitle(raw.replace(/\b(todas las|cada)\s+(mañanas|mañana|tardes|tarde|noches|noche)\b/i, '').replace(/\b(cada día|todos los días|a diario)\b/i, '')) || 'Hábito', minutes: minutes || 15, when: w, at: atM ? `${String(atM[1]).padStart(2, '0')}:${atM[2] || '00'}` : null };
  }
  // «recado a las 17 toda la semana», «inglés a las 19 del 5 al 9 de febrero»
  { const wk = /\b(toda la semana|esta semana entera|esta semana todos los dias|toda esta semana)\b/.test(t); const rg2 = t.match(new RegExp('\\bdel (\\d{1,2}) al (\\d{1,2})(?: de ' + MRE + ')?'));
    if ((wk || rg2) && !/^viaje/.test(t)) { if (!time) return { kind: 'error', msg: '¿A qué hora? «… a las 17 toda la semana».' };
      let from = today, to = addDays(mondayOf(today), 6);
      if (rg2) { const y0 = Number(today.slice(0, 4)); const mi = rg2[3] ? mIdx(rg2[3]) + 1 : Number(today.slice(5, 7)); from = realDate(y0, mi, Number(rg2[1])); to = realDate(y0, mi, Number(rg2[2])); if (!from || !to || to < from) return { kind: 'error', msg: 'Esas fechas no cuadran.' }; if (to < today) { from = realDate(y0 + 1, mi, Number(rg2[1])); to = realDate(y0 + 1, mi, Number(rg2[2])); } }
      const ti = cleanTitle(raw.replace(/\b(toda la semana|esta semana entera|esta semana todos los días|toda esta semana)\b/i, '').replace(/\bdel \d{1,2} al \d{1,2}( de \w+)?/i, '')) || 'Plan';
      return { kind: 'recurring', title: ti, days: [1, 2, 3, 4, 5, 6, 7].filter(d => !/laborables|entre semana/.test(t) || d <= 5), start: time, end: end || fmt(hm(time) + (minutes || 60)), from, to }; } }
  if (/\b(todos los|todas las|cada)\s+(lunes|martes|miercoles|jueves|viernes|sabado|domingo|dia|dias)/.test(t)) {
    const days = /\b(todos los|cada) dias?\b/.test(t) ? [1, 2, 3, 4, 5, 6, 7] : DOWN.map((d, i) => new RegExp('\\b' + d + '\\b').test(t) ? i + 1 : 0).filter(Boolean);
    if (!time) return { kind: 'error', msg: '¿A qué hora? «… todos los martes a las 19».' };
    { const pl = (s.places || []).find(p => !s.deleted?.[p.id] && p.name && t.includes(norm(p.name))); return { kind: 'recurring', title: cleanTitle(raw), days, start: time, end: end || fmt(hm(time) + (minutes || 60)), placeId: pl?.id || null }; }
  }
  const place = (s.places || []).find(p => !s.deleted?.[p.id] && p.name && new RegExp('\\b(en|a|al|en el|en la)\\s+' + norm(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t));
  const title = cleanTitle(place ? raw.replace(new RegExp('\\s+(en|a|al|en el|en la)\\s+' + p_esc(place.name), 'i'), '') : raw);
  if (['examen', 'parcial'].includes(type) && !date) return { kind: 'error', msg: `¿Qué día es ${type === 'parcial' ? 'el parcial' : 'el examen'}? «examen de ${subject || 'macro'} el 12 de enero a las 9».` };
  if (type === 'tarea' && time) return { kind: 'event', title: title || 'Plan', date: date || today, start: time, minutes: minutes || 60, placeId: place?.id || null, placeName: place?.name };
  return { kind: 'task', type, subject, date, time, minutes, title: title || (type !== 'tarea' ? cap1(type) : raw) };
}
export function findDate(t, today) {
  const y0 = Number(today.slice(0, 4)); let m;
  if ((m = t.match(new RegExp('\\b(\\d{1,2})\\s*(?:de\\s*)?' + MRE + '(?:\\s*(?:de\\s*)?(\\d{4}))?')))) { const mi = mIdx(m[2]); const y = m[3] ? Number(m[3]) : y0; let d = realDate(y, mi + 1, Number(m[1])); if (!d && !m[3]) d = realDate(y + 1, mi + 1, Number(m[1])); if (!d) return 'bad'; if (!m[3] && d < today) d = realDate(y + 1, mi + 1, Number(m[1])) || 'bad'; return d; }
  if ((m = t.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s|$)/))) { const yy = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : y0; let d = realDate(yy, Number(m[2]), Number(m[1])); if (!d && !m[3]) d = realDate(yy + 1, Number(m[2]), Number(m[1])); if (!d) return 'bad'; if (!m[3] && d < today) d = realDate(yy + 1, Number(m[2]), Number(m[1])) || 'bad'; return d; }
  if (/pasado manana/.test(t)) return addDays(today, 2);
  if (/\bmanana\b/.test(t)) return addDays(today, 1);
  if (/\bhoy\b|\besta (tarde|noche|manana)\b/.test(t)) return today;
  if ((m = t.match(/\ben (\d+) dias\b/))) return addDays(today, Number(m[1]));
  if (/\b(todos los|cada)\b/.test(t)) return null;
  for (let i = 0; i < 7; i++) if (new RegExp('\\b' + DOWN[i] + '\\b').test(t)) { let d = addDays(today, (i + 1 - isoDow(today) + 7) % 7 || 7); if (/que viene|proximo|siguiente/.test(t) && diffDays(d, today) < 7 && (i + 1) <= isoDow(today)) d = d; return d; }
  return null;
}
// Quita de la frase las fechas, horas y palabras de tipo para dejar un título limpio
export function cleanTitle(raw) {
  let x = ' ' + raw + ' ';
  x = x.replace(/\s(cada d[ií]a|a diario)(?=\s)/gi, ' ');
  const R = [new RegExp('\\s(el|del|para el|hasta el)?\\s*\\d{1,2}\\s*(de\\s*)?' + MRE.replace('(', '(?:') + '(\\s*(de\\s*)?\\d{4})?', 'gi'), /\s(el|del|para el)?\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?/gi,
    /\s(de|desde)?\s*(las\s*)?\d{1,2}([:h.]\d{2})?\s*(-|a|hasta)\s*(las\s*)?\d{1,2}([:h.]\d{2})?h?(?=\s)/gi, /\s(a las|sobre las|las)\s*\d{1,2}([:h.]\d{2})?h?/gi, /\s(a las|a la)(?=\s*$)/gi, /\s\d{1,2}[:h.]\d{2}h?/gi, /\s\d{1,2}h(?=\s)/gi,
    /\s(el|este|esta|el proximo|el próximo)?\s*(lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo)(\s+(que viene|próximo|proximo))?/gi, /\s(todos los|todas las|cada)(\s+(días|dias|y|,))*\s*/gi,
    /\spasado mañana|\spasado manana|\smañana|\smanana|\shoy|\sesta (tarde|noche)|\sen \d+ d[ií]as/gi, /\s\d+([.,]\d+)?\s*(h|horas?)(\s*(y\s*)?\d+\s*(min|m))?(?=\s)/gi, /\s\d+\s*(min|minutos)(?=\s)/gi];
  for (const r of R) x = x.replace(r, ' ');
  x = x.replace(/\s(y|,)\s*(?=$|\s)/g, ' ').replace(/^\s*(examen|parcial|entrega|final)\s+(de|del)\s+/i, '').replace(/^\s*(examen|parcial|entrega)\s*$/i, '').replace(/\s+/g, ' ').replace(/[\s,.;:-]+$/, '').trim();
  return cap1(x);
}

// ───────────────────────── acciones compartidas (app, Siri y servidor) ─────────────────────────
export function setBlock(s, date, id, status, extra = {}) {
  s.log ??= {}; const L = (s.log[date] ??= { blocks: {} }); L.blocks ??= {};
  if (!status) delete L.blocks[id]; else L.blocks[id] = { status, at: Date.now(), ...extra };
}
export function applyCapture(s, x, date) {
  if (x.kind === 'none') return '';
  if (x.kind === 'classChange') { s.classChanges ??= {}; const c = (s.classChanges[x.date] ??= {}); if (x.all) c._all = true; else c[x.cid] = x.off ? { off: true } : { start: x.start, end: x.end }; return `${x.label}. Solo ese día; el resto de semanas sigue igual.`; }
  if (x.kind === 'error') return x.msg;
  if (x.kind === 'reminder') { s.reminders ??= []; if (s.reminders.some(r => !s.deleted?.[r.id] && norm(r.title) === norm(x.title) && r.time === x.time && r.date === x.date)) return `${x.title} ya estaba apuntado.`; const r = { id: uid(), title: x.title, time: x.time, date: x.date, rep: x.rep || undefined, days: x.days || undefined, dom: x.dom || undefined, updatedAt: Date.now() }; s.reminders.push(r); return `Te aviso ${repLabel(r)} a las ${r.time}: ${r.title}.`; }
  if (x.kind === 'event' && (s.extraBlocks?.[x.date] || []).some(b => norm(b.title) === norm(x.title) && b.start === x.start)) return `${x.title} ya estaba apuntado.`;
  if (x.kind === 'event') { s.extraBlocks ??= {}; (s.extraBlocks[x.date] ??= []).push({ id: 'cap:' + uid(), kind: 'fixed', title: x.title, start: x.start, minutes: x.minutes, placeId: x.placeId || undefined }); return `${x.title}: ${prettyDate(x.date, { dow: true })} a las ${x.start}${x.placeName ? ` en ${x.placeName}, con su ida y vuelta` : ''}.`; }
  if (x.kind === 'recurring' && (s.recurring || []).some(r => !s.deleted?.[r.id] && norm(r.title) === norm(x.title) && r.start === x.start && String(r.days) === String(x.days))) return `${x.title} ya está en tu semana.`;
  if (x.kind === 'book') { const L = readingOf(s).books; const o = L.find(b => !s.deleted?.[b.id] && norm(b.title) === norm(x.title)); if (o) { o.pages = x.pages || o.pages; o.updatedAt = Date.now(); return `${o.title}: ${o.pages || 'sin'} páginas.`; } const busy = L.some(b => b.status === 'reading' && !s.deleted?.[b.id]); L.push({ id: uid(), title: x.title, author: '', pages: x.pages, cur: 0, status: busy ? 'queue' : 'reading', start: busy ? undefined : date, cover: '', updatedAt: Date.now() }); return busy ? `${x.title}, para cuando acabes el actual.` : `${x.title}${x.pages ? `, ${x.pages} páginas` : ''}. Ya está en tu plan.`; }
  if (x.kind === 'supp') { s.supps ??= []; if (s.supps.some(p => !s.deleted?.[p.id] && norm(p.name) === norm(x.name))) return `${x.name} ya está en tus suplementos.`; s.supps.push({ id: uid(), name: x.name, dose: x.dose, when: x.when, at: x.at || undefined }); const W2 = { wake: 'al levantarte', breakfast: 'con el desayuno', lunch: 'con la comida', dinner: 'con la cena', bed: 'antes de dormir', postgym: 'después del gym', pregym: 'antes del gym', at: 'a las ' + x.at }; return `${x.name}${x.dose ? ' ' + x.dose : ''}: te aviso ${W2[x.when]}. Lo cambias en Salud → Cuerpo.`; }
  if (x.kind === 'habit') { s.habits ??= []; if (s.habits.some(h => !s.deleted?.[h.id] && !(h.to && h.to < date) && norm(h.title) === norm(x.title))) return `${x.title} ya es un hábito.`; s.habits.push({ id: uid(), title: x.title, minutes: x.minutes, when: x.when === 'night' ? 'night' : x.when || undefined, at: x.at || undefined, days: x.days?.length < 7 ? x.days : undefined, from: x.from || undefined, to: x.to || undefined, faction: null, critical: false }); if (s.modules?.habits) s.modules.habits.on = true; return `Nuevo hábito: ${x.title}, ${x.minutes} min${x.at ? ' a las ' + x.at : x.when === 'morning' ? ' por la mañana' : x.when === 'evening' ? ' por la tarde' : x.when === 'night' ? ' antes de dormir' : x.days?.length < 7 ? ' los ' + x.days.map(d => DOWS[d - 1]).join(', ') : ' cada día'}${x.to ? `, hasta el ${prettyDate(x.to, { dow: false })}` : ''}.`; }
  if (x.kind === 'recurring') { s.recurring ??= []; s.recurring.push({ id: uid(), title: x.title, days: x.days, start: x.start, end: x.end, from: x.from || undefined, to: x.to || undefined, placeId: x.placeId || undefined, faction: null, critical: false }); if (x.to) return `${x.title}: ${x.days.length === 7 ? 'cada día' : x.days.map(d => DOWS[d - 1]).join(', ')} a las ${x.start}, del ${prettyDate(x.from, { dow: false })} al ${prettyDate(x.to, { dow: false })}.`; return `${x.title}: cada ${x.days.length === 7 ? 'día' : x.days.map(d => DOWS[d - 1].toLowerCase()).join(', ')} de ${x.start} a ${x.end}.`; }
  if (x.kind === 'trip') { s.trips ??= []; s.trips.push({ id: uid(), dest: x.dest, from: x.from, to: x.to, packing: (s.packingTemplate || []).map(t => ({ id: uid(), t, done: false })), routineId: null }); return `Viaje a ${x.dest} del ${prettyDate(x.from, { dow: false })} al ${prettyDate(x.to, { dow: false })}. Modo viaje esos días.`; }
  if (x.kind === 'party') { s.log ??= {}; (s.log[date] ??= { blocks: {} }).party = true; return 'Apuntado: noche fuera. Mañana, modo post-fiesta.'; }
  if (x.kind === 'meeting') { s.meetings ??= []; const lbl = { reunion: 'Reunión', entrevista: 'Entrevista', llamada: 'Llamada' }[x.mkind]; s.meetings.push({ id: uid(), kind: x.mkind, title: x.title, with: x.with, date: x.date, start: x.time || '10:00', minutes: x.minutes || (x.mkind === 'llamada' ? 30 : 60) }); return `${lbl}${x.with ? ' con ' + x.with : ''} el ${prettyDate(x.date)}${x.time ? ' a las ' + x.time : ' (pon la hora en Agenda)'}. ${x.mkind === 'entrevista' ? 'Te reservo preparación el día antes.' : 'Al acabar te pregunto si hay algo nuevo.'}`; }
  if (x.kind === 'delegate') { s.delegated ??= []; s.delegated.push({ id: uid(), who: x.who, what: x.what, due: x.due, done: false }); return `Delegado a ${x.who}: ${x.what}. Te recuerdo preguntar el ${prettyDate(x.due)}.`; }
  if (x.kind === 'gift') { s.gifts ??= []; s.gifts.push({ id: uid(), who: x.who, idea: x.idea, occasion: x.occasion || '', date: x.date || null, bought: false }); return `${x.occasion || 'Regalo'} de ${x.who}${x.date ? ', ' + prettyDate(x.date, { dow: false }) + '. Te aviso una semana antes' : ' guardado'}.`; }
  if (x.kind === 'water') { s.nutrition ??= {}; s.nutrition.water ??= {}; s.nutrition.water[date] = (s.nutrition.water[date] || 0) + x.ml; return `Agua: ${(s.nutrition.water[date] / 1000).toFixed(1).replace('.', ',')} litros hoy.`; }
  if (x.kind === 'meal') { s.nutrition ??= {}; s.nutrition.log ??= {}; (s.nutrition.log[x.date || date] ??= []).push({ id: uid(), at: Date.now(), meal: x.meal, text: x.text, protein: x.protein, kcal: x.kcal, source: 'texto' }); return `${x.meal} apuntada.`; }
  if (x.kind === 'goal') { (s.goals ??= []).push({ id: uid(), title: x.title, faction: null, unit: '', target: 1, current: 0 }); return `Objetivo añadido: ${x.title}.`; }
  if (x.kind === 'projectLog') { const p = s.projects.find(p => p.id === x.projectId); (p.log ??= []).push({ date, text: x.text, value: x.value }); if (p.metric && x.value) p.metric.current = (p.metric.current || 0) + x.value; return `Avance registrado en ${p.name}.`; }
  if ((s.tasks || []).some(t => !t.done && !s.deleted?.[t.id] && norm(t.title) === norm(x.title) && t.type === x.type && (t.date || null) === (x.date || null))) return `${x.title} ya estaba apuntado.`;
  const t = { id: uid(), type: x.type, subject: x.subject, title: x.title, date: x.date || null, time: x.time, minutes: x.minutes || null, created: date };
  (s.tasks ??= []).push(t);
  const what = x.type === 'tarea' ? x.title : `${x.type[0].toUpperCase() + x.type.slice(1)} de ${x.subject || x.title}`;
  const when = `${x.date ? ', ' + prettyDate(t.date, { dow: true }) : ', hoy y hasta que lo hagas'}${x.time ? ' a las ' + x.time : ''}`;
  return `Guardado: ${what}${when}.${['examen', 'parcial'].includes(x.type) ? ` ${examSessions(s, t).length} sesiones de estudio repartidas.` : ''}`;
}
const RUN_RE = /run|running|carrera|correr|treadmill|trail/i, WALK_RE = /walk|caminar|hiking|senderismo/i;
export function applyWhoopWorkouts(s, whoop) {
  if (!mod(s, 'training')) return false; let changed = false;
  for (const w of whoop?.workouts || []) {
    const isRun = RUN_RE.test(w.sport || ''), isWalk = WALK_RE.test(w.sport || '');
    const key = `${isRun ? 'run' : 'gym'}:whoop:${w.id || w.date + '-' + w.startMin}`;
    if (s.log?.[w.date]?.blocks?.[key]) continue;
    const b = buildDay(s, w.date, {}).blocks.find(b => !isDoneLike(b.status) && (isRun ? b.kind === 'run' : isWalk ? b.kind === 'workout' : ['gym', 'workout'].includes(b.kind)));
    const info = { source: 'whoop', sport: w.sport, strain: w.strain, startMin: w.startMin };
    if (b) { setBlock(s, w.date, b.id, 'done', info); setBlock(s, w.date, key, 'linked', info); }
    else setBlock(s, w.date, key, isWalk ? 'linked' : 'done', { ...info, extra: true });
    changed = true;
  }
  return changed;
}
export function voiceNow(s, n, ctx = {}) {
  const p = buildDay(s, n.date, ctx);
  if (p.paused) return startDate(s) && s.setupDone ? `LifeOS empieza el ${prettyDate(startDate(s))}.` : 'LifeOS aún no está preparado. Ábrelo y termina el asistente.';
  if (p.unplanned) return 'Aún no has planificado esta semana. Abre LifeOS y dime cómo se presenta.';
  const { cur, next } = currentBlock(p, n.min); const pr = dayProgress(s, p);
  let t = `Son las ${fmt(n.min)}. `;
  t += cur ? `Ahora toca ${cur.title}, hasta las ${fmt(cur.end)}${isDoneLike(cur.status) ? ', y ya está hecho' : ''}. ` : 'Ahora tienes un hueco libre. ';
  if (next) t += `Después, ${next.title} a las ${fmt(next.start)}. `;
  t += `Llevas ${pr.done} de ${pr.total}, un ${pr.pct} por ciento del día.`;
  const pend = p.blocks.filter(b => b.critical && b.checkable && b.end <= n.min && !isDoneLike(b.status));
  if (pend.length) t += ` Pendiente: ${pend.map(b => b.title).join(', ')}.`;
  const lk = lockStatus(s, n, { ...ctx, plan: p }); if (lk.locked) t += ` El móvil está bloqueado: ${lk.reasons[0].title}.`;
  return t;
}
export function voiceDone(s, n, ctx = {}) {
  const p = buildDay(s, n.date, ctx); const open = p.blocks.filter(b => b.checkable && !isDoneLike(b.status) && b.kind !== 'plan');
  const b = open.find(b => b.start <= n.min && b.end > n.min) || open.filter(b => b.end <= n.min && n.min - b.end <= 240).sort((a, c) => c.end - a.end)[0] || open.find(b => b.start > n.min && b.start - n.min <= 15);
  if (!b) return { changed: false, text: 'No tienes nada pendiente ahora mismo.' };
  setBlock(s, n.date, b.id, 'done', { source: 'siri' });
  const p2 = buildDay(s, n.date, ctx); const { next } = currentBlock(p2, n.min);
  return { changed: true, text: `Hecho: ${b.title}. Vas al ${dayProgress(s, p2).pct} por ciento.${next ? ` Siguiente: ${next.title} a las ${fmt(next.start)}.` : ''}` };
}

// ───────────────────────── estado vacío ─────────────────────────
export function blankState({ name = '', tz = 'Europe/Madrid', edition = 2027, start = null } = {}) {
  return {
    version: 2, edition, setupDone: false, setupStep: 0,
    profile: { name, tz, tone: 'exigente', commuteMin: 0, commuteBuffer: 10, trafficUrl: '', wake: {}, weekendWake: '09:00', sleepHours: 8, dayStart: '08:00' },
    appearance: { theme: 'auto', accent: '#0A84FF', today: [{ id: 'panel', on: true }, { id: 'now', on: true }, { id: 'rings', on: false }, { id: 'nutrition', on: true }, { id: 'whoop', on: true }, { id: 'plan', on: true }] },
    factions: [], modules: Object.fromEntries(Object.keys(MODULES).map(k => [k, { on: k === 'close', faction: null }])),
    schedule: { terms: [] }, subjects: [], recurring: [], habits: [],
    training: { days: {}, coreDays: [], routines: [], sessions: [], runKm: 3, gymMin: 75, gymTravel: 20, coreMin: 12 },
    nutrition: { targets: { protein: 0, water: 0, kcal: 0 }, meals: [], diet: '', dietPhoto: null, log: {}, water: {} },
    projects: [], goals: [], ambitions: [], finance: { cushion: 0, cushionTarget: 0, weeklyAmount: 0, weeklyDay: 1, weeklyNote: '' }, aptitude: { months: {} },
    tasks: [], log: {}, excuses: [], reviews: {}, weeks: {}, overrides: {}, extraBlocks: {},
    calendar: { icsUrl: '', events: [] }, acceptedRecs: [], dismissedRecs: [], archive: {},
    settings: {
      startDate: start, planningAt: '19:00', examWindow: 2,
      notify: { intensity: 'constante', reminderAfter: 15, repeatAfter: 25 },
      lock: { enabled: true, weekdayCritical: true, milestones: true, sundayAt: '21:00', graceMin: 30, weeklyMin: 60, opensLimit: 40, excuseMinutes: 90, minExcuseChars: 20 },
    },
    onboarded: true,
  };
}


// ───────────────────────── evolución y Wrapped ─────────────────────────
const GYM_ID = (id) => id === 'gym' || id.startsWith('gym:') || id === 'comp:gym' || id === 'comp:home';
const RUN_ID = (id) => id === 'run' || id.startsWith('run:');
export function dayScore(s, d) {
  if (!isActive(s, d) || !weekApproved(s, d)) return null;
  const p = buildDay(s, d, {}); const pr = dayProgress(s, p);
  return pr.total ? { ...pr, mode: p.mode } : null;
}
export function streakDays(s, today, min = 80) {
  let n = 0; let d = addDays(today, -1);
  for (let i = 0; i < 400; i++, d = addDays(d, -1)) { const sc = dayScore(s, d); if (!sc) break; if (sc.pct >= min) n++; else break; }
  const t = dayScore(s, today); if (t && t.pct >= min) n++;
  return n;
}
export function periodStats(s, from, to, ctx = {}) {
  const today = ctx.today || to; const end = to < today ? to : today;
  const st = { from, to, days: 0, planned: 0, done: 0, total: 0, by: {}, best: null, worst: null, perDay: [], gym: 0, runs: 0, km: 0, volume: 0, prs: [], study: 0, exams: [], excuses: 0, protein: [], water: [], habits: {}, recovery: [], sleep: [], partyNights: 0, projectLogs: 0, modes: {} };
  const bestKg = {};
  for (const se of s.training?.sessions || []) if (se.date < from) for (const e of se.exercises || []) for (const x of e.sets || []) bestKg[e.name] = Math.max(bestKg[e.name] || 0, Number(x.kg) || 0);
  for (let d = from; d <= end; d = addDays(d, 1)) {
    st.days++;
    const sc = dayScore(s, d); st.perDay.push({ d, pct: sc ? sc.pct : null });
    if (sc) {
      st.planned++; st.done += sc.done; st.total += sc.total; st.modes[sc.mode] = (st.modes[sc.mode] || 0) + 1;
      for (const [k, v] of Object.entries(sc.by)) { st.by[k] ??= { done: 0, total: 0 }; st.by[k].done += v.done; st.by[k].total += v.total; }
      if (!st.best || sc.pct > st.best.pct) st.best = { d, pct: sc.pct }; if (!st.worst || sc.pct < st.worst.pct) st.worst = { d, pct: sc.pct };
    }
    const L = s.log?.[d];
    for (const [id, v] of Object.entries(L?.blocks || {})) {
      if (v.status !== 'done') continue;
      if (GYM_ID(id)) st.gym++; else if (RUN_ID(id)) { st.runs++; st.km += Number(v.km) || 0; }
      else if (id.startsWith('study:rep:')) st.study += 30; else if (id.startsWith('study:') || id.startsWith('task:')) st.study += 50;
      if (id.startsWith('habit:') || id.startsWith('check:')) { const h = id.split(':')[1]; st.habits[h] = (st.habits[h] || 0) + 1; }
    }
    if (L?.party) st.partyNights++;
    const nl = s.nutrition?.log?.[d]; if (nl?.length) st.protein.push(nl.reduce((t, x) => t + (Number(x.protein) || 0), 0));
    if (s.nutrition?.water?.[d]) st.water.push(s.nutrition.water[d]);
    const wh = ctx.whoop?.history?.[d]; if (wh?.recovery != null) st.recovery.push(wh.recovery); if (wh?.sleepHours) st.sleep.push(wh.sleepHours);
  }
  for (const se of s.training?.sessions || []) if (se.date >= from && se.date <= end) for (const e of se.exercises || []) for (const x of e.sets || []) {
    const kg = Number(x.kg) || 0; st.volume += kg * (Number(x.reps) || 0);
    if (kg > (bestKg[e.name] || 0)) { bestKg[e.name] = kg; const pr = st.prs.find(p => p.name === e.name); if (pr) pr.kg = kg; else st.prs.push({ name: e.name, kg }); }
  }
  st.exams = (s.tasks || []).filter(t => ['examen', 'parcial'].includes(t.type) && t.date >= from && t.date <= end);
  st.excuses = (s.excuses || []).filter(e => e.at >= from && e.at.slice(0, 10) <= end).length;
  for (const p of s.projects || []) st.projectLogs += (p.log || []).filter(l => l.date >= from && l.date <= end).length;
  st.pct = st.total ? Math.round(st.done / st.total * 100) : null;
  const avg = (a) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
  st.avgProtein = avg(st.protein); st.avgWater = avg(st.water); st.avgRecovery = avg(st.recovery); st.avgSleep = avg(st.sleep);
  const fs = Object.entries(st.by).filter(([k, v]) => k !== '_' && v.total >= 3).map(([k, v]) => ({ k, pct: Math.round(v.done / v.total * 100) })).sort((a, b) => b.pct - a.pct);
  st.topFaction = fs[0] || null; st.lowFaction = fs.length > 1 ? fs.at(-1) : null;
  const topH = Object.entries(st.habits).sort((a, b) => b[1] - a[1])[0];
  st.topHabit = topH ? { id: topH[0], days: topH[1], title: (s.habits || []).find(h => h.id === topH[0])?.title || topH[0] } : null;
  st.title = st.pct == null ? 'Sin datos todavía' : st.pct >= 85 ? 'Imparable' : st.pct >= 70 ? 'Constante' : st.exams.length ? 'Superviviente de exámenes' : st.pct >= 50 ? 'A medio gas' : 'Toca resetear';
  return st;
}
export function periodList(s, today) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  const pad = (n) => String(n).padStart(2, '0');
  const lastDay = (yy, mm) => S(new Date(Date.UTC(yy, mm, 0, 12)));
  const q = Math.ceil(m / 3), h = m <= 6 ? 1 : 2;
  const prevMon = addDays(mondayOf(today), -7);
  return [
    { id: `w:${prevMon}`, name: 'Semana pasada', from: prevMon, to: addDays(prevMon, 6) },
    { id: `w:${mondayOf(today)}`, name: 'Esta semana', from: mondayOf(today), to: addDays(mondayOf(today), 6) },
    { id: `m:${y}-${pad(m)}`, name: MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1), from: `${y}-${pad(m)}-01`, to: lastDay(y, m) },
    { id: `q:${y}-${q}`, name: `Trimestre ${q}`, from: `${y}-${pad(q * 3 - 2)}-01`, to: lastDay(y, q * 3) },
    { id: `h:${y}-${h}`, name: `Semestre ${h}`, from: `${y}-${h === 1 ? '01' : '07'}-01`, to: `${y}-${h === 1 ? '06-30' : '12-31'}` },
    { id: `y:${y}`, name: `Año ${y}`, from: `${y}-01-01`, to: `${y}-12-31` },
  ];
}

// ───────────────────────── contexto para el coach ─────────────────────────
export function coachContext(s, n, ctx = {}) {
  bindState(s);
  const p = buildDay(s, n.date, ctx); const L = [];
  L.push(`Usuario: ${s.profile?.name || '—'}. Hoy es ${prettyDate(n.date)}, son las ${fmt(n.min)}. LifeOS ${s.edition}.`);
  L.push(`Facciones: ${(s.factions || []).map(f => `${f.name} (id ${f.id})`).join(', ') || '—'}. Módulos activos: ${Object.keys(MODULES).filter(k => mod(s, k)).join(', ')}.`);
  if (p.paused) L.push(`La app está en pausa hasta ${startDate(s) || 'sin fecha'}.`);
  else if (p.unplanned) L.push('La semana actual NO está planificada.');
  else {
    L.push(`Modo de hoy: ${MODES[p.mode] || p.mode}. ${p.notes.join(' ')}`);
    L.push('Plan de hoy (id · hora · título · estado):');
    for (const b of p.blocks) L.push(`- ${b.id} · ${fmt(b.start)}-${fmt(b.end)} · ${b.title}${b.critical ? ' [crítico]' : ''} · ${b.status || (b.checkable ? (b.end <= n.min ? 'sin marcar' : 'pendiente') : 'fijo')}`);
    const w = weekOf(s, n.date); if (w) L.push(`Semana: foco «${w.focus || '—'}»; aparcado: ${(w.park || []).join(', ') || 'nada'}; carga: ${Object.entries(w.days || {}).map(([d, v]) => `${DOW_SHORT[isoDow(d) - 1]} ${v.load || 'normal'}${v.party ? ' (sale)' : ''}`).join(', ')}.`);
    const c = weekCompliance(s, n.date); L.push(`Cumplimiento semanal hasta ayer: ${c.total ? c.pct + '%' : 'sin datos'}.`);
  }
  const tasks = (s.tasks || []).filter(t => !t.done && t.date && diffDays(t.date, n.date) <= 21 && t.date >= n.date);
  if (tasks.length) L.push(`Próximos exámenes/entregas: ${tasks.map(t => `${t.type} ${t.subject || t.title} el ${t.date}${t.time ? ' ' + t.time : ''}`).join('; ')}.`);
  if ((s.goals || []).length) L.push(`Objetivos: ${s.goals.map(g => { const pr = goalProgress(s, g, n.date); return `${g.title} ${pr.current ?? '—'}/${pr.target}${pr.expected != null ? ` (debería ir por ${pr.expected})` : ''}${pr.state === 'behind' ? ' [POR DETRÁS]' : ''}`; }).join('; ')}.`);
  L.push(...extSummary(ctx, n.date));
  const H = whoopOf(ctx)?.history; if (H) L.push(`Whoop 7 días: sueño ${whoopValue('sleepHours', n.date, 7, ctx) ?? '—'} h, recuperación ${whoopValue('recovery', n.date, 7, ctx) ?? '—'} %, VFC ${whoopValue('hrv', n.date, 7, ctx) ?? '—'} ms, esfuerzo ${whoopValue('strain', n.date, 7, ctx) ?? '—'}.`);
  if (ctx.whoop?.recovery) L.push(`Whoop: recuperación ${ctx.whoop.recovery.score}% (${ctx.whoop.recovery.date}), sueño ${ctx.whoop.sleep?.hours ?? '?'} h.`);
  const nl = s.nutrition?.log?.[n.date]; if (mod(s, 'nutrition')) L.push(`Nutrición hoy: ${nl?.length || 0} comidas, ${nl ? nl.reduce((t, x) => t + (Number(x.protein) || 0), 0) : 0} g proteína (objetivo ${s.nutrition?.targets?.protein || '—'}), agua ${s.nutrition?.water?.[n.date] || 0} ml.`);
  L.push(`Racha de días ≥80%: ${streakDays(s, n.date)}.`);
  return L.join('\n');
}


// ───────────────────────── sincronización entre dispositivos ─────────────────────────
// Une dos copias del estado (p. ej. iPhone y Mac) sin perder lo hecho en ninguna.
export function mergeStates(remote, local) {
  if (!remote) return local; if (!local) return remote;
  const out = structuredClone(local); const dead = { ...(remote.deleted || {}), ...(local.deleted || {}) }; out.deleted = dead;
  const byId = (a = [], b = [], key = (x) => x.id) => { const m = new Map(); for (const x of a || []) m.set(key(x), x); for (const x of b || []) m.set(key(x), x); return [...m.values()].filter(x => !dead[key(x)]); };
  out.tasks = byId(remote.tasks, local.tasks); out.goals = byId(remote.goals, local.goals); out.habits = byId(remote.habits, local.habits);
  out.projects = byId(remote.projects, local.projects); out.recurring = byId(remote.recurring, local.recurring); out.factions = byId(remote.factions, local.factions);
  out.excuses = byId(remote.excuses, local.excuses, x => x.key + x.at);
  out.training = { ...(local.training || {}), routines: byId(remote.training?.routines, local.training?.routines), sessions: byId(remote.training?.sessions, local.training?.sessions, x => x.date + (x.routineId || '') + JSON.stringify(x.exercises).length) };
  out.nutrition = { ...(local.nutrition || {}), meals: byId(remote.nutrition?.meals, local.nutrition?.meals), log: {}, water: { ...(remote.nutrition?.water || {}) } };
  for (const [d, v] of Object.entries(local.nutrition?.water || {})) out.nutrition.water[d] = Math.max(v, out.nutrition.water[d] || 0);
  for (const d of new Set([...Object.keys(remote.nutrition?.log || {}), ...Object.keys(local.nutrition?.log || {})])) out.nutrition.log[d] = byId(remote.nutrition?.log?.[d], local.nutrition?.log?.[d]);
  out.log = {};
  for (const d of new Set([...Object.keys(remote.log || {}), ...Object.keys(local.log || {})])) {
    const r = remote.log?.[d] || {}, l = local.log?.[d] || {}; const blocks = { ...(r.blocks || {}) };
    for (const [id, v] of Object.entries(l.blocks || {})) if (!blocks[id] || (v.at || 0) >= (blocks[id].at || 0)) blocks[id] = v;
    for (const k of Object.keys(dead)) if (k.startsWith(`log:${d}:`)) delete blocks[k.slice(5 + d.length)];
    out.log[d] = { ...r, ...l, blocks };
  }
  out.weeks = { ...(remote.weeks || {}) }; for (const [k, w] of Object.entries(local.weeks || {})) if (!out.weeks[k] || (w.at || 0) >= (out.weeks[k].at || 0)) out.weeks[k] = w;
  out.reviews = { ...(remote.reviews || {}), ...(local.reviews || {}) };
  out.reading = { books: byId(remote.reading?.books, local.reading?.books), log: { ...(remote.reading?.log || {}) } };
  for (const [d, v] of Object.entries(local.reading?.log || {})) out.reading.log[d] = Math.max(v, out.reading.log[d] || 0);
  { const rb = new Map((remote.reading?.books || []).map(b => [b.id, b])); out.reading.books = out.reading.books.map(b => { const r = rb.get(b.id); return r && (r.updatedAt || 0) > (b.updatedAt || 0) ? r : b; }); }
  out.focus = { sessions: byId(remote.focus?.sessions, local.focus?.sessions), active: (local.focus?.at || 0) >= (remote.focus?.at || 0) ? local.focus?.active || null : remote.focus?.active || null, at: Math.max(local.focus?.at || 0, remote.focus?.at || 0) };
  out.metrics = {}; for (const m of new Set([...Object.keys(remote.metrics || {}), ...Object.keys(local.metrics || {})])) out.metrics[m] = byId(remote.metrics?.[m], local.metrics?.[m], x => x.date);
  const newer = (a = [], b = []) => { const R = new Map((a || []).map(x => [x.id, x])); return byId(a, b).map(x => { const r = R.get(x.id); return r && (r.updatedAt || 0) > (x.updatedAt || 0) ? r : x; }); };
  for (const k of ['reminders', 'supps', 'places', 'diets', 'dietPlan', 'trips', 'meetings', 'gifts', 'delegated', 'programs']) if (remote[k] || local[k]) out[k] = newer(remote[k], local[k]);
  if (remote.finance?.accounts || local.finance?.accounts) out.finance = { ...(out.finance || {}), accounts: newer(remote.finance?.accounts, local.finance?.accounts) };
  for (const k of ['swaps', 'moves', 'skip']) if (remote[k] || local[k]) { out[k] = { ...(remote[k] || {}) }; for (const [d, v] of Object.entries(local[k] || {})) out[k][d] = { ...(out[k][d] || {}), ...v }; }
  for (const k of ['highlight', 'classChanges', 'health']) if (remote[k] || local[k]) out[k] = { ...(remote[k] || {}), ...(local[k] || {}) };
  out.extraBlocks = {}; for (const d of new Set([...Object.keys(remote.extraBlocks || {}), ...Object.keys(local.extraBlocks || {})])) out.extraBlocks[d] = byId(remote.extraBlocks?.[d], local.extraBlocks?.[d]);
  for (const k of ['overrides', 'reflow']) out[k] = { ...(remote[k] || {}), ...(local[k] || {}) };
  out.updatedAt = Math.max(remote.updatedAt || 0, local.updatedAt || 0);
  return out;
}


// Justificar (desde la app, Siri o una notificación): registra la excusa en todos los motivos de bloqueo actuales
export function applyExcuse(s, n, text, reasons) {
  const L = s.settings?.lock || {}; const at = isoOf(n.date, n.min); const until = isoOf(n.date, n.min + (L.excuseMinutes || 90));
  s.excuses ??= []; let list = (reasons || []).filter(r => r.excusable);
  if (!list.length) { const p = buildDay(s, n.date, {}); const miss = p.blocks.filter(b => b.critical && b.checkable && b.end <= n.min && !isDoneLike(b.status) && b.kind !== 'plan').sort((a, b) => b.end - a.end)[0]; if (miss) list = [{ key: `block:${n.date}:${miss.id}`, blockId: miss.id, title: miss.title }]; }
  if (!list.length) return 'No hay nada que justificar ahora mismo.';
  for (const r of list) { s.excuses.push({ key: r.key, text, at, until: r.night ? isoOf(n.date, n.min + 15) : r.temp ? until : null, via: 'voz' }); if (r.blockId && !r.focus) setBlock(s, n.date, r.blockId, 'excused', { excuse: text }); }
  return `Justificado: ${list.map(r => r.title).join(', ')}. ${list.some(r => r.temp) ? `Desbloqueado ${L.excuseMinutes || 90} minutos.` : 'Desbloqueado.'} Lo verás en el balance del domingo.`;
}


// Datos de otras apps aplicados al día: entrenos de Hevy/Strava marcan el bloque, y los hábitos
// enlazados a una métrica (p. ej. páginas leídas ≥ 1) se marcan solos.
export function applyExt(s, whoop, n) {
  let changed = false; const ext = whoop?.ext || {}; const H = whoop?.history || {};
  if (mod(s, 'training')) for (const w of ext.strava?.workouts || []) {
    const isRun = RUN_RE.test(w.sport || ''); const key = `${isRun ? 'run' : 'gym'}:${w.id}`;
    if (s.log?.[w.date]?.blocks?.[key]) continue;
    if (Object.values(s.log?.[w.date]?.blocks || {}).some(x => x.source === 'whoop' && Math.abs((x.startMin ?? -999) - w.startMin) < 45)) { setBlock(s, w.date, key, 'linked', { source: w.id.split('-')[0], sport: w.sport, startMin: w.startMin, volume: w.volume, km: w.km }); changed = true; continue; }
    const b = buildDay(s, w.date, {}).blocks.find(b => !isDoneLike(b.status) && (isRun ? b.kind === 'run' : ['gym', 'workout'].includes(b.kind)));
    const info = { source: w.id.split('-')[0], sport: w.sport, startMin: w.startMin, volume: w.volume, km: w.km, min: w.min };
    if (b) { setBlock(s, w.date, b.id, 'done', info); setBlock(s, w.date, key, 'linked', info); } else setBlock(s, w.date, key, 'done', { ...info, extra: true });
    changed = true;
  }
  if (n && mod(s, 'habits')) for (const h of s.habits || []) {
    if (!h.link?.metric) continue; const v = H[n.date]?.[h.link.metric]; const id = `habit:${h.id}`;
    if (v != null && v >= (h.link.min ?? 1) && !isDoneLike(s.log?.[n.date]?.blocks?.[id]?.status)) { setBlock(s, n.date, id, 'done', { source: srcOf(h.link.metric), auto: true }); changed = true; }
  }
  return changed;
}
// resumen de otras apps para el coach (Strava queda fuera: sus condiciones prohíben pasarlo a una IA)
export function extSummary(ctx, date) {
  const x = whoopOf(ctx)?.ext || {}; const L = [];
  const s = ctx.s || _LS; const R = s?.reading?.books?.filter(b => b.status === 'reading') || [];
  if (s?.reading?.books?.length) L.push(`Lectura: ${metricValue('booksDone', date, 7, ctx)} libros este año; leyendo ${R.map(b => `${b.title}${b.pages ? ' ' + Math.round((b.cur || 0) / b.pages * 100) + '%' : ''}`).join(', ') || 'nada'}; ${metricValue('pages', date, 7, ctx)} páginas esta semana.`);
  const fw = focusWeek(s, date); if (fw.total) L.push(`Enfoque esta semana: ${Math.round(fw.total / 6) / 10} h · ${Object.entries(fw.by).slice(0, 4).map(([k, v]) => `${k} ${Math.round(v / 6) / 10} h`).join(', ')}.`);
  if (x.zotero?.ok) L.push(`Investigación (Zotero): ${metricValue('papers', date, 7, ctx)} papers guardados esta semana, ${x.zotero.total} en total.`);
  if (x.github?.ok) L.push(`GitHub: ${metricValue('commits', date, 7, ctx)} commits esta semana.`);
  if (x.bank?.ok) L.push(`Banco: saldo ${x.bank.balance} €, gasto 7 días ${x.bank.week} €.`);
  if (x.trading212?.ok && x.trading212.total != null) L.push(`Cartera Trading 212: ${Math.round(x.trading212.total)} €${x.trading212.ppl != null ? ` (${x.trading212.ppl >= 0 ? '+' : ''}${Math.round(x.trading212.ppl)} €)` : ''}.`);
  return L;
}


// ───────────────────────── LECTURA ─────────────────────────
// libros: { id, title, author, pages, cur, status: 'reading'|'queue'|'done', start, end, cover, updatedAt }
export function readingOf(s) { s.reading ??= { books: [], log: {} }; s.reading.books ??= []; s.reading.log ??= {}; return s.reading; }
export function logPage(s, date, bookId, page) {
  const R = readingOf(s); const b = R.books.find(x => x.id === bookId); if (!b) return 0;
  const p = Math.max(0, Math.round(Number(page) || 0)); const delta = Math.max(0, p - (b.cur || 0));
  b.cur = b.pages ? Math.min(p, b.pages) : p; b.updatedAt = Date.now(); if (b.status === 'queue') { b.status = 'reading'; b.start ??= date; }
  R.log[date] = (R.log[date] || 0) + delta;
  if (b.pages && b.cur >= b.pages) { b.status = 'done'; b.end = date; }
  return delta;
}
export function readingStats(s, date) {
  const R = s?.reading || { books: [], log: {} }; const yr = date.slice(0, 4);
  const done = (R.books || []).filter(b => b.status === 'done' && String(b.end || '').startsWith(yr) && !s.deleted?.[b.id]);
  let streak = 0; let d = (R.log?.[date] || 0) > 0 ? date : addDays(date, -1);
  while ((R.log?.[d] || 0) > 0 && streak < 999) { streak++; d = addDays(d, -1); }
  const week = weekSum('pages', date, { s });
  const last30 = Array.from({ length: 30 }, (_, i) => R.log?.[addDays(date, -i)] || 0); const avg = last30.reduce((a, b) => a + b, 0) / 30;
  const live = (R.books || []).filter(b => !s.deleted?.[b.id]);
  return { year: done.length, week, streak, today: R.log?.[date] || 0, avgDay: Math.round(avg), reading: live.filter(b => b.status === 'reading'), queue: live.filter(b => b.status === 'queue'), done: live.filter(b => b.status === 'done') };
}

// ───────────────────────── ENFOQUE (temporizador de estudio y trabajo) ─────────────────────────
// s.focus = { active: { start, date, startMin, subject, blockId, minutes, pausedAt, pausedMs }, sessions: [...], at }
export function focusElapsed(a, nowMs = Date.now()) { if (!a) return 0; return Math.max(0, ((a.pausedAt || nowMs) - a.start - (a.pausedMs || 0)) / 60000); }
export function focusStart(s, n, { subject = '', blockId = null, minutes = null } = {}, nowMs = Date.now()) {
  s.focus ??= { sessions: [] }; s.focus.sessions ??= [];
  if (s.focus.active) focusStop(s, n, nowMs);
  s.focus.active = { start: nowMs, date: n.date, startMin: n.min, subject: String(subject || '').slice(0, 60), blockId, minutes: minutes ? Number(minutes) : null, pausedMs: 0, pausedAt: null };
  s.focus.at = nowMs; return s.focus.active;
}
export function focusPause(s, nowMs = Date.now()) { const a = s.focus?.active; if (!a) return; if (a.pausedAt) { a.pausedMs += nowMs - a.pausedAt; a.pausedAt = null; } else a.pausedAt = nowMs; s.focus.at = nowMs; }
export function focusStop(s, n, nowMs = Date.now()) {
  const a = s.focus?.active; if (!a) return null; const min = Math.round(focusElapsed(a, nowMs)); s.focus.active = null; s.focus.at = nowMs;
  if (min < 1) return { min: 0 };
  const ses = { id: uid(), date: a.date, startMin: a.startMin, min, subject: a.subject, blockId: a.blockId };
  s.focus.sessions.push(ses); if (s.focus.sessions.length > 800) s.focus.sessions = s.focus.sessions.slice(-800);
  if (a.blockId) { const b = buildDay(s, a.date, {}).blocks.find(x => x.id === a.blockId); if (b && b.checkable && !isDoneLike(b.status) && min >= (b.end - b.start) * 0.6) { setBlock(s, a.date, b.id, 'done', { source: 'lifeos', focusMin: min }); ses.marked = true; } }
  return ses;
}
export function focusWeek(s, date) {
  const mon = mondayOf(date); const by = {}; let total = 0;
  for (const x of s?.focus?.sessions || []) if (x.date >= mon && x.date <= date && !s.deleted?.[x.id]) { const k = x.subject || 'Sin asunto'; by[k] = (by[k] || 0) + x.min; total += x.min; }
  return { total, by: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1])) };
}
// asuntos sugeridos para el temporizador: asignaturas del cuatrimestre, proyectos y lo último que usaste
export function focusSubjects(s, date) {
  const L = []; const t = activeTerm(s, date); for (const x of t?.subjects || []) L.push(typeof x === 'string' ? x : x.name);
  for (const p of s.projects || []) if (!p.done && !s.deleted?.[p.id]) L.push(p.title || p.name);
  for (const x of (s.focus?.sessions || []).slice(-40).reverse()) if (x.subject) L.push(x.subject);
  return [...new Set(L.filter(Boolean))].slice(0, 12);
}

// ───────────────────────── ENERGÍA (ritmo circadiano) Y DEUDA DE SUEÑO ─────────────────────────
// Modelo general a partir de la hora real de despertar: arranque, pico de mañana, bajón, segundo pico y ventana de sueño.
export function energyZones(wake) {
  return [
    { from: wake, to: wake + 90, k: 'groggy', name: 'Arranque', tip: 'Luz, agua y nada difícil' },
    { from: wake + 120, to: wake + 300, k: 'peak', name: 'Pico', tip: 'Lo más difícil del día' },
    { from: wake + 420, to: wake + 540, k: 'dip', name: 'Bajón', tip: 'Tareas fáciles, paseo o siesta corta' },
    { from: wake + 600, to: wake + 720, k: 'peak2', name: 'Segundo pico', tip: 'Entreno o repaso' },
    { from: wake + 840, to: wake + 960, k: 'wind', name: 'Ventana de sueño', tip: 'Pantallas fuera, luz baja' },
  ];
}
export function energyLevel(wake, min) { // 0–1, solo para dibujar la curva
  const x = (min - wake) / 60; if (x < 0) return .12;
  const g = (c, w, h) => h * Math.exp(-((x - c) ** 2) / (2 * w * w));
  return Math.max(.08, Math.min(1, .22 + Math.min(1, x / 1.6) * .25 + g(3.5, 1.4, .45) - g(8, 1, .22) + g(11, 1.2, .28) - Math.max(0, x - 13) * .12));
}
export function energyNow(s, n, ctx = {}) {
  const w = whoopOf(ctx); const real = w?.sleep?.date === n.date && w.sleep.endMin != null ? w.sleep.endMin : null; const p = buildDay(s, n.date, ctx);
  const wake = real ?? p.wake ?? 8 * 60;
  const zones = energyZones(wake); const zone = zones.find(z => n.min >= z.from && n.min < z.to) || null;
  const next = zones.find(z => z.from > n.min) || null;
  return { wake, real: real != null, zones, zone, next, level: energyLevel(wake, n.min) };
}
export function sleepDebt(ctx = {}, date, need = 8, nights = 7) {
  const H = histOf(ctx); let debt = 0, k = 0;
  for (let i = 0; i < nights; i++) { const h = H[addDays(date, -i)]?.sleepHours; if (h != null) { debt += need - h; k++; } }
  return k ? { hours: Math.max(0, Math.round(debt * 10) / 10), nights: k, need } : null;
}

// ───────────────────────── ÁNIMO Y CORRELACIONES ─────────────────────────
export function setMood(s, date, mood, energy, note) {
  s.log ??= {}; s.log[date] ??= { blocks: {} }; const L = s.log[date];
  if (mood) L.mood = mood; if (energy) L.energy = energy; if (note != null) L.moodNote = String(note).slice(0, 200); L.moodAt = Date.now();
}
// ¿Qué acompaña a tus mejores días? Compara el ánimo medio con y sin cada factor (mínimo 8 días con ánimo).
export function insights(s, date, ctx = {}) {
  const H = histOf({ ...ctx, s }); const days = Array.from({ length: 60 }, (_, i) => addDays(date, -i)).filter(d => H[d]?.mood);
  if (days.length < 8) return { need: 8 - days.length, list: [], days: days.length };
  const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const F = [
    ['Duermes 7,5 h o más', d => H[d]?.sleepHours != null ? H[d].sleepHours >= 7.5 : null],
    ['Recuperación en verde', d => H[d]?.recovery != null ? H[d].recovery >= 67 : null],
    ['Entrenas', d => Object.entries(s.log?.[d]?.blocks || {}).some(([k, v]) => /^(gym|run|comp:|workout)/.test(k) && v.status === 'done')],
    ['Más de 1 h de enfoque', d => (H[d]?.studyMin || 0) >= 60],
    ['Lees', d => (H[d]?.pages || 0) > 0],
    ['Cumples el 80 % del plan', d => { const sc = dayScore(s, d); return sc ? sc.pct >= 80 : null; }],
  ];
  const list = [];
  for (const [name, f] of F) {
    const yes = [], no = []; for (const d of days) { const v = f(d); if (v === true) yes.push(H[d].mood); else if (v === false) no.push(H[d].mood); }
    if (yes.length >= 3 && no.length >= 3) list.push({ name, diff: Math.round((avg(yes) - avg(no)) * 10) / 10, yes: Math.round(avg(yes) * 10) / 10, no: Math.round(avg(no) * 10) / 10 });
  }
  return { need: 0, days: days.length, avg: Math.round(avg(days.map(d => H[d].mood)) * 10) / 10, list: list.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)) };
}


// ═════════════════════════ PROGRAMAS ═════════════════════════
// Planes que añades tú (nada viene puesto). Cada uno mete bloques en tu día y se adapta a lo que haces.
// s.programs = [{ id, type, title, active, start, faction, critical, config, items }]
export const PROGRAM_TYPES = {
  run: { name: 'Plan de carrera', icon: 'run', what: 'Elige objetivo y días; ajusta cada semana a tus carreras y a tu recuperación de Whoop.' },
  read: { name: 'Reto de lectura', icon: 'book', what: 'Un libro con fecha (o uno al mes): te reparte páginas o capítulos por día.' },
  write: { name: 'Publicar cada semana', icon: 'pen', what: 'Un artículo, post o vídeo cada semana: reparte las sesiones antes del día de publicar.' },
  fast: { name: 'Ayuno', icon: 'bowl', what: 'Sin cena o ventana de comidas: quita esas comidas del plan y apunta si te lo saltas.' },
  srs: { name: 'Repaso espaciado', icon: 'repeat', what: 'Añade temas al estudiarlos y te los repasa a 1, 3, 7, 16 y 35 días.' },
  people: { name: 'Personas', icon: 'chat', what: 'Gente con la que quieres hablar cada X días: te lo recuerda al que más toca.' },
};
export const programsOf = (s, date) => (s.programs || []).filter(p => p.active !== false && !s.deleted?.[p.id] && (!p.start || !date || date >= p.start) && (!p.end || !date || date <= p.end));
const pStatus = (s, d, id) => s.log?.[d]?.blocks?.[id]?.status || null;
let _today = null; export const setToday = (d) => { _today = d; }; // el cliente fija «hoy» (también con la fecha simulada)
const realToday = (s) => _today || logicalNow(localNow(s?.profile?.tz || 'Europe/Madrid')).date;

// ───── correr ─────
export const RUN_GOALS = {
  '30min': { name: 'Correr 30 min seguidos', c25k: true, weeks: 9 },
  '5k': { name: '5 km', peak: 22, long: 8, weeks: 8 },
  '10k': { name: '10 km', peak: 32, long: 13, weeks: 10 },
  '12k': { name: '10–12 km a 4:10', peak: 34, long: 12, weeks: 30, pace: '4:10' },
  '21k': { name: 'Media maratón', peak: 45, long: 19, weeks: 14 },
  km: { name: 'Km por semana', weeks: 8 },
};
const C25K = ['8 × (1 min corriendo + 1:30 andando)', '6 × (2 min + 2 min andando)', '5 × (3 min + 1:30 andando)', '4 × (5 min + 2 min andando)', '3 × (8 min + 2 min andando)', '2 × (12 min + 2 min andando)', '20 min seguidos', '25 min seguidos', '30 min seguidos'];
export function runHistory(s, date, ctx = {}, days = 35) {
  const from = addDays(date, -days); const by = {};
  for (const w of whoopOf(ctx)?.workouts || []) if (RUN_RE.test(w.sport || '') && w.date >= from && w.date <= date) { const x = (by[w.date] ??= { date: w.date, km: 0, min: 0, n: 0 }); x.km += w.km || 0; x.min += w.min || 0; x.n++; }
  for (const w of whoopOf(ctx)?.ext?.strava?.workouts || []) if (/Run/.test(w.sport || '') && w.date >= from && w.date <= date && !by[w.date]?.n) { const x = (by[w.date] ??= { date: w.date, km: 0, min: 0, n: 0 }); x.km += w.km || 0; x.n++; }
  for (const [d, L] of Object.entries(s.log || {})) if (d >= from && d <= date) for (const [id, v] of Object.entries(L.blocks || {})) if (id.startsWith('prog:') && v.status === 'done' && v.km && !by[d]?.n) { const x = (by[d] ??= { date: d, km: 0, min: 0, n: 0 }); x.km += v.km; x.n++; }
  return Object.values(by).sort((a, b) => a.date.localeCompare(b.date));
}
export function suggestRunDays(s, n = 3, date) {
  const t = activeTerm(s, date || today0(s)); const load = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const b of t?.blocks || []) load[b.dow] += (hm(b.end) - hm(b.start)) / 60;
  for (const r of s.recurring || []) for (const d of r.days || []) load[d] += 1;
  for (const [d, v] of Object.entries(s.training?.days || {})) if (v?.startsWith('r:')) load[Number(d)] += 1.5;
  const long = load[6] <= load[7] ? 6 : 7; const out = [long];
  const cand = [1, 2, 3, 4, 5, 6, 7].filter(d => d !== long).sort((a, b) => load[a] - load[b]);
  for (const d of cand) { if (out.length >= n) break; if (out.some(x => Math.abs(x - d) === 1 || Math.abs(x - d) === 6)) continue; out.push(d); }
  for (const d of cand) { if (out.length >= n) break; if (!out.includes(d)) out.push(d); }
  return out.sort((a, b) => a - b);
}
const today0 = (s) => s?.settings?.startDate || '2027-01-04';
function runStage(s, p, date) { // nivel de la progresión «empezar a correr»: sube si la semana anterior cumpliste
  let st = 1; const days = p.config?.days || [];
  for (let wk = mondayOf(p.start || date); wk < mondayOf(date); wk = addDays(wk, 7)) {
    let done = 0; for (let d = wk; d < addDays(wk, 7); d = addDays(d, 1)) if (pStatus(s, d, `prog:${p.id}:${d}`) === 'done') done++;
    if (done >= Math.min(2, days.length || 2)) st = Math.min(C25K.length, st + 1); else if (done === 0) st = Math.max(1, st - 1);
  }
  return st;
}
// Quien empieza de cero hace primero la progresión de andar y correr; al terminarla empieza el plan de kilómetros
function gradWeek(s, p, date) { let st = 1; const n = p.config?.days?.length || 3; for (let wk = mondayOf(p.start || date); wk < mondayOf(date); wk = addDays(wk, 7)) { let done = 0; for (let i = 0; i < 7; i++) if (pStatus(s, addDays(wk, i), `prog:${p.id}:${addDays(wk, i)}`) === 'done') done++; if (done >= Math.min(2, n)) { if (st === C25K.length) return addDays(wk, 7); st++; } else if (!done) st = Math.max(1, st - 1); } return null; }
export function runWeek(s, p, date, ctx = {}) {
  const c = p.config || {}; const G = RUN_GOALS[c.goal] || RUN_GOALS['5k']; const days = (c.days?.length ? c.days : suggestRunDays(s, 3, date)).slice().sort((a, b) => a - b);
  const grad = !G.c25k && c.level === 'cero' ? gradWeek(s, p, date) : null; const zero = G.c25k || (c.level === 'cero' && !grad);
  const mon = mondayOf(date); const wk = Math.floor(diffDays(mon, grad || mondayOf(p.start || date)) / 7) + 1;
  const total = c.target ? Math.max(wk, Math.ceil(diffDays(mondayOf(c.target), mondayOf(p.start || date)) / 7) + 1) : G.weeks;
  const hist = runHistory(s, addDays(mon, -1), ctx, 28); const last7 = hist.filter(x => x.date >= addDays(mon, -7)).reduce((a, x) => a + x.km, 0);
  const chronic = hist.reduce((a, x) => a + x.km, 0) / 4; const acute = runHistory(s, date, ctx, 7).reduce((a, x) => a + x.km, 0);
  const acwr = chronic > 5 ? Math.round(acute / chronic * 100) / 100 : null;
  const longDay = days.includes(c.longDay) ? c.longDay : days.includes(6) ? 6 : days.includes(7) ? 7 : days.at(-1);
  if (zero) {
    const st = runStage(s, p, date);
    return { wk, total, stage: st, last7: Math.round(last7 * 10) / 10, acwr, days, sessions: days.map(d => ({ dow: d, type: 'c25k', min: 35, title: st >= 7 ? `Correr ${C25K[st - 1]}` : 'Correr y andar', detail: `5 min andando · ${C25K[st - 1]} · 5 min andando`, stage: st })) };
  }
  const start = Math.max(c.baseKm || 0, last7, chronic, c.level === 'nuevo' ? 6 : c.level === 'cero' ? 9 : 10);
  const peak = G.peak || c.km || 15; const toRace = c.target ? diffDays(c.target, mon) : 999;
  let target = wk >= total - 2 ? peak : start + (peak - start) * Math.min(1, (wk - 1) / Math.max(1, total - 3));
  if (last7 > 0) target = Math.min(target, Math.max(last7 * 1.12, last7 + 3)); // nunca más de un ~10 % sobre lo que has corrido
  else target = Math.min(target, start * Math.pow(1.1, wk - 1));
  if (wk % 4 === 0 && toRace > 14) target *= 0.8; // semana de descarga
  if (toRace >= 0 && toRace < 7) target *= 0.55; else if (toRace >= 7 && toRace < 14) target *= 0.8; // afinar antes de la carrera
  target = Math.round(target * 2) / 2;
  const n = days.length; const longKm = Math.min(G.long || 99, Math.round(target * (n === 3 ? 0.42 : n > 3 ? 0.36 : 0.5) * 2) / 2);
  const qualityDay = n >= 3 ? days.filter(d => d !== longDay).sort((a, b) => Math.abs(b - longDay) - Math.abs(a - longDay))[0] : null;
  const qKm = qualityDay ? Math.round(target * 0.24 * 2) / 2 : 0; const rest = days.filter(d => d !== longDay && d !== qualityDay);
  const easyKm = rest.length ? Math.max(2, Math.min(longKm, Math.round((target - longKm - qKm) / rest.length * 2) / 2)) : 0;
  const race = c.target && days.includes(isoDow(c.target)) && c.target >= mon && c.target < addDays(mon, 7) ? isoDow(c.target) : null;
  const sessions = days.map(d => {
    if (d === race) return { dow: d, type: 'race', km: G.peak ? Number(c.goal.replace(/\D/g, '')) || 5 : longKm, title: `Carrera · ${G.name}`, detail: 'Hoy toca. Sal suave el primer km.' };
    if (d === longDay) return { dow: d, type: 'long', km: longKm, title: `Tirada larga · ${fmtKm(longKm)}`, detail: 'Zona 2: tienes que poder hablar' };
    if (d === qualityDay) return wk % 2 ? { dow: d, type: 'intervals', km: qKm, title: `Series · ${fmtKm(qKm)}`, detail: `Calienta 10 min · ${Math.max(4, Math.round(qKm * 1.5))} × 400 m rápido / 200 m suave · enfría` } : { dow: d, type: 'tempo', km: qKm, title: `Tempo · ${fmtKm(qKm)}`, detail: 'Calienta 10 min · 15–20 min a ritmo cómodo-fuerte · enfría' };
    return { dow: d, type: 'easy', km: easyKm, title: `Rodaje suave · ${fmtKm(easyKm)}`, detail: 'Zona 2, ritmo de conversación' };
  });
  return { wk, total, target, last7: Math.round(last7 * 10) / 10, chronic: Math.round(chronic * 10) / 10, acwr, days, sessions };
}
const fmtKm = (k) => `${String(k).replace('.', ',')} km`;
function runSessionToday(s, p, date, env, ctx) {
  const W = runWeek(s, p, date, ctx); let x = W.sessions.find(z => z.dow === isoDow(date));
  const id = `prog:${p.id}:${date}`; const notes = [];
  if (!x) { // recuperar una sesión perdida ayer si hoy no hay otra
    const y = addDays(date, -1); const sy = W.sessions.find(z => z.dow === isoDow(y)); const tomorrow = W.sessions.find(z => z.dow === isoDow(addDays(date, 1)));
    if (date === realToday(s) && sy && !isDoneLike(pStatus(s, y, `prog:${p.id}:${y}`)) && y >= (p.start || y) && !tomorrow && !env.light && !env.exam && !env.red && sy.type !== 'race') x = { ...sy, type: 'easy', km: sy.km ? Math.max(2, Math.round(sy.km * 0.8)) : undefined, title: `Recuperar · ${sy.title}`, detail: 'Ayer no salió: versión algo más corta', optional: true };
    else return null;
  }
  x = { ...x };
  if (x.type === 'c25k' && (env.red || env.exam)) { x.title = env.red ? 'Caminar 25 min' : x.title; if (env.red) { x.detail = 'Recuperación en rojo: hoy sin correr'; x.min = 25; } }
  else if (env.red && x.type !== 'race') { x.title = 'Rodaje muy suave · 20 min'; x.detail = 'Recuperación en rojo: suave o descansa'; x.km = null; x.min = 25; notes.push('Carrera de hoy en versión suave por la recuperación.'); }
  else if (env.yellow && ['intervals', 'tempo'].includes(x.type)) { x.title = `Rodaje suave · ${fmtKm(x.km)}`; x.detail = 'Recuperación media: hoy sin intensidad'; x.type = 'easy'; }
  if (W.acwr && W.acwr > 1.5 && x.km) { x.km = Math.round(x.km * 0.8 * 2) / 2; x.title = x.title.replace(/[\d,]+ km/, fmtKm(x.km)); notes.push('Llevas más carga de la habitual: carrera de hoy un 20 % más corta.'); }
  if (env.exam && x.type !== 'race' && x.type !== 'c25k') { x.title = 'Rodaje suave · 20 min'; x.detail = 'Semana de examen: despejar sin cansarte'; x.km = null; x.min = 25; }
  const dur = x.min || Math.round(10 + (x.km || 3) * 7);
  return { item: { id, kind: 'run', title: x.title, detail: `${x.detail}${W.stage ? '' : ` · semana ${W.wk}/${W.total}`}`, faction: p.faction || mf(s, 'training'), critical: !!p.critical && !x.optional, programId: p.id, km: x.km || null }, dur, notes };
}

// ───── lectura ─────
function monthEnd(date) { const [y, m] = date.split('-').map(Number); return isoOf2(new Date(Date.UTC(y, m, 0))); }
const isoOf2 = (d) => d.toISOString().slice(0, 10);
// Cuánto cabe leer un día: más si está libre, menos con muchas clases, poco cerca de un examen y nada el día del examen
export function readRoom(s, d) {
  const ex = (s.tasks || []).filter(t => ['examen', 'parcial'].includes(t.type) && t.date && !s.deleted?.[t.id] && t.date >= d).map(t => diffDays(t.date, d)); const near = ex.length ? Math.min(...ex) : 99;
  if (near === 0) return 0; if (near <= 2) return .25; if (near <= 7) return .5;
  const load = dayInfo(s, d).load; if (load === 'lleno') return .4; if (load === 'libre') return 1.5; if (/^Exámenes/.test(officialDay(s, d)?.uni?.name || '')) return .6;
  const t = activeTerm(s, d); const h = t ? t.blocks.filter(b => b.dow === isoDow(d)).reduce((a, b) => a + hm(b.end) - hm(b.start), 0) / 60 : 0; return h >= 5 ? .7 : h > 0 ? 1 : 1.5;
}
export function readTarget(s, p, date) {
  const c = p.config || {}; const books = s.reading?.books || [];
  let bookId = c.cadence === 'month' ? c.books?.[date.slice(0, 7)] : c.bookId;
  let b = books.find(x => x.id === bookId && !s.deleted?.[x.id]);
  const nextOne = () => books.find(x => x.status === 'reading' && !s.deleted?.[x.id]) || books.find(x => x.status === 'queue' && !s.deleted?.[x.id]);
  if (c.cadence === 'month' && (b?.status === 'done' || (!b && books.some(x => x.status === 'done' && x.end?.slice(0, 7) === date.slice(0, 7) && !s.deleted?.[x.id])))) b = nextOne() || b || books.find(x => x.status === 'done' && x.end?.slice(0, 7) === date.slice(0, 7)); // terminado antes de tiempo: sigue el siguiente
  if (!b && c.cadence === 'month') b = books.find(x => x.status === 'reading' && !s.deleted?.[x.id]) || books.find(x => x.status === 'queue' && !s.deleted?.[x.id]);
  if (!b) return { need: 'book' };
  const early = b.status !== 'done' && (books.some(x => x.id !== b.id && x.status === 'done' && x.end?.slice(0, 7) === date.slice(0, 7) && !s.deleted?.[x.id]) || (b.start?.slice(0, 7) === date.slice(0, 7) && Number(b.start.slice(8)) > 20)); // libro empezado a final de mes: tiene hasta el final del siguiente
  const deadline = c.cadence === 'month' ? (early ? monthEnd(addDays(monthEnd(date), 1)) : monthEnd(date)) : (c.deadline || monthEnd(date));
  const days = c.days?.length ? c.days : [1, 2, 3, 4, 5, 6, 7];
  let left = 0, room = 0; const w0 = readRoom(s, date); for (let d = date; d <= deadline; d = addDays(d, 1)) if (days.includes(isoDow(d))) { left++; room += readRoom(s, d); }
  const share = (n) => room > 0 ? Math.ceil(n * w0 / room - 1e-9) : Math.ceil(n / Math.max(1, left));
  const todayLog = s.reading?.log?.[date] || 0; const startCur = Math.max(0, (b.cur || 0) - (b.lastLog === date ? (b.todayPages || 0) : 0));
  if (c.unit === 'chapters' && b.chapters) {
    const cur = b.curCh || 0; const per = Math.max(w0 ? 1 : 0, share(b.chapters - cur));
    return { book: b, left, deadline, unit: 'chapters', from: cur + 1, to: Math.min(b.chapters, cur + per), per, min: per * (c.minPerCh || 20), done: cur >= b.chapters };
  }
  if (!b.pages) return { book: b, left, deadline, unit: 'pages', per: c.perDay || 20, from: (b.cur || 0) + 1, to: (b.cur || 0) + (c.perDay || 20), min: 25, done: b.status === 'done' };
  const per = Math.max(w0 ? 1 : 0, share(b.pages - startCur));
  return { book: b, left, deadline, unit: 'pages', from: startCur + 1, to: Math.min(b.pages, startCur + per), per, min: Math.max(10, Math.round(per * (c.minPerPage || 1.5))), done: b.status === 'done' || b.cur >= b.pages, todayLog };
}
// ───── publicar cada semana ─────
function writePlan(s, p, date) {
  const c = p.config || {}; const pubDow = c.publishDow || 5; const steps = c.steps?.length ? c.steps : [{ t: 'Idea y esquema', m: 30 }, { t: 'Borrador', m: 60 }, { t: 'Edición', m: 40 }];
  const mon = mondayOf(date); let pub = addDays(mon, pubDow - 1); if (pub < date && isDoneLike(pStatus(s, pub, `prog:${p.id}:${weekKey(pub)}:pub`))) pub = addDays(pub, 7);
  const wk = weekKey(pub); const list = steps.map((st, i) => ({ ...st, i, date: st.d ? addDays(mondayOf(pub), st.d - 1) : addDays(pub, -(steps.length - i)), id: `prog:${p.id}:${wk}:${i}` }));
  return { pub, wk, list, pubId: `prog:${p.id}:${wk}:pub` };
}
export function writeStreak(s, p, date) { let n = 0; let wk = mondayOf(date); for (let i = 0; i < 104; i++) { const pubD = addDays(wk, (p.config?.publishDow || 5) - 1); if (pubD > date) { wk = addDays(wk, -7); continue; } if (isDoneLike(pStatus(s, pubD, `prog:${p.id}:${weekKey(pubD)}:pub`))) n++; else if (pubD < date) break; wk = addDays(wk, -7); } return n; }
// ───── ayuno ─────
export function fastToday(s, date) { return programsOf(s, date).find(p => p.type === 'fast' && (!p.config?.days?.length || p.config.days.includes(isoDow(date)))) || null; }
export function fastStats(s, p, date, days = 30) { let ok = 0, skip = 0; for (let i = 1; i <= days; i++) { const d = addDays(date, -i); const st = pStatus(s, d, `prog:${p.id}:${d}`); if (st === 'done') ok++; else if (st === 'skip') skip++; } return { ok, skip }; }
// ───── repaso espaciado ─────
export const SRS_STEPS = [1, 3, 7, 16, 35];
export function srsDue(p, date) { return (p.items || []).filter(it => !it.doneAll && addDays(it.last || it.added, SRS_STEPS[Math.min(it.step || 0, SRS_STEPS.length - 1)]) <= date).sort((a, b) => (a.last || a.added).localeCompare(b.last || b.added)); }
export function srsAdd(p, title, date) { p.items ??= []; p.items.push({ id: uid(), title: String(title).slice(0, 80), added: date, last: date, step: 0 }); }
// ───── personas ─────
export function peopleDue(p, date) { return (p.items || []).filter(x => !x.last || diffDays(date, x.last) >= (x.every || 7)).sort((a, b) => diffDays(date, b.last || '2000-01-01') / (b.every || 7) - diffDays(date, a.last || '2000-01-01') / (a.every || 7)); }

// Bloques de los programas para un día (los llama buildDay)
function programsDay(s, date, ctx, env, flex, push, notes) {
  for (const p of programsOf(s, date)) {
    try {
      if (p.type === 'read') {
        const r = readTarget(s, p, date); const days = p.config?.days?.length ? p.config.days : [1, 2, 3, 4, 5, 6, 7]; if (!days.includes(isoDow(date))) continue;
        if (r.need === 'book') { flex({ id: `prog:${p.id}:${date}`, kind: 'read', title: p.config?.cadence === 'month' ? 'Elige el libro del mes' : 'Elige libro para tu reto', detail: 'Toca para añadirlo', faction: p.faction, programId: p.id, url: '#/lectura' }, 5, softOn(s, date) ? { minStart: 19 * 60 } : {}); continue; }
        if (r.done || !r.per) continue;
        const it = { id: `prog:${p.id}:${date}`, kind: 'read', title: `Leer · ${r.book.title}`, detail: r.unit === 'chapters' ? `Capítulo${r.to > r.from ? 's' : ''} ${r.from}${r.to > r.from ? '–' + r.to : ''} · quedan ${r.left} días` : `Pág. ${r.from}–${r.to} · ${r.per} páginas · hasta el ${prettyDate(r.deadline, { dow: false })}`, faction: p.faction, critical: !!p.critical, programId: p.id, readTo: r.to, readUnit: r.unit, bookId: r.book.id };
        flex(it, r.min, p.config?.when === 'night' ? { late: true } : p.config?.when === 'morning' ? { maxEnd: 13 * 60 } : {});
      } else if (p.type === 'write') {
        const W = writePlan(s, p, date); if (p.start && W.list.some(x => x.date < p.start)) continue; // la primera semana, solo si da tiempo a escribirlo
        for (const st of W.list) {
          const late = date === realToday(s) && st.date < date && date <= W.pub && !isDoneLike(pStatus(s, st.date, st.id)) && !isDoneLike(pStatus(s, date, st.id));
          if (st.date !== date && !late) continue;
          if (env.exam && !late && !p.critical) continue;
          const it = { id: st.id, kind: 'project', title: `${st.t} · ${p.title}`, detail: `${late ? 'Pendiente de antes · ' : ''}publicas el ${prettyDate(W.pub)}`, faction: p.faction, critical: late || !!p.critical, programId: p.id };
          const pk = env.wake + 120; flex(it, st.m || 45, { minStart: pk, maxEnd: pk + 240 }) || flex(it, st.m || 45);
        }
        if (date === W.pub) { const at = p.config?.publishTime ? hm(p.config.publishTime) : null; const it = { id: W.pubId, kind: 'project', title: `Publicar · ${p.title}`, detail: `Racha: ${writeStreak(s, p, date)} semanas`, faction: p.faction, critical: true, programId: p.id }; if (at != null && !env.taken(at, at + 15)) push({ ...it, start: at, end: at + 15 }); else flex(it, 15, { maxEnd: 14 * 60 + 30 }) || flex(it, 15, { late: true }); }
      } else if (p.type === 'srs') {
        const due = srsDue(p, date); if (!due.length) continue; const take = due.slice(0, p.config?.perDay || 3);
        flex({ id: `prog:${p.id}:${date}`, kind: 'study', title: `Repaso · ${take.length === 1 ? take[0].title : take.length + ' temas'}`, detail: take.map(t => `${t.title} (${['1.º', '2.º', '3.º', '4.º', '5.º'][Math.min(t.step || 0, 4)]})`).join(' · ') + (due.length > take.length ? ` · +${due.length - take.length} mañana` : ''), faction: p.faction || mf(s, 'study'), critical: !!env.exam || !!p.critical, programId: p.id, srsIds: take.map(t => t.id) }, Math.min(60, 12 * take.length));
      } else if (p.type === 'people') {
        if (env.light && !p.critical) continue; const due = peopleDue(p, date)[0]; if (!due) continue;
        flex({ id: `prog:${p.id}:${date}`, kind: 'reminder', title: `${due.how || 'Hablar con'} ${due.name}`, detail: due.last ? `Hace ${diffDays(date, due.last)} días` : 'Primera vez', faction: p.faction, programId: p.id, personId: due.id }, 10, { minStart: 17 * 60, maxEnd: 21 * 60 + 30 }) || flex({ id: `prog:${p.id}:${date}`, kind: 'reminder', title: `${due.how || 'Hablar con'} ${due.name}`, detail: due.last ? `Hace ${diffDays(date, due.last)} días` : 'Primera vez', faction: p.faction, programId: p.id, personId: due.id }, 10);
      }
    } catch (e) { notes.push(`Programa «${p.title}»: ${String(e.message).slice(0, 60)}`); }
  }
}
// Al marcar hecho un bloque de programa: avanza lo que corresponda (páginas, repasos, personas)
export function programDone(s, date, b) {
  const p = (s.programs || []).find(x => x.id === b?.programId); if (!p) return;
  if (p.type === 'read' && b.bookId) { const bk = (s.reading?.books || []).find(x => x.id === b.bookId); if (bk) { if (b.readUnit === 'chapters') { bk.curCh = Math.max(bk.curCh || 0, b.readTo); bk.updatedAt = Date.now(); if (bk.chapters && bk.curCh >= bk.chapters) { bk.status = 'done'; bk.end = date; bk.cur = bk.pages || bk.cur; } } else if ((bk.cur || 0) < b.readTo) logPage(s, date, bk.id, b.readTo); } if (p.config?.cadence === 'month') { p.config.books ??= {}; p.config.books[date.slice(0, 7)] ??= b.bookId; } }
  if (p.type === 'srs') for (const it of p.items || []) if (b.srsIds?.includes(it.id)) { it.step = (it.step || 0) + 1; it.last = date; if (it.step >= SRS_STEPS.length) it.doneAll = true; }
  if (p.type === 'people') { const x = (p.items || []).find(i => i.id === b.personId); if (x) x.last = date; }
  if (p.type === 'run' && b.km) { const L = s.log?.[date]?.blocks?.[b.id]; if (L) L.km = b.km; }
  p.updatedAt = Date.now();
}

// ═════════════════════════ CARTERA ═════════════════════════
// s.finance.positions = [{ id, symbol, name, kind: 'accion'|'etf'|'fondo'|'cripto'|'efectivo', qty, cost, price? (manual), cur }]
export function portfolio(s, prices = {}) {
  const rows = []; let total = 0, cost = 0, prev = 0, missing = 0;
  for (const p of s.finance?.positions || []) {
    if (s.deleted?.[p.id]) continue;
    const q = prices[p.symbol]; const priceEur = p.kind === 'efectivo' ? 1 : p.price != null && p.price !== '' ? Number(p.price) : q?.eur ?? null;
    const value = priceEur != null ? priceEur * (Number(p.qty) || 0) : null; if (value == null) missing++;
    const prevEur = q?.prevEur ?? priceEur; rows.push({ ...p, priceEur, value, pl: value != null && p.cost ? value - Number(p.cost) : null, chg: q?.chg ?? null, at: q?.at || null, native: q?.price, nativeCur: q?.cur });
    if (value != null) { total += value; prev += (prevEur ?? priceEur) * (Number(p.qty) || 0); } cost += Number(p.cost) || 0;
  }
  const by = {}; for (const r of rows) if (r.value != null) by[r.kind || 'accion'] = (by[r.kind || 'accion'] || 0) + r.value;
  return { rows: rows.sort((a, b) => (b.value || 0) - (a.value || 0)), total: Math.round(total * 100) / 100, cost, pl: cost ? total - cost : null, plPct: cost ? (total - cost) / cost * 100 : null, day: prev ? total - prev : null, dayPct: prev ? (total - prev) / prev * 100 : null, by, missing };
}

// ═════════════════════════ MODO DORMIR ═════════════════════════
export function nightWindow(s, n, ctx = {}) {
  const L = s.settings?.lock || {}; if (!L.night) return null;
  const p = buildDay(s, n.date, ctx); if (p.paused || p.unplanned || p.bed == null || p.party) return null;
  const from = p.bed - (L.nightMin || 60);
  if (n.min >= from) return { from, until: p.nextWake, date: n.date };
  if (p.wake != null && n.min < p.wake) return { from, until: p.wake, date: n.date, morning: true };
  return null;
}


// ═════════════════════════ CONTROL: memoria de excusas, semana que no cabe, borrador del domingo ═════════════════════════
const baseId = (id) => id.replace(/:\d{4}-\d{2}-\d{2}$/, '').replace(/^(study):.*$/, '$1').replace(/^(task|due|exam|cal|wk|rec|go|back|meet|meetf|dele|gift|fin:rec):.*$/, (m, a) => a === 'rec' ? m : a).replace(/^(prog:[^:]+):.*$/, '$1');
const REASONS = [
  ['tiempo', /tiempo|no me dio|tarde|liad|no llegu|apur|retras/i, 'Tienes más plan del que cabe. Quita un bloque por día o acorta duraciones.'],
  ['cansancio', /cansad|agotad|sueño|dorm|reventad|sin energ/i, 'El cansancio manda: adelanta la hora de dormir y pon lo difícil en tu pico de energía.'],
  ['social', /fiesta|amig|cena|plan|cumple|famil|salí|sali/i, 'Avisa con «Salgo» antes: el plan se adapta solo y no lo cuentas como fallo.'],
  ['estudio', /examen|estudi|clase|uni|parcial|entrega/i, 'Cuando hay exámenes, aparca módulos en la revisión del domingo en vez de saltártelos.'],
  ['salud', /enferm|malo|dolor|lesi|fiebre|resfr/i, 'Estar mal es motivo de sobra. Usa el modo Descanso ese día.'],
  ['olvido', /olvid|se me pas|no me acord/i, 'Sube los avisos a «Constantes» en Ajustes → Avisos.'],
  ['ganas', /ganas|pereza|no me apetec|motiv/i, 'Hazlo más pequeño: 5 minutos cuentan. Mejor poco que nada.'],
];
export function excusePatterns(s, date, days = 42) {
  const by = {}; const reasons = {}; const dows = Array.from({ length: 8 }, () => ({ done: 0, total: 0 })); let total = 0;
  const from = addDays(date, -days);
  for (let d = from; d < date; d = addDays(d, 1)) {
    if (!isActive(s, d) || !weekApproved(s, d)) continue;
    const p = buildDay(s, d, {}); const dw = isoDow(d);
    for (const b of p.blocks) {
      if (!b.checkable || b.kind === 'plan') continue;
      dows[dw].total++; const st = b.status;
      if (st === 'done') { dows[dw].done++; continue; }
      if (st !== 'excused' && st !== 'skip' && st !== null) continue;
      total++; const k = baseId(b.id) + '|' + dw; (by[k] ??= { base: baseId(b.id), title: b.title.replace(/ · .*$/, ''), dow: dw, n: 0, habitId: b.id.startsWith('habit:') ? b.id.slice(6) : null }).n++;
      const txt = s.log?.[d]?.blocks?.[b.id]?.excuse || ''; if (st === 'excused' && txt) { const r = REASONS.find(([, re]) => re.test(txt)); const key = r ? r[0] : 'otro'; (reasons[key] ??= { key, n: 0, sample: txt, tip: r?.[2] || '' }).n++; }
    }
  }
  for (const e of s.excuses || []) { if (!e.at || e.at.slice(0, 10) < from || !e.text) continue; const r = REASONS.find(([, re]) => re.test(e.text)); const key = r ? r[0] : 'otro'; (reasons[key] ??= { key, n: 0, sample: e.text, tip: r?.[2] || '' }).n++; }
  const pct = dows.map(x => x.total ? Math.round(x.done / x.total * 100) : null); const valid = pct.filter(x => x != null); const avg = valid.length ? Math.round(valid.reduce((a, b) => a + b, 0) / valid.length) : null;
  let worst = null; for (let i = 1; i <= 7; i++) if (pct[i] != null && dows[i].total >= 4 && (worst == null || pct[i] < pct[worst])) worst = i;
  const blocks = Object.values(by).filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 4);
  return { total, blocks, reasons: Object.values(reasons).sort((a, b) => b.n - a.n).slice(0, 3), byDow: pct, avg, worst: worst && avg != null && pct[worst] < avg - 12 ? { dow: worst, pct: pct[worst], avg } : null };
}
export function weekFit(s, date) { // lo que no cabe en cada día de la semana
  const mon = mondayOf(date); const out = [];
  for (let i = 0; i < 7; i++) { const d = addDays(mon, i); const p = buildDay(s, d, {}); if (p.unplaced?.length) out.push({ date: d, items: p.unplaced }); }
  return out;
}
// Borrador del domingo: cargas sugeridas y lo que conviene saber antes de aprobar la semana
export function reviewDraft(s, monday, ctx = {}) {
  const lines = []; const loads = {}; const prev = addDays(monday, -7);
  const wp = (mon) => { let d0 = 0, t0 = 0; for (let i = 0; i < 7; i++) { const sc = dayScore(s, addDays(mon, i)); if (sc) { d0 += sc.done; t0 += sc.total; } } return { total: t0, pct: t0 ? Math.round(d0 / t0 * 100) : 0 }; };
  const comp = wp(prev), comp2 = wp(addDays(prev, -7));
  if (comp.total) lines.push({ k: 'balance', t: `La semana pasada: ${comp.pct} %${comp2.total ? ` (${comp.pct >= comp2.pct ? '+' : ''}${comp.pct - comp2.pct} frente a la anterior)` : ''}.` });
  const ex = excusePatterns(s, monday, 28);
  if (ex.worst) lines.push({ k: 'dia', t: `Los ${['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'][ex.worst.dow]} cumples un ${ex.worst.pct} % (media ${ex.worst.avg} %). Ponlo más ligero o cámbialo de orden.` });
  for (const b of ex.blocks.slice(0, 2)) lines.push({ k: 'patron', t: `«${b.title}» se cae los ${['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'][b.dow]} (${b.n} veces en 4 semanas).` });
  if (ex.reasons.find(r => r.tip)) { const r0 = ex.reasons.find(r => r.tip); lines.push({ k: 'excusa', t: `Tu excusa más repetida va de ${r0.key}: ${r0.tip}` }); }
  if (false) lines.push({ k: 'excusa', t: `Tu excusa más repetida va de ${ex.reasons[0].key}: ${ex.reasons[0].tip}` });
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i); const tasks = (s.tasks || []).filter(t => !t.done && t.date === d);
    const meets = (s.meetings || []).filter(m => m.date === d && !s.deleted?.[m.id]);
    if (tasks.some(t => ['examen', 'parcial'].includes(t.type))) { loads[d] = 'lleno'; if (i > 0 && !loads[addDays(d, -1)]) loads[addDays(d, -1)] = 'lleno'; }
    else if (meets.some(m => m.kind === 'entrevista') || tasks.length >= 2 || meets.length >= 3) loads[d] = 'lleno';
    for (const t of tasks) lines.push({ k: 'tarea', t: `${prettyDate(d)}: ${t.type} de ${t.subject || t.title}.` });
    for (const m of meets.filter(m => m.kind === 'entrevista')) lines.push({ k: 'entrevista', t: `${prettyDate(d)}: entrevista ${m.with ? 'con ' + m.with : ''}. Te reservo preparación el día antes.` });
  }
  for (const t of s.trips || []) if (!s.deleted?.[t.id] && t.from <= addDays(monday, 6) && t.to >= monday) lines.push({ k: 'viaje', t: `Viaje a ${t.dest} (${prettyDate(t.from, { dow: false })} – ${prettyDate(t.to, { dow: false })}): esos días van en modo viaje.` });
  for (const x of suppAdvice(s, monday, ctx).filter(x => /^sup-(rev|rest|prot|caf)/.test(x.id)).slice(0, 2)) lines.push({ k: 'supl', t: `${x.t}. ${x.b}` });
  const debt = sleepDebt(ctx, addDays(monday, -1)); if (debt && debt.hours >= 4) lines.push({ k: 'sueno', t: `Arrastras ${String(debt.hours).replace('.', ',')} h de deuda de sueño: esta semana prioriza acostarte a tu hora.` });
  for (const u of levelUps(s, monday).slice(0, 2)) lines.push({ k: 'subir', t: u.t, up: u });
  return { lines, loads, comp: comp.pct };
}

// ═════════════════════════ LOGROS DISCRETOS Y SUBIR EL LISTÓN ═════════════════════════
export const ACHIEVEMENTS = [
  ['w80', 'Primera semana al 80 %', 'Cumpliste el 80 % de una semana'], ['w100', 'Semana perfecta', 'Todo hecho en una semana'], ['m4', 'Un mes constante', 'Cuatro semanas seguidas al 80 %'],
  ['d21', '21 días seguidos', '21 días al 80 % o más'], ['noexc', 'Sin excusas', 'Una semana al 80 % sin justificar nada'],
  ['b1', 'Primer libro del año', ''], ['b6', 'Seis libros', ''], ['b12', 'Doce libros', ''],
  ['f10', '10 h de enfoque', ''], ['f50', '50 h de enfoque', ''], ['f100', '100 h de enfoque', ''],
  ['r5', 'Primeros 5 km', 'Una carrera de 5 km o más'], ['r10', 'Primeros 10 km', ''], ['r21', 'Media maratón', ''],
  ['s7', 'Semana de buen sueño', '7 noches seguidas de 7,5 h o más'], ['fast10', '10 ayunos cumplidos', ''],
  ['save1k', '1.000 € apartados', 'Suma de tus aportaciones y ahorro'], ['g9', 'Un 9 o más', 'Una nota final de 9 o más'], ['pub4', 'Un mes publicando', 'Cuatro semanas seguidas publicando'],
];
export function checkAchievements(s, date, ctx = {}) {
  s.achievements ??= {}; const A = s.achievements; const got = [];
  const give = (id) => { if (!A[id]) { A[id] = date; const a = ACHIEVEMENTS.find(x => x[0] === id); if (a) got.push({ id, name: a[1], desc: a[2] }); } };
  const H = histOf({ ...ctx, s });
  const weeks = []; for (let i = 1; i <= 6; i++) { const mon = addDays(mondayOf(date), -7 * i); if (!isActive(s, mon)) break; const c = weekCompliance(s, addDays(mon, 7), ctx); if (c.total) weeks.push({ mon, pct: c.pct }); }
  if (weeks.some(w => w.pct >= 80)) give('w80'); if (weeks.some(w => w.pct >= 100)) give('w100'); if (weeks.length >= 4 && weeks.slice(0, 4).every(w => w.pct >= 80)) give('m4');
  if (weeks[0] && weeks[0].pct >= 80 && !(s.excuses || []).some(e => e.at >= weeks[0].mon && e.at < addDays(weeks[0].mon, 7))) give('noexc');
  if (streakDays(s, addDays(date, -1)) >= 21) give('d21');
  const books = metricValue('booksDone', date, 7, { ...ctx, s }) || 0; if (books >= 1) give('b1'); if (books >= 6) give('b6'); if (books >= 12) give('b12');
  const fh = (s.focus?.sessions || []).reduce((a, x) => a + x.min, 0) / 60; if (fh >= 10) give('f10'); if (fh >= 50) give('f50'); if (fh >= 100) give('f100');
  const runs = runHistory(s, date, ctx, 60); const mx = Math.max(0, ...runs.map(r => r.km)); if (mx >= 5) give('r5'); if (mx >= 10) give('r10'); if (mx >= 21) give('r21');
  let sn = 0, best = 0; for (let i = 30; i >= 1; i--) { const h = H[addDays(date, -i)]?.sleepHours; if (h != null && h >= 7.5) { sn++; best = Math.max(best, sn); } else sn = 0; } if (best >= 7) give('s7');
  for (const p of programsOf(s)) { if (p.type === 'fast' && fastStats(s, p, date, 120).ok >= 10) give('fast10'); if (p.type === 'write' && writeStreak(s, p, date) >= 4) give('pub4'); }
  if ((s.finance?.moves || []).filter(m => ['aportacion', 'ahorro'].includes(m.kind)).reduce((a, m) => a + (Number(m.amount) || 0), 0) >= 1000) give('save1k');
  for (const sb of s.grades?.subjects || []) { const g = subjectGrade(sb); if (g.final != null && g.final >= 9) give('g9'); }
  return got;
}
// Si vas sobrado, propone subir el listón
export function levelUps(s, date) {
  const out = [];
  for (const h of s.habits || []) {
    if (h.check || s.deleted?.[h.id]) continue; let sch = 0, ok = 0;
    for (let i = 1; i <= 21; i++) { const d = addDays(date, -i); if (!isActive(s, d) || !weekApproved(s, d)) continue; if (!habitOn(h, d)) continue; sch++; if (s.log?.[d]?.blocks?.[`habit:${h.id}`]?.status === 'done') ok++; }
    if (sch >= 10 && ok / sch >= 0.9) out.push({ kind: 'habit', id: h.id, t: `«${h.title}»: lo cumples el ${Math.round(ok / sch * 100)} % de las veces. ¿Lo subes a ${(h.minutes || 15) + 5} min?`, apply: { minutes: (h.minutes || 15) + 5 } });
  }
  for (const g of s.goals || []) { if (s.deleted?.[g.id] || !g.target) continue; const pr = goalProgress(s, g, date); if (pr?.pace === 'ahead' || (pr?.expected != null && pr.current != null && !pr.down && pr.current > pr.expected * 1.25 && pr.pct < 100)) out.push({ kind: 'goal', id: g.id, t: `«${g.title}»: vas por delante del ritmo. ¿Subimos el objetivo a ${Math.round(g.target * 1.1 * 10) / 10}?`, apply: { target: Math.round(g.target * 1.1 * 10) / 10 } }); }
  return out;
}
export function applyLevelUp(s, u) {
  if (u.kind === 'habit') { const h = (s.habits || []).find(x => x.id === u.id); if (h) Object.assign(h, u.apply); }
  if (u.kind === 'goal') { const g = (s.goals || []).find(x => x.id === u.id); if (g) Object.assign(g, u.apply); }
}

// ═════════════════════════ NOTAS Y EXPEDIENTE ═════════════════════════
// s.grades.subjects = [{ id, name, credits, target, items: [{ id, name, weight (%), grade (0–10) | null, min }], sims: [{date, grade}] }]
export function subjectGrade(sb) {
  const all = (sb.items || []).filter(x => x.grade != null && x.grade !== ''); // sin porcentajes todavía: media simple, sin nota final
  if (!(sb.items || []).some(x => Number(x.weight) > 0)) { const cur = all.length ? Math.round(all.reduce((a, x) => a + Number(x.grade), 0) / all.length * 100) / 100 : null; return { W: 0, pts: 0, cur, rem: 100, need: null, final: null, failsMin: [], weightsOk: true, target: Number(sb.target) || 5 }; }
  const items = (sb.items || []).filter(x => Number(x.weight) > 0); const W = items.reduce((a, x) => a + Number(x.weight), 0) || 100;
  const graded = items.filter(x => x.grade !== null && x.grade !== '' && x.grade != null);
  const gW = graded.reduce((a, x) => a + Number(x.weight), 0); const pts = graded.reduce((a, x) => a + Number(x.grade) * Number(x.weight), 0) / W;
  const rem = (W - gW) / W; const target = Number(sb.target) || 5;
  const need = rem > 0 ? (target - pts) / rem : null; const failsMin = graded.filter(x => x.min && Number(x.grade) < Number(x.min));
  return { W, pts: Math.round(pts * 100) / 100, cur: gW ? Math.round(graded.reduce((a, x) => a + Number(x.grade) * Number(x.weight), 0) / gW * 100) / 100 : null, rem: Math.round(rem * 100), need: need == null ? null : Math.round(need * 100) / 100, final: rem === 0 ? Math.round(pts * 100) / 100 : null, failsMin, weightsOk: Math.abs(W - 100) < 0.5, target };
}
export function gpa(s) {
  let a = 0, c = 0, ap = 0, cp = 0;
  for (const sb of s.grades?.subjects || []) { if (s.deleted?.[sb.id]) continue; const g = subjectGrade(sb); const cr = Number(sb.credits) || 6; if (g.final != null) { a += g.final * cr; c += cr; } if (g.cur != null) { ap += (g.final ?? g.cur) * cr; cp += cr; } }
  return { final: c ? Math.round(a / c * 100) / 100 : null, current: cp ? Math.round(ap / cp * 100) / 100 : null, credits: c };
}

// ═════════════════════════ AGENDA: reuniones, delegado, viajes, regalos ═════════════════════════
// s.meetings = [{ id, kind: 'reunion'|'entrevista'|'llamada', title, with, date, start, minutes, prep, notes, followed }]
// s.delegated = [{ id, what, who, due, meetingId, done }] · s.trips = [{ id, dest, from, to, routineId, packing: [{id, t, done}] }]
// s.gifts = [{ id, who, idea, occasion, date, bought }]
export const tripOn = (s, date) => (s.trips || []).find(t => !s.deleted?.[t.id] && t.from <= date && t.to >= date) || null;
function agendaDay(s, date, fixed, flexLater) {
  for (const m of s.meetings || []) {
    if (s.deleted?.[m.id] || !m.date || !m.start) continue; const st = hm(m.start), en = st + (Number(m.minutes) || 60);
    const lbl = { entrevista: 'Entrevista', llamada: 'Llamada', reunion: 'Reunión' }[m.kind || 'reunion'];
    if (m.date === date) {
      fixed.push({ id: `meet:${m.id}`, kind: 'meeting', start: st, end: en, title: `${lbl}${m.with ? ' · ' + m.with : ''}`, detail: m.title !== m.with ? m.title || '' : '', faction: m.faction || null, checkable: false, meetingId: m.id });
      if (!m.followed) fixed.push({ id: `meetf:${m.id}`, kind: 'follow', start: en + 5, end: en + 10, title: `¿Algo nuevo de ${m.kind === 'entrevista' ? 'la entrevista' : 'la reunión'}?`, detail: 'Tareas, cosas que delegas, decisiones, próximos pasos', faction: m.faction || null, checkable: true, url: '#/agenda', meetingId: m.id });
      if (st - 15 > 6 * 60) fixed.push({ id: `meetp:${m.id}`, kind: 'prep', start: st - 15, end: st - 5, title: m.kind === 'entrevista' ? 'Repaso rápido antes de la entrevista' : 'Prepara la reunión', detail: m.prep || 'Objetivo, 3 preguntas y qué necesitas sacar', faction: m.faction || null, checkable: false, meetingId: m.id });
    }
    if (m.kind === 'entrevista' && addDays(m.date, -1) === date) flexLater.push([{ id: `meetpp:${m.id}`, kind: 'study', title: `Preparar entrevista${m.with ? ' · ' + m.with : ''}`, detail: m.prep || 'Empresa, tu historia en 2 min, 3 preguntas técnicas y las tuyas', critical: true, meetingId: m.id }, 45, {}]);
  }
  for (const x of s.delegated || []) if (!x.done && !s.deleted?.[x.id] && x.due === date) flexLater.push([{ id: `dele:${x.id}`, kind: 'reminder', title: `Preguntar a ${x.who}`, detail: x.what, delegatedId: x.id }, 5, { minStart: 10 * 60 }]);
  for (const g of s.gifts || []) if (!g.bought && !s.deleted?.[g.id] && g.date && (addDays(g.date, -7) === date || addDays(g.date, -2) === date)) flexLater.push([{ id: `gift:${g.id}:${date}`, kind: 'reminder', title: `Regalo para ${g.who}${g.occasion ? ' · ' + g.occasion : ''}`, detail: `${g.idea ? 'Idea: ' + g.idea + ' · ' : ''}${prettyDate(g.date, { dow: false })}`, giftId: g.id }, 10, {}]);
  const trip = (s.trips || []).find(t => !s.deleted?.[t.id] && addDays(t.from, -1) === date);
  if (trip) flexLater.push([{ id: `pack:${trip.id}`, kind: 'reminder', title: `Hacer la maleta · ${trip.dest}`, detail: `${(trip.packing || []).filter(p => !p.done).length} cosas en tu lista`, critical: true, url: '#/agenda', tripId: trip.id }, 30, { late: true }]);
}
export const delegatedOpen = (s) => (s.delegated || []).filter(x => !x.done && !s.deleted?.[x.id]).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));

// ═════════════════════════ FINANZAS: movimientos periódicos ═════════════════════════
// s.finance.recurring = [{ id, name, kind: 'aportacion'|'ahorro'|'ingreso'|'gasto', amount, every: 'month'|'week', day, dow, positionId }]
// s.finance.moves = [{ id, date, recId, kind, amount, name }]
export function recurringDue(s, date) {
  const dd = Number(date.slice(8)); const last = Number(monthEnd(date).slice(8));
  return (s.finance?.recurring || []).filter(r => !s.deleted?.[r.id] && !r.auto && (r.every === 'week' ? isoDow(date) === (Number(r.dow) || 1) : (Number(r.day) || 1) === dd || ((Number(r.day) || 1) > last && dd === last)));
}
export function financeDone(s, date, recId, prices = {}) {
  const r = (s.finance?.recurring || []).find(x => x.id === recId); if (!r) return;
  s.finance.moves ??= []; if (s.finance.moves.some(m => m.recId === recId && m.date === date)) return;
  s.finance.moves.push({ id: uid(), date, recId, kind: r.kind, amount: Number(r.amount) || 0, name: r.name });
  if (r.positionId && r.kind === 'aportacion') { const p = (s.finance.positions || []).find(x => x.id === r.positionId); const pr = p && (p.price ?? prices[p.symbol]?.eur); if (p && pr) { p.qty = Math.round(((Number(p.qty) || 0) + Number(r.amount) / pr) * 1e6) / 1e6; p.cost = (Number(p.cost) || 0) + Number(r.amount); p.updatedAt = Date.now(); } }
  if (r.kind === 'ahorro') s.finance.cushion = (Number(s.finance.cushion) || 0) + Number(r.amount);
}
// Aportaciones que hace el banco solo: se apuntan al pasar el día, sin que tengas que marcar nada
export function autoMoves(s, date, prices) { let k = 0; for (const r of (s.finance?.recurring || []).filter(r => r.auto && !s.deleted?.[r.id])) for (let i = 45; i >= 0; i--) { const d = addDays(date, -i); if (d < (r.from || date)) continue; const last = Number(monthEnd(d).slice(8)); if (Math.min(Number(r.day) || 1, last) !== Number(d.slice(8)) || (s.finance.moves || []).some(m => m.recId === r.id && m.date === d)) continue; financeDone(s, d, r.id, prices); k++; } return k; }
// Cuentas: [{ id, name, note, kind: 'corriente'|'ahorro'|'inversion', hist: [{ date, v }] }]. La de ahorro es el colchón
export const accountsOf = (s) => (s.finance?.accounts || []).filter(a => !s.deleted?.[a.id]).map(a => { const h = [...(a.hist || [])].sort((x, y) => x.date.localeCompare(y.date)); return { ...a, v: h.at(-1)?.v ?? null, prev: h.at(-2)?.v ?? null, at: h.at(-1)?.date || null }; });
export function setAccounts(s, vals, date) { for (const a of s.finance?.accounts || []) { if (vals[a.id] == null) continue; a.hist = [...(a.hist || []).filter(x => x.date !== date), { date, v: vals[a.id] }]; a.updatedAt = Date.now(); } const sv = accountsOf(s).filter(a => a.kind === 'ahorro' && a.v != null); if (sv.length) s.finance.cushion = Math.round(sv.reduce((t, a) => t + a.v, 0) * 100) / 100; }
export function moneyMonth(s, date) {
  const m = date.slice(0, 7); const by = { aportacion: 0, ahorro: 0, ingreso: 0, gasto: 0 };
  for (const x of s.finance?.moves || []) if (x.date.startsWith(m) && !s.deleted?.[x.id]) by[x.kind] = (by[x.kind] || 0) + (Number(x.amount) || 0);
  return by;
}

// ═════════════════════════ CUERPO: peso e IMC ═════════════════════════
export function bodyStats(s, date, ctx = {}) {
  const pts = []; for (const x of s.metrics?.weight || []) pts.push({ date: x.date, v: Number(x.value) });
  const H = whoopOf(ctx)?.history || {}; for (const [d, v] of Object.entries(H)) if (v.weight && !pts.some(p => p.date === d)) pts.push({ date: d, v: v.weight });
  pts.sort((a, b) => a.date.localeCompare(b.date)); const last = pts.at(-1) || null; const h = Number(s.profile?.heightCm) / 100;
  const bmi = last && h ? Math.round(last.v / (h * h) * 10) / 10 : null;
  const recent = pts.filter(p => p.date >= addDays(date, -28)); let slope = null;
  if (recent.length >= 3) { const x0 = recent[0].date; const X = recent.map(p => diffDays(p.date, x0)), Y = recent.map(p => p.v); const mx = X.reduce((a, b) => a + b, 0) / X.length, my = Y.reduce((a, b) => a + b, 0) / Y.length; const num = X.reduce((a, x, i) => a + (x - mx) * (Y[i] - my), 0), den = X.reduce((a, x) => a + (x - mx) ** 2, 0); slope = den ? num / den * 7 : null; }
  const goal = Number(s.body?.goalWeight) || null; let eta = null;
  if (goal && last && slope && Math.sign(goal - last.v) === Math.sign(slope) && Math.abs(slope) > 0.02) eta = addDays(date, Math.round((goal - last.v) / slope * 7));
  const cat = bmi == null ? null : bmi < 18.5 ? 'bajo' : bmi < 25 ? 'normal' : bmi < 30 ? 'sobrepeso' : 'obesidad';
  return { pts, last, bmi, cat, slope: slope == null ? null : Math.round(slope * 100) / 100, goal, eta, goalBmi: goal && h ? Math.round(goal / (h * h) * 10) / 10 : null };
}
