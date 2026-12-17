(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else if (root) api.attach(root);
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this), function () {
  "use strict";

  function ageHours(reportTime, now) {
    if (typeof reportTime !== "string" || !reportTime.trim() || !Number.isFinite(now)) return null;
    const stamp = Date.parse(reportTime);
    if (!Number.isFinite(stamp) || stamp > now) return null;
    return (now - stamp) / 3600000;
  }

  function deriveVerdict(options) {
    const input = options || {};
    const trailId = input.trailId || "";
    const knownTrailIds = input.knownTrailIds || [];
    const known = knownTrailIds instanceof Set ? knownTrailIds.has(trailId) : Array.isArray(knownTrailIds) && knownTrailIds.includes(trailId);
    const report = input.report || "unknown";
    const age = ageHours(input.reportTime || "", input.now === undefined ? Date.now() : input.now);
    const operatorConfirmed = input.operatorConfirmed === true;
    const forecastChecked = input.forecastChecked === true;
    const info = { ageHours: age };

    if (!known || report === "unknown" || age === null || !operatorConfirmed) {
      return Object.assign({}, info, {
        state: "caution",
        detail: "Current operator status is unverified. Check the named operator report and confirm that it applies to this trail and your planned visit."
      });
    }
    if (report === "closed") {
      return Object.assign({}, info, {
        state: "no-go",
        detail: "You confirmed that the operator currently reports this trail closed or unsuitable for your planned visit. Choose a backup."
      });
    }
    if (report !== "open" || !forecastChecked) {
      return Object.assign({}, info, {
        state: "caution",
        detail: "Confirm the forecast and winter access for your intended visit before committing."
      });
    }
    return Object.assign({}, info, {
      state: "go",
      detail: "You confirmed the operator report applies to your planned visit and checked forecast and access. Recheck before departure; this is not a safety or opening guarantee."
    });
  }

  function snapshotFreshness(generatedAt, cache, now) {
    const current = Number.isFinite(now) ? now : Date.now();
    const stamp = Date.parse(String(generatedAt || ""));
    if (!Number.isFinite(stamp) || stamp > current) {
      return { state: "unverified", ageSeconds: null, freshSeconds: null, label: "UNVERIFIED · model timestamp missing, invalid or in the future" };
    }
    const ageSeconds = Math.max(0, (current - stamp) / 1000);
    const configured = Number(cache && cache.freshSeconds);
    if (!Number.isFinite(configured) || configured <= 0) {
      return { state: "unverified", ageSeconds: ageSeconds, freshSeconds: null, label: "UNVERIFIED · cache refresh target unavailable · model snapshot age " + formatAge(ageSeconds) };
    }
    const freshSeconds = configured;
    const state = ageSeconds > freshSeconds ? "stale" : "fresh";
    return {
      state: state,
      ageSeconds: ageSeconds,
      freshSeconds: freshSeconds,
      label: (state === "stale" ? "STALE" : "FRESH") + " · model snapshot age " + formatAge(ageSeconds) + " · refresh target " + formatAge(freshSeconds)
    };
  }

  function formatAge(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "unverified";
    if (seconds < 60) return Math.round(seconds) + "s";
    if (seconds < 3600) return Math.round(seconds / 60) + "m";
    if (seconds < 86400) return (seconds / 3600).toFixed(1) + "h";
    return (seconds / 86400).toFixed(1) + "d";
  }

  function numeric(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function attach(win) {
    const doc = win.document;
    const trails = Array.isArray(win.XC_TRAILS) ? win.XC_TRAILS : [];
    const markers = win.XC_MARKERS || {};
    const map = win.XC_MAP || null;
    const desk = doc.getElementById("xc-weekend-planner");
    if (!desk || trails.length !== 61) return;

    const $ = function (id) { return doc.getElementById(id); };
    const trailSelect = $("xc-trail");
    const reportSelect = $("xc-report");
    const reportTime = $("xc-report-time");
    const operatorCurrent = $("xc-operator-current");
    const forecastCheck = $("xc-forecast-check");
    const verdictNode = $("xc-verdict");
    const verdictDetail = $("xc-verdict-detail");
    const announcement = $("xc-verdict-announcement");
    const reportAge = $("xc-report-age");
    const modelFreshnessNode = $("xc-model-freshness");
    const modelSummary = $("xc-model-summary");
    const forecastSummary = $("xc-forecast-summary");
    const selectedTrailNode = $("xc-selected-trail");
    const operatorLink = $("xc-operator-source");
    const operatorNote = $("xc-operator-source-note");
    const profileLink = $("xc-trail-profile");
    const observedSummary = $("xc-observed-summary");
    const mapFallback = $("xc-map-fallback");
    const knownTrailIds = new Set(trails.map(function (trail) { return trail.id; }));
    let selectedTrailId = "";
    let modelPayload = null;
    let modelUnavailable = false;

    trails.forEach(function (trail) {
      const option = doc.createElement("option");
      option.value = trail.id;
      option.textContent = trail.name + " · " + trail.town;
      trailSelect.append(option);
    });

    function selectedTrail() {
      return trails.find(function (trail) { return trail.id === selectedTrailId; }) || null;
    }

    function resetEvidence() {
      reportSelect.value = "unknown";
      reportTime.value = "";
      operatorCurrent.checked = false;
      forecastCheck.checked = false;
    }

    function operatorSource(trail) {
      const card = doc.getElementById("t-" + trail.id);
      return card ? card.querySelector("a.ext") : null;
    }

    function renderOperatorSource(trail) {
      const source = operatorSource(trail);
      if (source && source.href) {
        operatorLink.href = source.href;
        operatorLink.textContent = "Check local trail status ↗";
        operatorLink.hidden = false;
        operatorNote.textContent = /nordicpulse/i.test(source.href)
          ? "Open Nordic Pulse to see which loops were groomed and when."
          : "Check the report date, your loop and whether the groomer set tracks or packed a skate lane.";
      } else {
        operatorLink.hidden = true;
        operatorNote.textContent = "No dedicated current-status link is registered for this trail. Check the land manager before traveling.";
      }
      profileLink.href = "/trails/" + trail.id + "/";
      profileLink.hidden = false;
    }

    function renderReportAge(verdict) {
      if (verdict.ageHours === null) {
        reportAge.textContent = "Report time: unverified (missing, invalid or future time).";
      } else {
        reportAge.textContent = "Report age: " + verdict.ageHours.toFixed(1) + " hours · entered by you. Age is context only; confirm this is still the operator's current report for your planned visit.";
      }
    }

    function popupContent(trail, verdict) {
      const root = doc.createElement("div");
      const title = doc.createElement("strong");
      const state = doc.createElement("p");
      const detail = doc.createElement("p");
      const link = doc.createElement("a");
      title.textContent = trail.name + " · " + trail.town;
      state.textContent = verdict.state.toUpperCase() + " · selected trail check";
      detail.textContent = verdict.detail;
      link.href = "#xc-weekend-planner";
      link.textContent = "Review this trail's weekend check";
      root.append(title, state, detail, link);
      return root;
    }

    function syncMarkerPopup(trail, verdict) {
      const marker = markers[trail.id];
      if (!marker || typeof marker.setPopupContent !== "function") return;
      marker.setPopupContent(popupContent(trail, verdict));
    }

    function renderVerdict() {
      const verdict = deriveVerdict({
        trailId: selectedTrailId,
        knownTrailIds: knownTrailIds,
        report: reportSelect.value,
        reportTime: reportTime.value,
        operatorConfirmed: operatorCurrent.checked,
        forecastChecked: forecastCheck.checked
      });
      const labels = {
        go: "GO · Your checks support planning",
        caution: "CAUTION · Verify before travel",
        "no-go": "NO-GO · Choose a backup"
      };
      verdictNode.dataset.state = verdict.state;
      verdictNode.textContent = labels[verdict.state];
      verdictDetail.textContent = verdict.detail;
      announcement.textContent = labels[verdict.state] + ". " + verdict.detail;
      renderReportAge(verdict);
      const trail = selectedTrail();
      if (trail) syncMarkerPopup(trail, verdict);
      return verdict;
    }

    function updateMarkerSelection() {
      Object.keys(markers).forEach(function (trailId) {
        const marker = markers[trailId];
        const element = marker && marker.getElement ? marker.getElement() : null;
        const pin = element && element.querySelector(".marker-pin");
        if (pin) pin.classList.toggle("is-selected", trailId === selectedTrailId);
      });
    }

    function renderAll() {
      const result = renderVerdict();
      updateMarkerSelection();
      return result;
    }

    function renderModel() {
      const trail = selectedTrail();
      if (!trail) {
        modelFreshnessNode.textContent = "Select a trail to inspect the model timestamp.";
        modelSummary.textContent = "No trail selected. Model analysis is not a trail observation or grooming report.";
        forecastSummary.textContent = "Select a trail to see its separate weekend forecast.";
        return;
      }
      if (modelUnavailable || !modelPayload) {
        modelFreshnessNode.textContent = "UNVERIFIED · cached model snapshot unavailable";
        modelSummary.textContent = "No model value is available for this trail. Missing data is not zero.";
        forecastSummary.textContent = "UNVERIFIED · weekend forecast unavailable.";
        return;
      }
      const freshness = snapshotFreshness(modelPayload.generatedAt, modelPayload.cache);
      modelFreshnessNode.textContent = freshness.label;
      const row = win.XC_MODEL && win.XC_MODEL.byId ? win.XC_MODEL.byId(modelPayload).get(trail.id) : null;
      if (!row) {
        modelSummary.textContent = "UNVERIFIED · no model row is available for this trail. Missing data is not zero.";
        forecastSummary.textContent = "UNVERIFIED · no weekend forecast row is available for this trail.";
        return;
      }
      const current = row.current || {};
      const parts = [];
      if (numeric(current.depth)) parts.push("Modeled snow depth " + current.depth.toFixed(1) + " in");
      if (numeric(current.snow72)) parts.push("modeled new snow, 72 h " + current.snow72.toFixed(1) + " in");
      if (numeric(current.temp)) parts.push("modeled temperature " + Math.round(current.temp) + "°F");
      if (current.surface && current.surface.label) parts.push("surface signal: " + current.surface.label);
      const reference = current.referenceTime ? " Model reference " + current.referenceTime + "." : "";
      modelSummary.textContent = parts.length ? parts.join(" · ") + "." + reference + " These are modeled values, not direct observations." : "UNVERIFIED · model values are missing for this trail.";
      const weekend = row.weekend || {};
      if (weekend.available && weekend.summary) {
        const dayParts = [];
        if (weekend.saturday && numeric(weekend.saturday.dailySnow)) dayParts.push("Saturday " + weekend.saturday.dailySnow.toFixed(1) + " in modeled snow");
        if (weekend.sunday && numeric(weekend.sunday.dailySnow)) dayParts.push("Sunday " + weekend.sunday.dailySnow.toFixed(1) + " in modeled snow");
        forecastSummary.textContent = weekend.summary + (dayParts.length ? " " + dayParts.join("; ") + "." : "");
      } else {
        forecastSummary.textContent = "UNVERIFIED · " + (weekend.reason || "weekend forecast unavailable in the current model window.");
      }
    }

    function selectTrail(trailId, options) {
      const trail = trails.find(function (item) { return item.id === trailId; });
      if (!trail) return false;
      const changed = selectedTrailId !== trailId;
      selectedTrailId = trailId;
      win.dispatchEvent(new win.CustomEvent('atlas-selection',{detail:trailId}));
      trailSelect.value = trailId;
      if (changed) resetEvidence();
      selectedTrailNode.textContent = trail.name + " · " + trail.town;
      renderOperatorSource(trail);
      renderAll();
      renderModel();

      const marker = markers[trailId];
      const fromMarker = options && options.fromMarker === true;
      if (marker && map && !fromMarker) {
        if (!marker._map) {
          const allButton = doc.querySelector('.bar .f[data-filter="all"]');
          if (allButton) allButton.click();
        }
        const targetZoom = Math.max(map.getZoom(), 10);
        const reduceMotion = win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduceMotion) map.setView([trail.lat, trail.lon], targetZoom);
        else map.flyTo([trail.lat, trail.lon], targetZoom, { duration: 0.45 });
        marker.openPopup();
      }
      if (typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(updateMarkerSelection);
      return true;
    }

    win.XC_SELECT_TRAIL = function (trailId, options) {
      return selectTrail(trailId, options);
    };

    win.XC_CLEAR_TRAIL = function () {
      selectedTrailId = trailSelect.value = "";
      win.dispatchEvent(new win.CustomEvent('atlas-selection',{detail:""}));
      selectedTrailNode.textContent = "Pick a trail above to open its local source.";
      operatorLink.hidden = profileLink.hidden = true;
      operatorNote.textContent = "Check the local source for this trail.";
      if (map) map.closePopup();
      resetEvidence();
      renderAll();
      renderModel();
    };
    trailSelect.addEventListener("change", function () { if (!trailSelect.value) return win.XC_CLEAR_TRAIL(); win.XC_SELECT_TRAIL(trailSelect.value, { fromMarker: false }); });
    [reportSelect, reportTime, operatorCurrent, forecastCheck].forEach(function (control) {
      control.addEventListener("change", renderAll);
    });
    $("xc-reset").addEventListener("click", function () {
      resetEvidence();
      renderAll();
    });

    Object.keys(markers).forEach(function (trailId) {
      const marker = markers[trailId];
      if (marker && typeof marker.on === "function") {
        marker.on("click", function () { win.XC_SELECT_TRAIL(trailId, { fromMarker: true }); });
      }
    });
    doc.querySelectorAll(".map-btn").forEach(function (button) {
      button.addEventListener("click", function () { win.XC_SELECT_TRAIL(button.dataset.id, { fromMarker: false }); });
    });

    observedSummary.textContent = "No direct trail-level snow observation is ingested in this tool. Dated NWS station snowfall reports are observed station measurements, not trail-base or grooming measurements.";
    if (map && win.L && map.eachLayer && mapFallback) {
      let loadedTiles = 0;
      map.eachLayer(function (layer) {
        if (win.L.TileLayer && layer instanceof win.L.TileLayer) {
          layer.on("tileload", function () {
            loadedTiles += 1;
            mapFallback.hidden = true;
          });
          layer.on("tileerror", function () {
            if (loadedTiles === 0) {
              mapFallback.hidden = false;
              mapFallback.textContent = "Map tiles could not be loaded. The native trail selector and 61 trail entries below remain usable; map location display is unavailable.";
            }
          });
        }
      });
      win.setTimeout(function () {
        if (loadedTiles === 0) {
          mapFallback.hidden = false;
          mapFallback.textContent = "Map tiles did not confirm a successful load. Use the native trail selector and 61 trail entries below.";
        }
      }, 10000);
    }
    renderAll();

    // A profile links to its real card without JS. With the map loaded,
    // resolve only a catalog ID and reuse the same evidence reset as a tap.
    function selectFromProfile() {
      const match = /^#t-([a-z0-9-]+)$/.exec(win.location.hash);
      if (!map || !match || !selectTrail(match[1], { fromMarker:false })) return;
      const target = $("map");
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:"center", behavior:"instant"});
    }
    if (doc.readyState === "complete") selectFromProfile();
    else win.addEventListener("load",selectFromProfile,{once:true});
    win.addEventListener("hashchange",selectFromProfile);

    if (win.XC_MODEL && typeof win.XC_MODEL.state === "function") {
      win.XC_MODEL.state("michigan").then(function (payload) {
        modelPayload = payload;
        renderModel();
      }).catch(function () {
        modelUnavailable = true;
        renderModel();
      });
    } else {
      modelUnavailable = true;
      renderModel();
    }
    win.setInterval(renderModel, 60000);
  }

  return {
    ageHours: ageHours,
    deriveVerdict: deriveVerdict,
    snapshotFreshness: snapshotFreshness,
    formatAge: formatAge,
    attach: attach
  };
});
