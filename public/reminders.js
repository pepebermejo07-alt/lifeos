// Recordatorios: un aviso a una hora concreta, una vez o repetido. No ocupan sitio en el plan ni bloquean el móvil.
import { addDays, diffDays, hm, fmt, norm, cap1, findDate, cleanTitle, prettyDate, DOWS } from './engine.js';
const p2 = (x) => String(x).padStart(2, '0');
export const REM_RE = /^\s*(por favor,?\s*)?(recu[eé]rdame(lo)?|recordatorio|recordarme|recordar|av[ií]same|acu[eé]rdate|acordarme|alarma)\b/i;
const dayMin = (time) => { const m = hm(time); return m < 240 ? m + 1440 : m; }; // de madrugada pertenece al día anterior
export function remindersOn(s, date) {
  const dow = (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7 + 1, dom = Number(date.slice(8)), last = Number(addDays(date.slice(0, 8) + '28', 4).slice(0, 8).length && addDays(addDays(date.slice(0, 8) + '28', 4).slice(0, 8) + '01', -1).slice(8));
  return (s.reminders || []).filter(r => !s.deleted?.[r.id] && r.time && (r.rep === 'day' ? date >= r.date : r.rep === 'week' ? date >= r.date && (r.days || []).includes(dow) : r.rep === 'month' ? date >= r.date && Math.min(r.dom, last) === dom : r.rep === 'year' ? date >= r.date && date.slice(5) === r.date.slice(5) : r.date === date))
    .map(r => { const id = 'rem:' + r.id; return { id, r, title: r.title, at: s.moves?.[date]?.[id]?.start ?? dayMin(r.time), done: s.log?.[date]?.blocks?.[id]?.status === 'done' }; }).sort((a, b) => a.at - b.at);
}
export function repLabel(r) {
  const W = r.days || [];
  return r.rep === 'day' ? 'cada día' : r.rep === 'week' ? (String(W) === '1,2,3,4,5' ? 'de lunes a viernes' : 'cada ' + W.map(d => DOWS[d - 1]).join(', ').replace(/, ([^,]*)$/, ' y $1')) : r.rep === 'month' ? `el ${r.dom} de cada mes` : r.rep === 'year' ? `cada ${prettyDate(r.date, { dow: false })}` : 'el ' + prettyDate(hm(r.time) < 240 ? addDays(r.date, 1) : r.date);
}
export function parseReminder(raw, today, nowMin) {
  const t = norm(raw).replace(REM_RE, ' ').trim(); let x = ' ' + raw.replace(REM_RE, '').trim() + ' '; let time = null, date = null; const cut = (re) => { x = x.replace(re, ' '); };
  let m;
  if ((m = t.match(/\b(?:en|dentro de)\s+(\d+|un|una|media)\s*(minutos?|min|horas?|h)\b(?:\s+y\s+media)?/))) {
    const n = m[1] === 'media' ? .5 : /^un/.test(m[1]) ? 1 : Number(m[1]); const k = Math.round(n * (/^h/.test(m[2]) ? 60 : 1) + (/y\s+media$/.test(m[0]) ? 30 : 0)); if (k < 1) return { kind: 'error', msg: 'Dime dentro de cuánto: «avísame en 20 minutos de…».' };
    let at = nowMin + k; date = today; if (at >= 1680) { at -= 1440; date = addDays(today, 1); } time = fmt(at % 1440); cut(/\s(en|dentro de)\s+(\d+|una?|media)\s*(minutos?|min|horas?|h)(\s+y\s+media)?(?=\s)/i);
  } else if ((m = t.match(/\ba las? (\d{1,2})(?:[:h.](\d{2}))?h?(\s+y\s+(?:media|cuarto)|\s+menos\s+cuarto)?(?:\s+de la (manana|tarde|noche|madrugada))?(?!\d)/)) || (m = t.match(/\b(\d{1,2})[:h](\d{2})\b/))) {
    let h = Number(m[1]), mi = Number(m[2] || 0); const q = m[4]; if (/media/.test(m[3] || '')) mi = 30; if (/y\s+cuarto/.test(m[3] || '')) mi = 15; if (/menos/.test(m[3] || '')) { mi = 45; h -= 1; }
    if (h > 24 || mi > 59) return { kind: 'error', msg: 'Esa hora no existe (van de 00:00 a 23:59).' };
    const later = q === 'tarde' || q === 'noche' || /\besta (tarde|noche)\b/.test(t); if (later && h < 12) h += 12; else if (q === 'noche' && h === 12) h = 0; else if (!q && m[2] == null && h >= 1 && h <= 7 && !/\bmanana por la manana|esta manana/.test(t)) h += 12; // «a las 5» sin más: de la tarde
    time = `${p2((h + 24) % 24)}:${p2(mi)}`; cut(/\sa las?\s+\d{1,2}([:h.]\d{2})?h?(\s+y\s+(media|cuarto)|\s+menos\s+cuarto)?(\s+de la (mañana|manana|tarde|noche|madrugada))?(?=[\s,.])/i); cut(/\s\d{1,2}[:h]\d{2}(?=[\s,.])/i);
  } else if (/\b(al )?mediodia\b/.test(t)) { time = '12:00'; cut(/\s(al\s+)?mediod[ií]a(?=\s)/i); }
  let rep = null, days = null, dom = null;
  if (/\b(cada dia|todos los dias|a diario|diariamente|(cada|todas las) (mananas?|tardes?|noches?))\b/.test(t)) { rep = 'day'; cut(/\s(cada d[ií]a|todos los d[ií]as|a diario|diariamente|(cada|todas las) (mañanas?|mananas?|tardes?|noches?))(?=\s)/i); }
  else if (/\b(entre semana|de lunes a viernes|laborables)\b/.test(t)) { rep = 'week'; days = [1, 2, 3, 4, 5]; cut(/\s(entre semana|de lunes a viernes|(todos )?los laborables|laborables)(?=\s)/i); }
  else if ((m = t.match(/\bel (?:dia )?(\d{1,2}) de cada mes\b|\bcada mes(?:,? el (?:dia )?(\d{1,2}))?|\btodos los meses(?:,? el (?:dia )?(\d{1,2}))?/))) { rep = 'month'; dom = Number(m[1] || m[2] || m[3] || today.slice(8)); if (dom < 1 || dom > 31) return { kind: 'error', msg: 'Ese día del mes no existe.' }; cut(/\sel (d[ií]a )?\d{1,2} de cada mes(?=\s)|\s(cada mes|todos los meses)(,? el (d[ií]a )?\d{1,2})?(?=\s)/i); if (/\bel dia \d{1,2}\b/.test(norm(x))) { dom = Number(norm(x).match(/\bel dia (\d{1,2})\b/)[1]); cut(/\sel d[ií]a \d{1,2}(?=\s)/i); } }
  else { const N = DOWS.map(norm); const D = N.map((d, i) => new RegExp(`\\b${d}s?\\b`).test(t) ? i + 1 : 0).filter(Boolean); if (D.length && (/\b(cada|todos los|los)\s+(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b/.test(t))) { rep = 'week'; days = D; cut(/\s(cada|todos los|los)\s+(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?)((,|\sy)\s*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?))*(?=\s)/i); } }
  if (!rep && !date) { date = findDate(norm(x), today); if (date === 'bad') return { kind: 'error', msg: 'Esa fecha no existe.' }; if (/\b(cada ano|todos los anos)\b/.test(t)) { rep = 'year'; cut(/\s(cada año|todos los años)(?=\s)/i); } }
  const title = cap1(cleanTitle(x.replace(/\bpor la (mañana|manana|tarde|noche)\b/i, ' ').replace(/^\s*(:|,|que|de que|de|para)\s+/i, ' ')).replace(/^(que|de que|de|para)\s+/i, '').replace(/^tengo que\s+/i, '').replace(/[\s,.]+$/, ''));
  if (!title) return { kind: 'error', msg: '¿Qué te recuerdo? «recuérdame llamar al banco mañana a las 10».' };
  if (!time) return { kind: 'error', msg: `¿A qué hora te aviso? «recuérdame ${title[0].toLowerCase() + title.slice(1)}… a las 18:30».` };
  const at = dayMin(time);
  if (date && at >= 1440 && !/^(en|dentro)/.test(t) && !/\b(en|dentro de)\s+\d+\s*(min|h)/.test(t) && date !== today) date = addDays(date, -1); // «el viernes a las 00:30» es la noche del jueves
  if (!date) date = rep ? today : at > nowMin ? today : addDays(today, 1);
  else if (!rep && (date < today || (date === today && at <= nowMin))) return { kind: 'error', msg: 'Esa hora ya ha pasado.' };
  return { kind: 'reminder', title, time, date, rep, days, dom };
}
