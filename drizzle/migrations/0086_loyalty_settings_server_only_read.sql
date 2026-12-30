-- Loyalty rules are served by the site's server and by SECURITY DEFINER functions;
-- no browser or app client needs to read the table directly.
DROP POLICY IF EXISTS "fidelidade: regras publicas" ON public.loyalty_settings;
REVOKE SELECT ON public.loyalty_settings FROM anon, authenticated, public;
GRANT ALL ON public.loyalty_settings TO service_role;