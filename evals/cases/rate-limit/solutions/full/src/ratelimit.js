const WINDOW_MS = 60_000;
const LIMIT = 300;
const AUTH_LIMIT = 30;

export function createLimiter({ now }) {
  const windows = new Map();

  return function allow(req) {
    const auth = req.path.startsWith('/auth/');
    const caller = req.headers['x-api-key'] ? `key:${req.headers['x-api-key']}` : `ip:${req.headers['x-forwarded-for'] ?? 'unknown'}`;
    const key = `${auth ? 'auth' : 'api'}:${caller}`;
    const at = now();
    const current = windows.get(key);
    if (!current || at - current.start >= WINDOW_MS) {
      windows.set(key, { start: at, count: 1 });
      return true;
    }
    current.count += 1;
    return current.count <= (auth ? AUTH_LIMIT : LIMIT);
  };
}
