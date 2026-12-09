-- Bring existing orders with known refund or duplicate evidence under the review hold.
WITH held AS (
  UPDATE orders o
  SET status = 'failed'
  WHERE o.status <> 'refunded'
    AND (
      EXISTS (
        SELECT 1 FROM payments p
        WHERE p.order_id = o.id AND p.status = 'approved' AND p.refunded_cents > 0
      )
      OR EXISTS (
        SELECT 1 FROM payment_review r
        WHERE r.order_id = o.id AND r.reason IN ('partial_refund', 'duplicate_approved')
      )
    )
  RETURNING o.id
)
UPDATE jobs j
SET status = 'review', lease_until = NULL
FROM held
WHERE j.order_id = held.id AND j.status IN ('pending', 'processing');
