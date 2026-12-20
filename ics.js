// GET ?u=ID&url=… → lee un calendario .ics (Google, Apple, la uni) y devuelve los eventos próximos
import { send, query, ID_RE, db } from './_lib.js';
import * as E from '../public/engine.js';

export default async function handler(req, res) {
  try {
    const { u, url } = query(req);
    if (!ID_RE.test(u || '') || !url) return send(res, 400, { error: 'Faltan datos' });
    const src = String(url).replace(/^webcal:/i, 'https:');
    if (!/^https:\/\//i.test(src)) return send(res, 400, { error: 'El enlace debe empezar por https o webcal' });
    const user = await db.getUser(u); const tz = user?.state?.profile?.tz || 'Europe/Madrid';
    const r = await fetch(src, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return send(res, 502, { error: `El calendario respondió ${r.status}` });
    send(res, 200, { events: parseIcs(await r.text(), tz) });
  } catch (e) { send(res, 500, { error: e.message }); }
}

export function parseIcs(text, tz) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const today = E.localNow(tz).date; const max = E.addDays(today, 200); const min = E.addDays(today, -7);
  const out = []; let ev = null;
  const toLocal = (prop, val) => {
    if (/VALUE=DATE(?!-TIME)/.test(prop) || /^\d{8}$/.test(val)) return { date: `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`, time: null, allDay: true };
    const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/); if (!m) return null;
    if (val.endsWith('Z')) { const n = E.localNow(tz, new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]))); return { date: n.date, time: E.fmt(n.min), allDay: false }; }
    return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, allDay: false };
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT') {
      if (ev?.s && ev.s.date >= min && ev.s.date <= max) out.push({ uid: ev.uid || `${ev.s.date}-${ev.title}`, title: ev.title || '(sin título)', date: ev.s.date, start: ev.s.time, end: ev.e?.time || null, allDay: ev.s.allDay });
      ev = null;
    } else if (ev) {
      const i = line.indexOf(':'); if (i < 0) continue;
      const prop = line.slice(0, i), val = line.slice(i + 1), name = prop.split(';')[0];
      if (name === 'SUMMARY') ev.title = val.replace(/\\,/g, ',').replace(/\\n/g, ' ').replace(/\\;/g, ';');
      else if (name === 'UID') ev.uid = val;
      else if (name === 'DTSTART') ev.s = toLocal(prop, val);
      else if (name === 'DTEND') ev.e = toLocal(prop, val);
    }
  }
  return out.sort((a, b) => (a.date + (a.start || '')).localeCompare(b.date + (b.start || ''))).slice(0, 600);
}
