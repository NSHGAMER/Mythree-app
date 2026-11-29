-- STAGING ONLY – never apply to production. Helpers for loadtest/registration-e2e.mjs.
-- The e-mail confirmation itself is real (Supabase Auth sends it through the custom SMTP provider and the script calls the
-- real /auth/v1/verify endpoint), but reading 600 test inboxes is impractical, so the script reads the one-time token that
-- Supabase Auth stored for the confirmation link. Only the dedicated e2e-runner account may call this, and only for
-- addresses of the test pattern. Remove with the DROP at the bottom after the test.
create or replace function public._e2e_confirmation_token(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if (select email from auth.users where id = auth.uid()) <> 'e2e-runner@mythree.test' then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_email !~ '^[a-z0-9._-]+\+mythree-e2e-[0-9a-z-]+@' then raise exception 'NOT_A_TEST_ADDRESS' using errcode = '22023'; end if;
  return (select t.token_hash from auth.one_time_tokens t join auth.users u on u.id = t.user_id
          where lower(u.email) = lower(p_email) and t.token_type = 'confirmation_token' order by t.created_at desc limit 1);
end $$;
revoke execute on function public._e2e_confirmation_token(text) from public, anon;
grant execute on function public._e2e_confirmation_token(text) to authenticated;

-- after the test:
-- drop function if exists public._e2e_confirmation_token(text);
-- delete from auth.users where email like '%+mythree-e2e-%';
