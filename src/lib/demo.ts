// Demo sessions: a visitor gets their own sandbox inside the real app.
//
// The rule is one column. Every order row carries a demo_id; real orders leave it NULL.
// A visitor's screens read `demo_id IS NOT DISTINCT FROM $n`, so the same queries serve a
// real customer (null) and a demo visitor (their id) without a second set of tables, and a
// demo row can never appear in a real screen or the other way round.
//
// Cheap on purpose: the session is an opaque id in a cookie, the seed is six orders, a
// session expires in two hours, and each session may place a capped number of orders.
import { randomBytes } from 'crypto';

import { query } from './db';

export const COOKIE = 'zfdemo';
export const TTL_MINUTES = 120;
export const MAX_ORDERS = 20;

const ID = /^[a-f0-9]{20}$/;

export function read(req: any): string | null {
  const raw = String((req && req.headers && req.headers.cookie) || '');
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === COOKIE) {
      const v = rest.join('=');
      return ID.test(v) ? v : null;
    }
  }
  return null;
}

export function setCookie(res: any, id: string | null): void {
  const value = id
    ? `${COOKIE}=${id}; Path=/; Max-Age=${TTL_MINUTES * 60}; SameSite=Lax; HttpOnly`
    : `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly`;
  const prev = res.getHeader && res.getHeader('set-cookie');
  const list = prev ? (Array.isArray(prev) ? prev : [prev]) : [];
  res.setHeader('set-cookie', [...list, value]);
}

let schemaReady = false;

export async function ready(): Promise<void> {
  if (schemaReady) return;
  await query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS demo_id text');
  await query('CREATE INDEX IF NOT EXISTS orders_demo ON orders (demo_id)');
  await query(`CREATE TABLE IF NOT EXISTS demo_sessions (
    id text PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    orders_placed int NOT NULL DEFAULT 0)`);
  await query(`CREATE TABLE IF NOT EXISTS cash_counts (
    day date PRIMARY KEY, counted numeric(12,2) NOT NULL, non_cash numeric(12,2) NOT NULL DEFAULT 0,
    note text, at timestamptz NOT NULL DEFAULT now())`);
  await query('ALTER TABLE cash_counts ADD COLUMN IF NOT EXISTS demo_id text');
  schemaReady = true;
}

/** Removes expired sessions and every order they made. Bounded: it only ever looks at demo rows. */
export async function sweep(): Promise<void> {
  const { rows } = await query('DELETE FROM demo_sessions WHERE expires_at < now() RETURNING id');
  for (const row of rows) {
    try { await clear(row.id); } catch { /* a half-cleared session must not block a new one */ }
  }
}

async function clear(id: string): Promise<void> {
  await query('DELETE FROM orders WHERE demo_id = $1', [id]);
  // The drawer table only exists once a report has run; a missing one is nothing to clear.
  try { await query('DELETE FROM cash_counts WHERE demo_id = $1', [id]); } catch { /* no drawer table yet */ }
}

export async function alive(id: string | null): Promise<boolean> {
  if (!id) return false;
  await ready();
  const { rows } = await query('SELECT 1 FROM demo_sessions WHERE id = $1 AND expires_at > now()', [id]);
  return rows.length > 0;
}

/** Six orders across the day's statuses, so the menu, the kitchen board and the Z report all have rows. */
export async function seed(id: string): Promise<number> {
  const { rows: dishes } = await query(
    'SELECT id, name_ar, price FROM dishes WHERE available ORDER BY price DESC LIMIT 6',
  );
  if (!dishes.length) return 0;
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
    const { rows: [order] } = await query(
      `INSERT INTO orders (public_id, customer_name, phone, address, zone, subtotal, vat, delivery_fee, total, status, demo_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [publicId, people[i][0], people[i][1], 'Demo address', zones[i % zones.length], subtotal, vat, fee, total, people[i][2], id],
    );
    await query(
      `INSERT INTO order_items (order_id, dish_id, name_snapshot, unit_price, qty, line_total)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [order.id, dish.id, dish.name_ar, unit, qty, subtotal],
    );
  }
  return people.length;
}

export async function create(): Promise<string> {
  await ready();
  const id = randomBytes(10).toString('hex');
  await query('INSERT INTO demo_sessions (id, expires_at) VALUES ($1, now() + make_interval(mins => $2::int))', [id, TTL_MINUTES]);
  await seed(id);
  return id;
}

export async function reset(id: string): Promise<void> {
  await ready();
  await clear(id);
  await query('UPDATE demo_sessions SET orders_placed = 0, expires_at = now() + make_interval(mins => $2::int) WHERE id = $1', [id, TTL_MINUTES]);
  await seed(id);
}

/** Counts one placed order against the session's cap; false means the visitor is done for now. */
export async function countOrder(id: string): Promise<boolean> {
  const { rows } = await query(
    'UPDATE demo_sessions SET orders_placed = orders_placed + 1 WHERE id = $1 AND orders_placed < $2 RETURNING orders_placed',
    [id, MAX_ORDERS],
  );
  return rows.length > 0;
}
