CREATE OR REPLACE FUNCTION public.delivery_override_days()
RETURNS date[]
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $fn$
  SELECT ARRAY[date '2026-12-21', date '2026-12-28'];
$fn$;

CREATE OR REPLACE FUNCTION public.is_delivery_day_allowed(p_day date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $fn$
  SELECT CASE
    WHEN p_day = ANY (public.delivery_override_days()) THEN true
    WHEN p_day BETWEEN (SELECT min(d) FROM unnest(public.delivery_override_days()) d)
                   AND (SELECT max(d) FROM unnest(public.delivery_override_days()) d) THEN false
    ELSE extract(isodow FROM p_day) = 4
  END;
$fn$;

GRANT EXECUTE ON FUNCTION public.delivery_override_days() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_delivery_day_allowed(date) TO anon, authenticated, service_role;