// Coach de LifeOS con IA (tu ANTHROPIC_API_KEY). Lee tus datos del servidor y propone cambios;
// los cambios no se aplican solos: la app te los enseña y tú decides.
//   POST {u, messages:[{role,content}]}         → {text, actions:[{name,input}]}
//   POST {u, mode:'wrapped', stats}              → {text} (titular del Wrapped)
import { db, send, body as readBody, ID_RE } from './_lib.js';
import * as E from '../public/engine.js';

const TOOLS = [
  { name: 'reajustar_dia', description: 'Recoloca desde ahora todo lo pendiente de hoy. Úsalo si el usuario va con retraso o algo se ha movido.', input_schema: { type: 'object', properties: {} } },
  { name: 'anadir_bloque', description: 'Añade un bloque puntual a un día.', input_schema: { type: 'object', properties: { fecha: { type: 'string', description: 'YYYY-MM-DD' }, titulo: { type: 'string' }, hora: { type: 'string', description: 'HH:MM; vacío para que la app busque hueco' }, minutos: { type: 'integer' }, critico: { type: 'boolean' } }, required: ['fecha', 'titulo', 'minutos'] } },
  { name: 'quitar_bloque', description: 'Quita un bloque del plan de un día (usa el id del contexto).', input_schema: { type: 'object', properties: { fecha: { type: 'string' }, id: { type: 'string' } }, required: ['fecha', 'id'] } },
  { name: 'marcar_hecho', description: 'Marca un bloque como hecho cuando el usuario dice que lo ha hecho.', input_schema: { type: 'object', properties: { fecha: { type: 'string' }, id: { type: 'string' } }, required: ['fecha', 'id'] } },
  { name: 'anadir_tarea', description: 'Apunta un examen, parcial, entrega o tarea.', input_schema: { type: 'object', properties: { tipo: { type: 'string', enum: ['examen', 'parcial', 'entrega', 'tarea'] }, asignatura: { type: 'string' }, fecha: { type: 'string' }, hora: { type: 'string' } }, required: ['tipo', 'fecha'] } },
  { name: 'cambiar_modo', description: 'Cambia el modo de un día.', input_schema: { type: 'object', properties: { fecha: { type: 'string' }, modo: { type: 'string', enum: Object.keys(E.MODES) } }, required: ['fecha', 'modo'] } },
];
const TONE = { exigente: 'directo y exigente, sin paternalismo', mentor: 'firme y cercano', amable: 'amable y motivador' };

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST' });
    const key = process.env.ANTHROPIC_API_KEY; if (!key) return send(res, 501, { error: 'Falta ANTHROPIC_API_KEY en Vercel' });
    const body = await readBody(req); const { u, messages = [], mode, stats } = body;
    if (!ID_RE.test(u || '')) return send(res, 400, { error: 'ID no válido' });
    const user = await db.getUser(u); const s = user?.state; if (!s?.profile) return send(res, 404, { error: 'Sin datos' });
    E.setWhoop(user.whoop); const n = E.logicalNow(E.localNow(s.profile.tz || 'Europe/Madrid'));
    const coachCtx = () => { try { return E.coachContext(s, n, { whoop: user.whoop }); } catch { return ''; } };
    const call = async (payload) => {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: process.env.AI_MODEL_COACH || 'claude-sonnet-5-5', max_tokens: 900, ...payload }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || `IA ${r.status}`); return j;
    };
    if (mode === 'goal') {
      const keys = Object.entries(E.WHOOP_METRICS).map(([k, m]) => `${k} (${m.name}, ${m.unit}${m.manual ? ', manual' : ''}${m.dir === 'down' ? ', menos es mejor' : ''})`).join('; ');
      const j = await call({ max_tokens: 900, messages: [{ role: 'user', content: `Convierte este objetivo en un objetivo compuesto de LifeOS. Usa SOLO estas métricas: ${keys}. Para cada una elige el umbral objetivo (el valor mínimo del rango «máximo beneficio»; si hay techo superior, ponlo en max). Responde SOLO JSON: {"title":"título corto en español","components":[{"metric":"clave","target":número,"max":número opcional}]}. Texto:\n${String(body.text || stats || '').slice(0, 6000)}` }] });
      const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join(''); const m = txt.match(/\{[\s\S]*\}/);
      return m ? send(res, 200, JSON.parse(m[0])) : send(res, 502, { error: 'Respuesta no válida' });
    }
    if (mode === 'review') {
      const d0 = body.draft || {}; const ctx = coachCtx();
      const j = await call({ max_tokens: 700, messages: [{ role: 'user', content: `Eres el coach de LifeOS (tono ${TONE[s.profile.tone] || TONE.exigente}). Con estos datos escribe la revisión del domingo en español: 1 frase de balance y 3–5 ajustes concretos para la semana que viene (formato: una línea por punto, empezando por «· »). Basado SOLO en los datos, sin inventar. Céntrate en el control: patrones de excusas, días flojos y qué recortar o mover.\n\nBorrador de reglas:\n${(d0.lines || []).map(l => '- ' + l.t).join('\n')}\n\nContexto:\n${ctx}` }] });
      return send(res, 200, { text: (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim() });
    }
    if (mode === 'wrapped') {
      const j = await call({ max_tokens: 120, messages: [{ role: 'user', content: `Escribe UNA frase (máx. 18 palabras, en español, segunda persona, tono ${TONE[s.profile.tone] || TONE.exigente}) que resuma este periodo de LifeOS. Sin emojis, sin comillas. Datos: ${JSON.stringify(stats).slice(0, 3000)}` }] });
      return send(res, 200, { text: (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim() });
    }
    const system = `Eres el coach de LifeOS de ${s.profile.name || 'el usuario'}. Hablas en español, tono ${TONE[s.profile.tone] || TONE.exigente}. Respuestas breves (máx. 120 palabras), concretas y basadas solo en el contexto. Si propones cambios en el plan, usa las herramientas: el usuario los verá y decidirá si aplicarlos. No inventes datos que no estén en el contexto. No des consejo médico ni financiero personalizado.\n\nCONTEXTO ACTUAL\n${E.coachContext(s, n, { whoop: user.whoop })}`;
    const msgs = messages.slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 2000) })).filter(m => m.content);
    if (!msgs.length || msgs[0].role !== 'user') return send(res, 400, { error: 'Sin mensaje' });
    const j = await call({ system, tools: TOOLS, messages: msgs });
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    const actions = (j.content || []).filter(c => c.type === 'tool_use').map(c => ({ name: c.name, input: c.input }));
    send(res, 200, { text, actions });
  } catch (e) { send(res, 500, { error: e.message }); }
}
