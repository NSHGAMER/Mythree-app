-- 0014 Launch monitor (read-only). One admin-only call that summarises registrations, payment outcomes, the current wave,
-- recent problems and database health, for the launch-day "Launch monitor" page. No tables, no writes, no new service.

create or replace function public.admin_launch_monitor()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_now timestamptz := now();
  v_paid_30 integer;
  v_failed_30 integer;
begin
  perform public.assert_admin();

  select count(*) filter (where status = 'paid'), count(*) filter (where status = 'failed')
    into v_paid_30, v_failed_30
  from public.registration_payments where updated_at > v_now - interval '30 minutes';

  return jsonb_build_object(
    'generated_at', v_now,
    -- every member (admins excluded) in exactly one bucket
    'registrations', (
      select jsonb_build_object(
        'confirmed', count(*) filter (where p.registration_status = 'confirmed'),
        'cancelled', count(*) filter (where p.registration_status = 'cancelled'),
        'pending_total', count(*) filter (where p.registration_status = 'pending_payment'),
        'pending_not_started', count(*) filter (where p.registration_status = 'pending_payment' and x.orders = 0),
        'pending_in_checkout', count(*) filter (where p.registration_status = 'pending_payment' and x.open_orders > 0),
        'pending_failed_can_retry', count(*) filter (where p.registration_status = 'pending_payment' and x.orders > 0
                                                       and x.open_orders = 0 and x.paid = 0),
        -- paid but not confirmed must be 0: the confirmation and the payment are one transaction
        'paid_not_confirmed', count(*) filter (where p.registration_status = 'pending_payment' and x.paid > 0),
        'recoverable', count(*) filter (where p.registration_status = 'pending_payment' and (x.open_orders > 0 or x.orders > 0)))
      from public.profiles p
      cross join lateral (
        select count(*) as orders,
               count(*) filter (where r.status = 'created') as open_orders,
               count(*) filter (where r.status = 'paid') as paid
        from public.registration_payments r where r.user_id = p.id) x
      where p.role <> 'admin'),
    'payments', jsonb_build_object(
      'paid_total', (select count(*) from public.registration_payments where status = 'paid'),
      'failed_total', (select count(*) from public.registration_payments where status = 'failed'),
      'open_orders', (select count(*) from public.registration_payments where status = 'created'),
      'open_orders_older_than_15_min', (select count(*) from public.registration_payments
                                         where status = 'created' and created_at < v_now - interval '15 minutes'),
      'refund_required', (select count(*) from public.registration_payments where failure_reason = 'DUPLICATE_PAYMENT_REFUND_REQUIRED'),
      'paid_last_30_min', v_paid_30,
      'failed_last_30_min', v_failed_30,
      'failure_rate_last_30_min', case when v_paid_30 + v_failed_30 = 0 then 0
                                       else round(100.0 * v_failed_30 / (v_paid_30 + v_failed_30), 1) end),
    -- 10-minute windows of the last 3 hours (newest first) – a wave shows up as a burst of sign-ups
    'windows', coalesce((
      select jsonb_agg(jsonb_build_object('start', w.start, 'signups', w.signups, 'confirmed', w.confirmed, 'failed', w.failed)
                       order by w.start desc)
      from (
        select g.start,
               (select count(*) from public.profiles p where p.role <> 'admin' and p.created_at >= g.start and p.created_at < g.start + interval '10 minutes') as signups,
               (select count(*) from public.profiles p where p.role <> 'admin' and p.registration_confirmed_at >= g.start and p.registration_confirmed_at < g.start + interval '10 minutes') as confirmed,
               (select count(*) from public.registration_payments r where r.status = 'failed' and r.updated_at >= g.start and r.updated_at < g.start + interval '10 minutes') as failed
        from generate_series(date_bin('10 minutes', v_now, timestamptz '2026-01-01') - interval '170 minutes',
                             date_bin('10 minutes', v_now, timestamptz '2026-01-01'), interval '10 minutes') as g(start)
      ) w where w.signups + w.confirmed + w.failed > 0), '[]'::jsonb),
    'signups_last_15_min', (select count(*) from public.profiles where role <> 'admin' and created_at > v_now - interval '15 minutes'),
    'problems', jsonb_build_object(
      'failed_jobs_24h', coalesce((
        select jsonb_agg(jsonb_build_object('job', j.jobname, 'at', d.start_time, 'message', left(d.return_message, 200)) order by d.start_time desc)
        from (select * from cron.job_run_details where status = 'failed' and start_time > v_now - interval '24 hours'
              order by start_time desc limit 10) d
        join cron.job j on j.jobid = d.jobid), '[]'::jsonb),
      'notifications_waiting', (select queue_length from pgmq.metrics('notifications'))),
    'health', jsonb_build_object(
      'db_bytes', pg_database_size(current_database()),
      'db_limit_bytes', 500 * 1024 * 1024,
      'storage_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects),
      'connections', (select count(*) from pg_stat_activity where datname = current_database()),
      'max_connections', current_setting('max_connections')::integer,
      'jobs', coalesce((select jsonb_agg(jsonb_build_object('job', j.jobname, 'schedule', j.schedule,
          'last_status', (select d.status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
          'last_run', (select d.start_time from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1)) order by j.jobname)
        from cron.job j where j.jobname like 'mythree-%'), '[]'::jsonb)));
end $$;

revoke execute on function public.admin_launch_monitor() from public, anon;
grant execute on function public.admin_launch_monitor() to authenticated;
