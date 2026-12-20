// Redirige a Whoop para autorizar el acceso
import { send, redirect, query, ID_RE, whoopAuthUrl } from '../_lib.js';
export default function handler(req, res) {
  const { u } = query(req);
  if (!ID_RE.test(u || '')) return send(res, 400, { error: 'ID no válido' });
  if (!process.env.WHOOP_CLIENT_ID) return send(res, 500, 'Falta WHOOP_CLIENT_ID en Vercel. Mira la guía, paso Whoop.', 'text/plain; charset=utf-8');
  redirect(res, whoopAuthUrl(req, u));
}
