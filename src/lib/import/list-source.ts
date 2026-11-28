/**
 * The shape of an imported New Recruit / BattleScribe list, kept so the
 * force can be exported back into a file New Recruit will open.
 *
 * New Recruit ties every unit, model, weapon and setting in a list to
 * its catalogue by id. A file without those ids has nothing to match,
 * so the export has to reuse the ids the list came with. What is kept:
 * each element's attributes (ids, names, numbers) and its costs,
 * categories, associations and child selections. What is never kept:
 * profiles, rules and descriptions, i.e. any rules text.
 */
import { z } from "zod";

/** One element of the list: a roster, force, selection, cost, category... */
export interface ListNode {
  /** The element's attributes, as written in the file. */
  a: Record<string, string>;
  /** Child lists by wrapper name, e.g. `selections`, `costs`. */
  k?: Record<string, ListNode[]>;
  /** In the roster's skeleton, stands for the unit with this list id. */
  unit?: string;
}

export const listNodeSchema: z.ZodType<ListNode> = z.lazy(() =>
  z.object({
    a: z.record(z.string(), z.string()),
    k: z.record(z.string(), z.array(listNodeSchema)).optional(),
    unit: z.string().optional(),
  }),
);

/** Wrapper element → the element it holds. Everything else is dropped. */
export const KEPT: Record<string, string> = {
  forces: "force",
  selections: "selection",
  costs: "cost",
  costLimits: "costLimit",
  categories: "category",
  associations: "association",
  incomingAssociations: "incomingAssociation",
};

const MAX_ATTR = 500;

/** A list element from a .ros file, without rules text. */
export function listNodeFromXml(el: Element): ListNode {
  const a: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    if (attr.name === "xmlns" || attr.name.startsWith("xmlns:")) continue;
    a[attr.name] = attr.value.slice(0, MAX_ATTR);
  }
  const k: Record<string, ListNode[]> = {};
  for (const w of Array.from(el.children)) {
    const item = KEPT[w.localName];
    if (!item) continue;
    const kids = Array.from(w.children).filter((c) => c.localName === item).map(listNodeFromXml);
    if (kids.length) k[w.localName] = [...(k[w.localName] ?? []), ...kids];
  }
  return Object.keys(k).length ? { a, k } : { a };
}

/** A list element from New Recruit's JSON export, without rules text. */
export function listNodeFromJson(j: Record<string, unknown>): ListNode {
  const a: Record<string, string> = {};
  const k: Record<string, ListNode[]> = {};
  for (const [key, v] of Object.entries(j)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      a[key] = String(v).slice(0, MAX_ATTR);
    } else if (KEPT[key] && Array.isArray(v)) {
      const kids = v
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
        .map(listNodeFromJson);
      if (kids.length) k[key] = kids;
    }
  }
  return Object.keys(k).length ? { a, k } : { a };
}

export const kids = (n: ListNode, wrapper: string): ListNode[] => n.k?.[wrapper] ?? [];

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Write a list element (and everything under it) as roster XML. */
export function listNodeToXml(n: ListNode, tag: string, indent = ""): string {
  const attrs = Object.entries(n.a)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join("");
  const wrappers = Object.entries(n.k ?? {}).filter(([w, list]) => KEPT[w] && list.length);
  if (wrappers.length === 0) return `${indent}<${tag}${attrs}/>`;
  const inner = wrappers
    .map(([w, list]) =>
      [
        `${indent}  <${w}>`,
        ...list.map((c) => listNodeToXml(c, KEPT[w], `${indent}    `)),
        `${indent}  </${w}>`,
      ].join("\n"),
    )
    .join("\n");
  return `${indent}<${tag}${attrs}>\n${inner}\n${indent}</${tag}>`;
}
