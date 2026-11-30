import { describe, expect, it } from "vitest";
import { parseRosterXml } from "@/lib/import/roster-import";
import { enhancementOf, gearOf, listEnhancement, withoutEnhancement } from "@/lib/utils/enhancement";
import type { ListNode } from "@/lib/import/list-source";

const ROS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<roster id="r1" name="Crusade 500" gameSystemId="g1" xmlns="http://www.battlescribe.net/schema/rosterSchema">
  <forces>
    <force id="f1" name="Army Roster" catalogueId="c1" catalogueName="Group - Red Force">
      <selections>
        <selection id="s1" name="Commander" number="1" type="model">
          <costs><cost name="pts" typeId="x" value="80.0"/></costs>
          <categories><category id="c1" name="Character"/></categories>
          <selections>
            <selection id="s10" name="Signal horn" number="1" type="upgrade"/>
            <selection id="s11" name="Gleaming Mantle" number="1" type="upgrade" from="group" group="Enhancements">
              <costs><cost name="pts" typeId="x" value="20.0"/></costs>
            </selection>
          </selections>
        </selection>
      </selections>
    </force>
  </forces>
</roster>`;

describe("enhancements", () => {
  it("are read from the list's Enhancements group, not as wargear", () => {
    const [commander] = parseRosterXml(ROS).units;
    expect(commander.enhancement).toBe("Gleaming Mantle");
    expect(commander.equipment).toEqual(["Signal horn"]);
    // Its points still count towards the unit.
    expect(commander.pointsCost).toBe(100);
  });

  it("are found on units imported before the field existed", () => {
    const [imported] = parseRosterXml(ROS).units;
    const old = { equipment: ["Signal horn", "Gleaming Mantle"], listEntry: imported.listEntry };
    expect(listEnhancement(imported.listEntry)).toBe("Gleaming Mantle");
    expect(enhancementOf(old)).toBe("Gleaming Mantle");
    expect(gearOf(old)).toEqual(["Signal horn"]);
  });

  it("respect a removed or changed enhancement", () => {
    const listEntry: ListNode = {
      a: { name: "Commander" },
      k: { selections: [{ a: { name: "Gleaming Mantle", group: "Enhancements" } }] },
    };
    expect(enhancementOf({ equipment: [], listEntry, enhancement: "" })).toBeUndefined();
    expect(enhancementOf({ equipment: [], listEntry, enhancement: "Iron Seal" })).toBe("Iron Seal");
    expect(withoutEnhancement({ equipment: ["Warlord", "Gleaming Mantle", "Horn"], listEntry, enhancement: "" })).toEqual([
      "Warlord",
      "Horn",
    ]);
  });
});
