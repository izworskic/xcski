# Michigan XC consolidation — 2026-12-11

## Architecture and scope

xcski.chrisizworski.com is the deep product in the separate izworskic/xcski repository. It is a static Node build that transforms the recovered source-of-record index.html, expands 48 base trails with 13 statewide records (61 total), renders a Leaflet map using OpenStreetMap tiles, and generates regional/trail pages. Open-Meteo supplies modeled snow/weather. The separate grooming source registry links operators and land managers. Nordic Pulse's Michigan adapter remains disabled (permission-pending); Forbush is link-only.

The main-domain page in izworskic/chrisizworski-com is a static search surface. It retains the exact query-first title/H1, a concise statewide verdict summary, and eight shortlist links. It no longer owns a duplicate decision form or detailed trail cards. Each shortlist link opens the corresponding xcski trail page or region page.

The connected Vercel account returns 404 for the historical xcski project lookup, while GitHub's existing Vercel status integration is present. This implementation changes neither project ownership nor production-domain assignment. The exact xcski preview must be found through PR checks/deployments/comments and inspected; absent preview is a merge blocker.

## Visitor task and baseline

A search visitor wants to know where Michigan cross-country options are, whether the weekend merits a drive, and which source to trust. The production mobile baseline (390px, 2026-12-11) showed the xcski hero and twelve region chips above the map, so the map was absent from the first screen. The main-domain baseline showed a second interactive manual verdict desk plus eight detailed trail cards. This duplicated a thin subset of the 61-trail product and created competing decision owners.

## Three concepts considered

1. **Map-first decision atlas (selected).** A compact hero and filter row lead directly into the full statewide map. The verdict desk sits immediately after the map and shares trail IDs with map pins and the 61-trail dataset. The existing snow board remains a distinct modeled signal layer. The main-domain page becomes a small search summary and eight-link funnel.
2. **Verdict-first dashboard.** Put a selected-trail decision panel and snow ranking above a secondary map. Rejected: the map becomes an afterthought and the main product's strongest differentiator is hidden.
3. **Regional editorial directory.** Keep region navigation and trail cards as the primary interface, with the map farther down. Rejected: it preserves the current mobile map burial and continues duplicating detail between domains.

The main-domain alternatives were (a) keep eight detailed cards, rejected because they compete with xcski; (b) remove the shortlist entirely, rejected because the requested search-facing page needs a useful route; and (c) keep the eight names/regions only with xcski links, selected.

## External and internal evidence

- Nordic Pulse Forbush page, rendered 2026-12-11: https://www.nordic-pulse.com/centres/US/MI/Forbush-Corner-Nordic. It presents a map/list and operator-style grooming status, but the displayed report was dated March 28, 2026. It is therefore not current December evidence. We link to it only; we do not scrape it.
- XCIndex, rendered 2026-12-11: https://xcindex.com/. Its map-first venue view and explicit source labels are useful patterns for a spatial decision surface.
- SkiScout, rendered 2026-12-11: https://skiscout.org/. Its map-first filters and explicit recent-report distinction reinforce the value of source freshness being visible.
- AllTrails map-view help: https://support.alltrails.com/hc/en-us/articles/360034969432-How-to-use-map-view-to-search-for-trails. It documents map pins opening corresponding trail cards; xcski uses the same stable map/list relationship without copying its visual design.
- Internal comparison: Michigan Snow Totals owns dated observed snowfall; xcski owns modeled snow and local trail selection. The main page links the two instead of merging their evidence.
- Internal comparison: Michigan Winter Trails and Michigan Winter Weekends are broader recreation tools; this XC experience remains trail-specific and map-led.

## Decision and evidence rules

- Map first, verdict second, regional/trail detail afterward.
- One trail ID drives map pin, selected trail, forecast row, source link, and full trail page.
- GO requires visitor-confirmed operator report = open for the intended day/technique, a valid report timestamp, explicit currentness confirmation, and checked forecast/access.
- NO-GO requires visitor-confirmed operator report = closed/not suitable, a valid timestamp, and explicit currentness confirmation.
- All other states are CAUTION. Missing status is unverified, not closed. Missing forecast is unavailable, not zero.
- Report age is displayed from the supplied timestamp. No arbitrary expiry threshold is introduced; a visitor must explicitly confirm the report still applies.
- Open-Meteo forecast is labelled modeled. Dated NWS snowfall is linked as observed evidence. The two are never combined into a fake single measurement.
- Nordic Pulse API stays disabled. Public pages are not scraped. No paid APIs or new sources are introduced.

## Technology fit

Keep the existing static HTML/Node build, vanilla JavaScript, Leaflet, OpenStreetMap, Open-Meteo, and existing official-source links. A small UMD verdict module is testable in Node and usable in the browser without a new framework. No React, server database, new paid service, or new runtime dependency is warranted.

## Acceptance plan

- Deterministic unit fixtures: GO, CAUTION, NO-GO, missing/invalid/future time, 37-hour report with explicit currentness confirmation, partial forecast fields, unavailable forecast.
- Build checks: exactly 61 unique trails; map precedes verdict desk; map/desk share selection; Person identity, attribution, dateModified and sitemap are current; Nordic Pulse remains link-only.
- Rendered browser acceptance: 360, 390, 768, 1440; first-screen map visible; 61 markers; real OpenStreetMap tiles loaded; pin-to-select and select-to-map work; map failure/no-JS fallback; forecast failure stays unavailable; axe WCAG 2.1 AA.
- Cross-surface acceptance: main page keeps exact title/H1, eight shortlist entries route into xcski, observed/forecast are separated, and no duplicated trail detail or second verdict engine remains.
