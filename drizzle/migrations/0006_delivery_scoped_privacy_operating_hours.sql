ALTER TABLE public.delivery_services ADD COLUMN hours jsonb NOT NULL DEFAULT '{}'::jsonb;
-- A complete weekly schedule: Dubai timezone, ISO weekdays, zero or more same-day windows.
CREATE FUNCTION app_private.delivery_valid_hours(schedule jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE day_no integer; slot jsonb; starts integer; ends integer;
BEGIN
 IF schedule IS NULL OR jsonb_typeof(schedule)<>'object' OR schedule->>'timezone' IS DISTINCT FROM 'Asia/Dubai' OR jsonb_typeof(schedule->'days') IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 FOR day_no IN 1..7 LOOP
  IF jsonb_typeof(schedule->'days'->day_no::text) IS DISTINCT FROM 'array' OR jsonb_array_length(schedule->'days'->day_no::text)>4 THEN RETURN false; END IF;
  FOR slot IN SELECT value FROM jsonb_array_elements(schedule->'days'->day_no::text) LOOP
   IF coalesce(slot->>'start','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(slot->>'end','')!~'^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' THEN RETURN false; END IF;
   starts:=split_part(slot->>'start',':',1)::integer*60+split_part(slot->>'start',':',2)::integer;
   ends:=split_part(slot->>'end',':',1)::integer*60+split_part(slot->>'end',':',2)::integer;
   IF starts>=ends THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;
CREATE FUNCTION app_private.delivery_hours_cover(schedule jsonb, begins_at timestamptz, ends_at timestamptz) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE day_date date; last_date date; local_begin timestamp:=begins_at AT TIME ZONE 'Asia/Dubai'; local_end timestamp:=ends_at AT TIME ZONE 'Asia/Dubai'; lower_min numeric; upper_min numeric;
BEGIN
 IF NOT app_private.delivery_valid_hours(schedule) OR begins_at IS NULL OR ends_at IS NULL OR ends_at<begins_at OR ends_at>begins_at+interval '7 days' THEN RETURN false; END IF;
 day_date:=local_begin::date; last_date:=local_end::date;
 WHILE day_date<=last_date LOOP
  lower_min:=CASE WHEN day_date=local_begin::date THEN extract(epoch FROM local_begin::time)/60 ELSE 0 END;
  upper_min:=CASE WHEN day_date=last_date THEN extract(epoch FROM local_end::time)/60 ELSE 1440 END;
  IF upper_min>lower_min AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(schedule->'days'->extract(isodow FROM day_date)::integer::text) w
    WHERE split_part(w->>'start',':',1)::integer*60+split_part(w->>'start',':',2)::integer<=lower_min
      AND split_part(w->>'end',':',1)::integer*60+split_part(w->>'end',':',2)::integer>=upper_min) THEN RETURN false; END IF;
  day_date:=day_date+1;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION app_private.delivery_valid_hours(jsonb),app_private.delivery_hours_cover(jsonb,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.sanaa_delivery_hours(command_key uuid,payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); d jsonb:=payload->'data'; why text:=trim(coalesce(payload->>'reason','')); prior app_private.delivery_command_receipts; result jsonb; target uuid:=(d->>'id')::uuid;
BEGIN
 IF actor IS NULL OR NOT app_private.permitted('delivery.manage') THEN RAISE EXCEPTION 'delivery_forbidden' USING errcode='42501'; END IF;
 IF char_length(why)<3 OR char_length(why)>1000 THEN RAISE EXCEPTION 'delivery_reason_required'; END IF;
 IF command_key IS NULL OR target IS NULL OR NOT app_private.delivery_valid_hours(d->'hours') THEN RAISE EXCEPTION 'delivery_hours_required'; END IF;
 PERFORM pg_advisory_xact_lock(741005);
 SELECT * INTO prior FROM app_private.delivery_command_receipts WHERE actor_id=actor AND delivery_command_receipts.command_key=sanaa_delivery_hours.command_key;
 IF FOUND THEN IF prior.payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'delivery_key_conflict'; END IF; RETURN prior.result; END IF;
 PERFORM set_config('app.audit_reason',why,true);
 IF payload->>'action'='company_hours' THEN UPDATE public.delivery_companies SET hours=d->'hours' WHERE id=target;
 ELSIF payload->>'action'='service_hours' THEN UPDATE public.delivery_services SET hours=d->'hours' WHERE id=target;
 ELSE RAISE EXCEPTION 'delivery_invalid_input'; END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'delivery_not_found'; END IF;
 result:=jsonb_build_object('id',target);
 INSERT INTO app_private.delivery_command_receipts(actor_id,command_key,payload,result) VALUES(actor,command_key,payload,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.sanaa_delivery_hours(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sanaa_delivery_hours(uuid,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION app_private.delivery_member(company uuid, decision boolean DEFAULT false) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT app_private.active_user() AND EXISTS(SELECT 1 FROM public.delivery_operators m JOIN public.delivery_companies c ON c.id=m.company_id
 WHERE m.user_id=auth.uid() AND m.company_id=company AND m.active AND c.active AND c.approval_status='approved'
 AND m.scoped_role IN ('company_admin','operations','dispatcher') AND (NOT decision OR m.scoped_role IN ('company_admin','operations')))
$$;
CREATE OR REPLACE FUNCTION app_private.operates_company(company uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT app_private.delivery_member(company,true) $$;
-- No company-wide raw customer/offer snapshots, regardless of legacy global delivery_operator role.
CREATE OR REPLACE FUNCTION app_private.read_shipment(shipment uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.shipments s WHERE s.id=shipment AND app_private.read_seller_order(s.seller_order_id)) OR app_private.permitted('delivery.manage')
$$;
ALTER POLICY assignments_read ON public.delivery_assignments USING (app_private.read_shipment(shipment_id));
CREATE FUNCTION app_private.delivery_live_work(shipment uuid,company uuid) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT app_private.delivery_member(company) AND EXISTS(SELECT 1 FROM public.shipments s JOIN public.delivery_assignments a ON a.shipment_id=s.id
 WHERE s.id=shipment AND a.company_id=company AND a.superseded_at IS NULL AND a.offer_status='accepted'
 AND s.status IN ('allocated','picked_up','in_transit') AND s.promised_at>clock_timestamp())
$$;
REVOKE ALL ON FUNCTION app_private.delivery_live_work(uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION app_private.delivery_candidates(prep_uuid uuid) RETURNS TABLE(company_id uuid,company_name text,service_id uuid,service_name text,contract_id uuid,rate_card_id uuid,gross_minor bigint,policy_snapshot jsonb)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT c.id,c.name_ar,v.id,v.name_ar,k.id,r.id,
 r.base_minor + ceil(p.weight_grams::numeric/1000)::bigint*r.per_kg_minor + ceil(p.volume_cm3::numeric/r.volume_unit_cm3)::bigint*r.per_volume_unit_minor + r.special_handling_minor+r.disclosed_surcharge_minor,
 jsonb_build_object('contract',to_jsonb(k),'rate',to_jsonb(r),'weight_grams',p.weight_grams,'volume_cm3',p.volume_cm3,'shipping_class',p.shipping_class,'company_hours',c.hours,'service_hours',v.hours,'ready_at',p.ready_at,'pickup_until',p.pickup_until,'deliver_by',p.deliver_by)
 FROM public.delivery_order_preparations p JOIN public.seller_orders so ON so.id=p.seller_order_id JOIN public.orders o ON o.id=so.order_id
 JOIN public.delivery_companies c ON c.active AND c.approval_status='approved'
 JOIN public.delivery_services v ON v.company_id=c.id AND v.active AND p.shipping_class=ANY(v.shipping_classes)
 JOIN public.delivery_contracts k ON k.company_id=c.id AND k.active AND k.currency=o.currency AND k.valid_from<=clock_timestamp() AND (k.valid_until IS NULL OR k.valid_until>clock_timestamp())
 JOIN public.delivery_rate_cards r ON r.service_id=v.id AND r.currency=o.currency AND r.valid_from<=clock_timestamp() AND (r.valid_until IS NULL OR r.valid_until>clock_timestamp())
 AND r.pickup_emirate::text=p.pickup_snapshot->>'emirate' AND r.pickup_area_code=p.pickup_snapshot->>'area_code'
 AND r.dropoff_emirate::text=o.delivery_address_snapshot->>'emirate' AND r.dropoff_area_code=o.delivery_address_snapshot->>'area_code'
 AND r.max_weight_grams IS NOT NULL AND r.max_volume_cm3 IS NOT NULL AND p.weight_grams<=r.max_weight_grams AND p.volume_cm3<=r.max_volume_cm3
 WHERE p.id=prep_uuid AND app_private.delivery_paid(o.id) AND so.status IN ('confirmed','preparing','ready')
 AND p.ready_at<=clock_timestamp() AND p.pickup_until>clock_timestamp() AND clock_timestamp()+v.eta_minutes*interval '1 minute'<=p.deliver_by
 AND EXISTS(SELECT 1 FROM public.delivery_coverage x WHERE x.service_id=v.id AND x.active AND x.pickup AND x.emirate::text=p.pickup_snapshot->>'emirate' AND x.area_code=p.pickup_snapshot->>'area_code')
 AND EXISTS(SELECT 1 FROM public.delivery_coverage x WHERE x.service_id=v.id AND x.active AND x.dropoff AND x.emirate::text=o.delivery_address_snapshot->>'emirate' AND x.area_code=o.delivery_address_snapshot->>'area_code')
 AND app_private.delivery_hours_cover(c.hours,clock_timestamp(),clock_timestamp()+v.eta_minutes*interval '1 minute') AND app_private.delivery_hours_cover(v.hours,clock_timestamp(),clock_timestamp()+v.eta_minutes*interval '1 minute')
 AND c.capacity_daily IS NOT NULL AND v.capacity_daily IS NOT NULL
 AND (SELECT count(*) FROM public.delivery_assignments a WHERE a.company_id=c.id AND a.superseded_at IS NULL AND (a.assigned_at AT TIME ZONE 'Asia/Dubai')::date=(clock_timestamp() AT TIME ZONE 'Asia/Dubai')::date AND NOT EXISTS(SELECT 1 FROM public.shipments reserved WHERE reserved.id=a.shipment_id AND reserved.seller_order_id=p.seller_order_id) AND (a.offer_status='accepted' OR (a.offer_status='offered' AND a.expires_at>clock_timestamp())))<c.capacity_daily
 AND (SELECT count(*) FROM public.delivery_assignments a WHERE a.service_id=v.id AND a.superseded_at IS NULL AND (a.assigned_at AT TIME ZONE 'Asia/Dubai')::date=(clock_timestamp() AT TIME ZONE 'Asia/Dubai')::date AND NOT EXISTS(SELECT 1 FROM public.shipments reserved WHERE reserved.id=a.shipment_id AND reserved.seller_order_id=p.seller_order_id) AND (a.offer_status='accepted' OR (a.offer_status='offered' AND a.expires_at>clock_timestamp())))<v.capacity_daily
$$;
CREATE OR REPLACE FUNCTION public.sanaa_delivery_read(request jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); platform boolean:=app_private.permitted('delivery.manage'); view_name text:=request->>'view';
 page_no integer:=greatest(0,least(coalesce((request->>'page')::integer,0),10000)); page_size integer:=25; filter_name text:=coalesce(request->>'filter','all');
 target uuid:=nullif(request->>'id','')::uuid; company uuid:=nullif(request->>'company_id','')::uuid; result_rows jsonb; total bigint; detail jsonb; prep uuid; live boolean; pending_offer boolean; finance boolean; own_history jsonb;
BEGIN
 IF actor IS NULL OR NOT app_private.active_user() THEN RAISE EXCEPTION 'delivery_forbidden' USING errcode='42501'; END IF;
 IF view_name='access' THEN
  RETURN jsonb_build_object('platform',platform,'memberships',(SELECT coalesce(jsonb_agg(jsonb_build_object('company_id',m.company_id,'name',c.name_ar,'role',m.scoped_role,'available',c.active AND c.approval_status='approved' AND m.scoped_role IN ('company_admin','operations','dispatcher')) ORDER BY c.name_ar,m.id),'[]') FROM public.delivery_operators m JOIN public.delivery_companies c ON c.id=m.company_id WHERE m.user_id=actor AND m.active));
 END IF;
 IF view_name IN ('companies','company','orders','order','candidates') AND NOT platform THEN RAISE EXCEPTION 'delivery_forbidden' USING errcode='42501'; END IF;
 IF view_name='companies' THEN
  SELECT count(*) INTO total FROM public.delivery_companies;
  SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') INTO result_rows FROM (SELECT id,name_ar,approval_status,active,capacity_daily FROM public.delivery_companies ORDER BY created_at DESC,id LIMIT page_size OFFSET page_no*page_size)x;
 ELSIF view_name='company' THEN
  SELECT to_jsonb(c) INTO detail FROM public.delivery_companies c WHERE id=target;
  IF detail IS NULL THEN RAISE EXCEPTION 'delivery_not_found'; END IF;
  RETURN jsonb_build_object('company',detail,'members',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT id,user_id,scoped_role,active FROM public.delivery_operators WHERE company_id=target ORDER BY id LIMIT 100)x),
   'services',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT * FROM public.delivery_services WHERE company_id=target ORDER BY created_at DESC LIMIT 100)x),
   'contracts',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT * FROM public.delivery_contracts WHERE company_id=target ORDER BY version DESC LIMIT 100)x),
   'coverage',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT dc.* FROM public.delivery_coverage dc JOIN public.delivery_services v ON v.id=dc.service_id WHERE v.company_id=target ORDER BY dc.id LIMIT 100)x),
   'rates',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') FROM (SELECT r.* FROM public.delivery_rate_cards r JOIN public.delivery_services v ON v.id=r.service_id WHERE v.company_id=target ORDER BY r.created_at DESC LIMIT 100)x));
 ELSIF view_name='orders' THEN
  SELECT count(*) INTO total FROM public.seller_orders so WHERE so.status IN ('confirmed','preparing','ready') AND app_private.delivery_paid(so.order_id) AND NOT EXISTS(SELECT 1 FROM public.shipments s WHERE s.seller_order_id=so.id);
  SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') INTO result_rows FROM (SELECT so.id,so.order_id,so.store_id,so.status,so.created_at,st.name_ar store_name FROM public.seller_orders so JOIN public.stores st ON st.id=so.store_id WHERE so.status IN ('confirmed','preparing','ready') AND app_private.delivery_paid(so.order_id) AND NOT EXISTS(SELECT 1 FROM public.shipments s WHERE s.seller_order_id=so.id) ORDER BY so.created_at DESC,so.id LIMIT page_size OFFSET page_no*page_size)x;
 ELSIF view_name='order' THEN
  SELECT jsonb_build_object('id',so.id,'status',so.status,'order_id',o.id,'paid',app_private.delivery_paid(o.id),'customer_delivery_minor',o.delivery_minor,'currency',o.currency,'dropoff',o.delivery_address_snapshot,'store_name',st.name_ar) INTO detail FROM public.seller_orders so JOIN public.orders o ON o.id=so.order_id JOIN public.stores st ON st.id=so.store_id WHERE so.id=target;
  IF detail IS NULL THEN RAISE EXCEPTION 'delivery_not_found'; END IF;
  RETURN jsonb_build_object('order',detail,'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.product_name_snapshot,'quantity',i.quantity,'shipping_class',p.shipping_class)),'[]') FROM public.order_items i JOIN public.products p ON p.id=i.product_id WHERE i.seller_order_id=target),'preparation',(SELECT to_jsonb(p) FROM public.delivery_order_preparations p WHERE p.seller_order_id=target));
 ELSIF view_name='candidates' THEN
  SELECT id INTO prep FROM public.delivery_order_preparations WHERE seller_order_id=target;
  SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]') INTO result_rows FROM (SELECT * FROM app_private.delivery_candidates(prep) ORDER BY company_name,service_id LIMIT 100)x;
  RETURN jsonb_build_object('rows',result_rows,'hours_required',true);
 ELSIF view_name IN ('shipments','shipment','dashboard') THEN
  IF NOT platform AND (company IS NULL OR NOT app_private.delivery_member(company)) THEN
   IF EXISTS(SELECT 1 FROM public.delivery_operators m WHERE m.company_id=company AND m.user_id=actor AND m.active AND m.scoped_role='driver') THEN RAISE EXCEPTION 'delivery_driver_unavailable' USING errcode='42501'; END IF;
   RAISE EXCEPTION 'delivery_forbidden' USING errcode='42501';
  END IF;
  finance:=platform OR app_private.delivery_member(company,true);
  IF view_name='dashboard' THEN
   RETURN jsonb_build_object('total',(SELECT count(DISTINCT a.shipment_id) FROM public.delivery_assignments a WHERE a.company_id=company),
   'offered',(SELECT count(*) FROM public.delivery_assignments a WHERE a.company_id=company AND a.superseded_at IS NULL AND a.offer_status='offered' AND a.expires_at>clock_timestamp()),
   'expired',(SELECT count(*) FROM public.delivery_assignments a WHERE a.company_id=company AND a.superseded_at IS NULL AND a.offer_status='offered' AND (a.expires_at IS NULL OR a.expires_at<=clock_timestamp())),
   'accepted',(SELECT count(*) FROM public.delivery_assignments a WHERE a.company_id=company AND a.superseded_at IS NULL AND a.offer_status='accepted'),
   'rejected',(SELECT count(*) FROM public.delivery_assignments a WHERE a.company_id=company AND a.offer_status='rejected'));
  END IF;
  IF view_name='shipment' THEN
   IF NOT EXISTS(SELECT 1 FROM public.shipments s WHERE s.id=target AND (platform OR EXISTS(SELECT 1 FROM public.delivery_assignments a WHERE a.shipment_id=s.id AND a.company_id=company))) THEN RAISE EXCEPTION 'delivery_not_found'; END IF;
   live:=platform OR app_private.delivery_live_work(target,company);
   pending_offer:=platform OR EXISTS(SELECT 1 FROM public.delivery_assignments a WHERE a.shipment_id=target AND a.company_id=company AND a.superseded_at IS NULL AND a.offer_status='offered' AND a.expires_at>clock_timestamp());
   SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'company_id',a.company_id,'company_name',c.name_ar,'service_id',a.service_id,
   'status',CASE WHEN a.offer_status='rejected' THEN 'rejected' WHEN a.superseded_at IS NOT NULL THEN 'superseded' WHEN a.offer_status='offered' AND (a.expires_at IS NULL OR a.expires_at<=clock_timestamp()) THEN 'expired' ELSE a.offer_status END,
   'expires_at',a.expires_at,'response_reason',a.response_reason,'assigned_at',a.assigned_at,'responded_at',a.responded_at,
   'carrier_gross_minor',CASE WHEN finance THEN (a.reason_snapshot->'approved_quote'->>'carrier_gross_minor')::bigint END) ORDER BY a.assigned_at DESC),'[]') INTO own_history
   FROM public.delivery_assignments a JOIN public.delivery_companies c ON c.id=a.company_id WHERE a.shipment_id=target AND (platform OR a.company_id=company);
   IF NOT live AND NOT pending_offer THEN
    RETURN jsonb_build_object('shipment',jsonb_build_object('id',target,'historical',true),'items','[]'::jsonb,'assignments',own_history);
   END IF;
   SELECT jsonb_build_object('id',s.id,'status',s.status,'historical',false,'seller_order_id',CASE WHEN platform THEN s.seller_order_id END,
   'pickup',jsonb_build_object('emirate',s.pickup_snapshot->>'emirate','area_code',s.pickup_snapshot->>'area_code','address_lines',CASE WHEN live THEN s.pickup_snapshot->>'address_lines' END,'phone',CASE WHEN live THEN s.pickup_snapshot->>'phone' END,'recipient_name',CASE WHEN live THEN s.pickup_snapshot->>'recipient_name' END),
   'dropoff',jsonb_build_object('emirate',s.dropoff_snapshot->>'emirate','area_code',s.dropoff_snapshot->>'area_code','address_lines',CASE WHEN live THEN s.dropoff_snapshot->>'address_lines' END,'recipient_name',CASE WHEN live THEN s.dropoff_snapshot->>'recipient_name' END,'phone',CASE WHEN live THEN s.dropoff_snapshot->>'phone' END),
   'carrier_gross_minor',CASE WHEN finance THEN s.carrier_gross_minor END,'currency',s.currency,'promised_at',s.promised_at) INTO detail FROM public.shipments s WHERE s.id=target;
   RETURN jsonb_build_object('shipment',detail,'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',i.product_name_snapshot,'quantity',si.quantity)),'[]') FROM public.shipment_items si JOIN public.order_items i ON i.id=si.order_item_id WHERE si.shipment_id=target),'assignments',own_history);
  END IF;
  IF filter_name NOT IN ('all','unassigned','offered','accepted','expired','rejected') OR (NOT platform AND filter_name='unassigned') THEN RAISE EXCEPTION 'delivery_invalid_input'; END IF;
  WITH queue AS (
   SELECT s.id,CASE WHEN platform OR app_private.delivery_live_work(s.id,company) OR EXISTS(SELECT 1 FROM public.delivery_assignments a WHERE a.shipment_id=s.id AND a.company_id=company AND a.superseded_at IS NULL AND a.offer_status='offered' AND a.expires_at>clock_timestamp()) THEN s.status::text ELSE 'historical' END status,
    (SELECT CASE WHEN a.offer_status='rejected' THEN 'rejected' WHEN a.superseded_at IS NOT NULL THEN 'superseded' WHEN a.offer_status='offered' AND (a.expires_at IS NULL OR a.expires_at<=clock_timestamp()) THEN 'expired' ELSE a.offer_status END FROM public.delivery_assignments a WHERE a.shipment_id=s.id AND (platform OR a.company_id=company) ORDER BY a.assigned_at DESC,a.id LIMIT 1) offer_state,
    NOT EXISTS(SELECT 1 FROM public.delivery_assignments a WHERE a.shipment_id=s.id AND a.superseded_at IS NULL AND (a.offer_status='accepted' OR (a.offer_status='offered' AND a.expires_at>clock_timestamp()))) AND s.status IN ('pending','allocated') unassigned,
    s.created_at FROM public.shipments s WHERE platform OR EXISTS(SELECT 1 FROM public.delivery_assignments a WHERE a.shipment_id=s.id AND a.company_id=company)
  ), filtered AS (SELECT * FROM queue WHERE filter_name='all' OR (filter_name='unassigned' AND unassigned) OR offer_state=filter_name), paged AS (SELECT id,status,offer_state,created_at FROM filtered ORDER BY created_at DESC,id LIMIT page_size OFFSET page_no*page_size)
  SELECT (SELECT count(*) FROM filtered),(SELECT coalesce(jsonb_agg(to_jsonb(paged)),'[]') FROM paged) INTO total,result_rows;
 ELSE RAISE EXCEPTION 'delivery_invalid_input'; END IF;
 RETURN jsonb_build_object('rows',result_rows,'total',total,'page',page_no,'page_size',page_size,'server_time',clock_timestamp());
END $$;
REVOKE ALL ON FUNCTION public.sanaa_delivery_read(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sanaa_delivery_read(jsonb) TO authenticated;
