
import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'dist');
const indexPath = path.join(out, 'index.html');
let html = await readFile(indexPath, 'utf8');

html = html.replace(/<p class="thesis">[\s\S]*?<\/p>/, '<p class="thesis">Explore 61 Michigan cross-country trail systems on one map. Compare modeled snow and the weekend forecast, then verify grooming with each operator.</p>');
html = html.replace(/<nav class="regions" aria-label="Regions">[\s\S]*?<\/nav>/, '');
html = html.replace(/<p style="max-width:760px;margin:12px auto 0;font-size:.86rem;line-height:1.45;color:#52606a">[\s\S]*?<\/p>/, '<p class="hero-trust"><strong>Snow is a screening signal.</strong> Open-Meteo model output does not confirm grooming, opening, access, or local trail quality. Check the operator before travel.</p>');

const mapTag = '<div id="map" role="region" aria-label="Map of Michigan cross country ski trail systems"></div>';
if (!html.includes(mapTag)) throw new Error('Michigan map container missing');
html = html.replace(mapTag, '<div id="map" role="region" aria-label="Map of Michigan cross country ski trail systems"><noscript><div class="map-fallback">The interactive map needs JavaScript. The complete trail directory and operator links remain available below.</div></noscript></div>');

const oldMap = /const map = L\.map\("map", \{scrollWheelZoom:false\}\)\.setView\(\[45\.05, -84\.95\], 7\);[\s\S]*?document\.querySelectorAll\("\.map-btn"\)\.forEach\(b => b\.addEventListener\("click", \(\) => \{[\s\S]*?\}\)\);\n/;
const newMap = `let map = null;
const markers = {};
window.XC_TRAILS = TRAILS;
const mapElement = document.getElementById("map");
if (window.L && mapElement) {
  map = L.map("map", {scrollWheelZoom:false}).setView([44.8, -85.7], 6);
  const tileLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    maxZoom:19
  }).addTo(map);
  let loadedTiles = 0;
  let failedTiles = 0;
  tileLayer.on("tileload", () => { loadedTiles += 1; });
  tileLayer.on("tileerror", () => {
    failedTiles += 1;
    if (failedTiles >= 4 && loadedTiles === 0 && map) {
      map.remove();
      map = null;
      mapElement.classList.add("map-unavailable");
      mapElement.innerHTML = '<div class="map-fallback"><strong>Map tiles could not be loaded.</strong> The trail directory and operator links remain available below. <a href="#grayling">Browse trail systems</a>.</div>';
    }
  });
  TRAILS.forEach(t => {
    const icon = L.divIcon({className:"", html:'<div class="marker-pin" data-trail-id="'+t.id+'" style="width:13px;height:13px;background:'+COLORS[t.cat]+'"></div>', iconSize:[13,13], iconAnchor:[7,7]});
    const marker = L.marker([t.lat, t.lon], {icon}).addTo(map);
    marker.bindPopup('<b>'+t.name+'</b><br>'+t.town+'<br><span id="pop-'+t.id+'">Snow: loading</span><br><a href="#t-'+t.id+'">Details below</a>');
    marker.on("click", () => window.XC_WEEKEND_VERDICT?.selectTrail(t.id));
    markers[t.id] = marker;
  });
} else if (mapElement) {
  mapElement.classList.add("map-unavailable");
  mapElement.innerHTML = '<div class="map-fallback"><strong>Interactive map unavailable.</strong> The trail directory and operator links remain available below. <a href="#grayling">Browse trail systems</a>.</div>';
}
window.XC_MAP = {
  focusTrail: function(id) {
    const trail = TRAILS.find(item => item.id === id);
    const marker = markers[id];
    if (!map || !trail || !marker) return false;
    if (!map.hasLayer(marker)) marker.addTo(map);
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mapElement.scrollIntoView({behavior: reduced ? "auto" : "smooth", block:"center"});
    window.setTimeout(() => {
      if (!map) return;
      map.invalidateSize();
      map.flyTo([trail.lat, trail.lon], 11);
      marker.openPopup();
    }, 220);
    return true;
  }
};
document.querySelectorAll(".map-btn").forEach(button => button.addEventListener("click", () => {
  const id = button.dataset.id;
  window.XC_WEEKEND_VERDICT?.selectTrail(id);
  if (!window.XC_MAP.focusTrail(id)) {
    const card = document.getElementById("t-" + id);
    if (card) card.scrollIntoView({behavior:"smooth", block:"center"});
  }
}));
`;
if (!oldMap.test(html)) throw new Error('Map initialization block not found for map/verdict synchronization');
html = html.replace(oldMap, newMap);

