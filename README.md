# Firewall Migration Discovery

**<https://fwmigration.masonlanders.com>**

A discovery and design questionnaire for organizations switching firewall vendors to Palo Alto Networks. It has vendor-specific detail for FortiGate, Cisco (ASA / Secure Firewall and Meraki MX) and SonicWall, plus Check Point and others in mixed estates. Answer questions about what you run today, from one office to hundreds of sites across several regions. You get a recommended architecture and a rough migration order: the same discovery-then-design conversation a Domain Consultant has, written down.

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
- **Update after changes:** once a design exists, changing an answer marks it out of date (dimmed, with a sticky "Update design" bar). Updating shows a "What changed" list and highlights the changed sections and points.
- **Export:** share link, copy as plain text, print or save as PDF.

## What it deliberately doesn't do

- **No config conversion.** Palo Alto has its own migration tools and services for translating rules and objects.
- **No hardware models, sizing or license counts.** Those depend on throughput, sessions and features, and belong with the Palo Alto account team.
- **No logos** and no claim of affiliation.

## Privacy

Everything runs in the browser. Answers are kept in local storage and in the URL fragment, which is the share link. Nothing is sent to a server, and there is no analytics. Opening someone else's share link doesn't overwrite your own saved answers unless you change something. **Share links contain your answers:** they sit in the part after `#`, which browsers don't send to the web server, but anyone who has the link can read them. The page warns about this next to the share button.

## Security

- **Content Security Policy:** only the site's own scripts and styles. There's no `connect-src`, so the page can't make network requests, and `require-trusted-types-for 'script'` blocks string-to-HTML sinks such as `innerHTML`.
- **No HTML from data:** answers from the link or local storage are checked against the known option lists before use, and everything is rendered with `textContent` and `createElement`.
- **No third parties:** no CDNs, fonts, analytics or trackers.
- **Clickjacking:** GitHub Pages can't send `X-Frame-Options` or `frame-ancestors`, so `js/theme.js` hides the page when another site frames it.
- **Repo:** Dependabot alerts and security updates, secret scanning with push protection, and CodeQL code scanning are on.
- **Known limit:** GitHub Pages doesn't send HSTS for custom domains.
- **CI:** the workflow has least-privilege permissions, uses actions pinned to commit SHAs (updated by Dependabot), and doesn't keep the checkout token. It publishes only `index.html`, `CNAME`, `css/` and `js/`.

## Layout

| Path | What |
|---|---|
| `index.html` | Page shell |
| `js/rules.js` | Questions, vendor terminology and the design rules (pure logic, no DOM) |
| `js/app.js` | Questionnaire UI, diagram (SVG), export |
| `js/theme.js` | Light/dark mode |
| `css/styles.css` | Styles, including print |
| `tests/rules.test.js` | Rule tests: recommendation checks for realistic profiles, plus a sweep of thousands of answer combinations for sizing language, prices and missing values |
| `tests/browser.html` | Browser test: drives the real page through every flow (landing, questions, design, share links, Start over dialog, copy) |

## Run your own copy

You don't have to type anything about your network into someone else's website. The tool is plain static files with no build step and no dependencies, so you can run it on your own machine, offline:

```sh
git clone https://github.com/masonlanders/fwmigration
cd fwmigration
python3 -m http.server 8000   # then open http://localhost:8000
```

Opening `index.html` straight from disk also works in most browsers. To host it yourself, copy `index.html`, `css/` and `js/` to any static web server.

## Run locally (development)

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node tests/rules.test.js      # rule tests
# browser test: with the server running, open http://localhost:8000/tests/browser.html
```

## Deploy

Every push to `main` runs the tests and publishes to GitHub Pages through `.github/workflows/deploy.yml`. Only `index.html`, `CNAME`, `css/` and `js/` are published. `CNAME` points the site at `fwmigration.masonlanders.com`.

## License

[MIT](LICENSE). Fork it, self-host it or adapt it. Keep the copyright notice, and keep the "not affiliated" disclaimer if you publish it.
