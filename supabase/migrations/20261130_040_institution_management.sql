BEGIN;
CREATE TABLE public.user_institutions (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (name=btrim(name) AND char_length(name) BETWEEN 1 AND 120),
 name_key text GENERATED ALWAYS AS (lower(name)) STORED,
 PRIMARY KEY(user_id,name_key)
);
ALTER TABLE public.user_institutions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_institutions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.user_institutions TO authenticated;
CREATE POLICY institutions_read_own ON public.user_institutions FOR SELECT TO authenticated USING (user_id=auth.uid());
INSERT INTO public.user_institutions(user_id,name)
SELECT DISTINCT ON (user_id,lower(btrim(institution_name))) user_id,btrim(institution_name)
FROM public.accounts WHERE nullif(btrim(institution_name),'') IS NOT NULL
ORDER BY user_id,lower(btrim(institution_name)),institution_name ON CONFLICT DO NOTHING;
CREATE FUNCTION public.cero_manage_institution(p_action text,p_name text,p_new_name text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); old_name text:=btrim(p_name); new_name text:=btrim(p_new_name); canonical text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF old_name IS NULL OR char_length(old_name) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid institution name'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 IF p_action='add' THEN
   INSERT INTO public.user_institutions(user_id,name) VALUES(uid,old_name) ON CONFLICT DO NOTHING;
 ELSIF p_action IN ('rename','merge') THEN
   IF new_name IS NULL OR char_length(new_name) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid destination name'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.user_institutions WHERE user_id=uid AND name_key=lower(old_name)) THEN RAISE EXCEPTION 'Institution not found'; END IF;
   SELECT name INTO canonical FROM public.user_institutions WHERE user_id=uid AND name_key=lower(new_name);
   IF p_action='rename' AND canonical IS NOT NULL AND lower(old_name)<>lower(new_name) THEN RAISE EXCEPTION 'Institution already exists; use merge'; END IF;
   IF p_action='merge' AND (canonical IS NULL OR lower(old_name)=lower(new_name)) THEN RAISE EXCEPTION 'Select another saved institution'; END IF;
   IF lower(old_name)=lower(new_name) THEN
     UPDATE public.user_institutions SET name=new_name WHERE user_id=uid AND name_key=lower(old_name);
     canonical:=new_name;
   ELSE
     INSERT INTO public.user_institutions(user_id,name) VALUES(uid,new_name) ON CONFLICT DO NOTHING;
     SELECT name INTO canonical FROM public.user_institutions WHERE user_id=uid AND name_key=lower(new_name);
   END IF;
   UPDATE public.accounts SET institution_name=canonical WHERE user_id=uid AND lower(institution_name)=lower(old_name);
   IF lower(old_name)<>lower(new_name) THEN DELETE FROM public.user_institutions WHERE user_id=uid AND name_key=lower(old_name); END IF;
 ELSIF p_action='delete' THEN
   UPDATE public.accounts SET institution_name=NULL WHERE user_id=uid AND lower(institution_name)=lower(old_name);
   DELETE FROM public.user_institutions WHERE user_id=uid AND name_key=lower(old_name);
 ELSE RAISE EXCEPTION 'Unknown institution action';
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.cero_manage_institution(text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_manage_institution(text,text,text) TO authenticated;
CREATE FUNCTION public.cero_register_account_institution() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF nullif(btrim(NEW.institution_name),'') IS NOT NULL THEN
   INSERT INTO public.user_institutions(user_id,name) VALUES(NEW.user_id,btrim(NEW.institution_name)) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.cero_register_account_institution() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER accounts_register_institution AFTER INSERT OR UPDATE OF institution_name ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.cero_register_account_institution();
-- Preserve existing restore/reset implementation using atomic wrappers.
CREATE FUNCTION public.cero_restore_backup_with_institutions(p_backup jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $institution$
DECLARE uid uuid:=auth.uid(); result jsonb; item jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 -- Remove old directory through the secured operation before restoring accounts.
 FOR item IN SELECT jsonb_build_object('name',name) FROM public.user_institutions WHERE user_id=uid LOOP
   PERFORM public.cero_manage_institution('delete',item->>'name',NULL);
 END LOOP;
 SELECT to_jsonb(public.cero_restore_backup(p_backup #- '{data,institutions}')) INTO result;
 IF p_backup->'data' ? 'institutions' THEN
   FOR item IN SELECT value FROM jsonb_array_elements(p_backup->'data'->'institutions') LOOP
     PERFORM public.cero_manage_institution('add',item->>'name',NULL);
   END LOOP;
 END IF;
 RETURN result;
END; $institution$;
CREATE FUNCTION public.cero_reset_user_data_with_institutions()
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $institution$
DECLARE uid uuid:=auth.uid(); item record;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 PERFORM public.cero_reset_user_data();
 FOR item IN SELECT name FROM public.user_institutions WHERE user_id=uid LOOP
   PERFORM public.cero_manage_institution('delete',item.name,NULL);
 END LOOP;
END; $institution$;
REVOKE ALL ON FUNCTION public.cero_restore_backup_with_institutions(jsonb), public.cero_reset_user_data_with_institutions() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cero_restore_backup_with_institutions(jsonb), public.cero_reset_user_data_with_institutions() TO authenticated;
COMMIT;
