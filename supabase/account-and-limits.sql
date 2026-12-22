-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again. It doesn't change or remove any existing data.

-- 1. Hourly count of research assistant questions per user, shared by all copies of the server.
create table if not exists public.assistant_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null default now(),
  questions int not null default 0
);

-- Nobody can read or change the counts directly; only the function below can.
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;

-- Counts one question for the signed-in user and returns how many they've asked this hour.
create or replace function public.count_assistant_question()
returns int
language sql
security definer
set search_path = ''
as $$
  insert into public.assistant_usage as u (user_id, window_start, questions)
  values (auth.uid(), now(), 1)
  on conflict (user_id) do update set
    questions = case when u.window_start < now() - interval '1 hour' then 1 else u.questions + 1 end,
    window_start = case when u.window_start < now() - interval '1 hour' then now() else u.window_start end
  returning questions;
$$;

-- 2. Lets a signed-in user delete their own account and everything saved in it.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  delete from public.positions where portfolio_id in (select id from public.portfolios where user_id = me);
  delete from public.portfolios where user_id = me;
  delete from public.watchlists where user_id = me;
  delete from auth.users where id = me;
end;
$$;

-- Only signed-in users can call these.
revoke all on function public.count_assistant_question() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.count_assistant_question() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
