import { HttpError, json, requireCustomer } from './http.js';
import { formatMoney } from './money.js';
import { getTenant } from './tenants.js';

// Numbers run without gaps within a shop.
export function issueInvoice({ db, now }, order) {
  const { last } = db.get('SELECT COALESCE(MAX(number), 0) AS last FROM invoices WHERE tenant_id = ?', order.tenant_id);
  const { company_name: companyName, tax_code: taxCode } = getTenant(db, order.tenant_id);
  const seller = companyName || taxCode ? JSON.stringify({ companyName, taxCode }) : null;
  db.run('INSERT INTO invoices (tenant_id, number, order_id, issued_at, seller) VALUES (?, ?, ?, ?, ?)', order.tenant_id, last + 1, order.id, now(), seller);
}

export function getInvoice({ db }, req, orderId) {
  const { tenantId, customerId } = requireCustomer(req);
  const row = db.get(
    `SELECT v.number, v.issued_at, v.seller, o.* FROM invoices v JOIN orders o ON o.id = v.order_id
     WHERE o.id = ? AND o.tenant_id = ? AND o.customer_id = ?`,
    orderId, tenantId, customerId,
  );
  if (!row) throw new HttpError(404, 'not_found');
  const { currency, tax_rate: taxRate } = getTenant(db, tenantId);
  const items = db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY line_no', orderId);
  return json(200, {
    number: row.number,
    issuedAt: row.issued_at,
    ...(row.seller && { seller: JSON.parse(row.seller) }),
    lines: items.map((i) => {
      const net = i.price_cents * i.quantity;
      const tax = Math.round((net * taxRate) / 100);
      return { sku: i.sku, name: i.product_name, quantity: i.quantity, net: formatMoney(net, currency), tax: formatMoney(tax, currency) };
    }),
    shipping: formatMoney(row.shipping_cents, currency),
    tax: formatMoney(row.tax_cents, currency),
    total: formatMoney(row.total_cents, currency),
  });
}
