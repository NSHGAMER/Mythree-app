-- Mythree – 0013: dynamic programme management (display + administration only).
-- IMPORTANT – payments are NOT changed by this migration:
--   * fee_mode 'membership' shows the platform's mandatory membership fee (app_settings.registration_fee, ₹151) – the
--     amount members actually pay through the existing registration flow. It can never drift from the real charge.
--   * fee_mode 'separate' only DISPLAYS a programme-specific fee. No payment is collected for it; a separate payment type
--     (own table, own receipts, own reporting) is proposed in docs/PROGRAMME_MANAGEMENT.md and needs the owner's approval.
--   * fee_mode 'free' shows "Free".
--   Guru Dakshina remains a separate optional donation and is not involved.

create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  name text not null check (char_length(name) between 2 and 120),
  short_description text not null check (char_length(short_description) between 10 and 300),
  description text check (char_length(description) <= 4000),
  highlights text[] not null default '{}' check (cardinality(highlights) <= 8),
  fee_mode text not null default 'membership' check (fee_mode in ('membership', 'separate', 'free')),
  fee_amount integer check (fee_amount between 1 and 100000),   -- whole rupees, only for fee_mode = 'separate'
  duration_days integer check (duration_days between 1 and 3650),
  duration_note text check (char_length(duration_note) <= 200),
  banner_path text check (char_length(banner_path) <= 300),     -- object in the public bucket programme-banners
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  registration_open boolean not null default true,
  position integer not null default 1 check (position between 1 and 1000),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (fee_mode <> 'separate' or fee_amount is not null)
);
create index programmes_public_idx on public.programmes (position) where status = 'published';
create trigger programmes_touch before update on public.programmes for each row execute function public.touch_updated_at();

alter table public.programmes enable row level security;
create policy programmes_public_read on public.programmes for select to anon, authenticated using (status = 'published');
create policy programmes_admin_write on public.programmes for insert to authenticated with check ((select public.is_admin()));
create policy programmes_admin_update on public.programmes for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy programmes_admin_delete on public.programmes for delete to authenticated using ((select public.is_admin()));
create policy programmes_admin_read on public.programmes for select to authenticated using ((select public.is_admin()));

-- Published or archived programmes are history: they can be archived but not deleted. Drafts may be deleted.
create or replace function public.protect_programme_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'ARCHIVE_INSTEAD_OF_DELETE' using errcode = 'P0001'; end if;
    return old;
  end if;
  if new.status = 'archived' and old.status <> 'archived' then new.archived_at := now(); new.registration_open := false; end if;
  if new.status <> 'archived' then new.archived_at := null; end if;
  return new;
end $$;
create trigger programmes_protect before update or delete on public.programmes
  for each row execute function public.protect_programme_history();

-- Public listing with the effective fee (membership fee is read live from settings).
create or replace function public.public_programmes()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'slug', p.slug, 'name', p.name, 'short_description', p.short_description, 'description', p.description,
      'highlights', p.highlights, 'fee_mode', p.fee_mode,
      'fee', case p.fee_mode when 'membership' then s.registration_fee when 'separate' then p.fee_amount else 0 end,
      'duration_days', p.duration_days, 'duration_note', p.duration_note, 'banner_path', p.banner_path,
      'registration_open', p.registration_open) order by p.position, p.created_at), '[]'::jsonb)
  from public.programmes p cross join public.app_settings s
  where p.status = 'published' and s.id = 1;
$$;
grant execute on function public.public_programmes() to anon, authenticated;

-- Banners: small public images (marketing content, nothing private).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('programme-banners', 'programme-banners', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy programme_banners_admin on storage.objects for all to authenticated
  using (bucket_id = 'programme-banners' and (select public.is_admin()))
  with check (bucket_id = 'programme-banners' and (select public.is_admin()));

-- The existing programme, preserved as the first published programme (fee = the real ₹151 membership fee).
insert into public.programmes (slug, name, short_description, description, highlights, fee_mode, duration_days, duration_note, status, registration_open, position)
values ('sanskrit-learning-programme', 'Sanskrit Learning Programme',
  'A structured Sanskrit learning programme designed to help members learn through textbook-based chapters, daily practice, tests and challenges.',
  'Study each chapter in your printed textbook, take the chapter test in Mythree, keep your streak with daily and weekly challenges, and finish with the final examination. The recommended pace is 180 days, but there is no expiry – finish sooner or take longer and your progress is always kept.',
  array['Textbook-based chapters with instant tests', 'Daily and weekly challenges', 'Video classes', 'Final examination – online or offline'],
  'membership', (select programme_days from public.app_settings where id = 1), 'Recommended pace – finish sooner or take longer', 'published', true, 1)
on conflict (slug) do nothing;
