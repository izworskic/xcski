# Which trail should I check before I load the skis?

December 17, 2026 · Product plan, benchmark and release gates

## Decision and scope

A skier has a starting point, a limit on distance, a style of skiing and a day in mind. Provide one useful first check and up to three nearby alternatives. Let the skier identify the station, time and grooming source and open driving directions without hunting through a state directory.

1. Start with town, trail or a one-time location request. Keep the origin in page memory. State pages stay within the chosen state. Use Midwest to cross a nearby border such as Ironwood to Mercer or Duluth to Superior. Preserve old, deliberately saved pairs. Retire the four fixed pairs.
2. Match available trails to distance and facilities before comparing weather. Keep a fast local map and a usable static directory. Add two Saginaw Valley park checks outside the 172 modeled profiles. Keep their station evidence and official links explicit.
3. Reuse state snapshots, station observations, dated authorized provider reports and the existing Michigan decision controls. Add a reason to check the groomer's work and a button that takes the destination to Maps. Preserve the index, weather pages, profiles, redirects, identity links, ad configuration and tracking.
4. Require the full build, locality fixtures, accessible browser journeys and a rendered Experience OS review on all four routes. Evaluate sustained search and business outcomes separately in private.

## Why this design

Compare three ways of deciding. A map alone makes the skier open each pin to judge snow. A state table hides lake-effect differences. A local list above the map answers the short-trip question, keeps the full map and allows handpicked longer trips through saved links. Avoid inferring where someone lives. The weather API receives a state key only.

The old statewide medians are useful as regional context for a longer trip. They cannot pick a trail. Keep the Midwest address for a single nearby search on both sides of a border. If the same service later moves to all state pages, reassess that address against actual visitor use before redirecting.

## Check order and vetoes

Every candidate must fit the selected radius (15, 30, 50 or 80 straight-line miles), state scope and feature. The radius is not a driving estimate. The default is 50 miles. Town references are approximate, including catalog midpoints. Device location requires a tap and permission. Exclude the starting trail in backup mode. Set aside eligible provider closures and the current confirmed Michigan closure. Supply a source even when the snow feed drops out.

The 100-point sorting function is a design hypothesis. Subscores saturate at the listed caps. They express evidence for checking a trail first. They cannot imply access, grooming, safety or a probability of good skiing.

| Evidence | Points | Rule |
|---|---:|---|
| Distance | 40 | Linear from origin to zero at the chosen radius |
| Nearby measured ground snow | 18 | Up to 8 inches |
| Modeled natural depth | 12 | Up to 8 inches |
| Snowmaking fallback | 12 within the 30 cover points | Only when both depths are below 2 inches. In that case the natural components total under 7.5, so the combined cover score stays under 30. No assumed base. |
| Station snowfall | 6 | Up to 3 inches in its daily report |
| Modeled recent snowfall | 4 | Up to 3 inches over 24 completed hours |
| Trip day | 10 | Shared engine snow score for today or the selected weekend day |
| Authorized dated provider record | 10 | Open 10, partial 4, unknown unscored, closure withheld |

Withhold points for missing evidence. Display unknown, trace and measured zero distinctly. Break ties by distance and stable catalog ID. Never require a fourth choice. A snowmaking loop may be usable with little natural cover. The first live Grayling check put a natural trail with two zero-depth readings ahead of [Forbush](https://www.forbushcorner.com/). The 12-point fallback uses the shared engine’s existing thin-cover threshold. It offsets at most 30% of the selected radius in distance points. It cannot outrank a closure, expand the radius, or fire from a single reading. The dedicated filter, report and thin-cover note are especially important for those trips. A station can sit outside a lake-effect band or at a different elevation. Only the operator can address a groomed base. The original Michigan confirmation rules remain in force.

## Data and research

- Reuse [Michigan Snow Depth](https://chrisizworski.com/michigan-snow-depth/) station parsing and [ACIS MultiStnData](https://docs.rcc-acis.org/acisws/) for daily snow and snow on the ground. Cache one fixed two-day query per state for 30 minutes. For each element choose the newest reporting day, then the nearest reporting station within 20 miles. Keep the station, distance and date for each measurement. Never attribute separate stations to the same source or label a daily report as a rolling 24 hours. Today's and yesterday's dates use the existing state time zones.
- Validate 72 hours of hourly snow and the current depth before publishing an XC model row. Skip incomplete rows, exclude future hours from recent accumulation and respect the model freshness contract. The same shared XC engine supplies the day score, weekend and storm pages.
- The [Michigan DNR](https://www.michigan.gov/dnr/things-to-do/winter/cross-country-skiing) and [Travel Wisconsin](https://www.travelwisconsin.com/snow-report/cross-country) offer regional discovery. [Three Rivers](https://www.threeriversparks.org/page/trail-conditions-cross-country-skiing) and [Duluth](https://duluthmn.gov/parks/trail-pages-list/cross-country-ski-trails/) illustrate why skiers need a loop-specific check. [Lapham Peak](https://dnr.wisconsin.gov/topic/parks/laphampeak/recreation/winter) separates access, lighting and snowmaking. Keep Nordic Pulse link-only. Use the existing provider permissions. Never infer a grooming timestamp from weather.
- [Google Maps directions](https://developers.google.com/maps/documentation/urls/get-started) uses destination and driving mode. Prefer published destinations for [Vasa](https://www.michigan.gov/recsearch/trails/vasa-pathway), [ABR](https://www.abrski.com/wp-content/uploads/2024/11/ABR_TrailMap_Nov2024.pdf), [Hyland](https://www.threeriversparks.org/location/hyland-visitor-center), [Lapham Peak](https://dnr.wisconsin.gov/topic/parks/laphampeak/info), [Midland City Forest](https://www.cityofmidlandmi.gov/267/Cross-Country-Skiing) and [Pine Haven](https://www.michigan.gov/recsearch/trails/pine-haven-pathway). Otherwise use the named area, town and state. Confirm winter parking with the operator.

## Repeatable acceptance

Run npm test. The local-ski test assigns 25 points to exhaustive locality, 10 to borders and empty lists, 15 to station fidelity, 10 to missing model data, 10 to closure precedence, 10 to changing snow and time, 10 to navigation and 10 to API failure boundaries. All eight must pass. These are deterministic requirements, separate from design scores.

The browser suite uses synthetic readings and real maps at 360, 390, 768 and 1440 px. Check pointer, keyboard, accessible names, empty, stale and blocked data, map failure, pair reload, Bay City, Grayling, Wausau, Minneapolis and Ironwood. Record the live station service response separately. Treat a service error as unavailable and investigate it before release. No testing against live ad units. Require a 90+ Experience OS score per hub, no vetoes and no category below 85. Retain precise build and review evidence in the pull request.

If a source is wrong, a confirmed closure is recommended, location is exposed, or the map loses its selection, hold release and fix it. For production regressions revert this change under the repository's normal release process. No data migration is required.
