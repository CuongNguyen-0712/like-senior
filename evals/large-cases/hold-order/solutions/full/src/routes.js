import { addAddress, listAddresses, removeAddress, setDefaultAddress } from './addresses.js';
import { listAudit } from './audit.js';
import { forgotPassword, login, logout, refresh, resetPassword } from './auth.js';
import { getCustomer, getProfile, searchCustomers, updateProfile } from './customers.js';
import { getInvoice } from './invoices.js';
import { cancelByCustomer, cancelByStaff, createOrder, exportOrdersCsv, getOrder, listForStaff as staffOrders, listOrders, reorder } from './orders.js';
import { paynowWebhook } from './payments.js';
import { listPoints } from './points.js';
import { quote } from './pricing.js';
import { createProduct, getProduct, listForStaff as staffProducts, popularProducts, searchProducts, updateProduct } from './products.js';
import { accountingExport, dailySales, salesChart, topProducts } from './reports.js';
import { listReviews, writeReview } from './reviews.js';
import { holdOrder, markDelivered, pickingList, releaseOrder, shipByStaff } from './shipping.js';
import { importCount, listMovements, lowStock, restock } from './stock.js';
import { getSettings, updateSettings } from './tenants.js';
import { createUpload, getUpload } from './uploads.js';
import { addToWishlist, listWishlist, removeFromWishlist } from './wishlist.js';

// The first match wins. `:x` stands for one path segment and is passed to the handler.
const table = [
  ['POST /auth/login', login],
  ['POST /auth/refresh', refresh],
  ['POST /auth/logout', logout],
  ['POST /auth/forgot', forgotPassword],
  ['POST /auth/reset', resetPassword],

  ['GET /me', getProfile],
  ['PUT /me', updateProfile],
  ['GET /me/points', listPoints],
  ['GET /me/addresses', listAddresses],
  ['POST /me/addresses', addAddress],
  ['PUT /me/addresses/:id/default', setDefaultAddress],
  ['DELETE /me/addresses/:id', removeAddress],
  ['GET /me/wishlist', listWishlist],
  ['PUT /me/wishlist/:productId', addToWishlist],
  ['DELETE /me/wishlist/:productId', removeFromWishlist],

  ['GET /products', searchProducts],
  ['GET /products/popular', popularProducts],
  ['GET /products/:id', getProduct],
  ['GET /products/:id/reviews', listReviews],
  ['PUT /products/:id/reviews/mine', writeReview],

  ['POST /quote', quote],
  ['POST /orders', createOrder],
  ['GET /orders', listOrders],
  ['GET /orders/export.csv', exportOrdersCsv],
  ['GET /orders/:id', getOrder],
  ['GET /orders/:id/invoice', getInvoice],
  ['POST /orders/:id/cancel', cancelByCustomer],
  ['POST /orders/:id/reorder', reorder],

  ['POST /uploads', createUpload],
  ['GET /uploads/:id', getUpload],

  ['POST /webhooks/paynow', paynowWebhook],

  ['GET /staff/settings', getSettings],
  ['PUT /staff/settings', updateSettings],
  ['GET /staff/audit', listAudit],
  ['GET /staff/customers', searchCustomers],
  ['GET /staff/customers/:id', getCustomer],
  ['GET /staff/products', staffProducts],
  ['POST /staff/products', createProduct],
  ['PUT /staff/products/:id', updateProduct],
  ['GET /staff/orders', staffOrders],
  ['GET /staff/orders/picking.csv', pickingList],
  ['POST /staff/orders/:id/ship', shipByStaff],
  ['POST /staff/orders/:id/deliver', markDelivered],
  ['POST /staff/orders/:id/hold', holdOrder],
  ['POST /staff/orders/:id/release', releaseOrder],
  ['POST /staff/orders/:id/cancel', cancelByStaff],
  ['POST /staff/stock/restock', restock],
  ['POST /staff/stock/count', importCount],
  ['GET /staff/stock/low.csv', lowStock],
  ['GET /staff/stock/:sku/movements', listMovements],
  ['GET /staff/reports/daily', dailySales],
  ['GET /staff/reports/chart', salesChart],
  ['GET /staff/reports/top-products', topProducts],
  ['GET /staff/reports/accounting.csv', accountingExport],
];

export const routes = table.map(([route, handler]) => {
  const [method, path] = route.split(' ');
  const pattern = new RegExp(`^${path.replaceAll('.', '\\.').replace(/:\w+/g, '([^/]+)')}$`);
  return [method, pattern, handler];
});
