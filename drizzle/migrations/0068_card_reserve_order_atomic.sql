CREATE OR REPLACE FUNCTION public.card_reserve_order(p_order uuid, p_user uuid, p_expires timestamptz)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  it record;
  c record;
  reserved integer;
BEGIN
  FOR it IN
    SELECT card_id::uuid AS cid, sum(quantity)::integer AS qty, min(card_name) AS nm
    FROM public.order_items
    WHERE order_id = p_order
      AND card_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND finish IS DISTINCT FROM 'Ímã'
    GROUP BY 1
    ORDER BY 1
  LOOP
    SELECT id, stock, event_reserved INTO c FROM public.cards WHERE id = it.cid FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Estoque insuficiente para %', it.nm;
    END IF;
    SELECT coalesce(sum(quantity), 0) INTO reserved
    FROM public.stock_reservations
    WHERE card_id = it.cid AND order_id IS DISTINCT FROM p_order AND expires_at > now();
    IF c.stock - c.event_reserved - reserved < it.qty THEN
      RAISE EXCEPTION 'Estoque insuficiente para %', it.nm;
    END IF;
    DELETE FROM public.stock_reservations WHERE order_id = p_order AND card_id = it.cid;
    INSERT INTO public.stock_reservations (user_id, order_id, card_id, quantity, expires_at)
    VALUES (p_user, p_order, it.cid, it.qty, p_expires);
  END LOOP;
END
$function$;

REVOKE ALL ON FUNCTION public.card_reserve_order(uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.card_reserve_order(uuid, uuid, timestamptz) TO service_role;