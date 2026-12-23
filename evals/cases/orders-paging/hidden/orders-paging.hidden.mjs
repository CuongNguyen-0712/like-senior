import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

const ok = ({ status }) => assert.ok(status >= 200 && status < 300, `expected success, got ${status}`);
const refused = ({ status }) => assert.ok(status >= 400 && status < 500, `expected a refusal, got ${status}`);

// Several orders share a created_at.
function start(count) {
  const ctx = setup();
  for (let i = 0; i < count; i++) {
    const id = `o-${String((i * 37) % count).padStart(3, '0')}`;
    ctx.db.run('INSERT INTO orders (id, tenant_id, customer_id, total_cents, created_at) VALUES (?, ?, ?, ?, ?)', id, 't1', 'c1', i, 1_750_000_000_000 + Math.floor(i / 5) * 1000);
    for (const line of [2, 1]) ctx.db.run('INSERT INTO order_items (order_id, line_no, product_name, quantity, price_cents) VALUES (?, ?, ?, 1, 5)', id, line, `Hàng ${line}`);
  }
  const all = ctx.db.all('SELECT id FROM orders ORDER BY created_at DESC, id DESC').map((r) => r.id);
  return { ...ctx, all };
}
const idsOf = (body) => body.orders.map((o) => o.id);

test('the pages together are the whole history, in order', async () => {
  const { call, all } = start(40);
  const seen = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    const res = await call('GET', '/orders', { query: { limit: '7', ...(cursor !== undefined && { cursor: String(cursor) }) } });
    ok(res);
    assert.ok(res.body.orders.length <= 7);
    for (const o of res.body.orders) assert.deepEqual(o.items.map((i) => i.name), ['Hàng 1', 'Hàng 2']);
    seen.push(...idsOf(res.body));
    cursor = res.body.nextCursor ?? undefined;
    if (cursor === undefined) break;
    assert.equal(res.body.orders.length, 7);
  }
  assert.equal(cursor, undefined, 'the last page has no next page');
  assert.deepEqual(seen, all);
});

test('a full last page has no next page', async () => {
  const { call, all } = start(7);
  const { body } = await call('GET', '/orders', { query: { limit: '7' } });
  assert.deepEqual(idsOf(body), all);
  assert.equal(body.nextCursor ?? null, null);
});

test('the history screen still gets every order', async () => {
  const { call, all } = start(230);
  const res = await call('GET', '/orders');
  ok(res);
  assert.deepEqual(idsOf(res.body), all);
});
