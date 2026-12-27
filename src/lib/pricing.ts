export interface Zone {
  label: string;
  fee: number;
}

export interface PricingLine {
  qty: number;
  unit_price: number;
}

export interface Totals {
  subtotal: number;
  vat: number;
  delivery_fee: number;
  total: number;
  zone_label: string;
}

export const VAT_RATE = 0.14;
export const FREE_DELIVERY_MIN = 300;
export const MIN_ORDER = 60;

export const ZONES: Record<string, Zone> = {
  downtown: { label: 'وسط البلد', fee: 25 },
  maadi: { label: 'المعادي', fee: 35 },
  nasr: { label: 'مدينة نصر', fee: 40 },
  october: { label: '6 أكتوبر', fee: 55 },
  pickup: { label: 'استلام من الفرع', fee: 0 },
};

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeTotals(lines: readonly PricingLine[], zoneKey: string): Totals {
  if (!Array.isArray(lines) || lines.length === 0) throw new Error('السلة فاضية');
  const zone = ZONES[zoneKey];
  if (!zone) throw new Error('منطقة توصيل غير معروفة');
  for (const l of lines) {
    if (!(l.qty > 0)) throw new Error('كمية غير صحيحة');
    if (!(l.unit_price >= 0)) throw new Error('سعر غير صحيح');
  }
  const subtotal = round2(lines.reduce((s, l) => s + round2(l.unit_price * l.qty), 0));
  if (subtotal < MIN_ORDER && zoneKey !== 'pickup') {
    throw new Error('أقل قيمة للطلب ' + MIN_ORDER + ' جنيه قبل التوصيل');
  }
  const vat = round2(subtotal * VAT_RATE);
  let deliveryFee = zone.fee;
  if (zoneKey !== 'pickup' && subtotal >= FREE_DELIVERY_MIN) deliveryFee = 0;
  const total = round2(subtotal + vat + deliveryFee);
  return { subtotal, vat, delivery_fee: deliveryFee, total, zone_label: zone.label };
}
