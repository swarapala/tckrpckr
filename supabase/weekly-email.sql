-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again. It doesn't change or remove any existing data, and the key stays the same.
-- The answer at the end is the key to copy into Vercel as CRON_SECRET. Don't share it.

begin;

-- 1. Who wants the weekly email. Nobody is signed up until they turn it on in Settings.
create table if not exists public.weekly_email (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  stop_code uuid not null unique default gen_random_uuid(), -- in the unsubscribe link of each email
  last_week date                                            -- the Friday of the last week that was emailed
);

alter table public.weekly_email enable row level security;
drop policy if exists "Own weekly email setting only" on public.weekly_email;
create policy "Own weekly email setting only" on public.weekly_email
  for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.weekly_email from anon, authenticated;
grant select on public.weekly_email to authenticated;

-- Turns the signed-in user's weekly email on or off.
create or replace function public.set_weekly_email(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.weekly_email as w (user_id, enabled) values (auth.uid(), p_on)
  on conflict (user_id) do update set enabled = excluded.enabled;
end;
$$;

-- The unsubscribe link. It works without signing in, so it only takes the code from the email.
create or replace function public.stop_weekly_email(p_code uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.weekly_email set enabled = false where stop_code = p_code;
$$;

-- 2. A key that only the website's server knows. The two functions below refuse to run without it,
--    because they read other people's email addresses and tickers.
create table if not exists public.weekly_email_key (
  only_row boolean primary key default true check (only_row),
  key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
insert into public.weekly_email_key (only_row) values (true) on conflict do nothing;
alter table public.weekly_email_key enable row level security;
revoke all on public.weekly_email_key from anon, authenticated;

-- Everyone who should still get the email about the week that ended on p_week.
create or replace function public.weekly_email_due(p_key text, p_week date)
returns table (user_id uuid, email text, stop_code uuid, tickers text[])
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.weekly_email_key k where k.key = p_key) then
    raise exception 'Wrong key';
  end if;
  return query
    select w.user_id, u.email::text, w.stop_code, array_agg(distinct upper(p.ticker)::text)
    from public.weekly_email w
    join auth.users u on u.id = w.user_id
    join public.portfolios f on f.user_id = w.user_id
    join public.positions p on p.portfolio_id = f.id
    where w.enabled and u.email_confirmed_at is not null
      and (w.last_week is null or w.last_week < p_week)
    group by w.user_id, u.email, w.stop_code
    order by w.user_id;
end;
$$;

-- Marks a week as emailed just before sending. Answers false if another run already did, so nobody gets it
-- twice. With p_undo it takes the mark off again, after an email that couldn't be sent.
create or replace function public.claim_weekly_email(p_key text, p_user uuid, p_week date, p_undo boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.weekly_email_key k where k.key = p_key) then
    raise exception 'Wrong key';
  end if;
  if p_undo then
    update public.weekly_email set last_week = null where user_id = p_user and last_week = p_week;
  else
    update public.weekly_email set last_week = p_week
      where user_id = p_user and enabled and (last_week is null or last_week < p_week);
  end if;
  return found;
end;
$$;

revoke all on function public.set_weekly_email(boolean) from public, anon;
grant execute on function public.set_weekly_email(boolean) to authenticated;
revoke all on function public.stop_weekly_email(uuid) from public;
grant execute on function public.stop_weekly_email(uuid) to anon, authenticated;
revoke all on function public.weekly_email_due(text, date) from public, authenticated;
grant execute on function public.weekly_email_due(text, date) to anon;
revoke all on function public.claim_weekly_email(text, uuid, date, boolean) from public, authenticated;
grant execute on function public.claim_weekly_email(text, uuid, date, boolean) to anon;

commit;

select key as "Copy this into Vercel as CRON_SECRET" from public.weekly_email_key;
