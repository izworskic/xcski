# Repository operating instructions

This repository owns the deep Michigan cross-country ski product: the statewide trail dataset, map, regional/trail pages, model-derived snow/weather intelligence, and weekend verdict desk.

## Required operating systems

For substantial visitor-facing work, follow the central **Experience OS 2.1.0**, **Product Engineering OS**, and **change-intake** process maintained in izworskic/chrisizworski-com. The Experience OS adoption contract and required reading live under design-systems/experience-os-v1/ and .agents/skills/experience-investment/ in that repository. Use the current version, not a remembered copy.

## Product invariants

- Keep the Leaflet map prominent and before the weekend verdict desk. Do not move the map below rankings, cards, or long regional navigation.
- The map, trail selector, cards, and verdict desk must share the same stable trail IDs. A map-pin selection must select the matching trail in the verdict desk.
- Open-Meteo values are modeled weather/snow signals, never observed snowfall or grooming status.
- Observed snowfall and modeled forecast must remain separately labelled.
- Missing or failed data is unavailable/unverified, never zero by default.
- Display report age when a timestamp exists. Do not invent a freshness cutoff for visitor-entered reports; require explicit confirmation that the report still applies.
- Nordic Pulse remains link-only for Michigan until provider-authorized API access is granted. Do not scrape public provider pages or redistribute their data.
- Do not add paid sources or new APIs without explicit authorization.
- Keep the canonical Person entity at https://chrisizworski.com/#person, include discreet linked Built by Chris Izworski attribution, and update sitemap lastmod only when the page actually changes.

## Deployment boundary

The historical xcski Vercel project is not accessible through the connected Vercel project API. Do not create a replacement project, reassign the production domain, or change deployment ownership without explicit authorization. Use exact-PR GitHub deployment/check/comment evidence for preview URLs; no preview claim without an inspected URL.
