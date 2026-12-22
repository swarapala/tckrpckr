-- Run once in Supabase: SQL Editor > New query > paste all of this > Run.
-- Safe to run again. It doesn't change or remove any existing data.

-- 1. The options each user enters. Closed ones are kept, because they make up the realized profit or loss.
create table if not exists public.option_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ticker text not null check (char_length(ticker) between 1 and 10),
  type text not null check (type in ('put', 'call')),
  side text not null check (side in ('bought', 'sold')),
  strike numeric not null check (strike > 0),
  expiry date not null,
  contracts int not null check (contracts > 0),
  premium numeric not null check (premium >= 0), -- per share, when opened
  opened_on date not null default current_date,
  closed_on date,
  close_price numeric check (close_price >= 0),  -- per share, when closed; 0 if it expired worthless
  created_at timestamptz not null default now(),
  check ((closed_on is null) = (close_price is null))
);

create index if not exists option_positions_user_id_idx on public.option_positions (user_id);

-- 2. Each user can only see and change their own.
alter table public.option_positions enable row level security;
drop policy if exists "Users manage their own options" on public.option_positions;
create policy "Users manage their own options" on public.option_positions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.option_positions from anon;
grant select, insert, update, delete on public.option_positions to authenticated;

-- 3. Closes some or all contracts of one position. Closing some splits it into an open and a closed part.
create or replace function public.close_option(p_id uuid, p_contracts int, p_price numeric, p_closed_on date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  o public.option_positions;
begin
  select * into o from public.option_positions
    where id = p_id and user_id = auth.uid() and closed_on is null
    for update;
  if not found then
    raise exception 'No open option with that id';
  end if;
  if p_contracts is null or p_contracts < 1 or p_contracts > o.contracts then
    raise exception 'Contracts must be between 1 and %', o.contracts;
  end if;

  if p_contracts = o.contracts then
    update public.option_positions set closed_on = p_closed_on, close_price = p_price where id = o.id;
  else
    update public.option_positions set contracts = o.contracts - p_contracts where id = o.id;
    insert into public.option_positions
      (user_id, ticker, type, side, strike, expiry, contracts, premium, opened_on, closed_on, close_price)
    values
      (o.user_id, o.ticker, o.type, o.side, o.strike, o.expiry, p_contracts, o.premium, o.opened_on, p_closed_on, p_price);
  end if;
end;
$$;

revoke all on function public.close_option(uuid, int, numeric, date) from public, anon;
grant execute on function public.close_option(uuid, int, numeric, date) to authenticated;
