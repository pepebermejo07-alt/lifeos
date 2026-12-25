// Lo llaman las automatizaciones de Atajos: «Se abre» (ev=open) y «Se cierra» (ev=close).
// Responde «LOCKED · motivo» u «OK». Con format=json devuelve el detalle.
import { db, send, query, ID_RE, usageFor } from './_lib.js';
import * as E from '../public/engine.js';

export default async function handler(req, res) {
  try {
    const { u, app = '', ev = 'open', format } = query(req);
    if (!ID_RE.test(u || '')) return send(res, 400, 'ID no válido', 'text/plain; charset=utf-8');
    const user = await db.getUser(u);
    if (!user?.state?.profile) return send(res, 200, 'OK', 'text/plain; charset=utf-8');
    const ln = E.logicalNow(E.localNow(user.state.profile.tz || 'Europe/Madrid'));
    const name = String(app).slice(0, 40);
    if (name) await db.addOpen(u, ev === 'close' ? 'close:' + name : name, ln.date);
    if (ev === 'close') return send(res, 200, 'OK', 'text/plain; charset=utf-8');
    E.setWhoop(user.whoop);
    const usage = (await usageFor(u, ln.date)).today;
    const st = E.lockStatus(user.state, ln, { whoop: user.whoop, opens: usage.opens, usage, app: name || null });
    if (format === 'json') return send(res, 200, { ...st, usage });
    send(res, 200, st.locked ? `LOCKED · ${st.reasons[0].title}` : 'OK', 'text/plain; charset=utf-8');
  } catch (e) { send(res, 200, 'OK', 'text/plain; charset=utf-8'); } // si el servidor falla, nunca te deja sin móvil
}
