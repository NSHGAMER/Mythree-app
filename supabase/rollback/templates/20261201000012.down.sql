-- Rollback 0012 (chapter learning materials). Run AFTER rolling back 0013.
-- Data note: this drops every material row. Export first if it must be kept:
--   copy (select * from public.chapter_materials) to stdout with csv header;
-- Uploaded files are NOT deleted here (Supabase blocks SQL deletes on storage.objects).
-- Empty the private "chapter-materials" bucket in Dashboard → Storage, then delete the bucket there if wanted.
-- Members lose the "Chapter Learning Materials" section; deploy the previous frontend first so no screen calls the removed RPC.
drop policy if exists chapter_materials_files_member_read on storage.objects;
drop policy if exists chapter_materials_files_admin on storage.objects;
drop function if exists public.admin_reorder_materials(uuid, uuid[]);
drop function if exists public.chapter_materials_for(uuid);
drop table if exists public.chapter_materials cascade;
drop function if exists public.can_read_chapter_material(text);
drop function if exists public.validate_chapter_material();
drop type if exists public.material_type;
