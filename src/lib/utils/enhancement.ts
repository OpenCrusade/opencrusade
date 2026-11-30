import { kids, type ListNode } from "@/lib/import/list-source";
import type { CrusadeCard } from "@/types";
import { wargearOnly } from "./warlord";

/** New Recruit puts a unit's enhancement in the "Enhancements" group. */
export const isEnhancementGroup = (group: string | undefined) => /^enhancements?$/i.test((group ?? "").trim());

/** The enhancement in a unit's New Recruit list entry, if it has one. */
export function listEnhancement(entry: ListNode | undefined): string | undefined {
  if (!entry) return undefined;
  for (const s of kids(entry, "selections")) {
    if (isEnhancementGroup(s.a.group) && s.a.name?.trim()) return s.a.name.trim().slice(0, 200);
    const deeper = listEnhancement(s);
    if (deeper) return deeper;
  }
  return undefined;
}

type Unit = Pick<CrusadeCard, "enhancement" | "listEntry" | "equipment">;

/**
 * A unit's enhancement. Units imported before the field existed carry it
 * in their wargear; their list entry says which item it is. An empty
 * string means the player removed it.
 */
export function enhancementOf(u: Unit): string | undefined {
  if (u.enhancement !== undefined) return u.enhancement.trim() || undefined;
  return listEnhancement(u.listEntry);
}

/** The unit's equipment list without its enhancement. */
export function withoutEnhancement(u: Unit): string[] {
  const drop = new Set(
    [u.enhancement, listEnhancement(u.listEntry)].filter(Boolean).map((s) => s!.trim().toLowerCase()),
  );
  return u.equipment.filter((e) => !drop.has(e.trim().toLowerCase()));
}

/** Wargear to show: without the old "Warlord" entry or the enhancement. */
export function gearOf(u: Unit): string[] {
  return wargearOnly(withoutEnhancement(u));
}
