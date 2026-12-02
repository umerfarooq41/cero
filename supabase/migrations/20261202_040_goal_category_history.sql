BEGIN;
CREATE OR REPLACE FUNCTION public.cero_sync_goal_category()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_TABLE_NAME='savings_goals' THEN
   IF NEW.category_id IS DISTINCT FROM OLD.category_id THEN
     UPDATE public.transactions SET category_id=NEW.category_id
     WHERE user_id=NEW.user_id AND savings_goal_id=NEW.id
       AND type='transfer' AND source_type IS DISTINCT FROM 'goal_withdrawal'
       AND NOT (lower(coalesce(note,'')) LIKE 'use % funds');
   END IF;
 ELSE
   IF NEW.savings_goal_id IS NOT NULL AND NEW.type='transfer'
     AND NEW.source_type IS DISTINCT FROM 'goal_withdrawal'
     AND NOT (lower(coalesce(NEW.note,'')) LIKE 'use % funds') THEN
     SELECT category_id INTO NEW.category_id FROM public.savings_goals
     WHERE id=NEW.savings_goal_id AND user_id=NEW.user_id AND category_id IS NOT NULL;
     IF NOT FOUND THEN RETURN NEW; END IF;
   END IF;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cero_sync_goal_category() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS cero_goal_category_history ON public.savings_goals;
CREATE TRIGGER cero_goal_category_history AFTER UPDATE OF category_id ON public.savings_goals
FOR EACH ROW EXECUTE FUNCTION public.cero_sync_goal_category();
DROP TRIGGER IF EXISTS cero_goal_category_posting ON public.transactions;
CREATE TRIGGER cero_goal_category_posting BEFORE INSERT ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.cero_sync_goal_category();
COMMIT;