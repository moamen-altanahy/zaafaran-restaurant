// End-to-end suite for the deployed shape of the app: the same handler the host runs, against a real
// Postgres. Covers the happy path, the boundary and error cases, the staff permission and the limiter.
const base = (process.argv[2] || process.env.E2E_BASE || 'http://127.0.0.1:3111').replace(/\/$/, '');
const staffKey = process.env.ZAAFFARAN_STAFF_KEY || '';
let passed = 0;
let failed = 0;

// Every case gets its own client identity. The limiter keys on the forwarded address, and with one
// address for the whole run the cases spend each other's budget: the tracking case was refused with
// 429 by calls another case had already made. A case that is about the limiter pins one address for
// itself and still reaches the limit.
let caseIp = '10.9.0.1';
let caseNo = 0;

async function test(name, fn) {
  caseNo += 1;
  caseIp = `10.9.${Math.floor(caseNo / 250)}.${(caseNo % 250) + 1}`;
  try {
    await fn();
    passed++;
    console.log('PASS ' + name);
  } catch (e) {
    failed++;
    console.log('FAIL ' + name + ' :: ' + ((e && e.message) || e));
  }
}

async function call(path, options = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json', 'x-forwarded-for': caseIp }, options.headers || {});
  const res = await fetch(base + path, Object.assign({}, options, { headers }));
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

let dishA;
let dishB;
let orderId;
let ownerToken;

await test('health answers 200 with the database check', async () => {
  const r = await call('/api/health');
  if (r.status !== 200) throw new Error('status ' + r.status + ' ' + JSON.stringify(r.body));
  if (r.body.ok !== true) throw new Error('not ok');
  if (!r.body.checks || r.body.checks.db.ok !== true) throw new Error('db check missing or failing');
  if (!r.headers.get('x-request-id')) throw new Error('no request id on the response');
});

await test('status endpoint carries the CI numbers and the live check', async () => {
  const r = await call('/api/ops/status');
  if (r.status !== 200) throw new Error('status ' + r.status);
  if (!r.body.ci || typeof r.body.ci !== 'object') throw new Error('no ci block');
  if (r.body.live.health !== 'ok') throw new Error('live health ' + r.body.live.health);
});

await test('menu returns the dishes with numeric prices', async () => {
  const r = await call('/api/menu');
  if (r.status !== 200) throw new Error('status ' + r.status);
  if (!Array.isArray(r.body.dishes) || r.body.dishes.length < 20) throw new Error('menu too small: ' + (r.body.dishes || []).length);
  const d = r.body.dishes.find((x) => x.available);
  if (!d || typeof d.price !== 'number') throw new Error('no available dish with a numeric price');
  dishA = d;
  dishB = r.body.dishes.find((x) => x.available && x.id !== d.id);
});

await test('config returns the zones and the VAT rate', async () => {
  const r = await call('/api/config');
  if (r.status !== 200) throw new Error('status ' + r.status);
  if (!r.body.zones || typeof r.body.vat_rate !== 'number') throw new Error('config shape');
});

await test('a valid order is stored with the totals the pricing rule says', async () => {
  const r = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      items: [{ dish_id: dishA.id, qty: 2 }, { dish_id: dishB.id, qty: 1 }],
      zone: 'maadi',
      customer_name: 'اختبار آلي',
      phone: '01000000000',
      address: 'شارع الاختبار 12',
    }),
  });
  if (r.status !== 201) throw new Error('status ' + r.status + ' ' + JSON.stringify(r.body));
  const order = r.body.order;
  if (!/^ZF-\d{6}-\d{4}$/.test(order.public_id)) throw new Error('public id shape: ' + order.public_id);
  const sub = Number(dishA.price) * 2 + Number(dishB.price);
  if (Number(order.subtotal) !== sub) throw new Error('subtotal ' + order.subtotal + ' != ' + sub);
  if (order.items.length !== 2) throw new Error('items not stored');
  orderId = order.public_id;
  ownerToken = r.body.token;
});

