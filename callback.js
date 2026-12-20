// Whoop vuelve aquí con el código; guardamos los tokens y sincronizamos
import { db, send, redirect, query, ID_RE, whoopExchange, whoopSync } from '../_lib.js';
export default async function handler(req, res) {
  try {
    const { code, state, error } = query(req);
    if (error) return redirect(res, '/#/ajustes');
    const u = String(state || '').split('.')[0];
    if (!ID_RE.test(u) || !code) return send(res, 400, { error: 'Respuesta de Whoop no válida' });
    const tokens = await whoopExchange(req, code);
    const user = (await db.getUser(u)) || { id: u };
    await db.saveWhoop(u, user.whoop || null, tokens);
    try { await whoopSync({ ...user, id: u, whoop_tokens: tokens }); } catch { /* primera sincronización en el próximo minuto */ }
    redirect(res, `/?u=${u}#/hoy`);
  } catch (e) { send(res, 500, `No se pudo conectar Whoop: ${e.message}`, 'text/plain; charset=utf-8'); }
}
