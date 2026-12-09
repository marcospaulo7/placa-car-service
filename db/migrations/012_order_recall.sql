ALTER TABLE orders
  ADD COLUMN includes_recall boolean NOT NULL DEFAULT false;
