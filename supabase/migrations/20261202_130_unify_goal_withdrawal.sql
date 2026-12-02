BEGIN;
CREATE OR REPLACE FUNCTION public.cero_use_goal_savings(p_goal_id uuid,p_amount numeric,p_date date DEFAULT CURRENT_DATE)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_uid uuid:=auth.uid(); v_goal public.savings_goals%ROWTYPE; v_balance numeric; v_id uuid;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) OR p_amount='NaN'::numeric THEN RAISE EXCEPTION 'Invalid withdrawal amount'; END IF;
 SELECT * INTO v_goal FROM public.savings_goals WHERE id=p_goal_id AND user_id=v_uid;
 IF NOT FOUND OR v_goal.is_archived OR v_goal.current_amount<v_goal.target_amount THEN RAISE EXCEPTION 'Active completed goal required'; END IF;
 IF v_goal.from_account_id IS NULL OR v_goal.to_account_id IS NULL OR v_goal.from_account_id=v_goal.to_account_id THEN RAISE EXCEPTION 'Invalid goal accounts'; END IF;
 PERFORM 1 FROM public.accounts WHERE user_id=v_uid AND id IN(v_goal.from_account_id,v_goal.to_account_id) ORDER BY id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.accounts WHERE id=v_goal.from_account_id AND user_id=v_uid AND category='asset' AND type='checking' AND NOT is_archived) THEN RAISE EXCEPTION 'Invalid checking account'; END IF;
 SELECT balance INTO v_balance FROM public.accounts WHERE id=v_goal.to_account_id AND user_id=v_uid AND category='asset' AND type='savings' AND NOT is_archived;
 IF NOT FOUND OR p_amount>coalesce(v_balance,0) THEN RAISE EXCEPTION 'Insufficient savings account balance'; END IF;
 v_id:=public.cero_save_goal_funded_transaction(NULL,p_amount,'transfer',coalesce(p_date,CURRENT_DATE),v_goal.to_account_id,v_goal.from_account_id,NULL,'Use '||v_goal.name||' funds',NULL,v_goal.id);
 RETURN v_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.cero_use_goal_savings(uuid,numeric,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_use_goal_savings(uuid,numeric,date) TO authenticated;
COMMIT;
