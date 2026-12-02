BEGIN;
-- Recurring income may arrive in multiple deposits (for example salary + allowances).
-- Keep the scheduled occurrence open until cumulative receipts reach the planned amount.
-- The existing transaction update/delete RPCs remain responsible for atomic balance corrections.

CREATE OR REPLACE FUNCTION public.cero_post_recurring_transaction(p_recurring_transaction_id uuid, p_amount numeric DEFAULT NULL::numeric, p_transaction_date date DEFAULT CURRENT_DATE, p_posted_for_date date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
uid uuid := auth.uid();

r public.recurring_transactions%rowtype;

tx_id uuid;
src_group text;
dst_group text;

tx_amount numeric;
tx_date date;
occurrence_date date;
occurrence_key text;

paid_total numeric := 0;
paid_for_occurrence numeric := 0;

remaining_debt numeric;
remaining_for_occurrence numeric;

completes_debt boolean := false;
completes_occurrence boolean := false;

next_date date;
begin
if uid is null then
raise exception 'Authentication required';
end if;

/*
* Lock recurring rule.
*/
select *
into r
from public.recurring_transactions
where id = p_recurring_transaction_id
and user_id = uid
for update;

if not found then
raise exception 'Recurring rule not found';
end if;

if r.is_archived then
raise exception 'Recurring rule is archived';
end if;

if not r.is_active then
raise exception 'Recurring rule is paused or completed';
end if;

tx_date := coalesce(
p_transaction_date,
current_date
);

occurrence_date := coalesce(
p_posted_for_date,
r.next_due_date,
tx_date
);

tx_amount := coalesce(
p_amount,
r.amount
);

if tx_amount is null or tx_amount <= 0 then
raise exception 'Invalid amount';
end if;

if r.type not in (
'income',
'expense',
'transfer'
) then
raise exception 'Invalid recurring transaction type';
end if;

if r.account_id is null then
raise exception 'Source account is required';
end if;

if r.type = 'transfer'
and (
r.to_account_id is null
or r.to_account_id = r.account_id
) then
raise exception 'Valid destination account required';
end if;


/*
* ---------------------------------------------------------
* FIXED OCCURRENCE
* ---------------------------------------------------------
*
* A fixed rule can only post once for a scheduled
* occurrence.
*/
if r.type <> 'income' and coalesce(r.payment_mode, 'fixed') = 'fixed' then

occurrence_key :=
r.id::text || ':' || occurrence_date::text;

if exists (
select 1
from public.transactions t
where t.user_id = uid
and t.recurring_transaction_id = r.id
and (
t.recurring_occurrence_key = occurrence_key
or t.recurring_posted_for_date = occurrence_date
)
) then
raise exception
'This recurring occurrence has already been posted';
end if;

else

/*
* Flexible payments may have multiple transactions
* against the same occurrence.
*/
occurrence_key := null;

end if;


/*
* ---------------------------------------------------------
* LOCK ACCOUNTS
* ---------------------------------------------------------
*/

select category
into src_group
from public.accounts
where id = r.account_id
and user_id = uid
for update;

if not found then
raise exception 'Source account not found';
end if;


if r.type = 'transfer' then

select category
into dst_group
from public.accounts
where id = r.to_account_id
and user_id = uid
for update;

if not found then
raise exception 'Destination account not found';
end if;

end if;


/*
* ---------------------------------------------------------
* FINITE DEBT
* ---------------------------------------------------------
*/

if r.type = 'transfer'
and r.total_amount is not null
and r.total_amount > 0 then

select coalesce(sum(t.amount), 0)
into paid_total
from public.transactions t
where t.user_id = uid
and t.recurring_transaction_id = r.id;

remaining_debt :=
greatest(
0,
r.total_amount - paid_total
);

if remaining_debt <= 0.005 then
raise exception 'Debt is already paid off';
end if;

/*
* Never allow overpayment beyond the total debt.
*/
IF coalesce(r.payment_mode,'fixed')='fixed' AND coalesce(r.duration_count,0)>0 AND (SELECT count(DISTINCT coalesce(t.recurring_posted_for_date,t.date)) FROM public.transactions t WHERE t.user_id=uid AND t.recurring_transaction_id=r.id)>=r.duration_count-1 THEN
  tx_amount := remaining_debt;
ELSE
  tx_amount := least(tx_amount,remaining_debt);
END IF;

completes_debt :=
tx_amount >= remaining_debt - 0.005;

end if;


/*
* ---------------------------------------------------------
* FLEXIBLE PERIOD CALCULATION
* ---------------------------------------------------------
*
* Example:
*
* Planned = 1000
*
* payment 1 = 300
* payment 2 = 300
* payment 3 = 400
*
* All three belong to the SAME occurrence_date.
*
* next_due_date advances only after the cumulative
* amount reaches 1000.
*/

if r.type = 'income' or coalesce(r.payment_mode, 'fixed') = 'flexible' then

select coalesce(sum(t.amount), 0)
into paid_for_occurrence
from public.transactions t
where t.user_id = uid
and t.recurring_transaction_id = r.id
and t.recurring_posted_for_date = occurrence_date;

remaining_for_occurrence :=
greatest(
0,
r.amount - paid_for_occurrence
);

/*
* If the period was already covered, do not silently
* attach another payment to the completed period.
*/
if remaining_for_occurrence <= 0.005 then
raise exception
'This recurring period has already been fully paid';
end if;

/*
* A flexible payment may finish the current period.
*
* We intentionally allow a payment larger than the
* remaining period amount because the overall debt
* balance is still the hard upper limit.
*/
completes_occurrence :=
paid_for_occurrence + tx_amount
>= r.amount - 0.005;

else

/*
* One fixed payment consumes one occurrence.
*/
completes_occurrence := true;

end if;


/*
* ---------------------------------------------------------
* CREATE TRANSACTION
* ---------------------------------------------------------
*/

insert into public.transactions (
user_id,
account_id,
to_account_id,
category_id,
amount,
type,
date,
note,

recurring_transaction_id,
recurring_posted_for_date,

source_type,
recurring_occurrence_key
)
values (
uid,

r.account_id,

case
when r.type = 'transfer'
then r.to_account_id
else null
end,

r.category_id,

tx_amount,

r.type,

tx_date,

coalesce(
nullif(trim(p_note), ''),
nullif(trim(r.note), ''),
r.name || ' · Recurring'
),

r.id,

occurrence_date,

'recurring',

occurrence_key
)
returning id into tx_id;


/*
* ---------------------------------------------------------
* SOURCE ACCOUNT BALANCE
* ---------------------------------------------------------
*/

update public.accounts
set
balance =
coalesce(balance, 0)
+
case

when r.type = 'income' then

case
when category = 'liability'
then -tx_amount
else tx_amount
end

else

case
when category = 'liability'
then tx_amount
else -tx_amount
end

end,

updated_at = now()

where id = r.account_id
and user_id = uid;


/*
* ---------------------------------------------------------
* DESTINATION ACCOUNT
* ---------------------------------------------------------
*/

if r.type = 'transfer' then

update public.accounts
set
balance =
coalesce(balance, 0)
+
case
when category = 'liability'
then -tx_amount
else tx_amount
end,

updated_at = now()

where id = r.to_account_id
and user_id = uid;

end if;


/*
* ---------------------------------------------------------
* CALCULATE NEXT OCCURRENCE
* ---------------------------------------------------------
*/

next_date := public.cero_next_anchored_due_date(occurrence_date, r.frequency, r.schedule_anchor_day);


/*
* ---------------------------------------------------------
* COMPLETE ENTIRE DEBT
* ---------------------------------------------------------
*/

if completes_debt then

update public.recurring_transactions
set
is_active = false,
completed_at = tx_date,
next_due_date = null,

last_posted_date = tx_date,
last_posted_transaction_id = tx_id,

updated_at = now()

where id = r.id
and user_id = uid;


/*
* ---------------------------------------------------------
* PERIOD COMPLETED
* ---------------------------------------------------------
*/

elsif completes_occurrence then

update public.recurring_transactions
set
next_due_date = next_date,

last_posted_date = tx_date,
last_posted_transaction_id = tx_id,

updated_at = now()

where id = r.id
and user_id = uid;


/*
* ---------------------------------------------------------
* FLEXIBLE PARTIAL PAYMENT
* ---------------------------------------------------------
*
* Keep next_due_date unchanged.
*/

else

update public.recurring_transactions
set
last_posted_date = tx_date,
last_posted_transaction_id = tx_id,
updated_at = now()

where id = r.id
and user_id = uid;

end if;


return tx_id;
end;
$function$;


REVOKE ALL ON FUNCTION public.cero_post_recurring_transaction(uuid,numeric,date,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cero_post_recurring_transaction(uuid,numeric,date,date,text) TO authenticated;


CREATE OR REPLACE FUNCTION public.cero_post_goal_funded_debt(p_goal_id uuid, p_recurring_transaction_id uuid, p_amount numeric DEFAULT NULL::numeric, p_transaction_date date DEFAULT CURRENT_DATE, p_posted_for_date date DEFAULT NULL::date, p_note text DEFAULT NULL::text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
uid uuid := auth.uid();

r public.recurring_transactions%rowtype;
g public.savings_goals%rowtype;
v_balance numeric;

tx_id uuid;
src_group text;
dst_group text;

tx_amount numeric;
tx_date date;
occurrence_date date;
occurrence_key text;

paid_total numeric := 0;
paid_for_occurrence numeric := 0;

remaining_debt numeric;
remaining_for_occurrence numeric;

completes_debt boolean := false;
completes_occurrence boolean := false;

next_date date;
begin
if uid is null then
raise exception 'Authentication required';
end if;

/*
* Lock recurring rule.
*/
select *
into r
from public.recurring_transactions
where id = p_recurring_transaction_id
and user_id = uid
for update;

if not found then
raise exception 'Recurring rule not found';
end if;

select * into g from public.savings_goals where id=p_goal_id and user_id=uid;
if not found or g.is_archived or g.to_account_id is null then raise exception 'Invalid savings goal'; end if;
if r.type <> 'transfer' or not exists(select 1 from public.accounts where id=r.to_account_id and user_id=uid and category='liability' and not is_archived) then raise exception 'Debt rule required'; end if;
r.account_id := g.to_account_id;
if r.is_archived then
raise exception 'Recurring rule is archived';
end if;

if not r.is_active then
raise exception 'Recurring rule is paused or completed';
end if;

tx_date := coalesce(
p_transaction_date,
current_date
);

occurrence_date := coalesce(
p_posted_for_date,
r.next_due_date,
tx_date
);

tx_amount := coalesce(
p_amount,
r.amount
);

if tx_amount is null or tx_amount <= 0 then
raise exception 'Invalid amount';
end if;

if r.type not in (
'income',
'expense',
'transfer'
) then
raise exception 'Invalid recurring transaction type';
end if;

if r.account_id is null then
raise exception 'Source account is required';
end if;

if r.type = 'transfer'
and (
r.to_account_id is null
or r.to_account_id = r.account_id
) then
raise exception 'Valid destination account required';
end if;


/*
* ---------------------------------------------------------
* FIXED OCCURRENCE
* ---------------------------------------------------------
*
* A fixed rule can only post once for a scheduled
* occurrence.
*/
if r.type <> 'income' and coalesce(r.payment_mode, 'fixed') = 'fixed' then

occurrence_key :=
r.id::text || ':' || occurrence_date::text;

if exists (
select 1
from public.transactions t
where t.user_id = uid
and t.recurring_transaction_id = r.id
and (
t.recurring_occurrence_key = occurrence_key
or t.recurring_posted_for_date = occurrence_date
)
) then
raise exception
'This recurring occurrence has already been posted';
end if;

else

/*
* Flexible payments may have multiple transactions
* against the same occurrence.
*/
occurrence_key := null;

end if;


/*
* ---------------------------------------------------------
* LOCK ACCOUNTS
* ---------------------------------------------------------
*/

select category
into src_group
from public.accounts
where id = r.account_id
and user_id = uid
for update;

if not found then
raise exception 'Source account not found';
end if;


if r.type = 'transfer' then

select category
into dst_group
from public.accounts
where id = r.to_account_id
and user_id = uid
for update;

if not found then
raise exception 'Destination account not found';
end if;

end if;


/*
* ---------------------------------------------------------
* FINITE DEBT
* ---------------------------------------------------------
*/

if r.type = 'transfer'
and r.total_amount is not null
and r.total_amount > 0 then

select coalesce(sum(t.amount), 0)
into paid_total
from public.transactions t
where t.user_id = uid
and t.recurring_transaction_id = r.id;

remaining_debt :=
greatest(
0,
r.total_amount - paid_total
);

if remaining_debt <= 0.005 then
raise exception 'Debt is already paid off';
end if;

/*
* Never allow overpayment beyond the total debt.
*/
IF coalesce(r.payment_mode,'fixed')='fixed' AND coalesce(r.duration_count,0)>0 AND (SELECT count(DISTINCT coalesce(t.recurring_posted_for_date,t.date)) FROM public.transactions t WHERE t.user_id=uid AND t.recurring_transaction_id=r.id)>=r.duration_count-1 THEN
  tx_amount := remaining_debt;
ELSE
  tx_amount := least(tx_amount,remaining_debt);
END IF;

completes_debt :=
tx_amount >= remaining_debt - 0.005;

end if;


/*
* ---------------------------------------------------------
* FLEXIBLE PERIOD CALCULATION
* ---------------------------------------------------------
*
* Example:
*
* Planned = 1000
*
* payment 1 = 300
* payment 2 = 300
* payment 3 = 400
*
* All three belong to the SAME occurrence_date.
*
* next_due_date advances only after the cumulative
* amount reaches 1000.
*/

if r.type = 'income' or coalesce(r.payment_mode, 'fixed') = 'flexible' then

select coalesce(sum(t.amount), 0)
into paid_for_occurrence
from public.transactions t
where t.user_id = uid
and t.recurring_transaction_id = r.id
and t.recurring_posted_for_date = occurrence_date;

remaining_for_occurrence :=
greatest(
0,
r.amount - paid_for_occurrence
);

/*
* If the period was already covered, do not silently
* attach another payment to the completed period.
*/
if remaining_for_occurrence <= 0.005 then
raise exception
'This recurring period has already been fully paid';
end if;

/*
* A flexible payment may finish the current period.
*
* We intentionally allow a payment larger than the
* remaining period amount because the overall debt
* balance is still the hard upper limit.
*/
completes_occurrence :=
paid_for_occurrence + tx_amount
>= r.amount - 0.005;

else

/*
* One fixed payment consumes one occurrence.
*/
completes_occurrence := true;

end if;


/*
* ---------------------------------------------------------
* CREATE TRANSACTION
* ---------------------------------------------------------
*/

select balance into v_balance from public.accounts where id=r.account_id and user_id=uid and category='asset' and type='savings' and not is_archived;
if not found or coalesce(v_balance,0)<tx_amount then raise exception 'Insufficient savings account balance'; end if;
insert into public.transactions (
user_id,
account_id,
to_account_id,
category_id,
amount,
type,
date,
note,

recurring_transaction_id,
recurring_posted_for_date,

source_type,
recurring_occurrence_key
)
values (
uid,

r.account_id,

case
when r.type = 'transfer'
then r.to_account_id
else null
end,

r.category_id,

tx_amount,

r.type,

tx_date,

coalesce(
nullif(trim(p_note), ''),
nullif(trim(r.note), ''),
r.name || ' · Recurring'
),

r.id,

occurrence_date,

'recurring',

occurrence_key
)
returning id into tx_id;
perform public.cero_link_goal_funding(tx_id,p_goal_id);


/*
* ---------------------------------------------------------
* SOURCE ACCOUNT BALANCE
* ---------------------------------------------------------
*/

update public.accounts
set
balance =
coalesce(balance, 0)
+
case

when r.type = 'income' then

case
when category = 'liability'
then -tx_amount
else tx_amount
end

else

case
when category = 'liability'
then tx_amount
else -tx_amount
end

end,

updated_at = now()

where id = r.account_id
and user_id = uid;


/*
* ---------------------------------------------------------
* DESTINATION ACCOUNT
* ---------------------------------------------------------
*/

if r.type = 'transfer' then

update public.accounts
set
balance =
coalesce(balance, 0)
+
case
when category = 'liability'
then -tx_amount
else tx_amount
end,

updated_at = now()

where id = r.to_account_id
and user_id = uid;

end if;


/*
* ---------------------------------------------------------
* CALCULATE NEXT OCCURRENCE
* ---------------------------------------------------------
*/

next_date := public.cero_next_anchored_due_date(occurrence_date, r.frequency, r.schedule_anchor_day);


/*
* ---------------------------------------------------------
* COMPLETE ENTIRE DEBT
* ---------------------------------------------------------
*/

if completes_debt then

update public.recurring_transactions
set
is_active = false,
completed_at = tx_date,
next_due_date = null,

last_posted_date = tx_date,
last_posted_transaction_id = tx_id,

updated_at = now()

where id = r.id
and user_id = uid;


/*
* ---------------------------------------------------------
* PERIOD COMPLETED
* ---------------------------------------------------------
*/

elsif completes_occurrence then

update public.recurring_transactions
set
next_due_date = next_date,

last_posted_date = tx_date,
last_posted_transaction_id = tx_id,

updated_at = now()

where id = r.id
and user_id = uid;


/*
* ---------------------------------------------------------
* FLEXIBLE PARTIAL PAYMENT
* ---------------------------------------------------------
*
* Keep next_due_date unchanged.
*/

else

update public.recurring_transactions
set
last_posted_date = tx_date,
last_posted_transaction_id = tx_id,
updated_at = now()

where id = r.id
and user_id = uid;

end if;


return tx_id;
end;
$function$;
REVOKE ALL ON FUNCTION public.cero_post_goal_funded_debt(uuid,uuid,numeric,date,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_post_goal_funded_debt(uuid,uuid,numeric,date,date,text) TO authenticated;

-- Atomic amount and schedule correction for linked transactions.
-- This function extends, rather than replaces, the existing date/occurrence RPC.
CREATE OR REPLACE FUNCTION public.cero_edit_linked_payment(
 p_transaction_id uuid, p_amount numeric, p_actual_date date,
 p_occurrence_date date, p_note text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
 v_uid uuid := auth.uid();
 t public.transactions%ROWTYPE;
 r public.recurring_transactions%ROWTYPE;
 g public.savings_goals%ROWTYPE;
 c public.goal_contributions%ROWTYPE;
 delta numeric;
 src_kind text;
 dst_kind text;
 paid numeric;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_amount IS NULL OR p_amount <= 0 OR p_actual_date IS NULL OR p_occurrence_date IS NULL
 THEN RAISE EXCEPTION 'Valid amount and dates are required'; END IF;
 SELECT * INTO t FROM public.transactions
 WHERE id=p_transaction_id AND user_id=v_uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
 IF t.recurring_transaction_id IS NOT NULL AND t.source_type='recurring' THEN
   SELECT * INTO r FROM public.recurring_transactions
   WHERE id=t.recurring_transaction_id AND user_id=v_uid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Recurring rule not found'; END IF;
   IF r.type='transfer' AND r.total_amount IS NOT NULL THEN
     SELECT coalesce(sum(amount),0) INTO paid FROM public.transactions
     WHERE user_id=v_uid AND recurring_transaction_id=r.id AND id<>t.id;
     IF paid+p_amount>r.total_amount+0.005 THEN
       RAISE EXCEPTION 'Payment exceeds remaining debt';
     END IF;
   END IF;
 ELSIF t.savings_goal_id IS NOT NULL THEN
   SELECT * INTO g FROM public.savings_goals
   WHERE id=t.savings_goal_id AND user_id=v_uid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Goal not found'; END IF;
   IF coalesce(g.contribution_mode,'flexible')='fixed'
     AND abs(p_amount-t.amount)>0.005 THEN
     RAISE EXCEPTION 'Fixed goal contribution amount cannot be edited';
   END IF;
   SELECT * INTO c FROM public.goal_contributions
   WHERE user_id=v_uid AND (id=t.goal_contribution_id OR transaction_id=t.id)
   LIMIT 1 FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Goal contribution not found'; END IF;
   SELECT coalesce(sum(amount),0) INTO paid FROM public.goal_contributions
   WHERE goal_id=g.id AND user_id=v_uid AND id<>c.id;
   IF coalesce(g.starting_amount,0)+paid+p_amount>g.target_amount+0.005 THEN
     RAISE EXCEPTION 'Contribution exceeds goal target';
   END IF;
 ELSE
   RAISE EXCEPTION 'Not a linked recurring or goal payment';
 END IF;
 -- Reassignment validation and schedule recalculation are performed by the existing RPC.
 IF t.recurring_transaction_id IS NOT NULL THEN
   IF p_occurrence_date IS DISTINCT FROM t.recurring_posted_for_date THEN
     PERFORM public.cero_correct_scheduled_payment(p_transaction_id,p_actual_date,p_occurrence_date);
   ELSE
     UPDATE public.transactions SET date=p_actual_date,updated_at=now()
       WHERE id=t.id AND user_id=v_uid;
     UPDATE public.recurring_transactions SET last_posted_date=p_actual_date,updated_at=now()
       WHERE id=t.recurring_transaction_id AND user_id=v_uid
         AND last_posted_transaction_id=t.id;
   END IF;
 ELSIF t.savings_goal_id IS NOT NULL THEN
   -- An amount/date-only edit must not reassign a fixed goal installment.
   -- Flexible goals have no scheduled occurrence.
   IF coalesce(g.contribution_mode,'flexible')='fixed'
      AND p_occurrence_date IS DISTINCT FROM
        (CASE WHEN c.occurrence_key IS NOT NULL
          THEN right(c.occurrence_key,10)::date ELSE t.date END) THEN
     PERFORM public.cero_correct_scheduled_payment(p_transaction_id,p_actual_date,p_occurrence_date);
   ELSE
     UPDATE public.transactions SET date=p_actual_date,updated_at=now()
       WHERE id=t.id AND user_id=v_uid;
     UPDATE public.goal_contributions SET contribution_date=p_actual_date,updated_at=now()
       WHERE id=c.id AND user_id=v_uid;
   END IF;
 END IF;
 delta:=p_amount-t.amount;
 IF abs(delta)>0.000001 THEN
   SELECT category INTO src_kind FROM public.accounts
   WHERE id=t.account_id AND user_id=v_uid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Source account not found'; END IF;
   IF t.type='transfer' THEN
     SELECT category INTO dst_kind FROM public.accounts
     WHERE id=t.to_account_id AND user_id=v_uid FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Destination account not found'; END IF;
   END IF;
   UPDATE public.accounts SET balance=coalesce(balance,0)+
     CASE WHEN t.type='income' THEN
       CASE WHEN src_kind='liability' THEN -delta ELSE delta END
     ELSE CASE WHEN src_kind='liability' THEN delta ELSE -delta END END,
     updated_at=now() WHERE id=t.account_id AND user_id=v_uid;
   IF t.type='transfer' THEN
     UPDATE public.accounts SET balance=coalesce(balance,0)+
       CASE WHEN dst_kind='liability' THEN -delta ELSE delta END,
       updated_at=now() WHERE id=t.to_account_id AND user_id=v_uid;
   END IF;
 END IF;
 UPDATE public.transactions SET amount=p_amount,note=nullif(trim(p_note),''),
 updated_at=now() WHERE id=t.id AND user_id=v_uid;
 IF t.savings_goal_id IS NOT NULL THEN
   UPDATE public.goal_contributions SET amount=p_amount,
   note=nullif(trim(p_note),''),updated_at=now()
   WHERE id=c.id AND user_id=v_uid;
   SELECT greatest(0,coalesce(g.starting_amount,0)+coalesce(sum(amount),0)) INTO paid FROM public.goal_contributions WHERE goal_id=g.id AND user_id=v_uid;
   UPDATE public.savings_goals SET
     current_amount=paid,
     completed_at=CASE WHEN paid>=target_amount-0.005
       THEN coalesce(completed_at,p_actual_date) ELSE NULL END,
     next_due_date=CASE WHEN paid>=target_amount-0.005 THEN NULL
       ELSE next_due_date END,
     updated_at=now()
   WHERE id=g.id AND user_id=v_uid;
 END IF;
 IF t.recurring_transaction_id IS NOT NULL THEN
   -- Re-evaluate occurrence coverage after the amount correction.
   SELECT coalesce(sum(amount),0) INTO paid FROM public.transactions
   WHERE user_id=v_uid AND recurring_transaction_id=r.id
   AND recurring_posted_for_date=p_occurrence_date;
   IF (r.type='income' OR coalesce(r.payment_mode,'fixed')='flexible')
     AND paid<r.amount-0.005 THEN
     UPDATE public.recurring_transactions SET next_due_date=p_occurrence_date,
       updated_at=now() WHERE id=r.id AND user_id=v_uid
       AND (next_due_date IS NULL OR next_due_date>p_occurrence_date);
   END IF;
 END IF;
 IF r.id IS NOT NULL AND r.type='transfer' AND r.total_amount IS NOT NULL THEN
   SELECT coalesce(sum(amount),0) INTO paid FROM public.transactions
   WHERE user_id=v_uid AND recurring_transaction_id=r.id;
   UPDATE public.recurring_transactions SET
     completed_at=CASE WHEN paid>=total_amount-0.005 THEN coalesce(completed_at,p_actual_date) ELSE NULL END,
     is_active=CASE WHEN paid>=total_amount-0.005 THEN false WHEN r.completed_at IS NOT NULL THEN true ELSE is_active END,
     next_due_date=CASE WHEN paid>=total_amount-0.005 THEN NULL WHEN r.completed_at IS NOT NULL THEN p_occurrence_date ELSE next_due_date END,
     updated_at=now() WHERE id=r.id AND user_id=v_uid;
 END IF;
 RETURN t.id;
END;
$$;
REVOKE ALL ON FUNCTION public.cero_edit_linked_payment(uuid,numeric,date,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_edit_linked_payment(uuid,numeric,date,date,text) TO authenticated;
COMMIT;
