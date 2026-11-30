/**
 * Roster export: a New Recruit list file (.ros), and a JSON backup.
 *
 * New Recruit only opens a list whose units, weapons and settings carry
 * its catalogue ids. This app keeps those ids when a list is imported
 * (list-source.ts), so the export rebuilds the list New Recruit gave,
 * brought up to date from the force:
 *   - units removed here are left out; points, names and ranks follow
 *     the force; the Warlord follows the force where the list allows;
 *   - XP, battle tallies, supply limit and requisition points are
 *     written into New Recruit's own Crusade entries where the list has
 *     them; honours and scars removed here are dropped;
 *   - every unit carries a crusade summary in its notes, which covers
 *     whatever New Recruit's entries can't (wargear changed here, new
 *     honours and scars).
 * A force (or unit) that never came from a New Recruit list has no ids,
 * so it can't be exported this way.
 */

import { kids, listNodeToXml, type ListNode } from "@/lib/import/list-source";
import { withoutRank } from "@/lib/import/roster-import";
import { isWarlord } from "@/lib/utils/warlord";
import { enhancementOf, gearOf, isEnhancementGroup } from "@/lib/utils/enhancement";
import type { CrusadeCard, PlayerRoster } from "@/types";

const PTS_TYPE_ID = "51b2-306e-1021-d207";

