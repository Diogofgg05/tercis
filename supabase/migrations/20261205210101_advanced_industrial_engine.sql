BEGIN;
-- Industrial source prices are append-only. A new offer/rate is a new record;
-- quotations keep the exact private source snapshot they actually used.
CREATE TABLE public.industrial_cost_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL DEFAULT public.tercis_current_organization_id() REFERENCES public.organizations(id),
 revision bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 kind text NOT NULL CHECK(kind IN ('supplier','service')),
 catalog_item_id uuid REFERENCES public.custom_catalog_items(id),
 brand text NOT NULL DEFAULT '' CHECK(length(brand)<=120),
 reference text NOT NULL CHECK(length(btrim(reference)) BETWEEN 1 AND 120),
 description text NOT NULL CHECK(length(btrim(description)) BETWEEN 1 AND 500),
 supplier text NOT NULL DEFAULT '' CHECK(length(supplier)<=200),
 category text NOT NULL DEFAULT 'materials' CHECK(category IN ('materials','labour','engineering','programming','assembly','installation','testing','transport','travel','consumables','overheads','services')),
 specialty text NOT NULL DEFAULT '' CHECK(length(specialty)<=200),
 responsible text NOT NULL DEFAULT '' CHECK(length(responsible)<=200),
 unit text NOT NULL DEFAULT 'un' CHECK(length(btrim(unit)) BETWEEN 1 AND 20),
 unit_cost numeric NOT NULL CHECK(unit_cost>=0 AND unit_cost<=9999999999.9999 AND unit_cost=round(unit_cost,4)),
 sale_rate numeric CHECK(sale_rate>=0 AND sale_rate<=9999999999.9999 AND sale_rate=round(sale_rate,4)),
 discount numeric NOT NULL DEFAULT 0 CHECK(discount BETWEEN 0 AND 100 AND discount=round(discount,4)),
 minimum_quantity numeric NOT NULL DEFAULT 1 CHECK(minimum_quantity>0 AND minimum_quantity<=9999999.999 AND minimum_quantity=round(minimum_quantity,3)),
 tiers jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(tiers)='array' AND jsonb_array_length(tiers)<=50),
 lead_days integer CHECK(lead_days BETWEEN 0 AND 3650),
 valid_from date NOT NULL DEFAULT current_date,
 valid_until date NOT NULL CHECK(valid_until>=valid_from),
 freight numeric CHECK(freight>=0 AND freight<=9999999999.99 AND freight=round(freight,2)),
 supersedes uuid REFERENCES public.industrial_cost_records(id),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(kind<>'supplier' OR length(btrim(supplier))>0),
 CHECK(kind<>'service' OR (unit='h' AND unit_cost>=0 AND sale_rate IS NOT NULL AND discount=0 AND (freight IS NULL OR freight=0) AND tiers='[]'::jsonb))
);
CREATE INDEX industrial_cost_reference ON public.industrial_cost_records(organization_id,reference,kind,revision DESC);
ALTER TABLE public.industrial_cost_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.industrial_cost_records FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.industrial_cost_records TO authenticated;
GRANT USAGE ON SEQUENCE public.industrial_cost_records_revision_seq TO authenticated;
CREATE POLICY industrial_cost_read ON public.industrial_cost_records FOR SELECT TO authenticated
 USING(public.tercis_studio_assurance() AND organization_id=public.tercis_current_organization_id());
CREATE POLICY industrial_cost_create ON public.industrial_cost_records FOR INSERT TO authenticated
 WITH CHECK(public.tercis_is_org_admin() AND public.tercis_verified_aal2() AND organization_id=public.tercis_current_organization_id() AND created_by=(SELECT auth.uid()));

CREATE FUNCTION tercis_private.validate_industrial_cost() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE tier jsonb; last_quantity numeric=0; q numeric; c numeric;
BEGIN
 NEW.created_at:=clock_timestamp();
 IF NEW.catalog_item_id IS NOT NULL AND (NEW.kind<>'supplier' OR NOT EXISTS(SELECT 1 FROM public.custom_catalog_items c WHERE c.id=NEW.catalog_item_id AND c.organization_id=NEW.organization_id AND c.active AND coalesce(nullif(btrim(c.reference),''),btrim(c.code))=NEW.reference AND coalesce(c.brand,'')=NEW.brand AND c.unit=NEW.unit)) THEN RAISE EXCEPTION 'Catalog component denied or identity changed' USING ERRCODE='42501';END IF;
 IF NEW.supersedes IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.industrial_cost_records r WHERE r.id=NEW.supersedes AND r.organization_id=NEW.organization_id AND r.kind=NEW.kind AND r.reference=NEW.reference AND r.supplier=NEW.supplier AND r.brand=NEW.brand AND r.catalog_item_id IS NOT DISTINCT FROM NEW.catalog_item_id) THEN
  RAISE EXCEPTION 'Invalid cost history predecessor' USING ERRCODE='42501';END IF;
 FOR tier IN SELECT value FROM jsonb_array_elements(NEW.tiers) LOOP
  IF jsonb_typeof(tier)<>'object' OR (tier-ARRAY['quantity','unit_cost'])<>'{}'::jsonb OR jsonb_typeof(tier->'quantity') IS DISTINCT FROM 'number' OR jsonb_typeof(tier->'unit_cost') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid supplier tier' USING ERRCODE='22023';END IF;
  q:=(tier->>'quantity')::numeric;c:=(tier->>'unit_cost')::numeric;
  IF q<=last_quantity OR q<NEW.minimum_quantity OR q>9999999.999 OR q<>round(q,3) OR c<0 OR c>9999999999.9999 OR c<>round(c,4) THEN RAISE EXCEPTION 'Invalid supplier tier bounds/order' USING ERRCODE='22023';END IF;
  last_quantity:=q;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.validate_industrial_cost() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_industrial_cost BEFORE INSERT ON public.industrial_cost_records FOR EACH ROW EXECUTE FUNCTION tercis_private.validate_industrial_cost();

CREATE FUNCTION public.tercis_industrial_unit_cost(p_record uuid,p_quantity numeric) RETURNS numeric LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE r public.industrial_cost_records; result numeric;
BEGIN
 SELECT * INTO r FROM public.industrial_cost_records WHERE id=p_record;
 IF r.id IS NULL OR NOT public.tercis_studio_assurance() OR r.organization_id IS DISTINCT FROM public.tercis_current_organization_id() THEN RAISE EXCEPTION 'Cost record denied' USING ERRCODE='42501';END IF;
 IF p_quantity IS NULL OR p_quantity<r.minimum_quantity OR p_quantity>9999999.999 OR p_quantity<>round(p_quantity,3) THEN RAISE EXCEPTION 'Minimum/invalid purchase quantity' USING ERRCODE='22023';END IF;
 SELECT (t->>'unit_cost')::numeric INTO result FROM jsonb_array_elements(r.tiers) t WHERE (t->>'quantity')::numeric<=p_quantity ORDER BY (t->>'quantity')::numeric DESC LIMIT 1;
 RETURN round(coalesce(result,r.unit_cost)*(1-r.discount/100),4);
