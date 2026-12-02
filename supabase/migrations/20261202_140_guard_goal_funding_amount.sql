BEGIN;
CREATE OR REPLACE FUNCTION public.cero_guard_goal_funding_amount()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_goal public.savings_goals%ROWTYPE; v_funded numeric; v_used numeric;
BEGIN
 IF NEW.funded_by_goal_id IS NULL THEN RETURN NEW; END IF;
 SELECT * INTO v_goal FROM public.savings_goals WHERE id=NEW.funded_by_goal_id AND user_id=NEW.user_id FOR UPDATE;
 IF NOT FOUND OR v_goal.to_account_id IS DISTINCT FROM NEW.account_id OR v_goal.is_archived THEN RAISE EXCEPTION 'Invalid savings goal'; END IF;
 IF NEW.amount IS NULL OR NEW.amount<=0 OR NEW.amount='NaN'::numeric THEN RAISE EXCEPTION 'Invalid funding amount'; END IF;
 SELECT coalesce(v_goal.starting_amount,0)+coalesce(sum(amount),0) INTO v_funded FROM public.transactions WHERE user_id=NEW.user_id AND savings_goal_id=v_goal.id AND type='transfer' AND source_type IS DISTINCT FROM 'goal_withdrawal' AND lower(trim(coalesce(note,''))) NOT LIKE 'use % funds';
 SELECT coalesce(sum(amount),0) INTO v_used FROM public.transactions WHERE user_id=NEW.user_id AND id IS DISTINCT FROM NEW.id AND (funded_by_goal_id=v_goal.id OR (savings_goal_id=v_goal.id AND type='transfer' AND (source_type='goal_withdrawal' OR lower(trim(coalesce(note,''))) LIKE 'use % funds')));
 IF NEW.amount>greatest(0,v_funded-v_used) THEN RAISE EXCEPTION 'Insufficient remaining goal funds'; END IF;
 RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.cero_guard_goal_funding_amount() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS cero_guard_goal_funding_amount ON public.transactions;
CREATE TRIGGER cero_guard_goal_funding_amount BEFORE INSERT OR UPDATE OF amount,funded_by_goal_id,account_id,user_id ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.cero_guard_goal_funding_amount();
COMMIT;
