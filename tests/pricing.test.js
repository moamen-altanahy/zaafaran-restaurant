const test = require('node:test');
const assert = require('node:assert');
const { computeTotals, round2, VAT_RATE, FREE_DELIVERY_MIN, MIN_ORDER } = require('../lib/pricing');

test('single line totals: subtotal, 14% VAT, zone fee', () => {
  const t = computeTotals([{ unit_price: 65, qty: 2 }], 'maadi');
  assert.equal(t.subtotal, 130);
  assert.equal(t.vat, round2(130 * VAT_RATE));
  assert.equal(t.vat, 18.2);
  assert.equal(t.delivery_fee, 35);
  assert.equal(t.total, 183.2);
});

test('multiple lines sum before VAT', () => {
  const t = computeTotals([{ unit_price: 65, qty: 1 }, { unit_price: 35, qty: 3 }], 'downtown');
  assert.equal(t.subtotal, 170);
  assert.equal(t.vat, 23.8);
  assert.equal(t.total, 218.8);
});

test('free delivery at and above the threshold', () => {
  assert.equal(computeTotals([{ unit_price: 150, qty: 2 }], 'october').delivery_fee, 0);
  const below = computeTotals([{ unit_price: 149, qty: 2 }], 'october');
  assert.equal(below.subtotal, 298);
  assert.equal(below.delivery_fee, 55);
});

test('pickup never charges delivery and skips the minimum order', () => {
  const t = computeTotals([{ unit_price: 25, qty: 1 }], 'pickup');
  assert.equal(t.delivery_fee, 0);
  assert.equal(t.total, round2(25 + 25 * VAT_RATE));
});

test('minimum order is enforced for delivery only', () => {
  assert.throws(() => computeTotals([{ unit_price: 30, qty: 1 }], 'nasr'), /أقل قيمة للطلب/);
  assert.doesNotThrow(() => computeTotals([{ unit_price: MIN_ORDER, qty: 1 }], 'nasr'));
});

test('rejects empty cart, unknown zone and bad quantities', () => {
  assert.throws(() => computeTotals([], 'nasr'), /السلة فاضية/);
  assert.throws(() => computeTotals([{ unit_price: 90, qty: 1 }], 'cairo'), /منطقة توصيل غير معروفة/);
  assert.throws(() => computeTotals([{ unit_price: 90, qty: 0 }], 'nasr'), /كمية غير صحيحة/);
});

test('rounding is to two decimals, no float drift', () => {
  const t = computeTotals([{ unit_price: 33.33, qty: 3 }], 'pickup');
  assert.equal(t.subtotal, 99.99);
  assert.equal(t.vat, 14);
  assert.equal(t.total, 113.99);
});
