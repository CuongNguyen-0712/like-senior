DROP TABLE password_resets;
DROP TABLE addresses;
ALTER TABLE customers DROP COLUMN marketing;
ALTER TABLE customers DROP COLUMN locale;
ALTER TABLE customers DROP COLUMN phone;
ALTER TABLE customers DROP COLUMN name;
