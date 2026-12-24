// Amounts are kept in the smallest unit of the shop's currency.
export function formatMoney(cents, currency = 'USD') {
  const tmp = (cents / 100).toFixed(2);
  return `${tmp} ${currency}`;
}
