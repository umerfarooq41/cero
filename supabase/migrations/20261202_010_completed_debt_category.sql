BEGIN;
CREATE OR REPLACE FUNCTION public.cero_reassign_completed_debt_category(p_rule_id uuid, p_category_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rule public.recurring_transactions;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_rule FROM public.recurring_transactions
    WHERE id=p_rule_id AND user_id=v_uid FOR UPDATE;
  IF NOT FOUND OR v_rule.type <> 'transfer' OR v_rule.completed_at IS NULL THEN
    RAISE EXCEPTION 'Completed debt not found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id=p_category_id
    AND user_id=v_uid AND lower(type::text)='debt' AND NOT is_group) THEN
    RAISE EXCEPTION 'Select a debt category';
  END IF;
  UPDATE public.transactions SET category_id=p_category_id
    WHERE user_id=v_uid AND recurring_transaction_id=p_rule_id AND type='transfer';
  UPDATE public.recurring_transactions SET category_id=p_category_id, updated_at=now()
    WHERE id=p_rule_id AND user_id=v_uid;
END;
$$;
REVOKE ALL ON FUNCTION public.cero_reassign_completed_debt_category(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_reassign_completed_debt_category(uuid,uuid) TO authenticated;
COMMIT;
