-- STAGING ONLY. 0015: a second captured payment on the SAME order is recorded for refund, once; the member is confirmed once.
-- Rolled back by the final RAISE. Expected (1 Dec 2026): first.already=false + UID + receipt; replay_same_payment.already=true,
-- duplicate=null; second_payment_same_order.duplicate=true; extras_rows=1; refund_notifications=1; paid_rows=1; receipts=1; confirmed.
do $t$
declare u uuid := gen_random_uuid(); r jsonb := '{}'; x jsonb;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'sameorder-1@mythree.test', 'x', now(),
          jsonb_build_object('full_name', 'Same Order', 'date_of_birth', '2000-01-01', 'phone', '+919800001111'), now(), now());
  insert into public.registration_payments (user_id, amount_paise, idempotency_key, razorpay_order_id) values (u, 15100, gen_random_uuid(), 'order_SO1');
  x := public.mark_registration_paid('order_SO1', 'pay_A', 15100, 'upi');
  r := r || jsonb_build_object('first', jsonb_build_object('already', x->'already', 'uid', x->>'member_uid', 'receipt', x->'payment'->>'receipt_no'));
  x := public.mark_registration_paid('order_SO1', 'pay_A', 15100, 'upi');
  r := r || jsonb_build_object('replay_same_payment', jsonb_build_object('already', x->'already', 'duplicate', x->'duplicate'));
  x := public.mark_registration_paid('order_SO1', 'pay_B', 15100, 'upi');
  r := r || jsonb_build_object('second_payment_same_order', jsonb_build_object('already', x->'already', 'duplicate', x->'duplicate'));
  x := public.mark_registration_paid('order_SO1', 'pay_B', 15100, 'upi');
  r := r || jsonb_build_object('extras_rows', (select count(*) from public.registration_payment_extras where razorpay_order_id='order_SO1'),
    'refund_notifications', (select count(*) from public.admin_notifications where user_id=u and kind='payment_duplicate'),
    'paid_rows', (select count(*) from public.registration_payments where user_id=u and status='paid'),
    'receipts', (select count(receipt_no) from public.registration_payments where user_id=u),
    'status', (select registration_status from public.profiles where id=u));
  raise exception 'RESULTS %', r;
end $t$;
