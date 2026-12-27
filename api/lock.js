// Lo llaman las automatizaciones de Atajos al abrir o cerrar una app vigilada.
//   ev=open  (por defecto) → «LOCKED · motivo», «PAUSE · contexto» u «OK»
//   ev=close              → «OK» (sirve para medir minutos)
//   ev=pass&why=…          → sigues en la app tras la pausa; no vuelve a preguntar en X minutos
//   ev=skip                → la dejas; cuenta como «frenada»
//   format=json            → detalle (lo usa el botón Probar de Ajustes)
import { db, send, query, ID_RE, usageFor } from './_lib.js';
import * as E from '../public/engine.js';

const txt = (res, s) => send(res, 200, s, 'text/plain; charset=utf-8');

export default async function handler(req, res) {
  try {
    const { u, app = '', ev = 'open', format, why = '' } = query(req);
    if (!ID_RE.test(u || '')) return send(res, 400, 'ID no válido', 'text/plain; charset=utf-8');
    const user = await db.getUser(u);
    if (!user?.state?.profile) return txt(res, 'OK');
    const st = user.state; const L = st.settings?.lock || {};
    const ln = E.logicalNow(E.localNow(st.profile.tz || 'Europe/Madrid'));
    const name = String(app).replace(/[:|]/g, ' ').trim().slice(0, 40) || 'App';
    if (ev === 'close') { await db.addOpen(u, 'close:' + name, ln.date); return txt(res, 'OK'); }
    if (ev === 'pass') { await db.addOpen(u, `pass:${name}${why ? '|' + String(why).replace(/\|/g, ' ').slice(0, 80) : ''}`, ln.date); return txt(res, `OK · Tienes ${L.passMin || 10} min`); }
    if (ev === 'skip') { await db.addOpen(u, 'skip:' + name, ln.date); const us = (await usageFor(u, ln.date)).today; return txt(res, `Bien hecho. ${us.skips} ${us.skips === 1 ? 'frenada' : 'frenadas'} hoy.`); }
    if (app) await db.addOpen(u, name, ln.date);
    E.setWhoop(user.whoop);
    const usage = (await usageFor(u, ln.date)).today;
    const lk = E.lockStatus(st, ln, { whoop: user.whoop, opens: usage.opens, usage, app: app ? name : null });
    let out = lk.locked ? `LOCKED · ${lk.reasons[0].title}` : 'OK';
    // pausa consciente: antes de entrar, te enseña qué toca y te pregunta para qué entras
    if (!lk.locked && app && L.pause) {
      const rows = await db.opensList(u, ln.date, ln.date); const lim = Date.now() - (L.passMin || 10) * 60000;
      const passed = rows.some(r => String(r.app).startsWith(`pass:${name}`) && new Date(r.at).getTime() > lim);
      if (!passed) {
        const p = E.buildDay(st, ln.date, { whoop: user.whoop }); const { cur, next } = E.currentBlock(p, ln.min);
        const ctxTxt = p.paused || p.unplanned ? '' : cur ? `Ahora toca ${cur.title} hasta las ${E.fmt(cur.end)}. ` : next ? `Lo siguiente: ${next.title} a las ${E.fmt(next.start)}. ` : '';
        out = `PAUSE · ${ctxTxt}Hoy llevas ${usage.opens} ${usage.opens === 1 ? 'apertura' : 'aperturas'} y ${usage.minutes} min.`;
      }
    }
    if (format === 'json') return send(res, 200, { ...lk, usage, text: out });
    txt(res, out);
  } catch (e) { txt(res, 'OK'); } // si el servidor falla, nunca te deja sin móvil
}
