CREATE TABLE campaign_mails (
  campaign_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  PRIMARY KEY (campaign_id, customer_id)
);
