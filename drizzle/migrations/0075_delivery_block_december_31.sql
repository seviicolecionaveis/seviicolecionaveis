CREATE OR REPLACE FUNCTION public.is_delivery_day_allowed(p_day date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $fn$
  SELECT CASE
    WHEN p_day = date '2026-12-31' THEN false
    WHEN p_day = ANY (public.delivery_override_days()) THEN true
    WHEN p_day BETWEEN (SELECT min(d) FROM unnest(public.delivery_override_days()) d)
                   AND (SELECT max(d) FROM unnest(public.delivery_override_days()) d) THEN false
    ELSE extract(isodow FROM p_day) = 4
  END;
$fn$;