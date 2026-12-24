ALTER TABLE products ADD COLUMN state TEXT NOT NULL DEFAULT 'on_sale';

CREATE VIEW products_on_sale AS SELECT * FROM products WHERE state = 'on_sale';
