'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseUrl = process.env.XC_TEST_URL || 'http://127.0.0.1:4173/';
const outDir = path.join(process.cwd(), 'artifacts', 'xc-weekend-map');
fs.mkdirSync(outDir, { recursive: true });
const report = {
  commit: process.env.XC_EXPECTED_HEAD || process.env.GITHUB_SHA || 'local',
  url: baseUrl,
  modelFixture: 'Deterministic synthetic QA fixture; not real snow, forecast or operator data.',
  viewports: [],
  interactions: {},
  noJavaScript: {},
  accessibility: [],
  map: {}
};

function localDateTime(hoursAgo) {
  const date = new Date(Date.now() - hoursAgo * 3600000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

async function main() {
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const runtimeErrors = [];
    page.on('pageerror', error => runtimeErrors.push(String(error)));
    await page.route(/\/api\/xc-model\?state=michigan/, route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        version: 1,
        state: 'michigan',
        generatedAt: new Date(Date.now() - 20 * 60000).toISOString(),
        cache: { freshSeconds: 600, staleWhileRevalidateSeconds: 1800, staleIfErrorSeconds: 86400 },
        rows: [{
          id: 'forbush',
          current: {
            referenceTime: '2026-12-11T14:00',
            depth: 4.2,
            snow72: 0.5,
            snow24: 0.2,
            temp: 28,
            surface: { label: 'Thin natural cover', detail: 'Fixture-only model surface signal.' }
          },
          weekend: {
            available: true,
            betterDay: 'Saturday',
            summary: 'Fixture forecast only: Saturday carries the stronger modeled signal.',
            saturday: { dailySnow: 1.2, dailyRain: 0, maxToday: 28 },
            sunday: { dailySnow: 0.1, dailyRain: 0, maxToday: 30 }
          }
        }]
      })
    }));
    await page.route('https://api.open-meteo.com/**', route => route.abort());
    const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(response && response.ok(), 'built xcski page must load');
    await page.waitForFunction(() => window.XC_TRAILS && window.XC_TRAILS.length === 61 && window.XC_MARKERS && Object.keys(window.XC_MARKERS).length === 61, null, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelectorAll('#map .leaflet-marker-icon').length === 61, null, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelectorAll('#map img.leaflet-tile').length > 0, null, { timeout: 15000 });
    await page.waitForFunction(() => [...document.querySelectorAll('#map img.leaflet-tile')].some(img => img.complete && img.naturalWidth > 0), null, { timeout: 20000 });

    report.map = await page.evaluate(() => ({
      leaflet: Boolean(window.XC_MAP && window.XC_MAP.getCenter),
      trailCount: window.XC_TRAILS.length,
      markerCount: Object.keys(window.XC_MARKERS).length,
      tileImages: document.querySelectorAll('#map img.leaflet-tile').length,
      loadedTiles: [...document.querySelectorAll('#map img.leaflet-tile')].filter(img => img.complete && img.naturalWidth > 0).length,
      panelAfterMap: document.querySelector('#map').compareDocumentPosition(document.querySelector('#xc-weekend-planner')) & Node.DOCUMENT_POSITION_FOLLOWING ? true : false
    }));
    assert.equal(report.map.trailCount, 61);
    assert.equal(report.map.markerCount, 61);
    assert.ok(report.map.loadedTiles > 0, 'real OpenStreetMap tiles must load in the rendered harness');

    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
      await page.evaluate(() => window.XC_MAP.invalidateSize());
      await page.waitForTimeout(180);
      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        const map = document.querySelector('#map');
        const planner = document.querySelector('#xc-weekend-planner');
        return {
          viewport: innerWidth,
          documentWidth: root.scrollWidth,
          horizontalOverflow: root.scrollWidth > innerWidth,
          mapWidth: Math.round(map.getBoundingClientRect().width),
          mapHeight: Math.round(map.getBoundingClientRect().height),
          mapTop: Math.round(map.getBoundingClientRect().top),
          plannerWidth: Math.round(planner.getBoundingClientRect().width),
          columns: getComputedStyle(document.querySelector('.xc-map-decision')).gridTemplateColumns.split(' ').length,
          markerCount: document.querySelectorAll('#map .leaflet-marker-icon').length,
          verdict: document.querySelector('#xc-verdict').dataset.state
        };
      });
      assert.equal(metrics.horizontalOverflow, false, 'no horizontal overflow at ' + width);
      assert.ok(metrics.mapWidth >= 300, 'map remains substantial at ' + width);
      assert.ok(metrics.mapHeight >= 360, 'map remains usable at ' + width);
      assert.ok(metrics.mapTop < 520, 'map is not buried below a tall hero at ' + width);
      assert.ok(metrics.plannerWidth >= 280, 'decision panel remains readable at ' + width);
      assert.equal(metrics.columns, width > 980 ? 2 : 1, 'map-first responsive composition at ' + width);
      assert.equal(metrics.markerCount, 61, 'all 61 map markers remain rendered at ' + width);
      assert.equal(metrics.verdict, 'caution', 'default state remains fail-closed at ' + width);
      report.viewports.push(metrics);
      await page.screenshot({ path: path.join(outDir, 'xc-map-' + width + '.png'), fullPage: false, animations: 'disabled' });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#map .leaflet-marker-icon[data-trail-id="forbush"]').evaluate(el => el.click());
    await page.waitForFunction(() => window.XC_MODEL && document.querySelector('#xc-model-freshness').textContent.includes('STALE'), null, { timeout: 15000 });
    assert.equal(await page.locator('#xc-trail').inputValue(), 'forbush', 'clicking a map marker selects the same trail in the decision panel');
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    assert.match(await page.locator('#xc-operator-source').getAttribute('href'), /forbushcorner/i);
    assert.match(await page.locator('#xc-model-freshness').innerText(), /STALE/);
    assert.match(await page.locator('#xc-model-freshness').innerText(), /20m/);
    assert.match(await page.locator('#xc-model-summary').innerText(), /Modeled snow depth 4\.2 in/);
    assert.match(await page.locator('#xc-forecast-summary').innerText(), /Fixture forecast only/);
    assert.match(await page.locator('#xc-observed-summary').innerText(), /No direct trail-level snow observation/);
    assert.match(await page.locator('.xc-source-boundary').innerText(), /Nordic Pulse remains link-only pending provider permission/i);

    await page.locator('#xc-report').selectOption('open');
    await page.locator('#xc-report-time').fill(localDateTime(1));
    await page.locator('#xc-operator-current').check();
    await page.locator('#xc-forecast-check').check();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'go');
    assert.match(await page.locator('#xc-verdict-detail').innerText(), /not a safety or opening guarantee/i);

    await page.locator('#xc-report').selectOption('closed');
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'no-go');
    await page.locator('#xc-operator-current').uncheck();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');

    await page.locator('#xc-report').selectOption('open');
    await page.locator('#xc-report-time').fill(localDateTime(37));
    assert.match(await page.locator('#xc-report-age').innerText(), /37\.0 hours/i);
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    await page.locator('#xc-operator-current').check();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'go');

    await page.locator('#xc-trail').selectOption('huronmeadows');
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    assert.equal(await page.locator('#xc-report').inputValue(), 'unknown');
    assert.equal(await page.locator('#xc-report-time').inputValue(), '');
    assert.equal(await page.locator('#xc-operator-current').isChecked(), false);
    assert.equal(await page.locator('#xc-forecast-check').isChecked(), false);
    assert.match(await page.locator('#xc-model-summary').innerText(), /no model row|Missing data is not zero/i);

    await page.locator('#xc-reset').click();
    assert.equal(await page.locator('#xc-verdict').getAttribute('data-state'), 'caution');

    const lastTrailId = await page.evaluate(() => window.XC_TRAILS[window.XC_TRAILS.length - 1].id);
    await page.locator('#xc-trail').focus();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#xc-trail').inputValue(), lastTrailId, 'native select supports keyboard trail selection');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const motion = await page.evaluate(() => {
      const map = window.XC_MAP;
      const flyTo = map.flyTo;
      const setView = map.setView;
      let flyCalls = 0;
      let setCalls = 0;
      map.flyTo = function () { flyCalls += 1; return flyTo.apply(this, arguments); };
      map.setView = function () { setCalls += 1; return setView.apply(this, arguments); };
      window.XC_SELECT_TRAIL('vasa', { fromMarker: false });
      map.flyTo = flyTo;
      map.setView = setView;
      return { flyCalls, setCalls };
    });
    assert.equal(motion.flyCalls, 0, 'reduced-motion preference must avoid animated map flyTo');
    assert.equal(motion.setCalls, 1, 'reduced-motion preference must use immediate map setView');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    report.interactions = {
      mapMarkerSelectsSameTrail: 'PASS',
      selectedTrailOperatorSource: 'PASS',
      staleModelAgeVisible: 'PASS',
      modeledCurrentAndForecastSeparated: 'PASS',
      noDirectObservationClaimed: 'PASS',
      nordicPulseLinkOnly: 'PASS',
      userConfirmedOpenPlusForecastAccess: 'GO',
      currentOperatorClosure: 'NO-GO',
      unconfirmedClosure: 'CAUTION',
      olderReportAgeAndConfirmation: 'PASS',
      changingTrailClearsPriorEvidence: 'PASS',
      missingModelRowRemainsUnverified: 'PASS',
      resetReturnsToCaution: 'PASS',
      keyboardTrailSelection: 'PASS',
      reducedMotionUsesImmediateMapChange: 'PASS'
    };

    const axe = await page.addScriptTag({ content: require('axe-core').source });
    const a11y = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] } });
      return {
        violations: result.violations.map(v => ({ id:v.id, impact:v.impact, help:v.help, nodes:v.nodes.map(n => n.target) })),
        incomplete: result.incomplete.filter(v => v.id !== 'color-contrast').map(v => ({ id:v.id, impact:v.impact, help:v.help, nodes:v.nodes.map(n => ({ target:n.target, html:n.html, summary:n.any.map(x => x.message) })) }))
      };
    });
    report.accessibility.push(a11y);
    assert.deepEqual(a11y.violations.filter(v => v.impact === 'critical' || v.impact === 'serious'), [], 'no serious or critical WCAG violations');
    assert.deepEqual(a11y.incomplete.filter(v => v.nodes.length > 0), [], 'no unresolved axe incomplete findings with concrete target nodes');
    assert.ok(a11y.incomplete.every(v => v.id === 'link-in-text-block' && v.nodes.length === 0), 'only the no-node manual link-distinction review may remain incomplete');
    assert.deepEqual(runtimeErrors, [], 'no uncaught JavaScript errors');
    report.runtimeErrors = runtimeErrors;

    const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 844 } });
    const noJsPage = await noJsContext.newPage();
    const noJsResponse = await noJsPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(noJsResponse && noJsResponse.ok());
    const noJs = await noJsPage.evaluate(() => ({
      fallback: document.querySelector('noscript') ? document.querySelector('noscript').innerText : '',
      staticCards: document.querySelectorAll('article.card').length,
      operatorLinks: document.querySelectorAll('article.card a.ext').length,
      defaultVerdict: document.querySelector('#xc-verdict').dataset.state,
      mapContainerPresent: Boolean(document.querySelector('#map')),
      mapFallbackVisible: !document.querySelector('#xc-map-fallback').hidden
    }));
    assert.equal(noJs.staticCards, 61);
    assert.equal(noJs.operatorLinks, 61);
    assert.equal(noJs.defaultVerdict, 'caution');
    assert.match(noJs.fallback, /Map and interactive trail selection require JavaScript/i);
    assert.equal(noJs.mapFallbackVisible, true, 'map fallback remains visible without JavaScript');
    report.noJavaScript = { ...noJs, result: 'PASS' };
    await noJsPage.screenshot({ path: path.join(outDir, 'xc-map-no-javascript-360.png'), fullPage: false });
    await noJsContext.close();

    const noTilesContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const noTilesPage = await noTilesContext.newPage();
    await noTilesPage.route('https://tile.openstreetmap.org/**', route => route.abort());
    await noTilesPage.route(/\/api\/xc-model\?state=michigan/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ generatedAt: new Date().toISOString(), cache: { freshSeconds: 600 }, rows: [] })
    }));
    await noTilesPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await noTilesPage.waitForTimeout(11000);
    const tileFallback = await noTilesPage.locator('#xc-map-fallback').innerText();
    assert.match(tileFallback, /Map tiles could not be loaded|Map tiles did not confirm/i);
    report.map.tileFailureFallback = 'PASS';
    await noTilesPage.screenshot({ path: path.join(outDir, 'xc-map-tile-failure-390.png'), fullPage: false });
    await noTilesContext.close();

    const slowContext = await browser.newContext({ viewport: { width: 360, height: 844 } });
    const slowPage = await slowContext.newPage();
    const slowCdp = await slowContext.newCDPSession(slowPage);
    await slowCdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await slowPage.route('https://tile.openstreetmap.org/**', route => route.abort());
    await slowPage.route(/\/api\/xc-model\?state=michigan/, route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ generatedAt: new Date().toISOString(), cache: { freshSeconds: 600 }, rows: [] })
    }));
    const slowStart = Date.now();
    const slowResponse = await slowPage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    assert.ok(slowResponse && slowResponse.ok());
    await slowPage.locator('#xc-weekend-planner').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await slowPage.locator('#xc-verdict').getAttribute('data-state'), 'caution');
    assert.equal(await slowPage.locator('#xc-trail option').count(), 62, 'keyboard-select contains placeholder plus 61 trails on throttled CPU');
    report.slowDevice = {
      viewport: 360,
      cpuThrottle: '4x',
      elapsedMs: Date.now() - slowStart,
      panelVisible: true,
      failClosedVerdict: 'CAUTION',
      trailOptions: 62,
      result: 'PASS'
    };
    await slowPage.screenshot({ path: path.join(outDir, 'xc-map-slow-device-360.png'), fullPage: false });
    await slowContext.close();

    report.hubs = await require('./atlas-browser.cjs')(browser,baseUrl,outDir);
    report.result = 'PASS';
  } catch (error) {
    report.result = 'FAIL';
    report.error = String(error && error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  }
}

main();
