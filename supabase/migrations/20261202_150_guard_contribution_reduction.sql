BEGIN;
CREATE OR REPLACE FUNCTION public.cero_guard_goal_contribution_reduction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_goal public.savings_goals%ROWTYPE; v_funded numeric; v_used numeric; v_replacement numeric:=0;
BEGIN
 IF OLD.savings_goal_id IS NULL OR OLD.type<>'transfer' OR OLD.source_type='goal_withdrawal' OR lower(trim(coalesce(OLD.note,''))) LIKE 'use % funds' THEN
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
 IF NEW.savings_goal_id=OLD.savings_goal_id AND NEW.type='transfer' AND NEW.source_type IS DISTINCT FROM 'goal_withdrawal' AND lower(trim(coalesce(NEW.note,''))) NOT LIKE 'use % funds' THEN v_replacement:=NEW.amount; END IF;
 IF v_replacement>=OLD.amount THEN RETURN NEW; END IF;
 END IF;
 SELECT * INTO v_goal FROM public.savings_goals WHERE id=OLD.savings_goal_id AND user_id=OLD.user_id FOR UPDATE;
 IF FOUND THEN
 SELECT coalesce(v_goal.starting_amount,0)+coalesce(sum(amount),0)+v_replacement INTO v_funded FROM public.transactions WHERE user_id=OLD.user_id AND savings_goal_id=v_goal.id AND id<>OLD.id AND type='transfer' AND source_type IS DISTINCT FROM 'goal_withdrawal' AND lower(trim(coalesce(note,''))) NOT LIKE 'use % funds';
 SELECT coalesce(sum(amount),0) INTO v_used FROM public.transactions WHERE user_id=OLD.user_id AND (funded_by_goal_id=v_goal.id OR (savings_goal_id=v_goal.id AND type='transfer' AND (source_type='goal_withdrawal' OR lower(trim(coalesce(note,''))) LIKE 'use % funds')));
 IF v_used>v_funded THEN RAISE EXCEPTION 'Unlink or reverse goal-funded payments before reducing contributions'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$fn$;
REVOKE ALL ON FUNCTION public.cero_guard_goal_contribution_reduction() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS cero_guard_goal_contribution_reduction ON public.transactions;
CREATE TRIGGER cero_guard_goal_contribution_reduction BEFORE DELETE OR UPDATE OF amount,savings_goal_id,type,source_type,note ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.cero_guard_goal_contribution_reduction();
COMMIT;
