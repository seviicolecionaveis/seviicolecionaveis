import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const mocks = vi.hoisted(() => ({ adminRpc: vi.fn(), callerRpc: vi.fn(), read: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: mocks.adminRpc, from: () => ({ select: () => ({
    in: mocks.read, eq: () => ({ order: async () => ({ data: [] }) }),
  }) }) },
}));
vi.mock("./fulfillment-alerts.server", () => ({ notifyFulfillmentChange: vi.fn() }));
import { applyGroup } from "./fulfillment-groups.server";

const caller = { rpc: mocks.callerRpc } as unknown as SupabaseClient<Database>;
const ids = ["6440e21b-8830-4fcd-956e-e2c965b1c9e0"];
const data = { shipping_method: "arrange", schedule_kind: "delivery", scheduled_at: "2026-12-03T22:00:00Z", group_shipping_cents: 2500 };
describe("admin group confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.read.mockResolvedValue({ data: [] });
    mocks.callerRpc.mockResolvedValue({ data: { group_id: "group" }, error: null });
  });
  it("uses the caller JWT and forwards the reason, without historical bypass", async () => {
    await applyGroup(ids, data, "00000000-0000-4000-8000-000000000001", {
      source: "admin", callerClient: caller, exceptionReason: "Combinado pelo WhatsApp", notifyClient: false,
    });
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(mocks.callerRpc).toHaveBeenCalledWith("fulfillment_apply", expect.objectContaining({
      p_ids: ids, p_historical: false,
      p_data: { ...data, admin_exception_reason: "Combinado pelo WhatsApp" },
    }));
  });
  it("never falls back to a privileged writer when the admin session is missing", async () => {
    await expect(applyGroup(ids, data, "operation", { source: "admin" })).rejects.toThrow("Sessão administrativa necessária");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(mocks.callerRpc).not.toHaveBeenCalled();
  });
  it("propagates a revoked-admin denial rather than retrying with privilege", async () => {
    mocks.callerRpc.mockResolvedValue({ data: null, error: { message: "Acesso negado" } });
    await expect(applyGroup(ids, data, "operation", { source: "admin", callerClient: caller })).rejects.toThrow("Acesso negado");
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });
});