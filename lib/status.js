const FLOW = {
  new: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivered'],
  delivered: [],
  cancelled: []
};
const LABELS = { new: 'جديد', preparing: 'قيد التحضير', ready: 'جاهز', delivered: 'تم التسليم', cancelled: 'ملغي' };
function canTransition(from, to) { return (FLOW[from] || []).includes(to); }
function nextStates(from) { return FLOW[from] || []; }
module.exports = { FLOW, LABELS, canTransition, nextStates };
