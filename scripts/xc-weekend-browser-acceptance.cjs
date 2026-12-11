const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const axeSource = require.resolve("axe-core");
const base = process.env.XC_BASE_URL || "http://127.0.0.1:4173";
const out = path.join(process.cwd(), "artifacts", "xc-weekend-browser");
fs.mkdirSync(out, { recursive: true });

function localForecast(url){
  const params = new URL(url).searchParams;
  const count = (params.get("latitude") || "").split(",").length;
  const now = new Date();
  const floor = new Date(now);
  floor.setMinutes(0,0,0);
  const hourlyTime = [];
  const hourly = { time: hourlyTime, temperature_2m: [], snow_depth: [], snowfall: [], rain: [], wind_speed_10m: [], cloud_cover: [] };
  for (let i = -72; i <= 8 * 24; i += 1) {
    const date = new Date(floor.getTime() + i * 3600000);
    const stamp = date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0") + "-" + String(date.getDate()).padStart(2,"0") + "T" + String(date.getHours()).padStart(2,"0") + ":00";
    hourly.time.push(stamp);
    hourly.temperature_2m.push(-4);
    hourly.snow_depth.push(0.08);
    hourly.snowfall.push(0.2);
    hourly.rain.push(0);
    hourly.wind_speed_10m.push(5);
    hourly.cloud_cover.push(55);
  }
  const currentTime = hourly.time[72];
  const dailyTime = [];
  const snowfall = [];
  const rain = [];
  const max = [];
  const min = [];
  for (let i = 0; i <= 8; i += 1) {
    const date = new Date(floor.getTime() + i * 86400000);
    dailyTime.push(date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0") + "-" + String(date.getDate()).padStart(2,"0"));
    snowfall.push(1.2);
    rain.push(0);
    max.push(-2);
    min.push(-9);
  }
  return Array.from({length:count}, function(){
    return {
      current: { time: currentTime, temperature_2m: -4 },
      hourly: hourly,
      daily: { time: dailyTime, snowfall_sum: snowfall, rain_sum: rain, temperature_2m_max: max, temperature_2m_min: min }
    };
  });
}

(async function(){
  const browser = await chromium.launch({headless:true});
  const report = {viewports:[], mapTiles:false, markers:0, interaction:{}, accessibility:[]};
  const page = await browser.newPage({deviceScaleFactor:1});
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.route("https://api.open-meteo.com/v1/forecast**", route => route.fulfill({
    status:200,contentType:"application/json",body:JSON.stringify(localForecast(route.request().url()))
  }));
  for (const width of [360,390,768,1440]) {
    await page.setViewportSize({width:width,height:900});
    await page.goto(base, {waitUntil:"domcontentloaded"});
    await page.waitForSelector("#map.leaflet-container, #map.map-unavailable", {timeout:15000}).catch(()=>{});
    await page.waitForFunction(() => {
      const images = Array.from(document.querySelectorAll("#map img.leaflet-tile"));
      return images.some(image => image.complete && image.naturalWidth > 0);
    }, undefined, {timeout:20000}).catch(()=>{});
    const metrics = await page.evaluate(() => {
      const map = document.getElementById("map");
      const desk = document.getElementById("ski-weekend-verdict");
      const rect = map.getBoundingClientRect();
      return {
        width:window.innerWidth,
        scrollWidth:document.documentElement.scrollWidth,
        mapTop:rect.top,
        mapHeight:rect.height,
        mapVisible:rect.top < window.innerHeight && rect.bottom > 0,
        verdictAfterMap:!!(map.compareDocumentPosition(desk) & Node.DOCUMENT_POSITION_FOLLOWING),
        trailOptions:document.querySelectorAll("#ski-weekend-trail option").length
      };
    });
    if (metrics.scrollWidth > width) throw new Error("Horizontal overflow at " + width + "px: " + metrics.scrollWidth);
    if (!metrics.mapVisible || metrics.mapTop >= 900) throw new Error("Map is not in the first screen at " + width + "px: " + JSON.stringify(metrics));
    if (metrics.mapHeight < 300) throw new Error("Map height is too small at " + width + "px");
    if (!metrics.verdictAfterMap) throw new Error("Weekend verdict must follow the map");
    if (metrics.trailOptions !== 62) throw new Error("Expected placeholder plus 61 actual trail options, found " + metrics.trailOptions);
    const loadedTiles = await page.locator("#map img.leaflet-tile").evaluateAll(images => images.filter(image => image.complete && image.naturalWidth > 0).length);
    if (loadedTiles < 1) throw new Error("No OpenStreetMap tiles loaded at " + width + "px");
    report.mapTiles = true;
    const markers = await page.locator("#map .marker-pin").count();
    report.markers = markers;
    if (markers !== 61) throw new Error("Expected 61 map markers, found " + markers);
    await page.screenshot({path:path.join(out,"xc-" + width + ".png"),fullPage:true});
    await page.addScriptTag({path:axeSource});
    const axe = await page.evaluate(async () => await axe.run(document, {runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}}));
    const serious = axe.violations.filter(v => v.impact === "critical" || v.impact === "serious");
    report.accessibility.push({width,violations:axe.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.length}))});
    if (serious.length) throw new Error("Serious/critical axe violations at " + width + "px: " + serious.map(v=>v.id).join(", "));
    report.viewports.push(metrics);
  }
  await page.locator("#ski-weekend-trail").selectOption("forbush");
  await page.locator('#map .marker-pin[data-trail-id="vasa"]').click();
  if (await page.locator("#ski-weekend-trail").inputValue() !== "vasa") throw new Error("Map pin did not select its matching trail in the verdict desk");
  await page.locator("#ski-weekend-trail").selectOption("forbush");
  await page.locator("#ski-weekend-report").selectOption("open");
  const oldTime = new Date(Date.now() - 37 * 3600000);
  const localValue = oldTime.getFullYear() + "-" + String(oldTime.getMonth()+1).padStart(2,"0") + "-" + String(oldTime.getDate()).padStart(2,"0") + "T" + String(oldTime.getHours()).padStart(2,"0") + ":" + String(oldTime.getMinutes()).padStart(2,"0");
  await page.locator("#ski-weekend-time").fill(localValue);
  await page.locator("#ski-weekend-operator-current").check();
  await page.locator("#ski-weekend-forecast-checked").check();
  if (!(await page.locator("#ski-weekend-status").textContent()).includes("GO")) throw new Error("Confirmed open report + forecast should produce GO");
  if (!(await page.locator("#ski-weekend-age").textContent()).includes("1d 13h")) throw new Error("Older report age was not displayed");
  report.interaction.go = true;
  await page.locator("#ski-weekend-report").selectOption("closed");
  if (!(await page.locator("#ski-weekend-status").textContent()).includes("NO-GO")) throw new Error("Confirmed closure should produce NO-GO");
  report.interaction.noGo = true;
  await page.locator("#ski-weekend-report").selectOption("unknown");
  if (!(await page.locator("#ski-weekend-status").textContent()).includes("CAUTION")) throw new Error("Missing operator status must remain CAUTION");
  report.interaction.caution = true;
  await page.locator("#ski-weekend-map-focus").click();
  await page.waitForTimeout(400);
  if (!(await page.locator(".leaflet-popup-content").count())) throw new Error("Find on map did not open a matching trail popup");
  report.interaction.mapFocus = true;
  await page.close();

  const failedPage = await browser.newPage();
  await failedPage.route("https://api.open-meteo.com/v1/forecast**", route => route.fulfill({status:503,body:"upstream unavailable"}));
  await failedPage.goto(base,{waitUntil:"domcontentloaded"});
  await failedPage.waitForTimeout(800);
  await failedPage.locator("#ski-weekend-trail").selectOption("forbush");
  const unavailable = await failedPage.locator("#ski-weekend-forecast").textContent();
  if (!/forecast unavailable/i.test(unavailable) || /0\.0/.test(unavailable)) throw new Error("Failed forecast must render unavailable, not zero: " + unavailable);
  report.interaction.failedForecastUnavailable = true;
  await failedPage.screenshot({path:path.join(out,"xc-failed-forecast.png"),fullPage:true});
  await failedPage.close();

  const noJs = await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:900}});
  await noJs.goto(base,{waitUntil:"domcontentloaded"});
  if (!(await noJs.locator("#map .map-fallback").isVisible())) throw new Error("No-JS map fallback is not visible");
  if (!(await noJs.locator("#ski-weekend-status").textContent()).includes("CAUTION")) throw new Error("No-JS verdict must remain CAUTION");
  if (await noJs.locator(".card").count() !== 61) throw new Error("No-JS trail directory must remain available");
  await noJs.screenshot({path:path.join(out,"xc-no-js.png"),fullPage:true});
  report.noJs = true;
  if (errors.length) throw new Error("Browser page errors: " + errors.join(" | "));
  fs.writeFileSync(path.join(out,"report.json"),JSON.stringify(report,null,2));
  await browser.close();
  console.log(JSON.stringify(report,null,2));
})().catch(error => { console.error(error); process.exitCode=1; });
