import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { parseRosterXml } from "@/lib/import/roster-import";
import { rosterToRos } from "@/lib/export/roster-export";
import {
  addUnits,
  adjustUnitXp,
  createRoster,
  removeUnit,
  updateUnitBasics,
} from "@/lib/sync/roster-ops";
import type { PlayerRoster } from "@/types";

// Shaped like a New Recruit crusade export, with invented names and ids.
const LIST = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<roster id="r9" name="Blue Host" battleScribeVersion="2.03" generatedBy="https://newrecruit.eu" gameSystemId="sys-1" gameSystemName="Invented System" gameSystemRevision="5" xmlns="http://www.battlescribe.net/schema/rosterSchema">
  <costs><cost name="pts" typeId="pts-type" value="230"/></costs>
  <costLimits><costLimit name="pts" typeId="pts-type" value="1000"/></costLimits>
  <forces>
    <force id="f1" name="Crusade Force" entryId="fe-1" catalogueId="cat-1" catalogueRevision="3" catalogueName="Group - Blue Force">
      <selections>
        <selection id="ob" name="Order of Battle" entryId="e-ob" number="1" type="upgrade" from="entry">
          <selections>
            <selection id="ob2" name="Supply Limit" entryId="e-sl" number="1000" type="upgrade" from="entry"/>
            <selection id="ob3" name="Requisition Points" entryId="e-rp" number="5" type="upgrade" from="entry"/>
          </selections>
          <categories><category entryId="k-ob" name="Order of Battle" primary="true"/></categories>
        </selection>
        <selection id="u1" name="Commander (Blooded)" entryId="d-cmd::x" number="1" type="model" from="entry">
          <rules><rule id="r1" name="Secret Rule"><description>Rules text that must not be kept.</description></rule></rules>
          <profiles><profile id="p1" name="Commander" typeName="Unit"><characteristics><characteristic name="M">6</characteristic></characteristics></profile></profiles>
          <associations><association type="outgoing" to="u2" associationId="a-lead" name="Leading" action="group"/></associations>
          <selections>
            <selection id="c1" name="Experience Points" entryId="d-cmd::xp" number="7" type="upgrade" from="group" group="Crusade">
              <costs><cost name="Crusade: Experience" typeId="t-xp" value="7"/></costs>
            </selection>
            <selection id="c2" name="Battles Played" entryId="d-cmd::bp" number="3" type="upgrade" from="group" group="Crusade::Battle Tallies"/>
            <selection id="c5" name="Steady Aim" entryId="d-cmd::sa" number="1" type="upgrade" from="group" group="Crusade::Battle Honours::Battle Traits">
              <costs><cost name="Crusade Points" typeId="t-cp" value="1"/></costs>
            </selection>
            <selection id="c6" name="Old Banner" entryId="d-cmd::ob" number="1" type="upgrade" from="group" group="Crusade::Battle Honours::Crusade Relics::Antiquity Relics">
              <costs><cost name="Crusade Points" typeId="t-cp" value="2"/></costs>
            </selection>
            <selection id="w0" name="Warlord" entryId="d-cmd::wl" number="1" type="upgrade" from="entry">
              <categories><category entryId="k-wl" name="Warlord" primary="false"/></categories>
            </selection>
            <selection id="e1" name="Bright Seal" entryId="d-cmd::bs" number="1" type="upgrade" from="group" group="Enhancements"/>
            <selection id="w1" name="Long Rifle" entryId="d-cmd::lr" number="1" type="upgrade" from="group" group="Wargear">
              <profiles><profile id="p2" name="Long Rifle" typeName="Ranged Weapons"/></profiles>
            </selection>
          </selections>
          <costs><cost name="pts" typeId="pts-type" value="90"/></costs>
          <categories><category entryId="k-ch" name="Character" primary="true"/></categories>
        </selection>
        <selection id="u2" name="First Squad (Battle-ready)" entryId="d-sq::x" number="1" type="unit" from="entry">
          <incomingAssociations><incomingAssociation type="incoming" from="u1" amount="1" associationId="a-lead" name="Leading" action="group"/></incomingAssociations>
          <selections>
            <selection id="m1" name="Trooper" entryId="d-sq::t" number="5" type="model" from="group" group="Squad"/>
          </selections>
          <costs><cost name="pts" typeId="pts-type" value="60"/></costs>
        </selection>
        <selection id="u3" name="Heavy Team (Battle-ready)" entryId="d-hv::x" number="1" type="unit" from="entry">
          <costs><cost name="pts" typeId="pts-type" value="80"/></costs>
        </selection>
      </selections>
      <categories><category entryId="k-ch" name="Character" primary="false"/></categories>
      <forces>
        <force id="f2" name="Crusade Army" entryId="fe-2" catalogueId="cat-1" catalogueRevision="3" catalogueName="Group - Blue Force">
          <selections>
            <selection id="bs" name="Battle Size" entryId="e-bs" number="1" type="upgrade" from="entry"/>
          </selections>
        </force>
      </forces>
    </force>
  </forces>
