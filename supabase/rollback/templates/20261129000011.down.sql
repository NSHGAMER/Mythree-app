-- Rollback 0011 (lock timeouts, page cap, storage status).
drop function if exists public.admin_storage_status();
drop trigger if exists exam_submission_pages_limit on public.exam_submission_pages;
drop function if exists public.enforce_exam_page_limit();
alter table public.app_settings drop column if exists answer_sheet_retention_days, drop column if exists storage_quota_mb, drop column if exists exam_max_pages;
alter function public.mark_registration_paid(text, text, integer, text) reset lock_timeout;
alter function public.mark_registration_failed(text, text) reset lock_timeout;
alter function public.confirm_registration(uuid) reset lock_timeout;
alter function public.assign_member_uid(uuid) reset lock_timeout;
