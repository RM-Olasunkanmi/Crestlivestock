CREATE TABLE marketplace_listings (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, farm_id uuid NOT NULL, zone_id uuid NOT NULL, pen_id uuid NOT NULL, cycle_id uuid,
 category text NOT NULL CHECK(category IN ('live_livestock','breeding_stock','eggs','milk','manure','livestock_product')),
 species text NOT NULL, title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160), description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 2000),
 quantity numeric(18,4) NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric), unit text NOT NULL CHECK(length(trim(unit)) BETWEEN 1 AND 40),
 minimum_order numeric(18,4) NOT NULL CHECK(minimum_order>0 AND minimum_order<=quantity), price numeric(18,2) NOT NULL CHECK(price>0 AND price<'Infinity'::numeric),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), available_from date NOT NULL, available_until date CHECK(available_until>=available_from),
 reach text NOT NULL CHECK(reach IN ('district','state','national')), fulfillment text NOT NULL CHECK(fulfillment IN ('pickup','delivery','both')),
 public_precision text NOT NULL CHECK(public_precision IN ('state','district')), public_country text NOT NULL, public_region text NOT NULL, public_district text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','withdrawn')),
 created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,farm_id,id),
 FOREIGN KEY(organization_id,farm_id) REFERENCES farms(organization_id,id),
 FOREIGN KEY(organization_id,farm_id,zone_id) REFERENCES zones(organization_id,farm_id,id),
 FOREIGN KEY(organization_id,zone_id,pen_id) REFERENCES pens(organization_id,zone_id,id),
 FOREIGN KEY(organization_id,farm_id,cycle_id) REFERENCES production_cycles(organization_id,farm_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
CREATE UNIQUE INDEX one_live_offer_per_area ON marketplace_listings(organization_id,pen_id) WHERE category IN ('live_livestock','breeding_stock') AND status IN ('draft','published');
CREATE INDEX marketplace_discovery ON marketplace_listings(status,available_from,public_country,public_region);
CREATE TABLE marketplace_orders (
 id uuid PRIMARY KEY, listing_id uuid NOT NULL REFERENCES marketplace_listings(id), seller_organization_id uuid NOT NULL,
 seller_farm_id uuid NOT NULL, buyer_organization_id uuid NOT NULL REFERENCES organizations(id),
 quantity numeric(18,4) NOT NULL CHECK(quantity>0 AND quantity<'Infinity'::numeric), price numeric(18,2) NOT NULL CHECK(price>0 AND price<'Infinity'::numeric), currency text NOT NULL,
 fulfillment text NOT NULL CHECK(fulfillment IN ('pickup','delivery')), note text NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','accepted','rejected','cancelled','fulfilled')),
 created_by_user_id uuid NOT NULL, updated_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(seller_organization_id,seller_farm_id,listing_id) REFERENCES marketplace_listings(organization_id,farm_id,id),
 FOREIGN KEY(buyer_organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id),
 CHECK(seller_organization_id<>buyer_organization_id)
);
CREATE INDEX marketplace_order_parties ON marketplace_orders(buyer_organization_id,seller_organization_id,status);
CREATE TABLE marketplace_order_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES marketplace_orders(id),
 status text NOT NULL, actor_user_id uuid NOT NULL REFERENCES users(id), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE marketplace_revenue_links (
 organization_id uuid NOT NULL, order_id uuid PRIMARY KEY REFERENCES marketplace_orders(id), record_id uuid NOT NULL UNIQUE,
 created_by_user_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(organization_id,record_id) REFERENCES economic_records(organization_id,id),
 FOREIGN KEY(organization_id,created_by_user_id) REFERENCES organization_memberships(organization_id,user_id)
);
ALTER TABLE marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_listings FORCE ROW LEVEL SECURITY;
CREATE POLICY seller_scope ON marketplace_listings TO crest_app USING(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid AND crest_can_access_farm(organization_id,farm_id)) WITH CHECK(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid AND crest_can_access_farm(organization_id,farm_id));
GRANT SELECT,INSERT ON marketplace_listings TO crest_app;
GRANT UPDATE(status) ON marketplace_listings TO crest_app;
ALTER TABLE marketplace_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY party_scope ON marketplace_orders TO crest_app USING(buyer_organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid OR (seller_organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid AND crest_can_access_farm(seller_organization_id,seller_farm_id))) WITH CHECK(buyer_organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid OR (seller_organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid AND crest_can_access_farm(seller_organization_id,seller_farm_id)));
GRANT SELECT ON marketplace_orders TO crest_app;
GRANT UPDATE(status,updated_by_user_id,updated_at) ON marketplace_orders TO crest_app;
ALTER TABLE marketplace_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_order_events FORCE ROW LEVEL SECURITY;
CREATE POLICY party_scope ON marketplace_order_events TO crest_app USING(EXISTS(SELECT 1 FROM marketplace_orders o WHERE o.id=order_id));
GRANT SELECT ON marketplace_order_events TO crest_app;
ALTER TABLE marketplace_revenue_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_revenue_links FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON marketplace_revenue_links TO crest_app USING(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid) WITH CHECK(organization_id=nullif(current_setting('crest.organization_id',true),'')::uuid);
GRANT SELECT,INSERT ON marketplace_revenue_links TO crest_app;
CREATE TRIGGER immutable_order_events BEFORE UPDATE OR DELETE ON marketplace_order_events FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
CREATE TRIGGER immutable_revenue_links BEFORE UPDATE OR DELETE ON marketplace_revenue_links FOR EACH ROW EXECUTE FUNCTION reject_evidence_mutation();
-- Deliberate public-safe read projection: no operational identifiers, coordinates, photos or notes.
CREATE FUNCTION discover_livestock_listings(p_species text DEFAULT '',p_country text DEFAULT '',p_region text DEFAULT '')
RETURNS TABLE(id uuid,title text,description text,category text,species text,quantity numeric,unit text,minimum_order numeric,price numeric,currency text,public_country text,public_region text,public_district text,fulfillment text,reach text,available_from date,available_until date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT l.id,l.title,l.description,l.category,l.species,
 l.quantity-COALESCE((SELECT sum(o.quantity) FROM public.marketplace_orders o WHERE o.listing_id=l.id AND o.status IN ('accepted','fulfilled')),0),
 l.unit,l.minimum_order,l.price,l.currency,l.public_country,l.public_region,CASE WHEN l.public_precision='district' THEN l.public_district ELSE '' END,l.fulfillment,l.reach,l.available_from,l.available_until
 FROM public.marketplace_listings l WHERE l.status='published' AND l.available_from<=current_date AND (l.available_until IS NULL OR l.available_until>=current_date)
 AND (p_species='' OR lower(l.species)=lower(p_species)) AND (p_country='' OR lower(l.public_country)=lower(p_country)) AND (p_region='' OR lower(l.public_region)=lower(p_region))
 ORDER BY l.created_at DESC,l.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION discover_livestock_listings(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION discover_livestock_listings(text,text,text) TO crest_app;
-- Only this narrow function can originate a buyer request for another tenant's listing.
CREATE FUNCTION request_livestock_order(p_id uuid,p_listing uuid,p_quantity numeric,p_fulfillment text,p_note text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE l public.marketplace_listings; prior public.marketplace_orders; org uuid; actor uuid;
BEGIN
 org:=nullif(current_setting('crest.organization_id',true),'')::uuid; actor:=nullif(current_setting('crest.user_id',true),'')::uuid;
 IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org AND user_id=actor AND status='active' AND role IN ('owner','manager')) THEN RAISE EXCEPTION 'Buyer permission required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,18));
 SELECT * INTO prior FROM public.marketplace_orders WHERE id=p_id;
 IF FOUND THEN
  IF prior.buyer_organization_id<>org OR prior.created_by_user_id<>actor OR prior.listing_id<>p_listing OR prior.quantity<>p_quantity OR prior.fulfillment<>p_fulfillment OR prior.note<>p_note THEN RAISE EXCEPTION 'Order reference reused' USING ERRCODE='23514'; END IF;
  RETURN prior.id;
 END IF;
 SELECT * INTO l FROM public.marketplace_listings WHERE id=p_listing FOR UPDATE;
 IF NOT FOUND OR l.status<>'published' OR l.available_from>current_date OR l.available_until<current_date OR l.organization_id=org THEN RAISE EXCEPTION 'Listing unavailable' USING ERRCODE='23514'; END IF;
 IF p_quantity IS NULL OR p_quantity<l.minimum_order OR p_quantity>l.quantity OR (l.fulfillment<>'both' AND p_fulfillment<>l.fulfillment) THEN RAISE EXCEPTION 'Quantity or delivery option unavailable' USING ERRCODE='23514'; END IF;
 INSERT INTO public.marketplace_orders(id,listing_id,seller_organization_id,seller_farm_id,buyer_organization_id,quantity,price,currency,fulfillment,note,created_by_user_id,updated_by_user_id)
 VALUES(p_id,l.id,l.organization_id,l.farm_id,org,p_quantity,l.price,l.currency,p_fulfillment,p_note,actor,actor);
 RETURN p_id;
END $$;
REVOKE ALL ON FUNCTION request_livestock_order(uuid,uuid,numeric,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION request_livestock_order(uuid,uuid,numeric,text,text) TO crest_app;
CREATE FUNCTION validate_marketplace_order_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE org uuid; actor uuid; l public.marketplace_listings; reserved numeric;
BEGIN
 org:=nullif(current_setting('crest.organization_id',true),'')::uuid; actor:=nullif(current_setting('crest.user_id',true),'')::uuid;
 IF TG_OP='UPDATE' THEN
  IF NOT EXISTS(SELECT 1 FROM public.organization_memberships WHERE organization_id=org AND user_id=actor AND status='active' AND role IN ('owner','manager')) OR NEW.updated_by_user_id IS DISTINCT FROM actor THEN RAISE EXCEPTION 'Order actor permission required' USING ERRCODE='42501'; END IF;
  IF (to_jsonb(NEW)-'status'-'updated_by_user_id'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'updated_by_user_id'-'updated_at') THEN RAISE EXCEPTION 'Order terms are immutable' USING ERRCODE='23514'; END IF;
  IF NOT ((OLD.status='requested' AND NEW.status IN ('accepted','rejected','cancelled')) OR (OLD.status='accepted' AND NEW.status IN ('fulfilled','cancelled'))) THEN RAISE EXCEPTION 'Invalid order transition' USING ERRCODE='23514'; END IF;
  IF NEW.status<>'cancelled' AND org<>OLD.seller_organization_id THEN RAISE EXCEPTION 'Only seller may accept, reject or fulfill' USING ERRCODE='42501'; END IF;
  IF org NOT IN (OLD.buyer_organization_id,OLD.seller_organization_id) THEN RAISE EXCEPTION 'Order unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO l FROM public.marketplace_listings WHERE id=NEW.listing_id FOR UPDATE;
  IF NEW.status='accepted' THEN
   SELECT COALESCE(sum(quantity),0) INTO reserved FROM public.marketplace_orders WHERE listing_id=l.id AND status IN ('accepted','fulfilled') AND id<>NEW.id;
   IF l.status<>'published' OR l.available_until<current_date OR reserved+NEW.quantity>l.quantity THEN RAISE EXCEPTION 'Insufficient listing quantity or listing unavailable' USING ERRCODE='23514'; END IF;
  END IF;
 END IF;
 NEW.updated_at:=clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER market_order_validation BEFORE UPDATE ON marketplace_orders FOR EACH ROW EXECUTE FUNCTION validate_marketplace_order_change();
CREATE FUNCTION capture_marketplace_order_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN INSERT INTO public.marketplace_order_events(order_id,status,actor_user_id) VALUES(NEW.id,NEW.status,NEW.updated_by_user_id); RETURN NEW; END $$;
CREATE TRIGGER market_order_activity AFTER INSERT OR UPDATE ON marketplace_orders FOR EACH ROW EXECUTE FUNCTION capture_marketplace_order_event();
