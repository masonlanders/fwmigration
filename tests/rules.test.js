// Run: node tests/rules.test.js
"use strict";
const assert = require("assert");
const R = require("../js/rules.js");

let n = 0;
function t(name, fn) {
  try { fn(); n++; } catch (e) { e.message = name + ": " + e.message; throw e; }
}
const sec = (d, id) => d.sections.find(s => s.id === id);

const base = {
  vendor: "fortinet", sites: "6-25", regions: "one", rules: "m", users: "100-499", access: ["vpn"], identity: "entra",
  apps: ["dc", "saas"], dcs: "1", sdwan: "builtin", breakout: "local", branchLocal: "none", nat: ["pat", "inbound"],
  services: ["ips", "url", "ssl"], compliance: ["na"], driver: "renewal", timeline: "6-12", budget: "tco"
};

t("complete answers have nothing missing", () => assert.deepStrictEqual(R.missing(base), []));

t("single site hides branch, access and DC-count questions", () => {
  const v = R.visible({ sites: "1", users: "0", apps: ["saas"] });
  assert.strictEqual(v.sdwan, false); assert.strictEqual(v.access, false); assert.strictEqual(v.dcs, false);
  assert.deepStrictEqual(R.missing({ vendor: "cisco", sites: "1", regions: "one", rules: "s", users: "0", identity: "ad", apps: ["saas"], nat: ["pat"], compliance: ["na"], driver: "gap", timeline: "gt12", budget: "unsure" }), []);
});

t("distributed thin branches → SASE-first with remote networks and ION", () => {
  const d = R.design(base);
  assert.strictEqual(d.pattern.id, "sase");
  assert.ok(d.diagram.branchRn && !d.diagram.branchNgfw);
  assert.match(sec(d, "sdwan").recommend, /Prisma SD-WAN/);
  assert.match(sec(d, "private").recommend, /Service connections/);
});

t("branches with local servers → NGFW branches, PAN-OS SD-WAN, and management flags Panorama", () => {
  const d = R.design({ ...base, branchLocal: "most", users: "1-99", apps: ["dc"] });
  assert.ok(d.diagram.branchNgfw && !d.diagram.branchRn);
  assert.match(sec(d, "sdwan").recommend, /PAN-OS SD-WAN/);
  assert.match(sec(d, "mgmt").recommend, /Panorama/);
});

t("small single site → NGFW-led with GlobalProtect on the firewall, low complexity", () => {
  const d = R.design({ vendor: "sonicwall", sites: "1", regions: "one", rules: "s", users: "1-99", access: ["vpn"], identity: "ad", apps: ["dc"], dcs: "1", nat: ["pat"], services: [], compliance: ["na"], driver: "renewal", timeline: "gt12" });
  assert.strictEqual(d.pattern.id, "ngfw");
  assert.strictEqual(d.complexity.level, "Low");
  assert.match(sec(d, "mobile").recommend, /GlobalProtect on the main NGFW/);
  assert.ok(!sec(d, "branch") && !sec(d, "sdwan"));
  assert.match(sec(d, "mobile").points.join(" "), /ADFS/);
});

t("large global estate → very high complexity, program phases, scale guidance", () => {
  const d = R.design({ ...base, sites: "500+", regions: "global", rules: "xl", users: "10000+", dcs: "3-5", apps: ["dc", "azure", "aws", "saas"],
    otherVendors: ["cisco", "paloalto"], compliance: ["pci", "residency"], timeline: "staggered", nat: ["inbound", "allowlist", "vpn"] });
  assert.strictEqual(d.complexity.level, "Very high");
  assert.ok(d.large);
  assert.ok(d.phases.some(p => p.title === "Prove the design"));
  assert.match(sec(d, "branch").points.join(" "), /site profiles/);
  assert.match(sec(d, "private").points.join(" "), /AS-path|hot potato/);
  assert.match(sec(d, "mgmt").points.join(" "), /device groups/);
  assert.ok(sec(d, "estate") && sec(d, "compliance"));
  assert.match(sec(d, "nat").points.join(" "), /ASA/);              // Cisco NAT model shown for an extra vendor
  assert.match(sec(d, "nat").points.join(" "), /Prisma Access egress/);
  assert.strictEqual(d.diagram.dcLabel, "3–5");
});

