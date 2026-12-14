// Turns questionnaire answers into a recommended Palo Alto Networks design.
// Pure logic, no DOM: runs in the browser (window.FWRules) and in Node for tests.
// Deliberately gives no hardware models, sizing or license counts.
(function (root) {
  "use strict";

  var NA = "Doesn't apply";

  // ---------- question options (shared with the UI) ----------
  var VENDORS = {
    fortinet: "Fortinet FortiGate",
    cisco: "Cisco ASA / Secure Firewall (FTD)",
    meraki: "Cisco Meraki MX",
    sonicwall: "SonicWall",
    other: "Other or a mix"
  };
  var OTHER_VENDORS = {
    fortinet: "Fortinet FortiGate",
    cisco: "Cisco ASA / Secure Firewall (FTD)",
    meraki: "Cisco Meraki MX",
    sonicwall: "SonicWall",
    checkpoint: "Check Point",
    paloalto: "Palo Alto Networks (already at some sites)",
    other: "Something else",
    na: NA
  };
  var SITES = { "1": "1 site", "2-5": "2–5 sites", "6-25": "6–25 sites", "26-100": "26–100 sites", "101-500": "101–500 sites", "500+": "More than 500 sites" };
  var REGIONS = { one: "One country", multi: "Several countries in one region", global: "Several regions or worldwide" };
  var USERS = { "0": "None", "1-99": "Under 100", "100-499": "100–499", "500-1999": "500–1,999", "2000-9999": "2,000–9,999", "10000+": "10,000 or more" };
  var ACCESS = {
    vpn: "VPN client back to the office or data center",
    proxy: "On-prem web proxy (PAC file or explicit proxy)",
    direct: "Direct to the internet, with no inspection off-network",
    na: NA
  };
  var IDENTITY = {
    ad: "Active Directory on-premises only",
    entra: "Microsoft Entra ID (with or without AD)",
    okta: "Okta",
    other: "Another identity provider",
    unsure: "Not sure"
  };
  var APPS = { dc: "Data center or server room", azure: "Microsoft Azure", aws: "AWS", gcp: "Google Cloud", saas: "SaaS (Microsoft 365, Salesforce and similar)" };
  var DCS = { "1": "One", "2": "Two", "3-5": "3–5", "6+": "6 or more", na: "None / doesn't apply (servers sit in an office server room)" };
  var SDWAN = {
    builtin: "Yes, built into the current firewalls",
    separate: "Yes, a separate SD-WAN product",
    mpls: "No, MPLS or private WAN",
    none: "No, just internet and site-to-site VPN",
    unsure: "Not sure",
    na: NA
  };
  var BREAKOUT = { local: "Locally at each branch", backhaul: "Backhauled to HQ or the data center", mixed: "Some of each", na: NA };
  var BRANCH_LOCAL = { most: "Most branches", some: "A few branches", none: "No, branches are users and internet only", na: NA };
  var SERVICES = {
    ips: "Intrusion prevention (IPS)",
    url: "URL / web filtering",
    ssl: "SSL/TLS decryption",
    av: "Gateway antivirus",
    sandbox: "Sandboxing of unknown files",
    dns: "DNS filtering",
    appctl: "Application control",
    dlp: "Data loss prevention (DLP)",
    casb: "CASB / SaaS controls",
    ztna: "Zero trust network access (ZTNA)",
    iot: "IoT / OT device visibility",
    na: NA
  };
  var NAT = {
    inbound: "Inbound publishing: port forwards or destination NAT to servers",
    pat: "Outbound source NAT / PAT to the internet",
    static: "Static 1:1 NAT for specific hosts",
    vpn: "NAT inside site-to-site VPNs, or overlapping subnets",
    hairpin: "Hairpin NAT: inside users reach servers by their public address",
    allowlist: "Partners or SaaS that allowlist your public IP addresses",
    unsure: "Not sure",
    na: NA
  };
  // How each NAT answer reads inside a sentence.
  var NAT_SHORT = {
    inbound: "inbound publishing (DNAT)", pat: "outbound PAT", static: "static 1:1 NAT", vpn: "NAT in site-to-site VPNs",
    hairpin: "hairpin NAT", allowlist: "partner or SaaS IP allowlists"
  };
  var RULES = { s: "Under 200", m: "200–1,000", l: "1,000–5,000", xl: "More than 5,000", unsure: "Not sure" };
  var COMPLIANCE = {
    pci: "PCI DSS (card payments)",
    hipaa: "HIPAA or other health data rules",
    residency: "Data residency or sovereignty rules",
    gov: "Government or FedRAMP requirements",
    other: "Other frameworks (ISO 27001, SOC 2, NIST)",
    na: NA
  };
  var DRIVERS = {
    renewal: "Hardware or subscription renewal coming up",
    remote: "Remote access pain (VPN capacity, user experience)",
    consolidate: "Consolidating vendors and tools",
    gap: "Security gap, audit finding or incident",
    cloud: "Moving apps to cloud or SaaS"
  };
  var BUDGET = {
    capex: "Keep upfront spend low",
    opex: "Predictable yearly subscription spend",
    tco: "Lowest total cost over 3–5 years",
    unsure: "Not decided yet"
  };
  var TIMELINE = { lt6: "Within 6 months", "6-12": "6–12 months", gt12: "More than 12 months", staggered: "Different dates for different sites", unsure: "Not sure" };

  // What each vendor calls its version of a service. Shown in the mapping table so it reads in the customer's terms.
  var VENDOR_TERMS = {
    fortinet: {
      ips: "FortiGuard IPS", url: "FortiGuard Web Filtering", ssl: "SSL deep inspection", av: "FortiGuard Antivirus",
      sandbox: "FortiSandbox / FortiGuard sandboxing", dns: "FortiGuard DNS Filter", appctl: "Application Control",
      dlp: "FortiGate DLP", casb: "Fortinet inline CASB", ztna: "FortiClient ZTNA", iot: "FortiGuard IoT detection",
      vpn: "FortiClient VPN", sdwan: "Fortinet Secure SD-WAN", mgmt: "FortiManager"
    },
    cisco: {
      ips: "Snort IPS", url: "URL Filtering", ssl: "TLS/SSL decryption policy", av: "Secure Malware Defense (AMP)",
      sandbox: "Secure Malware Analytics", dns: "Umbrella / DNS Security Intelligence", appctl: "Application Visibility and Control",
      dlp: "Umbrella DLP", casb: "Umbrella CASB", ztna: "Secure Access ZTNA", iot: "Cyber Vision / ISE profiling",
      vpn: "Cisco Secure Client (AnyConnect)", sdwan: "the Secure Firewall SD-WAN features", mgmt: "FMC / Security Cloud Control"
    },
    meraki: {
      ips: "Threat Protection (Snort IPS)", url: "Content Filtering", ssl: "Not available on MX", av: "Advanced Malware Protection",
      sandbox: "Secure Malware Analytics", dns: "Umbrella", appctl: "Layer 7 firewall rules / traffic shaping",
      dlp: "Umbrella DLP", casb: "Umbrella CASB", ztna: "Secure Access ZTNA", iot: "Dashboard client fingerprinting",
      vpn: "Meraki Client VPN / Secure Client", sdwan: "Auto VPN / SD-WAN", mgmt: "Meraki dashboard"
    },
    sonicwall: {
      ips: "SonicWall IPS", url: "Content Filtering Service (CFS)", ssl: "DPI-SSL", av: "Gateway Anti-Virus",
      sandbox: "Capture ATP", dns: "DNS Filtering", appctl: "App Control", dlp: "DLP (via DPI)", casb: "Cloud App Security",
      ztna: "Cloud Secure Edge", iot: "Device fingerprinting",
      vpn: "NetExtender / Mobile Connect / SMA", sdwan: "SonicWall SD-WAN", mgmt: "NSM / GMS"
    },
    other: {}
  };

  // How each vendor models NAT, and what changes on PAN-OS. This is where migrations most often break.
  var NAT_MODEL = {
    fortinet: "FortiGate puts destination NAT in virtual IP (VIP) objects used in firewall policies, and turns source NAT on per policy (or uses central NAT). PAN-OS keeps NAT in its own rulebase: each VIP becomes a destination NAT rule, and policies with NAT enabled become source NAT rules, often one shared rule per egress interface. IP pools become NAT address pools.",
    cisco: "ASA (8.3 and later) and FTD access rules match the real, post-NAT address. PAN-OS security rules match the original, pre-NAT address and the post-NAT zone. So the destination of every inbound access rule changes during translation. This is the most common cause of broken inbound apps after a Cisco migration. Object NAT and twice NAT both become PAN-OS NAT rules, and the evaluation order changes from ASA's three sections to a single top-down list.",
    meraki: "Meraki port forwards and 1:1 NAT entries hold their own list of allowed source IPs. On PAN-OS that becomes two rules: a destination NAT rule, and a security rule that limits who can reach the server.",
    sonicwall: "SonicWall NAT policies are already separate from access rules, so the PAN-OS model feels familiar. Watch zone mapping, and turn loopback NAT policies into U-turn NAT rules, or replace them with split DNS, which is cleaner.",
    other: "On PAN-OS, NAT lives in its own rulebase, separate from security rules, and is evaluated top-down with the first match winning."
  };

  // The Palo Alto capability each service maps to. Names change; the page tells people to confirm with the account team.
  var PALO = {
    ips: { name: "Advanced Threat Prevention", note: "Vulnerability protection and anti-spyware profiles, including inline detection of command-and-control and evasive exploits." },
    url: { name: "Advanced URL Filtering", note: "Category-based policy with inline analysis of new and unknown pages. Rebuild your block and allow lists as custom URL categories." },
    ssl: { name: "Decryption policy (SSL Forward Proxy)", note: "Built into PAN-OS and Prisma Access. Plan the signing certificate, deploy it to endpoints, and agree exclusions such as finance and health sites before turning it on." },
    av: { name: "Antivirus profiles (Advanced Threat Prevention)", note: "Stream-based antivirus inspection, delivered with the threat prevention subscription." },
    sandbox: { name: "Advanced WildFire", note: "Detonates unknown files and pushes new protections out to every enforcement point." },
    dns: { name: "Advanced DNS Security", note: "Inline DNS analysis and sinkholing. Covers the firewall, Prisma Access and GlobalProtect users." },
    appctl: { name: "App-ID", note: "Built into every Palo Alto NGFW and Prisma Access. After migration, use Policy Optimizer to turn port-based rules into App-ID rules." },
    dlp: { name: "Enterprise DLP", note: "One set of data profiles applied inline on the NGFW and Prisma Access, and to SaaS apps through SaaS Security." },
    casb: { name: "SaaS Security (CASB)", note: "Inline controls for sanctioned and unsanctioned SaaS, plus API scanning of sanctioned apps." },
    ztna: { name: "Prisma Access (ZTNA Connector)", note: "App-level access to private apps without giving users routed access to whole networks." },
    iot: { name: "Device Security (IoT/OT)", note: "Identifies and classifies unmanaged devices and recommends policy for them." }
  };

  var SITE_TIER = { "1": 1, "2-5": 2, "6-25": 3, "26-100": 4, "101-500": 5, "500+": 6 };
  var USER_TIER = { "0": 0, "1-99": 1, "100-499": 2, "500-1999": 3, "2000-9999": 4, "10000+": 5 };
  var DC_TIER = { "1": 1, "2": 2, "3-5": 3, "6+": 4 };

  function notNa(list) { return (list || []).filter(function (x) { return x !== "na"; }); }
  function has(list, v) { return Array.isArray(list) && list.indexOf(v) !== -1; }
  function term(vendor, key, fallback) {
    var t = VENDOR_TERMS[vendor] || {};
    return t[key] || fallback;
  }
  function listJoin(arr) {
    if (arr.length <= 1) return arr.join("");
    return arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
  }
  function cloudName(k) { return APPS[k].replace("Microsoft ", ""); }

  // Which questions apply given the answers so far. The UI hides the rest.
  function visible(a) {
    var multi = !!a.sites && a.sites !== "1";
    var users = !!a.users && a.users !== "0";
    return { access: users, sdwan: multi, breakout: multi, branchLocal: multi, dcs: has(a.apps, "dc") };
  }

  // Missing required answers, as question ids. Multi-selects with "Doesn't apply" are required; services and other vendors are optional.
  var REQUIRED = ["vendor", "sites", "regions", "users", "access", "identity", "apps", "dcs", "sdwan", "breakout", "branchLocal", "nat", "rules", "compliance", "driver", "timeline", "budget"];
  var MULTI = { otherVendors: 1, access: 1, apps: 1, services: 1, nat: 1, compliance: 1 };
  function missing(a) {
    var v = visible(a);
    return REQUIRED.filter(function (k) {
      if (v[k] === false) return false;
      return MULTI[k] ? !(a[k] && a[k].length) : !a[k];
    });
  }

  function design(a) {
    var vendor = a.vendor || "other";
    var vname = VENDORS[vendor];
    var siteTier = SITE_TIER[a.sites] || 1;
    var userTier = USER_TIER[a.users] || 0;
    var multi = siteTier >= 2;
    var apps = a.apps || [];
    // "Doesn't apply" (na) answers the question but adds nothing to the design.
    var access = userTier ? notNa(a.access) : [];
    var services = notNa(a.services);
    var nat = notNa(a.nat);
    var compliance = notNa(a.compliance);
    var others = notNa(a.otherVendors).filter(function (v) { return v !== vendor; });
    var hasPalo = has(others, "paloalto");
    var extraVendors = others.filter(function (v) { return v !== "paloalto"; });
    var clouds = ["azure", "aws", "gcp"].filter(function (c) { return has(apps, c); });
    var dc = has(apps, "dc");
    var dcTier = dc ? (DC_TIER[a.dcs] || 1) : 0;
    // On-prem servers but no real data center: an office server room, treated as the main site.
    var dcRoom = dc && a.dcs === "na";
    var dcWhere = dcRoom ? "the main site's server room" : dcTier > 1 ? "each data center" : "the data center";
    var saas = has(apps, "saas");
    var regions = a.regions || "one";
    var global = regions === "global";
    var multiCountry = regions !== "one";
    var identity = a.identity || "unsure";
    var rules = a.rules || "unsure";
    var branchNa = multi && a.branchLocal === "na";
    var branchLocal = multi ? (branchNa ? "none" : a.branchLocal) : null;
    var sdwan = multi ? a.sdwan : null;
    var breakout = multi ? a.breakout : null;
    var large = siteTier >= 5 || userTier >= 4 || dcTier >= 3 || global || rules === "xl";
    var siteLabel = SITES[a.sites] ? SITES[a.sites].toLowerCase() : "your sites";

    // ---- Prisma Access fit: a weighted score, with the reasons kept for the page ----
    var score = 0, paWhy = [], ngfwWhy = [];
    if (userTier >= 2) { score += 2; paWhy.push(USERS[a.users] + " remote users is past the point where VPN concentrators at HQ are comfortable to run and scale."); }
    else if (userTier === 1) { score += 1; }
    if (siteTier >= 3) { score += 2; paWhy.push("With " + siteLabel + ", one cloud policy and one set of logs cuts per-site work."); }
    else if (siteTier === 2) { score += 1; }
    if (multiCountry) { score += 1; paWhy.push("Users in " + (global ? "several regions" : "several countries") + " connect to a nearby Prisma Access location instead of a single gateway far away."); }
    if (global) { score += 1; }
    if (saas) { score += 1; paWhy.push("SaaS traffic can be inspected near the user instead of being hauled back through HQ."); }
    if (clouds.length) { score += 1; }
    if (has(access, "direct")) { score += 1; paWhy.push("Remote users go straight to the internet uninspected today; an always-on cloud connection closes that gap."); }
    if (has(access, "proxy")) { score += 1; paWhy.push("An on-prem proxy can move to Prisma Access explicit proxy without changing how browsers are set up."); }
    // Consolidation only pushes hard toward Prisma Access once there are several sites or a real remote workforce.
    if (a.driver === "consolidate" && (siteTier >= 2 || userTier >= 2)) { score += 2; paWhy.push("You want fewer vendors: Prisma Access covers remote access, web security and branch security in one service."); }
    else if (a.driver === "consolidate") { score += 1; }
    if (a.driver === "remote") { score += 1; }
    if (a.driver === "cloud") { score += 1; }
    if (has(services, "dlp") || has(services, "casb") || has(services, "ztna")) { score += 1; }
    if (branchLocal === "most") { score -= 2; ngfwWhy.push("Most branches host servers or OT that need segmentation on site, which calls for a firewall in the building."); }
    if (!multi) { ngfwWhy.push("A single site is usually best served by an NGFW on site."); }
    if (userTier <= 1 && siteTier <= 2 && !multiCountry) { ngfwWhy.push("At this size, GlobalProtect on the main firewall handles remote access without adding another platform."); }

    var usePA = score >= 4 || userTier >= 3 || (siteTier >= 4 && branchLocal !== "most");

    // ---- branch model ----
    var branch = "none";
    if (multi) {
      if (!usePA) branch = "ngfw";
      else if (branchLocal === "most") branch = "ngfw";
      else if (branchLocal === "some") branch = "hybrid";
      else branch = "rn";
    }
    // Main site: stays an NGFW unless it hosts no servers and branches (if any) have nothing on site either.
    var hq = (usePA && !dc && (!multi || branchLocal === "none")) ? "rn" : "ngfw";
    // PAN-OS SD-WAN is set up in Panorama; flag that against a Strata Cloud Manager (SCM) recommendation.
    // Only from 6 sites up: below that, IPsec with ISP failover on the NGFWs replaces built-in SD-WAN without Panorama.
    var panosSdwan = siteTier >= 3 && (branch === "ngfw" || branch === "hybrid") && (sdwan === "builtin" || sdwan === "mpls");
    var smallSdwan = siteTier === 2 && branch === "ngfw" && sdwan === "builtin";

    // ---- pattern ----
    var pattern;
    if (!usePA) {
      pattern = {
        id: "ngfw", title: "NGFW-led",
        summary: "Palo Alto NGFWs at your sites, with GlobalProtect on the main firewall for remote users. Prisma Access stays an option for later, and the GlobalProtect client does not change if you add it."
      };
    } else if (branch === "rn" || (branch === "none" && hq === "rn")) {
      pattern = {
        id: "sase", title: "SASE-first",
        summary: "Prisma Access becomes the security stack for remote users and branches. Branches send traffic to Prisma Access over IPsec or SD-WAN, and an NGFW stays only where there is something on site to protect."
      };
    } else {
      pattern = {
        id: "hybrid", title: "Hybrid: NGFW plus Prisma Access",
        summary: "NGFWs stay where you host apps or devices that need on-site enforcement. Prisma Access handles remote users" + (branch === "hybrid" ? " and branches that are only users and internet" : "") + ". One policy model covers both."
      };
    }

    var sections = [];

    // ---- complexity and risks ----
    var cx = 0, cxWhy = [], risks = [];
    if (siteTier >= 5) { cx += 3; cxWhy.push(SITES[a.sites] + " means a wave-based rollout that runs for months."); }
    else if (siteTier === 4) { cx += 2; cxWhy.push(SITES[a.sites] + " needs a repeatable branch rollout."); }
    else if (siteTier === 3) { cx += 1; }
    if (userTier >= 4) { cx += 3; cxWhy.push(USERS[a.users] + " remote users makes the remote-access cutover a project on its own."); }
    else if (userTier === 3) { cx += 1; }
    if (dcTier >= 3) { cx += 2; cxWhy.push(DCS[a.dcs] + " data centers need deliberate routing and failover design."); }
    else if (dcTier === 2) { cx += 1; }
    if (global) { cx += 2; cxWhy.push("Several regions bring time zones, local regulations and more Prisma Access locations."); }
    else if (multiCountry) { cx += 1; }
    if (rules === "xl") { cx += 3; cxWhy.push("More than 5,000 rules: cleaning up and standardizing them is a workstream of its own."); }
    else if (rules === "l") { cx += 2; cxWhy.push("1,000–5,000 rules need cleanup before translation, or the old problems move across."); }
    else if (rules === "m") { cx += 1; }
    else if (rules === "unsure") { cx += 1; cxWhy.push("The rule count isn't known yet, and it's the biggest driver of translation effort."); }
    if (extraVendors.length) { cx += extraVendors.length; cxWhy.push("A mixed estate: " + listJoin(extraVendors.map(function (v) { return OTHER_VENDORS[v]; })) + " also needs translating."); }
    if (compliance.filter(function (c) { return c !== "other"; }).length) { cx += compliance.filter(function (c) { return c !== "other"; }).length; cxWhy.push("Compliance requirements add design constraints and audit evidence to every phase."); }
    if (multi && sdwan === "builtin") { cx += 1; cxWhy.push("The firewall and SD-WAN change at the same time."); }
    if (a.timeline === "lt6") { cx += 2; cxWhy.push("Under 6 months to the first contract end is tight for this scope."); }
    if (has(nat, "vpn")) { cx += 1; }

    var level = cx <= 2 ? "Low" : cx <= 7 ? "Moderate" : cx <= 12 ? "High" : "Very high";
    var levelText = {
      Low: "Low: a straightforward, well-scoped project",
      Moderate: "Moderate: plan it as a phased project with a pilot",
      High: "High: run it as a program with separate workstreams",
      "Very high": "Very high: a multi-phase program; bring in Palo Alto Professional Services or a partner early"
    }[level];
    if (multi && sdwan === "builtin") risks.push("Replacing the firewall also replaces SD-WAN. Test link failover and app performance at the pilot site before you scale out.");
    if (has(access, "vpn")) risks.push("Remote access touches every user. Run the old and new side by side, and keep the old VPN until the last group has moved.");
    if (vendor === "meraki" || (has(services, "ssl") === false && (has(services, "ips") || has(services, "url")))) risks.push("Decryption will be new to your users and apps. Some apps will break (certificate pinning), so roll it out in stages with agreed exclusions.");
    if (rules === "l" || rules === "xl") risks.push("Moving thousands of rules as they are carries old problems across. Clean up and standardize before translating, not after.");
    if (multi && siteTier >= 3) risks.push("During the migration, migrated and unmigrated sites must keep talking. Plan the coexistence routing, usually through the data center, before the first branch moves.");
    if (has(nat, "allowlist") && usePA) risks.push("Traffic through Prisma Access leaves from different public IPs. Partners and SaaS apps that allowlist your current IPs need updating before users move.");
    if (has(nat, "inbound") && (vendor === "cisco" || has(extraVendors, "cisco"))) risks.push("Cisco access rules match post-NAT addresses and PAN-OS matches pre-NAT addresses, so every inbound rule changes. Test each published app at cutover.");
    if (a.timeline === "lt6") risks.push("If not every site can move before contracts end, renew legacy support for the remaining sites for a short term instead of rushing the cutovers.");
    if (global) risks.push("Schedule cutovers per region, in local maintenance windows, with local staff on hand.");
    if (hasPalo) risks.push("Bring the existing Palo Alto firewalls under the target management and standards before adding new sites, so there is one way of doing things.");
    if (!risks.length) risks.push("No major risk flags from your answers. Still run a pilot and keep a rollback path for each cutover.");
    sections.push({ id: "complexity", title: "Scale, complexity and risks", recommend: levelText, points: risks, why: cxWhy.length ? cxWhy : ["Small scope, one main vendor and no special constraints in your answers."] });

    // ---- branches ----
    if (multi) {
      var b = { id: "branch", title: "Branches", points: [], why: [] };
      if (branch === "ngfw") {
        b.recommend = "A Palo Alto NGFW at each branch";
        b.points.push("A branch NGFW gives local segmentation, local internet breakout and inspection between branch subnets.");
        b.points.push("Use a branch template, so each new site gets the same zones, profiles and policy and only its addresses change.");
        if (usePA) b.points.push("Remote users still connect through Prisma Access. A branch can later join Prisma Access as a remote network if it no longer needs an on-site firewall.");
        b.why = ngfwWhy.slice();
        if (branchLocal === "most") b.why.unshift("You said most branches host local servers, OT or devices that need on-site segmentation.");
      } else if (branch === "rn") {
        b.recommend = "Prisma Access remote networks";
        b.points.push("Each branch builds IPsec tunnels to the nearest Prisma Access location. Security policy runs in Prisma Access, not in a branch box.");
        b.points.push("The branch edge can be a Prisma SD-WAN appliance, or for a while your existing " + vname + " device: any IPsec-capable edge works as a remote network.");
        b.points.push("That lets security move to Prisma Access before the hardware changes. Swap the edge device later, on the renewal schedule.");
        b.why.push(branchNa ? "You said on-site servers and OT don't apply to your branches, so there is little on site to protect with a local firewall." : "You said branches are users and internet only, so there is little on site to protect with a local firewall.");
      } else {
        b.recommend = "Mixed: NGFW where there is something to protect, remote networks everywhere else";
        b.points.push("Branches with local servers, OT or devices that need segmentation get an NGFW.");
        b.points.push("Branches that are users and internet only connect to Prisma Access as remote networks, over IPsec from the SD-WAN or existing edge device.");
        b.points.push("Write down which branches fall in which group during discovery. That list becomes the migration wave plan.");
        b.why.push("You said a few branches host local servers or devices; the rest are users and internet only.");
      }
      if (branchLocal === "most" || branchLocal === "some") b.points.push("Put OT and IoT devices in their own zones and allow only the protocols they need. App-ID recognizes common industrial protocols such as Modbus and DNP3, and Device Security can identify unmanaged devices.");
      if (siteTier >= 4) {
        b.points.push("Define a small set of site profiles (for example small, standard, large and critical), each with a standard design, template and runbook. Every branch is then built from one of those profiles.");
        if (branch !== "rn") b.points.push("Where your models support it, use zero-touch provisioning: firewalls ship straight to site and pull their configuration from management, without an engineer on site.");
        if (branch !== "ngfw") b.points.push("Onboard remote networks in bulk with automation (APIs or Terraform), not one at a time in the console.");
        b.points.push("Give critical sites redundant internet links and, for NGFW sites, a high-availability pair.");
      }
      if (breakout === "backhaul") b.points.push("Branch internet is backhauled today. Moving to local breakout (with inspection at the branch NGFW or in Prisma Access) usually frees up WAN or MPLS capacity at HQ.");
      b.why.push("You have " + siteLabel + ".");
      sections.push(b);
    }

    // ---- SD-WAN ----
    if (multi && sdwan !== "na") {
      var s = { id: "sdwan", title: "SD-WAN", points: [], why: [] };
      var cur = term(vendor, "sdwan", "your current SD-WAN");
      var ion = "Prisma SD-WAN (ION appliances), managed in Strata Cloud Manager (SCM), with automated tunnels to Prisma Access";
      var panos = "PAN-OS SD-WAN on the branch NGFWs, configured through Panorama";
      // Every SD-WAN section names both Palo Alto options, so "SD-WAN" never stands alone.
      var bothOptions = "Palo Alto has two SD-WAN options. PAN-OS SD-WAN runs on the NGFW itself (one box per branch) and is configured through Panorama. Prisma SD-WAN uses ION appliances, is managed in SCM, and connects to Prisma Access automatically.";
      if (sdwan === "builtin") {
        s.why.push("SD-WAN is built into your " + vname + " firewalls, so replacing the firewall also replaces the SD-WAN.");
        if (smallSdwan) {
          s.recommend = "Site-to-site IPsec with dual-ISP failover on the NGFWs";
          s.points.push("At " + siteLabel + ", path monitoring and policy-based forwarding across two internet links cover what " + cur + " does today, without adding Panorama.");
          s.points.push("Move to PAN-OS SD-WAN later only if you need app-aware path selection (per-app latency, jitter and loss thresholds).");
        } else if (branch === "ngfw") {
          s.recommend = panos;
          s.points.push("Path selection and link health stay on the same box as the firewall, as they are with " + cur + " today.");
          s.points.push("Bring the app SLAs (latency, jitter, loss) and link priorities from the current setup into the SD-WAN profiles.");
        } else {
          s.recommend = ion;
          s.points.push("At thin branches, the SD-WAN appliance replaces both the firewall and " + cur + "; security runs in Prisma Access.");
          if (branch === "hybrid") s.points.push("NGFW branches can use PAN-OS SD-WAN instead. Decide during design whether to standardize on one.");
        }
      } else if (sdwan === "separate") {
        s.recommend = "Keep the current SD-WAN for now, and evaluate Prisma SD-WAN (managed in SCM) at its renewal";
        s.points.push("Prisma Access remote networks accept standard IPsec, so the existing SD-WAN can send branch traffic to Prisma Access unchanged.");
        s.points.push("Look at Prisma SD-WAN when the current SD-WAN contract comes up, especially if you want one console for SD-WAN and security.");
        s.why.push("Separating the security move from the WAN move keeps each change smaller and easier to roll back.");
      } else if (sdwan === "mpls") {
        s.recommend = "Add " + (branch === "ngfw" ? "PAN-OS SD-WAN on the branch NGFWs" : "Prisma SD-WAN (managed in SCM)") + " to bring broadband in next to MPLS";
        s.points.push("MPLS can keep carrying data center traffic while internet and SaaS break out locally.");
        s.points.push("Use " + (branch === "ngfw" ? panos : ion) + ".");
        s.why.push("Private WAN plus backhauled internet is often what prompts the SD-WAN conversation during a firewall migration.");
      } else if (sdwan === "none") {
        s.recommend = "No SD-WAN on day one; add PAN-OS SD-WAN or Prisma SD-WAN later if needed";
        s.points.push("Site-to-site IPsec tunnels are rebuilt on the new firewalls: peers, crypto profiles and routing are re-created, not copied across. Add SD-WAN later if branches get a second link or need app-aware path selection.");
        if (branch !== "ngfw") s.points.push("If you do add it, " + ion + " is the natural fit for thin branches.");
      } else {
        s.recommend = "Confirm during discovery, then choose PAN-OS SD-WAN or Prisma SD-WAN";
        s.points.push("Find out whether the current firewalls do path selection across multiple links. If they do, the replacement has to as well.");
      }
      if (!smallSdwan) s.points.push(bothOptions);
      if (panosSdwan && usePA) s.points.push("PAN-OS SD-WAN is configured through Panorama's SD-WAN plugin. If you standardize on Strata Cloud Manager (SCM) for everything else, check its current SD-WAN support before deciding.");
      if (siteTier >= 4 && (sdwan === "builtin" || sdwan === "mpls")) s.points.push("At this many sites, use a hub-and-spoke design with regional hubs, and test hub failover before you scale out.");
      sections.push(s);
    }

    // ---- remote users ----
    if (userTier > 0) {
      var m = { id: "mobile", title: "Remote users", points: [], why: [] };
      var vpnName = term(vendor, "vpn", "the current VPN client");
      if (usePA) {
        m.recommend = "Prisma Access mobile users with the GlobalProtect app";
        m.points.push("Users connect to the nearest Prisma Access location instead of a VPN concentrator at HQ. Internet and SaaS are inspected there, and private apps are reached through service connections.");
        if (has(access, "vpn")) m.points.push("Run GlobalProtect next to " + vpnName + " under a separate portal name, move users group by group, then retire the old VPN.");
        if (has(access, "direct")) m.points.push("Use always-on mode so protection does not depend on users remembering to connect.");
        if (has(access, "proxy")) m.points.push("Prisma Access explicit proxy can take over from the on-prem proxy using the existing PAC file approach, which helps where installing an agent is hard.");
        if (multiCountry) m.points.push("Turn on Prisma Access locations in every " + (global ? "region" : "country") + " where you have users, and check local rules on encryption and data handling.");
        m.why = paWhy.slice();
      } else {
        m.recommend = "GlobalProtect on the main NGFW";
        m.points.push("A GlobalProtect portal and gateway on the HQ firewall replace " + vpnName + ", with the same security profiles as on-site users.");
        m.points.push("Use host checks (HIP) to check device posture before granting access.");
        if (has(access, "direct")) m.points.push("Users go direct to the internet today. Look at always-on mode, or at Prisma Access if that traffic needs inspecting.");
        if (has(access, "proxy")) m.points.push("On site, URL filtering and decryption on the NGFW replace the on-prem proxy. For remote users, either send web traffic through GlobalProtect or look at Prisma Access explicit proxy.");
        m.points.push("If you move to Prisma Access later, users keep the same GlobalProtect app.");
        m.why = ngfwWhy.slice();
      }
      m.points.push(identity === "ad" ? "Authenticate with SAML and MFA. With on-prem Active Directory only, that means ADFS or a cloud identity provider in front of AD." :
        identity === "unsure" ? "Authenticate with SAML and MFA against your identity provider. Confirm which one during discovery." :
        "Authenticate with SAML and MFA through " + IDENTITY[identity].replace(" (with or without AD)", "") + ".");
      if (userTier >= 4) {
        m.points.push("Pre-deploy the GlobalProtect app and its settings through your endpoint management tool (for example Intune or Jamf), so users don't install anything themselves.");
        m.points.push("Move users in groups by region or department, and watch help desk volume after each group before moving the next.");
      }
      sections.push(m);
    }

    // ---- private app access / service connections ----
    if (dc || clouds.length) {
      var c = { id: "private", title: "Private apps and service connections", points: [], why: [] };
      var where = [];
      if (dc) where.push(dcWhere);
      clouds.forEach(function (k) { where.push(cloudName(k)); });
      if (usePA) {
        c.recommend = "Service connections from Prisma Access to " + listJoin(where);
        c.points.push("A service connection is an IPsec tunnel, usually running BGP, between Prisma Access and a site that hosts apps. Remote users and branches reach private apps through it.");
        c.points.push("Security policy is enforced where traffic enters Prisma Access (mobile users and remote networks). The firewall at the app site still protects inbound and east-west traffic.");
        c.points.push("Build redundant tunnels for each service connection, and plan which prefixes each one advertises.");
        if (dcTier >= 2) {
          c.points.push("With " + DCS[a.dcs].toLowerCase() + " data centers, decide which one is primary for which apps. Use BGP (AS-path prepending or MED) so traffic takes the right path and fails over cleanly.");
          c.points.push("Set the Prisma Access routing preference (default or hot potato) to match how you want traffic to reach the data centers.");
        }
        if (clouds.length || has(services, "ztna")) c.points.push("For app-level access without routing users onto whole networks, look at ZTNA Connector, especially for cloud-hosted apps.");
        if (has(nat, "vpn")) c.points.push("Prisma Access needs unique, routable subnets for most designs. Find overlapping ranges early and decide between NAT and re-addressing.");
      } else {
        c.recommend = "Site-to-site IPsec or SD-WAN from branches to " + listJoin(where);
        c.points.push("Branches and GlobalProtect users reach private apps through the main firewall, the same way they do today.");
        if (dcTier >= 2) c.points.push("With more than one data center, run dynamic routing (BGP) between sites so failover doesn't depend on someone changing static routes.");
      }
      c.why.push("You said apps live in " + listJoin(where.map(function (w) { return w.replace("each data center", "the data centers"); })) + ".");
      sections.push(c);
    }

    // ---- data center / main site ----
    var d = { id: "dc", title: dc && !dcRoom ? (dcTier > 1 ? "Data centers and HQ" : "Data center and HQ") : "Main site", points: [], why: [] };
    if (hq === "ngfw") {
      d.recommend = dcRoom ? "An NGFW at the main site, as a high-availability pair if the servers are business-critical" : dc ? (dcTier > 1 ? "An NGFW high-availability pair at each data center" : "An NGFW high-availability pair at the data center") : "An NGFW at the main site";
      d.points.push("This firewall handles inbound access to published apps, segmentation between server zones, and" + (usePA ? " the service connection to Prisma Access." : " remote access through GlobalProtect."));
      if (dc) d.points.push("Segment servers by app tier and sensitivity. Use inbound decryption for published apps you want to inspect.");
      if (dcTier >= 3) d.points.push("Standardize the design across the data centers: the same zones, naming and rule structure, so policy can be shared.");
      if (has(compliance, "pci")) d.points.push("Keep the cardholder data environment in its own zones behind this firewall, with rules narrow enough to stand up in an audit.");
      d.points.push("Cut over in a maintenance window with the old firewall still cabled, so rollback means moving cables or changing routes.");
    } else {
      d.recommend = "Main office joins Prisma Access as a remote network";
      d.points.push("With no local servers or cloud networks to protect, the main office can be treated like any other branch.");
    }
    sections.push(d);

    // ---- public cloud ----
    if (clouds.length) {
      var p = { id: "cloud", title: "Public cloud", points: [], why: [] };
      var opts = [];
      if (has(clouds, "azure")) opts.push("Cloud NGFW for Azure (a managed service) or VM-Series in Azure");
      if (has(clouds, "aws")) opts.push("Cloud NGFW for AWS (a managed service) or VM-Series in AWS");
      if (has(clouds, "gcp")) opts.push("VM-Series in Google Cloud");
      p.recommend = opts.join("; ");
      p.points.push("Put the firewalls in a hub or transit network so traffic in and out of the cloud, and between workloads, passes through them.");
      p.points.push("Cloud NGFW is the low-effort option and a cloud-native managed service. Choose VM-Series for the full PAN-OS feature set and the same management as your other firewalls.");
      p.points.push("Bring the cloud network into Prisma Access with a service connection, or use ZTNA Connector for app-level access.");
      if (clouds.length > 1) p.points.push("With more than one cloud, keep one policy standard across all of them, even where the firewall product differs.");
      p.points.push("Decide which traffic the firewall handles and which the cloud's own NAT gateways and load balancers handle, so NAT isn't done twice.");
      p.why.push("You said apps live in " + listJoin(clouds.map(cloudName)) + ".");
      sections.push(p);
    }

    // ---- NAT ----
    var n = { id: "nat", title: "NAT: DNAT, SNAT and PAT", points: [], why: [] };
    n.recommend = "Rebuild NAT on PAN-OS rather than converting it, and test it at every cutover";
    n.points.push("Classic migration trap: a PAN-OS security rule for NATed traffic matches the pre-NAT (original) IP address and the post-NAT (destination) zone. Rules that copy the post-NAT address, or the pre-NAT zone, silently fail to match.");
    n.points.push(NAT_MODEL[vendor]);
    extraVendors.forEach(function (v) { if (NAT_MODEL[v] && v !== "other") n.points.push(OTHER_VENDORS[v] + ": " + NAT_MODEL[v]); });
    if (has(nat, "pat") || !nat.length) n.points.push("Outbound PAT is rebuilt as a source NAT rule of type \"dynamic IP and port\" on the egress interface. One rule per egress interface is often enough, so this part usually shrinks.");
    if (has(nat, "inbound")) n.points.push("Each inbound port forward becomes a destination NAT rule plus a security rule that allows only the published service. Review whether each one still needs to be public; some can move behind ZTNA.");
    if (has(nat, "static")) n.points.push("Static 1:1 NAT can be a bi-directional static rule. Separate inbound and outbound rules are clearer, though, and easier to audit.");
    if (has(nat, "hairpin")) n.points.push("Inside users reaching servers by their public address need U-turn NAT on PAN-OS. Split DNS (internal names resolve to internal addresses) is cleaner and avoids the extra rules.");
    if (has(nat, "vpn")) n.points.push("NAT inside site-to-site VPNs (for overlapping subnets or partner requirements) must match what the other side expects. Coordinate each tunnel with its owner and schedule its cutover separately.");
    if (has(nat, "allowlist")) n.points.push(usePA ? "Traffic through Prisma Access leaves from Prisma Access public IPs, not your office IPs. Collect every partner and SaaS allowlist, and add the Prisma Access egress IPs before users or branches move." : "If public IPs or the egress firewall change, every partner and SaaS allowlist needs updating. Keep the same public IPs where you can.");
    if (has(nat, "unsure")) n.points.push("Export the current NAT table during discovery. NAT is the most common reason a cutover fails.");
    n.points.push("If NAT addresses aren't on the firewall interface's subnet, the upstream router needs a route to them. PAN-OS answers ARP only for addresses in its interface subnets.");
    n.points.push("Before cutover, check translated rules with the test nat-policy-match and test security-policy-match commands, then test every published app.");
    var natUsed = nat.filter(function (x) { return x !== "unsure"; }).map(function (x) { return NAT_SHORT[x]; });
    n.why.push(!nat.length ? "Every firewall does some NAT, even if it's only outbound PAT." :
      !natUsed.length ? "You're not sure what NAT is in use yet." :
      "You use " + listJoin(natUsed) + (has(nat, "unsure") ? ", and you're not sure about the rest." : "."));
    sections.push(n);

    // ---- compliance ----
    if (compliance.length) {
      var q = { id: "compliance", title: "Compliance", points: [], why: [] };
      q.recommend = "Build compliance into the design, not on top of it";
      if (has(compliance, "pci")) q.points.push("PCI DSS: keep the cardholder data environment behind an NGFW in its own zones, log every rule that touches it, and agree the scope with your assessor before cutover.");
      if (has(compliance, "hipaa")) q.points.push("Health data: exclude health categories from decryption where policy requires it" + (has(services, "dlp") ? ", and use Enterprise DLP profiles for patient data" : "") + ".");
      if (has(compliance, "residency")) q.points.push("Data residency: choose " + (usePA ? "Prisma Access locations and the " : "the ") + "Strata Logging Service region to match where data may be processed and stored. That choice is made at activation, so settle it first.");
      if (has(compliance, "gov")) q.points.push("Government: Palo Alto offers government-specific cloud services. Confirm which authorization level you need and that every component you plan to use is covered.");
      if (has(compliance, "other")) q.points.push("Map controls from your framework (ISO 27001, SOC 2, NIST) to the new platform: change control, logging, admin access and reviews.");
      q.points.push("Keep evidence as you go: approved rule changes, before-and-after rule reviews, and test results from each cutover.");
      q.why.push("You selected: " + listJoin(compliance.map(function (x) { return COMPLIANCE[x].split(" (")[0]; })) + ".");
      sections.push(q);
    }

    // ---- mixed estate ----
    if (others.length) {
      var x = { id: "estate", title: "Mixed estate", points: [], why: [] };
      x.recommend = hasPalo ? "Use the existing Palo Alto setup as the target standard" : "Translate each vendor separately into one standard";
      if (extraVendors.length) {
        x.points.push("Each vendor's configuration is translated on its own, then normalized into one object model: the same naming, zones and rule structure everywhere.");
        x.points.push("Move the vendor with the earliest renewal or the weakest security coverage first.");
      }
      if (hasPalo) {
        x.points.push("Check the PAN-OS versions and management of the Palo Alto firewalls you already have, and bring them under the target management (Strata Cloud Manager (SCM) or Panorama).");
        x.points.push("Reuse the policy, profiles and templates that already work there, instead of designing them again.");
      }
      x.why.push("Also in the estate: " + listJoin(others.map(function (v) { return OTHER_VENDORS[v]; })) + ".");
      sections.push(x);
    }

    // ---- management ----
    var g = { id: "mgmt", title: "Management, identity and logging", points: [], why: [] };
    g.recommend = panosSdwan ? "Strata Cloud Manager (SCM) or Panorama, chosen by the features you need" : usePA ? "Strata Cloud Manager (SCM) for NGFWs and Prisma Access together" : "Strata Cloud Manager (SCM) or Panorama";
    g.points.push("Replaces " + term(vendor, "mgmt", "your current management tool") + ". Shared objects, security profiles and policy are written once and applied to the NGFWs" + (usePA ? " and Prisma Access" : "") + ".");
    if (panosSdwan) g.points.push("You're likely to use PAN-OS SD-WAN, which is configured in Panorama. Confirm whether Strata Cloud Manager (SCM) covers everything you need before you standardize on it.");
    else if (usePA) g.points.push("Panorama is still supported if you prefer on-prem management. Settle that early, because it decides where policy lives.");
    else g.points.push("Panorama suits on-prem management. Strata Cloud Manager (SCM) is cloud-delivered and is the path if Prisma Access is added later.");
    if (large) {
      g.points.push("Build a hierarchy by region and site type: device groups and template stacks in Panorama, or folders and snippets in Strata Cloud Manager (SCM). A change to one site type then reaches every site of that type.");
      g.points.push("Treat configuration as code where you can (APIs or Terraform), so branch rollouts are repeatable and changes are reviewed.");
    }
    g.points.push(identity === "ad" ? "Cloud Identity Engine syncs users and groups from on-prem Active Directory through an agent, so rules can use users and groups instead of IP addresses." :
      identity === "entra" ? "Cloud Identity Engine connects to Entra ID directly, so rules can use users and groups instead of IP addresses." :
      identity === "okta" ? "Cloud Identity Engine connects to Okta directly, so rules can use users and groups instead of IP addresses." :
      "Cloud Identity Engine connects to your directory, so rules can use users and groups instead of IP addresses.");
    g.points.push("Send logs to Strata Logging Service" + (usePA ? "" : " or Panorama log collectors") + ", and forward them to your SIEM. Agree retention requirements up front.");
    sections.push(g);

    // ---- cost and licensing ----
    // How each part is typically priced, never what it costs: prices depend on quotes, terms and discounts.
    var budget = a.budget || "unsure";
    var k = { id: "cost", title: "Cost and licensing", points: [], why: [] };
    k.recommend = {
      capex: "Keep upfront spend low: lean on subscriptions, and phase hardware with renewals",
      opex: "Predictable spend: term subscriptions, with renewals lined up on one date",
      tco: "Compare total cost over 3–5 years, not year-one price",
      unsure: "Build a 3–5 year cost comparison before choosing between options"
    }[budget];
    var priced = [];
    if (hq === "ngfw" || branch === "ngfw" || branch === "hybrid") priced.push("NGFWs at " + (branch === "ngfw" || branch === "hybrid" ? "branches and " : "") + (dc && !dcRoom ? "the data center" + (dcTier > 1 ? "s" : "") : "the main site") + ": hardware, plus security subscriptions and support for each firewall, usually on 1, 3 or 5-year terms");
    if (usePA && userTier > 0) priced.push("Prisma Access mobile users: a subscription per user");
    if (usePA && (branch === "rn" || branch === "hybrid" || hq === "rn")) priced.push("Prisma Access remote networks: a subscription based on the total bandwidth you allocate to branches, not a price per site");
    if (multi && sdwan !== "na" && branch !== "ngfw" && (sdwan === "builtin" || sdwan === "mpls")) priced.push("Prisma SD-WAN: an appliance and a subscription for each site");
    if (has(clouds, "aws") || has(clouds, "azure")) priced.push("Cloud NGFW: billed through your cloud provider's marketplace, based on usage");
    if (clouds.length) priced.push("VM-Series: software NGFW credits, or pay-as-you-go through the cloud marketplace");
    priced.push("Management and logging: Strata Cloud Manager (SCM) or Panorama, plus log storage that grows with retention");
    priced.forEach(function (x) { k.points.push(x + "."); });
    k.points.push("Each security service (Advanced URL Filtering, Advanced WildFire, Advanced DNS Security, Enterprise DLP and so on) is usually its own subscription. Bundles often cost less than buying them one by one" + (usePA ? ", and some are included with Prisma Access, so check what's already covered before adding them." : "."));
    var oneTime = "One-time costs: design and migration services (from Palo Alto or a partner), training for the team";
    oneTime += level === "High" || level === "Very high" ? ", and a long overlap while old and new run side by side. At " + level.toLowerCase() + " complexity, expect to pay for both platforms for months." : ", and a short overlap while old and new run side by side.";
    k.points.push(oneTime);
    var savings = [];
    if (has(access, "vpn")) savings.push("VPN concentrators and their licenses");
    if (has(access, "proxy")) savings.push("the on-prem proxy");
    if (has(services, "sandbox")) savings.push("separate sandbox appliances or services");
    if (sdwan === "separate" && usePA) savings.push("the separate SD-WAN product, if you consolidate later");
    if (sdwan === "mpls" || breakout === "backhaul") savings.push("MPLS or backhaul capacity once branches break out locally");
    if (extraVendors.length) savings.push("support contracts for the " + listJoin(extraVendors.map(function (v) { return OTHER_VENDORS[v]; })) + " firewalls");
    savings.push("separate management consoles, and the staff time spent running several platforms");
    k.points.push("Savings to count against it: " + savings.join("; ") + ".");
    var asks = ["Ask for the quote in the same shape as the design (per site, per user group, per service), so options can be compared line by line."];
    asks.push("Ask about trade-in or competitive replacement programs for your " + vname + " hardware, and about multi-year pricing.");
    if (a.timeline === "staggered" || a.timeline === "lt6") asks.push("Line up co-terms so the new subscriptions renew on one date, even though the old contracts end at different times.");
    if (budget === "capex") asks.push("Phase NGFW hardware with your renewal dates, and favor subscription-based parts (Prisma Access, Cloud NGFW) where the design allows.");
    if (budget === "opex") asks.push("Prisma Access and Cloud NGFW are subscription and usage based, which suits predictable yearly spend. NGFW hardware can sometimes be financed; ask your partner.");
    if (budget === "tco" || budget === "unsure") asks.push("Compare 3–5 year totals for the main options (for example NGFW at branches versus Prisma Access remote networks), including the savings above and staff time.");
    k.points = k.points.concat(asks);
    k.points.push("This page gives no prices or licensing quantities. Get those from a quote by your Palo Alto account team or partner, based on sizing.");
    k.why.push("Your cost priority: " + BUDGET[budget].toLowerCase() + ".");
    sections.push(k);

    // ---- service mapping ----
    var mapped = Object.keys(SERVICES).filter(function (k) { return k !== "na" && has(services, k); }).map(function (k) {
      var row = { key: k, service: SERVICES[k], current: term(vendor, k, "—"), palo: PALO[k].name, note: PALO[k].note };
      if (k === "ssl" && vendor === "meraki") row.note = "Meraki MX does not decrypt, so this is new ground, not a migration. " + row.note;
      return row;
    });
    // Services they did not tick but almost every Palo design uses.
    var suggested = [];
    if (!has(services, "appctl")) suggested.push({ key: "appctl", service: SERVICES.appctl, palo: PALO.appctl.name, note: "Included with every Palo Alto firewall and Prisma Access, so you get it whether or not you used it before." });
    if (!has(services, "dns")) suggested.push({ key: "dns", service: SERVICES.dns, palo: PALO.dns.name, note: "Worth adding: a lot of malware and command-and-control traffic is visible in DNS first." });
    if (!has(services, "ssl") && (has(services, "ips") || has(services, "url") || has(services, "av"))) suggested.push({ key: "ssl", service: SERVICES.ssl, palo: PALO.ssl.name, note: "Without decryption, IPS, antivirus and URL inspection see little of today's mostly-encrypted traffic. Roll it out in stages." });
    if (!has(services, "sandbox") && services.length) suggested.push({ key: "sandbox", service: SERVICES.sandbox, palo: PALO.sandbox.name, note: "Catches unknown malware that signatures miss, and the protections it creates reach every enforcement point." });
    if (has(compliance, "pci") || has(compliance, "hipaa")) { if (!has(services, "dlp")) suggested.push({ key: "dlp", service: SERVICES.dlp, palo: PALO.dlp.name, note: "With card or health data in scope, inline DLP helps show where that data goes." }); }

    // ---- migration order ----
    var phases = [];
    var discover = [
      "Inventory every firewall: model, software version, subscriptions and renewal date. Export each configuration and its rule hit counts.",
      "Write down NAT, site-to-site VPNs (including to partners), dynamic routing, identity sources and certificates."
    ];
    if (rules === "l" || rules === "xl") discover.push("Rationalize the rulebase before translating: remove unused, shadowed and duplicate rules, and merge site-specific rules into shared ones where you can.");
    else discover.push("Remove unused, shadowed and duplicate rules before translating anything.");
    if (has(nat, "allowlist")) discover.push("Collect every partner and SaaS allowlist that contains your public IPs.");
    phases.push({ title: "Discover and clean up", steps: discover });

    var foundation = ["Set up " + (usePA ? "Strata Cloud Manager (SCM) and the Prisma Access tenant" : "Strata Cloud Manager (SCM) or Panorama") + ", logging and Cloud Identity Engine."];
    if (usePA && (dc || clouds.length)) foundation.push("Bring up service connections to " + listJoin((dc ? [dcWhere] : []).concat(clouds.map(cloudName))) + " and check routing before any users move.");
    if (multi && siteTier >= 3) foundation.push("Build the coexistence routing, so migrated and unmigrated sites can reach each other during the migration.");
    phases.push({ title: "Build the foundation", steps: foundation });

    if (cx >= 8) phases.push({ title: "Prove the design", steps: [
      "Build each site profile in a lab or at a pilot site. Test failover, routing, NAT and app performance.",
      "Write the runbooks for each cutover type, including rollback, and time them during the pilot."
    ]});

    var translate = [
      "Translate rules, objects and NAT with Palo Alto's migration tools or services. Review the output; don't trust it blindly.",
      "Start with rules that match what you have today. Use Policy Optimizer to move to App-ID once traffic is flowing, not during cutover."
    ];
    if (rules === "l" || rules === "xl") translate.splice(1, 0, "Translate one policy set or site type at a time, and review each batch with the people who own those apps.");
    if (extraVendors.length) translate.push("Translate each vendor separately, then normalize names and structure into the one standard.");
    phases.push({ title: "Translate policy", steps: translate });

    var mobileP = userTier > 0 ? { title: "Move remote users", steps: [
      "Pilot " + (usePA ? "Prisma Access and GlobalProtect" : "GlobalProtect on the new firewall") + " with IT and a small group of users, alongside the old VPN.",
      (userTier >= 4 ? "Move users in groups by region or department, and watch help desk volume after each group. " : "Move users group by group. ") + "Then retire " + term(vendor, "vpn", "the old VPN") + "."
    ]} : null;
    var hqP = hq === "ngfw" ? { title: dc && !dcRoom ? (dcTier > 1 ? "Cut over the data centers" : "Cut over the data center / HQ") : "Cut over the main site", steps: [
      "Cut over in a maintenance window, then check NAT, inbound apps and routing. Keep the old firewall available for rollback.",
      dcTier > 1 ? "Move one data center at a time, starting with the one with the fewest critical apps." : "Leave security profiles in alert mode for a short period, then switch to block once false positives are tuned out."
    ]} : { title: "Move the main office onto Prisma Access", steps: [
      "Build the remote network tunnels from the office edge to Prisma Access, then switch the default route over in a maintenance window.",
      "Keep the old firewall's configuration on hand until internet, SaaS and private apps are confirmed working through Prisma Access."
    ]};
    var branchSteps = ["Pilot one or two representative branches first, including one with the most complex setup."];
    branchSteps.push(branch === "ngfw" ? "Roll out from the site profiles, in waves grouped by region or renewal date." :
      branch === "rn" ? "Point the existing branch edge at Prisma Access as a remote network first, then replace the hardware on the renewal schedule." :
      "Branches that are users and internet only become remote networks. Branches with local servers get an NGFW from the branch template.");
    if (siteTier >= 4) branchSteps.push("Scale up in waves (pilot, early adopters, then regional waves), with a go/no-go review after each.");
    var branchP = multi ? { title: "Move branches in waves", steps: branchSteps } : null;
    var cloudP = clouds.length ? { title: "Protect cloud networks", steps: [
      "Add Cloud NGFW or VM-Series to the hub or transit network, then move workload routing through it one segment at a time."
    ]} : null;

    var middle;
    if (a.driver === "remote" || (usePA && (has(access, "direct") || a.driver === "consolidate"))) middle = [mobileP, hqP, branchP, cloudP];
    else if (a.driver === "cloud") middle = [cloudP, mobileP, hqP, branchP];
    else middle = [hqP, mobileP, branchP, cloudP];
    middle.forEach(function (ph) { if (ph) phases.push(ph); });

    phases.push({ title: "Harden, hand over and retire", steps: [
      "Roll out decryption by category, with agreed exclusions, and check app breakage before widening it.",
      "Hand over to operations: runbooks, alerting, SIEM integration and training for the team that will run it.",
      "Decommission the " + vname + (extraVendors.length ? " and other legacy" : "") + " devices and subscriptions, and remove the old VPN client from endpoints."
    ]});

    var notes = [];
    if (a.driver === "renewal") notes.push("Renewal dates come first: if subscriptions expire at different times, move whatever expires soonest.");
    if (a.driver === "remote") notes.push("Remote users go first because remote access is the pain point. It's also low risk, since nothing on site changes.");
    if (a.driver === "gap") notes.push("Close the specific gap first. If it is remote or branch traffic, those phases can move up.");
    if (a.timeline === "lt6") notes.push("Under 6 months to the first contract end: aim to move what expires first, and arrange short legacy renewals for the rest.");
    if (a.timeline === "staggered") notes.push("Contracts end at different times, so the branch waves should follow those dates.");
    var orderNote = notes.join(" ");

    // ---- questions for the discovery call ----
    var questions = [
      rules === "unsure" ? "How many security and NAT rules are there? This is the biggest driver of translation effort." : "How many of the security and NAT rules have had hits in the last 90 days?",
      "What dynamic routing (BGP, OSPF) runs at the data centers and branches?",
      "Are there site-to-site VPNs to partners or vendors? Those need to be rebuilt and coordinated with the other side.",
      identity === "unsure" ? "Which identity provider holds users and groups, and is MFA already in place for remote access?" : "Is MFA already in place for remote access, and which groups will security policy use?"
    ];
    if (has(services, "ssl") || suggested.some(function (r) { return r.key === "ssl"; })) questions.push("Is there an internal PKI to issue the decryption certificate, and how are certificates pushed to endpoints?");
    if (usePA) questions.push("Where are users and branches located, and are there data residency rules that affect which Prisma Access locations to use?");
    if (sdwan === "builtin" || sdwan === "mpls") questions.push("How many WAN links does each site have, and which apps need SLAs?");
    if (vendor === "meraki") questions.push("Meraki MX often comes with Meraki switches and wireless. What stays on the Meraki dashboard after the move?");
    if (multi) questions.push("Which branches host servers, OT or IoT devices? That decides NGFW versus remote network for each site.");
    if (has(nat, "inbound") || has(nat, "unsure")) questions.push("Which apps are published to the internet, who owns each one, and how will each be tested at cutover?");
    if (has(nat, "allowlist")) questions.push("Which partners and SaaS apps allowlist your public IPs, and how much lead time does each need to change them?");
    if (large) questions.push("What are the change windows and freeze periods in each region, and who signs off each wave?");
    questions.push("How long must logs be kept, and which SIEM do they go to?");
    if (a.timeline === "unsure") questions.push("When does support end for each current firewall? The migration order depends on it.");
    questions.push("What throughput and connection counts does each site need? Your Palo Alto account team uses these for sizing; this page does not size anything.");

    // ---- diagram model ----
    var diagram = {
      usePA: usePA,
      mobile: userTier > 0,
      branchNgfw: branch === "ngfw" || branch === "hybrid",
      branchRn: branch === "rn" || branch === "hybrid",
      sitesLabel: multi ? SITES[a.sites].replace(" sites", "").replace("More than ", "") : "",
      hq: hq, dc: dc && !dcRoom, dcLabel: dcTier > 1 ? a.dcs.replace("-", "–") : "",
      clouds: clouds,
      saas: saas,
      mgmt: panosSdwan ? "Managed in Strata Cloud Manager (SCM), with Panorama for PAN-OS SD-WAN" : usePA ? "Managed in Strata Cloud Manager (SCM)" : "Managed in Strata Cloud Manager (SCM) or Panorama",
      sdwan: smallSdwan ? "" : multi && (sdwan === "builtin" || sdwan === "mpls") ? (branch === "ngfw" ? "PAN-OS SD-WAN" : "Prisma SD-WAN") : (sdwan === "separate" ? "Existing SD-WAN" : "")
    };

    var chips = [
      { label: "Pattern", value: pattern.title },
      { label: "Complexity", value: level },
      { label: "Prisma Access", value: usePA ? "Recommended" : "Optional, later" },
      { label: "Branches", value: !multi ? "Single site" : branch === "ngfw" ? "NGFW" : branch === "rn" ? "Remote networks" : "Mixed" },
      { label: "Remote users", value: userTier === 0 ? "None" : usePA ? "Prisma Access" : "GlobalProtect on NGFW" }
    ];

    return {
      vendorName: vname, pattern: pattern, chips: chips, sections: sections,
      services: mapped, suggested: suggested, phases: phases, orderNote: orderNote,
      questions: questions, diagram: diagram, score: score, complexity: { score: cx, level: level }, large: large
    };
  }

  var api = {
    VENDORS: VENDORS, OTHER_VENDORS: OTHER_VENDORS, SITES: SITES, REGIONS: REGIONS, USERS: USERS, ACCESS: ACCESS,
    IDENTITY: IDENTITY, APPS: APPS, DCS: DCS, SDWAN: SDWAN, BREAKOUT: BREAKOUT, BRANCH_LOCAL: BRANCH_LOCAL,
    SERVICES: SERVICES, NAT: NAT, RULES: RULES, COMPLIANCE: COMPLIANCE, DRIVERS: DRIVERS, TIMELINE: TIMELINE, BUDGET: BUDGET,
    VENDOR_TERMS: VENDOR_TERMS, MULTI: MULTI, visible: visible, missing: missing, design: design
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FWRules = api;
})(this);
