import { readFileSync,writeFileSync,copyFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { print } from './ski-print.mjs';

// Reuse the existing, verified profile sources. Only the four hub pages load the atlas.
export function buildHubs({states,trails,details,esc,prefix}) {
  const data = trails.map(t=>{
    const {url,label}=details(t);
    return {id:t.id,code:t.code,name:t.name,town:t.town,path:t.path,url,label,area:t.regionPath.split('/').at(-2),
      pass:t.pass,lit:!!t.lit,skate:!!t.skate,snowmaking:!!t.snowmaking,rentals:!!t.rentals};
  }).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const all={MW:'Midwest',...states};
  const root=code=>code==='MW'?'/midwest/':prefix(code);
  const place=(code,id)=>data.find(t=>t.code===code&&t.id===id);

  const runtime=readFileSync('ski-atlas.js','utf8');
  writeFileSync('dist/ski-atlas.js',runtime+'\nstartSkiAtlas('+JSON.stringify(data)+');\n');
  copyFileSync('ski-atlas.css','dist/ski-atlas.css');
  const count=code=>data.filter(t=>t.code===code||code==='MW').length;
  const leads={
    MI:'Pick a pin or choose a trail to check grooming.',
    WI:'Choose a region, then check the trail pass and local report.',
    MN:'Check the metro trails or head north for a longer tour.',
    MW:'Compare the snow across Michigan, Wisconsin and Minnesota.'
  };
  function mast(code,title,finder){
    const tabs=Object.entries(all).map(([k,name])=>`<a href="${root(k)}"${code===k?' aria-current="page"':''}>${name}</a>`).join('');
    writeFileSync('dist/print-'+code+'.svg',print(code));
    return `<header class="atlas-head">
      <div class="atlas-line"><a class="atlas-sign" href="https://chrisizworski.com/"><svg viewBox="0 0 42 38" width="35" height="32" aria-hidden="true"><circle cx="27" cy="13" r="10" fill="#ffba60"/><path d="M1 34 14 3l14 31H1Zm19 0 10-17 11 17H20Z" fill="currentColor"/><path d="M9 18 14 7l6 13-5-4-3 4z" fill="#175750"/></svg>Chris Izworski</a>
      <nav aria-label="Ski hubs">${tabs}</nav></div>
      <div class="atlas-art"><div class="atlas-scenery" aria-hidden="true"></div><div class="atlas-banner">
        <p class="atlas-eyebrow">Nordic skiing <span></span> ${count(code)} trail systems</p>
        ${title}<p class="atlas-lead">${leads[code]}</p>
      </div></div>
      <nav class="atlas-tools" aria-label="Quick ${code==='MW'?'Midwest ':''}XC decisions" data-no-ads>
        <button type="button" hidden id="atlas-search" aria-expanded="false" aria-controls="xc-find"><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2.4"><circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/></svg>Find a trail</button>
        <a href="#compare" hidden data-pair-jump>Compare</a>
        <a href="${root(code)}weekend/">Weekend</a>
        <a href="${root(code)}storm-watch/">Storms</a>
        <a class="atlas-all" href="${code==='MI'?'#grayling':code==='MW'?'#midwest-state-summary':'#atlas-directory'}">${code==='MW'?'Destinations':'All '+count(code)+' trails'} ↓</a>
      </nav>
      <div id="atlas-drawer" hidden>${finder}</div>
    </header>`;
  }

  function comparison(code){
    const defaults={MI:['MI-forbush','MI-vasa'],MN:['MN-hyland','MN-wirth'],WI:['WI-ninemile','WI-iola'],MW:['MI-abr','WI-birkie']};
    return `<section class="atlas-pair" id="compare" hidden data-default="${defaults[code].join(',')}" data-no-ads>
      <div class="atlas-pair-title"><h2>Compare two trails</h2><a id="pair-link" href="#compare">Bookmark link</a></div>
      <p>Choose two trails, then save the link to check them again before the drive.</p>
      <div class="pair-grid">${['First','Second'].map((x,i)=>`<div><label>${x} trail<select id="pair-${i}"></select></label><div class="pair-read" aria-live="polite"></div></div>`).join('')}</div>
      <p class="atlas-note">Modeled natural snow can differ from the groomed base. Check each operator’s latest report for open loops.</p>
    </section>`;
  }
  function michigan(html) {
    const selector=html.match(/<label for="xc-trail">.*?<\/label>/)[0];
    html=html.replace(selector,'').replace('<div class="xc-weekend-heading">',`<div class="atlas-mi-control">${selector}</div><div class="xc-weekend-heading">`)
      .replace(/<p class="ski-board-intro">[^<]*<\/p>/,'<p class="ski-board-intro">Start with natural snow and temperature. Check the report for your loop before you go.</p>')
      .replace('Michigan weekend decision','Your trail check')
      .replace('Choose a trail. Verify the evidence.','Before you drive')
      .replace('Select any of the 61 mapped trailheads.','Pick a trail above to open its local source.')
      .replace('I confirmed this is the operator current report','I confirmed this is the operator’s current report')
      .replace('class="xc-map-decision"','class="xc-map-decision" data-no-ads')
      .replace('<div class="bar">','<div class="bar" data-no-ads>')
      .replace('Volunteer groomed</button>','Volunteer</button>').replace('Skate groomed','Skate').replace('Night skiing</button>','Lighted</button>')
      .replace('<section class="ski-board-shell"',comparison('MI')+'<section class="ski-board-shell"')
      .replace('<div class="wrap"><p class="legend">',`<div id="region-status" class="atlas-reading"><i class="dot" aria-hidden="true"></i><span id="status-text">Choose a trail to check its source.</span><a href="https://chrisizworski.com/michigan-cross-country-skiing/">Michigan guide →</a></div><div class="wrap"><p class="legend">`)
      .replace('const map = L.map("map"', 'window.XC_TRAILS = TRAILS;\nif (window.L) {\nconst map = L.map("map"')
      .replace('window.XC_MARKERS = markers;',`window.XC_MARKERS = markers;
      map.fitBounds(TRAILS.map(t=>[t.lat,t.lon]),{padding:[20,20],maxZoom:7,animate:false});
      } else {
        document.getElementById("map").hidden=true;
        document.querySelector(".bar").hidden=true;
        document.getElementById("xc-map-fallback").textContent="Use the trail selector or the full directory while the map is unavailable.";
      }`)
      .replace(/document\.querySelectorAll\("\.map-btn"\)\.forEach[\s\S]*?\/\/ Filters/,'// Filters')
      .replace('href="#t-\'+t.id+\'">Details below','href="#xc-weekend-planner">Check grooming')
      .replace('const markerElement = m.getElement();', 'const markerElement = m.getElement(); if (markerElement) { markerElement.setAttribute("role","button"); markerElement.setAttribute("aria-label",t.name); }')
      .replace('Status is not machine-ingested for Michigan. Check the named source yourself.', 'Check the grooming date and look for your loop.')
      .replace('Open trail profile and source links ↗','Trail details and sources →')
      .replace('Operator / land-manager status','Grooming and access')
      .replace('This is a planning check based on your own source review, not a safety rating or an automated opening report.', 'Your check applies only to the trail and visit you choose.')
      .replace('Modeled snow: loading','Check local conditions')
      .replace('<div class="xc-check-fields">','<a id="atlas-vs" hidden>Compare this trail →</a><div class="xc-check-fields">')
      .replace('Loading snow intelligence…','Looking up the snow…')
      .replace('<div class="xc-map-column">','<div class="xc-map-column"><div class="atlas-map-caption"><h2>Michigan trail map</h2><a href="#xc-weekend-planner">Choose from list ↓</a></div>');
    return html;
  }

  function explorer(code) {
    const mn=code==='MN',state=states[code],first=place(code,mn?'hyland':'ninemile');
    const areas=JSON.parse(readFileSync('state-blueprints/'+state.toLowerCase()+'/state-data.json','utf8')).regions;
    const picks=mn?[['hyland','Hyland'],['wirth','Wirth'],['battlecreek','Battle Creek'],['elmcreek','Elm Creek']]:
      [['central','Central'],['northwest-birkie','Birkie'],['northwoods','Northwoods'],['southeast-kettle','Kettle']];
    const shortcuts=picks.map(([id,label],i)=>`<button type="button" data-place="${id}" aria-pressed="${i===0}">${label}</button>`).join('');
    const menu=areas.map(a=>`<option value="${a.id}"${a.id===first.area?' selected':''}>${esc(a.name)}</option>`).join('');
    const examples=picks.map(([id,label])=>`<a href="${mn?place(code,id).path:root(code)+'regions/'+id+'/'}">${label}</a>`).join(' · ');
    return `<section class="atlas-explore" data-no-ads aria-label="${state} trail explorer">
      <div class="atlas-local">
        <div class="atlas-caption"><h2>${mn?'Twin Cities trail checks':'Where in Wisconsin?'}</h2><a href="#atlas-directory">All ${count(code)} ↓</a></div>
        <div class="atlas-chips" hidden>${shortcuts}</div>
        <noscript><p>${examples}</p></noscript>
        <div class="atlas-selects" hidden>
          <label>Region<select id="atlas-area"><option value="">Statewide</option>${menu}</select></label>
          <label>Trail<select id="atlas-trail"></select></label>
        </div>
        <article class="atlas-picked" aria-live="polite">
          <p class="atlas-eyebrow" id="atlas-town">${esc(first.town)}, ${code}</p>
          <h3 id="atlas-name">${esc(first.name)}</h3>
          <p id="atlas-access">${esc(first.pass?.replace(/^./,s=>s.toUpperCase())||'Check local access requirements')}</p>
          <div class="atlas-actions"><a class="atlas-primary ski-source-link" id="atlas-source" href="${esc(first.url)}">${esc(first.label)} →</a>
          <a id="atlas-profile" href="${first.path}">Trail details →</a></div>
          <div id="atlas-snow" class="atlas-note"></div>
          <div class="atlas-follow"><a id="atlas-vs" hidden>Compare this trail →</a><a id="atlas-near" hidden></a></div>
        </article>
      </div>
      <div class="atlas-mapped"><div id="state-xc-map" class="state-map" role="region" aria-label="Map of ${state} cross country ski trail systems"></div>
        <div class="atlas-mapfoot"><span id="map-note" role="status">Approximate locations. Confirm the trailhead before driving.</span><button type="button" id="atlas-extent" hidden>Full state</button></div>
      </div>
    </section>`;
  }

  function stateHub(html,code) {
    const mn=code==='MN',state=states[code];
    const identity=mn?['Which pass covers the trail?','Check the pass at the exact park you’re visiting. Hyland and Elm Creek belong to Three Rivers. The Great Minnesota Ski Pass covers a different network.','ski-pass','Browse state pass trails']:
      ['Park trails or Birkie country?','For state parks, check the ski pass and vehicle entry separately. Around Cable and Hayward, check which section of the Birkie was groomed. Travel Wisconsin also carries local reports.','state-parks','Explore state parks'];
    return html.replace(/<section class="state-panel state-map-shell">[\s\S]*?<\/section>/,'')
      .replace('<main class="state-wrap">',`<main class="state-wrap">${explorer(code)}${comparison(code)}`)
      .replace(/<section class="state-identity">[\s\S]*?<\/section>/,`<section class="state-identity"><div><h2>${identity[0]}</h2><p>${identity[1]}</p><a href="${root(code)+identity[2]}/">${identity[3]} →</a></div><details><summary>About the trail list</summary><p>Our ${count(code)} launch systems cover nine regions. Listings describe facilities. Use a dated local report to check what’s available today.</p></details></section>`)
      .replace('Where should I ski today, and when?','Snow and timing across '+state)
      .replace('Loading '+state+' snow, surface and timing intelligence…','Check a local trail above while the forecast loads.')
      .replace('Purpose-built views for high-intent ski decisions, separate from the geographic regional boards.','Find a place to ski by the kind of outing you have in mind.')
      .replace('id="state-regions"','').replace('<h2>'+state+' regions</h2>','<h2 id="state-regions">'+state+' regions</h2>')
      .replace('<h2>Major '+state+' Nordic systems</h2>',`<h2 id="atlas-directory">All ${count(code)} ${state} trail systems</h2>`);
  }
  function midwest(html) {
    const gateway=html.match(/<section id="midwest-state-summary"[\s\S]*?<\/section>/)[0];
    const rows=Object.entries(states).map(([k,name])=>{
      const links=gateway.match(new RegExp('<article class="midwest-state-card state-'+name.toLowerCase()+'"[\\s\\S]*?</article>'))[0].match(/<a href="[^"]+">[^<]+<\/a>/g);
      return `<article class="atlas-state" data-code="${k}"><a class="atlas-destination" href="${root(k)}"><strong>${name} →</strong><small>${count(k)} trail systems</small></a>
      <div data-state-pulse="${name.toLowerCase()}"><a href="${root(k)}trails/${{MI:'abr',MN:'hyland',WI:'lapham'}[k]}/">${{MI:'ABR trail guide',MN:'Hyland trail guide',WI:'Lapham Peak trail guide'}[k]} →</a></div><details class="atlas-destinations"><summary>${name} regions</summary><div class="atlas-places">${links.join('')}</div></details></article>`;
    }).join('');
    return html.replace(gateway,`<section id="midwest-state-summary" data-no-ads>
      <div class="atlas-caption"><h2>Where’s the snow?</h2><a href="/midwest/weekend/">Weekend forecast →</a></div>
      <div class="atlas-chips" hidden>${['New snow','Snow depth','Weekend'].map((label,i)=>`<button type="button" data-period="${i}" aria-pressed="${i===0}">${label}</button>`).join('')}</div>
      <p id="atlas-period">Search 172 cross-country ski areas for a local report, or compare the weekend snow forecast across all three states.</p>
      <div class="atlas-states" aria-live="polite">${rows}</div>
      <p class="atlas-note">Modeled snow and future windows are screening tools. Check grooming and access at the trail before you drive.</p>
    </section>${comparison('MW')}`)
      .replace(/<section class="midwest-why">[\s\S]*?<\/section>/,'')
      .replace('Different skier, different decision','Plan a ski trip').replace('What are you trying to decide?','Pick the trip you have in mind')
      .replace('When does comparing states actually matter?','What changed since yesterday?')
      .replace('Cross-state radar','Snow and weather').replace('Loading statewide weather and official-provider signals…','Updates appear here when available.');
  }
  return function render(html,code,finder) {
    const title=html.match(/<h1>.*?<\/h1>/)[0];
    const header=mast(code,title,finder);
    html=html.replace('<body',`<body data-atlas="${code}"`)
      .replace('</head>',`<link rel="stylesheet" href="/ski-atlas.css"><noscript><style>body[data-atlas] :is(.bar,#map,.atlas-mapped,.atlas-mi-control,.xc-weekend-controls,.state-board-head,.state-filters,#state-live-board,#ski-board-list,.ski-board-filters,.ski-board-state,.ski-board-freshness,.ski-board-filter-label,.midwest-radar-panel){display:none}body[data-atlas] .atlas-explore{display:block}body[data-atlas] .atlas-all{display:inline-flex}</style></noscript></head>`)
      .replace('</body>','<script defer src="/ski-atlas.js"></script></body>')
      .replace(/<header class="(?:hero|state-top|midwest-top)">[\s\S]*?<\/header>/,()=>header)
      .replace(/<section class="(?:midwest|state)-hero">[\s\S]*?<\/section>/,'')
      .replace(/<nav class="xc-quicknav"[\s\S]*?<\/nav>/,'');
    html=code==='MI'?michigan(html):code==='MW'?midwest(html):stateHub(html,code);
    assert(html.includes('id="compare"')&&html.includes('id="xc-find"')&&html.includes(title),'Incomplete hub '+code);
    return html;
  };
}
