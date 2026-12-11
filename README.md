# xcski.chrisizworski.com

Michigan cross-country ski trails: statewide map, 61 trail systems, modeled snow intelligence, and a weekend verdict desk.

## Product architecture

- **xcski is the deep product.** Its Leaflet/OpenStreetMap map, 61-trail statewide dataset, trail and region pages, Open-Meteo weather intelligence, and weekend GO / CAUTION / NO-GO desk live together here.
- **The map is the primary surface.** The compact introduction and filter bar lead directly to the map. The weekend verdict desk follows the map and shares trail selection with its markers.
- **The main domain is the search-facing entry point.** https://chrisizworski.com/michigan-cross-country-skiing/ keeps the query-first title, a short CAUTION summary, and an eight-trail shortlist. Every shortlist item routes into this repository's matching trail or region page. It does not duplicate trail detail or run a second verdict engine.

## Data boundaries

- The actual trail dataset is 48 recovered base records plus 13 validated statewide additions (61 total). The verdict selector and map consume that same dataset.
- Open-Meteo values are modeled snow and weather, not observed snowfall, grooming, opening, access, or safety.
- Observed snowfall is linked separately to dated NWS reports.
- Michigan operator/grooming status is not machine-ingested. Nordic Pulse is **link-only**: the provider API remains disabled pending explicit authorization. Public Nordic Pulse pages are not scraped or redistributed. Visitors must inspect the provider's report date and confirm that it applies to their planned day and technique.
- The verdict is deterministic and visitor-evidence based: a confirmed current operator closure is NO-GO; an operator-confirmed open report plus checked forecast/access is GO; missing, invalid, future, or unconfirmed evidence is CAUTION. Report age is displayed without inventing an expiry threshold.
- A missing weekend forecast remains unavailable; missing values are never silently converted to zero in the verdict desk.

## Build and deployment

The static Vercel build remains Node-based and zero-dependency for production:
1. scripts/build.mjs creates dist/ from the recovered source-of-record.
2. scripts/expand-statewide.mjs adds 13 real trails to the 48 base records.
3. scripts/add-decision-board.mjs shortens the hero, puts the map first, adds the map/verdict bridge, and injects the weekend desk.
4. Trail, region, forecast, sitemap, analytics, and source-audit generators run as before.
5. npm test now also runs deterministic verdict fixtures and built-artifact assertions. A separate Playwright workflow checks rendered map tiles, map/desk interaction, unavailable forecast behavior, accessibility, and 360/390/768/1440 layouts.

## Experience and engineering operating systems

This repository adopts the central **Experience OS 2.1.0**, **Product Engineering OS**, and **change-intake** process maintained in izworskic/chrisizworski-com. See the repository-root AGENTS.md and docs/MICHIGAN_XC_CONSOLIDATION_20261211.md. Repository-specific source, rights, data, and deployment constraints remain authoritative.

## Vercel access boundary

The connected Vercel account cannot retrieve the historical xcski project through its project API (404), although GitHub's existing deployment/status integration is present. This work does not create a replacement project, move or reassign the production domain, or change deployment ownership. Preview URLs must be obtained from the exact PR's GitHub checks/deployments/comments and inspected before merge.

## Provenance

This repository was recovered from the running Vercel deployment. The original index.html remains the recovered source-of-record; the maintained build scripts transform it deterministically into dist/.
