(function(root,factory){
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) {
    root.XC_WEEKEND_VERDICT = api;
    if (root.document) api.mount(root);
  }
})(typeof window !== "undefined" ? window : null, function(){
  "use strict";
  function ageHours(value, now){
    const stamp = Date.parse(value);
    const current = Number.isFinite(now) ? now : Date.now();
    if (!Number.isFinite(stamp) || stamp > current) return null;
    return (current - stamp) / 3600000;
  }
  function formatAge(hours){
    if (!Number.isFinite(hours) || hours < 0) return "Report age: unverified. Supply a valid, non-future report time.";
    const whole = Math.floor(hours);
    const minutes = Math.round((hours - whole) * 60);
    let age;
    if (whole < 1) age = Math.max(0, minutes) + "m";
    else if (whole < 24) age = whole + "h";
    else age = Math.floor(whole / 24) + "d " + (whole % 24) + "h";
    return "Report age: " + age + ". This is a visitor-entered timestamp; confirm it still applies to your planned visit.";
  }
  function verdict(input){
    const data = input || {};
    const now = Number.isFinite(data.now) ? data.now : Date.now();
    const age = ageHours(data.reportTime, now);
    const known = Array.isArray(data.trails) && data.trails.some(function(trail){ return trail && trail.id === data.trailId; });
    if (!known) return {state:"caution",label:"CAUTION · Choose a trail",ageHours:age,detail:"Select one of the mapped Michigan trail systems. No trail status is assumed."};
    if (data.report !== "open" && data.report !== "closed") return {state:"caution",label:"CAUTION · Unverified",ageHours:age,detail:"No operator report has been confirmed for this trail. Missing status is unverified, not closed or open."};
    if (age === null) return {state:"caution",label:"CAUTION · Time unverified",ageHours:null,detail:"The report time is missing, invalid, or in the future. Check the operator source and enter its actual report time."};
    if (data.operatorConfirmed !== true) return {state:"caution",label:"CAUTION · Confirmation needed",ageHours:age,detail:"A report selection alone is not enough. Confirm that the operator report still applies to your planned day and technique."};
    if (data.report === "closed") return {state:"no-go",label:"NO-GO · Confirmed closure",ageHours:age,detail:"You confirmed that the operator reports this trail closed or unsuitable for your planned visit. Choose another trail and recheck its source."};
    if (data.report === "open" && data.forecastChecked === true) return {state:"go",label:"GO · Checks support a plan",ageHours:age,detail:"You confirmed an open operator report for your planned day and technique and checked forecast and access. Recheck the operator before departure; this is not a safety rating or guarantee."};
    return {state:"caution",label:"CAUTION · Check forecast and access",ageHours:age,detail:"The operator report is visitor-confirmed, but the weekend forecast and local access have not both been checked."};
  }
  function numberOrUnavailable(value, unit){
    if (typeof value !== "number" || !Number.isFinite(value)) return "unavailable";
    return value.toFixed(1) + unit;
  }
  function forecastSummary(row, now){
    const weekend = row && row.weekend;
    if (!weekend || weekend.available !== true || !weekend.saturday || !weekend.sunday) {
      return "Weekend forecast unavailable; missing data is not zero snowfall or rainfall.";
    }
    function day(value){
      const label = value.label || value.date || "Day";
      const snow = numberOrUnavailable(value.dailySnow, '"');
      const rain = numberOrUnavailable(value.dailyRain, '"');
      const high = numberOrUnavailable(value.maxToday, "°F");
      return label + ": " + snow + " modeled snow · " + rain + " modeled rain · high " + high;
    }
    const received = Number(row.forecastReceivedAt);
    let freshness = "Forecast receipt age: unverified.";
    if (Number.isFinite(received) && received <= (Number.isFinite(now) ? now : Date.now())) {
      const age = Math.max(0, ((Number.isFinite(now) ? now : Date.now()) - received) / 3600000);
      freshness = "Forecast received " + (age < 1 ? Math.round(age * 60) + "m ago" : age < 24 ? Math.floor(age) + "h ago" : Math.floor(age / 24) + "d ago") + ".";
    }
    return "Modeled forecast, not observed snowfall or grooming. " + day(weekend.saturday) + "; " + day(weekend.sunday) + ". " + freshness;
  }
  function mount(root){
    const doc = root.document;
    const desk = doc.getElementById("ski-weekend-verdict");
    if (!desk) return null;
    const trailSelect = doc.getElementById("ski-weekend-trail");
    const reportSelect = doc.getElementById("ski-weekend-report");
    const timeInput = doc.getElementById("ski-weekend-time");
    const operatorCheck = doc.getElementById("ski-weekend-operator-current");
    const forecastCheck = doc.getElementById("ski-weekend-forecast-checked");
    const status = doc.getElementById("ski-weekend-status");
    const detail = doc.getElementById("ski-weekend-detail");
    const age = doc.getElementById("ski-weekend-age");
    const forecast = doc.getElementById("ski-weekend-forecast");
    const sourceLink = doc.getElementById("ski-weekend-source");
    const sourceNote = doc.getElementById("ski-weekend-source-note");
    const focusButton = doc.getElementById("ski-weekend-map-focus");
    const trails = Array.isArray(root.XC_TRAILS) ? root.XC_TRAILS : [];
    let rowsById = new Map((root.XC_WEEKEND_ROWS || []).map(function(row){ return [row.id,row]; }));
    trails.forEach(function(trail){
      const option = doc.createElement("option");
      option.value = trail.id;
      option.textContent = trail.name + (trail.town ? " · " + trail.town : "");
      trailSelect.appendChild(option);
    });
    function resetEvidence(){
      reportSelect.value = "unknown";
      timeInput.value = "";
      operatorCheck.checked = false;
      forecastCheck.checked = false;
    }
    function sourceFor(id,row){
      const source = row && row.source ? row.source : {};
      const cardLink = doc.getElementById("t-" + id)?.querySelector("a.ext");
      const href = source.url || source.officialUrl || (cardLink ? cardLink.href : "");
      return {source:source,href:href};
    }
    function render(){
      const id = trailSelect.value;
      const result = verdict({
        trailId:id,
        trails:trails,
        report:reportSelect.value,
        reportTime:timeInput.value,
        operatorConfirmed:operatorCheck.checked,
        forecastChecked:forecastCheck.checked
      });
      status.dataset.state = result.state;
      status.textContent = result.label;
      detail.textContent = result.detail;
      age.textContent = formatAge(result.ageHours);
      const row = rowsById.get(id);
      forecast.textContent = id ? forecastSummary(row) : "Select a trail to see its modeled Saturday/Sunday outlook when available.";
      const sourceInfo = id ? sourceFor(id,row) : {source:{},href:""};
      sourceLink.hidden = !sourceInfo.href;
      if (sourceInfo.href) {
        sourceLink.href = sourceInfo.href;
        sourceLink.textContent = "Open " + (sourceInfo.source.provider || "operator / land-manager") + " report";
      }
      const source = sourceInfo.source || {};
      if (!id) {
        sourceNote && (sourceNote.textContent = "Choose a trail to reveal its operator or land-manager source.");
      } else if (source.kind === "live-grooming-platform" && source.currentIngested !== true) {
        sourceNote && (sourceNote.textContent = "Link only. Current provider values are not ingested here. Inspect the provider report date and status directly.");
      } else if (source.currentIngested === true && Number.isFinite(source.ageHours)) {
        sourceNote && (sourceNote.textContent = "Provider report age: " + Math.round(source.ageHours) + " hours. Freshness is source-reported; verify the report still applies.");
      } else if (source.sourceClass) {
        sourceNote && (sourceNote.textContent = "Source link only. Current operator status is not machine-ingested here; inspect the report date directly.");
      } else {
        sourceNote && (sourceNote.textContent = "No current machine-readable operator report is registered. Status remains unverified until you check the operator or land manager.");
      }
      focusButton.disabled = !id;
    }
    function selectTrail(id){
      if (!trails.some(function(trail){ return trail.id === id; })) return false;
      if (trailSelect.value !== id) {
        trailSelect.value = id;
        resetEvidence();
      }
      render();
      return true;
    }
    trailSelect.addEventListener("change", function(){ resetEvidence(); render(); });
    [reportSelect,timeInput,operatorCheck,forecastCheck].forEach(function(control){
      control.addEventListener("change",render);
      control.addEventListener("input",render);
    });
    focusButton.addEventListener("click",function(){
      const id = trailSelect.value;
      if (!id) return;
      const moved = root.XC_MAP && typeof root.XC_MAP.focusTrail === "function" && root.XC_MAP.focusTrail(id);
      if (!moved) {
        const card = doc.getElementById("t-" + id);
        if (card) card.scrollIntoView({behavior:"smooth",block:"center"});
      }
    });
    const api = {
      setRows:function(rows){ rowsById = new Map((Array.isArray(rows) ? rows : []).map(function(row){ return [row.id,row]; })); render(); },
      selectTrail:selectTrail,
      render:render
    };
    root.XC_WEEKEND_VERDICT = Object.assign(root.XC_WEEKEND_VERDICT || {}, api);
    render();
    return api;
  }
  return {ageHours:ageHours,formatAge:formatAge,verdict:verdict,forecastSummary:forecastSummary,mount:mount};
});
