"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LABELS = exports.FLOW = void 0;
exports.canTransition = canTransition;
exports.nextStates = nextStates;
exports.FLOW = {
    new: ['preparing', 'cancelled'],
    preparing: ['ready', 'cancelled'],
    ready: ['delivered'],
    delivered: [],
    cancelled: [],
};
exports.LABELS = {
    new: 'جديد',
    preparing: 'قيد التحضير',
    ready: 'جاهز',
    delivered: 'تم التسليم',
    cancelled: 'ملغي',
};
function canTransition(from, to) {
    return (exports.FLOW[from] || []).includes(to);
}
function nextStates(from) {
    return exports.FLOW[from] || [];
}
