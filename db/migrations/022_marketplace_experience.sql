-- Widens the public-safe marketplace projection to support a real catalogue experience:
-- seller public identity (organization display name -- never farm/pen id or coordinates),
-- category/search/district filters, and a single-listing detail read. No new tables and no
-- change to what is stored -- organizations.name already exists and was simply never joined in.
DROP FUNCTION discover_livestock_listings(text,text,text);
CREATE FUNCTION discover_livestock_listings(p_species text DEFAULT '',p_country text DEFAULT '',p_region text DEFAULT '',p_district text DEFAULT '',p_category text DEFAULT '',p_search text DEFAULT '')
RETURNS TABLE(id uuid,title text,description text,category text,species text,quantity numeric,unit text,minimum_order numeric,price numeric,currency text,public_country text,public_region text,public_district text,fulfillment text,reach text,available_from date,available_until date,seller_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT l.id,l.title,l.description,l.category,l.species,
 l.quantity-COALESCE((SELECT sum(o.quantity) FROM public.marketplace_orders o WHERE o.listing_id=l.id AND o.status IN ('accepted','fulfilled')),0),
 l.unit,l.minimum_order,l.price,l.currency,l.public_country,l.public_region,CASE WHEN l.public_precision='district' THEN l.public_district ELSE '' END,l.fulfillment,l.reach,l.available_from,l.available_until,o2.name
 FROM public.marketplace_listings l JOIN public.organizations o2 ON o2.id=l.organization_id
 WHERE l.status='published' AND l.available_from<=current_date AND (l.available_until IS NULL OR l.available_until>=current_date)
 AND (p_species='' OR lower(l.species)=lower(p_species)) AND (p_country='' OR lower(l.public_country)=lower(p_country)) AND (p_region='' OR lower(l.public_region)=lower(p_region))
 AND (p_district='' OR (l.public_precision='district' AND lower(l.public_district)=lower(p_district)))
 AND (p_category='' OR l.category=p_category)
 AND (p_search='' OR l.title ILIKE '%'||p_search||'%' OR l.description ILIKE '%'||p_search||'%' OR l.species ILIKE '%'||p_search||'%')
 ORDER BY l.created_at DESC,l.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION discover_livestock_listings(text,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION discover_livestock_listings(text,text,text,text,text,text) TO crest_app;
-- Single-listing public read for the market detail page -- same projection as discovery, scoped
-- to one id, so a listing detail URL never needs to fall back to a private/tenant-scoped read.
CREATE FUNCTION public_listing_detail(p_id uuid)
RETURNS TABLE(id uuid,title text,description text,category text,species text,quantity numeric,unit text,minimum_order numeric,price numeric,currency text,public_country text,public_region text,public_district text,fulfillment text,reach text,available_from date,available_until date,seller_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT l.id,l.title,l.description,l.category,l.species,
 l.quantity-COALESCE((SELECT sum(o.quantity) FROM public.marketplace_orders o WHERE o.listing_id=l.id AND o.status IN ('accepted','fulfilled')),0),
 l.unit,l.minimum_order,l.price,l.currency,l.public_country,l.public_region,CASE WHEN l.public_precision='district' THEN l.public_district ELSE '' END,l.fulfillment,l.reach,l.available_from,l.available_until,o2.name
 FROM public.marketplace_listings l JOIN public.organizations o2 ON o2.id=l.organization_id
 WHERE l.id=p_id AND l.status='published' AND l.available_from<=current_date AND (l.available_until IS NULL OR l.available_until>=current_date)
$$;
REVOKE ALL ON FUNCTION public_listing_detail(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_listing_detail(uuid) TO crest_app;
