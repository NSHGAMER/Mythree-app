-- Rollback 0010 (one open registration order per member). Orders retired by 0010 stay 'failed' (they were duplicates).
drop index if exists public.registration_payments_one_open;
