// POST {u, path, mode:'meal'|'diet'} → estima calorías y macros de una foto, o extrae las comidas de una dieta.
// Usa TU clave de Anthropic (ANTHROPIC_API_KEY en Vercel), de pago por uso e independiente de cualquier suscripción.
import { send, body, ID_RE, storage, BUCKET } from './_lib.js';

export const config = { maxDuration: 30 };
const PROMPTS = {
  meal: 'Eres nutricionista. Estima lo que hay en esta foto de comida (raciones visibles). Responde SOLO con JSON, sin texto extra: {"name":"descripción breve en español","kcal":entero,"protein":entero_gramos,"carbs":entero_gramos,"fat":entero_gramos,"notes":"máx. 8 palabras sobre la incertidumbre"}',
  diet: 'Esta imagen es una dieta o plan de comidas. Extrae cada comida en orden. Responde SOLO con JSON: {"meals":[{"name":"Desayuno","time":"HH:MM o cadena vacía","plan":"qué incluye, breve"}]}',
};

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    const key = process.env.ANTHROPIC_API_KEY; if (!key) return send(res, 501, { error: 'Falta ANTHROPIC_API_KEY en Vercel' });
    const { u, path, mode = 'meal' } = await body(req);
    if (!ID_RE.test(u || '') || !path?.startsWith(u + '/') || !PROMPTS[mode]) return send(res, 400, { error: 'Datos no válidos' });
    const img = await storage(`object/${BUCKET}/${path}`);
    if (!img.ok) return send(res, 404, { error: 'Foto no encontrada' });
    const data = Buffer.from(await img.arrayBuffer()).toString('base64');
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-haiku-5-5', max_tokens: 700, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: PROMPTS[mode] }] }] }),
    });
    const j = await r.json();
    if (!r.ok) return send(res, 502, { error: j.error?.message || `IA ${r.status}` });
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const m = text.match(/\{[\s\S]*\}/); if (!m) return send(res, 502, { error: 'Respuesta de IA no válida' });
    send(res, 200, JSON.parse(m[0]));
  } catch (e) { send(res, 500, { error: e.message }); }
}
