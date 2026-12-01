-- Preserve the distinction between unapproved and deliberately disabled accounts.
ALTER TABLE public.profiles ADD COLUMN access_state text NOT NULL DEFAULT 'pending'
 CHECK(access_state IN ('active','pending','disabled','inactive'));
UPDATE public.profiles p SET access_state=CASE WHEN p.active THEN 'active'
 WHEN EXISTS(SELECT 1 FROM public.audit_logs a WHERE a.entity_type='profile' AND a.entity_id=p.id AND a.metadata->>'active'='true')
   OR EXISTS(SELECT 1 FROM public.budgets b WHERE b.created_by=p.id) THEN 'disabled'
 ELSE 'inactive' END;
CREATE FUNCTION public.tercis_stamp_access_state() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF NEW.active THEN NEW.access_state:='active';
 ELSIF TG_OP='INSERT' THEN NEW.access_state:='pending';
 ELSIF OLD.active OR OLD.access_state='disabled' THEN NEW.access_state:='disabled';
 ELSE NEW.access_state:=OLD.access_state;END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_stamp_access_state() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_stamp_access_state BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.tercis_stamp_access_state();

-- Keep the existing directory authorization and expose only the explicit state.
CREATE OR REPLACE FUNCTION public.tercis_company_team() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor public.profiles%ROWTYPE;manager boolean;
BEGIN
 SELECT * INTO actor FROM public.profiles WHERE id=auth.uid() AND active;
 IF NOT FOUND OR actor.organization_id IS NULL OR actor.role NOT IN ('admin','company_admin','collaborator') OR actor.collaborator_type<>'internal' THEN RAISE EXCEPTION 'Empresa indisponível.' USING ERRCODE='42501';END IF;
 manager:=actor.role IN ('admin','company_admin');
 IF manager AND NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'A gestão da equipa exige dois fatores.' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'email',p.email,'full_name',p.full_name,'role',p.role,'active',p.active,'access_state',p.access_state,
 'organization_id',p.organization_id,'company_id',p.company_id,'avatar_url',p.avatar_url,'phone',p.phone,'job_title',p.job_title,'department',p.department,'collaborator_type',p.collaborator_type) ORDER BY p.full_name,p.id)
 FROM public.profiles p WHERE p.organization_id=actor.organization_id AND p.role IN ('admin','company_admin','collaborator') AND p.collaborator_type='internal'
 AND (manager OR p.active) AND NOT EXISTS(SELECT 1 FROM tercis_platform.administrators a WHERE a.user_id=p.id)),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.tercis_company_team() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_company_team() TO authenticated;

CREATE FUNCTION public.tercis_team_budget_counts() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Equipa indisponível.' USING ERRCODE='42501';END IF;
 WITH linked AS (
 SELECT DISTINCT b.id,u.user_id FROM public.budgets b CROSS JOIN LATERAL unnest(ARRAY[b.created_by,b.assigned_to])u(user_id)
 WHERE b.organization_id=public.tercis_current_organization_id() AND b.archived_at IS NULL AND b.is_example IS NOT TRUE AND u.user_id IS NOT NULL
 ), totals AS (SELECT user_id,count(*) AS quote_count FROM linked GROUP BY user_id)
 SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) INTO result FROM totals t;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_team_budget_counts() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_team_budget_counts() TO authenticated;

