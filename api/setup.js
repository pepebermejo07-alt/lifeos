// Página de ayuda para la instalación: comprueba la configuración y genera las claves que faltan.
import webpush from 'web-push';
import crypto from 'node:crypto';
import { db, hasDB, send, query, origin } from './_lib.js';

export default async function handler(req, res) {
  const env = process.env; const o = origin(req); const key = query(req).key;
  const ok = (b) => b ? '<b style="color:#30D158">✓</b>' : '<b style="color:#FF453A">✗</b>';
  let dbOk = false, dbErr = '';
  if (hasDB) { try { await db.listUsers(); dbOk = true; } catch (e) { dbErr = e.message; } }
  const vapid = env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY;
  const gen = vapid ? null : webpush.generateVAPIDKeys();
  const secret = crypto.randomBytes(18).toString('hex');
  const showSql = env.CRON_SECRET && key === env.CRON_SECRET;
  const css = 'body{font:16px -apple-system,system-ui,sans-serif;background:#000;color:#fff;max-width:720px;margin:0 auto;padding:28px 18px}code,pre{background:#1c1c1e;border-radius:8px;padding:2px 6px;font-size:13px;word-break:break-all}pre{padding:12px;white-space:pre-wrap}li{margin:8px 0}h1{letter-spacing:-.02em}.m{color:#8e8e93}';
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LifeOS · Configuración</title><style>${css}</style>
  <h1>LifeOS · Configuración</h1>
  <ul>
   <li>${ok(hasDB)} SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ${hasDB && !dbOk ? `<br><span class="m">No conecta: ${dbErr.replace(/</g, '&lt;')}. ¿Ejecutaste supabase/schema.sql?</span>` : ''}</li>
   <li>${ok(dbOk)} Tablas de la base de datos</li>
   <li>${ok(vapid)} VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY (notificaciones)</li>
   <li>${ok(env.CRON_SECRET)} CRON_SECRET</li>
   <li>${ok(env.WHOOP_CLIENT_ID && env.WHOOP_CLIENT_SECRET)} WHOOP_CLIENT_ID y WHOOP_CLIENT_SECRET <span class="m">(opcional)</span></li>
   <li>${ok(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET)} STRAVA_CLIENT_ID y STRAVA_CLIENT_SECRET <span class="m">(opcional)</span></li>
   <li>${ok(env.EB_APP_ID && env.EB_PRIVATE_KEY)} EB_APP_ID y EB_PRIVATE_KEY <span class="m">(opcional: banco vía Enable Banking)</span></li>
   <li>${ok(env.ANTHROPIC_API_KEY)} ANTHROPIC_API_KEY <span class="m">(opcional: estimar comidas desde la foto)</span></li>
  </ul>
  ${gen ? `<h2>Claves nuevas para copiar en Vercel</h2><p class="m">Generadas ahora mismo solo para ti. Cópialas en Vercel → Settings → Environment Variables y vuelve a desplegar.</p>
   <pre>VAPID_PUBLIC_KEY=${gen.publicKey}\nVAPID_PRIVATE_KEY=${gen.privateKey}${env.CRON_SECRET ? '' : `\nCRON_SECRET=${secret}`}</pre>` : ''}
  <h2>URL de Whoop</h2><p>Redirect URL para registrar en developer.whoop.com:<br><code>${o}/api/whoop/callback</code></p>
  <h2>Reloj de cada minuto</h2>
  ${showSql ? `<p>Pega esto en Supabase → SQL Editor y pulsa Run:</p><pre>select cron.schedule('lifeos-tick', '* * * * *', $$ select net.http_get('${o}/api/tick?key=${env.CRON_SECRET}') $$);</pre>
   <p class="m">Prueba manual: <a style="color:#0A84FF" href="${o}/api/tick?key=${env.CRON_SECRET}">${o}/api/tick?key=…</a></p>`
    : `<p class="m">Cuando tengas CRON_SECRET puesto, abre <code>${o}/api/setup?key=TU_CRON_SECRET</code> para ver el código exacto.</p>`}
  <p><a style="color:#0A84FF" href="/">Abrir LifeOS →</a></p>`;
  send(res, 200, html, 'text/html; charset=utf-8');
}
