-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again. It doesn't change or remove any saved portfolio, option or watchlist.

begin;

-- 1. Privacy. Each person can only see and change their own portfolio, positions and watchlist.
--    Any older rules on these three tables are replaced, so nothing looser is left behind.
do $$
declare
  p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('portfolios', 'positions', 'watchlists')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;

alter table public.portfolios enable row level security;
alter table public.positions enable row level security;
alter table public.watchlists enable row level security;

create policy "Own portfolios only" on public.portfolios
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Own watchlists only" on public.watchlists
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Positions in own portfolios only" on public.positions
  for all to authenticated
  using (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())))
  with check (portfolio_id in (select id from public.portfolios where user_id = (select auth.uid())));

revoke all on public.portfolios, public.positions, public.watchlists from anon;
revoke all on public.portfolios, public.positions, public.watchlists from authenticated;
grant select, insert, update, delete on public.portfolios, public.positions, public.watchlists to authenticated;

-- Keeps these lookups quick as the tables grow
create index if not exists portfolios_user_id_idx on public.portfolios (user_id);
create index if not exists positions_portfolio_id_idx on public.positions (portfolio_id);
create index if not exists watchlists_user_id_idx on public.watchlists (user_id);

-- 2. Limits on AI questions, including one for the whole site, which caps the bill.
--    To change a limit later: Table Editor > assistant_limits > edit the number. It applies right away.
create table if not exists public.assistant_limits (
  only_row boolean primary key default true check (only_row),
  per_person_per_hour int not null default 20,
  per_person_per_day int not null default 30,
  whole_site_per_day int not null default 100,
  counted_on date not null default current_date, -- the day that questions_that_day is about
  questions_that_day int not null default 0
);
insert into public.assistant_limits (only_row) values (true) on conflict do nothing;

alter table public.assistant_limits enable row level security;
revoke all on public.assistant_limits from anon, authenticated;

alter table public.assistant_usage add column if not exists counted_on date not null default current_date;
alter table public.assistant_usage add column if not exists questions_that_day int not null default 0;

-- Counts one question for the signed-in user if every limit allows it, and answers 'ok'.
-- Otherwise nothing is counted, and the answer is the limit that was reached: 'hour', 'day' or 'site'.
create or replace function public.use_assistant_question()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'America/New_York')::date;
  site public.assistant_limits;
  mine public.assistant_usage;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  -- Locking this row makes questions count one at a time, so the limits can't be overshot
  select * into strict site from public.assistant_limits for update;
  insert into public.assistant_usage (user_id) values (me) on conflict do nothing;
  select * into strict mine from public.assistant_usage where user_id = me for update;

  if mine.window_start < now() - interval '1 hour' then
    mine.window_start := now();
    mine.questions := 0;
  end if;
  if mine.counted_on <> today then
    mine.questions_that_day := 0;
  end if;
  if site.counted_on <> today then
    site.questions_that_day := 0;
  end if;

  if mine.questions >= site.per_person_per_hour then return 'hour'; end if;
  if mine.questions_that_day >= site.per_person_per_day then return 'day'; end if;
  if site.questions_that_day >= site.whole_site_per_day then return 'site'; end if;

  update public.assistant_usage set
    window_start = mine.window_start,
    questions = mine.questions + 1,
    counted_on = today,
    questions_that_day = mine.questions_that_day + 1
  where user_id = me;
  update public.assistant_limits set
    counted_on = today,
    questions_that_day = site.questions_that_day + 1
  where only_row;
  return 'ok';
end;
$$;

revoke all on function public.use_assistant_question() from public, anon;
grant execute on function public.use_assistant_question() to authenticated;

commit;

-- 3. The check. Every row should say "private".
select
  c.relname as table_name,
  case
    when c.relrowsecurity
      and not has_table_privilege('anon', c.oid, 'select, insert, update, delete')
      and not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname
          and (p.roles <> '{authenticated}' or coalesce(p.qual, p.with_check, '') not like '%auth.uid()%')
      )
    then 'private'
    else 'NOT PRIVATE: send this to Claude'
  end as result
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by 1;
