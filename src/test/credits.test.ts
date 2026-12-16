import { describe, expect, it } from "vitest";

import { canSpendCredits, creditCostForDuration, FREE_CREDIT_SECONDS } from "@/lib/credits";

describe("credit rules", () => {
  it("gives each new user exactly 60 free seconds", () => {
    expect(FREE_CREDIT_SECONDS).toBe(60);
  });

  it("allows a 60-second video with the free allowance", () => {
    expect(canSpendCredits(60, false, 60)).toBe(true);
  });

  it("rejects a video that costs one second more than the balance", () => {
    expect(canSpendCredits(60, false, 61)).toBe(false);
  });

  it("allows admins to run a video with a zero balance", () => {
    expect(canSpendCredits(0, true, 3600)).toBe(true);
  });

  it("rounds video duration up to whole seconds", () => {
    expect(creditCostForDuration(60.01)).toBe(61);
  });
});
