-- 0015 Refund preparation: a SECOND captured payment on the SAME Razorpay order (two tabs paying at the same moment) used to
-- be ignored silently because the order was already paid. It is now recorded for the admin as "refund needed", once.
-- Membership activation, the ₹151 amount, receipts and member IDs are unchanged: the member is still confirmed exactly once.

create table if not exists public.registration_payment_extras (
  razorpay_payment_id text primary key,
  razorpay_order_id text not null,
  user_id uuid references public.profiles (id) on delete set null,
  amount_paise integer not null,
  reason text not null default 'SECOND_PAYMENT_SAME_ORDER_REFUND_REQUIRED',
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.registration_payment_extras enable row level security;
create policy registration_payment_extras_admin on public.registration_payment_extras for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete on public.registration_payment_extras from anon, authenticated;

create or replace function public.mark_registration_paid(p_order_id text, p_payment_id text, p_amount_paise integer, p_method text)
returns jsonb language plpgsql security definer set search_path = '' set lock_timeout = '3s' as $$
declare v_r public.registration_payments; v_uid text;
begin
  select * into v_r from public.registration_payments where razorpay_order_id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_r.status = 'paid' then
    -- same payment again (webhook retry, verify, status check): no-op. A different payment on the same order: refund needed.
    if p_payment_id is not null and v_r.razorpay_payment_id is distinct from p_payment_id then
      insert into public.registration_payment_extras (razorpay_payment_id, razorpay_order_id, user_id, amount_paise)
      values (p_payment_id, p_order_id, v_r.user_id, p_amount_paise)
      on conflict (razorpay_payment_id) do nothing;
      if found then
        insert into public.admin_notifications (kind, title, body, link, user_id)
        values ('payment_duplicate', 'Second payment on the same order – refund needed',
                'Payment ' || p_payment_id || ' was captured on order ' || p_order_id || ', which was already paid.', '/admin/registrations', v_r.user_id);
      end if;
      return jsonb_build_object('payment', to_jsonb(v_r), 'member_uid', (select member_uid from public.profiles where id = v_r.user_id),
                                'already', true, 'duplicate', true);
    end if;
    return jsonb_build_object('payment', to_jsonb(v_r), 'member_uid', (select member_uid from public.profiles where id = v_r.user_id), 'already', true);
  end if;
  if v_r.amount_paise <> p_amount_paise then raise exception 'AMOUNT_MISMATCH' using errcode = 'P0001'; end if;
  if exists (select 1 from public.registration_payments where user_id = v_r.user_id and status = 'paid') then
    -- A second captured payment for an already-paid member: record it for refund, never confirm twice.
    update public.registration_payments set status = 'failed', razorpay_payment_id = p_payment_id,
      failure_reason = 'DUPLICATE_PAYMENT_REFUND_REQUIRED', paid_at = now()
    where id = v_r.id returning * into v_r;
    insert into public.admin_notifications (kind, title, body, link, user_id)
    values ('payment_duplicate', 'Duplicate registration payment – refund needed',
            'Payment ' || p_payment_id || ' was captured for a member who had already paid.', '/admin/registrations', v_r.user_id);
    return jsonb_build_object('payment', to_jsonb(v_r), 'duplicate', true);
  end if;

  update public.registration_payments set status = 'paid', razorpay_payment_id = p_payment_id, payment_method = p_method,
    paid_at = now(), failure_reason = null,
    receipt_no = 'MYR-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' ||
                 lpad(nextval('public.registration_receipt_seq')::text, 6, '0')
  where id = v_r.id returning * into v_r;
  v_uid := public.confirm_registration(v_r.user_id);
  return jsonb_build_object('payment', to_jsonb(v_r), 'member_uid', v_uid, 'already', false);
end $$;
revoke execute on function public.mark_registration_paid(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.mark_registration_paid(text, text, integer, text) to service_role;
