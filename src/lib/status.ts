export type OrderStatus = 'new' | 'preparing' | 'ready' | 'delivered' | 'cancelled';

export const FLOW: Record<OrderStatus, OrderStatus[]> = {
  new: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const LABELS: Record<OrderStatus, string> = {
  new: 'جديد',
  preparing: 'قيد التحضير',
  ready: 'جاهز',
  delivered: 'تم التسليم',
  cancelled: 'ملغي',
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return (FLOW[from] || []).includes(to);
}

export function nextStates(from: OrderStatus): OrderStatus[] {
  return FLOW[from] || [];
}
