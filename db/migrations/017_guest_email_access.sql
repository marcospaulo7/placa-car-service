ALTER TABLE orders ADD COLUMN guest_email_access boolean NOT NULL DEFAULT false;
ALTER TABLE orders ADD CONSTRAINT guest_email_access_requires_owner
 CHECK (NOT guest_email_access OR (guest_access_hash IS NOT NULL AND email IS NOT NULL));
CREATE INDEX orders_guest_email_history_idx ON orders (email, created_at DESC)
 WHERE guest_email_access;
