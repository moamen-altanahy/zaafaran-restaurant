# Architecture — Zaafaran restaurant ordering

**What it is.** A full ordering system for a restaurant: menu, cart, a bill computed on the server, orders stored in
PostgreSQL, a kitchen screen that moves an order through its states, and a daily sales report. The menu is 27 dishes with
real names, ingredient lists and photos from TheMealDB; the prices are the restaurant's own list in EGP.

**Live.** https://zaafaran-restaurant.vercel.app · **Code.** https://github.com/moamen-altanahy/zaafaran-restaurant

## Components

| Layer | Technology | Why |
| --- | --- | --- |
| Money rules | `lib/pricing.js`, pure functions | subtotal, 14% VAT, delivery by zone, free delivery over 300 EGP and a 60 EGP minimum are what a customer argues about |
| Order states | `lib/status.js` | a strict state machine, so an order cannot go backwards |
| API | Node 22 serverless functions (`api/`) plus `server.js` locally | one deploy unit per route, a plain server for the tests |
| Data | PostgreSQL (Neon) | orders, their lines and the stock they consume |
| Frontend | vanilla HTML/CSS/JS, no build step | one deploy, works on a phone; the cart lives in localStorage and the order lives in Postgres |

## Pricing rules

```
subtotal        sum of line price x quantity, priced on the server from its own menu table
VAT             14% of the subtotal
delivery fee    by zone, free above 300 EGP
minimum order   60 EGP
order id        ZF-YYMMDD-0001, from a sequence
status          placed -> confirmed -> preparing -> ready -> delivered, cancelled only before preparing
```

## Data model

| Table | Carries |
| --- | --- |
| `dishes` | name, description, ingredients, photo, price, availability |
| `orders` | public id, customer, zone, subtotal, VAT, delivery, total, status |
| `order_items` | dish, quantity, unit price at the time of the order |
| `audit_log` | writes, with the request id |
| `error_events` | browser and server errors |

Invariants: the total is computed on the server and the browser only displays it; an order keeps the unit price it was
placed at; a status change outside the machine is refused; reports are SQL aggregates over stored orders.

## Routes

- `GET /api/menu`, `POST /api/orders`, `GET /api/orders/<public-id>`, `POST /api/orders/:id/status`
- `GET /api/reports/daily`, `GET /health`, `GET /status`, `POST /api/errors`, `GET /api/errors/summary`

## Where the numbers on the status page come from

CI runs the pricing and status tests plus the API tests with coverage, starts the app, runs the end-to-end script and the
load test (200 requests), then writes `status.json`, which `/status` renders. The committed run records 52 tests passed, 0
failed, coverage of 69.64% statements (66.66% branches) and a p95 of 26.7 ms over 200 requests with 0 errors.

## Known limits

- **The live URL is not serving right now.** `https://zaafaran-restaurant.vercel.app` answered HTTP 404 from Vercel on
  20 December 2026 at 02:17 EET (server: Vercel, body: "not found"). The project exists but no deployment answers on that
  hostname, so the link must not be presented as live until it is rebuilt and checked.

- Coverage is 69.6% on statements; the front-end script is not covered by the suite.
- No restore drill recorded for the database.
- Dish photos and names come from TheMealDB; the price list is the restaurant's own, and the restaurant is a demo brand.
- No staging deployment with its own database.
