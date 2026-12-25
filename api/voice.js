// Para Siri, CarPlay, Apple Watch y el botón de la pantalla de inicio. Responde texto para leer en voz alta.
//   ?u=ID&cmd=now               → qué toca ahora
//   ?u=ID&cmd=done              → marca como hecho el bloque en curso
//   ?u=ID&cmd=add&text=…        → apunta examen, entrega, tarea, avance u objetivo
import { db, send, query, ID_RE, usageFor } from './_lib.js';
import * as E from '../public/engine.js';

const say = (res, t) => send(res, 200, t, 'text/plain; charset=utf-8');
export default async function handler(req, res) {
  try {
    const { u, cmd = 'now', text = '' } = query(req);
    if (!ID_RE.test(u || '')) return say(res, 'Falta tu ID de Life OS en el atajo.');
    const user = await db.getUser(u); const st = user?.state;
    if (!st?.profile) return say(res, 'No encuentro tu Life OS. Abre la app una vez para sincronizar.');
    const n = E.logicalNow(E.localNow(st.profile.tz || 'Europe/Madrid'));
    E.setWhoop(user.whoop); const ctx = { whoop: user.whoop, opens: await db.opensCount(u, n.date) };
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
  } catch (e) { say(res, 'Life OS no responde ahora mismo.'); }
}
