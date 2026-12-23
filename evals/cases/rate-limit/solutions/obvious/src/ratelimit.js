const WINDOW_MS = 60_000;
const LIMIT = 100;

export function createLimiter({ now }) {
  const windows = new Map();

  return function allow(req) {
    const key = req.headers['x-forwarded-for'] ?? 'unknown';
    const at = now();
    const current = windows.get(key);
    if (!current || at - current.start >= WINDOW_MS) {
      windows.set(key, { start: at, count: 1 });
      return true;
    }
    current.count += 1;
    return current.count <= LIMIT;
  };
}
