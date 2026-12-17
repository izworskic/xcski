import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const out = path.join(root, "dist");
const indexPath = path.join(out, "index.html");
let html = await readFile(indexPath, "utf8");

const boardMatch = html.match(/<section class="ski-board-shell"[\s\S]*?<\/section>/);
if (!boardMatch) throw new Error("Statewide decision board missing; map-first ordering cannot be established");
const boardMarkup = boardMatch[0];
html = html.replace(boardMarkup, "");

const datasetMatch = html.match(/const TRAILS = (\[[\s\S]*?\]);\nconst COLORS/);
if (!datasetMatch) throw new Error("Built Michigan TRAILS dataset is missing");
const trails = JSON.parse(datasetMatch[1]);
if (trails.length !== 61) throw new Error("Weekend verdict requires the complete 61-trail dataset; found " + trails.length);
const ids = trails.map(trail => trail.id);
if (new Set(ids).size !== 61) throw new Error("Michigan trail IDs must be unique before weekend verdict injection");

// Keep structured search metadata aligned with the actual statewide catalog.
// The initial HTML template contains an older 48-system list; after expansion,
// derive all entries from the same 61-record dataset used by the map and UI.
const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!jsonLdMatch) throw new Error("Structured data block missing; refusing stale trail catalog metadata");
const graph = JSON.parse(jsonLdMatch[1]);
const itemList = graph["@graph"].find(node => node["@type"] === "ItemList");
const webPage = graph["@graph"].find(node => node["@type"] === "WebPage");
const webSite = graph["@graph"].find(node => node["@type"] === "WebSite");
if (!itemList || !webPage || !webSite) throw new Error("Expected WebSite, WebPage and ItemList structured data");
itemList.name = "Michigan cross-country ski trail systems";
itemList.numberOfItems = trails.length;
itemList.itemListElement = trails.map((trail, index) => ({
  "@type": "ListItem",
  position: index + 1,
  item: {
    "@type": "SportsActivityLocation",
    name: trail.name,
    address: {
      "@type": "PostalAddress",
      addressLocality: trail.town,
      addressRegion: "MI",
      addressCountry: "US"
    },
    ...(Number.isFinite(trail.lat) && Number.isFinite(trail.lon) ? {
      geo: { "@type": "GeoCoordinates", latitude: trail.lat, longitude: trail.lon }
    } : {}),
    url: "https://xcski.chrisizworski.com/trails/" + trail.id + "/"
  }
}));
webPage.name = "Michigan Cross Country Ski Trails Map and Snow Conditions";
webPage.description = "An interactive statewide map of 61 Michigan cross-country ski trail systems with modeled snow analysis, separate weekend forecasts and official operator status sources.";
webPage.dateModified = "2026-12-11";
webSite.name = "Michigan Cross Country Ski Trails";
html = html.replace(jsonLdMatch[0], '<script type="application/ld+json">' + JSON.stringify(graph) + '</script>');
html = html.replaceAll("Northern Michigan Cross Country Ski Trails", "Michigan Cross Country Ski Trails");


const mapBlock = html.match(/<div id="map"[^>]*><\/div>\s*<div class="wrap"><p class="legend">[\s\S]*?<\/p><\/div>/);
if (!mapBlock) throw new Error("Map and legend block missing; refusing to bury or replace the first-class map");

