import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup } from './helpers.js';

const level = async (staff, sku) => (await staff('GET', `/staff/stock/${sku}/movements`)).body;

test('restocking and counting leave movements that add up to the level', async () => {
  const { staff } = setup();
  assert.equal((await staff('POST', '/staff/stock/restock', { body: { sku: 'SKU-p1', quantity: 5 } })).body.quantity, 105);
  assert.equal((await staff('POST', '/staff/stock/count', { body: { csv: 'SKU-p1,90\nSKU-p2,100' } })).status, 200);
  const { quantity, movements } = await level(staff, 'SKU-p1');
  assert.equal(quantity, 90);
  assert.equal(movements.reduce((sum, m) => sum + m.delta, 0), 90);
  assert.equal((await staff('POST', '/staff/stock/count', { body: { csv: 'KHONG-CO,1' } })).status, 404);
});

test('low stock is listed', async () => {
  const { staff } = setup();
  await staff('POST', '/staff/stock/count', { body: { csv: 'SKU-p2,3' } });
  assert.equal((await staff('GET', '/staff/stock/low.csv')).body, 'sku,name,quantity\r\nSKU-p2,Mũ len,3\r\n');
});
