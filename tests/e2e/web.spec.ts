import { test, expect } from '@playwright/test';

// What a customer does, in the browser, against the real app and its database:
// read the menu, filter it, put dishes in the cart, see the totals the server would charge,
// place the order, and follow it. Nothing is mocked.

// Each test gets a fresh browser context, so the cart starts empty without clearing storage:
// clearing it in an init script would also run on reload and defeat the test that reloads.

test('the menu comes from the database and the search narrows it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();

  const cards = page.locator('article.dish');
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  expect(total).toBeGreaterThan(0);

  await page.locator('#search').fill('koshari');
  await expect(page.locator('article.dish')).toHaveCount(1);
  await expect(page.locator('article.dish h3')).toContainText('Koshari');
});

test('the switch in the header brings the Arabic page back', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();
  await page.locator('#lang-toggle').click();
  await expect(page.getByRole('heading', { name: 'المنيو' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');
  await page.locator('#lang-toggle').click();
  await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dir)).toBe('ltr');
});

test('a dish goes into the cart and the cart shows subtotal, VAT and delivery', async ({ page }) => {
  await page.goto('/');

  await page.locator('article.dish [data-add]').first().click();
  await expect(page.locator('#cartCount')).toHaveText('1');

  await page.locator('#tabbar button[data-tab="cart"]').click();
  await expect(page.getByRole('heading', { name: 'Cart' })).toBeVisible();

  const totals = page.locator('.totals');
  await expect(totals.filter({ hasText: 'VAT' })).toBeVisible();
  await expect(page.locator('.totals.grand')).toContainText('EGP');
  await expect(page.locator('#place')).toBeEnabled();
});

test('the cart survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.locator('article.dish [data-add]').first().click();
  await page.reload();
  await expect(page.locator('#cartCount')).toHaveText('1');
});

test('a customer places an order and then tracks it', async ({ page }) => {
  await page.goto('/');

  // two of the first dish, so the cart clears the minimum order on its own when the dish allows it
  const add = page.locator('article.dish [data-add]').first();
  await add.click();
  await add.click();

  await page.locator('#tabbar button[data-tab="cart"]').click();
  await page.locator('#cname').fill('عميل تجريبي');
  await page.locator('#cphone').fill('01012345678');
  await page.locator('#caddr').fill('شارع 9، عمارة 12، الدور 3');

  const place = page.locator('#place');
  if (!(await place.isEnabled())) {
    // below the minimum order: pickup has no minimum, and the button is the thing that says so
    await expect(page.locator('.err')).toContainText('Minimum order');
    await page.locator('#zone').selectOption('pickup');
  }
  await expect(place).toBeEnabled();
  await place.click();

  await expect(page.getByRole('heading', { name: /طلب ZF-/ })).toBeVisible();
  await expect(page.locator('.timeline li.current')).toContainText('Order received');
  await expect(page.locator('#cartCount')).toHaveText('0');
});

test('a phone number the API refuses is shown to the customer, not swallowed', async ({ page }) => {
  await page.goto('/');
  const add = page.locator('article.dish [data-add]').first();
  await add.click();
  await add.click();

  await page.locator('#tabbar button[data-tab="cart"]').click();
  await page.locator('#cname').fill('عميل تجريبي');
  await page.locator('#cphone').fill('123');
  await page.locator('#caddr').fill('شارع 9، عمارة 12');
  const place = page.locator('#place');
  if (!(await place.isEnabled())) await page.locator('#zone').selectOption('pickup');
  await place.click();

  await expect(page.locator('.err')).toContainText('mobile number');
});