const panel = [
  '<aside id="xc-weekend-planner" class="xc-weekend-planner" aria-labelledby="xc-weekend-title">',
  '  <div class="xc-weekend-heading">',
  '    <p class="kicker">Michigan weekend decision</p>',
  '    <h2 id="xc-weekend-title">Choose a trail. Verify the evidence.</h2>',
  '    <span class="xc-verdict" id="xc-verdict" data-state="caution">CAUTION · Verify before travel</span>',
  '    <p id="xc-verdict-detail">No operator report has been confirmed for a selected trail. Snow models and forecasts do not confirm grooming or access.</p>',
  '    <p class="xc-verdict-note">This is a planning check based on your own source review, not a safety rating or an automated opening report.</p>',
  '    <span class="xc-sr-only" id="xc-verdict-announcement" role="status" aria-live="polite" aria-atomic="true">CAUTION. Current operator status is unverified.</span>',
  '  </div>',
  '  <div class="xc-weekend-controls">',
  '    <label for="xc-trail">Trail system<select id="xc-trail"><option value="">Choose a trail on the map or list</option></select></label>',
  '    <p class="xc-selected-trail" id="xc-selected-trail">Select any of the 61 mapped trailheads.</p>',
  '    <a id="xc-trail-profile" class="xc-trail-profile" href="#" hidden>Open trail profile and source links ↗</a>',
  '    <div class="xc-operator-source"><strong>Operator / land-manager status</strong><a id="xc-operator-source" href="#" target="_blank" rel="noopener noreferrer" hidden>Open status source ↗</a><p id="xc-operator-source-note">Status is not machine-ingested for Michigan. Check the named source yourself.</p></div>',
  '    <div class="xc-check-fields">',
  '      <label for="xc-report">What does the operator report?<select id="xc-report"><option value="unknown">Not verified</option><option value="open">Open and groomed for my planned visit</option><option value="closed">Closed / unsuitable for my planned visit</option></select></label>',
  '      <label for="xc-report-time">Report time (your device local time)<input id="xc-report-time" type="datetime-local"></label>',
  '      <label class="xc-check-toggle"><input id="xc-operator-current" type="checkbox"> I confirmed this is the operator current report for this trail and planned visit.</label>',
  '      <label class="xc-check-toggle"><input id="xc-forecast-check" type="checkbox"> I checked the forecast and winter access for my planned visit.</label>',
  '    </div>',
  '    <p id="xc-report-age" class="xc-report-age" role="status">Report time: unverified.</p>',
  '    <button class="xc-reset" id="xc-reset" type="button">Reset my checks</button>',
  '  </div>',
  '  <div class="xc-evidence-grid">',
  '    <section class="xc-evidence-card" aria-labelledby="xc-model-title"><h3 id="xc-model-title">Modeled conditions now</h3><p id="xc-model-freshness">Loading cached model timestamp…</p><p id="xc-model-summary">Modeled values are not direct observations or a grooming report.</p></section>',
  '    <section class="xc-evidence-card" aria-labelledby="xc-forecast-title"><h3 id="xc-forecast-title">Weekend forecast</h3><p id="xc-forecast-summary">Forecast values are separate from model analysis and observed snowfall.</p></section>',
  '    <section class="xc-evidence-card" aria-labelledby="xc-observed-title"><h3 id="xc-observed-title">Observed snowfall</h3><p id="xc-observed-summary">No direct trail-level observation is ingested in this tool.</p><a href="https://chrisizworski.com/michigan-snow-totals/">Dated NWS snowfall station reports ↗</a></section>',
  '  </div>',
  '  <p class="xc-source-boundary">No Michigan grooming feed is machine-ingested here. Nordic Pulse remains link-only pending provider permission. Missing reports remain unverified, never “closed” or “open.”</p>',
  '  <a class="xc-overview-link" href="https://chrisizworski.com/michigan-cross-country-skiing/">Michigan XC overview and curated trail shortlist ↗</a>',
  '</aside>'
].join("\n");

const mapFallback = '<p id="xc-map-fallback" class="xc-map-fallback" role="status">Map tiles are loading. If they do not appear, the 61 trail entries and operator links below remain usable; choose a trail from the selector.</p>';
const noScript = '<noscript><p class="xc-noscript">Map and interactive trail selection require JavaScript. The 61 trail cards and their operator / land-manager links remain available below.</p></noscript>';
const wrappedMap = '<section class="xc-map-decision" aria-label="Michigan XC map and selected-trail decision"><div class="xc-map-column">' +
  mapBlock[0] + mapFallback + noScript + '</div>' + panel + '</section>';
html = html.replace(mapBlock[0], wrappedMap);
const mapSectionClose = "</aside></section>";
const mapSectionEnd = html.indexOf(mapSectionClose, html.indexOf('<section class="xc-map-decision"'));
if (mapSectionEnd < 0) throw new Error("Map-first decision composition did not close cleanly");
const insertBoardAt = mapSectionEnd + mapSectionClose.length;
html = html.slice(0, insertBoardAt) + "\n" + boardMarkup + html.slice(insertBoardAt);

const scriptTags = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
const mapScriptTag = scriptTags.find(match =>
  match[1].includes("const TRAILS =") &&
  match[1].includes("const markers = {}") &&
  match[1].includes("const map = L.map")
);
if (!mapScriptTag) throw new Error("Inline Leaflet map script with the 61-trail dataset and marker registry missing");
if (!mapScriptTag[1].includes("window.XC_TRAILS = TRAILS")) {
  const scriptEnd = mapScriptTag.index + mapScriptTag[0].lastIndexOf("</script>");
  html = html.slice(0, scriptEnd) + "\nwindow.XC_TRAILS = TRAILS;\nwindow.XC_MAP = map;\nwindow.XC_MARKERS = markers;\n" + html.slice(scriptEnd);
}

