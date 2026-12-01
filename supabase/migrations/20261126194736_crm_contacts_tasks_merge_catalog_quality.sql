ALTER TABLE public.companies ADD COLUMN merged_into_id uuid REFERENCES public.companies(id),ADD CONSTRAINT company_merge_not_self CHECK(merged_into_id IS NULL OR merged_into_id<>id);
CREATE INDEX companies_merged_into ON public.companies(merged_into_id) WHERE merged_into_id IS NOT NULL;
CREATE FUNCTION public.tercis_guard_company_merge_marker() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF (TG_OP='INSERT' AND NEW.merged_into_id IS NOT NULL OR TG_OP='UPDATE' AND NEW.merged_into_id IS DISTINCT FROM OLD.merged_into_id) AND current_user<>'postgres' THEN RAISE EXCEPTION 'Use a revisão de junção de clientes.' USING ERRCODE='42501';END IF;
 IF NEW.merged_into_id IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.companies c WHERE c.id=NEW.merged_into_id AND c.organization_id=NEW.organization_id AND c.merged_into_id IS NULL) THEN RAISE EXCEPTION 'Ficha principal inválida.' USING ERRCODE='42501';END IF;
  NEW.active:=false;
 END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_guard_company_merge_marker() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_guard_company_merge_marker BEFORE INSERT OR UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.tercis_guard_company_merge_marker();

CREATE FUNCTION public.tercis_can_manage_crm() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 SELECT public.tercis_verified_aal2() AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.active AND p.role IN ('admin','company_admin') AND p.organization_id IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.tercis_can_manage_crm() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_can_manage_crm() TO authenticated;
CREATE TABLE public.company_contacts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL REFERENCES public.companies(id),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 full_name text NOT NULL CHECK(length(btrim(full_name)) BETWEEN 1 AND 160),job_title text NOT NULL DEFAULT '' CHECK(length(job_title)<=120),email text NOT NULL DEFAULT '' CHECK(length(email)<=254),phone text NOT NULL DEFAULT '' CHECK(length(phone)<=60),
 is_primary boolean NOT NULL DEFAULT false,active boolean NOT NULL DEFAULT true,created_by uuid REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX company_one_primary_contact ON public.company_contacts(company_id) WHERE is_primary AND active;
CREATE INDEX company_contacts_directory ON public.company_contacts(organization_id,company_id,created_at,id);
CREATE TABLE public.company_followups(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL REFERENCES public.companies(id),organization_id uuid NOT NULL REFERENCES public.organizations(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 180),notes text NOT NULL DEFAULT '' CHECK(length(notes)<=2000),due_date date NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','done','cancelled')),priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','high')),assigned_to uuid REFERENCES public.profiles(id),created_by uuid REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),completed_at timestamptz
);
CREATE INDEX company_followups_due ON public.company_followups(organization_id,status,due_date,company_id);
ALTER TABLE public.company_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_followups ENABLE ROW LEVEL SECURITY;
CREATE POLICY crm_contacts_read ON public.company_contacts FOR SELECT TO authenticated USING(organization_id=public.tercis_current_organization_id() AND public.tercis_is_internal_staff());
CREATE POLICY crm_contacts_write ON public.company_contacts FOR ALL TO authenticated USING(organization_id=public.tercis_current_organization_id() AND public.tercis_can_manage_crm()) WITH CHECK(organization_id=public.tercis_current_organization_id() AND public.tercis_can_manage_crm());
CREATE POLICY crm_tasks_read ON public.company_followups FOR SELECT TO authenticated USING(organization_id=public.tercis_current_organization_id() AND public.tercis_is_internal_staff());
CREATE POLICY crm_tasks_write ON public.company_followups FOR ALL TO authenticated USING(organization_id=public.tercis_current_organization_id() AND public.tercis_can_manage_crm()) WITH CHECK(organization_id=public.tercis_current_organization_id() AND public.tercis_can_manage_crm());
REVOKE ALL ON public.company_contacts,public.company_followups FROM PUBLIC,anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.company_contacts,public.company_followups TO authenticated;