const oldFilter = `TRAILS.forEach(t => {
    const show = f === "all" || t.cat === f || (f === "skate" && t.skate === 1) || (f === "lit" && t.lit) || (f === "rentals" && t.rentals);
    if (show) markers[t.id].addTo(map); else map.removeLayer(markers[t.id]);
  });`;
const newFilter = `if (map) {
    TRAILS.forEach(t => {
      const show = f === "all" || t.cat === f || (f === "skate" && t.skate === 1) || (f === "lit" && t.lit) || (f === "rentals" && t.rentals);
      if (show) markers[t.id].addTo(map); else map.removeLayer(markers[t.id]);
    });
  }`;
if (!html.includes(oldFilter)) throw new Error('Map filter synchronization block missing');
html = html.replace(oldFilter, newFilter);

const weekendMarkup = `
    <div class="ski-weekend-shell" id="ski-weekend-verdict" aria-labelledby="ski-weekend-title">
      <div class="ski-weekend-head">
        <div>
          <p class="ski-weekend-kicker">Weekend decision desk · all 61 trails</p>
          <h2 id="ski-weekend-title">Where — and whether — this weekend?</h2>
          <p class="ski-weekend-intro">Choose a trail, check its operator report for your planned day and technique, then compare the modeled weekend forecast. This desk never infers grooming from snow or weather.</p>
        </div>
        <div class="ski-weekend-status" id="ski-weekend-status" data-state="caution" role="status" aria-live="polite">CAUTION · Unverified</div>
      </div>
      <div class="ski-weekend-grid">
        <label class="ski-weekend-field" for="ski-weekend-trail">Trail system
          <select id="ski-weekend-trail" name="trail"><option value="">Choose a trail system</option></select>
        </label>
        <label class="ski-weekend-field" for="ski-weekend-report">What does the operator report?
          <select id="ski-weekend-report" name="operator-report">
            <option value="unknown">Not checked</option>
            <option value="open">Open / groomed for my planned visit</option>
            <option value="closed">Closed / not suitable for my planned visit</option>
          </select>
        </label>
        <label class="ski-weekend-field" for="ski-weekend-time">Report published / checked at (local time)
          <input id="ski-weekend-time" name="report-time" type="datetime-local">
        </label>
      </div>
      <div class="ski-weekend-checks">
        <label class="ski-weekend-check"><input id="ski-weekend-operator-current" type="checkbox"> I verified this operator report applies to my planned day and technique.</label>
        <label class="ski-weekend-check"><input id="ski-weekend-forecast-checked" type="checkbox"> I checked the weekend forecast and local access.</label>
      </div>
      <div class="ski-weekend-result">
        <div>
          <p class="ski-weekend-detail" id="ski-weekend-detail">No current Michigan grooming status is machine-ingested here. Select a trail and check its operator or land-manager source. Missing status stays unverified.</p>
          <p class="ski-weekend-age" id="ski-weekend-age">Report age: unverified. A timestamp alone does not establish currentness.</p>
        </div>
        <div class="ski-weekend-evidence">
          <div>
            <strong>Observed snowfall</strong>
            <a href="https://chrisizworski.com/michigan-snow-totals/">Dated NWS reports</a>
            <small>Measured snowfall reports; not trailhead base or grooming.</small>
          </div>
          <div>
            <strong>Weekend forecast · modeled</strong>
            <p id="ski-weekend-forecast">Choose a trail to see its Saturday/Sunday model outlook when available.</p>
            <small>Open-Meteo weather model; not an observed report or operator status.</small>
          </div>
        </div>
      </div>
      <div class="ski-weekend-actions">
        <a id="ski-weekend-source" href="#" target="_blank" rel="noopener" hidden>Open operator / land-manager report</a>
        <button id="ski-weekend-map-focus" type="button" disabled>Find selected trail on map</button>
      </div>
      <p class="ski-weekend-age" id="ski-weekend-source-note">Choose a trail to reveal its operator or land-manager source.</p>
      <p class="ski-weekend-meaning">GO means you confirmed an open operator report and checked forecast/access. NO-GO requires a confirmed current closure. CAUTION means evidence is missing or unconfirmed. Report age is shown; older reports are not silently treated as current. These are planning prompts, not safety ratings or guarantees.</p>
      <noscript>This desk requires JavaScript and a visitor-checked operator report. Without it, the verdict remains CAUTION; the trail directory and source links remain available.</noscript>
    </div>`;