t("Cisco inbound NAT flags the post-NAT vs pre-NAT difference", () => {
  const d = R.design({ ...base, vendor: "cisco" });
  assert.match(sec(d, "nat").points[0], /post-NAT/);
  assert.ok(sec(d, "complexity").points.some(p => /pre-NAT/.test(p)));
});

t("on-prem proxy is handled on the NGFW-led path too", () => {
  const d = R.design({ vendor: "sonicwall", sites: "1", regions: "one", rules: "s", users: "1-99", access: ["proxy"], identity: "okta", apps: ["dc"], dcs: "1", nat: ["pat"], compliance: ["na"], driver: "renewal", timeline: "gt12" });
  assert.strictEqual(d.pattern.id, "ngfw");
  assert.match(sec(d, "mobile").points.join(" "), /proxy/);
});

t("main vendor listed again as an other vendor is ignored", () => {
  const d = R.design({ ...base, otherVendors: ["fortinet"] });
  assert.ok(!sec(d, "estate"));
});

t("Meraki SSL row says it's new ground", () => {
  const d = R.design({ ...base, vendor: "meraki" });
  assert.match(d.services.find(r => r.key === "ssl").note, /does not decrypt/);
});

t("remote-access driver puts remote users before HQ cutover", () => {
  const titles = R.design({ ...base, driver: "remote" }).phases.map(p => p.title);
  assert.ok(titles.indexOf("Move remote users") < titles.findIndex(x => /Cut over/.test(x)));
});

t("Doesn't apply answers the question but adds nothing", () => {
  const a = { ...base, access: ["na"], services: ["na"], sdwan: "na", breakout: "na", branchLocal: "na", nat: ["na"], otherVendors: ["na"] };
  assert.deepStrictEqual(R.missing(a), []);
  const d = R.design(a);
  assert.strictEqual(d.services.length, 0);
  assert.ok(!sec(d, "sdwan") && !sec(d, "estate") && !sec(d, "compliance"));
  assert.ok(sec(d, "branch") && sec(d, "nat"));
});

t("never mentions models, sizing numbers or license counts, and never renders undefined", () => {
  const bad = /PA-\d|\bGbps\b|\bMbps\b|license count|seats? needed|[$€£]\s?\d|\bUSD\b|per month/i;
  const pick = (obj, i) => { const k = Object.keys(obj); return k[i % k.length]; };
  let count = 0, i = 0;
  for (const vendor of Object.keys(R.VENDORS)) for (const sites of Object.keys(R.SITES)) for (const users of Object.keys(R.USERS))
  for (const sdwan of Object.keys(R.SDWAN)) for (const branchLocal of Object.keys(R.BRANCH_LOCAL))
  for (const apps of [["dc"], ["saas"], ["dc", "azure", "aws", "gcp", "saas"]]) {
    i++;
    const a = {
      vendor, sites, users, sdwan, branchLocal, apps,
      regions: pick(R.REGIONS, i), rules: pick(R.RULES, i), identity: pick(R.IDENTITY, i), dcs: pick(R.DCS, i),
      breakout: pick(R.BREAKOUT, i), driver: pick(R.DRIVERS, i), timeline: pick(R.TIMELINE, i), budget: pick(R.BUDGET, i),
      access: i % 2 ? ["vpn", "direct", "proxy"] : ["na"],
      nat: i % 3 ? Object.keys(R.NAT).filter(k => k !== "na") : ["unsure"],
      compliance: i % 2 ? ["pci", "hipaa", "residency", "gov", "other"] : ["na"],
      otherVendors: i % 2 ? ["cisco", "paloalto", "checkpoint"] : [],
      services: i % 2 ? Object.keys(R.SERVICES).filter(k => k !== "na") : []
    };
    const d = R.design(a);
    const text = JSON.stringify(d);
    assert.ok(!bad.test(text), "sizing language in " + JSON.stringify(a));
    assert.ok(!/undefined|NaN|null\b/.test(text.replace(/"[a-zA-Z]+":null/g, "")), "bad value for " + JSON.stringify(a));
    assert.ok(d.phases.length >= 5);
    assert.ok(d.sections.every(s => s.recommend && s.points.length));
    count++;
  }
  assert.ok(count > 3000, "only " + count);
});

