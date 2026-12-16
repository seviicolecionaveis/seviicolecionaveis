import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const LineSchema = z.object({
  id: z.string().min(1).max(700),
  cardId: z.string().min(1).max(500),
  name: z.string().min(1).max(300),
  collection: z.string().max(200).nullable().optional(),
  number: z.string().max(50).nullable().optional(),
  finish: z.string().max(60),
  language: z.string().max(60),
  condition: z.string().max(20).nullable().optional(),
});

/** Estoque e preço atuais de cada linha do carrinho (leitura pública do catálogo, sem dados de clientes). */
export const checkCart = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ lines: z.array(LineSchema).max(500) }).parse(data))
  .handler(async ({ data }) => {
    const { checkCartLinesServer, optionalUserId } = await import("./cart-check.server");
    return { lines: await checkCartLinesServer(data.lines, await optionalUserId()) };
  });

/** Opções em estoque com o mesmo nome de um item do carrinho. */
export const findCartAlternatives = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ line: LineSchema.extend({ unitPrice: z.number().min(0).max(100000) }) }).parse(data))
  .handler(async ({ data }) => {
    const { findAlternativesServer, optionalUserId } = await import("./cart-check.server");
    return { options: await findAlternativesServer(data.line, await optionalUserId()) };
  });
