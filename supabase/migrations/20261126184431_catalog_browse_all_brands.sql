-- Interleave manufacturers before pagination so one large brand cannot hide the rest.
CREATE FUNCTION public.tercis_catalog_page_v4(
 p_query text DEFAULT '',p_category text DEFAULT '',p_page integer DEFAULT 0,p_page_size integer DEFAULT 25,
 p_sector text DEFAULT '',p_brand text DEFAULT '',p_supplier text DEFAULT '',p_price_status text DEFAULT 'all',
 p_updated_from date DEFAULT NULL,p_updated_to date DEFAULT NULL,p_sort text DEFAULT 'balanced'
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE v_limit integer:=greatest(1,least(coalesce(p_page_size,25),100));v_result jsonb;v_query text:=left(btrim(coalesce(p_query,'')),80);
BEGIN
 IF NOT public.tercis_can_read_internal_catalog() THEN RAISE EXCEPTION 'Não pode consultar o catálogo interno.' USING ERRCODE='42501';END IF;
 IF p_page IS NULL OR p_page<0 OR p_page>100000 OR p_price_status IS NULL OR p_price_status NOT IN ('all','pending','confirmed') OR p_updated_from>p_updated_to OR p_sort IS NULL OR p_sort NOT IN ('balanced','code','brand','recent') THEN RAISE EXCEPTION 'Filtros de catálogo inválidos.' USING ERRCODE='22023';END IF;
 WITH matched AS (
  SELECT i.* FROM public.custom_catalog_items i WHERE active IS TRUE
   AND (coalesce(p_category,'')='' OR category=p_category) AND (coalesce(p_sector,'')='' OR sector=p_sector)
   AND (coalesce(p_brand,'')='' OR brand=p_brand)
   AND (btrim(coalesce(p_supplier,''))='' OR position(lower(btrim(p_supplier)) in lower(coalesce(supplier,'')))>0)
   AND (p_price_status='all' OR p_price_status='pending' AND price_pending IS TRUE OR p_price_status='confirmed' AND price_pending IS NOT TRUE)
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
