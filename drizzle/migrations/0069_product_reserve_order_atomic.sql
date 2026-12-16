CREATE TABLE public.product_stock_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  user_id uuid NOT NULL,
  product_kind text NOT NULL CHECK (product_kind IN ('panel', 'sealed', 'videogame')),
  product_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_kind, product_id)
);
CREATE INDEX product_stock_reservations_product_idx
  ON public.product_stock_reservations (product_kind, product_id, expires_at);

GRANT ALL ON public.product_stock_reservations TO service_role;
ALTER TABLE public.product_stock_reservations ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.product_reserve_order(p_order uuid, p_user uuid, p_expires timestamptz)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  it record;
  available integer;
  reserved integer;
BEGIN
  FOR it IN
    SELECT split_part(card_id, ':', 1) AS kind,
           split_part(card_id, ':', 2)::uuid AS pid,
           sum(quantity)::integer AS qty,
           min(card_name) AS nm
    FROM public.order_items
    WHERE order_id = p_order
      AND card_id ~* '^(panel|sealed|videogame):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    GROUP BY 1, 2
    ORDER BY 1, 2
  LOOP
    available := NULL;
    IF it.kind = 'panel' THEN
      SELECT stock INTO available FROM public.panels WHERE id = it.pid FOR UPDATE;
    ELSIF it.kind = 'sealed' THEN
      SELECT stock INTO available FROM public.sealed_products WHERE id = it.pid FOR UPDATE;
    ELSE
      SELECT stock INTO available FROM public.videogames WHERE id = it.pid FOR UPDATE;
    END IF;
    IF available IS NULL THEN
      RAISE EXCEPTION 'Estoque insuficiente para %', it.nm;
    END IF;
    SELECT coalesce(sum(quantity), 0) INTO reserved
    FROM public.product_stock_reservations
    WHERE product_kind = it.kind AND product_id = it.pid
      AND order_id <> p_order AND expires_at > now();
    IF available - reserved < it.qty THEN
      RAISE EXCEPTION 'Estoque insuficiente para %', it.nm;
    END IF;
    INSERT INTO public.product_stock_reservations (order_id, user_id, product_kind, product_id, quantity, expires_at)
    VALUES (p_order, p_user, it.kind, it.pid, it.qty, p_expires)
    ON CONFLICT (order_id, product_kind, product_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, expires_at = EXCLUDED.expires_at, user_id = EXCLUDED.user_id;
  END LOOP;
END
$function$;

REVOKE ALL ON FUNCTION public.product_reserve_order(uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.product_reserve_order(uuid, uuid, timestamptz) TO service_role;