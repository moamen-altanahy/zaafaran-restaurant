# زعفران — نظام طلبات مطعم (Zaafaran Restaurant Ordering System)

نظام طلبات كامل لمطعم: منيو، سلة، حساب الفاتورة على السيرفر، حفظ الطلبات في PostgreSQL، شاشة مطبخ لتغيير حالة الطلب، وتقرير مبيعات يومي.

**Live:** https://zaafaran-restaurant.vercel.app

## What is real here

- **Menu data:** 27 dishes with real names, ingredient lists and photos from [TheMealDB](https://www.themealdb.com/) (open recipe database, ids kept in `data/dishes.json`). Prices are the restaurant's own price list in EGP.
- **Money maths runs on the server**, never in the browser: subtotal, 14% VAT, delivery fee by zone, free delivery over 300 EGP, minimum order 60 EGP. All in `lib/pricing.js` and covered by `tests/pricing.test.js`.
- **Orders are rows in PostgreSQL** (`orders`, `order_items`), with a real sequence-generated public id (`ZF-YYMMDD-0001`) and a strict status machine (`lib/status.js`, `tests/status.test.js`).
- **Reports are SQL aggregates** over the stored orders (today's revenue, average order, VAT due, top dishes, last 7 days), not hardcoded numbers.
- The cart survives a reload (localStorage); the order survives everything else (Postgres).

## Stack

Node.js 22 serverless functions on Vercel + PostgreSQL (Neon) + vanilla HTML/CSS/JS front end (no build step).

## Run locally

```bash
npm install
export DATABASE_URL="postgresql://.../zaafaran?sslmode=require"
npm run db:init && npm run db:seed
npm run dev            # http://localhost:3000
npm test               # pricing + status tests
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
