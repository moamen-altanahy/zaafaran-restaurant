"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_ORDERS = exports.TTL_MINUTES = exports.COOKIE = void 0;
exports.read = read;
exports.setCookie = setCookie;
exports.ready = ready;
exports.sweep = sweep;
exports.alive = alive;
exports.seed = seed;
exports.create = create;
exports.reset = reset;
exports.countOrder = countOrder;
// Demo sessions: a visitor gets their own sandbox inside the real app.
//
// The rule is one column. Every order row carries a demo_id; real orders leave it NULL.
// A visitor's screens read `demo_id IS NOT DISTINCT FROM $n`, so the same queries serve a
// real customer (null) and a demo visitor (their id) without a second set of tables, and a
// demo row can never appear in a real screen or the other way round.
//
// Cheap on purpose: the session is an opaque id in a cookie, the seed is six orders, a
// session expires in two hours, and each session may place a capped number of orders.
const crypto_1 = require("crypto");
const db_1 = require("./db");
exports.COOKIE = 'zfdemo';
exports.TTL_MINUTES = 120;
exports.MAX_ORDERS = 20;
const ID = /^[a-f0-9]{20}$/;
function read(req) {
    const raw = String((req && req.headers && req.headers.cookie) || '');
    for (const part of raw.split(';')) {
        const [k, ...rest] = part.trim().split('=');
        if (k === exports.COOKIE) {
            const v = rest.join('=');
            return ID.test(v) ? v : null;
        }
    }
    return null;
}
function setCookie(res, id) {
    const value = id
        ? `${exports.COOKIE}=${id}; Path=/; Max-Age=${exports.TTL_MINUTES * 60}; SameSite=Lax; HttpOnly`
        : `${exports.COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly`;
    const prev = res.getHeader && res.getHeader('set-cookie');
    const list = prev ? (Array.isArray(prev) ? prev : [prev]) : [];
    res.setHeader('set-cookie', [...list, value]);
}
let schemaReady = false;
async function ready() {
    if (schemaReady)
        return;
    await (0, db_1.query)('ALTER TABLE orders ADD COLUMN IF NOT EXISTS demo_id text');
    await (0, db_1.query)('CREATE INDEX IF NOT EXISTS orders_demo ON orders (demo_id)');
    await (0, db_1.query)(`CREATE TABLE IF NOT EXISTS demo_sessions (
    id text PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    orders_placed int NOT NULL DEFAULT 0)`);
    await (0, db_1.query)(`CREATE TABLE IF NOT EXISTS cash_counts (
    day date PRIMARY KEY, counted numeric(12,2) NOT NULL, non_cash numeric(12,2) NOT NULL DEFAULT 0,
    note text, at timestamptz NOT NULL DEFAULT now())`);
    await (0, db_1.query)('ALTER TABLE cash_counts ADD COLUMN IF NOT EXISTS demo_id text');
    schemaReady = true;
}
/** Removes expired sessions and every order they made. Bounded: it only ever looks at demo rows. */
async function sweep() {
    const { rows } = await (0, db_1.query)('DELETE FROM demo_sessions WHERE expires_at < now() RETURNING id');
    for (const row of rows) {
        try {
            await clear(row.id);
        }
        catch { /* a half-cleared session must not block a new one */ }
    }
}
async function clear(id) {
    await (0, db_1.query)('DELETE FROM orders WHERE demo_id = $1', [id]);
    // The drawer table only exists once a report has run; a missing one is nothing to clear.
    try {
        await (0, db_1.query)('DELETE FROM cash_counts WHERE demo_id = $1', [id]);
    }
    catch { /* no drawer table yet */ }
}
async function alive(id) {
    if (!id)
        return false;
    await ready();
    const { rows } = await (0, db_1.query)('SELECT 1 FROM demo_sessions WHERE id = $1 AND expires_at > now()', [id]);
    return rows.length > 0;
}
/** Six orders across the day's statuses, so the menu, the kitchen board and the Z report all have rows. */
async function seed(id) {
    const { rows: dishes } = await (0, db_1.query)('SELECT id, name_ar, price FROM dishes WHERE available ORDER BY price DESC LIMIT 6');
    if (!dishes.length)
        return 0;
    const people = [
        ['Demo guest', '01000000000', 'new'],
        ['Demo guest', '01000000000', 'preparing'],
        ['Demo guest', '01000000000', 'ready'],
        ['Demo guest', '01000000000', 'delivered'],
        ['Demo guest', '01000000000', 'delivered'],
        ['Demo guest', '01000000000', 'delivered'],
    ];
    const zones = ['nasr', 'downtown', 'pickup'];
    for (let i = 0; i < people.length; i += 1) {
        const dish = dishes[i % dishes.length];
        const qty = (i % 2) + 1;
        const unit = Number(dish.price);
        const subtotal = Math.round(unit * qty * 100) / 100;
        const vat = Math.round(subtotal * 0.14 * 100) / 100;
        const fee = zones[i % zones.length] === 'pickup' ? 0 : 15;
        const total = Math.round((subtotal + vat + fee) * 100) / 100;
        const publicId = `demo-${id.slice(0, 6)}-${i + 1}`;
        const { rows: [order] } = await (0, db_1.query)(`INSERT INTO orders (public_id, customer_name, phone, address, zone, subtotal, vat, delivery_fee, total, status, demo_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`, [publicId, people[i][0], people[i][1], 'Demo address', zones[i % zones.length], subtotal, vat, fee, total, people[i][2], id]);
        await (0, db_1.query)(`INSERT INTO order_items (order_id, dish_id, name_snapshot, unit_price, qty, line_total)
       VALUES ($1,$2,$3,$4,$5,$6)`, [order.id, dish.id, dish.name_ar, unit, qty, subtotal]);
    }
    return people.length;
}
async function create() {
    await ready();
    const id = (0, crypto_1.randomBytes)(10).toString('hex');
    await (0, db_1.query)('INSERT INTO demo_sessions (id, expires_at) VALUES ($1, now() + make_interval(mins => $2::int))', [id, exports.TTL_MINUTES]);
    await seed(id);
    return id;
}
async function reset(id) {
    await ready();
    await clear(id);
    await (0, db_1.query)('UPDATE demo_sessions SET orders_placed = 0, expires_at = now() + make_interval(mins => $2::int) WHERE id = $1', [id, exports.TTL_MINUTES]);
    await seed(id);
}
/** Counts one placed order against the session's cap; false means the visitor is done for now. */
async function countOrder(id) {
    const { rows } = await (0, db_1.query)('UPDATE demo_sessions SET orders_placed = orders_placed + 1 WHERE id = $1 AND orders_placed < $2 RETURNING orders_placed', [id, exports.MAX_ORDERS]);
    return rows.length > 0;
}
