(() => {
  "use strict";

  const BOARD_ID = "ski-board";
  const FILTERS = {
    all: () => true,
    groomed: r => r.cat === "groomed",
    classic: r => r.profile.classic,
    skate: r => Boolean(r.skate),
    rentals: r => Boolean(r.rentals),
    lighted: r => Boolean(r.lit),
    backcountry: r => r.cat === "backcountry"
  };

  const board = () => document.getElementById(BOARD_ID);
  const setState = text => { const el = document.getElementById("ski-board-state"); if (el) el.textContent = text; };

  function officialLink(id) {
    const link = document.querySelector(`#t-${CSS.escape(id)} a.ext`);
    return link ? link.href : "";
  }

  function trailProfile(trail) {
    const card = document.getElementById(`t-${trail.id}`);
    const text = card?.textContent?.toLowerCase() || "";
    return {
      classic: text.includes("classic") || trail.cat !== "backcountry",
      free: text.includes("free") || text.includes("donation"),
      lighted: Boolean(trail.lit),
      skate: Boolean(trail.skate),
      rentals: Boolean(trail.rentals)
    };
  }

  async function loadSourceRegistry() {
    try {
      const response = await fetch("/grooming-sources.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`source registry ${response.status}`);
      const registry = await response.json();
      if (!registry?.sources) throw new Error("source registry malformed");
      return registry;
    } catch (error) {
      console.warn("XC source registry unavailable:", error);
      return { version: 0, counts: {}, sources: {} };
    }
  }

  function sourcePresentation(row) {
    const source = row.source || {};
    const live = source.kind === "live-grooming-platform";
    const href = source.url || source.officialUrl || officialLink(row.id);
    return {
      href,
      className: live ? "live" : source.sourceClass === "operator-direct" ? "operator" : source.sourceClass === "land-manager-reference" ? "manager" : "reference",
      label: live ? (source.currentIngested === true ? "Authorized live grooming data" : "Grooming source link only") : (source.label || "Status source"),
      provider: source.provider || "Operator / land manager",
      note: live && !source.currentIngested
        ? "Link only. Current provider values are not ingested here; open the source and inspect its report date and status."
        : source.sourceClass === "operator-direct"
          ? "Direct operator source; current grooming still requires verification."
          : source.sourceClass === "land-manager-reference"
            ? "Land-manager reference; grooming freshness may vary."
            : "Use this source to verify access and current trail status."
    };
  }

  function deltaMetric(row) {
    if (!Number.isFinite(row.scoreDelta)) return "";
    const sign = row.scoreDelta > 0 ? "+" : "";
    return `<span><b>${sign}${row.scoreDelta}</b><small>vs yesterday</small></span>`;
  }

  function forecastOutlook(rows) {
    const mount = document.getElementById('ski-board-outlook');
    if (!mount) return;
    const weekend = rows.filter(r => r.weekend?.available)
      .sort((a,b) => Math.max(b.weekend.saturday.snowScore,b.weekend.sunday.snowScore) - Math.max(a.weekend.saturday.snowScore,a.weekend.sunday.snowScore))
      .slice(0,3);
    const storms = rows.filter(r => r.storm?.signal === 'storm-window')
      .sort((a,b) => b.storm.eventSnowIn - a.storm.eventSnowIn)
      .slice(0,3);
    const snowEvents = storms.length ? storms : rows.filter(r => r.storm?.signal === 'snow-event')
      .sort((a,b) => b.storm.eventSnowIn - a.storm.eventSnowIn)
      .slice(0,3);

    const weekendHtml = weekend.length ? weekend.map((r,i) => {
      const w = r.weekend;
      return `<a href="/trails/${r.id}/"><b>${i+1}. ${r.name}</b><span>${w.betterDay === 'Tie' ? 'Weekend nearly even' : `${w.betterDay} better`} · Sat ${w.saturday.snowScore} / Sun ${w.sunday.snowScore}</span></a>`;
    }).join('') : '<span>No complete Saturday/Sunday forecast is available yet.</span>';

    const stormHtml = snowEvents.length ? snowEvents.map(r => {
      const s = r.storm;
      const timing = s.windowStart ? ` · opens ~${XC_FORECAST.localHourLabel(s.windowStart)}` : '';
      return `<a href="/trails/${r.id}/"><b>${r.name}</b><span>${s.eventSnowIn.toFixed(1)}&quot; modeled${timing} · ${s.confidence || 'forecast'} confidence</span></a>`;
    }).join('') : '<span>No ≥1.5&quot; modeled 24-hour snow burst in the next 7 days.</span>';

    mount.innerHTML = `<div class="ski-outlook-card"><small>Weekend outlook</small><strong>Saturday vs Sunday</strong><div>${weekendHtml}</div><p>Modeled weather/snow comparison only. Verify grooming before travel.</p></div><div class="ski-outlook-card"><small>Storm / ski-window watch</small><strong>Next 7 days</strong><div>${stormHtml}</div><p>A window requires forecast snow plus cold/dry modeled hours; it is not an opening or grooming forecast.</p></div>`;
  }

  function formatRow(row, rank) {
    const source = sourcePresentation(row);
    const official = officialLink(row.id);
    const separateSource = source.href && source.href !== official;
    return `
      <article class="ski-pick">
        <div class="ski-pick-rank" aria-label="Rank ${rank}">${rank}</div>
        <div class="ski-pick-main">
          <div class="ski-pick-title">
            <div>
              <h3>${row.name}</h3>
              <p>${row.town} · ${row.cat === "groomed" ? "groomed system" : row.cat === "volunteer" ? "volunteer-groomed / managed" : "backcountry / skier-tracked"}</p>
            </div>
            <div class="ski-score" aria-label="Modeled natural-snow score ${row.snowScore} out of 100">
              <b>${row.snowScore}</b><span>${XC_INTEL.scoreWord(row.snowScore)}</span>
            </div>
          </div>

          <div class="ski-decision-strip">
            <div><small>Surface</small><strong>${row.surface.label}</strong><span>${row.surface.detail}</span></div>
            <div><small>Best window</small><strong>${row.bestWindow.label}</strong><span>${row.bestWindow.detail}</span></div>
            <div><small>Confidence</small><strong>${row.confidence.label}</strong><span>${row.confidence.detail}</span></div>
          </div>

          <div class="ski-pick-metrics">
            <span><b>${row.depth.toFixed(1)}"</b><small>modeled base</small></span>
            <span><b>${row.snow24.toFixed(1)}"</b><small>modeled past 24h</small></span>
            <span><b>${row.snow72.toFixed(1)}"</b><small>modeled past 72h</small></span>
            <span><b>${Math.round(row.temp)}°</b><small>now</small></span>
            <span><b>${Math.round(row.maxToday)}°</b><small>today high</small></span>
            <span><b>${row.snowTomorrow.toFixed(1)}"</b><small>tomorrow snow</small></span>
            ${deltaMetric(row)}
          </div>

          <div class="ski-source ski-source-${source.className}">
            <span>${source.label}</span>
            <strong>${source.provider}</strong>
            <small>${source.note}</small>
          </div>
          <div class="ski-pick-actions">
            <a href="/trails/${row.id}/">Full trail intelligence</a>
            <button type="button" data-jump-trail="${row.id}">Find in directory</button>
            ${separateSource ? `<a class="ski-source-link" href="${source.href}" target="_blank" rel="noopener">Open ${source.provider}</a>` : ""}
            ${official ? `<a href="${official}" target="_blank" rel="noopener">Verify official status</a>` : ""}
          </div>
        </div>
      </article>`;
  }

  function render(rows, filterName = "all") {
    const list = document.getElementById("ski-board-list");
    if (!list) return;
    const filter = FILTERS[filterName] || FILTERS.all;
    const shown = rows.filter(filter).sort((a, b) => (b.snowScore - a.snowScore) || ((b.bestWindow.score || 0) - (a.bestWindow.score || 0))).slice(0, 5);
    list.innerHTML = shown.length ? shown.map((row, i) => formatRow(row, i + 1)).join("") : '<div class="ski-preseason"><strong>No matching trails.</strong><p>Try another use filter.</p></div>';
    const names = {
      all: `all ${TRAILS.length} trails`, groomed: "groomed centers", classic: "classic-capable systems",
      skate: "skate-capable systems", rentals: "trails with rentals", lighted: "lighted systems", backcountry: "backcountry / skier-tracked systems"
    };
    const label = document.getElementById("ski-board-filter-label");
    if (label) label.textContent = `Ranking ${names[filterName] || names.all} by modeled snow signal, with surface timing, source confidence, and same-hour change since yesterday shown separately.`;
  }

  function renderOffSeason(rows, registry) {
    const list = document.getElementById("ski-board-list");
    if (!list) return;
    const filters = document.querySelector(".ski-board-filters");
    if (filters) filters.hidden = true;
    const forecast = rows.filter(r => r.storm?.signal === 'storm-window' || r.storm?.signal === 'snow-event' || r.snowTomorrow >= 0.5)
      .sort((a,b) => (b.storm?.eventSnowIn || b.snowTomorrow) - (a.storm?.eventSnowIn || a.snowTomorrow)).slice(0,3);
    if (forecast.length) {
      list.innerHTML = forecast.map((row, i) => formatRow(row, i + 1)).join("");
      setState("Preseason snow watch");
      const label = document.getElementById("ski-board-filter-label");
      if (label) label.textContent = "Off-season mode: showing locations with a meaningful modeled near-term snow or storm-window signal.";
      return;
    }
    list.innerHTML = `
      <div class="ski-preseason">
        <strong>Winter rankings are paused.</strong>
        <p>The engine has audited status-source coverage for ${Object.keys(registry.sources || {}).length} trails. Winter snow, surface, time-of-day, weekend, storm-window, and day-over-day rankings switch on when meaningful snow returns.</p>
        <a href="#map">Explore all ${TRAILS.length} trails</a>
      </div>`;
    setState("Preseason mode");
  }

  function wireInteractions(rows) {
    document.querySelectorAll("[data-board-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-board-filter]").forEach(b => b.setAttribute("aria-pressed", "false"));
        btn.setAttribute("aria-pressed", "true");
        render(rows, btn.dataset.boardFilter);
      });
    });
    document.addEventListener("click", event => {
      const btn = event.target.closest("[data-jump-trail]");
      if (!btn) return;
      const target = document.getElementById(`t-${btn.dataset.jumpTrail}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("ski-highlight");
        setTimeout(() => target.classList.remove("ski-highlight"), 1800);
      }
    });
  }

  async function load() {
    const root = board();
    if (!root || typeof TRAILS === "undefined" || !Array.isArray(TRAILS) || !window.XC_INTEL || !window.XC_FORECAST) return;
    const now = new Date();
    const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", month: "numeric" }).format(now));
    const offSeason = month >= 5 && month <= 10;

    try {
      setState(`Updating ${TRAILS.length} trailheads…`);
      const lats = TRAILS.map(t => t.lat).join(",");
      const lons = TRAILS.map(t => t.lon).join(",");
      const [weatherResponse, registry] = await Promise.all([
        fetch(XC_FORECAST.forecastQuery(lats, lons, true, "America/Detroit")),
        loadSourceRegistry()
      ]);
      if (!weatherResponse.ok) throw new Error(`weather ${weatherResponse.status}`);
      let weather = await weatherResponse.json();
      if (!Array.isArray(weather)) weather = [weather];

      const forecastReceivedAt = Date.now();
      const rows = TRAILS.map((trail, index) => {
        const d = weather[index];
        if (!d) return null;
        const comparison = XC_INTEL.compareYesterday(d);
        const intelligence = comparison.current;
        const source = registry.sources?.[trail.id] || null;
        return {
          ...trail,
          ...intelligence,
          scoreDelta: comparison.delta,
          previousSurface: comparison.previous?.surface?.label || null,
          previousBestWindow: comparison.previous?.bestWindow?.label || null,
          weekend: XC_FORECAST.weekendOutlook(d),
          storm: XC_FORECAST.stormWindow(d),
          profile: trailProfile(trail),
          source,
          forecastReceivedAt,
          confidence: XC_INTEL.confidence(source, trail)
        };
      }).filter(Boolean);
      if (!rows.length) throw new Error("no trail weather returned");

      const updated = new Intl.DateTimeFormat("en-US", { timeZone: "America/Detroit", dateStyle: "medium", hour: "numeric", minute: "2-digit" }).format(new Date(forecastReceivedAt));
      const linkOnlySources = rows.filter(r => r.source?.kind === "live-grooming-platform" && r.source?.currentIngested !== true).length;
      const freshness = document.getElementById("ski-board-freshness");
      if (freshness) freshness.textContent = `Forecast received ${updated} ET · Open-Meteo 8-day model · ${rows.length}/${TRAILS.length} trail status sources audited · ${linkOnlySources} operator-platform link${linkOnlySources === 1 ? "" : "s"} only; no values ingested`;

      window.XC_WEEKEND_ROWS = rows;
      window.XC_WEEKEND_VERDICT?.setRows(rows);
      forecastOutlook(rows);
      wireInteractions(rows);
      if (offSeason) renderOffSeason(rows, registry);
      else {
        const filters = document.querySelector(".ski-board-filters");
        if (filters) filters.hidden = false;
        setState("Live statewide winter board");
        render(rows, "all");
      }
    } catch (error) {
      console.warn("Michigan Nordic Board unavailable:", error);
      setState("Live board temporarily unavailable");
      window.XC_WEEKEND_ROWS = [];
      window.XC_WEEKEND_VERDICT?.setRows([]);
      const list = document.getElementById("ski-board-list");
      if (list) list.innerHTML = '<div class="ski-preseason"><strong>The live intelligence layer could not load.</strong><p>The trail directory and official status links remain available below. The engine does not substitute stale values.</p><a href="#map">Use the trail map</a></div>';
    }
  }

  load();
})();
