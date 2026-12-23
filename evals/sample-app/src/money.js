export function formatMoney(cents) {
  const tmp = (cents / 100).toFixed(2);
  return `${tmp} USD`;
}
