BEGIN;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS funded_by_goal_id uuid REFERENCES public.savings_goals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS transactions_funded_by_goal_idx ON public.transactions(user_id,funded_by_goal_id) WHERE funded_by_goal_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.cero_validate_goal_funding_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 IF NEW.funded_by_goal_id IS NULL THEN RETURN NEW; END IF;
 IF NEW.savings_goal_id IS NOT NULL OR NEW.type NOT IN ('expense','transfer') OR NOT EXISTS (
 SELECT 1 FROM public.savings_goals g WHERE g.id=NEW.funded_by_goal_id AND g.user_id=NEW.user_id AND g.to_account_id=NEW.account_id
 ) THEN RAISE EXCEPTION 'Invalid savings goal funding reference'; END IF;
 RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.cero_validate_goal_funding_reference() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS cero_validate_goal_funding_reference ON public.transactions;
CREATE TRIGGER cero_validate_goal_funding_reference BEFORE INSERT OR UPDATE OF funded_by_goal_id,account_id,user_id,type,savings_goal_id ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.cero_validate_goal_funding_reference();
UPDATE public.transactions t SET funded_by_goal_id=g.id
FROM public.savings_goals g
WHERE t.user_id=g.user_id AND t.account_id=g.to_account_id
AND t.type='expense' AND t.amount=11000 AND t.date='2026-08-09'
AND g.name='House Rent' AND g.target_amount=11000
AND t.savings_goal_id IS NULL AND t.funded_by_goal_id IS NULL
AND (t.id,g.id) IN (
('9ed53104-1832-400c-91f0-0988f669263a'::uuid,'ed43e816-cb6c-4c3f-91cb-fbcf10689ac8'::uuid),
('f5465e35-ccaf-40f4-92aa-668ac174713c'::uuid,'d83ee5d0-f4a2-4ef8-bcb7-c15bf90fe1ef'::uuid)
);
COMMIT;
