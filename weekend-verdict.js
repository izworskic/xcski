(function(){
"use strict";
const root=document.createElement("section");
root.className="weekend-verdict";
root.setAttribute("aria-labelledby","weekend-verdict-title");
root.innerHTML='<p class="eyebrow">Michigan weekend decision</p><h2 id="weekend-verdict-title">Where conditions support a ski-day plan</h2><p><span class="verdict-status" id="weekend-verdict-state">CAUTION · verify locally</span></p><p id="weekend-verdict-copy">Regional snow models and forecasts help identify promising areas. They do not confirm grooming, trail opening or access. Check the named operator before departure.</p><div class="verdict-grid"><article class="verdict-card"><strong>Observed snowfall</strong><p>Measured reports and modelled ground snow are separate signals.</p><a href="/michigan/snow-totals/">Explore snowfall evidence</a><small>Observation date and source remain attached to each signal.</small></article><article class="verdict-card"><strong>Weekend forecast</strong><p>Forecast conditions are not observed snow and do not establish a groomed surface.</p><a href="/michigan/">Explore regional forecast</a><small>Forecast values remain labelled as forecast.</small></article></div><p><strong>Grooming:</strong> No statewide Michigan machine feed is verified. Nordic Pulse remains link-only. Missing operator reports are unverified, never treated as open.</p>';
const map=document.querySelector("#map, #trail-map, .map-container, [id*=map]");
if(map){map.insertAdjacentElement("afterend",root);}else{const main=document.querySelector("main");if(main)main.prepend(root);}
const link=document.createElement("link");link.rel="stylesheet";link.href="/weekend-verdict.css";document.head.append(link);
})();