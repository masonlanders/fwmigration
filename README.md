# Firewall Migration Discovery

**<https://fwmigration.masonlanders.com>**

A discovery and design questionnaire for organizations moving from FortiGate, Cisco (ASA / Secure Firewall or Meraki MX) or SonicWall to Palo Alto Networks. Answer questions about what you run today, from one office to hundreds of sites across several regions. You get a recommended architecture and a rough migration order: the same discovery-then-design conversation a Domain Consultant has, written down.

Not affiliated with Palo Alto Networks, Fortinet, Cisco or SonicWall.

## What it asks

Grouped into five parts. Questions that don't apply (branch questions for a single site, data center count with no data center) stay hidden, and most have a "Doesn't apply" option.

- **Today's estate:** main vendor, other vendors (including Palo Alto already at some sites), number of sites (up to 500+), footprint (one country to worldwide), rule count
- **Users and identity:** remote users (up to 10,000+), how they connect today, identity provider
- **Apps and network:** where apps live, number of data centers, SD-WAN, branch internet breakout, branch servers/OT, NAT in use
- **Security and compliance:** security services (in your vendor's own product names), compliance requirements
- **The project:** reason for the move, when contracts end, cost priority

## What you get

- **An architecture pattern:** NGFW-led, hybrid NGFW plus Prisma Access, or SASE-first, with the reasons taken from your answers.
- **Complexity and risks:** Low to Very high, the answers that drive it, and specific risks to watch.
- **A logical diagram** showing where traffic is inspected.
- **Section-by-section recommendations:** branches (with site profiles, zero-touch provisioning and bulk onboarding at scale), SD-WAN, remote users, service connections and multi-DC routing, data centers, public cloud, NAT (DNAT/SNAT/PAT, with each vendor's NAT model compared to PAN-OS), compliance, a mixed estate, and management, identity and logging.
- **Security services mapping** from your vendor's names to the Palo Alto capability, plus suggestions.
- **Cost and licensing:** how each part of the design is typically priced, one-time costs, savings to count and what to ask for in a quote. No prices or licensing quantities.
- **A phased migration order** that changes with your scale, reason for moving and timeline.
- **Questions for the discovery call** that a questionnaire can't answer.
- **Export:** share link, copy as plain text, print or save as PDF.

## What it deliberately doesn't do

- **No config conversion.** Palo Alto has its own migration tools and services for translating rules and objects.
- **No hardware models, sizing or license counts.** Those depend on throughput, sessions and features, and belong with the Palo Alto account team.
- **No logos** and no claim of affiliation.

## Privacy

Everything runs in the browser. Answers are kept in local storage and in the URL fragment, which is the share link. Nothing is sent to a server, and there is no analytics. The Content Security Policy only allows the site's own scripts and has no `connect-src`.

## Layout

| Path | What |
|---|---|
| `index.html` | Page shell |
| `js/rules.js` | Questions, vendor terminology and the design rules (pure logic, no DOM) |
| `js/app.js` | Questionnaire UI, diagram (SVG), export |
| `js/theme.js` | Light/dark mode |
| `css/styles.css` | Styles, including print |
| `tests/rules.test.js` | Rule tests, including a sweep of every answer combination for sizing language and missing values |

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node tests/rules.test.js
```

## Deploy

Every push to `main` runs the tests and publishes to GitHub Pages through `.github/workflows/deploy.yml`. Only `index.html`, `CNAME`, `css/` and `js/` are published. `CNAME` points the site at `fwmigration.masonlanders.com`.
