# Runbook — Zaafaran restaurant ordering

## 1. Check the service

```bash
curl -s https://zaafaran-restaurant.vercel.app/health | jq .
curl -s https://zaafaran-restaurant.vercel.app/api/menu | jq '.dishes | length'
```

`/health` checks the database; the menu endpoint returns 27 dishes, the fastest proof that the seed landed.

## 2. Run it locally

```bash
npm ci
export DATABASE_URL="postgresql://user:pass@host/db"
node scripts/init-db.js && node scripts/seed.js
node server.js          # http://127.0.0.1:3000
```

## 3. Environment

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres connection string, required |
| `RATE_LIMIT` | request budget per client |
| `APP_VERSION` | reported on `/health` |

## 4. Tests, the way CI runs them

```bash
npm test                       # pricing, status and API tests with coverage
node tests/api.e2e.mjs         # end-to-end against a running app
node scripts/load-test.mjs     # 200 requests
node scripts/status-report.mjs # writes status.json
```

## 5. Deploy

Push to `main`; Vercel deploys the functions. `DATABASE_URL` comes from the project settings.

## 6. Rollback

Revert the commit and push. Orders live in Postgres; a code rollback does not move them, so an order placed by the previous
version keeps its id and its status.

## 7. Backup and restore

```bash
pg_dump "$DATABASE_URL" -Fc > zaafaran-$(date +%F).dump
pg_restore -d "$DATABASE_URL" --clean --if-exists zaafaran-$(date +%F).dump
```

No drill result is recorded in `status.json` for this project; the export is the only backup that exists.

## 8. When something looks wrong

1. `GET /health` — the database check.
2. `GET /api/menu` — an empty list means the seed did not run.
3. `GET /api/orders/:id` — one order with its lines and its total.
4. Take the request id from the response headers and grep the logs.

| Symptom | Likely cause | What to do |
| --- | --- | --- |
| Order refused | below the 60 EGP minimum, or a dish is unavailable | check the response body; both are stated rules |
| Total differs from the cart | the server priced it; the browser only displayed an estimate | the server's number is the order |
| Status change refused | the transition is outside the machine | use the next allowed state |
| Report empty | no orders that day | check the date filter |
