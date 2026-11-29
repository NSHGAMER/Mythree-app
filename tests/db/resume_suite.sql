-- STAGING ONLY. Resuming the kinds of incomplete registrations seen in the 14-wave simulation (77 of 2,100), plus the
-- 0011 page cap and lock timeouts. Everything is rolled back by the final RAISE; the results are in the error message.
-- Expected: dup_signup_rejected = unique violation, accounts_for_email = 1, second_open_order = unique violation,
-- retry_after_timeout.already = false (confirms once), replay.already = true, paid_rows = 1, receipts = 1,
-- uid stable, page_16 = TOO_MANY_PAGES, lock_timeouts = 4 functions with lock_timeout=3s.
do $t$
declare r jsonb := '{}'; u uuid := gen_random_uuid(); x jsonb; uid1 text; s uuid; sched uuid;
begin
  -- A) sign-up whose response was lost: the account exists; pressing "Create account" again must not create a second one
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'resume-1@mythree.test', 'x', now(),
          jsonb_build_object('full_name', 'Resume Tester', 'date_of_birth', '2001-01-01', 'phone', '+919811112222', 'exam_preference', 'online'), now(), now());
  begin
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'resume-1@mythree.test', 'x',
            jsonb_build_object('full_name', 'Resume Tester', 'date_of_birth', '2001-01-01', 'phone', '+919811112222'), now(), now());
    r := r || '{"dup_signup_rejected":"NO (bug)"}';
  exception when unique_violation then r := r || '{"dup_signup_rejected":"unique violation"}'; end;
  r := r || jsonb_build_object('accounts_for_email', (select count(*) from auth.users where email = 'resume-1@mythree.test'),
                               'status_after_signup', (select registration_status from public.profiles where id = u));
  -- B) order created, payment step interrupted; pressing Pay again must re-use the open order, never add a second one
  insert into public.registration_payments (user_id, amount_paise, idempotency_key, razorpay_order_id) values (u, 15100, gen_random_uuid(), 'order_resume_1');
  begin
    insert into public.registration_payments (user_id, amount_paise, idempotency_key) values (u, 15100, gen_random_uuid());
    r := r || '{"second_open_order":"ALLOWED (bug)"}';
  exception when unique_violation then r := r || '{"second_open_order":"unique violation"}'; end;
  -- C) confirmation timed out before it committed (nothing stored) → the retry / webhook / status check confirms exactly once
  x := public.mark_registration_paid('order_resume_1', 'pay_resume_1', 15100, 'upi');
  uid1 := x->>'member_uid';
  r := r || jsonb_build_object('retry_after_timeout', jsonb_build_object('already', x->'already', 'member_uid', uid1));
  -- D) confirmation committed but the member never saw the answer → replays (webhook retry, verify, status check) are no-ops
  x := public.mark_registration_paid('order_resume_1', 'pay_resume_1', 15100, 'upi');
  r := r || jsonb_build_object('replay', jsonb_build_object('already', x->'already', 'member_uid', x->>'member_uid'));
  r := r || jsonb_build_object('paid_rows', (select count(*) from public.registration_payments where user_id = u and status = 'paid'),
    'receipts', (select count(receipt_no) from public.registration_payments where user_id = u),
    'uid_stable', (select member_uid from public.profiles where id = u) = uid1,
    'status_final', (select registration_status from public.profiles where id = u),
    'open_orders_left', (select count(*) from public.registration_payments where user_id = u and status = 'created'));
  -- E) 0011 page cap: page 16 is refused at the database
  select id into sched from public.exam_schedules order by created_at desc limit 1;
  insert into public.exam_sessions (user_id, schedule_id, deadline_at, upload_until) values (u, sched, now() + interval '3 hours', now() + interval '195 minutes') returning id into s;
  begin
    insert into public.exam_submission_pages (session_id, page_no, storage_path, size_bytes) values (s, 16, u || '/' || s || '/p16.jpg', 1000);
    r := r || '{"page_16":"ACCEPTED (bug)"}';
  exception when others then r := r || jsonb_build_object('page_16', sqlerrm); end;
  insert into public.exam_submission_pages (session_id, page_no, storage_path, size_bytes) values (s, 15, u || '/' || s || '/p15.jpg', 1000);
  r := r || '{"page_15":"accepted"}';
  -- F) 0011 lock timeouts are set on the confirmation path
  r := r || jsonb_build_object('lock_timeouts', (select jsonb_agg(p.proname || ':' || array_to_string(p.proconfig, ',') order by p.proname) from pg_proc p
          where p.proname in ('mark_registration_paid','mark_registration_failed','confirm_registration','assign_member_uid') and p.proconfig::text like '%lock_timeout=3s%'));
  raise exception 'RESULTS %', r;
end $t$;
