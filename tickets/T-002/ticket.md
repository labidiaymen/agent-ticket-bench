# T-002: Let customers cancel part of an order

**Type:** feature
**Priority:** high
**Reporter:** customer support

## Context

Today a customer can only cancel a whole order, and only before anything has shipped.
Support gets several requests a day like "I ordered four mugs, please cancel two" or
"the first parcel arrived, I no longer want the rest". Agents handle these by hand: they
issue a refund in the payment provider's dashboard and adjust stock in a spreadsheet. The
refunds are often wrong, because the customer loses a quantity discount when they keep
fewer units, and the stock goes back to the wrong warehouse.

We want the service to support partial cancellation directly.

## What the customer can do

On an order that is **confirmed** or **partially shipped**, the customer can cancel some
quantity of one or more lines in a single request. Only units that have not shipped yet
can be cancelled.

## Acceptance criteria

1. **Stock.** Each cancelled unit goes back to the warehouse it was reserved from. When a
   line's reservation spans several warehouses, units are given back in the reverse order
   of allocation: the warehouse that was allocated last gives back first. Units that have
   already shipped are never released.

2. **Price.** The order is priced again on what the customer keeps (units already shipped
   plus units still to ship), with the unit prices the order was confirmed with, the
   current promotions and the order's tax region. A line that drops below a promotion's
   quantity threshold loses that discount. The order's price breakdown and total become the
   new ones.

3. **Refund.** The refund is the order's current total minus its new total, tax included,
   computed with the service's existing pricing and rounding rules (no separate rounding of
   the refund). It is paid through the payment gateway as a refund on the order's payment.
   A second partial cancellation on the same order refunds against the total left after the
   first. If the refund comes to zero, the gateway is not called.

4. **Events.** One `OrderLinesCancelled` event is published per successful request. It
   carries the order id, the cancelled lines (SKU and quantity, in the order of the
   request), the refund, and the order's new total. The existing events keep their meaning
   and are still emitted for the changes they describe: `StockReleased` for each warehouse
   that gets units back, and `PaymentRefunded` for the refund. A cancellation that leaves
   units to ship emits nothing else.

5. **Status.**
   - If units remain to ship, the status does not change.
   - If nothing remains to ship and nothing was ever shipped, the order becomes
     `CANCELLED` and an `OrderCancelled` event is published with the refund of this
     request.
   - If nothing remains to ship but some units were shipped, the order becomes `SHIPPED`
     and an `OrderShipped` event is published.
   - `OrderCancelled` or `OrderShipped` is published after `OrderLinesCancelled`.

6. **Ordered quantity.** A line's ordered quantity does not change. The cancelled quantity
   is tracked separately. Shipping afterwards only allows the units that are neither shipped
   nor cancelled, and the order becomes `SHIPPED` once those are shipped.

7. **Refusals.** Requests are checked as a whole. A refused request changes nothing: no
   stock moves, no refund is made, no event is published, the order is untouched, even if
   other lines in the same request were valid. Errors use the service's existing domain
   exception with these codes:

   | Situation | Code |
   |---|---|
   | Order is a draft, cancelled or shipped | `INVALID_ORDER_STATE` |
   | A SKU is not on the order | `ORDER_LINE_NOT_FOUND` |
   | A quantity is zero or negative | `INVALID_QUANTITY` |
   | More units than the line still has (ordered minus already cancelled) | `CANCEL_EXCEEDS_REMAINING` (new) |
   | Within that, more units than are left to ship, i.e. the request would cancel shipped units | `CANCEL_SHIPPED_UNITS` (new) |
   | The gateway declines the refund | the gateway's `PAYMENT_DECLINED`, unchanged |

   In C# the codes follow the enum's PascalCase naming (`InvalidOrderState`,
   `OrderLineNotFound`, `InvalidQuantity`, `PaymentDeclined`).

   Example: a line of 4 with 2 shipped and 0 cancelled. Cancelling 3 is
   `CANCEL_SHIPPED_UNITS`. Cancelling 5 is `CANCEL_EXCEEDS_REMAINING`.

8. **Whole-order cancel.** The existing cancel of a whole confirmed order keeps working
   after a partial cancellation and refunds only what is left of the payment.

## Contract

The acceptance tests call the service through these names. Use them exactly.

| | Java | C# | JavaScript |
|---|---|---|---|
| Operation | `Money OrderService.cancelLines(String orderId, List<LineCancellation> cancellations)` returns the refund | `Money OrderService.CancelLines(string orderId, IReadOnlyList<LineCancellation> cancellations)` returns the refund | `orderService.cancelLines(orderId, cancellations)` returns the refund as `Money` |
| Request line | `record LineCancellation(String sku, int quantity)` in package `dev.orderhub.orders` | `sealed record LineCancellation(string Sku, int Quantity)` in namespace `OrderHub.Orders` | plain object `{ sku, quantity }` |
| Event | `record OrderLinesCancelled(String orderId, List<LineCancellation> lines, Money refund, Money newTotal)` in `dev.orderhub.orders`, a `DomainEvent` | `sealed record OrderLinesCancelled(string OrderId, IReadOnlyList<LineCancellation> Lines, Money Refund, Money NewTotal)` in `OrderHub.Orders`, an `IDomainEvent` | event object with `type: 'OrderLinesCancelled'`, `orderId`, `lines` (array of `{ sku, quantity }`), `refund`, `newTotal` |
| Cancelled units | `OrderLine.cancelledQuantity()` | `OrderLine.CancelledQuantity` | `orderLine.cancelledQuantity` |
| Error codes | `ErrorCode.CANCEL_EXCEEDS_REMAINING`, `ErrorCode.CANCEL_SHIPPED_UNITS` | `ErrorCode.CancelExceedsRemaining`, `ErrorCode.CancelShippedUnits` | `ErrorCode.CANCEL_EXCEEDS_REMAINING`, `ErrorCode.CANCEL_SHIPPED_UNITS` |

The rest of the public API (`unshippedQuantity`, `total`, `pricing`, stock queries,
payment queries, the event recorder) keeps its current names and meaning.

## Out of scope

- Cancelling a whole partially shipped order in one call (customers use partial
  cancellation for that).
- Returns of shipped goods.
- A request that names the same SKU twice.
- Promotions that would make a smaller order cost more; the configured ones never do.
- Notifications to the customer.
