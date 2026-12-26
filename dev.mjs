// Servidor local para probar: node dev.mjs → http://localhost:3000 (guarda datos en /tmp)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  for (const r of JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'))).rewrites || []) { // como Vercel
    const names = []; const re = new RegExp('^' + r.source.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$'); const m = u.pathname.match(re);
    if (m) { let d = r.destination; names.forEach((n, i) => { d = d.replace(':' + n, m[i + 1]); }); const du = new URL(d, 'http://x'); for (const [k, v] of u.searchParams) du.searchParams.set(k, v); u.pathname = du.pathname; u.search = du.search; break; }
  }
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
}).listen(process.env.PORT || 3000, () => console.log('LifeOS 27 en http://localhost:' + (process.env.PORT || 3000)));
