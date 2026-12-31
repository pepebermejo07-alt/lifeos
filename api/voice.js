// Para Siri, CarPlay, Apple Watch y el botón de la pantalla de inicio. Responde texto para leer en voz alta.
//   ?u=ID&cmd=now               → qué toca ahora
//   ?u=ID&cmd=done              → marca como hecho el bloque en curso
//   ?u=ID&cmd=add&text=…        → apunta examen, entrega, tarea, avance u objetivo
//   ?u=ID&cmd=log&k=métrica&v=número[&note=…] → apunta un dato (Salud, Apple Pay…) desde una automatización
//   ?u=ID&cmd=excuse&text=…     → justifica lo que te bloquea o lo último crítico sin hacer
//   ?u=ID&cmd=focus&text=Macro[&min=25] · cmd=stop → temporizador de enfoque
//   ?u=ID&cmd=page&v=123        → página por la que vas del libro que estás leyendo
//   ?u=ID&cmd=mood&v=1-5        → cómo te sientes · cmd=usage → tiempo de pantalla de hoy
//   ?u=ID&cmd=wake              → hora de despertar de mañana (para el atajo que pone la alarma)
import { db, send, query, ID_RE, usageFor } from './_lib.js';
import * as E from '../public/engine.js';

const say = (res, t) => send(res, 200, t, 'text/plain; charset=utf-8');
export default async function handler(req, res) {
  try {
    const { u, cmd = 'now', text = '', k, v, note = '', min } = query(req);
    if (!ID_RE.test(u || '')) return say(res, 'Falta tu ID de LifeOS en el atajo.');
    const user = await db.getUser(u); const st = user?.state;
    if (!st?.profile) return say(res, 'No encuentro tu LifeOS. Abre la app una vez para sincronizar.');
    const n = E.logicalNow(E.localNow(st.profile.tz || 'Europe/Madrid'));
    E.setWhoop(user.whoop); const ctx = { whoop: user.whoop, opens: await db.opensCount(u, n.date) };
    db.addOpen(u, 'call:' + String(cmd).slice(0, 12), n.date).catch(() => {}); // para comprobar en Ajustes que el atajo funciona
    const save = async () => { st.updatedAt = Date.now(); await db.saveState(u, st); };
    if (cmd === 'focus') {
      const subj = String(text).trim(); const p = E.buildDay(st, n.date, ctx); const { cur } = E.currentBlock(p, n.min);
      const blockId = cur && cur.checkable && !E.isDoneLike(cur.status) && (!subj || (cur.title || '').toLowerCase().includes(subj.toLowerCase().slice(0, 5))) ? cur.id : null;
      const a = E.focusStart(st, n, { subject: subj || cur?.title || '', blockId, minutes: Number(min) || null }); await save();
      return say(res, `Enfoque en marcha${a.subject ? ': ' + a.subject : ''}${a.minutes ? `, ${a.minutes} minutos` : ''}. Las redes quedan bloqueadas hasta que lo pares.`);
    }
    if (cmd === 'stop') {
      const r = E.focusStop(st, n); if (!r) return say(res, 'No tenías ningún enfoque en marcha.'); await save();
      return say(res, r.min ? `Hecho: ${r.min} minutos${r.subject ? ' de ' + r.subject : ''}.${r.marked ? ' Bloque marcado.' : ''} Esta semana llevas ${Math.round(E.focusWeek(st, n.date).total / 6) / 10} horas.` : 'Parado. Menos de un minuto, no lo apunto.');
    }
    if (cmd === 'page') {
      const R = E.readingStats(st, n.date); const b = R.reading[0]; if (!b) return say(res, 'No tienes ningún libro empezado. Añádelo en LifeOS.');
      const pg = Number(String(v ?? text).replace(/[^\d]/g, '')); if (!pg) return say(res, '¿Por qué página vas?');
      const d = E.logPage(st, n.date, b.id, pg); await save();
      return say(res, b.status === 'done' ? `¡Terminado ${b.title}! Llevas ${E.readingStats(st, n.date).year} libros este año.` : `Apuntado: ${d} páginas de ${b.title}${b.pages ? `, vas por el ${Math.round(b.cur / b.pages * 100)} %` : ''}.`);
    }
    if (cmd === 'wake') { const p = E.buildDay(st, n.date, ctx); const w = n.min >= (p.wake ?? 0) + 120 ? p.nextWake : p.wake; return say(res, w != null ? E.fmt(w % 1440) : '08:00'); }
    if (cmd === 'mood') { const m = Math.max(1, Math.min(5, Math.round(Number(v) || 0))); if (!m) return say(res, 'Del 1 al 5, ¿cómo estás?'); E.setMood(st, n.date, m, null, text || null); await save(); return say(res, 'Apuntado. Gracias.'); }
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
      const msg = E.applyCapture(st, E.parseCapture(String(text), st, n.date, n.min), n.date);
      st.updatedAt = Date.now(); await db.saveState(u, st); return say(res, msg);
    }
    if (cmd === 'excuse') {
      const txt = String(text).trim(); if (txt.length < 8) return say(res, 'Dime un poco más: ¿qué ha pasado?');
      const usage = (await usageFor(u, n.date)).today; const lk = E.lockStatus(st, n, { ...ctx, usage, app: 'Siri' });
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