-- One valuation definition for charts, drill-downs and exports; RLS always applies.
CREATE FUNCTION public.tercis_report_rows(p_from date,p_to date,p_status text DEFAULT '',p_company_id uuid DEFAULT NULL,p_without_company boolean DEFAULT false)
RETURNS TABLE(id uuid,ref text,name text,date date,valid_until date,status text,company_id uuid,company_name text,amount numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Relatórios internos indisponíveis.' USING ERRCODE='42501';END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>3660 THEN RAISE EXCEPTION 'Indique um intervalo válido até dez anos.' USING ERRCODE='22023';END IF;
 RETURN QUERY WITH priced AS (
  SELECT b.*,coalesce((SELECT sum(round(round(round(coalesce(i.unit_cost,0)*(1+coalesce(i.margin,0)/100),4)*(1-coalesce(i.discount,0)/100),4)*coalesce(i.quantity,0),2)) FROM public.budget_items i WHERE i.budget_id=b.id),0)::numeric AS net
  FROM public.budgets b WHERE b.organization_id=public.tercis_current_organization_id() AND b.archived_at IS NULL AND b.is_example IS NOT TRUE
   AND b.date>=p_from AND b.date<=p_to AND (coalesce(p_status,'')='' OR b.status=p_status)
   AND (p_company_id IS NULL OR b.company_id=p_company_id) AND (NOT coalesce(p_without_company,false) OR b.company_id IS NULL)
 ) SELECT p.id,p.ref,p.name,p.date,p.valid_until,p.status,p.company_id,c.name,
 round(p.net+CASE WHEN p.include_tax THEN round(p.net*coalesce(p.tax_rate,0)/100,2) ELSE 0 END,2)
 FROM priced p LEFT JOIN public.companies c ON c.id=p.company_id;
END $$;
REVOKE ALL ON FUNCTION public.tercis_report_rows(date,date,text,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_report_rows(date,date,text,uuid,boolean) TO authenticated;

CREATE FUNCTION public.tercis_report_range(p_from date,p_to date,p_status text DEFAULT '',p_company_id uuid DEFAULT NULL,p_compare boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb:='{}';part jsonb;start_date date;end_date date;n integer;
BEGIN
 -- Also validate empty ranges before any aggregation.
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>3660 THEN RAISE EXCEPTION 'Indique um intervalo válido até dez anos.' USING ERRCODE='22023';END IF;
 FOR n IN 0..CASE WHEN p_compare THEN 1 ELSE 0 END LOOP
  start_date:=CASE WHEN n=0 THEN p_from ELSE p_from-(p_to-p_from+1) END;
  end_date:=CASE WHEN n=0 THEN p_to ELSE p_from-1 END;
  WITH valued AS MATERIALIZED (SELECT * FROM public.tercis_report_rows(start_date,end_date,p_status,p_company_id)),
  months AS (
   SELECT to_char(g.m,'YYYY-MM') AS key,count(v.id)::bigint AS count,coalesce(sum(v.amount),0) AS value
   FROM generate_series(date_trunc('month',start_date::timestamp),date_trunc('month',end_date::timestamp),interval '1 month')g(m)
   LEFT JOIN valued v ON date_trunc('month',v.date::timestamp)=g.m GROUP BY g.m ORDER BY g.m
  ), states AS (SELECT status,count(*) AS count,sum(amount) AS value FROM valued GROUP BY status),
  clients AS (SELECT company_id,max(company_name) AS company_name,count(*) AS count,sum(amount) AS value FROM valued GROUP BY company_id)
  SELECT jsonb_build_object('from',start_date,'to',end_date,'count',(SELECT count(*) FROM valued),'value',(SELECT coalesce(sum(amount),0) FROM valued),
   'client_count',(SELECT count(DISTINCT company_id) FROM valued),'months',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.key) FROM months m),'[]'::jsonb),
   'by_status',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.count DESC,s.status) FROM states s),'[]'::jsonb),
   'by_company',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.value DESC,c.company_id) FROM clients c),'[]'::jsonb)) INTO part;
  result:=result||jsonb_build_object(CASE WHEN n=0 THEN 'current' ELSE 'previous' END,part);
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_report_range(date,date,text,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_report_range(date,date,text,uuid,boolean) TO authenticated;

-- A scalar JSON export bypasses REST's row cap while using one database snapshot.
CREATE FUNCTION public.tercis_report_documents_page(p_from date,p_to date,p_status text DEFAULT '',p_company_id uuid DEFAULT NULL,p_without_company boolean DEFAULT false,p_page integer DEFAULT 0,p_page_size integer DEFAULT 25,p_export boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;BEGIN
 IF p_page IS NULL OR p_page<0 OR p_page>100000 OR p_page_size IS NULL OR p_page_size<1 OR p_page_size>100 THEN RAISE EXCEPTION 'Página inválida.' USING ERRCODE='22023';END IF;
 WITH records AS MATERIALIZED(SELECT * FROM public.tercis_report_rows(p_from,p_to,p_status,p_company_id,p_without_company)),
 page AS (SELECT * FROM records ORDER BY date DESC,id LIMIT CASE WHEN p_export THEN NULL ELSE p_page_size END OFFSET CASE WHEN p_export THEN 0 ELSE p_page*p_page_size END)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM records),'value',(SELECT coalesce(sum(amount),0) FROM records),
  'items',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.date DESC,p.id) FROM page p),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_report_documents_page(date,date,text,uuid,boolean,integer,integer,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_report_documents_page(date,date,text,uuid,boolean,integer,integer,boolean) TO authenticated;