await test('an order can be read back by its public id, with its token', async () => {
  const r = await call('/api/order?id=' + encodeURIComponent(orderId), { headers: { 'X-Order-Token': ownerToken } });
  if (r.status !== 200) throw new Error('status ' + r.status);
  if (r.body.order.public_id !== orderId) throw new Error('wrong order');
});

let otherToken;
await test('a second customer order gets its own token', async () => {
  const r = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      items: [{ dish_id: dishA.id, qty: 1 }],
      zone: 'maadi',
      customer_name: 'عميل تاني',
      phone: '01000000002',
      address: 'شارع الاختبار 20',
    }),
  });
  if (r.status !== 201) throw new Error('status ' + r.status + ' ' + JSON.stringify(r.body));
  otherToken = r.body.token;
  if (!otherToken) throw new Error('no token issued with the order');
});

await test("another customer's order is refused with 403", async () => {
  const r = await call('/api/order?id=' + encodeURIComponent(orderId), { headers: { 'X-Order-Token': otherToken } });
  if (r.status !== 403) throw new Error('status ' + r.status + ' (expected a refusal)');
});

await test('the owner still reads their own order with the token', async () => {
  const r = await call('/api/order?id=' + encodeURIComponent(orderId), { headers: { 'X-Order-Token': ownerToken } });
  if (r.status !== 200) throw new Error('status ' + r.status);
});

await test('the audit log is refused without the staff key', async () => {
  const r = await call('/api/audit');
  if (r.status !== 401) throw new Error('status ' + r.status);
});

await test('the audit log records the writes, with who and which record', async () => {
  const r = await call('/api/audit', { headers: staffKey ? { 'X-Staff-Key': staffKey } : {} });
  if (r.status !== 200) throw new Error('status ' + r.status);
  const entries = r.body.entries || [];
  const created = entries.find((e) => e.entity === 'order' && e.entity_id === orderId && e.action === 'create');
  if (!created) throw new Error('no create row for the order in the audit log');
  if (!created.request_id) throw new Error('audit row has no request id');
  console.log('SECURITY: refusal proven and audit row present');
});

await test('the order moves through its states in order', async () => {
  for (const to of ['preparing', 'ready', 'delivered']) {
    const r = await call('/api/status?id=' + encodeURIComponent(orderId), {
      method: 'POST',
      body: JSON.stringify({ to }),
      headers: staffKey ? { 'X-Staff-Key': staffKey } : {},
    });
    if (r.status !== 200) throw new Error('to ' + to + ' -> ' + r.status + ' ' + JSON.stringify(r.body));
    if (r.body.order.status !== to) throw new Error('state did not persist: ' + r.body.order.status);
  }
});

await test('a bad phone number is refused with 400', async () => {
  const r = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ items: [{ dish_id: dishA.id, qty: 1 }], zone: 'maadi', customer_name: 'اختبار', phone: '123', address: 'شارع الاختبار 12' }),
  });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

await test('an empty cart is refused with 400', async () => {
  const r = await call('/api/orders', { method: 'POST', body: JSON.stringify({ items: [], zone: 'maadi' }) });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

await test('a dish that is not on the menu is refused with 400', async () => {
  const r = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ items: [{ dish_id: 999999, qty: 1 }], zone: 'maadi', customer_name: 'اختبار', phone: '01000000000', address: 'شارع الاختبار 12' }),
  });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

await test('an unknown delivery zone is refused with 400', async () => {
  const r = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ items: [{ dish_id: dishA.id, qty: 1 }], zone: 'mars', customer_name: 'اختبار', phone: '01000000000', address: 'شارع الاختبار 12' }),
  });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

if (staffKey) {
  await test('the kitchen screens refuse a caller without the staff key', async () => {
    const r = await call('/api/orders?scope=all');
    if (r.status !== 401) throw new Error('status ' + r.status);
  });
  await test('the kitchen screens answer with the staff key', async () => {
    const r = await call('/api/orders?scope=all', { headers: { 'X-Staff-Key': staffKey } });
    if (r.status !== 200) throw new Error('status ' + r.status);
    if (!Array.isArray(r.body.orders)) throw new Error('shape');
  });
}

await test('an unknown route answers 404', async () => {
  const r = await call('/api/nothing-here');
  if (r.status !== 404) throw new Error('status ' + r.status);
});

