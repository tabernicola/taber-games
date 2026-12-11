import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { updateProfileName } from "./profile";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: vi.fn() },
}));

const mockFrom = vi.mocked(supabase.from);

beforeEach(() => {
  mockFrom.mockReset();
});

describe("updateProfileName", () => {
  it("updates only the owner profile and never rewrites existing scores", async () => {
    const saved = { id: "user-1", display_name: "Taber" };
    const single = vi.fn().mockResolvedValue({ data: saved, error: null });
    const select = vi.fn().mockReturnValue({ single });
    const eq = vi.fn().mockReturnValue({ select });
    const update = vi.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ update } as never);

    await expect(updateProfileName("user-1", "  Taber  ")).resolves.toEqual(saved);

    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith("profiles");
    expect(update).toHaveBeenCalledWith({
      display_name: "Taber",
      updated_at: expect.any(String),
    });
    expect(eq).toHaveBeenCalledWith("id", "user-1");
  });
});
