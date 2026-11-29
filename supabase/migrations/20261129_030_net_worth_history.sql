-- Derived cache only; never changes financial source records.
begin;
create table if not exists public.net_worth_history (
 user_id uuid not null references auth.users(id) on delete cascade,
 snapshot_date date not null,
 snapshot_type text not null check (snapshot_type in ('opening','midmonth')),
 total_assets numeric not null,
 total_liabilities numeric not null check (total_liabilities>=0),
 net_worth numeric generated always as (total_assets-total_liabilities) stored,
 calculated_at timestamptz not null default now(),
 primary key(user_id,snapshot_date,snapshot_type),
 check ((snapshot_type='opening' and extract(day from snapshot_date)=1) or (snapshot_type='midmonth' and extract(day from snapshot_date)=15))
);
alter table public.net_worth_history enable row level security;
revoke all on public.net_worth_history from public,anon,authenticated;
grant select on public.net_worth_history to authenticated;
drop policy if exists net_worth_read_own on public.net_worth_history;
create policy net_worth_read_own on public.net_worth_history for select to authenticated using(auth.uid()=user_id);
create or replace function public.cero_cache_net_worth_history(p_points jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if jsonb_typeof(p_points) is distinct from 'array' or jsonb_array_length(p_points)>2400 then raise exception 'Invalid history'; end if;
 insert into public.net_worth_history(user_id,snapshot_date,snapshot_type,total_assets,total_liabilities)
 select uid,p.date,p.type,p.assets,p.liabilities
 from jsonb_to_recordset(p_points) as p(date date,type text,assets numeric,liabilities numeric)
 where p.date<=current_date
 on conflict(user_id,snapshot_date,snapshot_type) do update set total_assets=excluded.total_assets,total_liabilities=excluded.total_liabilities,calculated_at=now()
 where (net_worth_history.total_assets,net_worth_history.total_liabilities) is distinct from (excluded.total_assets,excluded.total_liabilities);
end; $$;
revoke all on function public.cero_cache_net_worth_history(jsonb) from public,anon;
grant execute on function public.cero_cache_net_worth_history(jsonb) to authenticated;
commit;
