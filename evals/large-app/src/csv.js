const cell = (value) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (rows) => rows.map((cells) => cells.map(cell).join(',')).join('\r\n') + '\r\n';

// Simple comma separated input without quoting, as the warehouse system writes it.
export const parseCsv = (text) =>
  text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => line.split(',').map((c) => c.trim()));
