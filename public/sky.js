// El cielo de LifeOS: colores según la altura real del sol en Madrid ese día y a esa hora.
const rad = Math.PI / 180;
function offsetH(date) { // horas respecto a UTC en Madrid (cambia en marzo y octubre)
  try { const p = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Madrid', hour: 'numeric', hourCycle: 'h23' }).format(new Date(date + 'T12:00:00Z')); return Number(p) - 12; } catch { return 1; }
}
const cache = {};
export function sunTimes(date) {
  if (cache[date]) return cache[date];
  const doy = Math.floor((Date.parse(date + 'T12:00:00Z') - Date.parse(date.slice(0, 4) + '-01-01T12:00:00Z')) / 864e5) + 1;
  const B = 2 * Math.PI * (doy - 81) / 364, eq = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const dec = 23.45 * rad * Math.sin(2 * Math.PI * (284 + doy) / 365), lat = 40.42 * rad;
  const ha = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec))) / rad * 4;
  const noon = 720 + 3.7 * 4 - eq + offsetH(date) * 60;
  return cache[date] = { rise: Math.round(noon - ha), set: Math.round(noon + ha), noon: Math.round(noon) };
}
// [arriba, medio, bajo, horizonte] · el texto va arriba, sobre los dos tonos profundos
const P = {
  night: ['#050B1C', '#0A1836', '#122A55', '#1F4272'],
  dawn: ['#102A5C', '#27538C', '#B98476', '#FFC48C'],
  morning: ['#124A94', '#2467B8', '#7FB4E2', '#FFDDB0'],
  noon: ['#0F55AE', '#1C6CC8', '#5AA8EA', '#BFE3FA'],
  late: ['#114A98', '#2566B2', '#86AFD6', '#FFD79A'],
  dusk: ['#122C60', '#2C5286', '#C67C62', '#FFB066'],
};
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
export function skyColors(date, min) {
  const m = ((min % 1440) + 1440) % 1440, { rise, set, noon } = sunTimes(date);
  const K = [[rise - 80, 'night'], [rise - 5, 'dawn'], [rise + 75, 'morning'], [noon - 30, 'noon'], [set - 130, 'noon'], [set - 60, 'late'], [set + 5, 'dusk'], [set + 85, 'night']];
  let c = P.night;
  for (let i = 0; i < K.length - 1; i++) if (m >= K[i][0] && m < K[i + 1][0]) { const t = (m - K[i][0]) / (K[i + 1][0] - K[i][0]); c = P[K[i][1]].map((x, j) => mix(x, P[K[i + 1][1]][j], t)); }
  return { c, sun: m >= rise - 10 && m <= set + 10, night: m < rise - 40 || m > set + 45 };
}
// Punto del arco para t entre 0 y 1: x en %, y en % desde arriba
export const arcPt = (t) => [5 + 90 * t, 92 - Math.sin(Math.PI * t) * 78];
export const arcPath = (a, b, n = 48) => Array.from({ length: n + 1 }, (_, i) => arcPt(a + (b - a) * i / n)).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('');

// Cuánto calienta el color del sol: 1 pegado al horizonte, 0 en lo alto
const rgb = (a, b, t) => a.map((x, i) => Math.round(x * (1 - t) + b[i] * t)).join(',');
export function sunTone(date, min) {
  const { rise, set } = sunTimes(date), w = 1 - Math.max(0, Math.min(1, Math.min(min - rise, set - min) / 170));
  return { core: rgb([255, 250, 232], [255, 214, 158], w), glow: rgb([255, 232, 170], [255, 152, 84], w), size: (1 + .22 * w).toFixed(3) };
}
