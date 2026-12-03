-- STAGING ONLY – demonstration access waiver for one member (owner request, 3 Dec 2026).
-- Lets a member use the member area for the demonstration WITHOUT recording a payment:
--   * no registration_payments row is created (no receipt, no "paid" status, no cash entry);
--   * registration_status becomes 'confirmed' (the access gate), with registration_note starting "STAGING DEMO ACCESS WAIVER";
--   * an audit_log entry 'demo_access_waiver' records who/when/why; no admin "new member registered" notification.
-- Refuses to run on any database without the staging-only helper public._e2e_confirmation_token (production has none).
-- Undo: see the "revoke" block at the end.
do $w$
declare
  v_email text := 'subramanyaharithasn03@gmail.com';
  v_id uuid;
  v_uid text;
begin
  if to_regprocedure('public._e2e_confirmation_token(text)') is null then
    raise exception 'REFUSED: not the staging database';
  end if;
  select id into v_id from public.profiles where email = lower(v_email) and role = 'member';
  if v_id is null then raise exception 'REFUSED: % is not an existing member profile', v_email; end if;
  if exists (select 1 from public.registration_payments where user_id = v_id and status = 'paid') then
    raise exception 'REFUSED: member has a real payment – no waiver needed';
  end if;

  update public.profiles
     set registration_status = 'confirmed',
         registration_confirmed_at = coalesce(registration_confirmed_at, now()),
         programme_start_date = coalesce(programme_start_date, public.ist_today()),
         registration_note = 'STAGING DEMO ACCESS WAIVER – demonstration only; the ₹151 registration fee was NOT paid. Granted 3 Dec 2026 on owner request.'
   where id = v_id and role = 'member';
  v_uid := public.assign_member_uid(v_id);

  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (null, 'demo_access_waiver', 'profiles', v_id::text,
          jsonb_build_object('environment', 'staging', 'payment_recorded', false, 'fee_paid', false, 'member_uid', v_uid,
                             'reason', 'progress demonstration – owner request 3 Dec 2026'));
  raise notice 'waiver granted to % (member ID %), no payment recorded', v_email, v_uid;
end $w$;

-- Revoke (back to "registration pending"; member ID is permanent and stays):
-- update public.profiles set registration_status = 'pending_payment', registration_note = null
--  where email = 'subramanyaharithasn03@gmail.com' and registration_note like 'STAGING DEMO ACCESS WAIVER%';
