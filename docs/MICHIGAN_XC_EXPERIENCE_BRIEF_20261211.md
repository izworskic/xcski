# Michigan XC map-first weekend decision experience

**Date:** 2026-12-11  
**Surface:** xcski map and selected-trail decision panel  
**Related coordinated change:** chrisizworski.com Michigan XC search funnel  
**Status:** implementation and acceptance in progress; no merge authorization implied.

## User task and product contract

The visitor is trying to answer: **Which Michigan trail system should I consider for the next ski outing, and what must I verify before leaving?**

The map is the primary geographic index across the real 61-trail catalog. A trail selection updates one shared decision context: selected trail name, operator/land-manager source, modeled conditions, weekend forecast, report age and deterministic verdict. The map is not a decorative illustration and the verdict is not an independent generic dashboard.

The tool is a planning aid, not a safety, snow-depth measurement, grooming or trail-opening authority.

## Evidence contract

| Evidence class | Source and treatment | What it does not prove |
|---|---|---|
| Direct observed snowfall | No direct trail-level observation feed is ingested. Link to dated NWS station reports on the main Michigan Snow Totals tool. | A station measurement is not trail-base depth, grooming or opening status. |
| Modeled current conditions | Existing free Open-Meteo model analysis, labelled **modeled** and timestamped. | It is not a direct observation or an operator report. |
| Weekend forecast | Existing free Open-Meteo forecast, displayed in its own section and labelled **forecast**. | A forecast is not an observation, grooming report or access guarantee. |
| Operator / land-manager report | Link to the source already attached to the selected trail card. The visitor records the report state, time and explicit current-applicability confirmation. | The page does not claim to ingest or independently verify the report. |
| Michigan Nordic Pulse | Link-only. No machine-readable Nordic Pulse data is used without provider permission. | No inferred grooming status from an unavailable feed. |

All external data sources used by this experience are free and already authorized for the product. Missing values remain UNVERIFIED, not zero.

## Deterministic verdict contract

The engine receives the selected trail ID from the built 61-trail catalog. It does not maintain a second hand-written list.

- **GO:** the trail ID exists; the visitor records an OPEN operator report with a valid, non-future report time; explicitly confirms the report is current and applies to this trail and planned visit; and confirms they checked forecast and winter access.
- **NO-GO:** the trail ID exists; the visitor records a CLOSED / unsuitable operator report with a valid, non-future report time; and explicitly confirms it is current and applies to the planned visit.
- **CAUTION:** every other state, including no selection, unknown trail, missing/invalid/future report time, unverified report, no current-applicability confirmation, or unchecked forecast/access.

A report's age is displayed to one decimal hour. No arbitrary report-expiry threshold is invented: an older report remains CAUTION until the visitor explicitly confirms it is still the current operator report for the intended visit. A confirmed closure remains NO-GO.

The cached model snapshot uses the existing API's cache.freshSeconds refresh contract. When the snapshot exceeds that source-defined refresh target, the UI labels it **STALE** and shows its age. Missing, invalid or future timestamps are **UNVERIFIED**. This cache rule never upgrades or downgrades the operator verdict.

## Three materially different concepts considered

### A. Map-first decision companion — selected

Desktop: the 61-trail Leaflet map occupies the dominant left column; the selected-trail decision and evidence panel sits beside it. Mobile: the map appears first and remains substantial, followed by the decision panel. Selecting a marker updates the native trail selector, operator source, evidence and verdict. Selecting a trail from the native control flies the map to that marker and opens its popup.

**Why selected:** the task begins with geography and travel choice. Sixty-one trailheads distributed across two peninsulas cannot be understood from a verdict card or ranked list alone. This concept keeps the map and the decision causally connected.

### B. Verdict-first dashboard

A large GO / CAUTION / NO-GO panel appears above a smaller map and regional weather board.

