CREATE TABLE public.schedule_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  order_id uuid NOT NULL,
  group_id uuid,
  operation_key uuid,
  admin_id uuid NOT NULL,
  admin_email text,
  rules text[] NOT NULL CHECK (cardinality(rules) > 0),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 300),
  previous_value text,
  new_value text,
  mode text,
  scheduled_at timestamptz,
  source text NOT NULL,
  affected_count integer NOT NULL DEFAULT 1
);
CREATE INDEX schedule_exceptions_order_idx ON public.schedule_exceptions(order_id);
CREATE INDEX schedule_exceptions_created_idx ON public.schedule_exceptions(created_at DESC);
GRANT SELECT ON public.schedule_exceptions TO authenticated;
GRANT SELECT, INSERT ON public.schedule_exceptions TO service_role;
ALTER TABLE public.schedule_exceptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read schedule exceptions" ON public.schedule_exceptions
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.schedule_exceptions_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Exceções de agendamento não podem ser alteradas ou apagadas'; END $$;
CREATE TRIGGER schedule_exceptions_no_change BEFORE UPDATE OR DELETE ON public.schedule_exceptions
  FOR EACH ROW EXECUTE FUNCTION public.schedule_exceptions_immutable();