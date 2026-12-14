# Firewall Migration Discovery

**<https://fwconsultant.masonlanders.com>**

A discovery and design questionnaire for organizations moving from FortiGate, Cisco (ASA / Secure Firewall or Meraki MX) or SonicWall to Palo Alto Networks. Answer ten questions about what you run today. You get a recommended architecture and a rough migration order: the same discovery-then-design conversation a Domain Consultant has, written down.

Not affiliated with Palo Alto Networks, Fortinet, Cisco or SonicWall.

## What it asks

1. Current firewall vendor
2. Number of sites
3. Number of remote users
4. How remote users connect today (VPN, on-prem proxy, direct to internet)
5. Where apps live (data center, Azure, AWS, Google Cloud, SaaS)
6. Whether you run SD-WAN, and what kind
7. Where branch internet breaks out
8. Whether branches host servers, OT or IoT that need segmentation on site
9. Security services in use, shown in your vendor's own product names
10. The main reason for the move

## What you get

- **An architecture pattern:** NGFW-led, hybrid NGFW plus Prisma Access, or SASE-first, with the reasons taken from your answers.
- **A logical diagram** showing where traffic is inspected.
- **Section-by-section recommendations:** branch NGFW vs. Prisma Access remote networks, SD-WAN (PAN-OS SD-WAN vs. Prisma SD-WAN in Strata Cloud Manager), remote users (GlobalProtect / Prisma Access mobile users / explicit proxy), service connections and ZTNA Connector, data center, public cloud (Cloud NGFW / VM-Series), and management and identity.
- **Security services mapping** from your vendor's names to the Palo Alto capability, with notes, plus suggestions for services you didn't select.
- **A rough migration order** that changes with your reason for moving.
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

Every push to `main` runs the tests and publishes to GitHub Pages through `.github/workflows/deploy.yml`. Only `index.html`, `CNAME`, `css/` and `js/` are published. `CNAME` points the site at `fwconsultant.masonlanders.com`.