END $$;
REVOKE ALL ON FUNCTION public.tercis_industrial_unit_cost(uuid,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_industrial_unit_cost(uuid,numeric) TO authenticated;

ALTER TABLE public.budget_items ADD COLUMN cost_source jsonb, ADD COLUMN unit_sale numeric CHECK(unit_sale>=0 AND unit_sale<=9999999999.9999 AND unit_sale=round(unit_sale,4));
CREATE UNIQUE INDEX one_offer_freight_per_quote ON public.budget_items(budget_id,(cost_source->>'id')) WHERE cost_source->>'kind'='freight';
CREATE FUNCTION tercis_private.stamp_industrial_source() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r public.industrial_cost_records; b public.budgets; k text; expected numeric;
BEGIN
 IF NEW.cost_source IS NULL OR NEW.cost_source='null'::jsonb THEN NEW.cost_source:=NULL;RETURN NEW;END IF;
 IF TG_OP='UPDATE' AND NEW.budget_id=OLD.budget_id AND NEW.cost_source=OLD.cost_source AND NEW.quantity=OLD.quantity AND NEW.unit_cost=OLD.unit_cost AND NEW.unit=OLD.unit AND NEW.reference=OLD.reference THEN RETURN NEW;END IF;
 IF jsonb_typeof(NEW.cost_source)<>'object' OR (NEW.cost_source-ARRAY['kind','id','snapshot'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid cost source' USING ERRCODE='22023';END IF;
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id;
 SELECT * INTO r FROM public.industrial_cost_records WHERE id=(NEW.cost_source->>'id')::uuid;
 k:=NEW.cost_source->>'kind';
 IF r.id IS NULL OR b.id IS NULL OR b.organization_id IS DISTINCT FROM r.organization_id OR r.organization_id IS DISTINCT FROM public.tercis_current_organization_id() OR NOT public.tercis_studio_assurance() OR k IS NULL OR k NOT IN (r.kind,'freight') OR (k='freight' AND r.kind<>'supplier') THEN RAISE EXCEPTION 'Cost source denied' USING ERRCODE='42501';END IF;
 -- An unchanged derived-price refresh is not a new purchase confirmation.
 IF TG_OP='UPDATE' AND NEW.cost_source=OLD.cost_source AND NEW.quantity=OLD.quantity AND NEW.unit_cost=OLD.unit_cost AND NEW.unit=OLD.unit AND NEW.reference=OLD.reference THEN RETURN NEW;END IF;
 IF current_date<r.valid_from OR current_date>r.valid_until THEN RAISE EXCEPTION 'Source price expired; obtain a new confirmed offer/rate' USING ERRCODE='22023';END IF;
 IF k='freight' THEN
  IF NEW.quantity<>1 OR r.freight IS NULL OR r.freight<=0 THEN RAISE EXCEPTION 'Freight is one explicit line per offer' USING ERRCODE='22023';END IF;
  expected:=r.freight;
 ELSE
  expected:=public.tercis_industrial_unit_cost(r.id,NEW.quantity);
  IF NEW.reference IS DISTINCT FROM r.reference OR NEW.unit IS DISTINCT FROM r.unit OR coalesce(NEW.brand,'') IS DISTINCT FROM r.brand THEN RAISE EXCEPTION 'Source component/unit mismatch' USING ERRCODE='22023';END IF;
 END IF;
 IF NEW.unit_cost IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Source cost changed; recalculate before saving' USING ERRCODE='22023';END IF;
 NEW.cost_source:=jsonb_build_object('kind',k,'id',r.id,'snapshot',to_jsonb(r));
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.stamp_industrial_source() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER stamp_industrial_source BEFORE INSERT OR UPDATE ON public.budget_items FOR EACH ROW EXECUTE FUNCTION tercis_private.stamp_industrial_source();

-- Append-only policy revisions provide an auditable basis for approvals.
ALTER TABLE public.budgets ADD COLUMN industrial_review_round uuid;
CREATE FUNCTION tercis_private.industrial_review_round() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.status='pendente_aprovacao' AND OLD.status IS DISTINCT FROM NEW.status THEN NEW.industrial_review_round:=gen_random_uuid();
 ELSIF NEW.industrial_review_round IS DISTINCT FROM OLD.industrial_review_round THEN RAISE EXCEPTION 'Review round is server controlled' USING ERRCODE='42501';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.industrial_review_round() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aaa_industrial_review_round BEFORE INSERT OR UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION tercis_private.industrial_review_round();
CREATE TABLE public.industrial_commercial_rules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL DEFAULT public.tercis_current_organization_id() REFERENCES public.organizations(id),
 revision bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 scope text NOT NULL CHECK(scope IN ('company','category','product','project','authority')),
 scope_key text NOT NULL DEFAULT '' CHECK(length(scope_key)<=200),
 minimum_margin numeric NOT NULL DEFAULT 0 CHECK(minimum_margin BETWEEN 0 AND 99.9999 AND minimum_margin=round(minimum_margin,4)),
 maximum_discount numeric NOT NULL DEFAULT 100 CHECK(maximum_discount BETWEEN 0 AND 100 AND maximum_discount=round(maximum_discount,4)),
 maximum_net numeric CHECK(maximum_net>=0 AND maximum_net<=9999999999999.99 AND maximum_net=round(maximum_net,2)),
 required_stages text[] NOT NULL DEFAULT '{}' CHECK(required_stages <@ ARRAY['commercial','technical','financial']::text[]),
 enabled boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((scope='company' AND scope_key='') OR (scope<>'company' AND length(btrim(scope_key))>0))
);
CREATE INDEX industrial_rules_current ON public.industrial_commercial_rules(organization_id,scope,scope_key,revision DESC);
ALTER TABLE public.industrial_commercial_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.industrial_commercial_rules FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.industrial_commercial_rules TO authenticated;
GRANT USAGE ON SEQUENCE public.industrial_commercial_rules_revision_seq TO authenticated;
CREATE POLICY industrial_rules_read ON public.industrial_commercial_rules FOR SELECT TO authenticated USING(public.tercis_studio_assurance() AND organization_id=public.tercis_current_organization_id());
CREATE POLICY industrial_rules_create ON public.industrial_commercial_rules FOR INSERT TO authenticated WITH CHECK(public.tercis_verified_aal2() AND public.tercis_is_org_admin() AND organization_id=public.tercis_current_organization_id() AND created_by=(SELECT auth.uid()));

CREATE FUNCTION tercis_private.validate_industrial_rule() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.organization_id IS DISTINCT FROM public.tercis_current_organization_id() OR NOT public.tercis_is_org_admin() OR NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'Rule write denied' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.organizations WHERE id=NEW.organization_id FOR UPDATE;
 IF cardinality(NEW.required_stages)>3 OR array_position(NEW.required_stages,NULL) IS NOT NULL THEN RAISE EXCEPTION 'Invalid review stages' USING ERRCODE='22023';END IF;
 IF NEW.scope='project' AND NOT EXISTS(SELECT 1 FROM public.budgets b WHERE b.id::text=NEW.scope_key AND b.organization_id=NEW.organization_id) OR NEW.scope='authority' AND NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id::text=NEW.scope_key AND p.organization_id=NEW.organization_id AND p.active AND (p.role IN ('admin','company_admin') OR p.role='collaborator' AND p.collaborator_type='internal')) THEN RAISE EXCEPTION 'Invalid rule target' USING ERRCODE='42501';END IF;
 NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.validate_industrial_rule() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_industrial_rule BEFORE INSERT ON public.industrial_commercial_rules FOR EACH ROW EXECUTE FUNCTION tercis_private.validate_industrial_rule();

CREATE TABLE public.industrial_quote_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 budget_id uuid NOT NULL REFERENCES public.budgets(id),
 budget_version integer NOT NULL CHECK(budget_version>0),
 content_hash text NOT NULL,
 stage text NOT NULL CHECK(stage IN ('commercial','technical','financial')),
 decision text NOT NULL CHECK(decision IN ('approve','reject')),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 2000),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(budget_id,content_hash,stage,actor_id)
);
ALTER TABLE public.industrial_quote_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.industrial_quote_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.industrial_quote_reviews TO authenticated;
CREATE POLICY industrial_reviews_read ON public.industrial_quote_reviews FOR SELECT TO authenticated USING(public.tercis_studio_assurance() AND organization_id=public.tercis_current_organization_id() AND EXISTS(SELECT 1 FROM public.budgets b WHERE b.id=budget_id));

