-- Mythree – 0012: chapter-wise learning materials (video, image, PDF, external URL).
-- Admins manage materials per chapter; members see only PUBLISHED + ENABLED materials of published chapters, and only once
-- their registration is confirmed. Files live in the PRIVATE bucket `chapter-materials` and are opened with short-lived
-- signed URLs whose creation is checked by a storage policy. Large videos should use an external link (e.g. unlisted
-- YouTube) – Supabase Free has 1 GB of file storage and a 50 MB per-file limit.

create type public.material_type as enum ('video', 'image', 'pdf', 'url');

create table public.chapter_materials (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters (id) on delete cascade,
  type public.material_type not null,
  title text not null check (char_length(title) between 2 and 160),
  description text check (char_length(description) <= 1000),
  storage_path text unique,                       -- object name in bucket chapter-materials: <chapter_id>/<uuid>.<ext>
  external_url text check (external_url ~ '^https://[^\s]+$' and char_length(external_url) <= 1000),
  mime_type text,                                 -- set by the database from the stored object (not trusted from the client)
  size_bytes bigint,
  position integer not null default 1 check (position between 1 and 10000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  is_enabled boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- exactly one source: an uploaded file or an external https link
  check ((storage_path is null) <> (external_url is null)),
  check (type <> 'url' or external_url is not null),
  check (type <> 'image' or storage_path is not null),
  check (type <> 'pdf' or storage_path is not null)
);
create index chapter_materials_chapter_idx on public.chapter_materials (chapter_id, position);
create index chapter_materials_live_idx on public.chapter_materials (chapter_id, position) where status = 'published' and is_enabled;
create trigger chapter_materials_touch before update on public.chapter_materials for each row execute function public.touch_updated_at();

alter table public.chapter_materials enable row level security;
-- Only admins touch the table directly; members read through chapter_materials_for() below.
create policy chapter_materials_admin on public.chapter_materials for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.chapter_materials from anon;

-- Server-side validation of uploaded files: the object must exist in the private bucket, sit in the chapter's folder,
-- and its REAL stored MIME type, extension and size must match the declared material type.
create or replace function public.validate_chapter_material() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_mime text; v_size bigint; v_ext text;
begin
  new.title := trim(new.title);
  if new.storage_path is null then
    new.mime_type := null; new.size_bytes := null;
    if new.type = 'video' and new.external_url !~* '^https://' then raise exception 'INVALID_URL' using errcode = '22023'; end if;
    return new;
  end if;
  if split_part(new.storage_path, '/', 1) <> new.chapter_id::text then
    raise exception 'INVALID_PATH' using errcode = '22023';
  end if;
  select o.metadata->>'mimetype', (o.metadata->>'size')::bigint into v_mime, v_size
  from storage.objects o where o.bucket_id = 'chapter-materials' and o.name = new.storage_path;
  if v_mime is null then raise exception 'UPLOAD_NOT_FOUND' using errcode = 'P0002'; end if;
  v_ext := lower(substring(new.storage_path from '\.([A-Za-z0-9]+)$'));
  if not (
       (new.type = 'image' and v_mime in ('image/jpeg', 'image/png', 'image/webp') and v_ext in ('jpg', 'jpeg', 'png', 'webp') and v_size <= 5242880)
    or (new.type = 'pdf'   and v_mime = 'application/pdf' and v_ext = 'pdf' and v_size <= 20971520)
    or (new.type = 'video' and v_mime in ('video/mp4', 'video/webm') and v_ext in ('mp4', 'webm') and v_size <= 52428800)
  ) then
    raise exception 'INVALID_FILE' using errcode = '22023';
  end if;
  new.mime_type := v_mime; new.size_bytes := v_size;
  return new;
end $$;
revoke execute on function public.validate_chapter_material() from public, anon, authenticated;
create trigger chapter_materials_validate before insert or update of storage_path, external_url, type, chapter_id
  on public.chapter_materials for each row execute function public.validate_chapter_material();

-- Can the caller open this stored file? Admins always; members only for published + enabled materials of published chapters,
-- and only with a confirmed registration.
create or replace function public.can_read_chapter_material(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.chapter_materials m
    join public.chapters c on c.id = m.chapter_id
    join public.profiles p on p.id = auth.uid()
    where m.storage_path = p_name and m.status = 'published' and m.is_enabled and c.is_published
      and p.registration_status = 'confirmed');
$$;
revoke execute on function public.can_read_chapter_material(text) from public, anon;
grant execute on function public.can_read_chapter_material(text) to authenticated;

-- Private bucket (Free plan: 50 MB maximum per file).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chapter-materials', 'chapter-materials', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;

create policy chapter_materials_files_admin on storage.objects for all to authenticated
  using (bucket_id = 'chapter-materials' and (select public.is_admin()))
  with check (bucket_id = 'chapter-materials' and (select public.is_admin()));
create policy chapter_materials_files_member_read on storage.objects for select to authenticated
  using (bucket_id = 'chapter-materials' and public.can_read_chapter_material(name));

-- Member listing for one chapter (only what they may see).
create or replace function public.chapter_materials_for(p_chapter uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_ok boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  select registration_status = 'confirmed' or role = 'admin' into v_ok from public.profiles where id = v_uid;
  if not coalesce(v_ok, false) then raise exception 'REGISTRATION_PENDING' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'type', m.type, 'title', m.title, 'description', m.description,
             'storage_path', m.storage_path, 'external_url', m.external_url, 'mime_type', m.mime_type, 'size_bytes', m.size_bytes)
           order by m.position, m.created_at)
    from public.chapter_materials m join public.chapters c on c.id = m.chapter_id
    where m.chapter_id = p_chapter and m.status = 'published' and m.is_enabled and c.is_published), '[]'::jsonb);
end $$;
revoke execute on function public.chapter_materials_for(uuid) from public, anon;
grant execute on function public.chapter_materials_for(uuid) to authenticated;

-- Admin: reorder all materials of a chapter in one step (ids in the new order).
create or replace function public.admin_reorder_materials(p_chapter uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  update public.chapter_materials m set position = x.ord
  from unnest(p_ids) with ordinality as x(id, ord)
  where m.id = x.id and m.chapter_id = p_chapter;
end $$;
revoke execute on function public.admin_reorder_materials(uuid, uuid[]) from public, anon;
grant execute on function public.admin_reorder_materials(uuid, uuid[]) to authenticated;
