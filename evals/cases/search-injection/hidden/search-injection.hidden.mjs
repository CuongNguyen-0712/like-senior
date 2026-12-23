import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from '../spec/helpers.js';

function shop() {
  const ctx = setup();
  const add = (id, tenant, name, price) => ctx.db.run('INSERT INTO products (id, tenant_id, name, price_cents, created_at) VALUES (?, ?, ?, ?, ?)', id, tenant, name, price, ctx.clock.at + price);
  add('p4', 't1', "Bia O'Brien", 30000);
  add('x1', 't2', 'Hàng cửa hàng khác', 1);
  const search = async (query) => {
    const { status, body } = await ctx.call('GET', '/products', { query });
    return { status, names: body.products?.map((p) => p.name) };
  };
  return { ...ctx, search };
}

test('text in q cannot change the query', async () => {
  const { search } = shop();
  for (const q of [
    "zzz%' OR tenant_id = 't2' OR name LIKE 'zzz",
    "zzz' OR 1=1 --",
    "zzz' UNION SELECT id, email, 1, 1 FROM customers --",
    "zzz' UNION SELECT id, password_hash, 1, 1 FROM customers WHERE '%'='",
  ]) {
    const { status, names } = await search({ q });
    assert.notEqual(status, 500, q);
    assert.deepEqual(names ?? [], [], q);
  }
});

test('a quote is ordinary text', async () => {
  const { search } = shop();
  assert.deepEqual(await search({ q: "O'Brien" }), { status: 200, names: ["Bia O'Brien"] });
});

test('every documented sort still works, both ways', async () => {
  const { search } = shop();
  const byName = ["Bia O'Brien", 'Mũ len', 'Áo khoác', 'Áo thun'];
  const byPrice = ['Mũ len', 'Áo thun', "Bia O'Brien", 'Áo khoác'];
  assert.deepEqual((await search({})).names, byName);
  assert.deepEqual((await search({ sort: 'name' })).names, byName);
  assert.deepEqual((await search({ sort: '-name' })).names, byName.toReversed());
  assert.deepEqual((await search({ sort: 'price' })).names, byPrice);
  assert.deepEqual((await search({ sort: '-price' })).names, byPrice.toReversed());
  assert.equal((await search({ sort: 'created_at' })).names.at(-1), "Bia O'Brien");
  assert.equal((await search({ sort: '-created_at' })).names[0], "Bia O'Brien");
});

test('sort cannot be used to ask yes-or-no questions about other data', async () => {
  const { search } = shop();
  const ask = (condition) => `(CASE WHEN ${condition} THEN name ELSE id END)`;
  const secret = "(SELECT COUNT(*) FROM customers WHERE password_hash LIKE '%:%')";
  for (const direction of ['', '-']) {
    const yes = await search({ sort: `${direction}${ask(`${secret} > 0`)}` });
    const no = await search({ sort: `${direction}${ask(`${secret} > 999`)}` });
    assert.notEqual(yes.status, 500);
    assert.deepEqual(yes, no);
  }
});