CREATE FUNCTION public.tercis_guard_crm_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ DECLARE org uuid;merged uuid;BEGIN
 IF current_user='postgres' AND auth.uid() IS NULL THEN RETURN NEW;END IF;
 SELECT c.organization_id,c.merged_into_id INTO org,merged FROM public.companies c WHERE c.id=NEW.company_id FOR KEY SHARE;
 IF org IS NULL OR merged IS NOT NULL OR org IS DISTINCT FROM public.tercis_current_organization_id() THEN RAISE EXCEPTION 'Cliente indisponível nesta empresa ou já juntado.' USING ERRCODE='42501';END IF;
 IF TG_OP='UPDATE' AND NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN RAISE EXCEPTION 'O registo não pode mudar de empresa.' USING ERRCODE='42501';END IF;
 NEW.organization_id:=org;NEW.updated_at:=clock_timestamp();
 IF TG_OP='INSERT' THEN NEW.created_by:=auth.uid();END IF;
 IF TG_TABLE_NAME='company_contacts' THEN
  NEW.email:=lower(btrim(NEW.email));NEW.phone:=btrim(NEW.phone);NEW.full_name:=btrim(NEW.full_name);
  IF NEW.email<>'' AND NEW.email !~ '^[^ @]+@[^ @]+[.][^ @]+$' THEN RAISE EXCEPTION 'Email inválido.' USING ERRCODE='22023';END IF;
 ELSE
  IF NEW.assigned_to IS NOT NULL AND (TG_OP='INSERT' OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to) AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=NEW.assigned_to AND p.organization_id=org AND p.active AND p.collaborator_type='internal') THEN RAISE EXCEPTION 'Responsável inválido ou inativo.' USING ERRCODE='22023';END IF;
  NEW.completed_at:=CASE WHEN NEW.status='done' THEN coalesce(NEW.completed_at,clock_timestamp()) ELSE NULL END;
 END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_guard_crm_record() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_guard_contact BEFORE INSERT OR UPDATE ON public.company_contacts FOR EACH ROW EXECUTE FUNCTION public.tercis_guard_crm_record();
CREATE TRIGGER tercis_guard_followup BEFORE INSERT OR UPDATE ON public.company_followups FOR EACH ROW EXECUTE FUNCTION public.tercis_guard_crm_record();

-- Seed existing commercial contacts without changing the original company fields.
INSERT INTO public.company_contacts(company_id,organization_id,full_name,email,phone,is_primary,created_by)
SELECT id,organization_id,'Contacto principal',coalesce(email,''),coalesce(phone,''),true,created_by FROM public.companies WHERE organization_id IS NOT NULL AND length(coalesce(email,''))<=254 AND length(coalesce(phone,''))<=60 AND (coalesce(email,'')<>'' OR coalesce(phone,'')<>'');

