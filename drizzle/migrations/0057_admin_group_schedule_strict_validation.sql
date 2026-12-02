DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.fulfillment_apply(uuid[],jsonb,text,uuid,uuid,boolean)'::regprocedure);
 IF strpos(definition,'IF NOT is_admin OR p_historical THEN')=0 THEN RAISE EXCEPTION 'Confirmação administrativa inesperada'; END IF;
 definition:=replace(definition,'IF NOT is_admin OR p_historical THEN','IF NOT is_admin OR p_historical IS DISTINCT FROM false THEN');
 EXECUTE definition;
END $migration$;