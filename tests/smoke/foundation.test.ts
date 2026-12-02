import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/constants";
import { MUSSY_TOKENS } from "@/lib/theme/tokens";

describe("Mussy foundation", () => {
  it("resolves workspace alias and app identity", () => {
    expect(APP_NAME).toBe("Mussy");
  });

  it("exposes radius design tokens", () => {
    expect(MUSSY_TOKENS.radii).toEqual({
      control: 8,
      card: 16,
      panel: 16,
      keycap: 6,
    });
  });
});
