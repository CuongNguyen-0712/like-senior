import { login, logout, refresh } from './auth.js';
import { HttpError, json } from './http.js';
import { imageTool as defaultImageTool } from './image.js';
import { createExport, getExport } from './exports.js';
import { createOrder, exportOrdersCsv, getOrder, listOrders } from './orders.js';
import { createLimiter } from './ratelimit.js';
import { searchProducts } from './search.js';
import { createUpload, getUpload } from './uploads.js';

const routes = [
  ['POST', /^\/auth\/login$/, login],
  ['POST', /^\/auth\/refresh$/, refresh],
  ['POST', /^\/auth\/logout$/, logout],
  ['GET', /^\/products$/, searchProducts],
  ['POST', /^\/orders$/, createOrder],
  ['GET', /^\/orders$/, listOrders],
  ['GET', /^\/orders\/export\.csv$/, exportOrdersCsv],
  ['GET', /^\/orders\/([^/]+)$/, getOrder],
  ['POST', /^\/orders\/exports$/, createExport],
  ['GET', /^\/orders\/exports\/([^/]+)$/, getExport],
  ['POST', /^\/uploads$/, createUpload],
  ['GET', /^\/uploads\/([^/]+)$/, getUpload],
];

function parseBody(rawBody) {
  if (rawBody.length === 0) return undefined;
  try {
    return JSON.parse(rawBody);
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

export function createApp({ db, now = Date.now, config = {}, imageTool = defaultImageTool }) {
  const ctx = { db, now, config, imageTool };
  const allow = createLimiter({ now });

  async function dispatch(request) {
    const req = { ...request, query: request.query ?? {}, headers: request.headers ?? {}, rawBody: request.rawBody ?? Buffer.alloc(0) };
    if (!allow(req)) throw new HttpError(429, 'too_many_requests');
    for (const [method, pattern, handler] of routes) {
      const match = method === req.method && pattern.exec(req.path);
      if (!match) continue;
      req.body = parseBody(req.rawBody);
      return handler(ctx, req, ...match.slice(1));
    }
    throw new HttpError(404, 'not_found');
  }

  return {
    async handle(request) {
      try {
        return await dispatch(request);
      } catch (err) {
        if (err instanceof HttpError) return json(err.status, { error: err.code });
        config.log?.(err);
        return json(500, { error: 'internal' });
      }
    },
  };
}
