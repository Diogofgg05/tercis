-- Keep price dates independent of descriptive edits. Historical records have a
-- creation date when no prior cost/supplier change was recorded.
ALTER TABLE public.custom_catalog_items ADD COLUMN price_updated_at timestamptz;
UPDATE public.custom_catalog_items i SET price_updated_at=coalesce(
 (SELECT max(h.changed_at) FROM public.catalog_purchase_price_history h WHERE h.item_id=i.id AND h.organization_id=i.organization_id),i.created_at)
WHERE i.price_pending IS NOT TRUE;
CREATE FUNCTION public.tercis_stamp_catalog_price() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.price_pending IS TRUE THEN NEW.price_updated_at:=NULL;
 ELSIF TG_OP='INSERT' THEN NEW.price_updated_at:=clock_timestamp();
 ELSIF NEW.unit_cost IS DISTINCT FROM OLD.unit_cost OR NEW.supplier IS DISTINCT FROM OLD.supplier OR OLD.price_pending IS TRUE THEN NEW.price_updated_at:=clock_timestamp();
 ELSE NEW.price_updated_at:=OLD.price_updated_at; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.tercis_stamp_catalog_price() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tercis_stamp_catalog_price BEFORE INSERT OR UPDATE ON public.custom_catalog_items FOR EACH ROW EXECUTE FUNCTION public.tercis_stamp_catalog_price();
CREATE INDEX tercis_catalog_price_date ON public.custom_catalog_items(organization_id,price_updated_at) WHERE active IS TRUE;

CREATE FUNCTION public.tercis_catalog_page_v3(
 p_query text DEFAULT '',p_category text DEFAULT '',p_page integer DEFAULT 0,p_page_size integer DEFAULT 25,
 p_sector text DEFAULT '',p_brand text DEFAULT '',p_supplier text DEFAULT '',p_price_status text DEFAULT 'all',
 p_updated_from date DEFAULT NULL,p_updated_to date DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_limit integer:=greatest(1,least(coalesce(p_page_size,25),100));v_result jsonb;v_query text:=left(btrim(coalesce(p_query,'')),80);
BEGIN
 IF NOT public.tercis_can_read_internal_catalog() THEN RAISE EXCEPTION 'Não pode consultar o catálogo interno.' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page<0 OR p_page>100000 OR p_price_status IS NULL OR p_price_status NOT IN ('all','pending','confirmed') OR p_updated_from>p_updated_to THEN RAISE EXCEPTION 'Filtros de catálogo inválidos.' USING ERRCODE='22023'; END IF;
 WITH matched AS (
  SELECT i.* FROM public.custom_catalog_items i WHERE active IS TRUE
   AND (coalesce(p_category,'')='' OR category=p_category) AND (coalesce(p_sector,'')='' OR sector=p_sector)
   AND (coalesce(p_brand,'')='' OR brand=p_brand)
   AND (btrim(coalesce(p_supplier,''))='' OR position(lower(btrim(p_supplier)) in lower(coalesce(supplier,'')))>0)
   AND (p_price_status='all' OR p_price_status='pending' AND price_pending IS TRUE OR p_price_status='confirmed' AND price_pending IS NOT TRUE)
   AND (p_updated_from IS NULL OR price_updated_at >= (p_updated_from::timestamp AT TIME ZONE 'Europe/Lisbon'))
   AND (p_updated_to IS NULL OR price_updated_at < ((p_updated_to+1)::timestamp AT TIME ZONE 'Europe/Lisbon'))
   AND (v_query='' OR code ILIKE '%'||v_query||'%' OR description ILIKE '%'||v_query||'%' OR reference ILIKE '%'||v_query||'%' OR brand ILIKE '%'||v_query||'%')
 ), paged AS (SELECT * FROM matched ORDER BY lower(code),id LIMIT v_limit OFFSET p_page*v_limit)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM matched),'page',p_page,'page_size',v_limit,'items',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY lower(p.code),p.id) FROM paged p),'[]'::jsonb)) INTO v_result;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.tercis_catalog_page_v3(text,text,integer,integer,text,text,text,text,date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_catalog_page_v3(text,text,integer,integer,text,text,text,text,date,date) TO authenticated;

CREATE FUNCTION public.tercis_company_duplicate_matches(p_tax_id text DEFAULT '',p_email text DEFAULT '',p_exclude_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 WITH input AS (SELECT regexp_replace(regexp_replace(upper(coalesce(p_tax_id,'')),'[^A-Z0-9]','','g'),'^PT([0-9]{9})$','\1') AS tax,lower(btrim(coalesce(p_email,''))) AS email),
 candidates AS (
  SELECT c.*,i.tax<>'' AND regexp_replace(regexp_replace(upper(coalesce(c.tax_id,'')),'[^A-Z0-9]','','g'),'^PT([0-9]{9})$','\1')=i.tax AS matched_tax,
    i.email<>'' AND lower(btrim(coalesce(c.email,'')))=i.email AS matched_email
  FROM public.companies c CROSS JOIN input i
  WHERE c.organization_id=public.tercis_current_organization_id() AND (p_exclude_id IS NULL OR c.id<>p_exclude_id)
 ) SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) FROM (SELECT * FROM candidates WHERE matched_tax OR matched_email ORDER BY matched_tax DESC,name,id LIMIT 20)m;
$$;
REVOKE ALL ON FUNCTION public.tercis_company_duplicate_matches(text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_company_duplicate_matches(text,text,uuid) TO authenticated;
