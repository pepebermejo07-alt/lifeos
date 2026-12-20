import { send } from './_lib.js';
export default function handler(req, res) {
  if (!process.env.VAPID_PUBLIC_KEY) return send(res, 500, { error: 'Falta VAPID_PUBLIC_KEY (visita /api/setup)' });
  send(res, 200, { publicKey: process.env.VAPID_PUBLIC_KEY });
}