const boardMarkup = `
<section class="ski-board-shell" id="ski-board" aria-labelledby="ski-board-title">
  <div class="ski-board">
    ` + weekendMarkup + `
    <div class="ski-board-head">
      <div>
        <p class="ski-board-kicker">Michigan Nordic Board</p>
        <h2 id="ski-board-title">Where is the snow signal strongest?</h2>
        <p class="ski-board-intro">A statewide comparison across all 61 trailheads. Modeled snow, surface timing, weekend outlook, storm windows and source confidence remain separate. None of these model signals confirms a trail is open or groomed.</p>
      </div>
      <div class="ski-board-state" id="ski-board-state" role="status">Loading snow intelligence…</div>
    </div>
    <div class="ski-board-filters" aria-label="Nordic Board filters">
      <button type="button" data-board-filter="all" aria-pressed="true">Highest snow signal</button>
      <button type="button" data-board-filter="groomed" aria-pressed="false">Groomed systems</button>
      <button type="button" data-board-filter="classic" aria-pressed="false">Classic</button>
      <button type="button" data-board-filter="skate" aria-pressed="false">Skate</button>
      <button type="button" data-board-filter="rentals" aria-pressed="false">Rentals</button>
      <button type="button" data-board-filter="lighted" aria-pressed="false">Lighted</button>
      <button type="button" data-board-filter="backcountry" aria-pressed="false">Backcountry</button>
    </div>
    <p class="ski-board-filter-label" id="ski-board-filter-label">Comparing all 61 trailheads.</p>
    <p class="ski-board-freshness" id="ski-board-freshness">Loading current weather, surface timing, weekend outlook, storm windows, and source confidence…</p>
    <div id="ski-board-outlook" class="ski-board-outlook" aria-live="polite"></div>
    <div class="ski-board-list" id="ski-board-list" aria-live="polite">
      <div class="ski-preseason"><strong>Building the board…</strong><p>Checking modeled base, recent snowfall, rain, freeze/thaw, hourly temperature, wind, weekend signals, and potential storm windows.</p></div>
    </div>
    <div class="ski-region-links" aria-label="Regional Nordic boards">
      <strong>Regional boards</strong>
      <a href="/regions/southeast-michigan/">Southeast Michigan</a>
      <a href="/regions/west-michigan/">West Michigan</a>
      <a href="/regions/grayling-roscommon/">Grayling + Roscommon</a>
      <a href="/regions/gaylord-pigeon-river/">Gaylord + Pigeon River</a>
      <a href="/regions/traverse-leelanau-antrim/">Traverse + Leelanau</a>
      <a href="/regions/cadillac-benzie-manistee/">Cadillac + Benzie</a>
      <a href="/regions/petoskey-harbor-springs-boyne/">Petoskey + Harbor Springs</a>
      <a href="/regions/northeast-lower/">Northeast Lower</a>
      <a href="/regions/straits-eastern-up/">Straits + Eastern UP</a>
      <a href="/regions/central-upper-peninsula/">Central UP</a>
      <a href="/regions/keweenaw-houghton-calumet/">Keweenaw</a>
      <a href="/regions/western-upper-peninsula/">Western UP</a>
    </div>
    <div class="ski-destination-pairing" aria-label="Tahquamenon Falls winter destination pairing">
      <div>
        <strong>Heading to Tahquamenon?</strong>
        <span>Use the Eastern UP board for regional snow context, then build a Falls + XC day. Tahquamenon grooming still needs local verification.</span>
      </div>
      <a href="https://chrisizworski.com/tahquamenon-falls/?intent=xc">Build a Tahquamenon Falls + XC day →</a>
    </div>
    <p class="ski-board-note"><strong>How to read this:</strong> the 0–100 number is a modeled natural-snow score. Surface state and best time are hourly weather-derived. Weekend and storm-window calls are modeled forecast signals, not grooming confirmations. Confidence measures source quality, not trail quality. Operator or land-manager reports remain the final trail-status source unless an authorized live feed is explicitly connected.</p>
  </div>
</section>`;

