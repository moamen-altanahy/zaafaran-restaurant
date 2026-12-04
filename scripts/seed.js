const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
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
  const { rows } = await c.query('SELECT COUNT(*)::int AS n, MIN(price) AS min, MAX(price) AS max FROM dishes');
  console.log('seeded', n, 'dishes ->', JSON.stringify(rows[0]));
  await c.end();
})().catch(e => { console.error('seed failed:', e.message); process.exit(1); });
