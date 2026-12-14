// Questionnaire UI: renders questions, saves answers (localStorage + URL fragment), renders the design.
(function () {
  "use strict";
  var R = window.FWRules;
  var KEY = "fwmigration:answers";
  var MULTI = R.MULTI;

  // group: a heading shown above the first question of each group. short: label in the progress list.
  var QUESTIONS = [
    { id: "vendor", group: "Today's estate", short: "Current vendor", title: "Which firewall vendor do you mainly run today?", opts: R.VENDORS },
    { id: "otherVendors", short: "Other vendors", title: "Any other firewall vendors in the estate?", help: "Pick all that apply, including Palo Alto firewalls you already have.", opts: R.OTHER_VENDORS, optional: true },
    { id: "sites", short: "Sites", title: "How many locations have a firewall today?", help: "Count HQ, data centers and branches.", opts: R.SITES },
    { id: "regions", short: "Footprint", title: "Where are your sites and users?", opts: R.REGIONS },
    { id: "rules", short: "Rule count", title: "Roughly how many security rules are there, across all firewalls?", help: "A rough idea is fine. This drives translation effort more than anything else.", opts: R.RULES },
    { id: "users", group: "Users and identity", short: "Remote users", title: "How many people work remotely at least some of the time?", opts: R.USERS },
    { id: "access", short: "How users connect", title: "How do remote users connect today?", help: "Pick all that apply.", opts: R.ACCESS },
    { id: "identity", short: "Identity", title: "Where do users and groups live?", opts: R.IDENTITY },
    { id: "apps", group: "Apps and network", short: "Where apps live", title: "Where do your applications live?", help: "Pick all that apply.", opts: R.APPS },
    { id: "dcs", short: "Data centers", title: "How many data centers or colocation sites host apps?", opts: R.DCS },
    { id: "sdwan", short: "SD-WAN", title: "Do you run SD-WAN between sites?", opts: R.SDWAN },
    { id: "breakout", short: "Branch internet", title: "Where does branch internet traffic go out?", opts: R.BREAKOUT },
    { id: "branchLocal", short: "Branch servers / OT", title: "Do branches host local servers, OT or IoT devices that need segmentation on site?", opts: R.BRANCH_LOCAL },
    { id: "nat", short: "NAT", title: "What NAT do you rely on today?", help: "Pick all that apply. NAT is where firewall migrations most often break.", opts: R.NAT },
    { id: "services", group: "Security and compliance", short: "Security services", title: "Which security services do you use today?", help: "Pick all that apply. Leave blank if you're not sure.", opts: R.SERVICES, optional: true },
    { id: "compliance", short: "Compliance", title: "Which compliance requirements apply?", help: "Pick all that apply.", opts: R.COMPLIANCE },
    { id: "driver", group: "The project", short: "Reason for the move", title: "What's the main reason for the move?", opts: R.DRIVERS },
    { id: "timeline", short: "Timeline", title: "When do current firewall contracts or support end?", opts: R.TIMELINE },
    { id: "budget", short: "Cost priority", title: "What matters most on cost?", help: "This shapes the cost and licensing advice. No prices are given.", opts: R.BUDGET }
  ];
  // Changing these shows, hides or relabels other questions.
  var RERENDER = { vendor: 1, sites: 1, users: 1, apps: 1 };

  var form = document.getElementById("q");
  var built = false;      // a design has been generated (or arrived in a share link)
  var changed = {};       // question ids changed since the design was last generated
  var answers = load();

  // ---------- state ----------
  function encode(a) {
    var p = new URLSearchParams();
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (Array.isArray(v)) { if (v.length) p.set(k, v.join(",")); }
      else if (v) p.set(k, v);
    });
    return p.toString();
  }
  function decode(s) {
    var p = new URLSearchParams(s), a = {};
    QUESTIONS.forEach(function (q) {
      var v = p.get(q.id);
      if (v == null) return;
      if (MULTI[q.id]) {
        var list = v.split(",").filter(function (x) { return Object.prototype.hasOwnProperty.call(q.opts, x); });
        // "Doesn't apply" can't sit next to real answers, even in a hand-edited link.
        a[q.id] = list.length > 1 ? list.filter(function (x) { return x !== "na"; }) : list;
      }
      else if (Object.prototype.hasOwnProperty.call(q.opts, v)) a[q.id] = v;
    });
    return a;
  }
  function load() {
    if (location.hash.length > 1) {
      var h = decode(location.hash.slice(1));
      if (Object.keys(h).length) { built = true; return h; }
    }
    try { return decode(localStorage.getItem(KEY) || ""); } catch (e) { return {}; }
  }
  function save() {
    var s = encode(answers);
    try { localStorage.setItem(KEY, s); } catch (e) {}
    if (built) history.replaceState(null, "", s ? "#" + s : location.pathname);
  }

  // ---------- questions ----------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderQuestions() {
    form.textContent = "";
    var vis = R.visible(answers), n = 0;
    QUESTIONS.forEach(function (q) {
      if (q.group) form.appendChild(el("h2", "qgroup", q.group));
      var fs = el("fieldset", "card question");
      fs.id = "q-" + q.id;
      var shown = vis[q.id] !== false;
      fs.hidden = !shown;
      if (shown) n++;
      var lg = el("legend");
      lg.appendChild(el("span", "qnum", String(n)));
      lg.appendChild(el("span", "qtitle", q.title));
      if (q.optional) lg.appendChild(el("span", "opt", "optional"));
      fs.appendChild(lg);
      if (q.help) fs.appendChild(el("p", "help", q.help));
      var grid = el("div", "opts" + (Object.keys(q.opts).length > 5 ? " opts-wide" : ""));
      Object.keys(q.opts).forEach(function (val) {
        if (q.id === "otherVendors" && val === answers.vendor) return;
        var lab = el("label", "opt-tile" + (val === "na" ? " opt-na" : ""));
        var inp = document.createElement("input");
        inp.type = MULTI[q.id] ? "checkbox" : "radio";
        inp.name = q.id; inp.value = val;
        inp.checked = MULTI[q.id] ? (answers[q.id] || []).indexOf(val) !== -1 : answers[q.id] === val;
        lab.appendChild(inp);
        var txt = el("span", "opt-text");
        txt.appendChild(el("span", "opt-label", q.opts[val]));
        if (q.id === "services" && answers.vendor && answers.vendor !== "other") {
          var t = (R.VENDOR_TERMS[answers.vendor] || {})[val];
          if (t) txt.appendChild(el("span", "opt-sub", t));
        }
        lab.appendChild(txt);
        grid.appendChild(lab);
      });
      fs.appendChild(grid);
      form.appendChild(fs);
    });
    renderProgress();
  }

  function renderProgress() {
    var vis = R.visible(answers), miss = R.missing(answers);
    var list = document.getElementById("progress-list");
    list.textContent = "";
    var total = 0, done = 0;
    QUESTIONS.forEach(function (q) {
      if (vis[q.id] === false) return;
      var ok = q.optional ? (answers[q.id] || []).length > 0 : miss.indexOf(q.id) === -1;
      // Only required questions count toward "x of y", so skipping an optional one still reaches 100%.
      if (!q.optional) { total++; if (ok) done++; }
      var li = el("li", (ok ? "done" : "") + (q.optional ? " optional" : ""));
      var a = el("a", null, shortTitle(q));
      a.href = "#q-" + q.id;
      a.addEventListener("click", function (ev) { ev.preventDefault(); document.getElementById("q-" + q.id).scrollIntoView({ behavior: "smooth", block: "start" }); });
      li.appendChild(a);
      list.appendChild(li);
    });
    document.getElementById("progress-n").textContent = done;
    document.getElementById("progress-total").textContent = total;
    // CSSOM writes are allowed under the CSP; style attributes in markup are not.
    document.getElementById("progress-fill").style.width = Math.round(done / total * 100) + "%";
  }
  function shortTitle(q) { return q.short; }

  form.addEventListener("change", function (ev) {
    var t = ev.target, id = t.name;
    if (MULTI[id]) {
      // "Doesn't apply" excludes everything else in the same question, and the reverse.
      if (t.checked) {
        form.querySelectorAll('input[name="' + id + '"]').forEach(function (i) {
          if (i !== t && (t.value === "na" || i.value === "na")) i.checked = false;
        });
      }
      answers[id] = Array.prototype.map.call(form.querySelectorAll('input[name="' + id + '"]:checked'), function (i) { return i.value; });
    } else {
      answers[id] = t.value;
      // The main vendor can't also be an "other" vendor.
      if (id === "vendor" && answers.otherVendors) answers.otherVendors = answers.otherVendors.filter(function (v) { return v !== t.value; });
    }
    save();
    if (RERENDER[id]) {
      var y = window.scrollY;
      renderQuestions();
      window.scrollTo(0, y);
      var again = form.querySelector('input[name="' + id + '"][value="' + t.value + '"]');
      if (again) again.focus({ preventScroll: true });
    } else {
      renderProgress();
    }
    document.getElementById("build-hint").textContent = "";
    if (built) { changed[id] = true; markStale(); }
  });

  // ---------- generate / update ----------
  function firstMissing() {
    var miss = R.missing(answers);
    return miss.length ? QUESTIONS.filter(function (x) { return x.id === miss[0]; })[0] : null;
  }
  function goToQuestion(q) {
    var fs = document.getElementById("q-" + q.id);
    fs.scrollIntoView({ behavior: "smooth", block: "start" });
    fs.classList.add("flag");
    setTimeout(function () { fs.classList.remove("flag"); }, 1600);
  }
  // Out-of-date state: dim the design, show the inline note and the sticky update bar.
  function markStale() {
    var n = Object.keys(changed).length;
    var stale = built && n > 0;
    document.getElementById("design").classList.toggle("stale", stale);
    document.getElementById("stale-note").hidden = !stale;
    var bar = document.getElementById("update-bar");
    bar.hidden = !stale;
    if (!stale) return;
    var q = firstMissing();
    document.getElementById("update-text").textContent = q
      ? "Your changes added a question: " + q.short.toLowerCase() + "."
      : "You changed " + n + " answer" + (n === 1 ? "" : "s") + " since the design was built.";
    document.getElementById("update-go").textContent = q ? "Go to question" : "Update design";
  }
  function generate() {
    var q = firstMissing();
    var hint = document.getElementById("build-hint");
    if (q) {
      var miss = R.missing(answers).length;
      hint.textContent = miss === 1 ? "One question left: " + q.short.toLowerCase() + "." : miss + " questions left. Starting with " + q.short.toLowerCase() + ".";
      goToQuestion(q);
      return;
    }
    hint.textContent = "";
    var prev = built ? current : null;
    built = true;
    changed = {};
    save();
    renderDesign(prev);
    markStale();
    document.getElementById("build-label").textContent = "Update design";
    document.getElementById("design").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.getElementById("build").addEventListener("click", generate);
  document.querySelectorAll(".js-update").forEach(function (b) { b.addEventListener("click", generate); });
  document.getElementById("update-go").addEventListener("click", function () {
    var q = firstMissing();
    if (q) goToQuestion(q); else generate();
  });

  // Every "Start over" button clears the answers, the saved copy and the share link.
  function hasAnswers() {
    return Object.keys(answers).some(function (k) { var v = answers[k]; return Array.isArray(v) ? v.length : !!v; });
  }
  function clearAll() {
    answers = {}; built = false; changed = {};
    document.getElementById("build-label").textContent = "Build my design";
    document.getElementById("changes").hidden = true;
    try { localStorage.removeItem(KEY); } catch (e) {}
    history.replaceState(null, "", location.pathname);
    document.getElementById("design").hidden = true;
    document.getElementById("build-hint").textContent = "";
    renderQuestions();
    markStale();
  }
  // Styled replacement for window.confirm. The buttons settle the answer themselves rather than
  // relying on the dialog's close event; Esc and a click on the backdrop count as Cancel.
  var dlg = document.getElementById("confirm-dialog");
  var settle = null;
  function finish(yes) {
    if (dlg.open) dlg.close();
    var fn = settle; settle = null;
    if (fn) fn(yes);
  }
  function askConfirm(title, text, ok) {
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-text").textContent = text;
    document.getElementById("confirm-ok").textContent = ok;
    if (settle) finish(false);
    dlg.showModal();
    return new Promise(function (resolve) { settle = resolve; });
  }
  document.getElementById("confirm-ok").addEventListener("click", function () { finish(true); });
  document.getElementById("confirm-cancel").addEventListener("click", function () { finish(false); });
  dlg.addEventListener("cancel", function (ev) { ev.preventDefault(); finish(false); });
  dlg.addEventListener("click", function (ev) { if (ev.target === dlg) finish(false); });

  function startOver() {
    if (!hasAnswers()) { clearAll(); showLanding(); return; }
    askConfirm("Start over?", "This clears every answer, the saved copy on this device and the share link. It can't be undone.", "Clear answers").then(function (yes) {
      if (!yes) return;
      clearAll();
      showLanding();
    });
  }
  document.querySelectorAll(".js-reset").forEach(function (b) { b.addEventListener("click", startOver); });

  // ---------- design ----------
  var current = null;

  // Compare the previous design with the new one, in words a person would use.
  function diff(prev, d) {
    var out = [], changedIds = {}, newPoints = {};
    if (prev.pattern.title !== d.pattern.title) out.push("Pattern: " + prev.pattern.title + " → " + d.pattern.title);
    d.chips.forEach(function (c) {
      var o = prev.chips.filter(function (x) { return x.label === c.label; })[0];
      if (o && o.value !== c.value && c.label !== "Pattern") out.push(c.label + ": " + o.value + " → " + c.value);
    });
    var prevById = {};
    prev.sections.forEach(function (s) { prevById[s.id] = s; });
    d.sections.forEach(function (s) {
      var o = prevById[s.id];
      if (!o) { out.push("Added: " + s.title); changedIds[s.id] = true; return; }
      delete prevById[s.id];
      var fresh = s.points.filter(function (p) { return o.points.indexOf(p) === -1; });
      var gone = o.points.filter(function (p) { return s.points.indexOf(p) === -1; }).length;
      fresh.forEach(function (p) { newPoints[p] = true; });
      if (o.recommend !== s.recommend) { out.push(s.title + ": recommendation changed"); changedIds[s.id] = true; }
      else if (fresh.length || gone) { out.push(s.title + ": " + detailCount(fresh.length, gone)); changedIds[s.id] = true; }
      else if (o.why.join() !== s.why.join()) { out.push(s.title + ": reasons updated"); changedIds[s.id] = true; }
    });
    Object.keys(prevById).forEach(function (id) { out.push("Removed: " + prevById[id].title); });
    if (JSON.stringify(prev.services) !== JSON.stringify(d.services) || JSON.stringify(prev.suggested) !== JSON.stringify(d.suggested)) out.push("Security services mapping changed");
    if (JSON.stringify(prev.phases) !== JSON.stringify(d.phases) || prev.orderNote !== d.orderNote) out.push("Migration order changed");
    if (JSON.stringify(prev.questions) !== JSON.stringify(d.questions)) out.push("Questions for the discovery call changed");
    return { lines: out, ids: changedIds, points: newPoints };
  }
  function detailCount(added, removed) {
    var parts = [];
    if (added) parts.push(added + " new point" + (added === 1 ? "" : "s"));
    if (removed) parts.push(removed + " removed");
    return parts.join(", ");
  }

  function renderDesign(prev) {
    var d = current = R.design(answers);
    var delta = prev ? diff(prev, d) : null;
    var box = document.getElementById("changes"), list = document.getElementById("changes-list");
    list.textContent = "";
    box.hidden = !delta;
    if (delta) {
      if (!delta.lines.length) list.appendChild(el("li", null, "Your changes didn't change the recommendations."));
      delta.lines.forEach(function (t) { list.appendChild(el("li", null, t)); });
      // Restart the highlight animation on repeated updates.
      box.classList.remove("flash"); void box.offsetWidth; box.classList.add("flash");
    }
    document.getElementById("design").hidden = false;
    document.getElementById("design-title").textContent = d.pattern.title;
    document.getElementById("design-summary").textContent = d.pattern.summary;

    var chips = document.getElementById("chips");
    chips.textContent = "";
    d.chips.forEach(function (c) {
      var w = el("div", "chip-item");
      w.appendChild(el("dt", null, c.label));
      w.appendChild(el("dd", null, c.value));
      chips.appendChild(w);
    });

    var box = document.getElementById("diagram");
    box.textContent = "";
    box.appendChild(diagram(d.diagram));

    var secs = document.getElementById("sections");
    secs.textContent = "";
    d.sections.forEach(function (s) {
      var c = el("section", "card block" + (delta && delta.ids[s.id] ? " changed" : ""));
      var h = el("h3", null, s.title);
      if (delta && delta.ids[s.id]) h.appendChild(el("span", "badge", "Updated"));
      c.appendChild(h);
      var rec = el("p", "recommend");
      rec.appendChild(el("span", "rec-label", "Recommend"));
      rec.appendChild(document.createTextNode(s.recommend));
      c.appendChild(rec);
      var ul = el("ul", "points");
      s.points.forEach(function (p) { ul.appendChild(el("li", delta && delta.points[p] ? "new-point" : null, p)); });
      c.appendChild(ul);
      if (s.why && s.why.length) {
        var w = el("div", "why");
        w.appendChild(el("p", "why-label", "Why, from your answers"));
        var wl = el("ul");
        s.why.forEach(function (p) { wl.appendChild(el("li", null, p)); });
        w.appendChild(wl);
        c.appendChild(w);
      }
      secs.appendChild(c);
    });

    var tbl = document.getElementById("svc-table");
    tbl.textContent = "";
    if (d.services.length) {
      var th = el("thead"), tr = el("tr");
      ["Service", "Today (" + shortVendor(answers.vendor) + ")", "Palo Alto capability", "Notes"].forEach(function (h) { tr.appendChild(el("th", null, h)); });
      th.appendChild(tr); tbl.appendChild(th);
      var tb = el("tbody");
      d.services.forEach(function (r) {
        var row = el("tr");
        row.appendChild(el("td", "svc", r.service));
        row.appendChild(el("td", "muted", r.current));
        row.appendChild(el("td", "palo", r.palo));
        row.appendChild(el("td", null, r.note));
        tb.appendChild(row);
      });
      tbl.appendChild(tb);
      tbl.parentNode.hidden = false;
    } else {
      tbl.parentNode.hidden = true;
    }
    var sg = document.getElementById("suggested");
    sg.textContent = "";
    if (d.suggested.length) {
      sg.appendChild(el("p", "why-label", d.services.length ? "Also worth adding" : "You didn't select any services. These are worth starting with"));
      var sl = el("ul", "points");
      d.suggested.forEach(function (s) {
        var li = el("li");
        li.appendChild(el("strong", null, s.palo + ": "));
        li.appendChild(document.createTextNode(s.note));
        sl.appendChild(li);
      });
      sg.appendChild(sl);
    }

    document.getElementById("order-note").textContent = d.orderNote || "Lower-risk changes come first, and each phase has a rollback point.";
    var ph = document.getElementById("phases");
    ph.textContent = "";
    d.phases.forEach(function (p) {
      var li = el("li");
      li.appendChild(el("h4", null, p.title));
      var ul = el("ul");
      p.steps.forEach(function (s) { ul.appendChild(el("li", null, s)); });
      li.appendChild(ul);
      ph.appendChild(li);
    });

    var ql = document.getElementById("questions");
    ql.textContent = "";
    d.questions.forEach(function (q) { ql.appendChild(el("li", null, q)); });
  }

  function shortVendor(v) {
    return { fortinet: "FortiGate", cisco: "Cisco", meraki: "Meraki", sonicwall: "SonicWall", other: "current" }[v] || "current";
  }

  // ---------- diagram (SVG, logical view) ----------
  var NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  function diagram(m) {
    var W = 920, NW = 210, NH = 56, GAP = 22;
    var left = [], right = [];
    if (m.mobile) left.push({ id: "mobile", t: "Remote users", sub: "GlobalProtect app" });
    if (m.hq === "rn") left.push({ id: "hqrn", t: "Main office", sub: "Remote network" });
    // Show the site count only when every branch is the same type; a mixed estate splits it in unknown proportions.
    var bt = "Branches" + (m.sitesLabel && !(m.branchNgfw && m.branchRn) ? " (" + m.sitesLabel + " sites)" : "");
    if (m.branchNgfw) left.push({ id: "bngfw", t: bt, sub: "NGFW on site" });
    if (m.branchRn) left.push({ id: "brn", t: bt, sub: m.sdwan === "Prisma SD-WAN" ? "Prisma SD-WAN edge" : "Existing or SD-WAN edge" });
    if (m.hq === "ngfw") right.push({ id: "hq", t: m.dc ? (m.dcLabel ? "Data centers (" + m.dcLabel + ")" : "Data center / HQ") : "Main site", sub: m.dc ? (m.dcLabel ? "NGFW HA pair at each" : "NGFW HA pair") : "NGFW", strong: true });
    m.clouds.forEach(function (c) {
      right.push({ id: c, t: { azure: "Azure", aws: "AWS", gcp: "Google Cloud" }[c], sub: c === "gcp" ? "VM-Series" : "Cloud NGFW or VM-Series" });
    });
    right.push({ id: "saas", t: m.saas ? "SaaS and internet" : "Internet", sub: "" });

    var rows = Math.max(left.length, right.length, 2);
    var bodyH = rows * NH + (rows - 1) * GAP;
    var top = 20, H = top + bodyH + 40 + 44 + 16;
    var svg = s("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "class": "arch" });
    svg.appendChild(s("title", {}, "Logical architecture: " + (m.usePA ? "Prisma Access in the middle" : "NGFW-led") + ", " + left.map(function (n) { return n.t + " (" + n.sub + ")"; }).concat(right.map(function (n) { return n.t; })).join(", ")));

    function place(list, x) {
      var h = list.length * NH + (list.length - 1) * GAP;
      var y0 = top + (bodyH - h) / 2;
      list.forEach(function (n, i) { n.x = x; n.y = y0 + i * (NH + GAP); n.w = NW; n.h = NH; });
    }
    place(left, 12);
    place(right, W - NW - 12);
    var cw = 200, ch = m.usePA ? 96 : 60;
    var center = { id: "center", x: (W - cw) / 2, y: top + (bodyH - ch) / 2 - (m.branchNgfw && m.usePA ? 18 : 0), w: cw, h: ch };

    var edges = s("g", { "class": "edges" }), labels = s("g", { "class": "labels" }), nodes = s("g", { "class": "nodes" });
    svg.appendChild(edges); svg.appendChild(nodes); svg.appendChild(labels);

    function byId(id) { return left.concat(right).filter(function (n) { return n.id === id; })[0]; }
    function edge(a, b, label, opts) {
      opts = opts || {};
      var x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2;
      var d;
      if (opts.under) {
        var yu = center.y + center.h + 34;
        d = "M" + x1 + "," + y1 + " C" + (x1 + 80) + "," + yu + " " + (x2 - 80) + "," + yu + " " + x2 + "," + y2;
      } else {
        var mx = (x1 + x2) / 2;
        d = "M" + x1 + "," + y1 + " C" + mx + "," + y1 + " " + mx + "," + y2 + " " + x2 + "," + y2;
      }
      edges.appendChild(s("path", { d: d, "class": "edge" + (opts.dashed ? " dashed" : "") + (opts.accent ? " accent" : "") }));
      if (label) {
        // Labels sit just above the line where it leaves (or enters) a side node, so they never cross a box.
        var lx, ly, anchor;
        if (opts.under) { lx = (x1 + x2) / 2; ly = center.y + center.h + 30 + 16; anchor = "middle"; }
        else if (opts.atStart) { lx = x1 + 6; ly = y1 - 7; anchor = "start"; }
        else { lx = x2 - 6; ly = y2 - 7; anchor = "end"; }
        labels.appendChild(s("text", { x: lx, y: ly, "class": "edge-label", "text-anchor": anchor }, label));
      }
    }
    function node(n, cls) {
      var g = s("g", { "class": "node " + (cls || "") });
      g.appendChild(s("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: 8 }));
      var cy = n.sub ? n.y + n.h / 2 - 4 : n.y + n.h / 2 + 5;
      g.appendChild(s("text", { x: n.x + n.w / 2, y: cy, "text-anchor": "middle", "class": "n-title" }, n.t));
      if (n.sub) g.appendChild(s("text", { x: n.x + n.w / 2, y: cy + 18, "text-anchor": "middle", "class": "n-sub" }, n.sub));
      nodes.appendChild(g);
    }

    if (m.usePA) {
      left.forEach(function (n) {
        if (n.id === "mobile") edge(n, center, "GlobalProtect", { accent: true, atStart: true });
        else if (n.id === "brn" || n.id === "hqrn") edge(n, center, m.sdwan && n.id === "brn" ? "IPsec / " + m.sdwan : "IPsec", { accent: true, atStart: true });
      });
      right.forEach(function (n) {
        if (n.id === "saas") edge(center, n, "Inspected", { accent: true });
        else edge(center, n, "Service connection", {});
      });
      var bn = byId("bngfw"), hq = byId("hq");
      if (bn && hq) edge(bn, hq, m.sdwan === "PAN-OS SD-WAN" ? "PAN-OS SD-WAN / IPsec" : "IPsec / SD-WAN", { under: true, dashed: true });
      else if (bn) edge(bn, byId("saas"), "Local breakout", { under: true, dashed: true });
    } else {
      left.forEach(function (n) {
        edge(n, center, n.id === "mobile" ? "GlobalProtect" : "IPsec / SD-WAN", { atStart: true });
      });
      right.forEach(function (n) { edge(center, n, n.id === "hq" ? "to HQ gateway" : "", { dashed: n.id !== "hq" && n.id !== "saas" }); });
    }

    left.concat(right).forEach(function (n) { node(n, n.strong ? "strong" : ""); });
    var cg = s("g", { "class": "node center" + (m.usePA ? " pa" : "") });
    cg.appendChild(s("rect", { x: center.x, y: center.y, width: center.w, height: center.h, rx: m.usePA ? 28 : 8 }));
    cg.appendChild(s("text", { x: W / 2, y: center.y + center.h / 2 - (m.usePA ? 4 : -5), "text-anchor": "middle", "class": "n-title" }, m.usePA ? "Prisma Access" : "Internet"));
    if (m.usePA) cg.appendChild(s("text", { x: W / 2, y: center.y + center.h / 2 + 16, "text-anchor": "middle", "class": "n-sub" }, "Cloud-delivered security"));
    nodes.appendChild(cg);

    // Management bar
    var my = H - 44 - 12;
    var mg = s("g", { "class": "mgmt" });
    mg.appendChild(s("rect", { x: 12, y: my, width: W - 24, height: 44, rx: 8 }));
    mg.appendChild(s("text", { x: W / 2, y: my + 27, "text-anchor": "middle" }, "Managed from " + (m.usePA ? "Strata Cloud Manager" : "Strata Cloud Manager or Panorama") + " · identity from Cloud Identity Engine"));
    svg.appendChild(mg);
    return svg;
  }

  // ---------- export ----------
  function asText() {
    var d = current, out = [];
    out.push("FIREWALL MIGRATION DISCOVERY: RECOMMENDED DESIGN");
    out.push("Moving from: " + d.vendorName);
    out.push("");
    out.push("Pattern: " + d.pattern.title);
    out.push(d.pattern.summary);
    out.push("");
    out.push("ANSWERS");
    QUESTIONS.forEach(function (q) {
      var v = answers[q.id];
      if (R.visible(answers)[q.id] === false || v == null) return;
      var txt = Array.isArray(v) ? (v.length ? v.map(function (x) { return q.opts[x]; }).join("; ") : "none") : q.opts[v];
      out.push("- " + shortTitle(q) + ": " + txt);
    });
    d.sections.forEach(function (s) {
      out.push("");
      out.push(s.title.toUpperCase());
      out.push("Recommend: " + s.recommend);
      s.points.forEach(function (p) { out.push("- " + p); });
      if (s.why.length) { out.push("Why:"); s.why.forEach(function (p) { out.push("  - " + p); }); }
    });
    if (d.services.length) {
      out.push("");
      out.push("SECURITY SERVICES");
      d.services.forEach(function (r) { out.push("- " + r.service + ": " + r.current + " -> " + r.palo + ". " + r.note); });
    }
    if (d.suggested.length) {
      out.push("Also worth adding:");
      d.suggested.forEach(function (r) { out.push("- " + r.palo + ": " + r.note); });
    }
    out.push("");
    out.push("MIGRATION ORDER");
    if (d.orderNote) out.push(d.orderNote);
    d.phases.forEach(function (p, i) {
      out.push((i + 1) + ". " + p.title);
      p.steps.forEach(function (s) { out.push("   - " + s); });
    });
    out.push("");
    out.push("QUESTIONS FOR THE DISCOVERY CALL");
    d.questions.forEach(function (q) { out.push("- " + q); });
    out.push("");
    out.push("A starting point for design, not a config conversion, sizing or quote. Not affiliated with Palo Alto Networks.");
    out.push(location.origin + location.pathname + "#" + encode(answers));
    return out.join("\n");
  }

  function copy(text, msg) {
    var st = document.getElementById("copy-status");
    function done(ok) {
      st.textContent = ok ? msg : "Couldn't copy. Your browser blocked clipboard access.";
      setTimeout(function () { st.textContent = ""; }, 2500);
    }
    function legacy() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.className = "offscreen";
      document.body.appendChild(ta); ta.select();
      var okay = false;
      try { okay = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      done(okay);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, legacy);
    else legacy();
  }
  document.getElementById("copy-link").addEventListener("click", function () {
    copy(location.origin + location.pathname + "#" + encode(answers), "Share link copied. Anyone who opens it sees the same answers.");
  });
  document.getElementById("copy-text").addEventListener("click", function () { copy(asText(), "Design copied as plain text."); });
  document.getElementById("print").addEventListener("click", function () { window.print(); });

  // ---------- landing page / questionnaire ----------
  var landing = document.getElementById("landing"), workspace = document.getElementById("workspace");
  function showLanding() {
    var saved = hasAnswers();
    // With saved answers, "Continue" leads; otherwise "Get started" does.
    document.getElementById("get-started").hidden = saved;
    document.getElementById("continue").hidden = !saved;
    document.getElementById("fresh").hidden = !saved;
    workspace.hidden = true;
    landing.hidden = false;
    document.getElementById("update-bar").hidden = true;
    window.scrollTo(0, 0);
  }
  function showQuestions() {
    landing.hidden = true;
    workspace.hidden = false;
    markStale();
    window.scrollTo(0, 0);
    var first = form.querySelector("input");
    if (first) first.focus({ preventScroll: true });
  }
  document.getElementById("get-started").addEventListener("click", showQuestions);
  document.getElementById("continue").addEventListener("click", showQuestions);
  document.getElementById("fresh").addEventListener("click", function () {
    askConfirm("Start fresh?", "Your saved answers on this device will be cleared. It can't be undone.", "Clear and start").then(function (yes) {
      if (!yes) return;
      clearAll();
      showQuestions();
    });
  });
  document.getElementById("back-overview").addEventListener("click", showLanding);

  // ---------- start ----------
  renderQuestions();
  if (built && R.missing(answers).length === 0) {
    // A share link goes straight to the design. Nothing is saved until the visitor changes an answer,
    // so opening someone else's link doesn't overwrite their own saved answers.
    renderDesign(null);
    document.getElementById("build-label").textContent = "Update design";
    landing.hidden = true; workspace.hidden = false;
  } else {
    // An incomplete link becomes a draft to continue; drop the stale fragment from the address bar.
    if (built) history.replaceState(null, "", location.pathname);
    built = false;
    showLanding();
  }
  // Pasting a different share link into the same tab only changes the fragment: load it properly.
  // (Our own history.replaceState calls don't fire hashchange.)
  window.addEventListener("hashchange", function () { location.reload(); });
})();