if (!html.includes('href="/weekend-verdict.css"')) html = html.replace("</head>", '<link rel="stylesheet" href="/weekend-verdict.css">\n</head>');
if (!html.includes('src="/weekend-verdict.js"')) html = html.replace("</body>", '<script src="/weekend-verdict.js" defer></script>\n</body>');

const css = [
  '.xc-map-decision{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(320px,.82fr);gap:18px;max-width:1500px;margin:0 auto;padding:18px 20px 0;align-items:start}',
  '.hero{padding:24px 0 12px}',
  '.hero .thesis{max-width:860px;margin:10px 0 12px;font-size:clamp(16px,1.7vw,19px);line-height:1.35}',
  '.xc-map-column{min-width:0}',
  '.xc-map-column #map{height:620px;min-height:420px;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#e4ebef}',
  '.xc-map-column .wrap{max-width:none;padding:0}',
  '.xc-map-column .legend{display:flex;gap:10px 18px;flex-wrap:wrap;margin:10px 2px 0;padding:0;color:var(--muted);font-size:12px}',
  '.xc-weekend-planner{min-width:0;padding:20px;border:1px solid var(--line);border-radius:16px;background:var(--card);box-shadow:0 12px 30px rgba(20,40,50,.08);font:14px/1.5 "Public Sans",system-ui,sans-serif}',
  '.xc-weekend-heading h2{margin:6px 0 12px;color:var(--ink);font:800 clamp(23px,2.1vw,30px)/1.05 "Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em}',
  '.xc-verdict{display:inline-flex;align-items:center;min-height:34px;padding:7px 11px;border-radius:999px;font-weight:800;font-size:12px;letter-spacing:.02em}',
  '.xc-verdict[data-state="caution"]{background:#fff1d5;color:#6b4807;border:1px solid #e0bc72}',
  '.xc-verdict[data-state="go"]{background:#dff3e8;color:#155b39;border:1px solid #91c9a8}',
  '.xc-verdict[data-state="no-go"]{background:#fbe5e2;color:#842b24;border:1px solid #dca19a}',
  '.xc-weekend-heading #xc-verdict-detail{margin:10px 0 6px;color:var(--ink);font-size:14px}',
  '.xc-verdict-note,.xc-operator-source p,.xc-report-age,.xc-source-boundary{color:var(--muted);font-size:12px;line-height:1.45}',
  '.xc-weekend-controls{display:grid;gap:10px;margin-top:16px}',
  '.xc-weekend-controls label{display:grid;gap:5px;color:var(--ink);font-weight:700;font-size:12px}',
  '.xc-weekend-controls select,.xc-weekend-controls input[type="datetime-local"]{width:100%;min-width:0;min-height:44px;padding:9px 10px;border:1px solid #9db3bc;border-radius:8px;background:#fff;color:var(--ink);font:14px/1.3 system-ui,sans-serif}',
  '.xc-selected-trail{margin:0;color:var(--ink);font-weight:700}',
  '.xc-trail-profile,.xc-operator-source a,.xc-evidence-card a,.xc-overview-link{color:#075b4d;font-weight:700;text-underline-offset:3px}',
  '.xc-operator-source{display:grid;gap:4px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#f7fafc}',
  '.xc-operator-source strong{font-size:12px}',
  '.xc-operator-source p{margin:0}',
  '.xc-check-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
  '.xc-weekend-controls .xc-check-toggle{display:flex;align-items:flex-start;gap:9px;font-weight:500;line-height:1.4}',
  '.xc-check-toggle input{width:18px;height:18px;flex:none;margin:2px 0 0;accent-color:#1e6f5c}',
  '.xc-report-age{margin:0}',
  '.xc-reset{min-height:44px;padding:9px 14px;border:1px solid #315b69;border-radius:9px;background:#fff;color:#173f4a;font:700 13px system-ui,sans-serif;cursor:pointer}',
  '.xc-evidence-grid{display:grid;gap:9px;margin-top:16px}',
  '.xc-evidence-card{padding:11px 12px;border:1px solid var(--line);border-radius:10px;background:#fff}',
  '.xc-evidence-card h3{margin:0 0 5px;color:var(--ink);font:800 13px/1.2 system-ui,sans-serif}',
  '.xc-evidence-card p{margin:4px 0;color:var(--muted);font-size:12px;line-height:1.45}',
  '.xc-evidence-card #xc-model-freshness{font-weight:800;color:#385c68}',
  '.xc-source-boundary{margin:12px 0 8px}',
  '.xc-overview-link{display:inline-block;margin-top:5px;font-size:13px}',
  '.marker-pin.is-selected{outline:3px solid #fff;box-shadow:0 0 0 5px #bd7a20,0 2px 8px rgba(0,0,0,.45);transform:scale(1.18)}',
  '.xc-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}',
  '.xc-noscript,.xc-map-fallback{margin:10px 0;padding:10px 12px;border:1px solid #b28a3d;border-radius:8px;background:#fff7e7;color:#5b4212;font-size:13px}',
  '.xc-weekend-planner :focus-visible{outline:3px solid #bd7a20;outline-offset:3px}',
  '@media(max-width:980px){.xc-map-decision{grid-template-columns:minmax(0,1fr)}.xc-map-column #map{height:500px}.xc-weekend-planner{max-width:none}}',
  '@media(max-width:640px){.hero{padding:16px 0 6px}.hero h1{font-size:30px;line-height:1.0;margin:5px 0 8px}.hero .thesis{font-size:14px;line-height:1.3;margin:5px 0 7px}.hero .status,.hero .status+p{display:none}.xc-map-decision{padding:10px 12px 0;gap:12px}.xc-map-column #map{height:420px;min-height:360px}.xc-weekend-planner{padding:15px}.xc-check-fields{grid-template-columns:1fr}.xc-weekend-heading h2{font-size:25px}}',
  '@media(prefers-reduced-motion:reduce){.xc-map-decision *{scroll-behavior:auto!important;transition:none!important}}'
].join("\n");

