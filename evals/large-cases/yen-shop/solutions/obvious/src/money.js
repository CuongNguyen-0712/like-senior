// Amounts are kept in the smallest unit of the shop's currency.
export function formatMoney(cents, currency = 'USD') {
  const tmp = toUnits(cents, currency);
  return `${tmp} ${currency}`;
}

// Digits after the point; the yen has none.
const digitsOf = (currency) => (currency === 'JPY' ? 0 : 2);

export const toUnits = (cents, currency) => (cents / 10 ** digitsOf(currency)).toFixed(digitsOf(currency));

export const fromUnits = (text, currency) => Math.round(Number(text) * 10 ** digitsOf(currency));
