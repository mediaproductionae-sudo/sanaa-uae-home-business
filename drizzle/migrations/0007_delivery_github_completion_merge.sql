-- Incremental merge of GitHub 1d9a87f on top of the already-applied scoped privacy/hours migration.
-- Keep that migration and its stronger company AND service continuous hours checks unchanged.
DO $merge$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('app_private.delivery_candidates(uuid)'::regprocedure) INTO definition;
 IF position('WHERE p.id=prep_uuid AND app_private.delivery_paid(o.id)' IN definition)=0 THEN
  RAISE EXCEPTION 'Unexpected delivery_candidates definition; refusing to replace it';
 END IF;
 definition:=replace(definition,
  'WHERE p.id=prep_uuid AND app_private.delivery_paid(o.id)',
  'WHERE p.id=prep_uuid AND app_private.delivery_paid(o.id)
 AND k.fixed_minor::numeric+floor(((r.base_minor + ceil(p.weight_grams::numeric/1000)::bigint*r.per_kg_minor + ceil(p.volume_cm3::numeric/r.volume_unit_cm3)::bigint*r.per_volume_unit_minor + r.special_handling_minor+r.disclosed_surcharge_minor)::numeric*k.rate_bps+5000)/10000)<=(r.base_minor + ceil(p.weight_grams::numeric/1000)::bigint*r.per_kg_minor + ceil(p.volume_cm3::numeric/r.volume_unit_cm3)::bigint*r.per_volume_unit_minor + r.special_handling_minor+r.disclosed_surcharge_minor)');
 IF position('delivery_hours_cover(c.hours' IN definition)=0 OR position('delivery_hours_cover(v.hours' IN definition)=0 THEN
  RAISE EXCEPTION 'Required company/service continuous hours protection is missing';
 END IF;
 EXECUTE definition;
 SELECT pg_get_functiondef('public.sanaa_delivery_command(uuid,jsonb)'::regprocedure) INTO definition;
 IF position('pg_advisory_xact_lock(741005)' IN definition)=0 OR position('app_private.delivery_member(a.company_id,true)' IN definition)=0 THEN
  RAISE EXCEPTION 'Unexpected delivery command authorization; refusing to replace it';
 END IF;
 definition:=replace(definition,'now()','clock_timestamp()');
 definition:=replace(definition,'jsonb_typeof(d)<>''object''','jsonb_typeof(d) IS DISTINCT FROM ''object''');
 EXECUTE definition;
END $merge$;
REVOKE ALL ON FUNCTION app_private.delivery_candidates(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sanaa_delivery_command(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sanaa_delivery_command(uuid,jsonb) TO authenticated;