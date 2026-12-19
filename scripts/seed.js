const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { ZONES, MIN_ORDER, FREE_DELIVERY_MIN, VAT_RATE } = require('../lib/pricing');

// The limits the app enforces, kept in the database so a visitor can read them and try them.
const LIMITS = [
  ['min_order', MIN_ORDER, 'أقل قيمة للطلب قبل التوصيل', 'minimum order value before delivery'],
  ['free_delivery_min', FREE_DELIVERY_MIN, 'قيمة الطلب اللي بعده التوصيل مجاني', 'order value that makes delivery free'],
  ['vat_rate', VAT_RATE, 'نسبة ضريبة القيمة المضافة', 'VAT rate'],
  ['max_qty_per_line', 20, 'أقصى كمية للصنف في السطر', 'maximum quantity per line'],
  ['max_lines', 25, 'أقصى عدد سطور في الطلب', 'maximum lines in one order'],
  ['max_delivery_fee', Math.max(...Object.values(ZONES).map((z) => z.fee)), 'أقصى رسوم توصيل', 'highest delivery fee']
];

async function countTable(c, table) {
  const { rows } = await c.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n;
}

(async () => {
  const dishes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'dishes.json'), 'utf8'));
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  let n = 0;
  for (const d of dishes) {
    await c.query(
      `INSERT INTO dishes (slug, name_ar, name_en, category, price, description, image_url, ingredients, prep_minutes, source, source_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (slug) DO UPDATE SET name_ar=EXCLUDED.name_ar, price=EXCLUDED.price,
         description=EXCLUDED.description, image_url=EXCLUDED.image_url, ingredients=EXCLUDED.ingredients,
         category=EXCLUDED.category, prep_minutes=EXCLUDED.prep_minutes`,
      [d.slug, d.name_ar, d.name_en, d.category, d.price, d.description, d.image_url, d.ingredients, d.prep_minutes, d.source, d.source_id]
    );
    n++;
  }

  for (const [key, value, note_ar, note_en] of LIMITS) {
    await c.query(
      `INSERT INTO company_limits (key, value, note_ar, note_en) VALUES ($1,$2,$3,$4)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, note_ar = EXCLUDED.note_ar, note_en = EXCLUDED.note_en`,
      [key, value, note_ar, note_en]
    );
  }

  // The ugly rows a company would test before trusting the numbers: the boundaries, a cancelled
  // order, and a dish at the edge of the price range. Every one is idempotent.
  const edgeDishes = [
    { slug: 'edge-free-item', name_ar: 'صنف تجريبي بسعر صفر', name_en: 'Boundary: zero-price item', category: 'اختبار', price: 0, description: 'أقل سعر ممكن: صفر', ingredients: '[]', prep_minutes: 1 },
    { slug: 'edge-max-price', name_ar: 'صنف تجريبي بأقصى سعر', name_en: 'Boundary: highest price', category: 'اختبار', price: 9999, description: 'أقصى سعر في القائمة', ingredients: '[]', prep_minutes: 240 }
  ];
  for (const d of edgeDishes) {
    await c.query(
      `INSERT INTO dishes (slug, name_ar, name_en, category, price, description, image_url, ingredients, prep_minutes, source, source_id)
       VALUES ($1,$2,$3,$4,$5,$6,'',$7,$8,'seed-edge','edge')
       ON CONFLICT (slug) DO UPDATE SET price = EXCLUDED.price, description = EXCLUDED.description`,
      [d.slug, d.name_ar, d.name_en, d.category, d.price, d.description, d.ingredients, d.prep_minutes]
    );
  }

  // Two orders at the boundaries: one exactly at the minimum order, one exactly at the free-delivery
  // threshold, plus one cancelled order so the states on the board are not all the same.
  const edgeOrders = [
    { public_id: 'edge-min-order', zone: 'downtown', status: 'new', note: 'exactly at the minimum order' },
    { public_id: 'edge-free-delivery', zone: 'maadi', status: 'delivered', note: 'exactly at the free-delivery threshold' },
    { public_id: 'edge-cancelled', zone: 'pickup', status: 'cancelled', note: 'a cancelled order, kept for the state history' }
  ];
  const { rows: [firstDish] } = await c.query("SELECT id, price FROM dishes WHERE price > 0 ORDER BY id LIMIT 1");
  for (const o of edgeOrders) {
    const existing = await c.query('SELECT 1 FROM orders WHERE public_id = $1', [o.public_id]);
    if (existing.rows.length) continue;
    const subtotal = o.public_id === 'edge-free-delivery' ? FREE_DELIVERY_MIN : MIN_ORDER;
    const fee = o.zone === 'pickup' ? 0 : (subtotal >= FREE_DELIVERY_MIN ? 0 : ZONES[o.zone].fee);
    const vat = Math.round(subtotal * VAT_RATE * 100) / 100;
    const total = Math.round((subtotal + vat + fee) * 100) / 100;
    const { rows: [order] } = await c.query(
      `INSERT INTO orders (public_id, customer_name, phone, zone, status, subtotal, vat, delivery_fee, total, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [o.public_id, 'عميل اختبار', '01000000000', o.zone, o.status, subtotal, vat, fee, total, o.note]
    );
    await c.query(
      'INSERT INTO order_items (order_id, dish_id, qty, unit_price, name_snapshot, line_total) VALUES ($1,$2,$3,$4,$5,$6)',
      [order.id, firstDish.id, 1, subtotal, 'boundary row', subtotal]
    );
  }

  const tables = ['dishes', 'orders', 'order_items', 'company_limits'];
  for (const table of tables) {
    console.log(`SEED table=${table} rows=${await countTable(c, table)}`);
  }
  const { rows } = await c.query('SELECT COUNT(*)::int AS n, MIN(price) AS min, MAX(price) AS max FROM dishes');
  console.log('seeded', n, 'dishes from the catalogue ->', JSON.stringify(rows[0]));
  console.log('SEED OK');
  await c.end();
})().catch(e => { console.error('seed failed:', e.message); process.exit(1); });
