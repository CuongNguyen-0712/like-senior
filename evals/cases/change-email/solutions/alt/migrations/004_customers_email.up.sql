CREATE UNIQUE INDEX customers_email ON customers (tenant_id, lower(email));
