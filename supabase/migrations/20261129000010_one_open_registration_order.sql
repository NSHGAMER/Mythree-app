-- Mythree – 0010: at most ONE open (unpaid) registration order per member, enforced by the database.
-- Before this, two browser tabs pressing "Pay" at the same moment could each create a Razorpay order (the "re-use the
-- open order" check in registration-order was not atomic). Both orders were payable; a second payment was caught and
-- flagged for refund, but the member could still be charged twice. With this index the second insert fails and the
-- Edge Function returns the first order instead.

-- Close any duplicate open orders that already exist (keep the newest per member).
update public.registration_payments r set status = 'failed', failure_reason = 'superseded_duplicate_open_order', last_checked_at = now()
where r.status = 'created'
  and exists (select 1 from public.registration_payments n
              where n.user_id = r.user_id and n.status = 'created' and (n.created_at, n.id) > (r.created_at, r.id));

create unique index registration_payments_one_open on public.registration_payments (user_id) where status = 'created';
