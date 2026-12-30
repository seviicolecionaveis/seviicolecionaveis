DO $migration$
DECLARE
 definition text;
 old_guard text := 'OR fin IS NULL OR fin NOT IN (''Normal'',''Foil'',''Reverse Foil'',''Promo'') OR cond IS NULL OR cond NOT IN (''NM'',''SP'',''MP'',''HP'')';
BEGIN
 definition := pg_get_functiondef('public.confirm_card_scanner_batch(uuid,jsonb)'::regprocedure);
 IF strpos(definition, old_guard) = 0 THEN
  RAISE EXCEPTION 'Scanner attribute validation changed; inspect before migrating.';
 END IF;
 -- The existing enum casts reject values outside the store catalog; keep null validation.
 EXECUTE replace(definition, old_guard, 'OR fin IS NULL OR cond IS NULL');
END;
$migration$;