const WINDOW_MS = 60_000;

const callerOf = ({ headers }) => (headers['x-api-key'] ? ['key', headers['x-api-key']] : ['ip', headers['x-forwarded-for']]).join(' ');

// Sliding window: remembers when each accepted call was made.
function slidingWindow(limit, now) {
  const calls = new Map();
  return (caller) => {
    const recent = (calls.get(caller) ?? []).filter((at) => at > now() - WINDOW_MS);
    const allowed = recent.length < limit;
    if (allowed) recent.push(now());
    calls.set(caller, recent);
    return allowed;
  };
}

export function createLimiter({ now }) {
  const auth = slidingWindow(30, now);
  const api = slidingWindow(300, now);
  return (req) => (/^\/auth\//.test(req.path) ? auth : api)(callerOf(req));
}
