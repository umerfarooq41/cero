BEGIN;
DO $patch$
DECLARE
  fn regprocedure;
  ddl text;
  revised text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.cero_post_recurring_transaction(uuid,numeric,date,date,text)'::regprocedure,
    'public.cero_post_goal_funded_debt(uuid,uuid,numeric,date,date,text)'::regprocedure
  ] LOOP
    ddl := pg_get_functiondef(fn);
    IF position('tx_amount := remaining_debt;' in ddl)>0 THEN CONTINUE; END IF;
    revised := regexp_replace(ddl,
      'tx_amount[[:space:]]*:=[[:space:]]*least\([[:space:]]*tx_amount,[[:space:]]*remaining_debt[[:space:]]*\);',
      $replacement$IF coalesce(r.payment_mode,'fixed')='fixed'
        AND coalesce(r.duration_count,0)>0
        AND (SELECT count(DISTINCT coalesce(t.recurring_posted_for_date,t.date))
             FROM public.transactions t
             WHERE t.user_id=uid AND t.recurring_transaction_id=r.id)
            >= r.duration_count-1 THEN
        tx_amount := remaining_debt;
      ELSE
        tx_amount := least(tx_amount,remaining_debt);
      END IF;$replacement$);
    IF revised=ddl THEN RAISE EXCEPTION 'Unexpected function definition: %',fn; END IF;
    EXECUTE revised;
  END LOOP;
  ddl := pg_get_functiondef('public.cero_edit_linked_payment(uuid,numeric,date,date,text)'::regprocedure);
  IF position('Fixed debt installment amount cannot be edited' in ddl)>0 THEN
    revised := regexp_replace(ddl,
      $pattern$IF r\.type='transfer' AND coalesce\(r\.payment_mode,'fixed'\)='fixed'[[:space:]]+AND abs\(p_amount-t\.amount\)>0\.005 THEN[[:space:]]+RAISE EXCEPTION 'Fixed debt installment amount cannot be edited';[[:space:]]+END IF;$pattern$,'');
    IF revised=ddl THEN RAISE EXCEPTION 'Unexpected linked payment definition'; END IF;
    EXECUTE revised;
  END IF;
END;
$patch$;
COMMIT;