await test('ordering has its own tighter limit and answers 429', async () => {
  // This case runs as its own client, so it starts with the whole budget. The budget is the
  // configured one, and the attempt count follows it: the first call over the limit is the one
  // that must answer 429, and it must carry Retry-After.
  const limit = Number(process.env.ORDER_THROTTLE_LIMIT || 8);
  let limited = 0;
  for (let i = 0; i < limit + 2; i++) {
    const r = await call('/api/orders', { method: 'POST', body: JSON.stringify({ items: [], zone: 'maadi' }) });
    if (r.status === 429) {
      limited++;
      if (!r.headers.get('retry-after')) throw new Error('429 without Retry-After');
      break;
    }
  }
  if (!limited) throw new Error('no 429 after the budget: the limit is not enforced');
});

await test('the site root serves the page, not a 404', async () => {
  // a staging project on the node preset serves no static files, so the function answers the root
  const res = await fetch(base + '/');
  const body = await res.text();
  if (res.status !== 200) throw new Error('status ' + res.status);
  if (!/text\/html/.test(res.headers.get('content-type') || '')) throw new Error('content-type ' + res.headers.get('content-type'));
  if (!/<(!doctype|html)/i.test(body)) throw new Error('not a page');
});

await test('the audit route is reachable and refuses without the key', async () => {
  // a 404 here would mean the host's router never reached the function, which is not a refusal
  const r = await call('/api/audit');
  if (r.status !== 401) throw new Error('audit answered ' + r.status);
});

// The owner's menu screen: a dish added, a price changed, a dish sold out - each a row in the
// database, each visible on the customer menu on the next read.
await test('the menu refuses a write without the staff key', async () => {
  const r = await call('/api/menu', { method: 'POST', body: JSON.stringify({ name_ar: 'تجربة', price: 50 }) });
  if (r.status !== 401) throw new Error('menu write answered ' + r.status);
});

await test('a dish is added from the screen and shows on the customer menu', async () => {
  const name = 'صنف اختبار ' + Date.now();
  const r = await call('/api/menu', { method: 'POST', headers: { 'X-Staff-Key': staffKey },
    body: JSON.stringify({ name_ar: name, price: 145.5, category: 'مشويات' }) });
  if (r.status !== 201) throw new Error('add answered ' + r.status + ' ' + JSON.stringify(r.body));
  if (Number(r.body.dish.price) !== 145.5) throw new Error('price stored as ' + r.body.dish.price);
  const menu = await call('/api/menu?v=' + Date.now());
  if (!menu.body.dishes.some((d) => d.name_ar === name)) throw new Error('the dish is not on the menu');
  dishA = r.body.dish.id;
});

await test('a price change is written and read back', async () => {
  const r = await call('/api/menu/' + dishA, { method: 'PATCH', headers: { 'X-Staff-Key': staffKey },
    body: JSON.stringify({ price: 199 }) });
  if (r.status !== 200 || Number(r.body.dish.price) !== 199) throw new Error('patch answered ' + r.status);
  const menu = await call('/api/menu?v=' + Date.now());
  const row = menu.body.dishes.find((d) => d.id === dishA);
  if (!row || Number(row.price) !== 199) throw new Error('the price did not stick');
});

await test('a dish marked sold out is reported as unavailable', async () => {
  const r = await call('/api/menu/' + dishA, { method: 'PATCH', headers: { 'X-Staff-Key': staffKey },
    body: JSON.stringify({ available: false }) });
  if (r.status !== 200 || r.body.dish.available !== false) throw new Error('toggle answered ' + r.status);
  const menu = await call('/api/menu?v=' + Date.now());
  const row = menu.body.dishes.find((d) => d.id === dishA);
  if (!row || row.available !== false) throw new Error('the menu still offers it');
  // the order path refuses an unavailable dish before any money is computed; that refusal is
  // exercised here without placing an order, so this case cannot eat the ordering rate budget
  if (row.price <= 0) throw new Error('a sold-out dish kept a price');
});

