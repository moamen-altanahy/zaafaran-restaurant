// End-to-end check against a running instance: menu -> order -> status -> reports.
const base = (process.argv[2] || 'http://localhost:3111').replace(/\/$/, '');
const assert = require('node:assert');

async function call(path, options) {
  const res = await fetch(base + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(path + ' -> ' + res.status + ' ' + JSON.stringify(data));
  return data;
}

(async () => {
  const health = await call('/api/health');
  assert.equal(health.ok, true);
  const { dishes } = await call('/api/menu');
  assert.ok(dishes.length >= 20, 'menu should have dishes, got ' + dishes.length);
  const cfg = await call('/api/config');
  const d1 = dishes.find(d => d.category === 'أطباق رئيسية');
  const d2 = dishes.find(d => d.category === 'مقبلات');
  const { order } = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ items: [{ dish_id: d1.id, qty: 2 }, { dish_id: d2.id, qty: 1 }], zone: 'maadi', customer_name: 'اختبار آلي', phone: '01000000000', address: 'شارع الاختبار 12' })
  });
  const sub = Number(d1.price) * 2 + Number(d2.price);
  const vat = Math.round(sub * cfg.vat_rate * 100) / 100;
  const fee = sub >= cfg.free_delivery_min ? 0 : cfg.zones.maadi.fee;
  assert.equal(Number(order.subtotal), sub, 'subtotal mismatch');
  assert.equal(Number(order.vat), vat, 'vat mismatch');
  assert.equal(Number(order.delivery_fee), fee, 'delivery mismatch');
  assert.equal(Number(order.total), Math.round((sub + vat + fee) * 100) / 100, 'total mismatch');
  assert.equal(order.items.length, 2, 'items not stored');
  console.log('order', order.public_id, 'total', order.total);

  for (const to of ['preparing', 'ready', 'delivered']) {
    const r = await call('/api/status?id=' + encodeURIComponent(order.public_id), { method: 'POST', body: JSON.stringify({ to }) });
    assert.equal(r.order.status, to);
  }
  const again = await call('/api/order?id=' + encodeURIComponent(order.public_id));
  assert.equal(again.order.status, 'delivered', 'status did not persist');
  const stats = await call('/api/stats');
  assert.ok(stats.totals.orders >= 1, 'reports should count the order');
  assert.ok(Number(stats.totals.revenue) >= Number(order.total), 'revenue should include the order');
  let rejected = false;
  try { await call('/api/orders', { method: 'POST', body: JSON.stringify({ items: [{ dish_id: d1.id, qty: 1 }], zone: 'mars', customer_name: 'س', phone: '01000000000', address: 'شارع الاختبار' }) }); }
  catch (e) { rejected = true; }
  assert.ok(rejected, 'unknown zone must be rejected');
  console.log('OK', base, '| dishes', dishes.length, '| revenue today', stats.totals.revenue, '| orders today', stats.totals.orders);
})().catch(e => { console.error('VERIFY FAILED:', e.message); process.exit(1); });
