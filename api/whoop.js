// Whoop en una sola función (el plan gratuito de Vercel admite 12).
//   /api/whoop/login?u=ID      → redirige a Whoop para autorizar
//   /api/whoop/callback?code=… → Whoop vuelve aquí; guardamos los tokens
//   /api/whoop/sync?u=ID       → fuerza una sincronización
// (vercel.json reescribe /api/whoop/:action → /api/whoop?action=:action)
import { db, send, redirect, query, ID_RE, whoopAuthUrl, whoopExchange, whoopSync } from './_lib.js';

export default async function handler(req, res) {
  const q = query(req); const action = q.action || new URL(req.url, 'http://x').pathname.split('/').pop();
  try {
    if (action === 'login') {
      if (!ID_RE.test(q.u || '')) return send(res, 400, { error: 'ID no válido' });
      if (!process.env.WHOOP_CLIENT_ID) return send(res, 500, 'Falta WHOOP_CLIENT_ID en Vercel.', 'text/plain; charset=utf-8');
      return redirect(res, whoopAuthUrl(req, q.u));
    }
    if (action === 'callback') {
      if (q.error) return redirect(res, '/#/ajustes');
      const u = String(q.state || '').split('.')[0];
      if (!ID_RE.test(u) || !q.code) return send(res, 400, { error: 'Respuesta de Whoop no válida' });
      const tokens = await whoopExchange(req, q.code);
      const user = (await db.getUser(u)) || { id: u };
      await db.saveWhoop(u, user.whoop || null, tokens);
      try { await whoopSync({ ...user, id: u, whoop_tokens: tokens }); } catch { /* se sincroniza en el próximo minuto */ }
      return redirect(res, `/?u=${u}#/hoy`);
    }
    if (action === 'sync') {
      if (!ID_RE.test(q.u || '')) return send(res, 400, { error: 'ID no válido' });
      const user = await db.getUser(q.u); if (!user?.whoop_tokens) return send(res, 404, { error: 'Whoop no conectado' });
      return send(res, 200, { whoop: await whoopSync(user) });
    }
    send(res, 404, { error: 'Acción desconocida' });
  } catch (e) { send(res, 500, `Whoop: ${e.message}`, 'text/plain; charset=utf-8'); }
}