CREATE FUNCTION tercis_private.industrial_hash(p_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT encode(sha256(convert_to(jsonb_build_object(
  'header',jsonb_build_array(b.id,b.ref,b.name,b.company_id,b.assigned_to,b.sector,b.date,b.valid_until,b.commercial_document,b.commercial_config,b.panels,b.notes,b.include_tax,b.tax_rate,b.industrial_review_round),
  'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id) FROM public.budget_items i WHERE i.budget_id=b.id),'[]'::jsonb),
  'studio',(SELECT data FROM public.quote_studio_documents WHERE budget_id=b.id),
  'rules',(SELECT jsonb_agg(to_jsonb(r) ORDER BY r.scope,r.scope_key) FROM (SELECT DISTINCT ON(scope,scope_key) * FROM public.industrial_commercial_rules WHERE organization_id=b.organization_id ORDER BY scope,scope_key,revision DESC) r)
 )::text,'UTF8')),'hex') FROM public.budgets b WHERE b.id=p_id;
$$;
REVOKE ALL ON FUNCTION tercis_private.industrial_hash(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION tercis_private.industrial_financials(p_budget_id uuid,p_config jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; result jsonb;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=p_budget_id;
 SELECT jsonb_build_object('costs',coalesce(sum(round(i.unit_cost*i.quantity,2)),0),'net',coalesce(sum(round(i.commercial_price*i.quantity,2)),0),
 'indirect_costs',coalesce(sum(round(i.unit_cost*i.quantity,2)) FILTER(WHERE g->>'kind'='overheads'),0)) INTO result
 FROM public.budget_items i LEFT JOIN public.quote_studio_documents s ON s.budget_id=i.budget_id
 LEFT JOIN LATERAL (SELECT value AS g FROM jsonb_array_elements(s.data->'groups') WHERE value->>'id'=s.data->'assignments'->>i.id::text) classified ON true
 WHERE i.budget_id=b.id AND coalesce((public.tercis_commercial_line(coalesce(p_config,b.commercial_config),i.id)->>'included')::boolean,true);
 RETURN result||jsonb_build_object('direct_costs',(result->>'costs')::numeric-(result->>'indirect_costs')::numeric,'profit',(result->>'net')::numeric-(result->>'costs')::numeric,
 'margin',CASE WHEN (result->>'net')::numeric=0 THEN NULL ELSE round(((result->>'net')::numeric-(result->>'costs')::numeric)/(result->>'net')::numeric*100,4) END,
 'vat',CASE WHEN b.include_tax THEN round((result->>'net')::numeric*b.tax_rate/100,2) ELSE 0 END,
 'gross',(result->>'net')::numeric+CASE WHEN b.include_tax THEN round((result->>'net')::numeric*b.tax_rate/100,2) ELSE 0 END);
END $$;
REVOKE ALL ON FUNCTION tercis_private.industrial_financials(uuid,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.tercis_industrial_financials(p_budget_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.budgets; result jsonb;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=p_budget_id;
 IF b.id IS NULL OR NOT public.tercis_studio_assurance() OR b.organization_id IS DISTINCT FROM public.tercis_current_organization_id() OR NOT (public.tercis_is_org_admin() OR EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.active AND 'view_reports'=ANY(p.permissions))) THEN RAISE EXCEPTION 'Financial access denied' USING ERRCODE='42501';END IF;
 SELECT jsonb_build_object('costs',coalesce(sum(round(i.unit_cost*i.quantity,2)),0),'net',coalesce(sum(round(i.commercial_price*i.quantity,2)),0),
 'indirect_costs',coalesce(sum(round(i.unit_cost*i.quantity,2)) FILTER(WHERE g->>'kind'='overheads'),0)) INTO result
 FROM public.budget_items i LEFT JOIN public.quote_studio_documents s ON s.budget_id=i.budget_id
 LEFT JOIN LATERAL (SELECT value AS g FROM jsonb_array_elements(s.data->'groups') WHERE value->>'id'=s.data->'assignments'->>i.id::text) classified ON true
 WHERE i.budget_id=b.id AND i.commercial_included;
 RETURN result||jsonb_build_object('direct_costs',(result->>'costs')::numeric-(result->>'indirect_costs')::numeric,'profit',(result->>'net')::numeric-(result->>'costs')::numeric,
 'margin',CASE WHEN (result->>'net')::numeric=0 THEN NULL ELSE round(((result->>'net')::numeric-(result->>'costs')::numeric)/(result->>'net')::numeric*100,4) END,
 'vat',CASE WHEN b.include_tax THEN round((result->>'net')::numeric*b.tax_rate/100,2) ELSE 0 END,
 'gross',(result->>'net')::numeric+CASE WHEN b.include_tax THEN round((result->>'net')::numeric*b.tax_rate/100,2) ELSE 0 END);
END $$;
REVOKE ALL ON FUNCTION public.tercis_industrial_financials(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_industrial_financials(uuid) TO authenticated;

CREATE FUNCTION public.tercis_review_industrial_quote(p_budget_id uuid,p_expected_version integer,p_stage text,p_decision text,p_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; authority public.industrial_commercial_rules; total numeric; review_id uuid;
BEGIN
 IF NOT public.tercis_is_internal_staff() OR NOT public.tercis_verified_aal2() THEN RAISE EXCEPTION 'Review requires internal MFA' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM public.budgets WHERE id=p_budget_id FOR UPDATE;
 IF b.id IS NULL OR b.organization_id IS DISTINCT FROM public.tercis_current_organization_id() OR b.archived_at IS NOT NULL OR b.status NOT IN ('pendente_aprovacao','em_analise_tecnica') THEN RAISE EXCEPTION 'Review access/state denied' USING ERRCODE='42501';END IF;
 IF b.version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'Quotation changed before review' USING ERRCODE='40001';END IF;
 PERFORM 1 FROM public.organizations WHERE id=b.organization_id FOR SHARE;
 SELECT * INTO authority FROM public.industrial_commercial_rules WHERE organization_id=b.organization_id AND scope='authority' AND scope_key=auth.uid()::text ORDER BY revision DESC LIMIT 1;
 total:=(tercis_private.industrial_financials(b.id)->>'net')::numeric;
 IF authority.id IS NOT NULL THEN
  IF NOT authority.enabled OR NOT p_stage=ANY(authority.required_stages) OR authority.maximum_net IS NOT NULL AND total>authority.maximum_net THEN RAISE EXCEPTION 'Reviewer authority limit exceeded' USING ERRCODE='42501';END IF;
 ELSIF NOT public.tercis_is_org_admin() THEN RAISE EXCEPTION 'Reviewer not authorized' USING ERRCODE='42501';END IF;
 IF p_stage NOT IN ('commercial','technical','financial') OR p_decision NOT IN ('approve','reject') OR p_stage IS NULL OR p_decision IS NULL OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Invalid review' USING ERRCODE='22023';END IF;
 INSERT INTO public.industrial_quote_reviews(organization_id,budget_id,budget_version,content_hash,stage,decision,reason,actor_id)
 VALUES(b.organization_id,b.id,b.version,tercis_private.industrial_hash(b.id),p_stage,p_decision,btrim(p_reason),auth.uid()) ON CONFLICT(budget_id,content_hash,stage,actor_id) DO NOTHING RETURNING id INTO review_id;
 IF review_id IS NULL THEN SELECT r.id INTO review_id FROM public.industrial_quote_reviews r WHERE r.budget_id=b.id AND r.content_hash=tercis_private.industrial_hash(b.id) AND r.stage=p_stage AND r.actor_id=auth.uid() AND r.decision=p_decision AND r.reason=btrim(p_reason);IF review_id IS NULL THEN RAISE EXCEPTION 'A different immutable decision is already recorded for this review round' USING ERRCODE='42501';END IF;END IF;
 RETURN review_id;
END $$;
REVOKE ALL ON FUNCTION public.tercis_review_industrial_quote(uuid,integer,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_review_industrial_quote(uuid,integer,text,text,text) TO authenticated;

CREATE FUNCTION tercis_private.check_industrial_policy(p_budget public.budgets,p_config jsonb) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.industrial_commercial_rules; f jsonb; hash text; required_stage text; i public.budget_items; applicable boolean; matches boolean; line_margin numeric; effective_discount numeric;
BEGIN
 f:=tercis_private.industrial_financials(p_budget.id,p_config);hash:=tercis_private.industrial_hash(p_budget.id);
 FOR r IN SELECT * FROM (SELECT DISTINCT ON(scope,scope_key) * FROM public.industrial_commercial_rules WHERE organization_id=p_budget.organization_id ORDER BY scope,scope_key,revision DESC) latest WHERE enabled AND scope<>'authority' LOOP
  applicable:=r.scope='company' OR r.scope='project' AND r.scope_key=p_budget.id::text;
  FOR i IN SELECT * FROM public.budget_items WHERE budget_id=p_budget.id AND coalesce((public.tercis_commercial_line(p_config,id)->>'included')::boolean,true) LOOP
   matches:=r.scope='company' OR r.scope='project' AND r.scope_key=p_budget.id::text OR r.scope='product' AND (r.scope_key=i.reference OR r.scope_key=coalesce(i.brand,'')||'|'||i.reference) OR r.scope='category' AND r.scope_key=i.category;
   IF matches THEN
    applicable:=true;
    line_margin:=CASE WHEN round(i.commercial_price*i.quantity,2)>0 THEN (round(i.commercial_price*i.quantity,2)-round(i.unit_cost*i.quantity,2))/round(i.commercial_price*i.quantity,2)*100 WHEN round(i.unit_cost*i.quantity,2)>0 THEN -100 ELSE 0 END;
    effective_discount:=100-(100-i.discount)*(100-i.global_discount)/100;
    IF effective_discount>r.maximum_discount OR r.scope IN ('product','category') AND line_margin<r.minimum_margin THEN RAISE EXCEPTION 'Industrial margin/discount policy violated (%)',r.scope USING ERRCODE='42501';END IF;
   END IF;
  END LOOP;
  IF NOT applicable THEN CONTINUE;END IF;
  IF r.scope IN ('company','project') AND (coalesce((f->>'margin')::numeric,CASE WHEN (f->>'costs')::numeric>0 THEN -100 ELSE 0 END)<r.minimum_margin) THEN RAISE EXCEPTION 'Industrial quote authorization/margin limit exceeded' USING ERRCODE='42501';END IF;
  FOREACH required_stage IN ARRAY (r.required_stages||CASE WHEN r.maximum_net IS NOT NULL AND (f->>'net')::numeric>r.maximum_net THEN ARRAY['financial']::text[] ELSE '{}'::text[] END) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.industrial_quote_reviews v JOIN public.profiles reviewer ON reviewer.id=v.actor_id AND reviewer.active AND reviewer.organization_id=p_budget.organization_id AND (reviewer.role IN ('admin','company_admin') OR reviewer.role='collaborator' AND reviewer.collaborator_type='internal') LEFT JOIN LATERAL (SELECT * FROM public.industrial_commercial_rules limits WHERE limits.organization_id=p_budget.organization_id AND limits.scope='authority' AND limits.scope_key=v.actor_id::text ORDER BY limits.revision DESC LIMIT 1) authority ON true WHERE v.budget_id=p_budget.id AND v.content_hash=hash AND v.stage=required_stage AND v.decision='approve' AND (authority.id IS NULL AND reviewer.role IN ('admin','company_admin') OR authority.id IS NOT NULL AND authority.enabled AND required_stage=ANY(authority.required_stages) AND (authority.maximum_net IS NULL OR (f->>'net')::numeric<=authority.maximum_net))) OR EXISTS(SELECT 1 FROM public.industrial_quote_reviews v WHERE v.budget_id=p_budget.id AND v.content_hash=hash AND v.stage=required_stage AND v.decision='reject') THEN RAISE EXCEPTION 'Industrial review required: %',required_stage USING ERRCODE='42501';END IF;
  END LOOP;
 END LOOP;
 RETURN;
END $$;
REVOKE ALL ON FUNCTION tercis_private.check_industrial_policy(public.budgets,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION tercis_private.guard_industrial_approval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('pendente_aprovacao','aprovado','enviado') AND EXISTS(SELECT 1 FROM public.budget_items i JOIN public.industrial_cost_records r ON r.id=(i.cost_source->>'id')::uuid WHERE i.budget_id=OLD.id AND (r.valid_until<current_date OR r.valid_from>current_date)) THEN RAISE EXCEPTION 'Source price expired; obtain a confirmed current offer/rate' USING ERRCODE='22023';END IF;
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('aprovado','enviado','aceite') THEN
  PERFORM 1 FROM public.organizations WHERE organizations.id=OLD.organization_id FOR SHARE;
  PERFORM tercis_private.check_industrial_policy(OLD,NEW.commercial_config);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.guard_industrial_approval() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER industrial_approval_guard BEFORE UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION tercis_private.guard_industrial_approval();

-- Shared company/project templates; private remains the backwards-compatible default.
ALTER TABLE public.quote_document_templates ADD COLUMN scope text NOT NULL DEFAULT 'personal' CHECK(scope IN ('personal','company')),
 ADD COLUMN project_type text NOT NULL DEFAULT '' CHECK(length(project_type)<=120);
DROP POLICY document_templates_read ON public.quote_document_templates;
CREATE POLICY document_templates_read ON public.quote_document_templates FOR SELECT TO authenticated USING(public.tercis_studio_assurance() AND organization_id=public.tercis_current_organization_id() AND (scope='company' OR owner_id=(SELECT auth.uid())));
DROP POLICY document_templates_insert ON public.quote_document_templates;
CREATE POLICY document_templates_insert ON public.quote_document_templates FOR INSERT TO authenticated WITH CHECK(public.tercis_studio_assurance() AND organization_id=public.tercis_current_organization_id() AND owner_id=(SELECT auth.uid()) AND (scope='personal' OR public.tercis_is_org_admin()));
DROP POLICY document_templates_delete ON public.quote_document_templates;
CREATE POLICY document_templates_delete ON public.quote_document_templates FOR DELETE TO authenticated USING(public.tercis_studio_assurance() AND organization_id=public.tercis_current_organization_id() AND (scope='personal' AND owner_id=(SELECT auth.uid()) OR scope='company' AND public.tercis_is_org_admin()));


-- Numeric JSON transport must not lose four-place unit prices or cents when
-- decoded as JavaScript numbers. Fail atomically instead of showing a new total.
CREATE FUNCTION tercis_private.json_money_exact(n numeric) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT n IS NOT NULL AND n::text NOT IN ('NaN','Infinity','-Infinity') AND (to_jsonb(n::double precision)#>>'{}')::numeric=n;
$$;
REVOKE ALL ON FUNCTION tercis_private.json_money_exact(numeric) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION tercis_private.guard_industrial_item_precision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n numeric;
BEGIN
 -- Existing finite/scale CHECK constraints retain their own error contract.
 IF NEW.unit_cost::text IN ('NaN','Infinity','-Infinity') OR NEW.quantity::text IN ('NaN','Infinity','-Infinity') OR NEW.margin::text IN ('NaN','Infinity','-Infinity') OR NEW.discount::text IN ('NaN','Infinity','-Infinity') THEN RETURN NEW;END IF;
 FOREACH n IN ARRAY ARRAY[coalesce(NEW.unit_sale,NEW.unit_cost),round(coalesce(NEW.unit_sale,NEW.unit_cost)*(1+NEW.margin/100),4),NEW.commercial_price,round(NEW.commercial_price*NEW.quantity,2),round(NEW.unit_cost*NEW.quantity,2)] LOOP
  IF NOT tercis_private.json_money_exact(n) THEN RAISE EXCEPTION 'Calculated price cannot be represented without monetary precision loss' USING ERRCODE='22023';END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION tercis_private.guard_industrial_item_precision() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zz_guard_industrial_item_precision BEFORE INSERT OR UPDATE ON public.budget_items FOR EACH ROW EXECUTE FUNCTION tercis_private.guard_industrial_item_precision();
CREATE FUNCTION tercis_private.check_industrial_totals(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; cost numeric; net numeric; gross numeric;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=p_id FOR UPDATE;
 IF b.id IS NULL THEN RETURN;END IF;
 SELECT coalesce(sum(round(i.unit_cost*i.quantity,2)),0),coalesce(sum(round(i.commercial_price*i.quantity,2)),0) INTO cost,net FROM public.budget_items i WHERE budget_id=b.id AND commercial_included;
 gross:=net+CASE WHEN b.include_tax THEN round(net*b.tax_rate/100,2) ELSE 0 END;
 IF NOT tercis_private.json_money_exact(cost) OR NOT tercis_private.json_money_exact(net) OR NOT tercis_private.json_money_exact(gross) OR NOT tercis_private.json_money_exact(net-cost) THEN RAISE EXCEPTION 'Quotation aggregate cannot be represented without monetary precision loss' USING ERRCODE='22023';END IF;
END $$;
REVOKE ALL ON FUNCTION tercis_private.check_industrial_totals(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION tercis_private.guard_industrial_totals() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ids uuid[]; q uuid;
BEGIN
 IF TG_TABLE_NAME='budgets' THEN PERFORM tercis_private.check_industrial_totals(NEW.id);RETURN NEW;END IF;
 IF TG_OP='INSERT' THEN SELECT array_agg(DISTINCT budget_id) INTO ids FROM new_industrial_items;
 ELSIF TG_OP='DELETE' THEN SELECT array_agg(DISTINCT budget_id) INTO ids FROM old_industrial_items;
 ELSE SELECT array_agg(DISTINCT budget_id) INTO ids FROM (SELECT budget_id FROM new_industrial_items UNION SELECT budget_id FROM old_industrial_items) changed;END IF;
 FOREACH q IN ARRAY coalesce(ids,'{}'::uuid[]) LOOP PERFORM tercis_private.check_industrial_totals(q);END LOOP;RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION tercis_private.guard_industrial_totals() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER industrial_totals_insert AFTER INSERT ON public.budget_items REFERENCING NEW TABLE AS new_industrial_items FOR EACH STATEMENT EXECUTE FUNCTION tercis_private.guard_industrial_totals();
CREATE TRIGGER industrial_totals_update AFTER UPDATE ON public.budget_items REFERENCING OLD TABLE AS old_industrial_items NEW TABLE AS new_industrial_items FOR EACH STATEMENT EXECUTE FUNCTION tercis_private.guard_industrial_totals();
CREATE TRIGGER industrial_totals_delete AFTER DELETE ON public.budget_items REFERENCING OLD TABLE AS old_industrial_items FOR EACH STATEMENT EXECUTE FUNCTION tercis_private.guard_industrial_totals();
CREATE TRIGGER industrial_tax_precision AFTER UPDATE OF include_tax,tax_rate ON public.budgets FOR EACH ROW EXECUTE FUNCTION tercis_private.guard_industrial_totals();

CREATE FUNCTION public.tercis_sale_for_margin(p_cost numeric,p_margin numeric) RETURNS numeric LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_cost IS NULL OR p_margin IS NULL OR p_cost::text IN ('NaN','Infinity','-Infinity') OR p_margin::text IN ('NaN','Infinity','-Infinity') OR p_cost<0 OR p_margin<0 OR p_margin>=100 THEN RAISE EXCEPTION 'Invalid target margin' USING ERRCODE='22023';END IF;
 IF p_cost=0 THEN RETURN 0.01;END IF;
 RETURN ceil(p_cost/(1-p_margin/100)*100)/100;
END $$;
REVOKE ALL ON FUNCTION public.tercis_sale_for_margin(numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_sale_for_margin(numeric,numeric) TO authenticated;

CREATE FUNCTION tercis_private.customer_choices(c jsonb,selections jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE k text; v jsonb; a jsonb; result jsonb=c; alternatives jsonb='[]';
BEGIN
 IF selections IS NULL OR jsonb_typeof(selections)<>'object' OR (SELECT count(*) FROM jsonb_each(selections))>50 THEN RAISE EXCEPTION 'Invalid customer choices' USING ERRCODE='22023';END IF;
 FOR k,v IN SELECT * FROM jsonb_each(selections) LOOP
  SELECT value INTO a FROM jsonb_array_elements(c->'alternatives') WHERE value->>'id'=k;
  IF a IS NULL OR coalesce((a->>'client_selectable')::boolean,false) IS NOT TRUE OR jsonb_typeof(v)<>'string' OR NOT (a->'choices')?(v#>>'{}') THEN RAISE EXCEPTION 'Customer alternative not authorized' USING ERRCODE='42501';END IF;
 END LOOP;
 IF c IS NULL THEN RETURN NULL;END IF;
 FOR a IN SELECT value FROM jsonb_array_elements(c->'alternatives') LOOP
  alternatives:=alternatives||jsonb_build_array(CASE WHEN selections?(a->>'id') THEN jsonb_set(a,'{selected}',selections->(a->>'id')) ELSE a END);
 END LOOP;
 RETURN jsonb_set(result,'{alternatives}',alternatives);
END $$;
REVOKE ALL ON FUNCTION tercis_private.customer_choices(jsonb,jsonb) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.tercis_guard_commercial_config() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE choices jsonb; expected jsonb;
BEGIN
 IF TG_OP='UPDATE' AND NEW.commercial_config IS DISTINCT FROM OLD.commercial_config AND (OLD.status<>'rascunho' OR OLD.archived_at IS NOT NULL) THEN
  IF OLD.status<>'enviado' OR NEW.status<>'aceite' OR OLD.archived_at IS NOT NULL OR public.tercis_current_client_company() IS DISTINCT FROM OLD.company_id OR OLD.organization_id IS DISTINCT FROM public.tercis_current_organization_id() THEN RAISE EXCEPTION 'Commercial configuration is locked' USING ERRCODE='42501';END IF;
  SELECT coalesce(jsonb_object_agg(a->>'id',a->'selected'),'{}') INTO choices FROM jsonb_array_elements(NEW.commercial_config->'alternatives') a WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(OLD.commercial_config->'alternatives') previous WHERE previous->>'id'=a->>'id' AND previous->'selected' IS DISTINCT FROM a->'selected');
  expected:=tercis_private.customer_choices(OLD.commercial_config,choices);
  IF NEW.commercial_config IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Customer changed protected commercial fields' USING ERRCODE='42501';END IF;
 END IF;
 IF TG_OP='UPDATE' AND NEW.commercial_config IS DISTINCT FROM OLD.commercial_config AND NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Commercial configuration version conflict' USING ERRCODE='40001';END IF;
 PERFORM public.tercis_validate_commercial(NEW.commercial_config);RETURN NEW;
END $$;

CREATE FUNCTION tercis_private.customer_quote(p_id uuid,p_version integer) RETURNS public.budgets LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; published integer;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=p_id;
 IF b.id IS NULL OR b.organization_id IS DISTINCT FROM public.tercis_current_organization_id() OR b.company_id IS DISTINCT FROM public.tercis_current_client_company() THEN RAISE EXCEPTION 'Customer quotation unavailable' USING ERRCODE='42501';END IF;
 SELECT max(version) INTO published FROM public.budget_versions WHERE budget_id=b.id AND snapshot->>'snapshot_kind'='sent_quote';
 IF b.version IS DISTINCT FROM p_version OR published IS DISTINCT FROM b.version THEN RAISE EXCEPTION 'Customer quotation version changed' USING ERRCODE='40001';END IF;
 RETURN b;
END $$;
REVOKE ALL ON FUNCTION tercis_private.customer_quote(uuid,integer) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.tercis_client_configuration_options(p_budget_id uuid,p_expected_version integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; options jsonb;
BEGIN
 b:=tercis_private.customer_quote(p_budget_id,p_expected_version);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a->>'id','name',a->>'name','selected',a->>'selected','choices',(SELECT jsonb_agg(jsonb_build_object('id',s->>'id','name',s->>'name')) FROM jsonb_array_elements(b.commercial_config->'sections') s WHERE (a->'choices')?(s->>'id')))),'[]') INTO options FROM jsonb_array_elements(b.commercial_config->'alternatives') a WHERE coalesce((a->>'client_selectable')::boolean,false);
 RETURN jsonb_build_object('version',b.version,'options',options);
END $$;
REVOKE ALL ON FUNCTION public.tercis_client_configuration_options(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_client_configuration_options(uuid,integer) TO authenticated;

CREATE FUNCTION public.tercis_client_configuration_preview(p_budget_id uuid,p_expected_version integer,p_selections jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; c jsonb; projected jsonb; result jsonb;
BEGIN
 b:=tercis_private.customer_quote(p_budget_id,p_expected_version);c:=tercis_private.customer_choices(b.commercial_config,p_selections);
 PERFORM tercis_private.check_industrial_policy(b,c);
 -- Start with the existing explicit public projection, then replace only
 -- inclusion/path flags using the authorized configuration. No private item
 -- record, cost source or margin enters this projection.
 result:=public.tercis_client_quote(b.id);
 SELECT coalesce(jsonb_agg(i||jsonb_build_object('commercial_included',(p->>'included')::boolean,'commercial_section',p->>'section','commercial_path',coalesce(p->'path','[]'::jsonb),'commercial_kind',p->>'kind') ORDER BY (i->>'sort_order')::integer),'[]') INTO projected FROM jsonb_array_elements(result->'items') i CROSS JOIN LATERAL public.tercis_commercial_line(c,(i->>'id')::uuid) p;
 RETURN jsonb_set(result,'{items}',projected);
END $$;
REVOKE ALL ON FUNCTION public.tercis_client_configuration_preview(uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_client_configuration_preview(uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION public.tercis_accept_client_configuration(p_budget_id uuid,p_expected_version integer,p_selections jsonb) RETURNS TABLE(id uuid,version integer,status text) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.budgets; c jsonb; next_version integer;
BEGIN
 -- Same row lock as normal saves/transitions. A repeated click or competing
 -- acceptance cannot accept a second configuration with the old version.
 PERFORM 1 FROM public.budgets WHERE budgets.id=p_budget_id FOR UPDATE;
 b:=tercis_private.customer_quote(p_budget_id,p_expected_version);
 c:=tercis_private.customer_choices(b.commercial_config,p_selections);
 UPDATE public.budgets SET commercial_config=c,status='aceite',version=budgets.version+1,accepted_at=now() WHERE budgets.id=b.id RETURNING budgets.version INTO next_version;
 RETURN QUERY SELECT b.id,next_version,'aceite'::text;
END $$;
REVOKE ALL ON FUNCTION public.tercis_accept_client_configuration(uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_accept_client_configuration(uuid,integer,jsonb) TO authenticated;

-- Extend the current canonical transaction and strict group validator.
CREATE OR REPLACE FUNCTION public.save_budget_atomic(p_budget jsonb, p_items jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
  v_existing boolean;
  v_item jsonb;
  v_count int := 0;
  v_role text;
  v_expected_version integer;
  v_current_version integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'É necessária autenticação.' USING ERRCODE = '28000';
  END IF;

  SELECT role INTO v_role FROM public.profiles
  WHERE id = v_uid AND active IS TRUE;

  IF v_role IS NULL OR v_role NOT IN ('admin', 'company_admin', 'collaborator') THEN
    RAISE EXCEPTION 'Sem permissão para guardar orçamentos.' USING ERRCODE = '42501';
  END IF;

  IF p_budget IS NULL OR jsonb_typeof(p_budget) <> 'object'
     OR p_items IS NULL OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) > 5000 THEN
    RAISE EXCEPTION 'Orçamento ou lista de itens inválidos.' USING ERRCODE = '22023';
  END IF;

  IF nullif(trim(p_budget ->> 'name'), '') IS NULL THEN
    RAISE EXCEPTION 'A designação do orçamento é obrigatória.' USING ERRCODE = '22023';
  END IF;

  PERFORM public.tercis_validate_quote_numeric_input(p_budget,p_items);

  PERFORM public.tercis_validate_commercial(p_budget->'commercial_config');
  IF p_budget?'commercial_config' AND EXISTS(SELECT 1 FROM jsonb_object_keys(coalesce(p_budget->'commercial_config'->'assignments','{}')||coalesce(p_budget->'commercial_config'->'optionals','{}')) k WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) i WHERE i->>'id'=k)) THEN RAISE EXCEPTION 'Commercial assignment does not belong to this version' USING ERRCODE='22023';END IF;
  v_id := (p_budget ->> 'id')::uuid;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Identificador do orçamento em falta.' USING ERRCODE = '22023';
  END IF;

  v_expected_version := coalesce((p_budget ->> 'version')::integer, 1);
  IF v_expected_version < 1 THEN
    RAISE EXCEPTION 'Versão do orçamento inválida.' USING ERRCODE = '22023';
  END IF;

  -- Only rows visible under RLS can be updated. Explicit lock prevents
  -- concurrent saves from interleaving modifications on the same budget.
  SELECT true, version INTO v_existing, v_current_version
  FROM public.budgets
  WHERE id = v_id
  FOR UPDATE;

  IF coalesce(v_existing, false) THEN
    IF v_expected_version <> v_current_version THEN
      RAISE EXCEPTION 'Este orçamento foi alterado noutra sessão. Reabra-o antes de guardar.' USING ERRCODE = '40001';
    END IF;
    IF NOT p_budget?'commercial_config' AND EXISTS(SELECT 1 FROM public.budgets WHERE id=v_id AND commercial_config IS NOT NULL) THEN RAISE EXCEPTION 'This quotation requires a composition-aware editor' USING ERRCODE='22023';END IF;
    UPDATE public.budgets SET
      commercial_config=p_budget->'commercial_config',
      ref = p_budget ->> 'ref',
      name = trim(p_budget ->> 'name'),
      company_id = nullif(p_budget ->> 'company_id','')::uuid,
      assigned_to = nullif(p_budget ->> 'assigned_to','')::uuid,
      status = coalesce(p_budget ->> 'status','rascunho'),
      sector = coalesce(p_budget ->> 'sector',''),
      date = (p_budget ->> 'date')::date,
      valid_until = (p_budget ->> 'valid_until')::date,
      notes = coalesce(p_budget ->> 'notes',''),
      commercial_document = CASE WHEN p_budget ? 'commercial_document' THEN p_budget->'commercial_document' ELSE commercial_document END,
      client_contact = coalesce(p_budget ->> 'client_contact',''),
      client_email = coalesce(p_budget ->> 'client_email',''),
      include_tax = coalesce((p_budget ->> 'include_tax')::boolean,false),
      tax_rate = coalesce((p_budget ->> 'tax_rate')::numeric,23),
      updated_at = now(),
      version = version + 1
    WHERE id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Não foi possível atualizar o orçamento.' USING ERRCODE = '42501';
    END IF;
  ELSE
    INSERT INTO public.budgets (
      id,ref,name,company_id,assigned_to,status,sector,date,valid_until,
      commercial_config,commercial_document,notes,client_contact,client_email,include_tax,tax_rate,created_by
    ) VALUES (
      v_id,p_budget ->> 'ref',trim(p_budget ->> 'name'),
      nullif(p_budget ->> 'company_id','')::uuid,
      nullif(p_budget ->> 'assigned_to','')::uuid,
      coalesce(p_budget ->> 'status','rascunho'),
      coalesce(p_budget ->> 'sector',''),
      (p_budget ->> 'date')::date,
      (p_budget ->> 'valid_until')::date,
      p_budget->'commercial_config',coalesce(p_budget->'commercial_document','{}'::jsonb),
      coalesce(p_budget ->> 'notes',''),
      coalesce(p_budget ->> 'client_contact',''),
      coalesce(p_budget ->> 'client_email',''),
      coalesce((p_budget ->> 'include_tax')::boolean,false),
      coalesce((p_budget ->> 'tax_rate')::numeric,23),v_uid
    );
  END IF;

  DELETE FROM public.budget_items WHERE budget_id = v_id;

  -- Numeric input was fully preflighted before mutation. One INSERT avoids
  -- starting an executor once per row; row RLS and triggers still apply.
    INSERT INTO public.budget_items (
      id,budget_id,code,description,reference,brand,category,sector,
      unit,quantity,unit_cost,margin,discount,notes,cost_source,unit_sale,sort_order
    ) SELECT
      CASE WHEN (line.item ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (line.item ->> 'id')::uuid ELSE gen_random_uuid() END,
      v_id,coalesce(line.item ->> 'code',''),coalesce(line.item ->> 'description',''),
      coalesce(line.item ->> 'reference',''),coalesce(line.item ->> 'brand',''),
      coalesce(line.item ->> 'category',''),coalesce(line.item ->> 'sector',''),
      coalesce(line.item ->> 'unit','un'),
      (line.item ->> 'quantity')::numeric,
      coalesce((line.item ->> 'unit_cost')::numeric,0),
      coalesce((line.item ->> 'margin')::numeric,0),
      coalesce((line.item ->> 'discount')::numeric,0),
      coalesce(line.item ->> 'notes',''),nullif(line.item->'cost_source','null'::jsonb),(line.item->>'unit_sale')::numeric,(line.position-1)::integer
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS line(item,position);


  RETURN v_id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.tercis_validate_studio()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE b public.budgets; g jsonb; k text; v jsonb; a jsonb; key text;
 seen uuid[]='{}'; owned uuid[]='{}'; gids uuid[]; zones uuid[]; attachments uuid[];
 gid uuid; pid uuid; zid uuid; aid uuid;
BEGIN
 SELECT * INTO b FROM public.budgets WHERE id=NEW.budget_id FOR UPDATE;
 IF b.id IS NULL OR NOT public.tercis_is_internal_staff() OR b.organization_id<>public.tercis_current_organization_id() OR b.organization_id<>NEW.organization_id OR b.status<>'rascunho' OR b.archived_at IS NOT NULL OR b.version<>NEW.version OR NOT (public.tercis_is_org_admin() OR b.created_by=auth.uid() OR b.assigned_to=auth.uid()) THEN RAISE EXCEPTION 'Workspace write denied' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND (NEW.budget_id<>OLD.budget_id OR NEW.organization_id<>OLD.organization_id OR NEW.version<=OLD.version) THEN RAISE EXCEPTION 'Workspace version conflict' USING ERRCODE='40001'; END IF;
 IF octet_length(NEW.data::text)>1000000 OR jsonb_typeof(NEW.data)<>'object' OR NEW.data->'schema' IS DISTINCT FROM '1'::jsonb OR jsonb_typeof(NEW.data->'groups') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.data->'groups')>100 OR jsonb_typeof(NEW.data->'assignments') IS DISTINCT FROM 'object' OR jsonb_typeof(NEW.data->'panel_specs') IS DISTINCT FROM 'object' OR (NEW.data-ARRAY['schema','groups','assignments','panel_specs'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid studio data'; END IF;
 FOR g IN SELECT value FROM jsonb_array_elements(NEW.data->'groups') LOOP
  gid:=(g->>'id')::uuid;
  IF gid IS NULL OR gid=ANY(seen) OR jsonb_typeof(g->'name') IS DISTINCT FROM 'string' OR length(btrim(g->>'name')) NOT BETWEEN 1 AND 120 OR coalesce(g->>'kind','') NOT IN ('materials','labour','engineering','installation','testing','programming','assembly','transport','travel','consumables','overheads','services','unclassified') OR (g-ARRAY['id','name','kind'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid group'; END IF;
  seen:=array_append(seen,gid);
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(NEW.data->'assignments') LOOP
  IF jsonb_typeof(v)<>'string' OR NOT (v#>>'{}')::uuid=ANY(seen) OR NOT EXISTS(SELECT 1 FROM public.budget_items i WHERE i.id=k::uuid AND i.budget_id=b.id) THEN RAISE EXCEPTION 'Group item does not belong to this version'; END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(NEW.data->'panel_specs') LOOP
  pid:=k::uuid;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(b.panels) p WHERE (p->>'id')::uuid=pid) OR jsonb_typeof(v)<>'object' OR (v-ARRAY['reference','type','quantity','width','height','depth','hours','group_id','group_ids','zones','item_zones','attachment_ids'])<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid panel configuration'; END IF;
  FOREACH key IN ARRAY ARRAY['type','reference'] LOOP
   IF v?key AND (jsonb_typeof(v->key)<>'string' OR length(v->>key)>120) THEN RAISE EXCEPTION 'Invalid panel identity';END IF;
  END LOOP;
  FOREACH key IN ARRAY ARRAY['width','height','depth','hours','quantity'] LOOP
   IF v?key AND (jsonb_typeof(v->key)<>'number' OR (v->>key)::numeric<0 OR (v->>key)::numeric>1000000) THEN RAISE EXCEPTION 'Invalid panel dimension or quantity';END IF;
  END LOOP;
  IF v?'quantity' AND ((v->>'quantity')::numeric<1 OR (v->>'quantity')::numeric>1000 OR trunc((v->>'quantity')::numeric)<>(v->>'quantity')::numeric) THEN RAISE EXCEPTION 'Invalid panel quantity';END IF;
  gids:='{}';
  IF v?'group_id' THEN
   IF jsonb_typeof(v->'group_id')<>'string' THEN RAISE EXCEPTION 'Invalid panel group';END IF;
   gids:=array_append(gids,(v->>'group_id')::uuid);
  END IF;
  IF v?'group_ids' THEN
   IF jsonb_typeof(v->'group_ids')<>'array' OR jsonb_array_length(v->'group_ids')>100 THEN RAISE EXCEPTION 'Invalid panel groups';END IF;
   IF (SELECT count(*) FROM jsonb_array_elements(v->'group_ids'))<>(SELECT count(DISTINCT value) FROM jsonb_array_elements(v->'group_ids')) THEN RAISE EXCEPTION 'Duplicate panel group';END IF;
   FOR a IN SELECT value FROM jsonb_array_elements(v->'group_ids') LOOP
    IF jsonb_typeof(a)<>'string' THEN RAISE EXCEPTION 'Invalid panel group';END IF;
    gid:=(a#>>'{}')::uuid;IF NOT gid=ANY(gids) THEN gids:=array_append(gids,gid);END IF;
   END LOOP;
  END IF;
  FOREACH gid IN ARRAY gids LOOP
   IF NOT gid=ANY(seen) OR gid=ANY(owned) THEN RAISE EXCEPTION 'A material group belongs to one panel only';END IF;
   owned:=array_append(owned,gid);
  END LOOP;
  zones:='{}';
  IF v?'zones' THEN
   IF jsonb_typeof(v->'zones')<>'array' OR jsonb_array_length(v->'zones')>50 THEN RAISE EXCEPTION 'Invalid panel zones';END IF;
   FOR a IN SELECT value FROM jsonb_array_elements(v->'zones') LOOP
    zid:=(a->>'id')::uuid;
    IF jsonb_typeof(a)<>'object' OR (a-ARRAY['id','name'])<>'{}'::jsonb OR zid IS NULL OR zid=ANY(zones) OR jsonb_typeof(a->'name') IS DISTINCT FROM 'string' OR length(btrim(a->>'name')) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Invalid panel zone';END IF;
    zones:=array_append(zones,zid);
   END LOOP;
  END IF;
  IF v?'item_zones' THEN
   IF jsonb_typeof(v->'item_zones')<>'object' THEN RAISE EXCEPTION 'Invalid panel zone assignments';END IF;
   FOR key,a IN SELECT * FROM jsonb_each(v->'item_zones') LOOP
    IF jsonb_typeof(a)<>'string' OR NOT (a#>>'{}')::uuid=ANY(zones) OR NOT coalesce((NEW.data->'assignments'->>key)::uuid=ANY(gids),false) THEN RAISE EXCEPTION 'Zone item must belong to this panel';END IF;
   END LOOP;
  END IF;
  attachments:='{}';
  IF v?'attachment_ids' THEN
   IF jsonb_typeof(v->'attachment_ids')<>'array' OR jsonb_array_length(v->'attachment_ids')>1000 THEN RAISE EXCEPTION 'Invalid panel attachments';END IF;
   FOR a IN SELECT value FROM jsonb_array_elements(v->'attachment_ids') LOOP
    IF jsonb_typeof(a)<>'string' THEN RAISE EXCEPTION 'Invalid panel attachment';END IF;
    aid:=(a#>>'{}')::uuid;
    IF aid=ANY(attachments) OR NOT EXISTS(SELECT 1 FROM public.budget_attachments f WHERE f.id=aid AND f.budget_id=b.id AND f.visibility='internal') THEN RAISE EXCEPTION 'Attachment must be private and belong to this proposal' USING ERRCODE='42501';END IF;
    attachments:=array_append(attachments,aid);
   END LOOP;
  END IF;
 END LOOP;
 NEW.updated_at:=now();RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.tercis_stamp_commercial_item()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE c jsonb;p jsonb;
BEGIN
 SELECT commercial_config INTO c FROM public.budgets WHERE id=NEW.budget_id;
 p:=public.tercis_commercial_line(c,NEW.id);
 NEW.global_markup:=(p->>'markup')::numeric;NEW.global_discount:=(p->>'discount')::numeric;
 NEW.commercial_included:=(p->>'included')::boolean;NEW.commercial_section:=p->>'section';NEW.commercial_kind:=p->>'kind';
 NEW.commercial_path:=coalesce(p->'path','[]'::jsonb);
 NEW.commercial_price:=public.tercis_commercial_unit(coalesce(NEW.unit_sale,NEW.unit_cost),NEW.margin,NEW.discount,NEW.global_markup,NEW.global_discount);
 RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.tercis_validate_commercial(c jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE s jsonb; a jsonb; k text; v jsonb; current_id text; parent text; seen text[]; section_ids text[]='{}'; used text[]='{}'; alternative_ids text[]='{}'; n numeric;
BEGIN
 IF c IS NULL THEN RETURN;END IF;
 IF jsonb_typeof(c)<>'object' OR c->>'schema' IS DISTINCT FROM '1' OR (c-ARRAY['schema','markup','discount','sections','assignments','optionals','alternatives'])<>'{}'::jsonb OR octet_length(c::text)>1000000 THEN RAISE EXCEPTION 'Invalid commercial configuration' USING ERRCODE='22023';END IF;
 FOREACH k IN ARRAY ARRAY['markup','discount'] LOOP
  IF jsonb_typeof(c->k) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid global percentage' USING ERRCODE='22023';END IF;
  n:=(c->>k)::numeric;
  IF n<0 OR n>(CASE WHEN k='discount' THEN 100 ELSE 999999.9999 END) OR n<>round(n,4) THEN RAISE EXCEPTION 'Invalid global percentage' USING ERRCODE='22023';END IF;
 END LOOP;
 IF jsonb_typeof(c->'sections') IS DISTINCT FROM 'array' OR jsonb_array_length(c->'sections')>100 OR jsonb_typeof(c->'alternatives') IS DISTINCT FROM 'array' OR jsonb_array_length(c->'alternatives')>50 THEN RAISE EXCEPTION 'Invalid commercial sections' USING ERRCODE='22023';END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(c->'sections') LOOP
  current_id:=(s->>'id')::uuid::text;
  IF current_id IS NULL OR current_id=ANY(section_ids) OR jsonb_typeof(s->'name') IS DISTINCT FROM 'string' OR length(btrim(s->>'name')) NOT BETWEEN 1 AND 120 OR coalesce(s->>'kind','') NOT IN ('section','subquote') OR (s-ARRAY['id','name','parent_id','kind','optional','selected'])<>'{}'::jsonb OR s?'optional' AND jsonb_typeof(s->'optional')<>'boolean' OR s?'selected' AND jsonb_typeof(s->'selected')<>'boolean' THEN RAISE EXCEPTION 'Invalid commercial section' USING ERRCODE='22023';END IF;
  section_ids:=array_append(section_ids,current_id);
 END LOOP;
 FOR s IN SELECT value FROM jsonb_array_elements(c->'sections') LOOP
  current_id:=s->>'id';seen:='{}';
  WHILE current_id IS NOT NULL AND current_id<>'' LOOP
   IF current_id=ANY(seen) OR cardinality(seen)>=8 OR NOT current_id=ANY(section_ids) THEN RAISE EXCEPTION 'Invalid subquote hierarchy' USING ERRCODE='22023';END IF;
   seen:=array_append(seen,current_id);
   SELECT value->>'parent_id' INTO current_id FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=current_id;
  END LOOP;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['assignments','optionals'] LOOP
  IF jsonb_typeof(c->k) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_each(c->k))>5000 THEN RAISE EXCEPTION 'Invalid commercial assignments' USING ERRCODE='22023';END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(c->'assignments') LOOP
  PERFORM k::uuid;
  IF jsonb_typeof(v)<>'string' OR NOT (v#>>'{}')=ANY(section_ids) THEN RAISE EXCEPTION 'Unknown commercial section' USING ERRCODE='22023';END IF;
 END LOOP;
 FOR k,v IN SELECT * FROM jsonb_each(c->'optionals') LOOP PERFORM k::uuid;IF jsonb_typeof(v)<>'boolean' THEN RAISE EXCEPTION 'Invalid optional selection' USING ERRCODE='22023';END IF;END LOOP;
 FOR a IN SELECT value FROM jsonb_array_elements(c->'alternatives') LOOP
  current_id:=(a->>'id')::uuid::text;
  IF current_id IS NULL OR current_id=ANY(alternative_ids) OR jsonb_typeof(a->'name') IS DISTINCT FROM 'string' OR length(btrim(a->>'name')) NOT BETWEEN 1 AND 120 OR (a-ARRAY['id','name','choices','selected','client_selectable'])<>'{}'::jsonb OR a?'client_selectable' AND jsonb_typeof(a->'client_selectable')<>'boolean' OR jsonb_typeof(a->'choices') IS DISTINCT FROM 'array' OR jsonb_array_length(a->'choices') NOT BETWEEN 2 AND 20 OR NOT (a->'choices')?coalesce(a->>'selected','') THEN RAISE EXCEPTION 'Invalid commercial alternative' USING ERRCODE='22023';END IF;
  alternative_ids:=array_append(alternative_ids,current_id);
  FOR v IN SELECT value FROM jsonb_array_elements(a->'choices') LOOP
   current_id:=v#>>'{}';
   IF NOT current_id=ANY(section_ids) OR current_id=ANY(used) THEN RAISE EXCEPTION 'Duplicate alternative choice' USING ERRCODE='22023';END IF;used:=array_append(used,current_id);
   SELECT value->>'parent_id' INTO parent FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=current_id;
   WHILE parent IS NOT NULL AND parent<>'' LOOP
    IF (a->'choices')?parent THEN RAISE EXCEPTION 'Nested alternative choices' USING ERRCODE='22023';END IF;
    SELECT value->>'parent_id' INTO parent FROM jsonb_array_elements(c->'sections') WHERE value->>'id'=parent;
   END LOOP;
  END LOOP;
 END LOOP;
EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'Invalid commercial identifier' USING ERRCODE='22023';
END $function$
;
CREATE OR REPLACE FUNCTION public.tercis_snapshot_sent_quote()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_items jsonb;
BEGIN
  IF NEW.status IN ('enviado','aceite') AND OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.sort_order,i.id),'[]'::jsonb)
      INTO v_items
    FROM public.budget_items AS i WHERE i.budget_id=NEW.id;
    INSERT INTO public.budget_versions(budget_id,version,snapshot,created_by)
    VALUES (
      NEW.id,NEW.version,
      jsonb_build_object(
        'budget',to_jsonb(NEW),
        'items',v_items,
        'snapshot_kind',CASE WHEN NEW.status='aceite' THEN 'accepted_quote' ELSE 'sent_quote' END,
        'captured_at',now()
      ),auth.uid()
    );
  END IF;
  RETURN NEW;
END;
$function$
;
DROP TRIGGER tercis_snapshot_sent_quote ON public.budgets;
CREATE TRIGGER tercis_snapshot_sent_quote AFTER UPDATE OF status ON public.budgets FOR EACH ROW WHEN(OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('enviado','aceite')) EXECUTE FUNCTION public.tercis_snapshot_sent_quote();
CREATE OR REPLACE FUNCTION tercis_portal.quote_records(p_before_created_at timestamp with time zone, p_before_id uuid, p_limit integer, p_budget_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_company uuid; v_data jsonb;
BEGIN
  v_company:=public.tercis_current_client_company();
  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Esta operação é exclusiva de clientes ativos associados a uma empresa.'
      USING ERRCODE='42501';
  END IF;

  SELECT coalesce(jsonb_agg(entry ORDER BY sort_time DESC NULLS LAST,sort_id DESC),'[]'::jsonb) INTO v_data
  FROM (
    SELECT b.created_at AS sort_time,b.id AS sort_id,
      jsonb_build_object(
        'id',b.id,
        'ref',pub.header->>'ref',
        'name',pub.header->>'name',
        'company_id',(pub.header->>'company_id')::uuid,
        'company',jsonb_build_object('id',c.id,'name',c.name),
        'assigned_to',NULL,
        -- Never show internal review status of an unpublished new revision.
        'status',CASE
          WHEN pub.version < (
            SELECT max(v_new.version) FROM public.budget_versions v_new
            WHERE v_new.budget_id=b.id
              AND v_new.snapshot->>'snapshot_kind' IN ('sent_quote','accepted_quote')
          ) THEN 'enviado'
          WHEN b.status IN ('aceite','em_execucao','concluido','expirado') THEN b.status
          WHEN b.status IN ('rejeitado','pedido_alteracoes')
             AND evt.from_status='enviado' THEN b.status
          ELSE 'enviado' END,
        'sector',pub.header->>'sector',
        'date',pub.header->>'date',
        'valid_until',pub.header->>'valid_until',
        'sent_at',pub.header->>'sent_at',
        'commercial_document',coalesce(pub.header->'commercial_document','{}'::jsonb),
        'panels',coalesce(pub.header->'panels','[]'::jsonb),
        'notes','','client_contact','','client_email','',
        'include_tax',(pub.header->>'include_tax')::boolean,
        'tax_rate',(pub.header->>'tax_rate')::numeric,
        'version',pub.version,
        'can_respond',
          b.status='enviado'
          AND b.version=pub.version
          AND b.company_id=(pub.header->>'company_id')::uuid
          AND b.sent_at=(pub.header->>'sent_at')::timestamptz
          AND (pub.header->>'valid_until')::date >= CURRENT_DATE,
        'created_at',b.created_at,
        'updated_at',pub.header->>'updated_at',
        'items',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'id',line->>'id',
            'budget_id',b.id,
            'code',line->>'code',
            'description',line->>'description',
            'reference',line->>'reference',
            'unit',line->>'unit',
            'quantity',(line->>'quantity')::numeric,
            'commercial_included',coalesce((line->>'commercial_included')::boolean,true),
            'commercial_section',coalesce(line->>'commercial_section',''),
            'commercial_path',coalesce(line->'commercial_path','[]'::jsonb),
            'commercial_kind',coalesce(line->>'commercial_kind',''),
            'unit_price',coalesce((line->>'commercial_price')::numeric,public.tercis_commercial_unit((line->>'unit_cost')::numeric,(line->>'margin')::numeric,(line->>'discount')::numeric,0,0)),
            'sort_order',(line->>'sort_order')::integer
          ) ORDER BY (line->>'sort_order')::integer)
          FROM jsonb_array_elements(pub.snapshot->'items') AS lines(line)
        ),'[]'::jsonb)
      ) AS entry
    FROM public.budgets b
    JOIN LATERAL (
      SELECT v.version,v.snapshot,v.snapshot->'budget' AS header
      FROM public.budget_versions v
      WHERE v.budget_id=b.id
        AND v.snapshot->>'snapshot_kind' IN ('sent_quote','accepted_quote')
        AND (v.snapshot->'budget'->>'company_id')::uuid=v_company
      ORDER BY v.version DESC LIMIT 1
    ) pub ON true
    JOIN public.companies c
      ON c.id=(pub.header->>'company_id')::uuid
      AND c.organization_id=b.organization_id
    LEFT JOIN LATERAL (
      SELECT a.metadata->>'from' AS from_status
      FROM public.audit_logs a
      WHERE a.entity_type='budget' AND a.entity_id=b.id
        AND a.action='status_changed'
      ORDER BY (a.metadata->>'version')::integer DESC NULLS LAST, a.created_at DESC
      LIMIT 1
    ) evt ON true
    WHERE b.organization_id=public.tercis_current_organization_id()
      AND (p_budget_id IS NULL OR b.id=p_budget_id)
      AND (p_before_id IS NULL OR
        p_before_created_at IS NULL AND b.created_at IS NULL AND b.id<p_before_id OR
        p_before_created_at IS NOT NULL AND (b.created_at<p_before_created_at OR b.created_at IS NULL OR b.created_at=p_before_created_at AND b.id<p_before_id))
      AND (pub.header->>'company_id')::uuid=v_company
    ORDER BY b.created_at DESC NULLS LAST,b.id DESC LIMIT greatest(1,least(p_limit,101))
  ) q;
  RETURN coalesce(v_data,'[]'::jsonb);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.tercis_validate_commercial_document()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE entry record;
BEGIN
 IF jsonb_typeof(NEW.commercial_document)<>'object' OR octet_length(NEW.commercial_document::text)>20000 THEN
  RAISE EXCEPTION 'Invalid commercial document' USING ERRCODE='22023';
 END IF;
 FOR entry IN SELECT * FROM jsonb_each(NEW.commercial_document) LOOP
  IF entry.key NOT IN ('issuer_name','issuer_tax_id','issuer_address','issuer_email','payment_terms','public_notes','title','scope','exclusions','delivery_terms','warranty')
   OR jsonb_typeof(entry.value)<>'string' OR length(entry.value #>> '{}')>(CASE WHEN entry.key='title' THEN 120 ELSE 4000 END) THEN
   RAISE EXCEPTION 'Invalid commercial document field' USING ERRCODE='22023';
  END IF;
 END LOOP;
 IF TG_OP='UPDATE' AND NEW.commercial_document IS DISTINCT FROM OLD.commercial_document
  AND (OLD.archived_at IS NOT NULL OR OLD.status<>'rascunho' AND OLD.sent_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Reopen the quote as draft before changing its commercial document' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $function$
;

-- A material set can be reinserted as a named, classified reusable group.
ALTER TABLE public.quote_material_templates ADD COLUMN group_kind text NOT NULL DEFAULT 'materials'
 CHECK(group_kind IN ('materials','labour','engineering','programming','assembly','installation','testing','transport','travel','consumables','overheads','services','unclassified'));

-- A dedicated capability boundary prevents an older atomic-save function from
-- silently ignoring the new item fields supplied by a newer frontend.
CREATE FUNCTION public.save_quotation_industrial(p_budget jsonb,p_items jsonb) RETURNS TABLE(id uuid,version integer,ref text) LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE header jsonb;
BEGIN
 header:=p_budget||jsonb_build_object('panels',coalesce(p_budget->'panels','[]'::jsonb),'studio',coalesce(p_budget->'studio','{"schema":1,"groups":[],"assignments":{},"panel_specs":{}}'::jsonb));
 IF p_budget?'commercial_config' THEN RETURN QUERY SELECT * FROM public.save_quotation_composition(header,p_items);
 ELSE RETURN QUERY SELECT * FROM public.save_quotation_studio(header,p_items);END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_quotation_industrial(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_quotation_industrial(jsonb,jsonb) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