const mainAnchor = '<main class="wrap">';
if (!html.includes(mainAnchor)) throw new Error('Trail directory anchor missing after map');
html = html.replace(mainAnchor, boardMarkup + '\n' + mainAnchor);

const methodAnchor = '<section class="method" id="method">\n<h2>How the snow read works</h2>';
const methodIntro = methodAnchor + '\n<p><strong>The Nordic Board keeps independent evidence layers separate.</strong> Snow depth and recent snowfall are Open-Meteo model values. Weekend outlook and storm windows are forecasts. Observed snowfall is linked separately to dated NWS reports. Operator status is link-only for Michigan; no current Nordic Pulse values are ingested. The visitor must check the source date and confirm the report applies to the planned day and technique.</p>';
if (!html.includes(methodAnchor)) throw new Error('XC method anchor missing');
html = html.replace(methodAnchor, methodIntro);

html = html.replace('</head>', '<link rel="stylesheet" href="/decision-board.css">\n</head>');
html = html.replace('</body>', '<script src="/xc-intelligence.js" defer></script>\n<script src="/xc-forecast.js" defer></script>\n<script src="/decision-board.js" defer></script>\n<script src="/weekend-verdict.js" defer></script>\n</body>');
html = html.replace(/"dateModified":"[0-9]{4}-[0-9]{2}-[0-9]{2}"/, '"dateModified":"2026-12-11"');

const footerAnchor = '<p class="net">More Michigan field tools:';
if (!html.includes(footerAnchor)) throw new Error('Footer field-tools anchor missing');
html = html.replace(footerAnchor, '<p class="xc-byline">Built by <a href="https://chrisizworski.com/#person">Chris Izworski</a>.</p>\n<p><a href="https://chrisizworski.com/michigan-cross-country-skiing/">Michigan cross-country skiing: trail shortlist and weekend overview</a></p>\n' + footerAnchor);

await writeFile(indexPath, html);
for (const file of ['xc-intelligence.js','xc-forecast.js','decision-board.js','decision-board.css','weekend-verdict.js','grooming-sources.json']) {
  await cp(path.join(root, file), path.join(out, file));
}
let llms = await readFile(path.join(root, 'llms.txt'), 'utf8');
llms = llms.replace('The main-domain planning/search authority remains:', 'The main-domain search summary and shortlist is:');
llms = llms.replace('The live conditions owner remains:', 'The primary Michigan trail map, trail directory, and weekend verdict desk is:');
llms = llms.replace('Current provider values are not ingested until authorized API access is active.', 'Nordic Pulse is link-only for Michigan; inspect the provider report date directly. No Nordic Pulse values are scraped or redistributed.');
await writeFile(path.join(out, 'llms.txt'), llms);

console.log('Added map-first Michigan weekend verdict desk and retained the Nordic Board as separate modeled evidence.');
