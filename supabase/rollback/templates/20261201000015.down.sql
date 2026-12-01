-- Rollback 0015: restore the 0005 payment confirmation (plus the 0011 lock timeout) and drop the extras table.
-- Export first if any rows exist: copy (select * from public.registration_payment_extras) to stdout with csv header;
-- @restore 20261127000005_registration.sql mark_registration_paid
alter function public.mark_registration_paid(text, text, integer, text) set lock_timeout = '3s';
revoke execute on function public.mark_registration_paid(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.mark_registration_paid(text, text, integer, text) to service_role;
drop table if exists public.registration_payment_extras;