function crusadeNotes(u: CrusadeCard): string {
  const parts = [
    `Rank: ${u.rank} (${u.experiencePoints} XP)`,
    `Battles: ${u.battlesPlayed} played, ${u.battlesSurvived} survived`,
    `Enemies destroyed: ${u.enemiesDestroyed}`,
  ];
  if (u.battleHonours.length > 0) {
    parts.push(`Honours: ${u.battleHonours.map((h) => h.name).join(", ")}`);
  }
  if (u.battleScars.length > 0) {
    parts.push(`Scars: ${u.battleScars.map((s) => s.name).join(", ")}`);
  }
  const enh = enhancementOf(u);
  if (enh) parts.push(`Enhancement: ${enh}`);
  const gear = gearOf(u);
  if (gear.length > 0) {
    parts.push(`Equipment: ${gear.join(", ")}`);
  }
  return parts.join(" · ");
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const is = (re: RegExp, s: string | undefined) => re.test((s ?? "").trim());
const isCrusade = (n: ListNode) => is(/^crusade(::|$)/i, n.a.group);
const isWarlordEntry = (n: ListNode) =>
  !isCrusade(n) && (is(/^warlord$/i, n.a.name) || kids(n, "categories").some((c) => is(/^warlord$/i, c.a.name)));
const isPts = (c: ListNode) => is(/^(pts|points)$/i, c.a.name);

function setKids(n: ListNode, wrapper: string, list: ListNode[]): void {
  n.k = { ...n.k, [wrapper]: list };
  if (list.length === 0) delete n.k[wrapper];
}

/** Points on a node and everything under it. */
function points(n: ListNode): number {
  const own = kids(n, "costs").filter(isPts).reduce((s, c) => s + (Number(c.a.value) || 0), 0);
  return own + kids(n, "selections").reduce((s, c) => s + points(c), 0);
}

function setCost(n: ListNode, name: RegExp, value: number, fallback?: { name: string; typeId: string }): void {
  const costs = kids(n, "costs");
  const c = costs.find((x) => is(name, x.a.name));
  if (c) c.a.value = String(value);
  else if (fallback) setKids(n, "costs", [...costs, { a: { ...fallback, value: String(value) } }]);
}

/**
 * Bring a unit's Crusade entries into line with its card. Entries New
 * Recruit's list doesn't have can't be added (their ids are unknown),
 * so those stay in the unit's notes only.
 */
function syncCrusade(n: ListNode, u: CrusadeCard, warlord: boolean): void {
  const honours = new Set(u.battleHonours.map((h) => h.name.trim().toLowerCase()));
  const scars = new Set(u.battleScars.map((s) => s.name.trim().toLowerCase()));
  const tally = (name: string): number | undefined =>
    /^experience points$/i.test(name) ? u.experiencePoints
    : /^battles played$/i.test(name) ? u.battlesPlayed
    : /^battles survived$/i.test(name) ? u.battlesSurvived
    : /^enemy units destroyed$/i.test(name) ? u.enemiesDestroyed
    : undefined;

  const next: ListNode[] = [];
  for (const c of kids(n, "selections")) {
    if (isWarlordEntry(c) && !warlord) continue;
    if (!isCrusade(c)) {
      syncCrusade(c, u, warlord);
      next.push(c);
      continue;
    }
    const name = (c.a.name ?? "").trim();
    const path = (c.a.group ?? "").toLowerCase();
    const t = tally(name);
    if (t !== undefined) {
      if (t <= 0) continue;
      const before = Math.max(1, Number(c.a.number) || 1);
      c.a.number = String(t);
      // Costs such as "Crusade: Experience" count per entry taken.
      for (const cost of kids(c, "costs")) {
        const v = Number(cost.a.value) || 0;
        if (v) cost.a.value = String((v / before) * t);
      }
    } else if (path.includes("battle scars")) {
      if (!scars.has(name.toLowerCase())) continue;
    } else if (path.includes("battle honours")) {
      if (!honours.has(name.toLowerCase())) continue;
    }
    next.push(c);
  }
  setKids(n, "selections", next);
}

const RANK_SUFFIX = /\s*\((battle-ready|blooded|battle-hardened|heroic|legendary)\)\s*$/i;

/**
 * Drop an enhancement the card no longer has. A new one can't be added
 * (its id is unknown), so it stays in the unit's notes only.
 */
function syncEnhancement(n: ListNode, keep: string | undefined): void {
  const want = keep?.trim().toLowerCase();
  const next = kids(n, "selections").filter(
    (c) => !isEnhancementGroup(c.a.group) || (c.a.name ?? "").trim().toLowerCase() === want,
  );
  for (const c of next) syncEnhancement(c, keep);
  setKids(n, "selections", next);
}

function unitSelection(u: CrusadeCard, entry: ListNode): ListNode {
  const n = clone(entry);
  const listName = n.a.name ?? u.datasheetName;
  if (RANK_SUFFIX.test(listName)) n.a.name = `${withoutRank(listName)} (${u.rank})`;
  if (u.name.trim() && u.name.trim() !== withoutRank(listName).trim()) n.a.customName = u.name;
  else delete n.a.customName;
  n.a.customNotes = crusadeNotes(u);
  syncCrusade(n, u, isWarlord(u));
  syncEnhancement(n, enhancementOf(u));
  const diff = u.pointsCost - points(n);
  if (diff !== 0) {
    const own = kids(n, "costs").filter(isPts).reduce((s, c) => s + (Number(c.a.value) || 0), 0);
    setCost(n, /^(pts|points)$/i, Math.max(0, own + diff), { name: "pts", typeId: PTS_TYPE_ID });
  }
  return n;
}

/** Every selection id in a tree. */
function ids(n: ListNode, out = new Set<string>()): Set<string> {
  if (n.a.id) out.add(n.a.id);
  for (const list of Object.values(n.k ?? {})) for (const c of list) ids(c, out);
  return out;
}

/** Drop links to units that aren't in the file (a leader whose unit was removed). */
function pruneAssociations(n: ListNode, present: Set<string>): void {
  if (n.k?.associations) setKids(n, "associations", n.k.associations.filter((x) => present.has(x.a.to ?? "")));
  if (n.k?.incomingAssociations) {
    setKids(n, "incomingAssociations", n.k.incomingAssociations.filter((x) => present.has(x.a.from ?? "")));
  }
  for (const c of kids(n, "selections")) pruneAssociations(c, present);
  for (const f of kids(n, "forces")) pruneAssociations(f, present);
}

function freshId(): string {
  return Math.random().toString(36).slice(2, 9);
}

export interface RosExport {
  /** The .ros file. */
  xml: string;
  /** Units with no New Recruit ids, left out of the file. */
  left: CrusadeCard[];
}

/**
 * The force as a New Recruit list file, or null when the force was
 * never imported from New Recruit (so has no ids to export with).
 */
export function rosterToRos(roster: PlayerRoster): RosExport | null {
  const source = roster.listSource;
  if (!source || kids(source, "forces").length === 0) return null;
  const root = clone(source);
  const withEntry = roster.units.filter((u) => u.listEntry);
  const left = roster.units.filter((u) => !u.listEntry);
  if (withEntry.length === 0) return null;

  const byListId = new Map<string, CrusadeCard[]>();
  for (const u of withEntry) {
    const id = u.listEntry!.a.id ?? "";
    byListId.set(id, [...(byListId.get(id) ?? []), u]);
  }
  const used = new Set<string>();
  const placed = new Set<CrusadeCard>();
  const emit = (u: CrusadeCard): ListNode => {
    placed.add(u);
    const n = unitSelection(u, u.listEntry!);
    // The same list unit imported twice: give the copy its own id.
    if (n.a.id && used.has(n.a.id)) n.a.id = freshId();
    if (n.a.id) used.add(n.a.id);
    return n;
  };

  const forces = kids(root, "forces");
  forces.forEach((f) => {
    const out: ListNode[] = [];
    for (const s of kids(f, "selections")) {
      if (s.unit !== undefined) {
        for (const u of byListId.get(s.unit) ?? []) if (!placed.has(u)) out.push(emit(u));
        continue;
      }
      // The Order of Battle follows the force.
      if (is(/^order of battle$/i, s.a.name)) {
        for (const c of kids(s, "selections")) {
          if (is(/^supply limit$/i, c.a.name)) c.a.number = String(roster.supplyLimit);
          if (is(/^requisition points$/i, c.a.name)) c.a.number = String(roster.requisitionPoints);
        }
      }
      out.push(s);
    }
    setKids(f, "selections", out);
  });
  // Units from a later import of another list go in the first force.
  const rest = withEntry.filter((u) => !placed.has(u)).map(emit);
  if (rest.length) setKids(forces[0], "selections", [...kids(forces[0], "selections"), ...rest]);

  pruneAssociations(root, ids(root));
  const total = [...placed].reduce((s, u) => s + u.pointsCost, 0);
  setCost(root, /^(pts|points)$/i, total, { name: "pts", typeId: PTS_TYPE_ID });

  const xml = listNodeToXml(
    { ...root, a: { ...root.a, xmlns: "http://www.battlescribe.net/schema/rosterSchema" } },
    "roster",
  );
  return { xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}\n`, left };
}

/** Pretty-printed JSON of the full roster, doubles as a user backup. */
export function rosterToJson(roster: PlayerRoster): string {
  return JSON.stringify(roster, null, 2);
}

/** Trigger a browser download of a generated file. */
export function downloadFile(
  filename: string,
  mime: string,
  content: string,
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Filesystem-safe filename stem from the roster's display name. */
export function exportStem(roster: PlayerRoster): string {
  return (
    roster.factionName.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") ||
    roster.id
  );
}
