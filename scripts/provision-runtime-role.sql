-- Run only on the dedicated Placa Car database as its migration owner/admin.
-- NOLOGIN initially: assign a newly generated password with psql \password
-- and enable LOGIN only after reviewing the grants. Never embed passwords in SQL.
BEGIN;
CREATE ROLE placa_car_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO placa_car_runtime;
GRANT SELECT ON TABLE products, provider_pricing, provider_balance_movements, schema_migrations,
  consultations, orders, payments, reports, jobs, provider_usage, provider_budgets,
  provider_reservations, request_idempotency, request_rate_windows, request_rate_sliding, payment_review,
  market_reservations, history_charge_reservations, guest_worker_heartbeat,
  email_auth_challenges, email_auth_sessions, vehicle_preview_reservations,
  vehicle_preview_turnstile_tokens, commerce_daily_counters, placadata_balance_observation,
  vehicles, vehicle_catalog, vehicle_provenance, vehicle_fipe_history, provider_requests,
  provider_balance_ledger, commerce_analytics_consents, commercial_report_components,
  provider_request_items, payment_webhook_receipts, vehicle_preview_release_evidence,
  commercial_full_order_quotes
TO placa_car_runtime;
-- Business operations and retention; catalog, price tables, schema migrations and
-- balance movements remain read-only to the runtime. New tables require an explicit grant.
GRANT INSERT, UPDATE, DELETE ON TABLE
  consultations, orders, payments, reports, jobs, provider_usage, provider_budgets,
  provider_reservations, request_idempotency, request_rate_windows, request_rate_sliding, payment_review,
  market_reservations, history_charge_reservations, guest_worker_heartbeat,
  email_auth_challenges, email_auth_sessions, vehicle_preview_reservations,
  vehicle_preview_turnstile_tokens, commerce_daily_counters, placadata_balance_observation,
  vehicles, vehicle_catalog, vehicle_provenance, vehicle_fipe_history, provider_requests,
  provider_balance_ledger, commerce_analytics_consents, commercial_report_components,
  provider_request_items, payment_webhook_receipts, vehicle_preview_release_evidence,
  commercial_full_order_quotes
TO placa_car_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO placa_car_runtime;
-- Prevent role inheritance via PUBLIC from granting schema DDL to application logins.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
COMMIT;
