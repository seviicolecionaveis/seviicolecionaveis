DROP POLICY IF EXISTS "config: todos veem" ON public.app_store_config;
CREATE POLICY "config: logados veem" ON public.app_store_config
  FOR SELECT TO authenticated
  USING ((select auth.uid()) IS NOT NULL);