-- Resets learning state of test accounts so the integration/load tests can be re-run.
-- Note: this also clears the demo progress of loadtest+1 (docs/DEMONSTRATION_GUIDE.md); running tests/db integration tests afterwards rebuilds it (12 chapters, 1,800 XP).
-- Only touches accounts on the reserved .test domain.
delete from public.exam_results where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.exam_sessions where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.video_progress where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.exam_requests where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.test_attempts where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.chapter_progress where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.challenge_instances where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.xp_events where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.user_badges where user_id in (select id from public.profiles where email like '%@mythree.test');
delete from public.admin_notifications where user_id in (select id from public.profiles where email like '%@mythree.test');
update public.profiles set xp = 0, current_streak = 0, longest_streak = 0, last_active_date = null, city = 'Bengaluru'
 where email like '%@mythree.test';
delete from public.rate_limits where true;
delete from public.rate_limit_hits where true;
