import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PhasesSection } from "@/components/crusade/PhasesSection";
import type { Crusade } from "@/types";

const player = (googleId: string, name: string) =>
  ({ user: { googleId, displayName: name }, role: "player" }) as Crusade["players"][number];
const pb = (id: string, a: string, b: string) => ({ id, sides: [[a], [b]], mission: "", where: "", when: "", note: "" });

const crusade = {
  id: "c1",
  players: [player("a", "Ana"), player("b", "Ben"), player("c", "Cy")],
  attachedRosters: [{ player: { googleId: "a" }, crusadeBanner: "Red Host", factionName: "Reds" }],
  battles: [],
  phases: [
    { id: "ph1", name: "One", text: "", start: "", end: "", planned: [pb("p1", "a", "b"), pb("p2", "b", "c")] },
    { id: "ph2", name: "Two", text: "", start: "", end: "", planned: [pb("p3", "b", "c")] },
  ],
} as unknown as Crusade;

const show = (me: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PhasesSection crusade={crusade} isGm={false} me={me} canRecord />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("Phases: planned battles", () => {
  it("shows your own games first, with forces, and can show them all", () => {
    show("a");
    expect(screen.getByText("Red Host v Ben")).toBeTruthy();
    expect(screen.queryByText("Ben v Cy")).toBeNull();
    expect(screen.getByText("None of yours in this phase.")).toBeTruthy();
    expect(screen.getAllByText("+1 other")).toHaveLength(2);
    // Your own battle can be recorded straight from its row.
    expect(screen.getByRole("link", { name: "Record Red Host v Ben" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show all games" }));
    expect(screen.getAllByText("Ben v Cy")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Show my games only" })).toBeTruthy();
  });

  it("shows every game to someone with none of their own", () => {
    show("zz");
    expect(screen.getAllByText("Ben v Cy")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Show all games" })).toBeNull();
  });
});
