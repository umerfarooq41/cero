-- Preserve the installed restore function's unrelated logic. Fail closed if its account insert differs.
BEGIN;
DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.cero_restore_backup(jsonb)'::regprocedure);
  actual_insert text;
  old_insert text := $old$INSERT INTO public.accounts
  SELECT COALESCE((id_maps->'accounts'->>r.id::text)::uuid, r.id::text::uuid),uid,r.name,r.type,r.category,r.balance,r.color,r.is_archived,r.created_at,r.updated_at
  FROM jsonb_to_recordset(d->'accounts') AS r(
    id uuid,user_id uuid,name text,type text,category text,balance numeric,color text,is_archived boolean,
    created_at timestamptz,updated_at timestamptz);$old$;
  new_insert text := $new$INSERT INTO public.accounts (id,user_id,name,type,category,balance,color,is_archived,created_at,updated_at,institution_name,is_primary)
  SELECT COALESCE((id_maps->'accounts'->>r.id::text)::uuid, r.id::text::uuid),uid,r.name,r.type,r.category,r.balance,r.color,r.is_archived,r.created_at,r.updated_at,nullif(btrim(r.institution_name),''),coalesce(r.is_primary,false)
  FROM jsonb_to_recordset(d->'accounts') AS r(
    id uuid,user_id uuid,name text,type text,category text,balance numeric,color text,is_archived boolean,
    created_at timestamptz,updated_at timestamptz,institution_name text,is_primary boolean);$new$;
BEGIN
  actual_insert := substring(definition from 'INSERT INTO public[.]accounts[^;]*;');
  IF actual_insert IS NULL OR regexp_replace(actual_insert, '[[:space:]]+', '', 'g') <> regexp_replace(old_insert, '[[:space:]]+', '', 'g') THEN
    RAISE EXCEPTION 'Restore account insert differs from repository; inspect live definition before continuing';
  END IF;
  EXECUTE replace(definition,actual_insert,new_insert);
END;
$migration$;
COMMIT;