</roster>`;

const player = { googleId: "p1", email: "player@example.com", displayName: "Player" };

async function imported(): Promise<PlayerRoster> {
  const list = parseRosterXml(LIST);
  const roster = await createRoster({ name: "Blue Host", factionName: "Blue Force" }, player);
  return addUnits(roster.id, list.units, list);
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");
const sel = (doc: Document, id: string) =>
  Array.from(doc.getElementsByTagName("selection")).find((e) => e.getAttribute("id") === id);

describe("exporting a force back to New Recruit", () => {
  it("keeps the list's ids but none of its rules text", async () => {
    const r = await imported();
    expect(JSON.stringify(r)).not.toMatch(/Secret Rule|must not be kept|characteristic|profile/i);
    const out = rosterToRos(r)!;
    expect(out.left).toEqual([]);
    const doc = parse(out.xml);
    const root = doc.documentElement;
    expect(root.getAttribute("gameSystemId")).toBe("sys-1");
    expect(root.namespaceURI).toBe("http://www.battlescribe.net/schema/rosterSchema");
    const force = doc.getElementsByTagName("force")[0];
    expect(force.getAttribute("catalogueId")).toBe("cat-1");
    expect(sel(doc, "u1")?.getAttribute("entryId")).toBe("d-cmd::x");
    expect(sel(doc, "w1")?.getAttribute("entryId")).toBe("d-cmd::lr");
    expect(sel(doc, "bs")).toBeDefined();
    expect(doc.getElementsByTagName("profiles")).toHaveLength(0);
    expect(doc.getElementsByTagName("rules")).toHaveLength(0);
    expect(sel(doc, "u1")?.getAttribute("customNotes")).toMatch(/^Rank: Blooded \(7 XP\)/);
    // Imports back as the same force.
    const again = parseRosterXml(out.xml);
    expect(again.units.map((u) => [u.name, u.pointsCost, u.isWarlord ?? false])).toEqual([
      ["Commander", 90, true],
      ["First Squad", 60, false],
      ["Heavy Team", 80, false],
    ]);
    expect(again.units[0].crusade).toMatchObject({ experiencePoints: 7, battlesPlayed: 3 });
  });

  it("brings the list up to date from the force", async () => {
    let r = await imported();
    const [cmd, squad, heavy] = r.units;
    await adjustUnitXp(r.id, cmd.id, 10);
    await removeUnit(r.id, squad.id);
    r = await updateUnitBasics(r.id, heavy.id, { name: "Old Guns", datasheetName: heavy.datasheetName, pointsCost: 95, modelCount: heavy.modelCount, isCharacter: false, isWarlord: true });
    r = { ...r, supplyLimit: 1250, requisitionPoints: 2 };
    r = {
      ...r,
      units: r.units.map((u) =>
        u.id === cmd.id ? { ...u, battleHonours: u.battleHonours.filter((h) => h.name !== "Old Banner") } : u,
      ),
    };
    const doc = parse(rosterToRos(r)!.xml);

    // XP and the cost that counts it follow the card.
    const xp = sel(doc, "c1")!;
    expect(xp.getAttribute("number")).toBe("17");
    expect(xp.getElementsByTagName("cost")[0].getAttribute("value")).toBe("17");
    expect(sel(doc, "u1")?.getAttribute("name")).toBe("Commander (Battle-hardened)");
    // A removed honour and a removed unit are gone, and so is the link to it.
    expect(sel(doc, "c6")).toBeUndefined();
    expect(sel(doc, "c5")).toBeDefined();
    expect(sel(doc, "u2")).toBeUndefined();
    expect(sel(doc, "u1")?.getElementsByTagName("association")).toHaveLength(0);
    // The Warlord moved, so the old one loses the list's Warlord entry.
    expect(sel(doc, "w0")).toBeUndefined();
    // Names and points follow the force.
    expect(sel(doc, "u3")?.getAttribute("customName")).toBe("Old Guns");
    expect(Array.from(doc.documentElement.children).find((c) => c.localName === "costs")
      ?.firstElementChild?.getAttribute("value")).toBe("185");
    expect(sel(doc, "ob2")?.getAttribute("number")).toBe("1250");
    expect(sel(doc, "ob3")?.getAttribute("number")).toBe("2");
  });

  it("keeps the enhancement as its own field, and drops it from the list when removed", async () => {
    let r = await imported();
    const cmd = r.units[0];
    expect(cmd.enhancement).toBe("Bright Seal");
    expect(cmd.equipment).toEqual(["Long Rifle"]);
    expect(sel(parse(rosterToRos(r)!.xml), "e1")).toBeDefined();
    r = await updateUnitBasics(r.id, cmd.id, {
      name: cmd.name, datasheetName: cmd.datasheetName, pointsCost: cmd.pointsCost,
      modelCount: cmd.modelCount, isCharacter: true, enhancement: "",
    });
    expect(r.units[0].enhancement).toBe("");
    const out = rosterToRos(r)!.xml;
    expect(sel(parse(out), "e1")).toBeUndefined();
    expect(sel(parse(out), "w1")).toBeDefined();
  });

  it("moves a typed enhancement out of an older unit's wargear", async () => {
    const roster = await createRoster({ name: "Old Force", factionName: "Blue Force" }, player);
    let r = await addUnits(roster.id, [
      { name: "Lord", datasheetName: "Lord", pointsCost: 120, modelCount: 1, isCharacter: true, equipment: ["Bright Seal", "Long Rifle"] },
    ]);
    const lord = r.units[0];
    r = await updateUnitBasics(r.id, lord.id, {
      name: lord.name, datasheetName: lord.datasheetName, pointsCost: 120,
      modelCount: 1, isCharacter: true, enhancement: "bright seal",
    });
    expect(r.units[0].enhancement).toBe("bright seal");
    expect(r.units[0].equipment).toEqual(["Long Rifle"]);
  });

  it("leaves out units added by hand, and can't export a force with no list", async () => {
    const r = await imported();
    const after = await addUnits(r.id, [
      { name: "Scout", datasheetName: "Scout", pointsCost: 40, modelCount: 1, isCharacter: false },
    ]);
    const out = rosterToRos(after)!;
    expect(out.left.map((u) => u.name)).toEqual(["Scout"]);
    expect(out.xml).not.toContain("Scout");

    const bare = await createRoster({ name: "Hand Made", factionName: "Red Force" }, player);
    const hand = await addUnits(bare.id, [
      { name: "Scout", datasheetName: "Scout", pointsCost: 40, modelCount: 1, isCharacter: false },
    ]);
    expect(rosterToRos(hand)).toBeNull();
  });
});
