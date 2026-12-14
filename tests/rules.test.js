// Run: node tests/rules.test.js
"use strict";
const assert = require("assert");
const R = require("../js/rules.js");

let n = 0;
function t(name, fn) { fn(); n++; }

const base = { vendor: "fortinet", sites: "6-25", users: "100-499", access: ["vpn"], apps: ["dc", "saas"], sdwan: "builtin", breakout: "local", branchLocal: "none", services: ["ips", "url", "ssl"], driver: "renewal" };

t("complete answers have nothing missing", () => assert.deepStrictEqual(R.missing(base), []));
t("single site hides branch questions", () => {
  const v = R.visible({ sites: "1", users: "0" });
  assert.strictEqual(v.sdwan, false); assert.strictEqual(v.access, false);
  assert.deepStrictEqual(R.missing({ vendor: "cisco", sites: "1", users: "0", apps: ["dc"], driver: "gap" }), []);
});

t("distributed thin branches → SASE-first with remote networks and ION", () => {
  const d = R.design(base);
  assert.strictEqual(d.pattern.id, "sase");
  assert.ok(d.diagram.branchRn && !d.diagram.branchNgfw);
  assert.match(d.sections.find(s => s.id === "sdwan").recommend, /Prisma SD-WAN/);
  assert.match(d.sections.find(s => s.id === "private").recommend, /Service connections/);
});

t("branches with local servers → NGFW branches + PAN-OS SD-WAN", () => {
  const d = R.design({ ...base, branchLocal: "most", users: "1-99", access: ["vpn"], apps: ["dc"], driver: "renewal" });
  assert.strictEqual(d.diagram.branchNgfw, true);
  assert.strictEqual(d.diagram.branchRn, false);
  assert.match(d.sections.find(s => s.id === "sdwan").recommend, /PAN-OS SD-WAN/);
});

t("small single site → NGFW-led with GlobalProtect on the firewall", () => {
  const d = R.design({ vendor: "sonicwall", sites: "1", users: "1-99", access: ["vpn"], apps: ["dc"], services: [], driver: "renewal" });
  assert.strictEqual(d.pattern.id, "ngfw");
  assert.match(d.sections.find(s => s.id === "mobile").recommend, /GlobalProtect on the main NGFW/);
  assert.ok(!d.sections.some(s => s.id === "branch" || s.id === "sdwan"));
});

t("Meraki SSL row says it's new ground", () => {
  const d = R.design({ ...base, vendor: "meraki" });
  assert.match(d.services.find(r => r.key === "ssl").note, /does not decrypt/);
});

t("remote-access driver puts remote users before HQ cutover", () => {
  const d = R.design({ ...base, driver: "remote" });
  const titles = d.phases.map(p => p.title);
  assert.ok(titles.indexOf("Move remote users") < titles.findIndex(x => /Cut over/.test(x)));
});

t("never mentions models, sizing numbers or license counts", () => {
  const bad = /PA-\d|\bGbps\b|\bMbps\b|license count|seats? needed/i;
  const opts = {
    vendor: Object.keys(R.VENDORS), sites: Object.keys(R.SITES), users: Object.keys(R.USERS),
    sdwan: Object.keys(R.SDWAN), branchLocal: Object.keys(R.BRANCH_LOCAL), driver: Object.keys(R.DRIVERS)
  };
  let count = 0;
  for (const vendor of opts.vendor) for (const sites of opts.sites) for (const users of opts.users)
  for (const sdwan of opts.sdwan) for (const branchLocal of opts.branchLocal) for (const driver of opts.driver)
  for (const apps of [["dc"], ["saas"], ["dc", "azure", "aws", "gcp", "saas"]]) {
    const a = { vendor, sites, users, access: ["vpn", "direct"], apps, sdwan, breakout: "mixed", branchLocal, services: Object.keys(R.SERVICES), driver };
    const d = R.design(a);
    const text = JSON.stringify(d);
    assert.ok(!bad.test(text), "sizing language in " + JSON.stringify(a));
    assert.ok(!/undefined|NaN/.test(text), "undefined in output for " + JSON.stringify(a));
    assert.ok(d.phases.length >= 4);
    count++;
  }
  assert.ok(count > 1000);
});

t("Doesn't apply answers the question but adds nothing", () => {
  const a = { ...base, access: ["na"], services: ["na"], sdwan: "na", breakout: "na", branchLocal: "na" };
  assert.deepStrictEqual(R.missing(a), []);
  const d = R.design(a);
  assert.strictEqual(d.services.length, 0);
  assert.ok(!d.sections.some(s => s.id === "sdwan"));
  assert.ok(d.sections.some(s => s.id === "branch"));
  assert.ok(!/undefined/.test(JSON.stringify(d)));
});

console.log("ok - " + n + " tests passed");
