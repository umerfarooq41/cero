BEGIN;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS allocation_label text;
CREATE OR REPLACE FUNCTION public.cero_set_allocation_label(p_category_id uuid,p_label text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_uid uuid := auth.uid(); v_label text := nullif(btrim(p_label),'');
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF char_length(v_label)>60 THEN RAISE EXCEPTION 'Allocation label must be at most 60 characters'; END IF;
  UPDATE public.categories SET allocation_label=v_label,updated_at=now()
  WHERE id=p_category_id AND user_id=v_uid AND type IN ('income','expense');
  IF NOT FOUND THEN RAISE EXCEPTION 'Income or expense category not found'; END IF;
  RETURN v_label;
END;
$$;
REVOKE ALL ON FUNCTION public.cero_set_allocation_label(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_set_allocation_label(uuid,text) TO authenticated;
COMMIT;
