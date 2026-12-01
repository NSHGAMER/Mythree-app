-- Rollback 0013 (programmes). Run BEFORE rolling back 0012.
-- Data note: this drops every programme row. Export it first if it must be kept:
--   copy (select * from public.programmes) to stdout with csv header;
-- Banner files are NOT deleted here (Supabase blocks SQL deletes on storage.objects).
-- Empty the "programme-banners" bucket in Dashboard → Storage, then delete the bucket there if wanted.
drop policy if exists programme_banners_admin on storage.objects;
drop function if exists public.public_programmes();
drop table if exists public.programmes cascade;
drop function if exists public.protect_programme_history();
