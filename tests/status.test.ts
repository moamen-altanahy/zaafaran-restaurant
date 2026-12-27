import { canTransition, nextStates, LABELS } from '../src/lib/status';

test('happy path through the kitchen', () => {
  expect(canTransition('new', 'preparing')).toBeTruthy();
  expect(canTransition('preparing', 'ready')).toBeTruthy();
  expect(canTransition('ready', 'delivered')).toBeTruthy();
});

test('cannot skip or go backwards', () => {
  expect(canTransition('new', 'delivered')).toBe(false);
  expect(canTransition('preparing', 'delivered')).toBe(false);
  expect(canTransition('delivered', 'preparing')).toBe(false);
  expect(canTransition('cancelled', 'new')).toBe(false);
});

test('cancel only before ready', () => {
  expect(canTransition('new', 'cancelled')).toBeTruthy();
  expect(canTransition('preparing', 'cancelled')).toBeTruthy();
  expect(canTransition('ready', 'cancelled')).toBe(false);
});

test('terminal states have no moves', () => {
  expect(nextStates('delivered')).toEqual([]);
  expect(nextStates('cancelled')).toEqual([]);
  expect(LABELS.new).toBe('جديد');
});