t("cost section prices the parts of the chosen design and never gives numbers", () => {
  const d = R.design({ ...base, budget: "capex" });
  const c = sec(d, "cost");
  assert.ok(c);
  assert.match(c.points.join(" "), /remote networks: a subscription based on the total bandwidth/); // SASE-first design is priced by bandwidth, not per site
  assert.match(c.points.join(" "), /VPN concentrators/); // savings from retiring the old VPN
  const n = R.design({ vendor: "sonicwall", sites: "1", regions: "one", rules: "s", users: "1-99", access: ["vpn"], identity: "okta", apps: ["dc"], dcs: "1", nat: ["pat"], compliance: ["na"], driver: "renewal", timeline: "gt12", budget: "opex" });
  assert.ok(!/Prisma Access mobile users/.test(sec(n, "cost").points.join(" ")));
});

t("server room instead of a data center is treated as the main site", () => {
  const d = R.design({ ...base, dcs: "na", branchLocal: "most" });
  assert.strictEqual(sec(d, "dc").title, "Main site");
  assert.match(sec(d, "dc").recommend, /main site/);
  assert.match(sec(d, "private").why[0], /server room/);
  assert.strictEqual(d.diagram.dc, false);
});

// Recommendation checks from reviewing realistic customer profiles.
const small = { regions: "one", rules: "s", identity: "entra", nat: ["pat"], compliance: ["na"], timeline: "6-12", budget: "tco", services: ["ips"], access: ["vpn"], breakout: "local", dcs: "1" };

t("2-5 stores replacing built-in SD-WAN get IPsec failover, not PAN-OS SD-WAN and Panorama", () => {
  const d = R.design({ ...small, vendor: "meraki", sites: "2-5", users: "1-99", apps: ["saas", "dc"], dcs: "na", sdwan: "builtin", branchLocal: "none", driver: "renewal" });
  assert.strictEqual(d.pattern.id, "ngfw");
  assert.match(sec(d, "sdwan").recommend, /dual-ISP failover/);
  assert.ok(!/Panorama/.test(sec(d, "mgmt").recommend.replace("Strata Cloud Manager (SCM) or Panorama", "")));
});

t("an office with no servers and cloud apps joins Prisma Access as a remote network", () => {
  const d = R.design({ ...small, vendor: "fortinet", sites: "1", users: "100-499", access: ["direct"], apps: ["azure", "saas"], driver: "cloud" });
  assert.strictEqual(d.pattern.id, "sase");
  assert.strictEqual(d.diagram.hq, "rn");
  assert.match(sec(d, "private").recommend, /Azure/);
});

t("a 30-person office wanting consolidation stays NGFW-led", () => {
  const d = R.design({ ...small, vendor: "sonicwall", sites: "1", users: "1-99", apps: ["saas"], driver: "consolidate" });
  assert.strictEqual(d.pattern.id, "ngfw");
});

t("mid-size estates read as at least Moderate complexity", () => {
  const d = R.design({ ...small, vendor: "fortinet", sites: "6-25", users: "100-499", rules: "m", apps: ["dc", "saas"], sdwan: "builtin", branchLocal: "none", driver: "renewal" });
  assert.notStrictEqual(d.complexity.level, "Low");
});

t("branches with OT get OT segmentation guidance", () => {
  const d = R.design({ ...small, vendor: "cisco", sites: "26-100", users: "500-1999", apps: ["dc"], sdwan: "mpls", branchLocal: "most", driver: "gap" });
  assert.match(sec(d, "branch").points.join(" "), /Modbus/);
});

t("SD-WAN always names a product, and NAT leads with the pre-NAT IP / post-NAT zone trap", () => {
  for (const sdwan of ["builtin", "separate", "mpls", "none", "unsure"]) for (const branchLocal of ["most", "none"]) {
    const d = R.design({ ...base, sdwan, branchLocal });
    const s = sec(d, "sdwan");
    assert.match(s.recommend + " " + s.points.join(" "), /PAN-OS SD-WAN|Prisma SD-WAN/, sdwan);
    assert.match(sec(d, "nat").points[0], /pre-NAT .*post-NAT .*zone/);
    assert.ok(!/carr(y|ies) over/i.test(JSON.stringify(d)));
  }
});

console.log("ok - " + n + " tests passed");
