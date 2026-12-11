# Agent instructions for xcski

This repository is the standalone Michigan cross-country skiing map and trail-information surface. For product and interface work, it adopts the current Experience OS maintained in [izworskic/chrisizworski-com](https://github.com/izworskic/chrisizworski-com/tree/main/design-systems/experience-os-v1).

## Required operating systems

Before changing this repository, resolve and follow the active Experience OS version from the central repository's design-systems/experience-os-v1/AGENTS.md and docs/VERSION_RESOLUTION.md. Read the active manifest, Experience OS 2, QA scorecard, benchmark calibration, interaction-pattern library, technology decisions, lifecycle, anti-patterns, connected-experience contract and multi-repository adoption guidance relevant to the change.

For engineering and change control, also follow:
- [Product Engineering OS](https://github.com/izworskic/chrisizworski-com/blob/main/docs/PRODUCT_ENGINEERING_OS.md)
- [change-intake skill](https://github.com/izworskic/chrisizworski-com/blob/main/.agents/skills/change-intake/SKILL.md)

Treat those central documents as the normative source; do not copy stale versions into this repository.

## Product boundaries

- Keep the Michigan trail map a first-class surface. Map selection, selected-trail context and decision state must remain synchronized.
- Preserve the 61-trail dataset and generated trail/region routes unless a scoped change explicitly changes the catalog.
- Keep modeled current conditions, forecast, direct observations and operator reports explicitly distinct.
- Missing or invalid evidence is UNVERIFIED, never zero, open, closed or safe.
- Do not derive GO from snow-model values, snowfall forecasts or trailhead proximity.
- GO and NO-GO require explicit user confirmation of a current operator report and its applicability to the planned visit; otherwise fail closed to CAUTION.
- Do not invent report-expiry thresholds. Show report age and require the user to confirm current applicability.
- Michigan Nordic Pulse remains link-only until provider permission is explicitly granted. Do not scrape or ingest it.
- Use free, authorized sources only. No paid API, new account, domain move, Vercel project replacement or deployment-ownership change without explicit owner authorization.

## Verification

- Run the complete repository test/build pipeline on the exact proposed head.
- Preserve existing assertions; fix defects rather than weakening tests.
- Render 360, 390, 768 and 1440 widths, including map tiles, keyboard alternatives, no-JavaScript and failed-map-tile fallback.
- Record evidence and score the rendered experience using the active Experience OS Value Scorecard. Do not infer a pass from source inspection or a build alone.
- Never merge or claim production verification when a required preview or rendered gate is unavailable.