test('the kitchen board shows the active order, and a locked deployment refuses the move', async ({ page, request }) => {
  // one order to work with, created through the API the page itself calls
  const menu = await request.get('/api/menu');
  const dishes = (await menu.json()).dishes as { id: number; price: number }[];
  const dish = dishes[0];
  const qty = Math.max(1, Math.ceil(60 / dish.price));
  const created = await request.post('/api/orders', {
    data: {
      items: [{ dish_id: dish.id, qty }],
      zone: 'pickup',
      customer_name: 'مطبخ تجريبي',
      phone: '01098765432',
      address: '',
    },
  });
  expect(created.status()).toBe(201);
  const order = (await created.json()).order as { public_id: string };

  // Is this deployment locked? A move with no target state answers 409 on an open deployment
  // and 401 when ZAAFFARAN_STAFF_KEY is set, which is exactly the difference to test around.
  const probe = await request.post(`/api/status?id=${encodeURIComponent(order.public_id)}`, { data: { to: '' } });
  const locked = probe.status() === 401;
  expect([401, 409]).toContain(probe.status());

  await page.goto('/?tab=kitchen');
  await expect(page.getByRole('heading', { name: 'Kitchen' })).toBeVisible();
  const card = page.locator('.kcard', { hasText: order.public_id });
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'Start preparing' })).toBeVisible();

  if (locked) {
    // The kitchen screen is staff-only here: the page still shows the board, and the move it
    // offers is refused by the API. Both halves are the product's behaviour, so both are checked.
    const refused = await request.post(`/api/status?id=${encodeURIComponent(order.public_id)}`, { data: { to: 'preparing' } });
    expect(refused.status()).toBe(401);
    await card.getByRole('button', { name: 'Start preparing' }).click();
    await expect(page.locator('.toast')).toContainText('kitchen key');
  } else {
    await card.getByRole('button', { name: 'Start preparing' }).click();
    await expect(page.locator('.kcard', { hasText: order.public_id })).toContainText('Being prepared');
  }
});

test('the kitchen prints a 58mm ticket for one order', async ({ page, request }) => {
  // window.print blocks on a real printer dialog, so the test watches the ticket itself and
  // counts that the print was asked for, which is the part the page owns.
  await page.addInitScript(() => {
    (window as unknown as { print: () => void }).print = () => {
      const w = window as unknown as { __printed?: number };
      w.__printed = (w.__printed || 0) + 1;
    };
  });
  const menu = await request.get('/api/menu');
  const dishes = (await menu.json()).dishes as { id: number; price: number }[];
  const dish = dishes[0];
  const qty = Math.max(1, Math.ceil(60 / dish.price));
  const created = await request.post('/api/orders', {
    data: {
      items: [{ dish_id: dish.id, qty }], zone: 'pickup',
      customer_name: 'عميل التذكرة', phone: '01012345678', address: '',
    },
  });
  expect(created.status()).toBe(201);
  const order = (await created.json()).order as { public_id: string };

  await page.goto('/?tab=kitchen');
  const card = page.locator('.kcard', { hasText: order.public_id });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Print the ticket' }).click();

  const ticket = page.locator('#ticket');
  await expect(ticket).toBeVisible();
  await expect(ticket).toContainText(order.public_id);      // the number the kitchen calls out
  await expect(ticket).toContainText('01012345678');         // the phone to call back
  await expect(ticket).toContainText('× ' + qty);            // the quantity to cook
  await expect(ticket).toContainText('Zaafaran');
  expect(await page.evaluate(() => (window as unknown as { __printed?: number }).__printed)).toBe(1);
});

test('the status page renders the nine-point standard', async ({ page }) => {
  const response = await page.goto('/status');
  expect(response?.status()).toBe(200);
  await expect(page.locator('section.sec')).toHaveCount(9);
  await expect(page.locator('body')).toContainText('A real database and a real API');
  await expect(page.locator('.badge')).toContainText(/All checks passing|Some items pending/);
});

test('the health endpoint answers from the database', async ({ request }) => {
  const res = await request.get('/api/health');
  expect([200, 503]).toContain(res.status());
  const body = await res.json();
  expect(body.checks.db).toBeTruthy();
  expect(body.request_id).toMatch(/^[0-9a-f]{32}$/);
});

test('the favicon the browser asks for is a real file', async ({ page }) => {
  const response = await page.request.get('/favicon.ico');
  expect(response.status()).toBe(200);
  // the bytes are what prove it is an icon; the header alone differs by host and proves nothing
  const body = await response.body();
  expect(body.length).toBeGreaterThan(200);
  expect(body.subarray(0, 4).toString('hex')).toBe('00000100');
});
