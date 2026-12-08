-- Management directory is deliberately separate from the peer/chat directory.
CREATE FUNCTION public.tercis_account_directory(
  p_query text DEFAULT '', p_state text DEFAULT 'all', p_offset integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles%ROWTYPE; result jsonb;
BEGIN
  SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() AND active;
  IF NOT FOUND OR actor.organization_id IS NULL OR actor.role NOT IN ('admin','company_admin')
    OR NOT public.tercis_verified_aal2() THEN
    RAISE EXCEPTION 'Account administration requires organization administrator and MFA.' USING ERRCODE='42501';
  END IF;
  IF p_state IS NULL OR p_state NOT IN ('all','active','inactive') OR p_offset IS NULL
    OR p_offset<0 OR p_offset>1000000 OR length(coalesce(p_query,''))>200 THEN
    RAISE EXCEPTION 'Invalid directory filters.' USING ERRCODE='22023';
  END IF;
  WITH visible AS (
    SELECT p.id,p.email,p.full_name,p.role,p.active,p.organization_id,p.company_id,
      p.avatar_url,p.phone,p.job_title,p.department,p.collaborator_type
    FROM public.profiles p
    WHERE p.organization_id=actor.organization_id
      AND p.role IN ('admin','company_admin','collaborator','client')
      AND NOT EXISTS(SELECT 1 FROM tercis_platform.administrators a WHERE a.user_id=p.id)
      AND (p_state='all' OR p.active=(p_state='active'))
      AND (coalesce(btrim(p_query),'')='' OR strpos(lower(p.full_name||' '||p.email),lower(btrim(p_query)))>0)
  ), page AS (SELECT * FROM visible ORDER BY active,full_name,id LIMIT 25 OFFSET p_offset)
  SELECT jsonb_build_object('total',(SELECT count(*) FROM visible),
    'items',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY active,full_name,id) FROM page),'[]'::jsonb)) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_account_directory(text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_account_directory(text,text,integer) TO authenticated;
