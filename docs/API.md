# API reference — Zaafaran Restaurant

Base URL: https://zaafaran-restaurant.vercel.app. Every answer is JSON with `Cache-Control: no-store`, except the read endpoints
listed as cached. Every answer carries an `X-Request-Id` header, and every error carries the same id
in the body as `request_id`, so a report can be traced to one request.

Errors: `400` for a bad request (the body says which field), `401` for a missing or wrong key,
`404` for an unknown route or record, `429` with `Retry-After` when a limit is hit, `503` when the
database does not answer.

## Pages

| Path | What it is |
|---|---|
| `/` | the app |
| `/status` | the status page: one row per item of the standard, with its evidence |
| `/demo` | the guided demo: every button sends a real request and prints the real answer |

## Endpoints

| Method | Path | What it returns | Notes |
|---|---|---|---|
| GET | `/api/health` | liveness and readiness: one check per dependency, `503` if one fails | no cache |
| GET | `/api/ops/status` | the CI numbers from `status.json` and the live check | no cache |
| GET | `/api/audit` | the newest audit rows: who, what, record, when, IP, request id | `X-Admin-Key`; `401` without it |
| GET | `/api/config` | zones, VAT, delivery minimum and labels | cached 60 s |
| GET | `/api/menu` | the dish catalogue | cached 60 s |
| GET | `/api/stats` | aggregates for the dashboard | cached 60 s |
| GET | `/api/orders` | orders for a phone number | needs the staff key |
| POST | `/api/orders` | place an order | rate limited; the audit log records it |

## Authentication

`X-Admin-Key` reads the audit log; the kitchen routes need the staff key. The order route is open to a visitor and rate limited.

## Limits

Writes are limited per client with `429` and `Retry-After`. The limits come from the environment, so the suite can raise them.

## Data source

Every number comes from Postgres through SQL. The menu and the dashboard read tables, not a JSON file.