CREATE FUNCTION public.tercis_save_company_contact(p_company uuid,p_id uuid DEFAULT NULL,p_fields jsonb DEFAULT '{}',p_expected timestamptz DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$ DECLARE result uuid;BEGIN
 IF NOT public.tercis_can_manage_crm() THEN RAISE EXCEPTION 'A gestão de contactos exige administração e dois fatores.' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.companies WHERE id=p_company AND organization_id=public.tercis_current_organization_id() AND merged_into_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cliente indisponível.' USING ERRCODE='42501';END IF;
 IF p_id IS NOT NULL THEN PERFORM 1 FROM public.company_contacts WHERE id=p_id AND company_id=p_company AND updated_at=p_expected FOR UPDATE;IF NOT FOUND THEN RAISE EXCEPTION 'O contacto mudou. Atualize antes de guardar.' USING ERRCODE='40001';END IF;END IF;
 IF coalesce((p_fields->>'is_primary')::boolean,false) THEN UPDATE public.company_contacts SET is_primary=false WHERE company_id=p_company AND is_primary;END IF;
 IF p_id IS NULL THEN
  INSERT INTO public.company_contacts(company_id,organization_id,full_name,job_title,email,phone,is_primary) VALUES(p_company,public.tercis_current_organization_id(),btrim(p_fields->>'full_name'),coalesce(p_fields->>'job_title',''),coalesce(p_fields->>'email',''),coalesce(p_fields->>'phone',''),coalesce((p_fields->>'is_primary')::boolean,false)) RETURNING id INTO result;
 ELSE
  UPDATE public.company_contacts SET full_name=btrim(p_fields->>'full_name'),job_title=coalesce(p_fields->>'job_title',''),email=coalesce(p_fields->>'email',''),phone=coalesce(p_fields->>'phone',''),is_primary=coalesce((p_fields->>'is_primary')::boolean,false) WHERE id=p_id RETURNING id INTO result;
 END IF;
 IF (SELECT is_primary FROM public.company_contacts WHERE id=result) THEN UPDATE public.companies SET email=coalesce(p_fields->>'email',''),phone=coalesce(p_fields->>'phone','') WHERE id=p_company;END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_save_company_contact(uuid,uuid,jsonb,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_save_company_contact(uuid,uuid,jsonb,timestamptz) TO authenticated;

CREATE FUNCTION public.tercis_sync_primary_company_contact() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$ DECLARE contact_id uuid;BEGIN
 IF NEW.merged_into_id IS NOT NULL OR coalesce(NEW.email,'')='' AND coalesce(NEW.phone,'')='' THEN RETURN NEW;END IF;
 IF TG_OP='UPDATE' AND NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN RETURN NEW;END IF;
 SELECT id INTO contact_id FROM public.company_contacts WHERE company_id=NEW.id AND is_primary AND active FOR UPDATE;
 IF contact_id IS NULL THEN SELECT id INTO contact_id FROM public.company_contacts WHERE company_id=NEW.id AND active AND lower(email)=lower(coalesce(NEW.email,'')) AND phone=coalesce(NEW.phone,'') ORDER BY created_at,id LIMIT 1;END IF;
 IF contact_id IS NULL THEN INSERT INTO public.company_contacts(company_id,organization_id,full_name,email,phone,is_primary,created_by) VALUES(NEW.id,NEW.organization_id,'Contacto principal',coalesce(NEW.email,''),coalesce(NEW.phone,''),true,auth.uid());
 ELSE UPDATE public.company_contacts SET email=coalesce(NEW.email,''),phone=coalesce(NEW.phone,''),is_primary=true WHERE id=contact_id;END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_sync_primary_company_contact() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_sync_primary_company_contact AFTER INSERT OR UPDATE OF email,phone ON public.companies FOR EACH ROW EXECUTE FUNCTION public.tercis_sync_primary_company_contact();

CREATE FUNCTION public.tercis_audit_crm_record() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 INSERT INTO public.audit_logs(organization_id,company_id,actor_id,entity_type,entity_id,action,metadata) VALUES(NEW.organization_id,NEW.company_id,auth.uid(),TG_TABLE_NAME,NEW.id,CASE WHEN TG_OP='INSERT' THEN 'crm_record_created' ELSE 'crm_record_updated' END,jsonb_build_object('status',to_jsonb(NEW)->>'status','active',to_jsonb(NEW)->>'active'));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_audit_crm_record() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_audit_contact AFTER INSERT OR UPDATE ON public.company_contacts FOR EACH ROW EXECUTE FUNCTION public.tercis_audit_crm_record();
CREATE TRIGGER tercis_audit_followup AFTER INSERT OR UPDATE ON public.company_followups FOR EACH ROW EXECUTE FUNCTION public.tercis_audit_crm_record();

-- Private implementations are not exposed through the REST API. Both enforce MFA,
-- tenant ownership and a preview fingerprint. No published document is rewritten.
CREATE SCHEMA IF NOT EXISTS tercis_crm;
REVOKE ALL ON SCHEMA tercis_crm FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA tercis_crm TO authenticated;
CREATE FUNCTION tercis_crm.merge_preview(p_source uuid,p_target uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE source public.companies%ROWTYPE;target public.companies%ROWTYPE;org uuid;reasons jsonb:='[]';impact jsonb;fingerprint text;BEGIN
 SELECT p.organization_id INTO org FROM public.profiles p WHERE p.id=auth.uid() AND p.active AND p.role IN ('admin','company_admin');
 IF org IS NULL OR NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'A junção exige administração da empresa e dois fatores.' USING ERRCODE='42501';END IF;
 SELECT * INTO source FROM public.companies WHERE id=p_source AND organization_id=org;
 SELECT * INTO target FROM public.companies WHERE id=p_target AND organization_id=org;
 IF source.id IS NULL OR target.id IS NULL OR source.id=target.id OR source.merged_into_id IS NOT NULL OR target.merged_into_id IS NOT NULL OR target.active IS NOT TRUE THEN RAISE EXCEPTION 'Selecione duas fichas distintas da sua empresa e um destino ativo.' USING ERRCODE='22023';END IF;
 IF source.is_example OR target.is_example THEN reasons:=reasons||'"Não junte fichas de demonstração com dados comerciais."'::jsonb;END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE company_id IN (source.id,target.id)) THEN reasons:=reasons||'"Existem contas com acesso ao portal associadas. Reveja esses acessos antes de juntar as fichas."'::jsonb;END IF;
 IF EXISTS(SELECT 1 FROM public.tercis_business_links WHERE local_company_id IN (source.id,target.id)) THEN reasons:=reasons||'"Existem ligações entre empresas associadas. Reveja essas ligações antes de juntar as fichas."'::jsonb;END IF;
 IF coalesce(source.tax_id,'')<>'' AND coalesce(target.tax_id,'')<>'' AND regexp_replace(regexp_replace(upper(source.tax_id),'[^A-Z0-9]','','g'),'^PT([0-9]{9})$','\1')<>regexp_replace(regexp_replace(upper(target.tax_id),'[^A-Z0-9]','','g'),'^PT([0-9]{9})$','\1') THEN reasons:=reasons||'"Os NIF indicados pertencem a entidades diferentes. Corrija ou esclareça os dados antes de juntar."'::jsonb;END IF;
 impact:=jsonb_build_object('budgets',(SELECT count(*) FROM public.budgets WHERE company_id=source.id OR company_id IN(SELECT id FROM public.companies WHERE merged_into_id=source.id)),'contacts',(SELECT count(*) FROM public.company_contacts WHERE company_id=source.id),'tasks',(SELECT count(*) FROM public.company_followups WHERE company_id=source.id));
 fingerprint:=encode(sha256(convert_to((to_jsonb(source)||jsonb_build_object('target',to_jsonb(target),'impact',impact,'contacts',(SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.id),'[]'::jsonb) FROM public.company_contacts c WHERE company_id IN(source.id,target.id)),'tasks',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id),'[]'::jsonb) FROM public.company_followups t WHERE company_id IN(source.id,target.id))))::text,'UTF8')),'hex');
 RETURN jsonb_build_object('source',to_jsonb(source),'target',to_jsonb(target),'impact',impact,'blocked_reasons',reasons,'fingerprint',fingerprint);
