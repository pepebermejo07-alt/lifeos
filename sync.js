// GET ?u=ID → fuerza una sincronización con Whoop
import { db, send, query, ID_RE, whoopSync } from '../_lib.js';
export default async function handler(req, res) {
  try {
    const { u } = query(req); if (!ID_RE.test(u || '')) return send(res, 400, { error: 'ID no válido' });
    const user = await db.getUser(u); if (!user?.whoop_tokens) return send(res, 404, { error: 'Whoop no conectado' });
    send(res, 200, { whoop: await whoopSync(user) });
  } catch (e) { send(res, 500, { error: e.message }); }
}
