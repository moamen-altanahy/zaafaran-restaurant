const { Client } = require('pg');
const schema = `
CREATE SEQUENCE IF NOT EXISTS orders_seq START 1;
CREATE TABLE IF NOT EXISTS dishes (
  id serial PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  category text NOT NULL,
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  description text,
  image_url text,
  ingredients text[],
  prep_minutes int NOT NULL DEFAULT 20,
  available boolean NOT NULL DEFAULT true,
  source text,
  source_id text
);
CREATE TABLE IF NOT EXISTS orders (
  id bigserial PRIMARY KEY,
  public_id text UNIQUE NOT NULL,
  customer_name text NOT NULL,
  phone text NOT NULL,
  address text,
  zone text NOT NULL,
  subtotal numeric(10,2) NOT NULL,
  vat numeric(10,2) NOT NULL,
  delivery_fee numeric(10,2) NOT NULL,
  total numeric(10,2) NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','preparing','ready','delivered','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS demo_id text;
CREATE INDEX IF NOT EXISTS orders_demo ON orders (demo_id);
CREATE TABLE IF NOT EXISTS demo_sessions (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  orders_placed int NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS order_items (
  id bigserial PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id int REFERENCES dishes(id),
  name_snapshot text NOT NULL,
  unit_price numeric(10,2) NOT NULL,
  qty int NOT NULL CHECK (qty > 0),
  line_total numeric(10,2) NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);
CREATE TABLE IF NOT EXISTS company_limits (
  key text PRIMARY KEY,
  value numeric NOT NULL,
  note_ar text,
  note_en text
);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text NOT NULL,
  ip text,
  request_id text,
  detail jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_at_idx ON audit_log (at DESC);
CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log (entity, entity_id);
CREATE TABLE IF NOT EXISTS error_events (
  id bigserial PRIMARY KEY,
  ts timestamptz NOT NULL DEFAULT now(),
  kind text,
  message text,
  url text,
  request_id text
);
CREATE INDEX IF NOT EXISTS error_events_ts_idx ON error_events (ts DESC);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items (order_id);
`;
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query(schema);
  const { rows } = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1");
  console.log('schema ready:', rows.map(r => r.table_name).join(', '));
  await c.end();
})().catch(e => { console.error('init failed:', e.message); process.exit(1); });
