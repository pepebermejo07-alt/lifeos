// POST {u, data(base64 jpeg), kind} → guarda la foto en tu Supabase Storage (privado)
// GET ?u=ID&path=… → redirige a un enlace temporal firmado para verla
import { send, body, query, redirect, ID_RE, hasDB, storage, storageBase, BUCKET } from './_lib.js';

export const config = { api: { bodyParser: { sizeLimit: '6mb' } } };

export default async function handler(req, res) {
  try {
    if (!hasDB) return send(res, 500, { error: 'Falta Supabase' });
    if (req.method === 'POST') {
      const { u, data, kind = 'meal' } = await body(req);
      if (!ID_RE.test(u || '') || !data || !['meal', 'diet'].includes(kind)) return send(res, 400, { error: 'Datos no válidos' });
      const buf = Buffer.from(data, 'base64'); if (buf.length > 4_500_000) return send(res, 413, { error: 'Foto demasiado grande' });
      const path = `${u}/${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      let r = await storage(`object/${BUCKET}/${path}`, { method: 'POST', raw: buf, type: 'image/jpeg' });
      if (!r.ok) { // la primera vez el «bucket» no existe: se crea privado y se reintenta
        await storage('bucket', { method: 'POST', data: { id: BUCKET, name: BUCKET, public: false } });
        r = await storage(`object/${BUCKET}/${path}`, { method: 'POST', raw: buf, type: 'image/jpeg' });
      }
      if (!r.ok) return send(res, 502, { error: `Storage ${r.status}: ${(await r.text()).slice(0, 120)}` });
      return send(res, 200, { path });
    }
    const { u, path } = query(req);
    if (!ID_RE.test(u || '') || !path || !String(path).startsWith(u + '/') || String(path).includes('..')) return send(res, 400, { error: 'Ruta no válida' });
    const r = await storage(`object/sign/${BUCKET}/${path}`, { method: 'POST', data: { expiresIn: 7 * 86400 } });
    if (!r.ok) return send(res, 404, { error: 'No encontrada' });
    const j = await r.json();
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.statusCode = 302; res.setHeader('Location', storageBase() + (j.signedURL || j.signedUrl)); res.end();
  } catch (e) { send(res, 500, { error: e.message }); }
}
