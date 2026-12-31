CREATE TABLE IF NOT EXISTS checkout_acceptances (
  beat_id int NOT NULL,
  email_hash varchar(64) NOT NULL,
  buyer_name varchar(160) NOT NULL,
  contract_hash varchar(64) NOT NULL,
  accepted_at datetime NOT NULL,
  PRIMARY KEY (beat_id, email_hash),
  INDEX checkout_acceptance_date (accepted_at),
  CONSTRAINT checkout_acceptance_beat FOREIGN KEY (beat_id) REFERENCES beats(id) ON DELETE CASCADE
);
