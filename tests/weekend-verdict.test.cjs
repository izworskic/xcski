const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { ageHours, deriveVerdict, snapshotFreshness } = require("../weekend-verdict.js");

const now = Date.parse("2026-12-11T15:00:00Z");
const at = hours => new Date(now - hours * 3600000).toISOString();
const build = fs.readFileSync("dist/index.html", "utf8");
const weekendScript = fs.readFileSync("dist/weekend-verdict.js", "utf8");
const data = build.match(/const TRAILS = (\[[\s\S]*?\]);\nconst COLORS/);
assert.ok(data, "built page must expose its actual Michigan dataset");
const trails = JSON.parse(data[1]);
const trailIds = trails.map(trail => trail.id);
const schema = JSON.parse(build.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const schemaTrails = schema["@graph"].find(node => node["@type"] === "ItemList");
const schemaPage = schema["@graph"].find(node => node["@type"] === "WebPage");
const sitemap = fs.readFileSync("dist/sitemap.xml", "utf8");

const sample = { trailId: "forbush", knownTrailIds: trailIds, report: "open", reportTime: at(2), operatorConfirmed: true, forecastChecked: true, now };


const fixtures = require("./fixtures/weekend-verdict.json");
test("structured data and sitemap match the complete 61-trail statewide page", () => {
  assert.equal(schemaTrails.numberOfItems, 61);
  assert.equal(schemaTrails.itemListElement.length, 61);
  assert.deepEqual(schemaTrails.itemListElement.map(entry => entry.item.url.split("/").filter(Boolean).at(-1)), trailIds);
  assert.equal(schemaPage.dateModified, "2026-12-17");
  assert.ok(sitemap.includes("<loc>https://xcski.chrisizworski.com/</loc><lastmod>2026-12-17</lastmod>"));
  assert.match(sitemap, /<lastmod>2026-12-16<\/lastmod>/);
});

test("the PR #2252 deterministic GO / CAUTION / NO-GO fixture matrix is preserved on the 61-trail catalog", () => {
  const fixtureNow = Date.parse(fixtures.now);
  assert.equal(fixtures.cases.length, 12);
  for (const fixture of fixtures.cases) {
    const result = deriveVerdict({ ...fixture.input, knownTrailIds: trailIds, now: fixtureNow });
    assert.equal(result.state, fixture.expected, fixture.id);
    assert.equal(result.ageHours, fixture.ageHours, fixture.id + " report age");
  }
});
test("fresh user-confirmed operator report plus forecast/access check supports planning only", () => {
  const result = deriveVerdict(sample);
  assert.equal(result.state, "go");
  assert.equal(result.ageHours, 2);
  assert.match(result.detail, /not a safety or opening guarantee/i);
});

test("a current operator-confirmed closure dominates favorable forecast evidence", () => {
  assert.equal(deriveVerdict({ ...sample, report: "closed" }).state, "no-go");
});

test("missing, invalid, future, unknown or unconfirmed evidence never produces GO", () => {
  const cases = [
    { report: "unknown" },
    { reportTime: "" },
    { reportTime: "not-a-date" },
    { reportTime: at(-1) },
    { operatorConfirmed: false },
    { forecastChecked: false },
    { trailId: "not-in-the-61-trail-catalog" }
  ];
  for (const change of cases) assert.equal(deriveVerdict({ ...sample, ...change }).state, "caution");
  assert.equal(deriveVerdict({ ...sample, reportTime: "" }).ageHours, null);
});

test("an older report is shown with its age and requires explicit current-operator confirmation", () => {
  const unconfirmed = deriveVerdict({ ...sample, reportTime: at(37), operatorConfirmed: false });
  const confirmed = deriveVerdict({ ...sample, reportTime: at(37), operatorConfirmed: true });
  assert.equal(unconfirmed.state, "caution");
  assert.equal(unconfirmed.ageHours, 37);
  assert.equal(confirmed.state, "go");
});

test("a closed report without current-operator confirmation remains CAUTION", () => {
  assert.equal(deriveVerdict({ ...sample, report: "closed", operatorConfirmed: false }).state, "caution");
  assert.equal(deriveVerdict({ ...sample, report: "closed", operatorConfirmed: true }).state, "no-go");
});

test("the decision engine recognizes every one of the 61 real Michigan trail IDs", () => {
  assert.equal(trails.length, 61);
  assert.equal(new Set(trailIds).size, 61);
  for (const trailId of trailIds) {
    const result = deriveVerdict({ ...sample, trailId, report: "unknown", reportTime: "", operatorConfirmed: false });
    assert.equal(result.state, "caution", trailId + " must be a known trail and fail closed without a current report");
  }
});

test("snapshot freshness uses the existing cache refresh contract and labels stale age", () => {
  const fresh = snapshotFreshness(new Date(now - 300000).toISOString(), { freshSeconds: 600 }, now);
  const stale = snapshotFreshness(new Date(now - 1200000).toISOString(), { freshSeconds: 600 }, now);
  assert.equal(fresh.state, "fresh");
  assert.match(fresh.label, /FRESH/);
  assert.equal(stale.state, "stale");
  assert.equal(stale.ageSeconds, 1200);
  assert.match(stale.label, /STALE/);
  assert.match(stale.label, /20m/);
  assert.match(stale.label, /10m/);
});

test("missing or invalid cache refresh target is UNVERIFIED without an invented freshness threshold", () => {
  for (const cache of [null, {}, { freshSeconds: 0 }, { freshSeconds: "unknown" }]) {
    const result = snapshotFreshness(new Date(now - 300000).toISOString(), cache, now);
    assert.equal(result.state, "unverified");
    assert.equal(result.ageSeconds, 300);
    assert.match(result.label, /UNVERIFIED/);
    assert.match(result.label, /5m/);
  }
});

test("missing, invalid and future model timestamps are UNVERIFIED rather than zero or fresh", () => {
  for (const timestamp of ["", "bad", new Date(now + 60000).toISOString()]) {
    const result = snapshotFreshness(timestamp, { freshSeconds: 600 }, now);
    assert.equal(result.state, "unverified");
    assert.match(result.label, /UNVERIFIED/);
  }
});

test("the built page places the full map before the decision panel and exposes all 61 markers", () => {
  const mapIndex = build.indexOf('<div id="map"');
  const panelIndex = build.indexOf('id="xc-weekend-planner"');
  assert.ok(mapIndex >= 0 && panelIndex > mapIndex, "map must precede the verdict panel in DOM order");
  const boardIndex = build.indexOf('class="ski-board-shell"');
  assert.ok(boardIndex > panelIndex, "map and selected-trail verdict must precede the statewide decision board");
  assert.match(build, /window\.XC_TRAILS = TRAILS/);
  assert.match(build, /window\.XC_MAP = map/);
  assert.match(build, /window\.XC_MARKERS = markers/);
  assert.match(weekendScript, /marker\.on\("click"/);
  assert.match(weekendScript, /XC_SELECT_TRAIL/);
  assert.ok(build.includes("https://chrisizworski.com/michigan-cross-country-skiing/"), "map owner links back to canonical search guide");
  assert.equal((build.match(/class="card"/g) || []).length, 61);
});

test("observed snowfall, modeled current conditions and forecast are separate evidence roles", () => {
  assert.match(build, /Observed snowfall/);
  assert.match(build, /Modeled conditions now/);
  assert.match(build, /Weekend forecast/);
  assert.match(build, /Map and interactive trail selection require JavaScript/);
  assert.match(build, /id="xc-map-fallback"/);
  assert.doesNotMatch(build, /<nav class="regions"/, "duplicate header region navigation must be removed; regional links live in the board below the map");
  assert.match(weekendScript, /No direct trail-level snow observation is ingested/);
  assert.match(weekendScript, /These are modeled values, not direct observations/);
  assert.match(weekendScript, /weekend\.summary/);
  assert.match(build, /Nordic Pulse remains link-only pending provider permission/);
});

test("every generated trail page remains available as the map-to-detail destination", () => {
  for (const trailId of trailIds) {
    const path = "dist/trails/" + trailId + "/index.html";
    assert.ok(fs.existsSync(path), "missing xcski detail route for " + trailId);
    const html = fs.readFileSync(path, "utf8");
    assert.ok(html.includes("/trails/" + trailId + "/"), "canonical trail route missing for " + trailId);
    assert.ok(html.includes("https://chrisizworski.com/michigan-cross-country-skiing/"), "trail page must link back to the main-domain guide: " + trailId);
  }
});

test("all twelve regional pages link back to the canonical main-domain Michigan XC guide", () => {
  const regions = ["southeast-michigan","west-michigan","grayling-roscommon","gaylord-pigeon-river","traverse-leelanau-antrim","cadillac-benzie-manistee","petoskey-harbor-springs-boyne","northeast-lower","straits-eastern-up","central-upper-peninsula","keweenaw-houghton-calumet","western-upper-peninsula"];
  for (const slug of regions) {
    const html = fs.readFileSync("dist/regions/" + slug + "/index.html", "utf8");
    assert.ok(html.includes("https://chrisizworski.com/michigan-cross-country-skiing/"), "regional page backlink missing: " + slug);
  }
});
