// Lo llama la automatización de Atajos al abrir una app. Responde LOCKED u OK.
import { db, send, query, ID_RE } from './_lib.js';
import * as E from '../public/engine.js';

export default async function handler(req, res) {
  try {
    const { u, app = '', format } = query(req);
    if (!ID_RE.test(u || '')) return send(res, 400, 'ID no válido', 'text/plain; charset=utf-8');
    const user = await db.getUser(u);
    if (!user?.state?.profile) return send(res, 200, 'OK', 'text/plain; charset=utf-8');
    const ln = E.logicalNow(E.localNow(user.state.profile.tz || 'Europe/Madrid'));
    if (app) await db.addOpen(u, String(app).slice(0, 40), ln.date);
    E.setWhoop(user.whoop); const opens = await db.opensCount(u, ln.date);
    const st = E.lockStatus(user.state, ln, { whoop: user.whoop, opens });
    if (format === 'json') return send(res, 200, { ...st, opens });
    send(res, 200, st.locked ? 'LOCKED' : 'OK', 'text/plain; charset=utf-8');
  } catch (e) { send(res, 200, 'OK', 'text/plain; charset=utf-8'); } // si el servidor falla, no te deja sin móvil
}
