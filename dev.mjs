// Servidor local para probar: node dev.mjs → http://localhost:3000 (guarda datos en /tmp)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    let file = path.join(root, u.pathname.replace(/\/$/, '') + '.js');
    req.query = Object.fromEntries(u.searchParams);
    if (!fs.existsSync(file)) { const parent = path.dirname(file) + '.js'; if (!fs.existsSync(parent)) { res.statusCode = 404; return res.end('no'); } req.query.action = path.basename(file, '.js'); file = parent; }
    const mod = await import(file + '?t=' + Date.now());
    return mod.default(req, res);
  }
  let f = path.join(root, 'public', u.pathname === '/' ? 'index.html' : u.pathname);
  if (!fs.existsSync(f)) f = path.join(root, 'public', 'index.html');
  res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('Life OS 27 en http://localhost:' + (process.env.PORT || 3000)));
