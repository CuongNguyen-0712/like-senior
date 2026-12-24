// Amounts are kept in the smallest unit of the shop's currency.
export function formatMoney(cents, currency = 'USD') {
  const tmp = plain(cents, currency);
  return `${tmp} ${currency}`;
}

export const unit = (currency) => 10 ** new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;

export const plain = (cents, currency) => (unit(currency) === 1 ? String(cents) : (cents / unit(currency)).toFixed(2));
