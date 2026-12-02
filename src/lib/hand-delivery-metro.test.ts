import { describe, it, expect } from "vitest";
import { handDeliveryFeeCents, isHandDeliveryArea } from "./hand-delivery";

describe("entrega em mãos — área e taxa", () => {
  it("Aracaju cobra R$15", () => expect(handDeliveryFeeCents({ city: "Aracaju", state: "SE", cep: "49010000" })).toBe(1500));
  it("Barra dos Coqueiros cobra R$25", () => expect(handDeliveryFeeCents({ city: "Barra dos Coqueiros", state: "SE", cep: "49140000" })).toBe(2500));
  it("Marcos Freire 1 e 2 cobram R$25", () => {
    for (const n of ["Marcos Freire I", "Marcos Freire II", "Conjunto Marcos Freire 2", "marcos freire"])
      expect(handDeliveryFeeCents({ city: "Nossa Senhora do Socorro", state: "SE", neighborhood: n })).toBe(2500);
  });
  it("outros bairros de Socorro e Marcos Freire 3 ficam fora", () => {
    expect(isHandDeliveryArea({ city: "Nossa Senhora do Socorro", state: "SE", neighborhood: "Taiçoca" })).toBe(false);
    expect(isHandDeliveryArea({ city: "Nossa Senhora do Socorro", state: "SE", neighborhood: "Marcos Freire III" })).toBe(false);
  });
  it("outras cidades ficam fora", () => expect(handDeliveryFeeCents({ city: "Lagarto", state: "SE" })).toBeNull());
});
