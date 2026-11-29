// Storefront orders that were started but not paid (or were refunded) don't count as sales.
const NOT_REVENUE_STATUSES = ['Pending Payment', 'Payment Pending', 'Payment Review', 'Refunded'];

export function countsAsRevenue(order: { status?: string }): boolean {
  return !NOT_REVENUE_STATUSES.includes(order?.status || '');
}
