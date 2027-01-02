"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
const db_1 = require("../lib/db");
const demo = __importStar(require("../lib/demo"));
// The error sink. The monitoring row asks how many errors this service saw in the last 24 hours, and
// that number has to come from somewhere the service itself writes. The table is created on first
// use, so it exists in a database that was provisioned before the sink did.
let _errorsTableReady = false;
async function ensureErrorTable() {
    if (_errorsTableReady)
        return;
    await (0, db_1.query)(`CREATE TABLE IF NOT EXISTS error_events (
    id bigserial PRIMARY KEY,
    ts timestamptz NOT NULL DEFAULT now(),
    kind text,
    message text,
    url text,
    request_id text
  )`);
    await (0, db_1.query)('CREATE INDEX IF NOT EXISTS error_events_ts_idx ON error_events (ts DESC)');
    _errorsTableReady = true;
}
async function recordError(kind, message, url, rid) {
    try {
        await ensureErrorTable();
        await (0, db_1.query)('INSERT INTO error_events (kind, message, url, request_id) VALUES ($1,$2,$3,$4)', [kind, String(message || '').slice(0, 500), String(url || '').slice(0, 300), rid || null]);
    }
    catch (e) { /* the sink never breaks the answer it describes */ }
}
const pricing_1 = require("../lib/pricing");
const status_1 = require("../lib/status");
const H = __importStar(require("../lib/hardening"));
const O = __importStar(require("../lib/observability"));
const A = __importStar(require("../lib/auth"));
const dash = __importStar(require("../dashboard"));
const track_page_1 = require("../track-page");
// Values the health and status answers report, so a run can be tied to a commit.
const APP_NAME = 'zaafaran';
const APP_VERSION = process.env.APP_VERSION || '1.2.0';
const STARTED_AT = Date.now();
// The staging project's framework preset serves no static files, so the function answers the page
// and its two assets itself. Without this the site root is a 404 while the API looks healthy.
const STATIC = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/index.html': ['index.html', 'text/html; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
    '/ui.js': ['ui.js', 'application/javascript; charset=utf-8'],
    '/lang.js': ['lang.js', 'application/javascript; charset=utf-8'],
    '/favicon.ico': ['favicon.ico', 'image/x-icon'],
    // the walkthrough recording that already sits in the repo: a finished asset that was doing nothing
    '/demo/video': ['docs/walkthrough-video.mp4', 'video/mp4'],
};
const staticCache = {};
function serveStatic(pathname, res) {
    const entry = STATIC[pathname];
    if (!entry)
        return false;
    const [file, type] = entry;
    let body;
    try {
        if (!staticCache[file]) {
            staticCache[file] = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file));
        }
        body = staticCache[file];
    }
    catch (e) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('static file missing: ' + file);
        return true;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(body);
    return true;
}
function json(res, status, body, extra) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (extra)
        for (const [k, v] of Object.entries(extra))
            res.setHeader(k, v);
    res.end(JSON.stringify(body));
}
// The menu and the delivery settings barely change, so a returning visit revalidates
// them instead of downloading them again.
const CACHEABLE = 'public, max-age=60, stale-while-revalidate=300';
function cachedJson(req, res, payload) {
    const body = JSON.stringify(payload);
    const tag = H.etag(body);
    const inm = String((req && req.headers && (req.headers['if-none-match'] || req.headers['If-None-Match'])) || '');
    if (inm && inm.split(',').map((x) => x.trim()).includes(tag)) {
        res.statusCode = 304;
        res.setHeader('ETag', tag);
        res.setHeader('Cache-Control', CACHEABLE);
        res.end();
        return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('ETag', tag);
    res.setHeader('Cache-Control', CACHEABLE);
    res.end(body);
}
function fail(res, status, message) { json(res, status, { error: message }); }
async function readBody(req) {
    if (req.body && typeof req.body === 'object')
        return req.body;
    const type = String((req.headers && (req.headers['content-type'] || req.headers['Content-Type'])) || '');
    if (!/^application\/json\b/i.test(type))
        throw Object.assign(new Error('لازم الطلب يتبعت JSON'), { status: 415 });
    const raw = await H.readBodyLimited(req, H.MAX_BODY_BYTES);
    if (!raw)
        return {};
    try {
        return JSON.parse(raw);
    }
    catch (e) {
        throw Object.assign(new Error('JSON غير صحيح'), { status: 400 });
    }
}
function parts(req) {
    const u = new URL(req.url, 'http://localhost');
    const clean = u.pathname.replace(/^\/api\/?/, '').replace(/^index\.js\/?/, '');
    return { path: clean.split('/').filter(Boolean), q: u.searchParams };
}
const TODAY = "created_at >= (date_trunc('day', now() AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'Africa/Cairo')";
async function getMenu() {
    const { rows } = await (0, db_1.query)(`SELECT id, slug, name_ar, name_en, category, price, description, image_url, ingredients, prep_minutes, available
     FROM dishes ORDER BY category, id`);
    return rows.map((r) => ({ ...r, price: Number(r.price) }));
}
const PRICE_MAX = 9999;
const CATEGORIES = ['مشويات', 'أطباق رئيسية', 'فطار', 'ساندوتشات', 'حلويات', 'مشروبات'];
function dishName(v, what) {
    const name = String(v || '').trim();
    if (name.length < 2)
        throw Object.assign(new Error('اكتب ' + what), { status: 400 });
    if (name.length > 80)
        throw Object.assign(new Error(what + ' طويل جدًا'), { status: 400 });
    return name;
}
function dishPrice(v) {
    const price = Math.round(Number(v) * 100) / 100;
    if (!Number.isFinite(price) || price <= 0)
        throw Object.assign(new Error('اكتب سعر أكبر من صفر'), { status: 400 });
    if (price > PRICE_MAX)
        throw Object.assign(new Error('أقصى سعر ' + PRICE_MAX + ' ج.م'), { status: 400 });
    return price;
}
// The owner adds a dish from a screen, without touching code: the row is the menu.
async function createDish(body) {
    const name_ar = dishName(body.name_ar, 'اسم الصنف بالعربي');
    const name_en = String(body.name_en || name_ar).trim().slice(0, 80) || name_ar;
    const category = String(body.category || '').trim() || CATEGORIES[0];
    const price = dishPrice(body.price);
    const prep = Math.min(Math.max(parseInt(String(body.prep_minutes || 15), 10) || 15, 1), 180);
    const slug = 'dish-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    const { rows } = await (0, db_1.query)(`INSERT INTO dishes (slug, name_ar, name_en, category, price, description, image_url, ingredients, prep_minutes, available)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, slug, name_ar, name_en, category, price, description, image_url, ingredients, prep_minutes, available`, [slug, name_ar, name_en, category, price, String(body.description || '') || null,
        String(body.image_url || '') || null, String(body.ingredients || '') || null, prep, body.available === false ? false : true]);
    const dish = rows[0];
    return { ...dish, price: Number(dish.price) };
}
// A price change or a sold-out dish, from the same screen.
async function updateDish(id, body) {
    if (!Number.isInteger(id) || id <= 0)
        throw Object.assign(new Error('صنف غير معروف'), { status: 400 });
    const sets = [];
    const args = [];
    const put = (sql, v) => { args.push(v); sets.push(sql.replace('?', '$' + args.length)); };
    if (body.price !== undefined)
        put('price = ?', dishPrice(body.price));
    if (body.available !== undefined)
        put('available = ?', body.available === true || body.available === 'true');
    if (body.name_ar !== undefined)
        put('name_ar = ?', dishName(body.name_ar, 'اسم الصنف بالعربي'));
    if (body.name_en !== undefined)
        put('name_en = ?', String(body.name_en).trim().slice(0, 80));
    if (body.category !== undefined)
        put('category = ?', String(body.category).trim().slice(0, 40));
    if (body.description !== undefined)
        put('description = ?', String(body.description).slice(0, 400) || null);
    if (body.prep_minutes !== undefined)
        put('prep_minutes = ?', Math.min(Math.max(parseInt(String(body.prep_minutes), 10) || 15, 1), 180));
    if (!sets.length)
        throw Object.assign(new Error('مفيش حاجة تتغير'), { status: 400 });
    args.push(id);
    const { rows } = await (0, db_1.query)(`UPDATE dishes SET ${sets.join(', ')} WHERE id = $${args.length}
     RETURNING id, slug, name_ar, name_en, category, price, description, image_url, ingredients, prep_minutes, available`, args);
    if (!rows.length)
        throw Object.assign(new Error('صنف غير موجود'), { status: 404 });
    const dish = rows[0];
    return { ...dish, price: Number(dish.price) };
}
// ---- the end-of-day report ------------------------------------------------------------------
const DAY = "date_trunc('day', now() AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'Africa/Cairo'";
function zDay(value) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value))
        return value;
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
}
async function zReport(day, demoId = null) {
    const d = zDay(day);
    const { rows } = await (0, db_1.query)(`SELECT COUNT(*)::int AS orders,
            COALESCE(SUM(o.subtotal), 0) AS sales,
            COALESCE(SUM(o.vat), 0) AS vat,
            COALESCE(SUM(o.delivery_fee), 0) AS delivery,
            COALESCE(SUM(o.total), 0) AS gross,
            COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled,
            COUNT(*) FILTER (WHERE o.status = 'delivered')::int AS delivered
       FROM orders o
      WHERE date_trunc('day', o.created_at AT TIME ZONE 'Africa/Cairo') = $1::date
        AND o.status <> 'cancelled'
        AND o.demo_id IS NOT DISTINCT FROM $2`, [d, demoId]);
    const r = rows[0] || {};
    const sales = Math.round(Number(r.sales) * 100) / 100;
    const vat = Math.round(Number(r.vat) * 100) / 100;
    const delivery = Math.round(Number(r.delivery) * 100) / 100;
    const gross = Math.round(Number(r.gross) * 100) / 100;
    const orders = Number(r.orders) || 0;
    const { rows: zones } = await (0, db_1.query)(`SELECT o.zone, COUNT(*)::int AS orders, COALESCE(SUM(o.total), 0) AS gross
       FROM orders o
      WHERE date_trunc('day', o.created_at AT TIME ZONE 'Africa/Cairo') = $1::date
        AND o.status <> 'cancelled'
        AND o.demo_id IS NOT DISTINCT FROM $2
      GROUP BY o.zone ORDER BY SUM(o.total) DESC`, [d, demoId]);
    const { rows: tops } = await (0, db_1.query)(`SELECT i.name_snapshot AS name, SUM(i.qty)::int AS qty, COALESCE(SUM(i.line_total), 0) AS revenue
       FROM orders o JOIN order_items i ON i.order_id = o.id
      WHERE date_trunc('day', o.created_at AT TIME ZONE 'Africa/Cairo') = $1::date
        AND o.status <> 'cancelled'
        AND o.demo_id IS NOT DISTINCT FROM $2
      GROUP BY i.name_snapshot ORDER BY SUM(i.line_total) DESC LIMIT 5`, [d, demoId]);
    await (0, db_1.query)(`CREATE TABLE IF NOT EXISTS cash_counts (
    day date PRIMARY KEY, counted numeric(12,2) NOT NULL, non_cash numeric(12,2) NOT NULL DEFAULT 0,
    note text, at timestamptz NOT NULL DEFAULT now())`);
    const { rows: cash } = await (0, db_1.query)('SELECT day::text AS day, counted, non_cash, note, at FROM cash_counts WHERE day = $1::date AND demo_id IS NOT DISTINCT FROM $2', [d, demoId]);
    let cashBlock = null;
    if (cash.length) {
        const counted = Math.round(Number(cash[0].counted) * 100) / 100;
        const nonCash = Math.round(Number(cash[0].non_cash) * 100) / 100;
        const expected = Math.round((gross - nonCash) * 100) / 100;
        cashBlock = {
            counted, non_cash: nonCash, expected_cash: expected,
            difference: Math.round((counted - expected) * 100) / 100,
            note: cash[0].note, at: cash[0].at,
        };
    }
    return {
        day: d,
        sales: {
            orders, sales, vat, delivery, gross,
            average: orders ? Math.round((gross / orders) * 100) / 100 : 0,
            cancelled: Number(r.cancelled) || 0, delivered: Number(r.delivered) || 0,
        },
        by_zone: zones.map((z) => ({ zone: z.zone, orders: Number(z.orders), gross: Math.round(Number(z.gross) * 100) / 100 })),
        top: tops.map((t) => ({ name: t.name, qty: Number(t.qty), revenue: Math.round(Number(t.revenue) * 100) / 100 })),
        cash: cashBlock,
    };
}
async function saveCashCount(day, body, demoId = null) {
    const d = zDay(day);
    const counted = Math.round(Number(body.counted) * 100) / 100;
    const nonCash = Math.round(Number(body.non_cash || 0) * 100) / 100;
    if (!Number.isFinite(counted) || counted < 0)
        throw Object.assign(new Error('اكتب المبلغ الموجود في الدرج'), { status: 400 });
    if (!Number.isFinite(nonCash) || nonCash < 0)
        throw Object.assign(new Error('اكتب مبلغ الفيزا والطلبات الأونلاين'), { status: 400 });
    // A demo drawer is never persisted: the next visitor starts from the same seed.
    if (demoId)
        return { day: d, counted, non_cash: nonCash };
    await (0, db_1.query)(`CREATE TABLE IF NOT EXISTS cash_counts (
    day date PRIMARY KEY, counted numeric(12,2) NOT NULL, non_cash numeric(12,2) NOT NULL DEFAULT 0,
    note text, at timestamptz NOT NULL DEFAULT now())`);
    await (0, db_1.query)(`INSERT INTO cash_counts (day, counted, non_cash, note, at) VALUES ($1::date, $2, $3, $4, now())
     ON CONFLICT (day) DO UPDATE SET counted = EXCLUDED.counted, non_cash = EXCLUDED.non_cash,
       note = EXCLUDED.note, at = now()`, [d, counted, nonCash, String(body.note || '') || null]);
    return { day: d, counted, non_cash: nonCash };
}
async function createOrder(body, demoId = null) {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length)
        throw Object.assign(new Error('السلة فاضية'), { status: 400 });
    const zone = String(body.zone || '');
    const name = String(body.customer_name || '').trim();
    const phone = String(body.phone || '').replace(/\s+/g, '');
    const address = String(body.address || '').trim();
    if (name.length < 2)
        throw Object.assign(new Error('اكتب اسم صاحب الطلب'), { status: 400 });
    if (!/^01\d{9}$/.test(phone))
        throw Object.assign(new Error('رقم موبايل مصري غير صحيح (11 رقم يبدأ ب 01)'), { status: 400 });
    if (zone !== 'pickup' && address.length < 5)
        throw Object.assign(new Error('اكتب عنوان التوصيل'), { status: 400 });
    const ids = [...new Set(items.map(i => parseInt(i.dish_id, 10)).filter(Boolean))];
    const { rows: dishes } = await (0, db_1.query)('SELECT id, name_ar, price, available FROM dishes WHERE id = ANY($1::int[])', [ids]);
    const byId = new Map(dishes.map((d) => [d.id, d]));
    const lines = [];
    for (const it of items) {
        const d = byId.get(parseInt(it.dish_id, 10));
        if (!d)
            throw Object.assign(new Error('طبق غير موجود في المنيو'), { status: 400 });
        if (!d.available)
            throw Object.assign(new Error(d.name_ar + ' غير متوفر حالياً'), { status: 400 });
        const qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
        lines.push({ dish_id: d.id, name: d.name_ar, unit_price: Number(d.price), qty });
    }
    let totals;
    try {
        totals = (0, pricing_1.computeTotals)(lines, zone);
    }
    catch (e) {
        throw Object.assign(new Error(e.message), { status: 400 });
    }
    const client = await (0, db_1.getPool)().connect();
    try {
        await client.query('BEGIN');
        const { rows: [order] } = await client.query(`INSERT INTO orders (public_id, customer_name, phone, address, zone, subtotal, vat, delivery_fee, total, status, demo_id)
       VALUES ('ZF-' || to_char(now() AT TIME ZONE 'Africa/Cairo', 'YYMMDD') || '-' || lpad(nextval('orders_seq')::text, 4, '0'),
               $1, $2, $3, $4, $5, $6, $7, $8, 'new', $9) RETURNING *`, [name, phone, address, zone, totals.subtotal, totals.vat, totals.delivery_fee, totals.total, demoId]);
        for (const l of lines) {
            await client.query(`INSERT INTO order_items (order_id, dish_id, name_snapshot, unit_price, qty, line_total)
         VALUES ($1, $2, $3, $4, $5, $6)`, [order.id, l.dish_id, l.name, l.unit_price, l.qty, Math.round(l.unit_price * l.qty * 100) / 100]);
        }
        await client.query('COMMIT');
        return order;
    }
    catch (e) {
        await client.query('ROLLBACK');
        throw e;
    }
    finally {
        client.release();
    }
}
async function orderDetail(publicId, demoId = null) {
    const { rows } = await (0, db_1.query)('SELECT * FROM orders WHERE public_id = $1 AND demo_id IS NOT DISTINCT FROM $2', [publicId, demoId]);
    if (!rows.length)
        return null;
    const order = rows[0];
    const { rows: items } = await (0, db_1.query)('SELECT name_snapshot, unit_price, qty, line_total FROM order_items WHERE order_id = $1 ORDER BY id', [order.id]);
    return { ...order, items: items };
}
async function kitchenBoard(demoId = null) {
    const { rows } = await (0, db_1.query)(`SELECT o.*, COALESCE(json_agg(json_build_object('name', i.name_snapshot, 'qty', i.qty) ORDER BY i.id)
              FILTER (WHERE i.id IS NOT NULL), '[]') AS items
     FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
     WHERE o.status IN ('new','preparing','ready')
       AND o.demo_id IS NOT DISTINCT FROM $1
     GROUP BY o.id ORDER BY o.created_at ASC LIMIT 40`, [demoId]);
    return rows;
}
async function stats(demoId = null) {
    // Four independent reads go out together instead of one after another.
    const [totalsQ, topQ, weekQ, liveQ] = await Promise.all([
        (0, db_1.query)(`SELECT COUNT(*)::int AS orders,
              COALESCE(SUM(total), 0)::numeric(12,2) AS revenue,
              COALESCE(AVG(total), 0)::numeric(12,2) AS avg_order,
              COALESCE(SUM(subtotal), 0)::numeric(12,2) AS net_sales,
              COALESCE(SUM(vat), 0)::numeric(12,2) AS vat
       FROM orders WHERE ${TODAY} AND status <> 'cancelled' AND demo_id IS NOT DISTINCT FROM $1`, [demoId]),
        (0, db_1.query)(`SELECT i.name_snapshot AS name, SUM(i.qty)::int AS qty, SUM(i.line_total)::numeric(12,2) AS revenue
       FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE ${TODAY} AND o.status <> 'cancelled' AND o.demo_id IS NOT DISTINCT FROM $1
       GROUP BY 1 ORDER BY qty DESC, revenue DESC LIMIT 5`, [demoId]),
        (0, db_1.query)(`SELECT to_char((created_at AT TIME ZONE 'Africa/Cairo')::date, 'MM-DD') AS day,
              COUNT(*)::int AS orders, COALESCE(SUM(total), 0)::numeric(12,2) AS revenue
       FROM orders
       WHERE created_at >= now() - interval '7 days' AND status <> 'cancelled' AND demo_id IS NOT DISTINCT FROM $1
       GROUP BY 1 ORDER BY 1`, [demoId]),
        (0, db_1.query)(`SELECT COUNT(*) FILTER (WHERE status = 'new')::int AS new_orders,
              COUNT(*) FILTER (WHERE status = 'preparing')::int AS preparing,
              COUNT(*) FILTER (WHERE status = 'ready')::int AS ready,
              COUNT(*) FILTER (WHERE status = 'delivered')::int AS delivered
       FROM orders WHERE ${TODAY} AND demo_id IS NOT DISTINCT FROM $1`, [demoId]),
    ]);
    return { totals: totalsQ.rows[0], top: topQ.rows, week: weekQ.rows, live: liveQ.rows[0], labels: status_1.LABELS };
}
// Ordering is the route an abuser would hammer, so it gets its own tighter budget.
const orderLimiter = new H.WindowLimiter(Number(process.env.ORDER_THROTTLE_LIMIT || 5), Number(process.env.THROTTLE_TTL_MS || 60000));
const writeLimiter = new H.WindowLimiter(Number(process.env.THROTTLE_LIMIT || 12), Number(process.env.THROTTLE_TTL_MS || 60 * 1000));
// Screens that show customer phone numbers or move money-bearing orders.
function isStaffRoute(path, method, q) {
    if (path[0] === 'stats')
        return true;
    // the menu is the owner's: anyone may read it, only a caller with the staff key may change it
    if (path[0] === 'menu' && method !== 'GET' && method !== 'HEAD')
        return true;
    if (path[0] === 'z')
        return true;
    if (path[0] !== 'orders')
        return false;
    if (method === 'GET' && (q.get('scope') || 'active') === 'all')
        return true;
    if (method === 'POST' && path[2] === 'status')
        return true;
    return false;
}
// Every create, update and delete of a business object writes one row here: who, what, which
// record, when, from where, and with which request id. It is read through the staff key only and
// there is no route that edits or deletes a row.
// The log's table has to exist before the first write or read, even on a database that was
// seeded without it; the check runs once per process.
let auditReady = null;
function ensureAudit() {
    if (!auditReady) {
        auditReady = (0, db_1.query)(`CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text NOT NULL,
  ip text,
  request_id text,
  detail jsonb)`).catch((e) => {
            auditReady = null;
            throw e;
        });
    }
    return auditReady;
}
async function audit(actor, action, entity, entityId, req, rid, detail) {
    try {
        await ensureAudit();
        await (0, db_1.query)('INSERT INTO audit_log (actor, action, entity, entity_id, ip, request_id, detail) VALUES ($1,$2,$3,$4,$5,$6,$7)', [actor, action, entity, String(entityId), H.clientKey(req), rid, detail ? JSON.stringify(detail) : null]);
    }
    catch (e) {
        O.log('error', 'audit_write_failed', { requestId: rid, action, entity, error: String(e?.message || e) });
    }
}
// Readiness: the database is checked on every call, so a green dot means the dependency answers.
async function health(res, rid) {
    const checks = {};
    const t = Date.now();
    try {
        await (0, db_1.query)('select 1');
        checks.db = { ok: true, ms: Date.now() - t };
    }
    catch (e) {
        checks.db = { ok: false, ms: Date.now() - t, error: String(e?.message || e).slice(0, 160) };
    }
    const ok = Object.values(checks).every((c) => c.ok);
    return json(res, ok ? 200 : 503, {
        ok, status: ok ? 'ok' : 'degraded', app: APP_NAME, version: APP_VERSION,
        commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'dev',
        uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
        checks, request_id: rid,
    });
}
// The numbers on /status come from status.json, which CI writes from the run's own output.
function ciStatus() {
    try {
        return require('../status.json');
    }
    catch (e) {
        return { generated: false, note: 'written by CI, never by hand' };
    }
}
async function opsStatus(res, rid) {
    const t = Date.now();
    let db = { ok: true, ms: null };
    try {
        await (0, db_1.query)('select 1');
        db = { ok: true, ms: Date.now() - t };
    }
    catch (e) {
        db = { ok: false, ms: Date.now() - t, error: String(e?.message || e).slice(0, 160) };
    }
    // The 24-hour error count, from the table the app writes. Published here so the number can be read
    // by anything that asks, instead of only by the page that renders it.
    let errors24h = null;
    let errors24hNote = null;
    await ensureErrorTable().catch((e) => { errors24hNote = 'the sink table could not be created: ' + String(e?.message || e).slice(0, 140); });
    try {
        const r = await (0, db_1.query)("select count(*)::int as n from error_events where ts > now() - interval '24 hours'");
        errors24h = r.rows[0] ? Number(r.rows[0].n) : null;
    }
    catch (e) {
        errors24h = null;
        // A null with no explanation reads the same as a number nobody checked: say why.
        errors24hNote = 'the count could not be read: ' + String(e?.message || e).slice(0, 140);
    }
    return json(res, 200, {
        ci: ciStatus(),
        live: {
            checkedAt: new Date().toISOString(),
            health: db.ok ? 'ok' : 'degraded',
            dbMs: db.ms,
            uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
            commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'dev',
            region: process.env.VERCEL_REGION || null,
            errors24h: errors24h,
            errors24hNote: errors24hNote,
            request_id: rid,
        },
    });
}
async function handle(req, res) {
    {
        const url0 = new URL(req.url, 'http://localhost');
        if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(url0.pathname, res))
            return;
    }
    const rid = H.requestId(req);
    H.applyHeaders(res, req, rid);
    const { path, q } = parts(req);
    const method = req.method || 'GET';
    if (method === 'OPTIONS')
        return json(res, 204, {});
    // A demo visitor carries their sandbox in a cookie; every read and write below is scoped to it.
    const demoCookie = demo.read(req);
    const demoId = demoCookie && (await demo.alive(demoCookie)) ? demoCookie : null;
    // The sandbox column has to exist before the first real read, not only when a demo starts.
    if (!demoId) {
        try {
            await demo.ready();
        }
        catch { /* no database yet: nothing to scope */ }
    }
    try {
        if (!path.length)
            return json(res, 200, { ok: true, app: APP_NAME, version: APP_VERSION, request_id: rid });
        if (path[0] === 'health')
            return health(res, rid);
        // The dashboard: its own page and its own figures, both from the orders tables.
        if (path[0] === 'dashboard' && method === 'GET') {
            for (const [k, v] of Object.entries(dash.PAGE_HEADERS))
                res.setHeader(k, v);
            return res.end(dash.SHELL);
        }
        if (path[0] === 'dashboard.css' && method === 'GET') {
            res.setHeader('content-type', 'text/css; charset=utf-8');
            res.setHeader('content-security-policy', "default-src 'none'");
            return res.end(dash.CSS);
        }
        if (path[0] === 'dashboard.js' && method === 'GET') {
            res.setHeader('content-type', 'text/javascript; charset=utf-8');
            res.setHeader('content-security-policy', "default-src 'none'");
            return res.end(dash.JS);
        }
        if (path[0] === 'dash' && method === 'GET') {
            const f = {
                frm: q.get('frm') || '', to: q.get('to') || '', zone: q.get('zone') || '',
                status: q.get('status') || '', dish: q.get('dish') || '', day: q.get('day') || '',
            };
            const which = path[1] || 'meta';
            if (which === 'meta')
                return json(res, 200, await dash.meta());
            if (which === 'summary')
                return json(res, 200, await dash.summary(f));
            if (which === 'trend')
                return json(res, 200, await dash.trend(f));
            if (which === 'children') {
                const by = String(q.get('by') || 'zone');
                const limit = Math.min(Math.max(Number(q.get('limit')) || 8, 1), 60);
                return json(res, 200, await dash.children(by, f, limit));
            }
            return fail(res, 404, 'unknown dashboard route');
        }
        if (path[0] === 'ops')
            return opsStatus(res, rid);
        if (method === 'POST') {
            const gate = writeLimiter.check(H.clientKey(req));
            if (!gate.ok) {
                res.setHeader('Retry-After', String(gate.retryAfter));
                return fail(res, 429, 'عدد المحاولات كبير، استنى ' + gate.retryAfter + ' ثانية وجرب تاني');
            }
        }
        if (isStaffRoute(path, method, q) && !H.isStaff(req, q) && !demoId) {
            return fail(res, 401, 'محتاج مفتاح المطبخ (X-Staff-Key)');
        }
        if (path[0] === 'audit' && method === 'GET') {
            // fail closed: with no staff key configured isStaff says yes to everyone, which is fine for
            // the kitchen board and not fine for the audit log
            if (!H.staffKey() || !H.isStaff(req, q))
                return fail(res, 401, 'سجل التدقيق للمسؤولين بس (X-Staff-Key)');
            await ensureAudit();
            const { rows } = await (0, db_1.query)('SELECT at, actor, action, entity, entity_id, ip, request_id, detail FROM audit_log ORDER BY at DESC LIMIT 50');
            return json(res, 200, { entries: rows });
        }
        if (path[0] === 'config')
            return cachedJson(req, res, { zones: pricing_1.ZONES, vat_rate: pricing_1.VAT_RATE, free_delivery_min: pricing_1.FREE_DELIVERY_MIN, min_order: pricing_1.MIN_ORDER, labels: status_1.LABELS });
        if (path[0] === 'limits' && method === 'GET') {
            // The limits the app enforces, read from the database the seed fills. The configuration is
            // the fallback for a database that has not been seeded yet, and the answer says which it is.
            let rows = [];
            try {
                ({ rows } = await (0, db_1.query)('SELECT key, value, note_ar, note_en FROM company_limits ORDER BY key'));
            }
            catch (e) {
                rows = [];
            }
            if (rows.length)
                return cachedJson(req, res, { source: 'database', limits: rows });
            return cachedJson(req, res, {
                source: 'configuration',
                limits: [
                    { key: 'min_order', value: pricing_1.MIN_ORDER, note_en: 'minimum order value before delivery' },
                    { key: 'free_delivery_min', value: pricing_1.FREE_DELIVERY_MIN, note_en: 'order value that makes delivery free' },
                    { key: 'vat_rate', value: pricing_1.VAT_RATE, note_en: 'VAT rate' }
                ]
            });
        }
        if (path[0] === 'z') {
            // The end-of-day Z report: the day's takings from the same rows the dashboard reads, plus
            // the cash the owner counted against what the day says should be in the drawer.
            if (method === 'GET')
                return json(res, 200, await zReport(String(q.get('day') || ''), demoId));
            if (method === 'POST') {
                const body = await readBody(req);
                const saved = await saveCashCount(String(body.day || ''), body, demoId);
                await audit('staff', 'create', 'cash_count', saved.day, req, rid, { counted: saved.counted, non_cash: saved.non_cash });
                return json(res, 200, await zReport(saved.day, demoId));
            }
        }
        if (path[0] === 'track' && method === 'GET' && path.length === 2) {
            res.setHeader('content-type', 'text/html; charset=utf-8');
            res.setHeader('content-security-policy', "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
            return res.end(track_page_1.TRACK_HTML);
        }
        if (path[0] === 'track.js' && method === 'GET') {
            res.setHeader('content-type', 'text/javascript; charset=utf-8');
            res.setHeader('content-security-policy', "default-src 'none'");
            return res.end(track_page_1.TRACK_JS);
        }
        if (path[0] === 'track' && method === 'GET' && path.length === 1) {
            // The link the customer shares carries a signed token, never a bare order id: knowing the
            // number of somebody else's order must not open it.
            const token = String(q.get('t') || '');
            const claim = A.verify(token);
            if (!claim || claim.kind !== 'order' || !claim.id)
                return fail(res, 401, 'رابط التتبع غير صالح');
            const order = await orderDetail(String(claim.id));
            if (!order)
                return fail(res, 404, 'الطلب غير موجود');
            // what a customer may see about their own order, and nothing else
            return json(res, 200, { order: {
                    public_id: order.public_id, status: order.status, zone: order.zone,
                    total: order.total, vat: order.vat, delivery_fee: order.delivery_fee,
                    created_at: order.created_at, items: order.items,
                } });
        }
        if (path[0] === 'menu' && method === 'GET')
            return cachedJson(req, res, { dishes: await getMenu() });
        if (path[0] === 'menu' && path.length === 1 && method === 'POST') {
            const dish = await createDish(await readBody(req));
            await audit('staff', 'create', 'dish', String(dish.id), req, rid, { name: dish.name_ar, price: dish.price });
            return json(res, 201, { dish });
        }
        if (path[0] === 'menu' && path.length === 2 && (method === 'PATCH' || method === 'PUT')) {
            const dish = await updateDish(Number(path[1]), await readBody(req));
            await audit('staff', 'update', 'dish', String(path[1]), req, rid, { price: dish.price, available: dish.available });
            return json(res, 200, { dish });
        }
        // The visitor entry: /try starts a demo session and lands on the menu, so a link can be shared.
        if (path[0] === 'try' && (method === 'GET' || method === 'HEAD')) {
            await demo.sweep();
            const id = await demo.create();
            demo.setCookie(res, id);
            res.statusCode = 302;
            res.setHeader('location', '/');
            return res.end();
        }
        if (path[0] === 'demo') {
            if (method === 'GET')
                return json(res, 200, { active: Boolean(demoId), expires_in_minutes: demo.TTL_MINUTES, max_orders: demo.MAX_ORDERS });
            if (method === 'POST' && path.length === 1) {
                await demo.sweep();
                const id = await demo.create();
                demo.setCookie(res, id);
                return json(res, 201, { demo: id, expires_in_minutes: demo.TTL_MINUTES, orders: demo.MAX_ORDERS });
            }
            if (method === 'POST' && path[1] === 'reset') {
                if (!demoId)
                    return fail(res, 401, 'ابدأ جلسة تجربة الأول');
                await demo.reset(demoId);
                return json(res, 200, { reset: true });
            }
            if (method === 'POST' && path[1] === 'exit') {
                if (demoId)
                    await demo.reset(demoId);
                demo.setCookie(res, null);
                return json(res, 200, { left: true });
            }
            return fail(res, 404, 'مسار تجربة غير معروف');
        }
        if (path[0] === 'stats' && method === 'GET')
            return json(res, 200, H.pickSection(await stats(demoId), q.get('section')));
        if (path[0] === 'orders') {
            if (method === 'GET' && path.length === 1) {
                const scope = q.get('scope') || 'active';
                if (scope === 'active')
                    return json(res, 200, { orders: await kitchenBoard(demoId) });
                const { rows } = await (0, db_1.query)(`SELECT * FROM orders WHERE ${TODAY} AND demo_id IS NOT DISTINCT FROM $1 ORDER BY created_at DESC LIMIT 60`, [demoId]);
                return json(res, 200, { orders: rows });
            }
            if (method === 'POST' && path.length === 1) {
                const orderGate = orderLimiter.check('order:' + H.clientKey(req));
                if (!orderGate.ok) {
                    res.setHeader('Retry-After', String(orderGate.retryAfter));
                    return fail(res, 429, 'عدد الطلبات كبير، استنى ' + orderGate.retryAfter + ' ثانية وجرب تاني');
                }
                const body = await readBody(req);
                if (demoId && !(await demo.countOrder(demoId))) {
                    return fail(res, 429, 'خلصت الطلبات المسموحة في جلسة التجربة، اضغط إعادة وابدأ من جديد');
                }
                const order = await createOrder(body, demoId);
                const detail = await orderDetail(order.public_id, demoId);
                await audit('customer', 'create', 'order', order.public_id, req, rid, { total: order.total, zone: order.zone });
                // The token is how the customer finds this order again; the public id alone is not access.
                const token = A.sign({ kind: 'order', id: order.public_id });
                return json(res, 201, { order: detail, token });
            }
            if (method === 'GET' && path.length === 2) {
                const detail = await orderDetail(path[1], demoId);
                if (!detail)
                    return fail(res, 404, 'مفيش طلب بالرقم ده');
                const token = String(req.headers['x-order-token'] || q.get('token') || '');
                if (!A.owns(token, 'order', path[1]) && !H.isStaff(req, q) && !demoId) {
                    return fail(res, 403, 'الطلب ده مش بتاعك');
                }
                return json(res, 200, { order: detail });
            }
            if (method === 'POST' && path.length === 3 && path[2] === 'status') {
                const body = await readBody(req);
                const to = String(body.to || '');
                const { rows } = await (0, db_1.query)('SELECT * FROM orders WHERE public_id = $1 AND demo_id IS NOT DISTINCT FROM $2', [path[1], demoId]);
                if (!rows.length)
                    return fail(res, 404, 'مفيش طلب بالرقم ده');
                const from = rows[0].status;
                if (!(0, status_1.canTransition)(from, to)) {
                    return fail(res, 409, `مش مسموح ننقل الطلب من "${status_1.LABELS[from]}" إلى "${status_1.LABELS[to] || to}". المسموح: ${(0, status_1.nextStates)(from).map((s) => status_1.LABELS[s]).join(' أو ') || 'لا شيء'}`);
                }
                const { rows: [updated] } = await (0, db_1.query)('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2 RETURNING *', [to, rows[0].id]);
                await audit('staff', 'update', 'order', path[1], req, rid, { from, to });
                return json(res, 200, { order: updated });
            }
        }
        return fail(res, 404, 'المسار غير موجود');
    }
    catch (e) {
        const status = e.status || 500;
        if (status === 500) {
            console.error('[' + rid + '] ' + method + ' ' + (req.url || '') + ' ' + (e?.stack || e));
            await recordError('server', String(e?.message || e), req.url || '', rid);
            return fail(res, 500, 'حصل خطأ في السيرفر، جرب تاني (رقم الطلب: ' + rid + ')');
        }
        return fail(res, status, e.message);
    }
}
;
// One place that opens and closes every request: the access log line carries the same
// request id the response returns, so a slow call and a user's error report join up.
async function handler(req, res) {
    const startedAt = process.hrtime.bigint();
    const rid = H.requestId(req);
    if (!req.headers['x-request-id'])
        req.headers['x-request-id'] = rid;
    if (typeof res.on === 'function')
        res.on('finish', () => O.accessLog(req, res, rid, startedAt));
    return handle(req, res);
}
module.exports = handler;
