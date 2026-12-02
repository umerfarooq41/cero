BEGIN;
CREATE OR REPLACE FUNCTION public.cero_save_goal_funded_transaction(
 p_transaction_id uuid,p_amount numeric,p_type text,p_date date,p_account_id uuid,p_to_account_id uuid,p_category_id uuid,p_note text,p_payee_name text,p_goal_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_id uuid; v_uid uuid:=auth.uid();
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_transaction_id IS NULL THEN
  v_id:=public.cero_create_transaction_with_payee(p_amount,p_type,p_date,p_account_id,p_to_account_id,p_category_id,p_note,p_payee_name);
 ELSE
  PERFORM public.cero_link_goal_funding(p_transaction_id,NULL);
  v_id:=public.cero_update_transaction_with_payee(p_transaction_id,p_amount,p_type,p_date,p_account_id,p_to_account_id,p_category_id,p_note,p_payee_name);
 END IF;
 IF p_goal_id IS NOT NULL THEN
  PERFORM public.cero_link_goal_funding(v_id,p_goal_id);
 END IF;
 RETURN v_id;
END;
$fn$;
REVOKE ALL ON FUNCTION public.cero_save_goal_funded_transaction(uuid,numeric,text,date,uuid,uuid,uuid,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_save_goal_funded_transaction(uuid,numeric,text,date,uuid,uuid,uuid,text,text,uuid) TO authenticated;
COMMIT;
