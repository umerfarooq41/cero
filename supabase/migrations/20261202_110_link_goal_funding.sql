BEGIN;
CREATE OR REPLACE FUNCTION public.cero_link_goal_funding(p_transaction_id uuid,p_goal_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 v_uid uuid:=auth.uid();
 v_tx public.transactions%ROWTYPE;
 v_goal public.savings_goals%ROWTYPE;
 v_funded numeric;
 v_used numeric;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO v_tx FROM public.transactions WHERE id=p_transaction_id AND user_id=v_uid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found'; END IF;
 IF v_tx.savings_goal_id IS NOT NULL OR v_tx.type NOT IN ('expense','transfer') THEN RAISE EXCEPTION 'Transaction is not eligible'; END IF;
 IF p_goal_id IS NULL THEN
 UPDATE public.transactions SET funded_by_goal_id=NULL WHERE id=v_tx.id AND user_id=v_uid;
 RETURN;
 END IF;
 SELECT * INTO v_goal FROM public.savings_goals WHERE id=p_goal_id AND user_id=v_uid FOR UPDATE;
 IF NOT FOUND OR v_goal.to_account_id IS DISTINCT FROM v_tx.account_id OR v_goal.is_archived THEN RAISE EXCEPTION 'Invalid savings goal'; END IF;
 SELECT coalesce(v_goal.starting_amount,0)+coalesce(sum(amount),0) INTO v_funded FROM public.transactions
 WHERE user_id=v_uid AND savings_goal_id=v_goal.id AND type='transfer' AND source_type IS DISTINCT FROM 'goal_withdrawal' AND lower(trim(coalesce(note,''))) NOT LIKE 'use % funds';
 SELECT coalesce(sum(amount),0) INTO v_used FROM public.transactions WHERE user_id=v_uid AND id<>v_tx.id AND (funded_by_goal_id=v_goal.id OR (savings_goal_id=v_goal.id AND type='transfer' AND (source_type='goal_withdrawal' OR lower(trim(coalesce(note,''))) LIKE 'use % funds')));
 IF v_tx.amount>greatest(0,v_funded-v_used) THEN RAISE EXCEPTION 'Insufficient remaining goal funds'; END IF;
 UPDATE public.transactions SET funded_by_goal_id=v_goal.id WHERE id=v_tx.id AND user_id=v_uid;
END;
$fn$;
REVOKE ALL ON FUNCTION public.cero_link_goal_funding(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_link_goal_funding(uuid,uuid) TO authenticated;
COMMIT;
