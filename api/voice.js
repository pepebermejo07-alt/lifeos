// Para Siri, CarPlay, Apple Watch y el botón de la pantalla de inicio. Responde texto para leer en voz alta.
//   ?u=ID&cmd=now               → qué toca ahora
//   ?u=ID&cmd=done              → marca como hecho el bloque en curso
//   ?u=ID&cmd=add&text=…        → apunta examen, entrega, tarea, avance u objetivo
//   ?u=ID&cmd=log&k=métrica&v=número[&note=…] → apunta un dato (Salud, Apple Pay…) desde una automatización
import { db, send, query, ID_RE, usageFor } from './_lib.js';
import * as E from '../public/engine.js';

const say = (res, t) => send(res, 200, t, 'text/plain; charset=utf-8');
export default async function handler(req, res) {
  try {
    const { u, cmd = 'now', text = '', k, v, note = '' } = query(req);
    if (!ID_RE.test(u || '')) return say(res, 'Falta tu ID de LifeOS en el atajo.');
    const user = await db.getUser(u); const st = user?.state;
    if (!st?.profile) return say(res, 'No encuentro tu LifeOS. Abre la app una vez para sincronizar.');
    const n = E.logicalNow(E.localNow(st.profile.tz || 'Europe/Madrid'));
    E.setWhoop(user.whoop); const ctx = { whoop: user.whoop, opens: await db.opensCount(u, n.date) };
    if (cmd === 'log') {
      const m = E.METRICS[k]; const num = Number(String(v ?? '').replace(',', '.').replace(/[^\d.-]/g, ''));
      if (!m || m.manual && !k) return say(res, `No conozco la métrica «${k}».`);
      if (!Number.isFinite(num)) return say(res, 'Falta el número.');
      const W = { ...(user.whoop || {}) }; W.history = { ...(W.history || {}) }; W.ext = { ...(W.ext || {}) };
      const sum = m.week || m.month || m.year; const day = (W.history[n.date] = { ...(W.history[n.date] || {}) });
      day[k] = Math.round(((sum ? (day[k] || 0) : 0) + Math.abs(num)) * 100) / 100;
      const at = (W.ext.atajos = { ...(W.ext.atajos || {}), ok: true, at: Date.now() }); at.last = { k, v: Math.abs(num), note: String(note).slice(0, 40), date: n.date };
      if (k === 'spendCard') { at.list = [{ v: Math.abs(num), note: String(note).slice(0, 40), date: n.date, min: n.min }, ...(at.list || [])].slice(0, 30); }
      await db.saveWhoop(u, W); E.setWhoop(W);
      const tot = E.metricValue(k, n.date, 7, { whoop: W });
      return say(res, `Apuntado${note ? ': ' + note : ''}. ${m.name}: ${String(tot).replace('.', ',')} ${m.unit}.`);
    }
    if (cmd === 'add') {
      if (!String(text).trim()) return say(res, 'No te he oído. Prueba otra vez.');
      const msg = E.applyCapture(st, E.parseCapture(String(text), st, n.date), n.date);
      st.updatedAt = Date.now(); await db.saveState(u, st); return say(res, msg);
    }
    if (cmd === 'excuse') {
      const txt = String(text).trim(); if (txt.length < 8) return say(res, 'Dime un poco más: ¿qué ha pasado?');
      const usage = (await usageFor(u, n.date)).today; const lk = E.lockStatus(st, n, { ...ctx, usage });
      const r = E.applyExcuse(st, n, txt, lk.reasons);
      st.updatedAt = Date.now(); await db.saveState(u, st); return say(res, r);
    }
    if (cmd === 'usage') { const us = (await usageFor(u, n.date)).today; const top = Object.entries(us.apps).sort((a, b) => b[1].minutes - a[1].minutes).slice(0, 3); return say(res, us.opens ? `Hoy llevas ${us.minutes} minutos en apps vigiladas y ${us.opens} aperturas. ${top.map(([a, v]) => `${a}: ${v.minutes} minutos`).join(', ')}.` : 'Hoy no has abierto ninguna app vigilada.'); }
    if (cmd === 'done') {
      const r = E.voiceDone(st, n, ctx);
      if (r.changed) { st.updatedAt = Date.now(); await db.saveState(u, st); }
      return say(res, r.text);
    }
    say(res, E.voiceNow(st, n, ctx));
  } catch (e) { say(res, 'LifeOS no responde ahora mismo.'); }
}
