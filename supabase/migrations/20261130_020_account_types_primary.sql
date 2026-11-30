BEGIN;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false;
ALTER TABLE public.accounts DROP CONSTRAINT accounts_type_category_valid;
ALTER TABLE public.accounts ADD CONSTRAINT accounts_type_category_valid CHECK (
(type IN ('checking','savings','cash','investment','digital_wallet','other_asset') AND category='asset') OR
(type IN ('credit_card','loan','installment','other_liability') AND category='liability') OR
(type='other' AND category IN ('asset','liability')));
ALTER TABLE public.accounts ADD CONSTRAINT accounts_primary_asset CHECK (NOT is_primary OR category='asset');
CREATE UNIQUE INDEX accounts_one_active_primary ON public.accounts(user_id) WHERE is_primary AND NOT is_archived;
CREATE FUNCTION public.cero_create_account_profile(p_name text,p_type text,p_category text,p_balance numeric,p_color text,p_institution_name text,p_is_primary boolean)
RETURNS public.accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.accounts; uid uuid := auth.uid(); expected_category text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  expected_category := CASE WHEN p_type IN ('checking','savings','cash','investment','digital_wallet','other_asset') THEN 'asset' WHEN p_type IN ('credit_card','loan','installment','other_liability') THEN 'liability' END;
  IF expected_category IS NULL OR p_category IS DISTINCT FROM expected_category THEN RAISE EXCEPTION 'Invalid account type or category'; END IF;
  IF p_is_primary AND expected_category <> 'asset' THEN RAISE EXCEPTION 'Primary account must be an asset'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
  a := public.cero_create_account_with_institution(p_name,p_type,expected_category,p_balance,p_color,p_institution_name);
  IF p_is_primary THEN
    UPDATE public.accounts SET is_primary=false WHERE user_id=uid AND is_primary;
    UPDATE public.accounts SET is_primary=true WHERE id=a.id AND user_id=uid RETURNING * INTO a;
  END IF;
  RETURN a;
END; $$;
CREATE FUNCTION public.cero_update_account_profile(p_account_id uuid,p_name text,p_type text,p_color text,p_institution_name text,p_is_primary boolean)
RETURNS public.accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.accounts; uid uuid := auth.uid(); expected_category text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  expected_category := CASE WHEN p_type IN ('checking','savings','cash','investment','digital_wallet','other_asset') THEN 'asset' WHEN p_type IN ('credit_card','loan','installment','other_liability') THEN 'liability' END;
  IF expected_category IS NULL THEN RAISE EXCEPTION 'Invalid account type'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
  SELECT * INTO a FROM public.accounts WHERE id=p_account_id AND user_id=uid FOR UPDATE;
  IF NOT FOUND OR a.category IS DISTINCT FROM expected_category THEN RAISE EXCEPTION 'Account not found or classification cannot change'; END IF;
  IF p_is_primary AND (a.is_archived OR a.category <> 'asset') THEN RAISE EXCEPTION 'Primary account must be an active asset'; END IF;
  a := public.cero_update_account_with_institution(p_account_id,p_name,p_type,p_color,p_institution_name);
  IF p_is_primary THEN UPDATE public.accounts SET is_primary=false WHERE user_id=uid AND is_primary AND id<>a.id; END IF;
  UPDATE public.accounts SET is_primary=coalesce(p_is_primary,false) WHERE id=a.id AND user_id=uid RETURNING * INTO a;
  RETURN a;
END; $$;
REVOKE ALL ON FUNCTION public.cero_create_account_profile(text,text,text,numeric,text,text,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.cero_update_account_profile(uuid,text,text,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_create_account_profile(text,text,text,numeric,text,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cero_update_account_profile(uuid,text,text,text,text,boolean) TO authenticated;
COMMIT;
