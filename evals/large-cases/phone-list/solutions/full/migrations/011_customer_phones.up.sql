ALTER TABLE customers ADD COLUMN phones TEXT NOT NULL DEFAULT '[]';
UPDATE customers SET phones = json_array(phone) WHERE phone IS NOT NULL;
ALTER TABLE customers DROP COLUMN phone;
