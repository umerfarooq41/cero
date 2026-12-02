BEGIN;

-- Learn only when a payee is first registered by a transaction.
-- Existing registry rows, including explicitly cleared defaults, stay untouched.
CREATE OR REPLACE FUNCTION public.cero_register_transaction_payee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  canonical text;
  learned_category uuid;
  debt_name text;
BEGIN
  IF NEW.type = 'transfer' THEN
    SELECT name INTO debt_name FROM public.recurring_transactions
    WHERE id=NEW.recurring_transaction_id AND user_id=NEW.user_id AND type='transfer';
    NEW.payee_name := coalesce(debt_name, NULL);
  END IF;

  NEW.payee_name := nullif(btrim(NEW.payee_name), '');

  IF NEW.payee_name IS NOT NULL THEN
    IF NEW.type IN ('income', 'expense') THEN
      SELECT c.id INTO learned_category
      FROM public.categories c
      WHERE c.id = NEW.category_id
        AND c.user_id = NEW.user_id
        AND c.type = NEW.type
        AND NOT coalesce(c.is_archived, false);
    ELSIF debt_name IS NOT NULL THEN
      SELECT id INTO learned_category FROM public.categories
      WHERE id=NEW.category_id AND user_id=NEW.user_id AND type='debt' AND NOT coalesce(is_archived,false);
    END IF;

    INSERT INTO public.payees (user_id, name, default_category_id)
    VALUES (NEW.user_id, NEW.payee_name, learned_category)
    ON CONFLICT DO NOTHING;

    SELECT name INTO canonical
    FROM public.payees
    WHERE user_id = NEW.user_id
      AND lower(btrim(name)) = lower(NEW.payee_name);

    NEW.payee_name := coalesce(canonical, NEW.payee_name);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cero_register_transaction_payee()
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.cero_register_debt_payee()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $debt$
BEGIN
 IF NEW.type='transfer' AND nullif(btrim(NEW.name),'') IS NOT NULL THEN
   INSERT INTO public.payees(user_id,name,default_category_id)
   VALUES(NEW.user_id,btrim(NEW.name),NEW.category_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END;
$debt$;
REVOKE ALL ON FUNCTION public.cero_register_debt_payee() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS cero_debt_payee_registry ON public.recurring_transactions;
CREATE TRIGGER cero_debt_payee_registry AFTER INSERT OR UPDATE OF name,category_id ON public.recurring_transactions
FOR EACH ROW EXECUTE FUNCTION public.cero_register_debt_payee();
INSERT INTO public.payees(user_id,name)
SELECT user_id,min(btrim(name)) FROM public.recurring_transactions
WHERE type='transfer' AND nullif(btrim(name),'') IS NOT NULL
GROUP BY user_id,lower(btrim(name)) ON CONFLICT DO NOTHING;
UPDATE public.transactions t SET payee_name=r.name
FROM public.recurring_transactions r WHERE t.recurring_transaction_id=r.id
AND t.user_id=r.user_id AND t.type='transfer' AND r.type='transfer' AND t.payee_name IS NULL;
COMMIT;
