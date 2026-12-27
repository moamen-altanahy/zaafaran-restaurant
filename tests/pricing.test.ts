import { computeTotals, round2, VAT_RATE, FREE_DELIVERY_MIN, MIN_ORDER } from '../src/lib/pricing';

test('single line totals: subtotal, 14% VAT, zone fee', () => {
  const t = computeTotals([{ unit_price: 65, qty: 2 }], 'maadi');
  expect(t.subtotal).toBe(130);
  expect(t.vat).toBe(round2(130 * VAT_RATE));
  expect(t.vat).toBe(18.2);
  expect(t.delivery_fee).toBe(35);
  expect(t.total).toBe(183.2);
});

test('multiple lines sum before VAT', () => {
  const t = computeTotals([{ unit_price: 65, qty: 1 }, { unit_price: 35, qty: 3 }], 'downtown');
  expect(t.subtotal).toBe(170);
  expect(t.vat).toBe(23.8);
  expect(t.total).toBe(218.8);
});

test('free delivery at and above the threshold', () => {
  expect(computeTotals([{ unit_price: 150, qty: 2 }], 'october').delivery_fee).toBe(0);
  const below = computeTotals([{ unit_price: 149, qty: 2 }], 'october');
  expect(below.subtotal).toBe(298);
  expect(below.delivery_fee).toBe(55);
});

test('pickup never charges delivery and skips the minimum order', () => {
  const t = computeTotals([{ unit_price: 25, qty: 1 }], 'pickup');
  expect(t.delivery_fee).toBe(0);
  expect(t.total).toBe(round2(25 + 25 * VAT_RATE));
});

test('minimum order is enforced for delivery only', () => {
  expect(() => computeTotals([{ unit_price: 30, qty: 1 }], 'nasr')).toThrow(/أقل قيمة للطلب/);
  expect(() => computeTotals([{ unit_price: MIN_ORDER, qty: 1 }], 'nasr')).not.toThrow();
});

test('rejects empty cart, unknown zone and bad quantities', () => {
  expect(() => computeTotals([], 'nasr')).toThrow(/السلة فاضية/);
  expect(() => computeTotals([{ unit_price: 90, qty: 1 }], 'cairo')).toThrow(/منطقة توصيل غير معروفة/);
  expect(() => computeTotals([{ unit_price: 90, qty: 0 }], 'nasr')).toThrow(/كمية غير صحيحة/);
});

test('rounding is to two decimals, no float drift', () => {
  const t = computeTotals([{ unit_price: 33.33, qty: 3 }], 'pickup');
  expect(t.subtotal).toBe(99.99);
  expect(t.vat).toBe(14);
  expect(t.total).toBe(113.99);
});
