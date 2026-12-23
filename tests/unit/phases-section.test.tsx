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

  it("only lets you record during the phase's dates", () => {
    const dated = {
      ...crusade,
      phases: [
        { ...crusade.phases![0], start: "2000-01-01", end: "2000-02-01" },
        { ...crusade.phases![1], id: "ph3", start: "2999-01-01", end: "2999-02-01", planned: [pb("p4", "a", "c")] },
        { ...crusade.phases![1], id: "ph4", start: "2000-01-01", end: "2999-02-01", planned: [pb("p5", "a", "b")] },
      ],
    } as unknown as Crusade;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <PhasesSection crusade={dated} isGm={false} me="a" canRecord />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const off = screen.getAllByRole("button", { name: "Record" });
    expect(off).toHaveLength(2);
    off.forEach((b) => expect((b as HTMLButtonElement).disabled).toBe(true));
    expect(off[1].getAttribute("title")).toMatch(/^This phase begins on/);
    expect(screen.getByRole("link", { name: "Record Red Host v Ben" }).className).toContain("btn-go");
  });

  it("folds a long phase story until it is opened", () => {
    const story = "A lone ship drifts out of the dark. ".repeat(12);
    const withStory = { ...crusade, phases: [{ ...crusade.phases![0], text: story }] } as unknown as Crusade;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <PhasesSection crusade={withStory} isGm={false} me="a" canRecord />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("phase-story").className).toContain("line-clamp-3");
    fireEvent.click(screen.getByRole("button", { name: "Read the full story" }));
    expect(screen.getByTestId("phase-story").className).not.toContain("line-clamp-3");
    expect(screen.getByRole("button", { name: "Show less" })).toBeTruthy();
  });
});
