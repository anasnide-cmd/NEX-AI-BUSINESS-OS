# Product names, payment status and sales reports

This explains what changed in the order data, and how to copy it into another copy of the app
(for example the live store built in AI Studio) and its AI connector.

## Order data

Every order now saves:

| Field | Type | Meaning |
|---|---|---|
| `lineItems` | array of `{ productId, name, sku, quantity, unitPrice }` | The products on the order. `name` and `sku` are copied from the product when the order is made, so renaming or deleting a product later doesn't blank old orders. |
| `items` | string | Readable summary, e.g. `2× Oud Royale, 1× Musk`. Kept for older screens. |
| `paymentStatus` | `Paid` \| `Unpaid` \| `Partial` \| `Refunded` | Whether the customer has paid. Separate from `status`, which stays the fulfilment status (Pending, Processing, Shipped, Completed, Cancelled). |
| `amountPaid` | number (RM) | Money received. Equals `total` when Paid, 0 when Unpaid, the part paid when Partial. |
| `paidAt` | ISO string | When it was marked Paid. |
| `customerPhone` | string | Optional; used for the WhatsApp reminder link. |
| `subtotal`, `shippingFee`, `currency: 'MYR'`, `source: 'manual' \| 'storefront'` | | |

Amount owed = `total - amountPaid` for Unpaid and Partial orders that are not Cancelled.

### Older orders

Orders saved before this change have no `paymentStatus`. `paymentStatusOf()` in `src/lib/orders.ts` works it out:

1. `status` Refunded → Refunded. `status` Paid or a `paidAt` → Paid.
2. Unfinished online checkout (`Pending Payment`, `Payment Pending`, `Payment Review`) → Unpaid, but not counted as owed.
3. Notes containing "belum bayar", "hutang", "unpaid", "not paid" and similar → Unpaid.
4. Anything else → Paid (old manual orders were logged after the sale).

Old orders whose products were saved with an empty name stay unnamed; the reports page counts them and
leaves them out of best sellers. There is no reliable way to recover the name unless each order had one product
and its price matches only one product.

## Sales reports (`/dashboard/reports`)

All figures come from `salesReport()` in `src/lib/orders.ts`, in Malaysia time (Asia/Kuala_Lumpur):

- **Revenue**: total of orders that are real sales, whether paid yet or not. Cancelled, Refunded and unfinished online checkouts are excluded.
- **Collected / still owed**: revenue split by `amountPaid`.
- **Average order value**: revenue ÷ number of orders.
- **Best sellers**: units and revenue per product (by `productId`, else name).
- **Repeat customers**: named customers (matched by email, then phone, then name) with more than one order. Walk-in orders with a placeholder name ("Customer NDT walkin", "Walk-in", "Guest") and no phone don't count as customers.
- **Revenue per day** (last 30 days) and **per month** (last 12 months).

## AI connector (MCP) changes to make in the live store

The connector isn't in this repository, so these need adding where it lives:

1. `list_orders`: return each item's `name`, `sku` and `productId` from `lineItems`, plus the order's `paymentStatus`, `amountPaid` and `amountOwed`. Add an optional `paymentStatus` filter (`Paid`, `Unpaid`, `Partial`, `Owes money`).
2. New `update_order_payment(orderId, paymentStatus, amountPaid?)`: sets `paymentStatus`, `amountPaid` (total when Paid, 0 when Unpaid) and `paidAt` when Paid. Scope: `orders`.
3. New `list_debtors()`: customers who owe money, with amount and order ids (same logic as `debtors()`).
4. New `get_sales_report(period: 'this_month' | 'last_30_days' | 'last_12_months' | 'all')`: returns the `salesReport()` result.
5. When the connector or the app creates an order, save `lineItems` with the product's name and SKU, never an empty name.

## Prompt for AI Studio

> In orders, save a `lineItems` array where each item has `productId`, `name`, `sku`, `quantity` and `unitPrice`, copying name and SKU from the chosen product. Add `paymentStatus` (Paid, Unpaid, Partial, Refunded) and `amountPaid` to orders, separate from the fulfilment `status`. On the Orders page show product names, a payment badge that opens a "record payment" dialog, and a banner with the total owed and who owes it, with a WhatsApp reminder link. Add a Sales Reports page with revenue per day (30 days) and per month (12 months), average order value, best-selling products, repeat customers and money still owed, in RM and Malaysia time. Treat old orders with notes like "belum bayar" as Unpaid. Use the logic in `src/lib/orders.ts` from the NEX-AI-BUSINESS-OS repo.
