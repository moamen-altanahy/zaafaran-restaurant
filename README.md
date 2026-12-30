# زعفران — نظام طلبات مطعم (Zaafaran Restaurant Ordering System)

نظام طلبات كامل لمطعم: منيو، سلة، حساب الفاتورة على السيرفر، حفظ الطلبات في PostgreSQL، شاشة مطبخ لتغيير حالة الطلب، وتقرير مبيعات يومي.

**Live:** https://zaafaran-restaurant.vercel.app

[![CI](https://github.com/moamen-altanahy/zaafaran-restaurant/actions/workflows/ci.yml/badge.svg)](https://github.com/moamen-altanahy/zaafaran-restaurant/actions/workflows/ci.yml)
[![Jest](https://img.shields.io/badge/tests-Jest%20%2B%20Playwright-2ea44f)](https://github.com/moamen-altanahy/zaafaran-restaurant/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/source-TypeScript-3178c6)](https://github.com/moamen-altanahy/zaafaran-restaurant/tree/main/src)


## What is real here

- **Menu data:** 27 dishes with real names, ingredient lists and photos from [TheMealDB](https://www.themealdb.com/) (open recipe database, ids kept in `data/dishes.json`). Prices are the restaurant's own price list in EGP.
- **Money maths runs on the server**, never in the browser: subtotal, 14% VAT, delivery fee by zone, free delivery over 300 EGP, minimum order 60 EGP. All in `src/lib/pricing.ts` and covered by `tests/pricing.test.ts`.
- **Orders are rows in PostgreSQL** (`orders`, `order_items`), with a real sequence-generated public id (`ZF-YYMMDD-0001`) and a strict status machine (`src/lib/status.ts`, `tests/status.test.ts`).
- **Reports are SQL aggregates** over the stored orders (today's revenue, average order, VAT due, top dishes, last 7 days), not hardcoded numbers.
- The cart survives a reload (localStorage); the order survives everything else (Postgres).

## Stack

TypeScript on Node.js 22 (serverless functions on Vercel) + PostgreSQL (Neon) + a typed browser script.
No framework: the source is `src/` and `tsc` compiles it to the paths the host already serves
(`api/`, `lib/`, `status/`, `ui.js`, `server.js`).

## TypeScript and tests

- **Source:** every server file and the browser script are TypeScript in `src/`, compiled with
  `tsc --strict`. `npm run typecheck` checks the types, `npm run build` writes the compiled tree.
  The compiled files are committed, so what the host serves is exactly what the compiler produced.
- **Unit and integration tests:** Jest (`tests/*.test.ts`) runs against the TypeScript source through
  ts-jest: pricing arithmetic, the order state machine, the signed tokens, the request hardening,
  the API's headers and refusals, and the status page's rows.
- **Browser tests:** Playwright (`tests/e2e/web.spec.ts`) drives the real app against a real
  PostgreSQL: menu from the database, search, cart totals, placing an order, tracking it, the
  kitchen board moving it, and the status page.
- **CI:** `.github/workflows/ci.yml` type-checks, builds, runs Jest with coverage, seeds a Postgres
  service, starts the app, runs the API suite, then the Playwright suite, and writes the counts into
  `status.json`, which the deployed status page reads.

## Run locally

```bash
npm install
export DATABASE_URL="postgresql://.../zaafaran?sslmode=require"
npm run db:init && npm run db:seed
npm run dev            # http://localhost:3000
npm run typecheck      # TypeScript, no emit
npm run build          # compile src/ to the served paths
npm test               # Jest unit and integration tests
npx playwright install chromium && npm run test:e2e   # browser suite (needs a seeded database)
node scripts/verify-live.js http://localhost:3000
```

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/menu` | Menu with prices and ingredients |
| GET | `/api/config` | Zones, VAT rate, delivery rules |
| POST | `/api/orders` | Creates an order (server recomputes every price) |
| GET | `/api/orders/:publicId` | Order status and lines |
| POST | `/api/orders/:publicId/status` | Advance the order (`new → preparing → ready → delivered`, cancel allowed before `ready`) |
| GET | `/api/orders?scope=active` | Kitchen board |
| GET | `/api/stats` | Today's revenue, VAT, average order, top dishes, 7-day series |

## Screens

Menu with category filter and search · cart with delivery zones and live totals · order tracking timeline · kitchen board · daily reports.

## Notes

- `scripts/verify-live.js` is the end-to-end check used after every deploy: it places a real order, walks it through the kitchen states, and asserts the report totals include it.
- Prices, VAT rate and delivery fees are configuration for this restaurant, not market data.

## Design and security decisions
- **No UI framework:** five screens share one state object and a `render()` function, which keeps the bundle small. The trade-off is that every value placed in HTML must be escaped by hand.
- **Escaping:** customer input shown on the kitchen board goes through `esc()` to prevent stored XSS (`tests/escape.test.ts`).
- **One stylesheet, shared tokens:** colours and radii are CSS variables, with dark mode, visible focus and 44px touch targets.
- **Layout:** the kitchen is a board grouped by order status; the menu keeps a cart bar with the running total in view.
