BEGIN;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS institution_name text;
ALTER TABLE public.accounts ADD CONSTRAINT accounts_institution_name_length CHECK (institution_name IS NULL OR char_length(institution_name) BETWEEN 1 AND 120);
CREATE FUNCTION public.cero_create_account_with_institution(p_name text,p_type text,p_category text,p_balance numeric,p_color text,p_institution_name text)
RETURNS public.accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.accounts;
BEGIN
  a := public.cero_create_account(p_name,p_type,p_category,p_balance,p_color);
  UPDATE public.accounts SET institution_name = nullif(btrim(p_institution_name),'') WHERE id=a.id AND user_id=auth.uid() RETURNING * INTO a;
  RETURN a;
END; $$;
CREATE FUNCTION public.cero_update_account_with_institution(p_account_id uuid,p_name text,p_type text,p_color text,p_institution_name text)
RETURNS public.accounts LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.accounts;
BEGIN
  a := public.cero_update_account_details(p_account_id,p_name,p_type,p_color);
  UPDATE public.accounts SET institution_name = nullif(btrim(p_institution_name),'') WHERE id=a.id AND user_id=auth.uid() RETURNING * INTO a;
  RETURN a;
END; $$;
REVOKE ALL ON FUNCTION public.cero_create_account_with_institution(text,text,text,numeric,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.cero_update_account_with_institution(uuid,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_create_account_with_institution(text,text,text,numeric,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cero_update_account_with_institution(uuid,text,text,text,text) TO authenticated;
COMMIT;
