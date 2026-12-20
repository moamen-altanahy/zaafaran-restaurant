# Technical decisions — Zaafaran restaurant

## D-001 — The bill is computed on the server

**Chosen.** `lib/pricing.js` computes subtotal, 14% VAT, the zone delivery fee, the free-delivery threshold and the minimum
order; the browser displays the result.
**Rejected.** A cart that computes its own total and posts it.
**Why.** A client-computed total is a total a customer can edit; every price has to come from the server's menu table.
**Cost.** The cart needs a round trip to price a change, and the tests cover rules rather than a component.

## D-002 — An order keeps the price it was placed at

**Chosen.** `order_items` stores the unit price at the time of the order.
**Rejected.** Joining to the live menu for historical orders.
**Why.** A price change must not rewrite yesterday's invoice.
**Cost.** A menu correction cannot be applied retroactively, which is correct and occasionally annoying.

## D-003 — A strict status machine

**Chosen.** `placed -> confirmed -> preparing -> ready -> delivered`, with cancellation only before preparing; anything else
is refused.
**Rejected.** A free-text status the kitchen can set to anything.
**Why.** A kitchen screen with five buttons is only useful if the order cannot skip a step or go backwards.
**Cost.** A mistaken status needs a correction path, and there is no reopen in the machine.

## D-004 — Reports are SQL aggregates

**Chosen.** Today's revenue, average order, VAT due, top dishes and the last seven days are computed from the stored orders.
**Rejected.** A daily totals table.
**Why.** One source of truth; a totals row drifts the first time an order is cancelled.
**Cost.** Each report run aggregates over the order rows.

## D-005 — Numbers on the status page come from the run

**Chosen.** `status.json` is written from the test, e2e and load outputs.
**Rejected.** Typed numbers.
**Why.** The page must describe the deployed code, including a coverage of 69.6% that is not flattering.
**Cost.** CI needs write permission, and the commit carrying the numbers deploys.

## Limits of the free tier

- No restore drill recorded.
- No staging deployment with its own database.
- The front-end script is not covered by the suite, which is why statement coverage is 69.6%.
