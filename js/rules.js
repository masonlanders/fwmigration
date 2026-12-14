// Turns questionnaire answers into a recommended Palo Alto Networks design.
// Pure logic, no DOM: runs in the browser (window.FWRules) and in Node for tests.
// Deliberately gives no hardware models, sizing or license counts.
(function (root) {
  "use strict";

  // ---------- question options (shared with the UI) ----------
  var VENDORS = {
    fortinet: "Fortinet FortiGate",
    cisco: "Cisco ASA / Secure Firewall (FTD)",
    meraki: "Cisco Meraki MX",
    sonicwall: "SonicWall",
    other: "Other or a mix"
  };
  var SITES = { "1": "1 site", "2-5": "2–5 sites", "6-25": "6–25 sites", "26-100": "26–100 sites", "100+": "More than 100 sites" };
  var USERS = { "0": "None", "1-99": "Under 100", "100-499": "100–499", "500-1999": "500–1,999", "2000+": "2,000 or more" };
  var ACCESS = {
    vpn: "VPN client back to the office or data center",
    proxy: "On-prem web proxy (PAC file or explicit proxy)",
    direct: "Direct to the internet, with no inspection off-network",
    na: "Doesn't apply"
  };
  var APPS = { dc: "Data center or server room", azure: "Microsoft Azure", aws: "AWS", gcp: "Google Cloud", saas: "SaaS (Microsoft 365, Salesforce and similar)" };
  var SDWAN = {
    builtin: "Yes, built into the current firewalls",
    separate: "Yes, a separate SD-WAN product",
    mpls: "No, MPLS or private WAN",
    none: "No, just internet and site-to-site VPN",
    unsure: "Not sure",
    na: "Doesn't apply"
  };
  var BREAKOUT = { local: "Locally at each branch", backhaul: "Backhauled to HQ or the data center", mixed: "Some of each", na: "Doesn't apply" };
  var BRANCH_LOCAL = { most: "Most branches", some: "A few branches", none: "No, branches are users and internet only", na: "Doesn't apply" };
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
    na: "Doesn't apply"
  };
  var DRIVERS = {
    renewal: "Hardware or subscription renewal coming up",
    remote: "Remote access pain (VPN capacity, user experience)",
    consolidate: "Consolidating vendors and tools",
    gap: "Security gap, audit finding or incident",
    cloud: "Moving apps to cloud or SaaS"
  };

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
      vpn: "Cisco Secure Client (AnyConnect)", sdwan: "Catalyst SD-WAN", mgmt: "FMC / Security Cloud Control"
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

  var SITE_TIER = { "1": 1, "2-5": 2, "6-25": 3, "26-100": 4, "100+": 5 };
  var USER_TIER = { "0": 0, "1-99": 1, "100-499": 2, "500-1999": 3, "2000+": 4 };

  function notNa(list) { return (list || []).filter(function (x) { return x !== "na"; }); }
  function has(list, v) { return Array.isArray(list) && list.indexOf(v) !== -1; }
  function term(vendor, key, fallback) {
    var t = VENDOR_TERMS[vendor] || {};
    return t[key] || fallback;
  }

  // Which questions apply given the answers so far. The UI hides the rest.
  function visible(a) {
    var multi = a.sites && a.sites !== "1";
    var users = a.users && a.users !== "0";
    return { access: !!users, sdwan: !!multi, breakout: !!multi, branchLocal: !!multi };
  }

  // Missing required answers, as question ids.
  function missing(a) {
    var v = visible(a), out = [];
    ["vendor", "sites", "users"].forEach(function (k) { if (!a[k]) out.push(k); });
    if (v.access && !(a.access && a.access.length)) out.push("access");
    if (!(a.apps && a.apps.length)) out.push("apps");
    if (v.sdwan && !a.sdwan) out.push("sdwan");
    if (v.breakout && !a.breakout) out.push("breakout");
    if (v.branchLocal && !a.branchLocal) out.push("branchLocal");
    if (!a.driver) out.push("driver");
    return out;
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
    var clouds = ["azure", "aws", "gcp"].filter(function (c) { return has(apps, c); });
    var dc = has(apps, "dc");
    var saas = has(apps, "saas");
    var branchNa = multi && a.branchLocal === "na";
    var branchLocal = multi ? (branchNa ? "none" : a.branchLocal) : null;
    var sdwan = multi ? a.sdwan : null;
    var breakout = multi ? a.breakout : null;

    // ---- Prisma Access fit: a weighted score, with the reasons kept for the page ----
    var score = 0, paWhy = [], ngfwWhy = [];
    if (userTier >= 2) { score += 2; paWhy.push(USERS[a.users] + " remote users is past the point where one VPN concentrator is comfortable to run and scale."); }
    else if (userTier === 1) { score += 1; }
    if (siteTier >= 3) { score += 2; paWhy.push("With " + SITES[a.sites].toLowerCase() + ", one cloud policy and one set of logs cuts per-site work."); }
    else if (siteTier === 2) { score += 1; }
    if (saas) { score += 1; paWhy.push("SaaS traffic can be inspected near the user instead of being hauled back through HQ."); }
    if (clouds.length) { score += 1; }
    if (has(access, "direct")) { score += 1; paWhy.push("Remote users go straight to the internet uninspected today; an always-on cloud connection closes that gap."); }
    if (has(access, "proxy")) { score += 1; paWhy.push("An on-prem proxy can move to Prisma Access explicit proxy without changing how browsers are set up."); }
    if (a.driver === "consolidate") { score += 2; paWhy.push("You want fewer vendors: Prisma Access covers remote access, web security and branch security in one service."); }
    if (a.driver === "remote") { score += 1; }
    if (a.driver === "cloud") { score += 1; }
    if (has(services, "dlp") || has(services, "casb") || has(services, "ztna")) { score += 1; }
    if (branchLocal === "most") { score -= 2; ngfwWhy.push("Most branches host servers or OT that need segmentation on site, which calls for a firewall in the building."); }
    if (!multi) { ngfwWhy.push("A single site is usually best served by an NGFW on site."); }
    if (userTier <= 1 && siteTier <= 2) { ngfwWhy.push("At this size, GlobalProtect on the main firewall handles remote access without another platform."); }

    var usePA = score >= 4 || userTier >= 3 || (siteTier >= 4 && branchLocal !== "most");

    // ---- branch model ----
    var branch = "none";
    if (multi) {
      if (!usePA) branch = "ngfw";
      else if (branchLocal === "most") branch = "ngfw";
      else if (branchLocal === "some") branch = "hybrid";
      else branch = "rn";
    }
    // Main site: stays an NGFW unless it hosts nothing and everything else is cloud-delivered.
    var hq = (usePA && !dc && branchLocal === "none" && clouds.length === 0) ? "rn" : "ngfw";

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
        summary: "NGFWs stay where you host apps or devices that need on-site enforcement. Prisma Access handles remote users" + (branch === "hybrid" ? " and branches that are only users and internet" : "") + ". One policy model and one console cover both."
      };
    }

    var sections = [];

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
      if (breakout === "backhaul") b.points.push("Branch internet is backhauled today. Moving to local breakout (with inspection at the branch NGFW or in Prisma Access) usually frees up WAN or MPLS capacity at HQ.");
      sections.push(b);
    }

    // ---- SD-WAN ----
    if (multi && sdwan !== "na") {
      var s = { id: "sdwan", title: "SD-WAN", points: [], why: [] };
      var cur = term(vendor, "sdwan", "your current SD-WAN");
      var ion = "Prisma SD-WAN (ION appliances), managed in Strata Cloud Manager, with automated tunnels to Prisma Access";
      var panos = "PAN-OS SD-WAN on the branch NGFWs, managed from Panorama";
      if (sdwan === "builtin") {
        s.why.push("SD-WAN is built into your " + vname + " firewalls, so replacing the firewall also replaces the SD-WAN.");
        if (branch === "ngfw") {
          s.recommend = panos;
          s.points.push("Path selection and link health stay on the same box as the firewall, as they are with " + cur + " today.");
          s.points.push("Bring the app SLAs (latency, jitter, loss) and link priorities from the current setup into the SD-WAN profiles.");
        } else {
          s.recommend = ion;
          s.points.push("At thin branches, the SD-WAN appliance replaces both the firewall and " + cur + "; security runs in Prisma Access.");
          if (branch === "hybrid") s.points.push("NGFW branches can use PAN-OS SD-WAN instead. Decide during design whether to standardize on one.");
        }
      } else if (sdwan === "separate") {
        s.recommend = "Keep the current SD-WAN for now, and decide on consolidation later";
        s.points.push("Prisma Access remote networks accept standard IPsec, so the existing SD-WAN can send branch traffic to Prisma Access unchanged.");
        s.points.push("Look at Prisma SD-WAN when the current SD-WAN contract comes up, especially if you want one console for SD-WAN and security.");
        s.why.push("Separating the security move from the WAN move keeps each change smaller and easier to roll back.");
      } else if (sdwan === "mpls") {
        s.recommend = "Evaluate SD-WAN to add broadband next to MPLS";
        s.points.push("MPLS can keep carrying data center traffic while internet and SaaS break out locally.");
        s.points.push("Use " + (branch === "ngfw" ? panos : ion) + ".");
        s.why.push("Private WAN plus backhauled internet is often what prompts the SD-WAN conversation during a firewall migration.");
      } else if (sdwan === "none") {
        s.recommend = "Not required on day one";
        s.points.push("Site-to-site IPsec carries over. Add SD-WAN later if branches get a second link or need app-aware path selection.");
        if (branch !== "ngfw") s.points.push("If you do add it, " + ion + " is the natural fit for thin branches.");
      } else {
        s.recommend = "Confirm during discovery";
        s.points.push("Find out whether the current firewalls do path selection across multiple links. If they do, the replacement has to as well.");
      }
      sections.push(s);
    }

    // ---- mobile users ----
    if (userTier > 0) {
      var m = { id: "mobile", title: "Remote users", points: [], why: [] };
      var vpnName = term(vendor, "vpn", "the current VPN client");
      if (usePA) {
        m.recommend = "Prisma Access mobile users with the GlobalProtect app";
        m.points.push("Users connect to the nearest Prisma Access location instead of a VPN concentrator at HQ. Internet and SaaS are inspected there, and private apps are reached through service connections.");
        if (has(access, "vpn")) m.points.push("Run GlobalProtect next to " + vpnName + " under a separate portal name, move users group by group, then retire the old VPN.");
        if (has(access, "direct")) m.points.push("Use always-on mode so protection does not depend on users remembering to connect.");
        if (has(access, "proxy")) m.points.push("Prisma Access explicit proxy can take over from the on-prem proxy using the existing PAC file approach, which helps where installing an agent is hard.");
        m.why = paWhy.slice();
      } else {
        m.recommend = "GlobalProtect on the main NGFW";
        m.points.push("A GlobalProtect portal and gateway on the HQ firewall replace " + vpnName + ", with the same security profiles as on-site users.");
        m.points.push("Authenticate with SAML against your identity provider, and use host checks (HIP) for device posture.");
        if (has(access, "direct")) m.points.push("Users go direct to the internet today. Look at always-on mode, or at Prisma Access if that traffic needs inspecting.");
        m.points.push("If you move to Prisma Access later, users keep the same GlobalProtect app.");
        m.why = ngfwWhy.slice();
      }
      sections.push(m);
    }

    // ---- private app access / service connections ----
    if (dc || clouds.length) {
      var c = { id: "private", title: "Private apps and service connections", points: [], why: [] };
      var where = [];
      if (dc) where.push("the data center");
      clouds.forEach(function (k) { where.push(APPS[k].replace("Microsoft ", "")); });
      if (usePA) {
        c.recommend = "Service connections from Prisma Access to " + listJoin(where);
        c.points.push("A service connection is an IPsec tunnel, usually running BGP, between Prisma Access and a site that hosts apps. Remote users and branches reach private apps through it.");
        c.points.push("Security policy is enforced where traffic enters Prisma Access (mobile users and remote networks). The firewall at the app site still protects inbound and east-west traffic.");
        c.points.push("Build two service connections to each site for redundancy, and plan which prefixes each one advertises.");
        if (clouds.length || has(services, "ztna")) c.points.push("For app-level access without routing users onto whole networks, look at ZTNA Connector, especially for cloud-hosted apps.");
        c.why.push("You said apps live in " + listJoin(where) + ".");
      } else {
        c.recommend = "Site-to-site IPsec or SD-WAN from branches to " + listJoin(where);
        c.points.push("Branches and GlobalProtect users reach private apps through the main firewall, the same way they do today.");
        c.why.push("Without Prisma Access, private app traffic runs through the HQ firewall.");
      }
      sections.push(c);
    }

    // ---- data center / main site ----
    var d = { id: "dc", title: dc ? "Data center and HQ" : "Main site", points: [], why: [] };
    if (hq === "ngfw") {
      d.recommend = dc ? "An NGFW high-availability pair at the data center" : "An NGFW at the main site";
      d.points.push("This firewall handles inbound access to published apps, segmentation between server zones, and" + (usePA ? " the service connection to Prisma Access." : " remote access through GlobalProtect."));
      if (dc) d.points.push("Use inbound decryption for published apps you want to inspect, and zones around critical servers.");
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
      p.why.push("You said apps live in " + listJoin(clouds.map(function (k) { return APPS[k].replace("Microsoft ", ""); })) + ".");
      sections.push(p);
    }

    // ---- management ----
    var g = { id: "mgmt", title: "Management and identity", points: [], why: [] };
    g.recommend = usePA ? "Strata Cloud Manager for NGFWs and Prisma Access together" : "Strata Cloud Manager or Panorama";
    g.points.push("Replaces " + term(vendor, "mgmt", "your current management tool") + ". Shared objects, security profiles and policy are written once and applied to the NGFWs" + (usePA ? " and Prisma Access" : "") + ".");
    if (usePA) g.points.push("Panorama is still supported if you prefer on-prem management. Settle that early, because it decides where policy lives.");
    else g.points.push("Panorama suits on-prem management. Strata Cloud Manager is cloud-delivered and is the path if Prisma Access is added later.");
    g.points.push("Cloud Identity Engine connects to your directory (Active Directory, Entra ID or Okta), so rules can use users and groups instead of IP addresses.");
    sections.push(g);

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

    // ---- migration order ----
    var phases = [];
    phases.push({ title: "Discover and clean up", steps: [
      "Export the current " + vname + " configuration and rule hit counts. Remove unused, shadowed and duplicate rules before translating anything.",
      "Write down NAT, site-to-site VPNs (including to partners), dynamic routing, identity sources and certificates."
    ]});
    var foundation = ["Set up " + (usePA ? "Strata Cloud Manager and the Prisma Access tenant" : "Strata Cloud Manager or Panorama") + ", logging and Cloud Identity Engine."];
    if (usePA && (dc || clouds.length)) foundation.push("Bring up service connections to " + listJoin(dcAndClouds(dc, clouds)) + " and check routing before any users move.");
    phases.push({ title: "Build the foundation", steps: foundation });
    phases.push({ title: "Translate policy", steps: [
      "Translate rules and objects with Palo Alto's migration tools or services. Review the output; don't trust it blindly.",
      "Start with rules that match what you have today. Use Policy Optimizer to move to App-ID once traffic is flowing, not during cutover."
    ]});

    var mobileP = userTier > 0 ? { title: "Move remote users", steps: [
      "Pilot " + (usePA ? "Prisma Access with GlobalProtect" : "GlobalProtect on the new firewall") + " with IT and a small group of users, alongside the old VPN.",
      "Move users group by group, then retire " + term(vendor, "vpn", "the old VPN") + "."
    ]} : null;
    var hqP = hq === "ngfw" ? { title: dc ? "Cut over the data center / HQ" : "Cut over the main site", steps: [
      "Cut over in a maintenance window, then check NAT, inbound apps and routing. Keep the old firewall available for rollback.",
      "Leave security profiles in alert mode for a short period, then switch to block once false positives are tuned out."
    ]} : null;
    var branchP = multi ? { title: "Move branches in waves", steps: [
      "Pilot one or two representative branches first, including one with the most complex setup.",
      branch === "ngfw" ? "Roll out in waves from the branch template. Group waves by region or renewal date." :
        branch === "rn" ? "Point the existing branch edge at Prisma Access as a remote network first, then replace the hardware on the renewal schedule." :
        "Branches that are users and internet only become remote networks. Branches with local servers get an NGFW from the branch template."
    ]} : null;
    var cloudP = clouds.length ? { title: "Protect cloud networks", steps: [
      "Add Cloud NGFW or VM-Series to the hub or transit network, then move workload routing through it one segment at a time."
    ]} : null;

    var middle;
    if (a.driver === "remote" || (usePA && (has(access, "direct") || a.driver === "consolidate"))) middle = [mobileP, hqP, branchP, cloudP];
    else if (a.driver === "cloud") middle = [cloudP, mobileP, hqP, branchP];
    else middle = [hqP, mobileP, branchP, cloudP];
    middle.forEach(function (x) { if (x) phases.push(x); });

    phases.push({ title: "Harden and retire", steps: [
      "Roll out decryption by category, with agreed exclusions, and check app breakage before widening it.",
      "Decommission the " + vname + " devices and licenses, and remove the old VPN client from endpoints."
    ]});
    var orderNote = a.driver === "renewal" ? "Renewal dates come first: if subscriptions expire at different times, move whatever expires soonest." :
      a.driver === "remote" ? "Remote users go first because remote access is the pain point. It's also low risk, since nothing on site changes." :
      a.driver === "gap" ? "Close the specific gap first. If it is remote or branch traffic, those phases can move up." : "";

    // ---- questions for the discovery call ----
    var questions = [
      "How many security and NAT rules are there, and how many have had hits in the last 90 days?",
      "What dynamic routing (BGP, OSPF) runs at the data center and branches?",
      "Are there site-to-site VPNs to partners or vendors? Those need to be rebuilt and coordinated with the other side.",
      "What is the identity provider (Active Directory, Entra ID, Okta), and is MFA already in place for remote access?"
    ];
    if (has(services, "ssl") || suggested.some(function (x) { return x.key === "ssl"; })) questions.push("Is there an internal PKI to issue the decryption certificate, and how are certificates pushed to endpoints?");
    if (usePA) questions.push("Where are users and branches located, and are there data residency rules that affect which Prisma Access locations to use?");
    if (sdwan === "builtin" || sdwan === "mpls") questions.push("How many WAN links does each site have, and which apps need SLAs?");
    if (vendor === "meraki") questions.push("Meraki MX often comes with Meraki switches and wireless. What stays on the Meraki dashboard after the move?");
    if (multi) questions.push("Which branches host servers, OT or IoT devices? That decides NGFW versus remote network for each site.");
    questions.push("What throughput and connection counts does each site need? Your Palo Alto account team uses these for sizing; this page does not size anything.");

    // ---- diagram model ----
    var diagram = {
      usePA: usePA,
      mobile: userTier > 0,
      branchNgfw: branch === "ngfw" || branch === "hybrid",
      branchRn: branch === "rn" || branch === "hybrid",
      hq: hq, dc: dc,
      clouds: clouds,
      saas: saas,
      sdwan: multi && (sdwan === "builtin" || sdwan === "mpls") ? (branch === "ngfw" ? "PAN-OS SD-WAN" : "Prisma SD-WAN") : (sdwan === "separate" ? "Existing SD-WAN" : "")
    };

    var chips = [
      { label: "Pattern", value: pattern.title },
      { label: "Prisma Access", value: usePA ? "Recommended" : "Optional, later" },
      { label: "Branches", value: !multi ? "Single site" : branch === "ngfw" ? "NGFW" : branch === "rn" ? "Remote networks" : "Mixed" },
      { label: "Remote users", value: userTier === 0 ? "None" : usePA ? "Prisma Access" : "GlobalProtect on NGFW" }
    ];

    return {
      vendorName: vname, pattern: pattern, chips: chips, sections: sections,
      services: mapped, suggested: suggested, phases: phases, orderNote: orderNote,
      questions: questions, diagram: diagram, score: score
    };
  }

  function dcAndClouds(dc, clouds) {
    var w = [];
    if (dc) w.push("the data center");
    clouds.forEach(function (k) { w.push(APPS[k].replace("Microsoft ", "")); });
    return w;
  }
  function listJoin(arr) {
    if (arr.length <= 1) return arr.join("");
    return arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
  }

  var api = {
    VENDORS: VENDORS, SITES: SITES, USERS: USERS, ACCESS: ACCESS, APPS: APPS, SDWAN: SDWAN,
    BREAKOUT: BREAKOUT, BRANCH_LOCAL: BRANCH_LOCAL, SERVICES: SERVICES, DRIVERS: DRIVERS,
    VENDOR_TERMS: VENDOR_TERMS, visible: visible, missing: missing, design: design
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FWRules = api;
})(this);
