BEGIN;
CREATE OR REPLACE FUNCTION public.cero_increase_completed_goal_target(p_goal_id uuid,p_target numeric)
RETURNS public.savings_goals LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_goal public.savings_goals;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO v_goal FROM public.savings_goals WHERE id=p_goal_id AND user_id=v_uid FOR UPDATE;
 IF NOT FOUND OR v_goal.is_archived OR v_goal.current_amount<v_goal.target_amount THEN
  RAISE EXCEPTION 'Active completed goal required';
 END IF;
 IF p_target IS NULL OR p_target<=v_goal.current_amount OR p_target<>round(p_target,2) THEN
  RAISE EXCEPTION 'New target must exceed saved amount';
 END IF;
 -- Reopen as flexible; the original fixed schedule has already finished.
 UPDATE public.savings_goals SET target_amount=p_target, contribution_mode='flexible',
 completed_at=NULL, next_due_date=NULL, target_date=NULL, duration_count=NULL, duration_unit=NULL, frequency=NULL, updated_at=now()
 WHERE id=p_goal_id AND user_id=v_uid RETURNING * INTO v_goal;
 RETURN v_goal;
END;
$$;
REVOKE ALL ON FUNCTION public.cero_increase_completed_goal_target(uuid,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_increase_completed_goal_target(uuid,numeric) TO authenticated;
COMMIT;
