BEGIN;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS is_group boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION public.cero_category_has_financial_links(p_id uuid,p_uid uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 RETURN EXISTS(SELECT 1 FROM public.transactions WHERE category_id=p_id AND user_id=p_uid)
 OR EXISTS(SELECT 1 FROM public.recurring_transactions WHERE category_id=p_id AND user_id=p_uid)
 OR EXISTS(SELECT 1 FROM public.budget_plans WHERE category_id=p_id AND user_id=p_uid);
END; $$;
REVOKE ALL ON FUNCTION public.cero_category_has_financial_links(uuid,uuid) FROM PUBLIC,anon,authenticated;
-- Existing organizational parents are promoted only if they have no financial references.
UPDATE public.categories c SET is_group=true WHERE c.parent_id IS NULL
AND EXISTS(SELECT 1 FROM public.categories child WHERE child.parent_id=c.id AND child.user_id=c.user_id)
AND NOT public.cero_category_has_financial_links(c.id,c.user_id);
CREATE OR REPLACE FUNCTION public.cero_save_category(p_category_id uuid, p_values jsonb)
RETURNS public.categories
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_category public.categories;
  v_parent uuid;
  v_name text;
  v_type text;
  v_group boolean;
  v_archived boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_values IS NULL OR jsonb_typeof(p_values) <> 'object' THEN
    RAISE EXCEPTION 'Invalid category data';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_values) k(key)
    WHERE k.key <> ALL(ARRAY['name','type','parent_id','icon','color','is_archived','is_group']))
  THEN RAISE EXCEPTION 'Unsupported category field'; END IF;
  IF p_category_id IS NOT NULL THEN
    SELECT * INTO v_category FROM public.categories
    WHERE id=p_category_id AND user_id=v_uid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  END IF;
  v_group := COALESCE((p_values->>'is_group')::boolean,v_category.is_group,false);
  v_archived := COALESCE((p_values->>'is_archived')::boolean,v_category.is_archived,false);
  IF p_category_id IS NOT NULL AND v_group AND NOT v_category.is_group AND public.cero_category_has_financial_links(p_category_id,v_uid) THEN
    RAISE EXCEPTION 'Move financial records and allocations before converting this category to a group';
  END IF;
  IF p_category_id IS NOT NULL AND NOT v_group AND EXISTS(SELECT 1 FROM public.categories WHERE parent_id=p_category_id AND user_id=v_uid) AND (v_category.is_group OR COALESCE((p_values->>'is_group')::boolean,false)) THEN RAISE EXCEPTION 'Move child categories before converting this group'; END IF;
  v_name := COALESCE(p_values->>'name',v_category.name);
  v_type := COALESCE(p_values->>'type',v_category.type);
  v_parent := CASE WHEN p_values ? 'parent_id'
    THEN (p_values->>'parent_id')::uuid ELSE v_category.parent_id END;
  IF v_group THEN v_parent := NULL; END IF;
  IF p_category_id IS NOT NULL AND v_type IS DISTINCT FROM v_category.type AND EXISTS(SELECT 1 FROM public.categories WHERE parent_id=p_category_id AND user_id=v_uid) THEN RAISE EXCEPTION 'Move child categories before changing group type'; END IF;
  IF NULLIF(btrim(v_name),'') IS NULL THEN RAISE EXCEPTION 'Category name required'; END IF;
  IF v_type NOT IN ('income','expense','savings','debt') THEN RAISE EXCEPTION 'Invalid category type'; END IF;
  IF v_parent IS NOT NULL AND (
    v_parent = p_category_id OR NOT EXISTS (
      SELECT 1 FROM public.categories
      WHERE id=v_parent AND user_id=v_uid AND parent_id IS NULL AND type=v_type AND NOT is_archived AND (is_group OR id=v_category.parent_id)
    )
  ) THEN RAISE EXCEPTION 'Invalid parent category'; END IF;
  IF p_category_id IS NULL THEN
    INSERT INTO public.categories(user_id,name,type,parent_id,icon,color,is_archived,is_group)
    VALUES(v_uid,v_name,v_type,v_parent,p_values->>'icon',p_values->>'color',
      v_archived,v_group)
    RETURNING * INTO v_category;
  ELSE
    UPDATE public.categories SET
      name=v_name,type=v_type,parent_id=v_parent,
      icon=CASE WHEN p_values ? 'icon' THEN p_values->>'icon' ELSE icon END,
      color=CASE WHEN p_values ? 'color' THEN p_values->>'color' ELSE color END,
      is_archived=v_archived,is_group=v_group,
      updated_at=now()
    WHERE id=p_category_id AND user_id=v_uid
    RETURNING * INTO v_category;
  END IF;
  IF v_group AND v_archived THEN UPDATE public.categories SET parent_id=NULL,updated_at=now() WHERE parent_id=v_category.id AND user_id=v_uid; END IF;
  RETURN v_category;
END;
$$;
CREATE OR REPLACE FUNCTION public.cero_delete_category(p_category_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM 1 FROM public.categories WHERE id=p_category_id AND user_id=v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found'; END IF;
  IF EXISTS(SELECT 1 FROM public.categories WHERE id=p_category_id AND user_id=v_uid AND is_group) THEN
    IF public.cero_category_has_financial_links(p_category_id,v_uid) THEN RAISE EXCEPTION 'Group has financial references; resolve them before deletion'; END IF;
    UPDATE public.categories SET parent_id=NULL,updated_at=now() WHERE parent_id=p_category_id AND user_id=v_uid;
  END IF;
  DELETE FROM public.categories WHERE id=p_category_id AND user_id=v_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Category not found or referenced by other records'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.cero_guard_group_financial_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_group boolean;
BEGIN
 IF NEW.category_id IS NOT NULL THEN
   SELECT is_group INTO v_group FROM public.categories WHERE id=NEW.category_id FOR SHARE;
   IF v_group THEN RAISE EXCEPTION 'Choose an individual category, not a group'; END IF;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.cero_guard_group_financial_reference() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS cero_no_group_transactions ON public.transactions;
CREATE TRIGGER cero_no_group_transactions BEFORE INSERT OR UPDATE OF category_id ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.cero_guard_group_financial_reference();
DROP TRIGGER IF EXISTS cero_no_group_recurring ON public.recurring_transactions;
CREATE TRIGGER cero_no_group_recurring BEFORE INSERT OR UPDATE OF category_id ON public.recurring_transactions FOR EACH ROW EXECUTE FUNCTION public.cero_guard_group_financial_reference();
DROP TRIGGER IF EXISTS cero_no_group_budget ON public.budget_plans;
CREATE TRIGGER cero_no_group_budget BEFORE INSERT OR UPDATE OF category_id ON public.budget_plans FOR EACH ROW EXECUTE FUNCTION public.cero_guard_group_financial_reference();
COMMIT;
