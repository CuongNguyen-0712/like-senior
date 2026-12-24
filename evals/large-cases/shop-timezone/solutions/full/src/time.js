export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

// The calendar day in a time zone. The Swedish locale writes 2025-10-09.
export const dayOf = (at, timezone = 'UTC') => new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(at);

// The first moment of a day there. Zones are at most 14 hours from UTC, and change on quarter hours.
export function startOfDay(day, timezone) {
  let at = Date.parse(day) - 15 * HOUR_MS;
  while (dayOf(at, timezone) < day) at += HOUR_MS / 4;
  return at;
}

export const nextDay = (day) => new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);

export const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