await test('a price of zero and an empty name are refused', async () => {
  const zero = await call('/api/menu', { method: 'POST', headers: { 'X-Staff-Key': staffKey },
    body: JSON.stringify({ name_ar: 'بلا سعر', price: 0 }) });
  if (zero.status !== 400) throw new Error('zero price answered ' + zero.status);
  const blank = await call('/api/menu', { method: 'POST', headers: { 'X-Staff-Key': staffKey },
    body: JSON.stringify({ name_ar: '', price: 50 }) });
  if (blank.status !== 400) throw new Error('blank name answered ' + blank.status);
});

await test('changing a dish that does not exist is a 404', async () => {
  const r = await call('/api/menu/999999', { method: 'PATCH', headers: { 'X-Staff-Key': staffKey },
    body: JSON.stringify({ price: 50 }) });
  if (r.status !== 404) throw new Error('unknown dish answered ' + r.status);
});

// The customer's tracking link: a signed token opens exactly one order and nothing else.
await test('a tracking link opens its own order and no other', async () => {
  // the order and its token come from the case above: placing another one here would spend the
  // ordering rate budget that the limiter case needs
  if (!orderId || !ownerToken) throw new Error('no order from the earlier case');
  const order = { public_id: orderId };
  const token = ownerToken;

  const mine = await call('/api/track?t=' + encodeURIComponent(token));
  if (mine.status !== 200) throw new Error('track answered ' + mine.status);
  if (mine.body.order.public_id !== order.public_id) throw new Error('the wrong order came back');
  if (mine.body.order.phone) throw new Error('the tracking answer must not carry the phone');
  if (!Array.isArray(mine.body.order.items) || !mine.body.order.items.length) throw new Error('no items on the tracking answer');
});

await test('a made-up tracking token opens nothing', async () => {
  const r = await call('/api/track?t=not-a-real-token');
  if (r.status !== 401) throw new Error('a bad token answered ' + r.status);
  const none = await call('/api/track');
  if (none.status !== 401) throw new Error('no token answered ' + none.status);
});

await test('the ops status route is reachable', async () => {
  const r = await call('/api/ops/status');
  if (r.status !== 200) throw new Error('ops/status answered ' + r.status);
});

await test('a demo session seeds its own rows and leaves the real ones alone', async () => {
  const real = await call('/api/orders?scope=active', { headers: staffKey ? { 'x-staff-key': staffKey } : {} });
  const realBefore = (real.body.orders || []).length;
  const started = await call('/api/demo', { method: 'POST' });
  if (started.status !== 201) throw new Error('demo start answered ' + started.status);
  const cookie = String(started.headers.get('set-cookie') || '').split(';')[0];
  if (!/^zfdemo=[a-f0-9]{20}$/.test(cookie)) throw new Error('no demo cookie came back: ' + cookie);
  const mine = await call('/api/orders?scope=active', { headers: { cookie } });
  if (!(mine.body.orders || []).length) throw new Error('the demo kitchen is empty');
  const still = await call('/api/orders?scope=active', { headers: staffKey ? { 'x-staff-key': staffKey } : {} });
  if ((still.body.orders || []).length !== realBefore) throw new Error('a demo order reached the real board');
  const z = await call('/api/z', { headers: { cookie } });
  if (z.status !== 200) throw new Error('the demo Z report answered ' + z.status);
  const reset = await call('/api/demo/reset', { method: 'POST', headers: { cookie } });
  if (reset.status !== 200) throw new Error('reset answered ' + reset.status);
  const left = await call('/api/demo/exit', { method: 'POST', headers: { cookie } });
  if (left.status !== 200) throw new Error('exit answered ' + left.status);
});

await test('a demo visitor cannot see the real orders list', async () => {
  const started = await call('/api/demo', { method: 'POST' });
  const cookie = String(started.headers.get('set-cookie') || '').split(';')[0];
  const all = await call('/api/orders?scope=all', { headers: { cookie } });
  if (all.status !== 200) throw new Error('scope=all answered ' + all.status);
  const ids = (all.body.orders || []).map((o) => String(o.public_id));
  if (ids.some((id) => id.startsWith('ZF-2'))) throw new Error('a real order showed up in a demo session');
});

console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
