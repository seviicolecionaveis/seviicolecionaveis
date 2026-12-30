import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scannerBatchSchema, scannerDefaultsSchema } from "./card-scanner";

export const scanCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ image: z.string().max(3_000_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/), defaults: scannerDefaultsSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("Acesso restrito a administradores.");
    const { readScannerImage, findScannerCards, scannerTcgLookup } = await import("./card-scanner.server");
    const reading = await readScannerImage(data.image);
    const local = await findScannerCards(context.supabase, reading, data.defaults);
    // Never query an external card catalog when the local catalog has candidates.
    const external = local.candidates.length ? null : await scannerTcgLookup(reading, data.defaults.language);
    return { reading, ...local, external };
  });
/** Local OCR path: no image leaves the browser and no AI is called. */
export const resolveScannerCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    number: z.string().max(20).regex(/^[A-Za-z0-9]{1,6}\/[A-Za-z0-9]{1,6}$/), setCode: z.string().max(6).regex(/^[A-Za-z0-9]*$/),
    confidence: z.number().min(0).max(1), external: z.boolean(), defaults: scannerDefaultsSchema,
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("Acesso restrito a administradores.");
    const { findScannerCardsByNumber, scannerTcgLookup } = await import("./card-scanner.server");
    const reading = { name: "", number: data.number, collection: data.setCode, confidence: data.confidence };
    const local = await findScannerCardsByNumber(context.supabase, data, data.defaults);
    // TCGdex only without local candidates, and only when no AI reading will follow.
    const external = data.external && !local.candidates.length ? await scannerTcgLookup(reading, data.defaults.language) : null;
    return { reading, ...local, external };
  });
export const searchScannerCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ name: z.string().max(200), number: z.string().max(40), collection: z.string().max(200), defaults: scannerDefaultsSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("Acesso restrito a administradores.");
    const { findScannerCards, scannerTcgLookup } = await import("./card-scanner.server");
    const reading = { ...data, confidence: 1 };
    const local = await findScannerCards(context.supabase, reading, data.defaults);
    const external = local.candidates.length ? null : await scannerTcgLookup(reading, data.defaults.language);
    return { reading, ...local, external };
  });
export const confirmScannerBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => scannerBatchSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("confirm_card_scanner_batch", { p_id: data.batchId, p_rows: data.rows });
    if (error) throw new Error(error.message);
    return z.object({ units: z.number(), created: z.number(), lines: z.number() }).parse(result);
  });
