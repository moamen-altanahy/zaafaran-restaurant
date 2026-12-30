"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// Local dev server: serves the static files and routes /api/* exactly like the deployed functions.
const node_http_1 = __importDefault(require("node:http"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const apiFor = (name) => require(node_path_1.default.join(__dirname, 'api', name + '.js'));
const KNOWN = { menu: 'menu', config: 'config', stats: 'stats', orders: 'orders', order: 'order', status: 'status' };
node_http_1.default.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://localhost');
    // /status and /demo are pages the function renders; on Vercel vercel.json rewrites them here,
    // and on a plain Node host (Render) this server has to do the same mapping itself.
    if (/^\/track\/[^/]+$/.test(u.pathname.replace(/\/$/, '')))
        return apiFor('index')(req, res);
    const PAGE = { '/status': 'status-page', '/demo': 'demo-page', '/dashboard': 'index', '/track.js': 'index', '/dashboard.css': 'index', '/dashboard.js': 'index' }[u.pathname.replace(/\/$/, '')];
    if (PAGE)
        return apiFor(PAGE)(req, res);
    if (u.pathname.startsWith('/api/')) {
        req.query = Object.fromEntries(u.searchParams.entries());
        const rest = u.pathname.replace(/^\/api\/?/, '');
        const name = rest.split('/')[0];
        // A single named entry point (/api/menu) keeps its own module; anything deeper
        // (/api/menu/12) is a route the one handler owns, so it must reach it with its id intact.
        return apiFor(rest.includes('/') ? 'index' : KNOWN[name] || 'index')(req, res);
    }
    const file = u.pathname === '/' ? '/index.html' : u.pathname;
    const p = node_path_1.default.join(__dirname, file.replace(/\.\./g, ''));
    node_fs_1.default.readFile(p, (err, buf) => {
        if (err) {
            res.statusCode = 404;
            return res.end('not found');
        }
        res.setHeader('Content-Type', TYPES[node_path_1.default.extname(p)] || 'application/octet-stream');
        res.end(buf);
    });
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