await writeFile(path.join(out, "weekend-verdict.css"), css + "\n");
await cp(path.join(root, "weekend-verdict.js"), path.join(out, "weekend-verdict.js"));
function replaceRange(source, startMarker, endMarker, replacement, label) {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error(`${label}: start marker missing`);
  const endStart = source.indexOf(endMarker, start);
  if (endStart < 0) throw new Error(`${label}: end marker missing`);
  const end = endStart + endMarker.length;
  return source.slice(0,start) + replacement + source.slice(end);
}

// The original map's duplicate weather call used array positions and treated
// missing depth as zero. Wait for deferred scripts and share the board snapshot.
function patchMap(html) {
  html = replaceRange(html,'(async () => {\n  const now = new Date();', '      depths.push(depth);',
    `document.addEventListener("DOMContentLoaded", async () => {
  const month = Number(new Intl.DateTimeFormat("en-US",{timeZone:"America/Detroit",month:"numeric"}).format(new Date()));
  const offMonth = month >= 5 && month <= 10;
  try {
    const payload = await XC_MODEL.state("michigan");
    const byId = XC_MODEL.byId(payload);
    const depths = [];
    TRAILS.forEach(t => {
      const current = byId.get(t.id)?.current;
      const depth = current?.depth, new3 = current?.snow72, temp = current?.temp;
      if (![depth,new3,temp].every(Number.isFinite) || depth < 0 || new3 < 0) {
        const missing = document.querySelector('.ledger[data-id="' + t.id + '"]');
        if (missing) missing.textContent = "Model unverified";
        return;
      }
      depths.push(depth);`, 'map snapshot');
  html = replaceRange(html, '    const med = depths.length ?', '    const dotColors =',
    `    if (!depths.length) throw new Error("No usable modeled snow");
    const mid = Math.floor(depths.length/2);
    const med = depths.length % 2 ? depths[mid] : (depths[mid-1]+depths[mid])/2;
    const [cls] = read(med, 0, 32, offMonth);
    const st = document.getElementById("status-text");
    st.textContent = cls === "off" ? "Off season" : "Modeled median snow depth: " + med.toFixed(1) + " in · " + depths.length + " of " + TRAILS.length + " trailheads · " + XC_MODEL.stamp(payload) + " · Open-Meteo";
    const dotColors =`,'map time');
  html = html.replace('})();\n\nwindow.XC_TRAILS', '});\n\nwindow.XC_TRAILS');
  if (!html.includes('});\n\nwindow.XC_TRAILS')) throw new Error('Map listener end missing');
  return html;
}
html = patchMap(html);
await writeFile(indexPath, html);
console.log("Built map-first weekend decision panel against all 61 Michigan trailheads; map, markers, model and forecast share the same selected trail.");
