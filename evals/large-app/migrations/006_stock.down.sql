DROP TABLE stock_movements;
DROP TABLE stock_levels;
DROP INDEX products_sku;
ALTER TABLE products DROP COLUMN low_stock_at;
ALTER TABLE products DROP COLUMN description;
ALTER TABLE products DROP COLUMN sku;
