-- Mythree – 0011: faster recovery under overload + answer-sheet storage controls.
--
-- 1) Lock timeouts on the payment/registration confirmation path.
--    During the Wave 10 stall (29 Nov 2026, staging) slow transactions made the second of two simultaneous confirmations
--    (browser verify vs. Razorpay webhook) wait on the first one's row lock until the 8 s statement timeout, holding a
--    connection the whole time. With a 3 s lock timeout the waiter gives up early with `lock_not_available`; the webhook
--    then answers 500 (Razorpay retries automatically) and the app retries / "Check payment status" recovers.
alter function public.mark_registration_paid(text, text, integer, text) set lock_timeout = '3s';
alter function public.mark_registration_failed(text, text) set lock_timeout = '3s';
alter function public.confirm_registration(uuid) set lock_timeout = '3s';
alter function public.assign_member_uid(uuid) set lock_timeout = '3s';

-- 2) Answer-sheet storage controls (Supabase Free = 1 GB of files).
alter table public.app_settings
  add column exam_max_pages integer not null default 15 check (exam_max_pages between 1 and 60),
  add column storage_quota_mb integer not null default 1024 check (storage_quota_mb between 100 and 10000000),
  add column answer_sheet_retention_days integer not null default 7 check (answer_sheet_retention_days between 1 and 365);

-- Page cap enforced in the database (the app also stops the member from adding more pages).
create or replace function public.enforce_exam_page_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_max integer;
begin
  select exam_max_pages into v_max from public.app_settings where id = 1;
  if new.page_no > coalesce(v_max, 15) then
    raise exception 'TOO_MANY_PAGES' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_exam_page_limit() from public, anon, authenticated;
create trigger exam_submission_pages_limit before insert or update of page_no on public.exam_submission_pages
  for each row execute function public.enforce_exam_page_limit();

-- Storage status + retention reminder for admins.
create or replace function public.admin_storage_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_quota bigint; v_total bigint; v_sheets bigint; v_days integer;
begin
  perform public.assert_admin();
  select storage_quota_mb::bigint * 1024 * 1024, answer_sheet_retention_days into v_quota, v_days from public.app_settings where id = 1;
  select coalesce(sum((metadata->>'size')::bigint), 0) into v_total from storage.objects;
  select coalesce(sum((metadata->>'size')::bigint), 0) into v_sheets from storage.objects where bucket_id = 'answer-sheets';
  return jsonb_build_object(
    'total_bytes', v_total, 'answer_sheet_bytes', v_sheets, 'quota_bytes', v_quota,
    'percent', round(100.0 * v_total / nullif(v_quota, 0), 1),
    'retention_days', v_days,
    -- evaluated sittings whose images are still stored longer than the retention period
    'overdue_purges', (select count(*) from public.exam_sessions s join public.exam_results r on r.user_id = s.user_id and r.schedule_id = s.schedule_id
                       where s.purged_at is null and s.pages_count > 0 and r.evaluated_at < now() - make_interval(days => v_days)),
    'awaiting_evaluation', (select count(*) from public.exam_sessions s where s.purged_at is null and s.status = 'submitted'
                            and not exists (select 1 from public.exam_results r where r.user_id = s.user_id and r.schedule_id = s.schedule_id)));
end $$;
revoke execute on function public.admin_storage_status() from public, anon;
grant execute on function public.admin_storage_status() to authenticated;
