"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZONES = exports.MIN_ORDER = exports.FREE_DELIVERY_MIN = exports.VAT_RATE = void 0;
exports.round2 = round2;
exports.computeTotals = computeTotals;
exports.VAT_RATE = 0.14;
exports.FREE_DELIVERY_MIN = 300;
exports.MIN_ORDER = 60;
exports.ZONES = {
    downtown: { label: 'وسط البلد', fee: 25 },
    maadi: { label: 'المعادي', fee: 35 },
    nasr: { label: 'مدينة نصر', fee: 40 },
    october: { label: '6 أكتوبر', fee: 55 },
    pickup: { label: 'استلام من الفرع', fee: 0 },
};
function round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}
function computeTotals(lines, zoneKey) {
    if (!Array.isArray(lines) || lines.length === 0)
        throw new Error('السلة فاضية');
    const zone = exports.ZONES[zoneKey];
    if (!zone)
        throw new Error('منطقة توصيل غير معروفة');
    for (const l of lines) {
        if (!(l.qty > 0))
            throw new Error('كمية غير صحيحة');
        if (!(l.unit_price >= 0))
            throw new Error('سعر غير صحيح');
    }
    const subtotal = round2(lines.reduce((s, l) => s + round2(l.unit_price * l.qty), 0));
    if (subtotal < exports.MIN_ORDER && zoneKey !== 'pickup') {
        throw new Error('أقل قيمة للطلب ' + exports.MIN_ORDER + ' جنيه قبل التوصيل');
    }
    const vat = round2(subtotal * exports.VAT_RATE);
    let deliveryFee = zone.fee;
    if (zoneKey !== 'pickup' && subtotal >= exports.FREE_DELIVERY_MIN)
        deliveryFee = 0;
    const total = round2(subtotal + vat + deliveryFee);
    return { subtotal, vat, delivery_fee: deliveryFee, total, zone_label: zone.label };
}
