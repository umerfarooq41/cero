-- Replaces the unapplied November 30 automatic payment deletion proposal.
-- Existing debt principal must have been registered by cero_create_debt_rule.
BEGIN;
CREATE OR REPLACE FUNCTION public.cero_delete_recurring_rule(p_rule_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rule public.recurring_transactions%ROWTYPE;
  v_balance numeric;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO v_rule FROM public.recurring_transactions
    WHERE id = p_rule_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Recurring rule not found'; END IF;
  IF v_rule.type = 'transfer' THEN
    IF EXISTS (SELECT 1 FROM public.transactions WHERE recurring_transaction_id = p_rule_id) THEN
      RAISE EXCEPTION 'Delete linked debt payments first, or archive the debt.';
    END IF;
    IF v_rule.total_amount IS NULL OR v_rule.total_amount <= 0 OR v_rule.to_account_id IS NULL THEN
      RAISE EXCEPTION 'Debt principal or liability account cannot be verified.';
    END IF;
    SELECT balance INTO v_balance FROM public.accounts
      WHERE id = v_rule.to_account_id AND user_id = v_uid AND category = 'liability' FOR UPDATE;
    IF NOT FOUND OR v_balance IS NULL OR v_balance < v_rule.total_amount THEN
      RAISE EXCEPTION 'Liability balance cannot cover the original principal. Review the debt before deleting.';
    END IF;
    -- No synthetic transaction: creation added principal directly to balance.
    UPDATE public.accounts SET balance = balance - v_rule.total_amount, updated_at = now()
      WHERE id = v_rule.to_account_id AND user_id = v_uid;
  END IF;
  DELETE FROM public.recurring_transactions WHERE id = p_rule_id AND user_id = v_uid;
END;
$$;
REVOKE ALL ON FUNCTION public.cero_delete_recurring_rule(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cero_delete_recurring_rule(uuid) TO authenticated;
COMMIT;