END $$;
REVOKE ALL ON FUNCTION tercis_crm.merge_preview(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION tercis_crm.merge_preview(uuid,uuid) TO authenticated;
CREATE FUNCTION public.tercis_company_merge_preview(p_source uuid,p_target uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT tercis_crm.merge_preview(p_source,p_target) $$;
REVOKE ALL ON FUNCTION public.tercis_company_merge_preview(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_company_merge_preview(uuid,uuid) TO authenticated;

CREATE FUNCTION tercis_crm.merge_companies(p_source uuid,p_target uuid,p_fingerprint text,p_choices jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE review jsonb;fields jsonb:='{}';key text;contact_id uuid;org uuid;BEGIN
 PERFORM tercis_crm.merge_preview(p_source,p_target);
 -- Stable lock order prevents opposing merge requests deadlocking.
 PERFORM 1 FROM public.companies WHERE id IN(p_source,p_target) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.company_contacts WHERE company_id IN(p_source,p_target) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.company_followups WHERE company_id IN(p_source,p_target) ORDER BY id FOR UPDATE;
 review:=tercis_crm.merge_preview(p_source,p_target);
 IF jsonb_array_length(review->'blocked_reasons')>0 THEN RAISE EXCEPTION '%',review->'blocked_reasons' USING ERRCODE='22023';END IF;
 IF review->>'fingerprint' IS DISTINCT FROM p_fingerprint THEN RAISE EXCEPTION 'As fichas mudaram desde a revisão. Reveja novamente antes de juntar.' USING ERRCODE='40001';END IF;
 IF p_choices IS NULL OR jsonb_typeof(p_choices)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each_text(p_choices)c WHERE c.key<>ALL(ARRAY['name','tax_id','email','phone','address','city','country','sector','website','notes']) OR c.value NOT IN ('source','target')) THEN RAISE EXCEPTION 'Escolhas de campos inválidas.' USING ERRCODE='22023';END IF;
 FOREACH key IN ARRAY ARRAY['name','tax_id','email','phone','address','city','country','sector','website','notes'] LOOP fields:=fields||jsonb_build_object(key,coalesce(review->(CASE WHEN p_choices->>key='source' THEN 'source' ELSE 'target' END)->>key,''));END LOOP;
 org:=(review->'target'->>'organization_id')::uuid;
 UPDATE public.company_contacts SET is_primary=false WHERE company_id IN(p_source,p_target) AND is_primary;
 UPDATE public.company_contacts SET company_id=p_target WHERE company_id=p_source;
 UPDATE public.company_followups SET company_id=p_target WHERE company_id=p_source;
 UPDATE public.companies SET name=fields->>'name',tax_id=fields->>'tax_id',email=fields->>'email',phone=fields->>'phone',address=fields->>'address',city=fields->>'city',country=fields->>'country',sector=fields->>'sector',website=fields->>'website',notes=fields->>'notes' WHERE id=p_target;
 IF fields->>'email'<>'' OR fields->>'phone'<>'' THEN
  SELECT id INTO contact_id FROM public.company_contacts WHERE company_id=p_target AND active AND lower(email)=lower(fields->>'email') AND phone=fields->>'phone' ORDER BY created_at,id LIMIT 1;
  IF contact_id IS NOT NULL THEN UPDATE public.company_contacts SET is_primary=true WHERE id=contact_id;
  ELSE INSERT INTO public.company_contacts(company_id,organization_id,full_name,email,phone,is_primary,created_by) VALUES(p_target,org,'Contacto principal',fields->>'email',fields->>'phone',true,auth.uid());END IF;
 END IF;
 UPDATE public.companies SET merged_into_id=p_target,active=false WHERE merged_into_id=p_source OR id=p_source;
 INSERT INTO public.audit_logs(organization_id,company_id,actor_id,entity_type,entity_id,action,metadata) VALUES(org,p_target,auth.uid(),'company',p_target,'company_merged',jsonb_build_object('source',review->'source','target_before',review->'target','choices',p_choices,'impact',review->'impact','published_documents_preserved',true));
 RETURN jsonb_build_object('id',p_target,'merged_source_id',p_source,'impact',review->'impact');
END $$;
REVOKE ALL ON FUNCTION tercis_crm.merge_companies(uuid,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION tercis_crm.merge_companies(uuid,uuid,text,jsonb) TO authenticated;
CREATE FUNCTION public.tercis_merge_companies(p_source uuid,p_target uuid,p_fingerprint text,p_choices jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT tercis_crm.merge_companies(p_source,p_target,p_fingerprint,p_choices) $$;
REVOKE ALL ON FUNCTION public.tercis_merge_companies(uuid,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_merge_companies(uuid,uuid,text,jsonb) TO authenticated;

CREATE FUNCTION public.tercis_company_history_page(p_company uuid,p_page integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ DECLARE result jsonb;BEGIN
 IF NOT public.tercis_is_internal_staff() OR NOT EXISTS(SELECT 1 FROM public.companies WHERE id=p_company AND organization_id=public.tercis_current_organization_id()) THEN RAISE EXCEPTION 'Histórico indisponível.' USING ERRCODE='42501';END IF;
 IF p_page IS NULL OR p_page<0 OR p_page>100000 THEN RAISE EXCEPTION 'Página inválida.' USING ERRCODE='22023';END IF;
 WITH records AS(SELECT b.*,coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE i.budget_id=b.id),'[]'::jsonb) AS items FROM public.budgets b WHERE b.is_example IS NOT TRUE AND (b.company_id=p_company OR b.company_id IN(SELECT id FROM public.companies WHERE merged_into_id=p_company))),page AS(SELECT * FROM records ORDER BY created_at DESC,id LIMIT 10 OFFSET p_page*10)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM records),'items',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC,p.id) FROM page p),'[]'::jsonb)) INTO result;RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_company_history_page(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_company_history_page(uuid,integer) TO authenticated;

-- Canonical identity is for internal directories/reports; published records stay immutable.
-- Interleave manufacturers before pagination so one large brand cannot hide the rest.
CREATE OR REPLACE FUNCTION public.tercis_catalog_page_v4(
 p_query text DEFAULT '',p_category text DEFAULT '',p_page integer DEFAULT 0,p_page_size integer DEFAULT 25,
 p_sector text DEFAULT '',p_brand text DEFAULT '',p_supplier text DEFAULT '',p_price_status text DEFAULT 'all',
 p_updated_from date DEFAULT NULL,p_updated_to date DEFAULT NULL,p_sort text DEFAULT 'balanced'
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_limit integer:=greatest(1,least(coalesce(p_page_size,25),100));v_result jsonb;v_query text:=left(btrim(coalesce(p_query,'')),80);
BEGIN
 IF NOT public.tercis_can_read_internal_catalog() THEN RAISE EXCEPTION 'Não pode consultar o catálogo interno.' USING ERRCODE='42501';END IF;
 IF p_page IS NULL OR p_page<0 OR p_page>100000 OR p_price_status IS NULL OR p_price_status NOT IN ('all','pending','confirmed','stale') OR p_updated_from>p_updated_to OR p_sort IS NULL OR p_sort NOT IN ('balanced','code','brand','recent') THEN RAISE EXCEPTION 'Filtros de catálogo inválidos.' USING ERRCODE='22023';END IF;
 WITH matched AS (
  SELECT i.* FROM public.custom_catalog_items i WHERE active IS TRUE
   AND (coalesce(p_category,'')='' OR category=p_category) AND (coalesce(p_sector,'')='' OR sector=p_sector)
   AND (coalesce(p_brand,'')='' OR brand=p_brand)
   AND (btrim(coalesce(p_supplier,''))='' OR position(lower(btrim(p_supplier)) in lower(coalesce(supplier,'')))>0)
   AND (p_price_status='all' OR p_price_status='pending' AND price_pending IS TRUE OR p_price_status='confirmed' AND price_pending IS NOT TRUE OR p_price_status='stale' AND price_pending IS NOT TRUE AND (price_updated_at IS NULL OR (price_updated_at AT TIME ZONE 'Europe/Lisbon')::date < (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Lisbon')::date-180))
   AND (p_updated_from IS NULL OR price_updated_at >= (p_updated_from::timestamp AT TIME ZONE 'Europe/Lisbon'))
   AND (p_updated_to IS NULL OR price_updated_at < ((p_updated_to+1)::timestamp AT TIME ZONE 'Europe/Lisbon'))
   AND (v_query='' OR code ILIKE '%'||v_query||'%' OR description ILIKE '%'||v_query||'%' OR reference ILIKE '%'||v_query||'%' OR brand ILIKE '%'||v_query||'%')
 ), ranked AS (
  SELECT m.*,row_number() OVER (PARTITION BY lower(coalesce(brand,'')) ORDER BY lower(code),id) AS brand_position FROM matched m
 ), paged AS (
  SELECT * FROM ranked ORDER BY
   CASE WHEN p_sort='balanced' THEN brand_position END,
   CASE WHEN p_sort IN ('balanced','brand') THEN lower(coalesce(brand,'')) END,
   CASE WHEN p_sort='recent' THEN price_updated_at END DESC NULLS LAST,
   lower(code),id LIMIT v_limit OFFSET p_page*v_limit
 ) SELECT jsonb_build_object('total',(SELECT count(*) FROM matched),'page',p_page,'page_size',v_limit,
  'items',coalesce((SELECT jsonb_agg(to_jsonb(p)-'brand_position' ORDER BY
    CASE WHEN p_sort='balanced' THEN brand_position END,
    CASE WHEN p_sort IN ('balanced','brand') THEN lower(coalesce(brand,'')) END,
    CASE WHEN p_sort='recent' THEN price_updated_at END DESC NULLS LAST,lower(code),id) FROM paged p),'[]'::jsonb)) INTO v_result;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_catalog_page_v4(text,text,integer,integer,text,text,text,text,date,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_catalog_page_v4(text,text,integer,integer,text,text,text,text,date,date,text) TO authenticated;

CREATE FUNCTION public.tercis_company_canonical_id(p_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 SELECT coalesce((SELECT coalesce(c.merged_into_id,c.id) FROM public.companies c WHERE c.id=p_id),p_id)
$$;
REVOKE ALL ON FUNCTION public.tercis_company_canonical_id(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_company_canonical_id(uuid) TO authenticated;

ALTER TABLE public.custom_catalog_items ADD COLUMN price_review_version integer NOT NULL DEFAULT 0 CHECK(price_review_version>=0);
CREATE OR REPLACE FUNCTION public.tercis_stamp_catalog_price() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF TG_OP='INSERT' THEN NEW.price_review_version:=0;NEW.price_updated_at:=CASE WHEN NEW.price_pending THEN NULL ELSE clock_timestamp() END;
 ELSIF NEW.price_review_version IS DISTINCT FROM OLD.price_review_version THEN
  IF NEW.price_pending OR NEW.price_review_version<>OLD.price_review_version+1 THEN RAISE EXCEPTION 'Revisão de custo inválida.' USING ERRCODE='22023';END IF;
  NEW.price_updated_at:=clock_timestamp();
 ELSIF NEW.price_pending THEN NEW.price_updated_at:=NULL;
 ELSIF NEW.unit_cost IS DISTINCT FROM OLD.unit_cost OR NEW.supplier IS DISTINCT FROM OLD.supplier OR OLD.price_pending THEN NEW.price_updated_at:=clock_timestamp();NEW.price_review_version:=OLD.price_review_version+1;
 ELSE NEW.price_updated_at:=OLD.price_updated_at;END IF;RETURN NEW;
END $$;
CREATE FUNCTION public.tercis_confirm_catalog_price(p_item uuid,p_expected_version integer) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$ DECLARE result uuid;BEGIN
 IF NOT public.tercis_can_manage_crm() THEN RAISE EXCEPTION 'A revisão de custos exige administração e dois fatores.' USING ERRCODE='42501';END IF;
 UPDATE public.custom_catalog_items SET price_review_version=price_review_version+1 WHERE id=p_item AND organization_id=public.tercis_current_organization_id() AND price_pending IS NOT TRUE AND price_review_version=p_expected_version RETURNING id INTO result;
 IF result IS NULL THEN RAISE EXCEPTION 'O custo mudou ou está por confirmar. Atualize antes de rever.' USING ERRCODE='40001';END IF;RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_confirm_catalog_price(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_confirm_catalog_price(uuid,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.tercis_company_budget_counts() RETURNS TABLE(company_id uuid,quote_count bigint)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Contagens reservadas à equipa.' USING ERRCODE='42501';END IF;
 RETURN QUERY SELECT public.tercis_company_canonical_id(b.company_id),count(*)::bigint FROM public.budgets b WHERE b.company_id IS NOT NULL GROUP BY public.tercis_company_canonical_id(b.company_id);
END $$;
CREATE OR REPLACE FUNCTION public.tercis_budget_workspace_rows(
 p_query text DEFAULT '', p_status text DEFAULT '', p_archived boolean DEFAULT false,
 p_company text DEFAULT '', p_assignee text DEFAULT '', p_date_from date DEFAULT NULL,
 p_date_to date DEFAULT NULL, p_validity text DEFAULT 'all', p_today date DEFAULT CURRENT_DATE
) RETURNS TABLE(id uuid, created_at timestamptz, date date, valid_until date,
 company_name text, amount numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_org uuid; v_query text:=left(btrim(coalesce(p_query,'')),100);
BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Consulta reservada à equipa interna.' USING ERRCODE='42501'; END IF;
 v_org:=public.tercis_current_organization_id();
 IF v_org IS NULL THEN RAISE EXCEPTION 'Organização não confirmada.' USING ERRCODE='42501'; END IF;
 IF p_date_from>p_date_to OR p_validity IS NULL OR p_validity NOT IN ('all','soon','expired','valid','none') OR p_today IS NULL THEN
  RAISE EXCEPTION 'Filtros de pesquisa inválidos.' USING ERRCODE='22023';
 END IF;
 RETURN QUERY SELECT b.id,b.created_at,b.date,b.valid_until,coalesce(principal.name,c.name),
  round(net.value+CASE WHEN b.include_tax THEN round(net.value*coalesce(b.tax_rate,0)/100,2) ELSE 0 END,2)
 FROM public.budgets b
 LEFT JOIN public.companies c ON c.id=b.company_id AND c.organization_id=b.organization_id
 LEFT JOIN public.companies principal ON principal.id=c.merged_into_id AND principal.organization_id=b.organization_id
 CROSS JOIN LATERAL (SELECT coalesce(sum(round(round(round(coalesce(i.unit_cost,0)*(1+coalesce(i.margin,0)/100),4)*(1-coalesce(i.discount,0)/100),4)*coalesce(i.quantity,0),2)),0)::numeric AS value
  FROM public.budget_items i WHERE i.budget_id=b.id) net
 WHERE b.organization_id=v_org AND (b.archived_at IS NOT NULL)=coalesce(p_archived,false)
  AND (coalesce(p_status,'')='' OR b.status=p_status)
  AND (coalesce(p_company,'')='' OR CASE WHEN p_company='none' THEN b.company_id IS NULL ELSE coalesce(c.merged_into_id,b.company_id)=p_company::uuid END)
  AND (coalesce(p_assignee,'')='' OR CASE WHEN p_assignee='none' THEN b.assigned_to IS NULL ELSE b.assigned_to=p_assignee::uuid END)
  AND (p_date_from IS NULL OR b.date>=p_date_from) AND (p_date_to IS NULL OR b.date<=p_date_to)
  AND (v_query='' OR b.ref ILIKE '%'||v_query||'%' OR b.name ILIKE '%'||v_query||'%' OR b.sector ILIKE '%'||v_query||'%' OR c.name ILIKE '%'||v_query||'%' OR principal.name ILIKE '%'||v_query||'%')
  AND (p_validity='all' OR p_validity='none' AND b.valid_until IS NULL
   OR p_validity='expired' AND b.valid_until<p_today
   OR p_validity='valid' AND b.valid_until>=p_today
   OR p_validity='soon' AND NOT b.is_example AND b.valid_until BETWEEN p_today AND p_today+7
    AND b.status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes'));
END $$;
REVOKE ALL ON FUNCTION public.tercis_budget_workspace_rows(text,text,boolean,text,text,date,date,text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_budget_workspace_rows(text,text,boolean,text,text,date,date,text,date) TO authenticated;


CREATE OR REPLACE FUNCTION public.tercis_report_rows(p_from date,p_to date,p_status text DEFAULT '',p_company_id uuid DEFAULT NULL,p_without_company boolean DEFAULT false)
RETURNS TABLE(id uuid,ref text,name text,date date,valid_until date,status text,company_id uuid,company_name text,amount numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$ BEGIN
 IF NOT public.tercis_is_internal_staff() THEN RAISE EXCEPTION 'Relatórios internos indisponíveis.' USING ERRCODE='42501';END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>3660 THEN RAISE EXCEPTION 'Indique um intervalo válido até dez anos.' USING ERRCODE='22023';END IF;
 RETURN QUERY WITH priced AS (
  SELECT b.*,coalesce((SELECT sum(round(round(round(coalesce(i.unit_cost,0)*(1+coalesce(i.margin,0)/100),4)*(1-coalesce(i.discount,0)/100),4)*coalesce(i.quantity,0),2)) FROM public.budget_items i WHERE i.budget_id=b.id),0)::numeric AS net
  FROM public.budgets b WHERE b.organization_id=public.tercis_current_organization_id() AND b.archived_at IS NULL AND b.is_example IS NOT TRUE
   AND b.date>=p_from AND b.date<=p_to AND (coalesce(p_status,'')='' OR b.status=p_status)
   AND (p_company_id IS NULL OR public.tercis_company_canonical_id(b.company_id)=p_company_id) AND (NOT coalesce(p_without_company,false) OR b.company_id IS NULL)
 ) SELECT p.id,p.ref,p.name,p.date,p.valid_until,p.status,coalesce(c.merged_into_id,p.company_id),coalesce(principal.name,c.name),
 round(p.net+CASE WHEN p.include_tax THEN round(p.net*coalesce(p.tax_rate,0)/100,2) ELSE 0 END,2)
 FROM priced p LEFT JOIN public.companies c ON c.id=p.company_id LEFT JOIN public.companies principal ON principal.id=c.merged_into_id AND principal.organization_id=p.organization_id;
END $$;
REVOKE ALL ON FUNCTION public.tercis_report_rows(date,date,text,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_report_rows(date,date,text,uuid,boolean) TO authenticated;


CREATE OR REPLACE FUNCTION public.tercis_dashboard_summary(p_today date DEFAULT CURRENT_DATE) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_today IS NULL THEN RAISE EXCEPTION 'Data do painel inválida.' USING ERRCODE='22023'; END IF;
 WITH visible AS MATERIALIZED (
  SELECT b.id,b.name,b.ref,b.status,b.company_id,b.created_at,r.amount,r.company_name,b.valid_until
  FROM public.tercis_budget_workspace_rows() r JOIN public.budgets b ON b.id=r.id WHERE NOT b.is_example
 ), recent AS (
  SELECT * FROM visible ORDER BY created_at DESC NULLS LAST,id DESC LIMIT 7
 ) SELECT jsonb_build_object(
  'quote_count',count(*),'pending_count',count(*) FILTER(WHERE status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','pedido_alteracoes')),
  'approved_count',count(*) FILTER(WHERE status IN ('aprovado','aceite','concluido')),
  'client_count',count(DISTINCT public.tercis_company_canonical_id(company_id)),'quote_volume',coalesce(sum(amount),0),
  'companies_count',(SELECT count(*) FROM public.companies c WHERE c.active AND NOT c.is_example AND c.organization_id=public.tercis_current_organization_id()),
  'approval_count',count(*) FILTER(WHERE status='pendente_aprovacao'),
  'expiring_count',count(*) FILTER(WHERE valid_until BETWEEN p_today AND p_today+7 AND status IN ('rascunho','pendente_aprovacao','em_analise_tecnica','aprovado','enviado','pedido_alteracoes')),
  'by_status',coalesce((SELECT jsonb_object_agg(s.status,s.n) FROM (SELECT v.status,count(*) AS n FROM visible v GROUP BY v.status) s),'{}'::jsonb),
  'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'ref',r.ref,'status',r.status,'company',jsonb_build_object('name',r.company_name),'amount',r.amount) ORDER BY r.created_at DESC NULLS LAST,r.id DESC) FROM recent r),'[]'::jsonb)
 ) INTO result FROM visible;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_dashboard_summary(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_dashboard_summary(date) TO authenticated;

CREATE INDEX IF NOT EXISTS tercis_budgets_workspace_date ON public.budgets(organization_id,date,id) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS tercis_budgets_workspace_validity ON public.budgets(organization_id,valid_until,id) WHERE archived_at IS NULL AND NOT is_example;




CREATE OR REPLACE FUNCTION public.tercis_company_duplicate_matches(p_tax_id text DEFAULT '',p_email text DEFAULT '',p_exclude_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 WITH input AS (SELECT regexp_replace(regexp_replace(upper(coalesce(p_tax_id,'')),'[^A-Z0-9]','','g'),'^PT([0-9]{9})$','\1') AS tax,lower(btrim(coalesce(p_email,''))) AS email),
 candidates AS (
  SELECT c.*,i.tax<>'' AND regexp_replace(regexp_replace(upper(coalesce(c.tax_id,'')),'[^A-Z0-9]','','g'),'^PT([0-9]{9})$','\1')=i.tax AS matched_tax,
    i.email<>'' AND lower(btrim(coalesce(c.email,'')))=i.email AS matched_email
  FROM public.companies c CROSS JOIN input i
  WHERE c.merged_into_id IS NULL AND c.organization_id=public.tercis_current_organization_id() AND (p_exclude_id IS NULL OR c.id<>p_exclude_id)
 ) SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) FROM (SELECT * FROM candidates WHERE matched_tax OR matched_email ORDER BY matched_tax DESC,name,id LIMIT 20)m;
$$;
