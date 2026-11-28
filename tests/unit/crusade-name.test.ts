import { describe, expect, it } from "vitest";
import { crusadeName, namedInCrusade } from "@/lib/utils/stats";
import type { AttachedRoster } from "@/types";

const crusade = {
  players: [
    { user: { googleId: "a", email: "", displayName: "Red" } },
    { user: { googleId: "b", email: "", displayName: "  " } },
  ],
} as unknown as Parameters<typeof crusadeName>[0] & object;

describe("crusadeName", () => {
  it("uses the name the player joined the crusade with", () => {
    expect(crusadeName(crusade, { googleId: "a", displayName: "Account Name" })).toBe("Red");
  });
  it("falls back to the roster's name when the player has none or isn't listed", () => {
    expect(crusadeName(crusade, { googleId: "b", displayName: "Blue Account" })).toBe("Blue Account");
    expect(crusadeName(crusade, { googleId: "z", displayName: "Gone" })).toBe("Gone");
    expect(crusadeName(undefined, { googleId: "a", displayName: "Account Name" })).toBe("Account Name");
  });
  it("renames forces without changing the originals", () => {
    const force = { id: "r1", player: { googleId: "a", displayName: "Account Name" } } as unknown as AttachedRoster;
    const [named] = namedInCrusade(crusade, [force]);
    expect(named.player.displayName).toBe("Red");
    expect(force.player.displayName).toBe("Account Name");
  });
});
