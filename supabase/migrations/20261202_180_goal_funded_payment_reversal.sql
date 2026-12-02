BEGIN;
CREATE OR REPLACE FUNCTION public.cero_delete_transaction(p_transaction_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
uid uuid := auth.uid();
t public.transactions%rowtype;
r public.recurring_transactions%rowtype;
g public.savings_goals%rowtype;
gc public.goal_contributions%rowtype;
src_group text;
dst_group text;
latest_tx_id uuid;
latest_tx_date date;
restored_next_due date;
goal_new_amount numeric := 0;
begin
if uid is null then
raise exception 'Authentication required';
end if;

/* Lock transaction */
select *
into t
from public.transactions
where id = p_transaction_id
and user_id = uid
for update;

if not found then
raise exception 'Transaction not found';
end if;

/* Lock recurring rule */
if t.recurring_transaction_id is not null then
select *
into r
from public.recurring_transactions
where id = t.recurring_transaction_id
and user_id = uid
for update;
end if;

/* Lock goal */
if t.savings_goal_id is not null then
select *
into g
from public.savings_goals
where id = t.savings_goal_id
and user_id = uid
for update;

/* Find linked goal contribution */
if t.goal_contribution_id is not null then
select *
into gc
from public.goal_contributions
where id = t.goal_contribution_id
and user_id = uid
for update;
else
select *
into gc
from public.goal_contributions
where transaction_id = t.id
and user_id = uid
limit 1
for update;
end if;
end if;

/* Lock source account */
if t.account_id is not null then
select category
into src_group
from public.accounts
where id = t.account_id
and user_id = uid
for update;

if not found then
raise exception 'Source account not found';
end if;
end if;

/* Lock destination account */
if t.type = 'transfer'
and t.to_account_id is not null then
select category
into dst_group
from public.accounts
where id = t.to_account_id
and user_id = uid
for update;

if not found then
raise exception 'Destination account not found';
end if;
end if;

/* Serialize removal of attributed spending with other goal funding writes. */
if t.funded_by_goal_id is not null then
perform 1 from public.savings_goals
where id=t.funded_by_goal_id and user_id=uid
for update;
end if;

/* Reverse source account effect */
if t.account_id is not null then
update public.accounts
set balance =
coalesce(balance, 0)
-
case
when t.type = 'income' then
case
when category = 'liability' then -t.amount
else t.amount
end
else
case
when category = 'liability' then t.amount
else -t.amount
end
end,
updated_at = now()
where id = t.account_id
and user_id = uid;
end if;

/* Reverse transfer destination effect */
if t.type = 'transfer'
and t.to_account_id is not null then
update public.accounts
set balance =
coalesce(balance, 0)
-
case
when category = 'liability' then -t.amount
else t.amount
end,
updated_at = now()
where id = t.to_account_id
and user_id = uid;
end if;

/* Delete linked goal contribution */
if gc.id is not null then
delete from public.goal_contributions
where id = gc.id
and user_id = uid;
end if;

/* Delete transaction */
delete from public.transactions
where id = t.id
and user_id = uid;

/* =====================================================
RESTORE SAVINGS GOAL
===================================================== */
if g.id is not null AND t.source_type IS DISTINCT FROM 'goal_withdrawal' AND NOT (lower(trim(coalesce(t.note,''))) LIKE 'use % funds') then
select least(
g.target_amount,
greatest(
0,
coalesce(g.starting_amount, 0)
+ coalesce(sum(c.amount), 0)
)
)
into goal_new_amount
from public.goal_contributions c
where c.goal_id = g.id
and c.user_id = uid;

if coalesce(g.contribution_mode, 'flexible') = 'fixed' then
/*
* Rebuild fixed schedule and find the first occurrence
* that is no longer posted.
*/
with recursive goal_schedule as (
select
1 as occurrence_number,
g.start_date as due_date

union all

select
occurrence_number + 1,
public.cero_goal_next_due_date(
due_date,
g.frequency
)
from goal_schedule
where occurrence_number < coalesce(g.duration_count, 1)
)
select s.due_date
into restored_next_due
from goal_schedule s
where not exists (
select 1
from public.goal_contributions c
where c.goal_id = g.id
and c.user_id = uid
and c.occurrence_key =
g.id::text || ':' || s.due_date::text
)
order by s.occurrence_number
limit 1;

update public.savings_goals
set current_amount = goal_new_amount,
next_due_date = restored_next_due,
completed_at =
case
when goal_new_amount >= target_amount - 0.005
then completed_at
else null
end,
updated_at = now()
where id = g.id
and user_id = uid;

else
update public.savings_goals
set current_amount = goal_new_amount,
completed_at =
case
when goal_new_amount >= target_amount - 0.005
then completed_at
else null
end,
updated_at = now()
where id = g.id
and user_id = uid;
end if;
end if;

/* =====================================================
RESTORE RECURRING RULE
===================================================== */
if t.recurring_transaction_id is not null
and r.id is not null then

select
tx.id,
tx.date
into
latest_tx_id,
latest_tx_date
from public.transactions tx
where tx.user_id = uid
and tx.recurring_transaction_id = r.id
order by
tx.recurring_posted_for_date desc nulls last,
tx.date desc,
tx.created_at desc,
tx.id desc
limit 1;

if coalesce(r.payment_mode, 'fixed') = 'fixed'
and t.recurring_posted_for_date is not null then
restored_next_due := t.recurring_posted_for_date;

elsif t.recurring_posted_for_date is not null then
restored_next_due := t.recurring_posted_for_date;

else
restored_next_due :=
coalesce(
r.next_due_date,
r.start_date
);
end if;

update public.recurring_transactions
set is_active = true,
completed_at = null,
next_due_date = restored_next_due,
last_posted_transaction_id = latest_tx_id,
last_posted_date = latest_tx_date,
updated_at = now()
where id = r.id
and user_id = uid;
end if;
end;
$function$;
COMMIT;
