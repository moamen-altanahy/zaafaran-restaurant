const test = require('node:test');
const assert = require('node:assert');
const { canTransition, nextStates, LABELS } = require('../lib/status');

test('happy path through the kitchen', () => {
  assert.ok(canTransition('new', 'preparing'));
  assert.ok(canTransition('preparing', 'ready'));
  assert.ok(canTransition('ready', 'delivered'));
});

test('cannot skip or go backwards', () => {
  assert.equal(canTransition('new', 'delivered'), false);
  assert.equal(canTransition('preparing', 'delivered'), false);
  assert.equal(canTransition('delivered', 'preparing'), false);
  assert.equal(canTransition('cancelled', 'new'), false);
});

test('cancel only before ready', () => {
  assert.ok(canTransition('new', 'cancelled'));
  assert.ok(canTransition('preparing', 'cancelled'));
  assert.equal(canTransition('ready', 'cancelled'), false);
});

test('terminal states have no moves', () => {
  assert.deepEqual(nextStates('delivered'), []);
  assert.deepEqual(nextStates('cancelled'), []);
  assert.equal(LABELS.new, 'جديد');
});
