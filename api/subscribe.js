// POST {u, sub} → guarda la suscripción push de este dispositivo
import { db, send, body, ID_RE, sendPush } from './_lib.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    const { u, sub, test } = await body(req);
    if (!ID_RE.test(u || '') || !sub?.endpoint) return send(res, 400, { error: 'Datos no válidos' });
    await db.addSub(u, sub);
    await sendPush(u, test ? { title: 'LifeOS', body: 'Aviso de prueba: te llegan bien a este dispositivo.', url: '/#/hoy', tag: 'test' } : { title: 'LifeOS', body: 'Notificaciones activadas en este dispositivo.', url: '/#/hoy', tag: 'welcome' });
    send(res, 200, { ok: true });
  } catch (e) { send(res, 500, { error: e.message }); }
}
