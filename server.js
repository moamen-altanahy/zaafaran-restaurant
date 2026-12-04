// Local dev server: serves public/ and routes /api/* through the same handler Vercel uses.
const http = require('http');
const fs = require('fs');
const path = require('path');
const handler = require('./api/[...path].js');
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return handler(req, res);
  let file = req.url.split('?')[0];
  if (file === '/' || file === '') file = '/index.html';
  const p = path.join(PUB, file.replace(/\.\./g, ''));
  fs.readFile(p, (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(p)] || 'application/octet-stream');
    res.end(buf);
  });
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