**Why rejected:** it makes the decision badge visually dominant before the visitor has selected a trail or checked an operator source. It repeats the existing statewide board and buries the spatial relationship that differentiates xcski.

### C. Trail-card comparison with a locator map

A regional filter and ranked trail-card grid occupy most of the page; a small map provides orientation.

**Why rejected:** it turns a 61-trail statewide tool into another directory, increases scanning and duplicate detail, and weakens the map as the product's primary navigation surface.

## Reference comparisons

### External references

1. [AllTrails](https://www.alltrails.com/) — useful reference for map/list orientation and selecting a place before inspecting details. Borrow the spatial selection model, not route-editing or premium claims.
2. [USGS Water Data](https://waterdata.usgs.gov/nwis) — useful reference for source-specific timestamps and the distinction between current measurements and historical context. Borrow explicit provenance and time labels, not a water-data presentation style.

### Internal references

1. [Michigan Snow Totals](https://chrisizworski.com/michigan-snow-totals/) — observed station snowfall and model/forecast context are different evidence types. The XC page links to observations rather than pretending to measure snow at each trail.
2. [Isle Royale Outdoors planner](https://isle-royale-outdoors.vercel.app/) — map selection and the selected object need one coherent state. The XC marker, selector, popup and verdict follow the same selected-trail ID.
3. Current xcski map — preserve the existing Leaflet map, 61-trail dataset, regional filters, generated trail profiles and operator-source links. The decision layer extends the map rather than replacing it.

## Interaction and layout contract

**Desktop:** map is the dominant left column; selected-trail verdict and evidence panel is the right column.

**Mobile:** full-width map appears first, followed by selected-trail verdict, operator report controls, modeled current conditions, forecast and observed-snowfall source link.

The native 61-trail selector is the keyboard alternative to marker selection. Trail-card map buttons use the same selection function. The selected marker receives a visible outline. The map remains first in DOM order and is not placed below the verdict or statewide board. Reduced-motion preference uses immediate map positioning rather than animated fly-to.

## Failure and uncertainty states

| Condition | Required behavior |
|---|---|
| No trail selected | CAUTION; ask the visitor to select a mapped trail. |
| Operator source missing | Show no registered source; status stays unverified. |
| Report missing, invalid or future-dated | CAUTION; show report time as unverified. |
| Older operator report | Show age; require explicit confirmation it is still current for the visit. |
| Confirmed operator closure | NO-GO. |
| Open report without forecast/access check | CAUTION. |
| Missing model row | UNVERIFIED; never display zero. |
| Stale model snapshot | STALE plus age and existing refresh target. |
| Missing model timestamp | UNVERIFIED. |
| No direct trail-level observations | Say so; link to dated NWS station reports. |
| Nordic Pulse | Link-only; no scraping or machine ingestion. |
| Map tiles fail | Explain map failure; retain native selector, 61 trail cards and operator links. |
| JavaScript disabled | Static CAUTION, explanatory fallback, all 61 cards and operator links remain available. |

## Acceptance plan

- Exact-head CI and deterministic fixtures for all 61 real Michigan trail IDs.
- The 12-case GO / CAUTION / NO-GO fixture matrix ported from the chrisizworski-com PR #2252, plus missing, invalid, future and older report-time checks.
- Model freshness fixtures for fresh, stale, missing, invalid and future timestamps.
- Rendered browser checks at 360, 390, 768 and 1440 px.
- Real OpenStreetMap tile load in the rendered harness; separate failed-tile fallback test.
- Map-marker-to-verdict and selector-to-map synchronization.
- Keyboard selector and reset controls; axe WCAG 2.1 AA; reduced-motion behavior; 4x CPU-throttled 360px acceptance.
- No-JavaScript fallback with all 61 trail entries and operator links.
- Main-domain funnel routes to each corresponding trail and region page; xcski links back to the main overview.
- EVS is recorded only after inspecting the rendered evidence; source checks and CI alone do not qualify as visual acceptance.
