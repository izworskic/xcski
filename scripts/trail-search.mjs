// Publish the same place, source and next step in the HTML and search metadata.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const pages = json('dist/search-discovery.json').urls.map(u => new URL(u).pathname);
const origin = 'https://xcski.chrisizworski.com';
const person = 'https://chrisizworski.com/#person';
import {buildHubs} from './nordic-hubs.mjs';
import localEngine from '../xc-local.js';
const date = '2026-12-16';
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const graphPattern = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;
const file = path => 'dist'+path+'index.html';
const graph = html => JSON.parse(html.match(graphPattern)[1]);
const h1 = html => html.match(/<h1>([^<]+)<\/h1>/)[1].replaceAll('&amp;','&');
const areas = new Map();
for (const path of pages.filter(p => p.includes('/regions/'))) {
  const html = read(file(path));
  for (const item of graph(html).mainEntity.itemListElement) {
    assert(!areas.has(item.url), 'A profile needs an unambiguous parent region');
    areas.set(item.url, {region:h1(html), regionPath:path});
  }
}

const states = {MI:'Michigan',WI:'Wisconsin',MN:'Minnesota'};
const prefix = code => code === 'MI' ? '/' : '/'+states[code].toLowerCase()+'/';
const mi = JSON.parse(read(file('/')).match(/const TRAILS = (\[[\s\S]*?\]);\nconst COLORS/)[1]);
const sources = json('dist/grooming-sources.json').sources;
const trails = new Map();
for (const [code,state] of Object.entries(states)) {
  const data = code === 'MI' ? mi : json('state-blueprints/'+state.toLowerCase()+'/state-data.json').trails;
  for (const t of data) {
    const path = prefix(code)+'trails/'+t.id+'/';
    const region = areas.get(origin+path);
    assert(region && pages.includes(path), 'Missing trail or region '+path);
    trails.set(path,{...t,...region,code,state,path});
  }
}
assert.equal(trails.size,172);
const alias = { vasa:'Traverse City', wirth:'Theo Wirth', birkie:'Birkie', xchq:'XC Ski HQ', forbush:'Grayling' };
const choices = [...trails.values()].map(({id,name,town,code,state,path,region,skate,lit,rentals}) =>
  ({name,town,code,state,path,region,skate:!!skate,lit:!!lit,rentals:!!rentals,alias:alias[id] || ''}))
  .sort((a,b) => a.name.localeCompare(b.name,'en'));
writeFileSync('dist/trail-finder.js', read('trail-finder.js')+'\nmountTrailFinder('+JSON.stringify(choices)+');\n');
for (const asset of ['xc-local.js','trail-check.css','xc-coverage.png']) copyFileSync(asset,'dist/'+asset);

function finder(code) {
  const options = Object.entries(states).map(([key,value]) => `<option value="${key}"${code === key ? ' selected' : ''}>${value}</option>`);
  return `<section id="xc-find" class="xc-find" role="search" aria-label="Ski trails" hidden data-no-ads>
    <div class="xc-fields">
      <label>Find a trail or town<input type="search" placeholder="Trail, town or region" autocomplete="off"></label>
      <label>Where<select name="area" data-default="${code}"><option value="">All states</option>${options.join('')}</select></label>
      <label>Trail features<select name="feature"><option value="">Any</option><option value="skate">Skate skiing</option><option value="lit">Lighted</option><option value="rentals">Rentals</option></select></label>
      <button type="button" data-clear>Reset</button>
    </div>
    <output aria-live="polite"></output><ul></ul>
    <button data-more type="button" hidden>Show more trails</button>
  </section><script defer src="/trail-finder.js"></script>`;
}

// These are links, never evidence of the trail's current state.
const notes = {
  '/trails/abr/': ['ABR grooming report','Read the latest entry for the loops the crew worked on. Check the date and whether they set classic tracks or prepared a skate lane.','https://abrtrails.com/skiing/grooming-report/'],
  '/trails/hickory/': ['Hickory Hills Nordic page','Check the Nordic trails separately from the downhill runs. The city lists the lighted loop and how to get grooming updates.','https://www.traversecitymi.gov/government/city-departments/hickory-hills/nordic-skiing.html'],
  '/trails/vasa/': ['Vasa trail information','Pick your loop first. Check TART’s winter grooming updates for that section before setting out.','https://traversetrails.org/trails/vasa-pathway/'],
  '/trails/huronmeadows/': ['Huron Meadows ski information','Check Bucks Run and the connector from the parking lot separately. The approach can be bare even when the snowmaking loop has cover.'],
  '/trails/forbush/': ['Forbush grooming map','Check the time of the last pass on your loop. The snowmaking trails can have a different base from the woods.'],
  '/minnesota/trails/hyland/': ['Three Rivers trail conditions','Find Hyland Lake Park Reserve in the district report. Check the update time and which loops are open for classic or skate skiing.'],
  '/minnesota/trails/elmcreek/': ['Three Rivers trail conditions','Find Elm Creek in the district report. Check the snowmaking loop separately from the natural trails.'],
  '/minnesota/trails/wirth/': ['Wirth trail report and maps','Check the Loppet report for the trails you plan to ski. The snowmaking loop and natural trails can have different access and pass requirements.'],
  '/wisconsin/trails/lapham/': ['Lapham Peak ski information','Follow the DNR’s trail conditions link for the latest report. The lighted section extends beyond the snowmaking loop.'],
  '/wisconsin/trails/birkie/': ['Birkie trail conditions','Look for your starting trailhead and the section you plan to ski in the latest grooming report.']
};
function details(t) {
  const source = t.code === 'MI' ? sources[t.id] : null;
  const [action,hint,direct] = notes[t.path] || [];
  let url = direct || t.sourceUrl || source.url || source.officialUrl;
  if (url === 'https://www.michigan.gov/dnr/things-to-do/cross-country-skiing') url = dnr;
  assert.equal(new URL(url).protocol,'https:');
  const label = action || (source?.kind === 'live-grooming-platform' ? 'View the grooming map' :
    source?.sourceClass === 'operator-direct' ? 'Visit the operator' : 'Check trail information');
  const tip = hint || (t.snowmaking ? 'Check which loops have machine-made snow. The model estimates natural cover only.' :
    t.cat === 'backcountry' ? 'Check winter access and route details. Plan for a skier-made track unless a local report says otherwise.' :
    t.lit ? 'Confirm when the lights are on and which sections were groomed before planning an evening ski.' :
    t.skate ? 'Look for the last grooming date and check both the skate lane and the classic tracks.' :
    'Look for a dated trail update and confirm whether tracks are set on the loop you want.');
  return {url,label,tip,hint};
}
function check(t) {
  const {url,label,tip,hint} = details(t);
  const local = t.code === 'MI' ? `<a href="/#t-${t.id}">Show on map</a>` : '';
  return `<section class="xc-check" data-no-ads aria-label="Local trail check">
    <div><h2>${hint ? 'Before you ski' : 'Check access and trail conditions'}</h2><p>${esc(tip)}</p></div>
    <a class="xc-report ski-source-link" href="${esc(url)}">${esc(label)} <span aria-hidden="true"></span></a>
    <p data-spot="${esc(JSON.stringify({code:t.code,lat:t.lat,lon:t.lon}))}"></p>
    <div><a class="xc-report xc-drive" rel="noopener noreferrer" target="_blank" href="${esc(localEngine.directions(t))}">Google Maps directions</a><small>Confirm winter parking before you leave.</small></div>
    <nav class="xc-routes" aria-label="Plan this ski trip"><a href="${prefix(t.code)}#near-${t.code}-${t.id}">Find a nearby backup</a>${local}<a href="${t.regionPath}">${esc(t.region)} trails</a><a href="${prefix(t.code)}weekend/">Weekend forecast</a></nav>
  </section><script defer src="/xc-local.js"></script>`;
}
const dnr = 'https://www.michigan.gov/dnr/things-to-do/winter/cross-country-skiing';

const hubs = {
  '/': ['Michigan Cross-Country Ski Conditions & 61-Trail Map','Statewide Michigan cross-country ski conditions for 61 trail systems. Find nearby trails, station snowfall, snow depth, grooming links and directions.'],
  '/minnesota/': ['Minnesota Cross-Country Ski Conditions & Trail Map','Check Minnesota ski trails near you, from Hyland and Wirth to Duluth. See nearby snow depth, grooming links, snowmaking loops and pass information.'],
  '/wisconsin/': ['Wisconsin Cross-Country Ski Conditions & Trail Map','Find Wisconsin ski trails near Wausau, Madison or Birkie country. Check nearby snowfall, snow depth, trail passes, grooming reports and lighted loops.'],
  '/midwest/': ['Midwest Cross-Country Ski Conditions | MI, WI & MN','Find nearby cross-country ski trails along the Michigan, Wisconsin and Minnesota borders. Check station snow, grooming links and driving directions.']
};
const intents = {
  'twin-cities':'Twin Cities Cross-Country Ski Trails & Conditions',
  'ski-pass':'Great Minnesota Ski Pass Trails & Conditions',
  'state-parks':'Wisconsin State Park Cross-Country Ski Trails',
  'northwoods':'Wisconsin Northwoods Cross-Country Ski Conditions'
};
function searchCopy(path,html,code) {
  if (hubs[path]) return hubs[path];
  const t = trails.get(path);
  if (t) {
    const place = t.town+', '+code;
    const style = t.skate && t.classic !== false ? 'classic and skate skiing' : 'cross-country skiing';
    const title = [t.name+' XC Ski Conditions | '+place,t.name+' XC Ski Conditions | '+code,t.name+' Ski Conditions'].find(v => v.length <= 60);
    const detail = t.snowmaking ? 'Check snowmaking and local trail updates.' :
      t.lit ? 'Check lighting hours and trail updates.' : 'Check local trail information before you go.';
    const desc = [`Plan ${style} at ${t.name} in ${place}. Compare modeled snow and nearby trails. ${detail}`,
      `${t.name} near ${place}. Compare modeled snow, local trail information and nearby ski areas.`].find(v=>v.length<=158);
    return [title,desc];
  }
  const state = states[code] || 'Midwest';
  const slug = path.split('/').at(-2);
  if (slug === 'weekend') return [state+' Cross-Country Ski Forecast This Weekend',
    `Compare Saturday and Sunday snow forecasts for ${state} cross-country ski trails. Check the timing of a thaw or new snow, then confirm local grooming.`];
  if (slug === 'storm-watch') return [state+' Cross-Country Ski Snow Forecast | Storm Watch',
    `Where could fresh snow fall on ${state} ski trails? Compare forecast snowfall and timing, then check local access and grooming after the storm.`];
  const title = path.includes('/regions/') ? [h1(html)+' XC Ski Conditions | '+code,h1(html)+' Ski Trails'].find(v=>v.length<=60) :
    intents[slug] || state+(slug === 'snowmaking' ? ' Cross-Country Ski Trails With Snowmaking' : ' Lighted Cross-Country Ski Trails');
  const items = graph(html).mainEntity.itemListElement;
  const towns = [...new Set(items.map(item=>trails.get(new URL(item.url).pathname).town))].slice(0,2).join(' and ');
  const intro = items.length === 1 ? `Find the ski trails near ${towns}, ${state}.` : `Compare ${items.length} ${state} ski areas including ${towns}.`;
  return [title,intro+' See modeled snow, weekend forecasts and links to local trail information.'];
}

function metadata(html,path,title,description) {
  assert(title && title.length <= 60 && description && description.length <= 158, path+' '+title+' '+description);
  const schema = graph(html);
  const nodes = schema['@graph'] || [schema];
  const page = nodes.find(node => ['CollectionPage','WebPage'].includes(node['@type']));
  assert.equal(page.url,origin+path);
  Object.assign(page,{name:title,description,dateModified:(hubs[path]||trails.has(path))?'2026-12-17':date,author:{'@id':person},publisher:{'@id':person}});
  if (!nodes.some(n => n['@id']===person)) nodes.push({'@type':'Person','@id':person,name:'Chris Izworski',url:'https://chrisizworski.com/'});
  const data = schema['@graph'] ? schema : {'@context':'https://schema.org','@graph':nodes};
  if (!schema['@graph']) delete page['@context'];
  html = html.replace(graphPattern,()=>`<script type="application/ld+json">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>`)
    // The Michigan home page names its maker after the written title. Social and schema titles stay as written.
    .replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(path === '/' ? title+' | Chris Izworski' : title)+'</title>');
  for (const [key,value] of Object.entries({
    description,robots:'index,follow,max-image-preview:large',
    'og:title':title,'og:description':description,'og:image':origin+'/xc-coverage.png',
    'twitter:card':'summary_large_image','twitter:title':title,'twitter:description':description,'twitter:image':origin+'/xc-coverage.png',
    'og:image:alt':'Midwest ski coverage by state. Michigan 61, Wisconsin 51 and Minnesota 60 trail systems.'
  })) {
    const tag = `<meta ${key.startsWith('og:')?'property':'name'}="${key}" content="${esc(value)}">`;
    const pattern = new RegExp('<meta (?:name|property)="'+key+'"[^>]*>','g');
    html = html.replace(pattern,'').replace('</head>',()=>tag+'\n</head>');
  }
  return html.replace('</head>','<link rel="stylesheet" href="/trail-check.css"></head>');
}

for(const t of trails.values()){
  if(t.code==='MI'&&['forbush','huronmeadows'].includes(t.id))t.snowmaking=true;
}
const renderHub = buildHubs({states, trails:[...trails.values()], details, esc, prefix});
const titles = new Set();
for (const path of pages) {
  // The editor profile owns its metadata and has no trail inventory.
  if (path === '/chris-izworski/') continue;
  const code = path.startsWith('/wisconsin/') ? 'WI' : path.startsWith('/minnesota/') ? 'MN' : path.startsWith('/midwest/') ? '' : 'MI';
  let html = read(file(path));
  const [title,desc] = searchCopy(path,html,code);
  assert(!titles.has(title),'Duplicate title '+title);
  titles.add(title);
  html = metadata(html,path,title,desc);
  const trail = trails.get(path);
  if (trail) {
    html = html.replace(/(<section class="(?:state-)?trail-hero">[\s\S]*?<\/section>)/,m => m+check(trail))
      .replace('Live XC intelligence','Modeled snow and timing')
      .replace('>Groomed</span>','>Groomed routes</span>');
    assert(html.includes('class="xc-report '),path);
  } else if (hubs[path]) {
    html = renderHub(html,code || 'MW',finder(code));
    if (code === 'MI') html = html.replace(/<button class="map-btn" data-id="([a-z0-9-]+)"/g, (start,id) =>
      `<a href="/trails/${id}/" class="xc-profile">Trail details</a>`+start);
    assert(html.includes('id="xc-find"'),path);
  } else if (!/\/(storm-watch|weekend)\/$/.test(path)) {
    const items = graph(html)['@graph'][0].mainEntity.itemListElement;
    const first = items[0];
    const directory = `<nav class="xc-routes" aria-label="Trail planning"><a href="#local-trails">Browse ${items.length} ${items.length===1?'trail':'trails'}</a><a href="${prefix(code)}weekend/">Weekend forecast</a><a href="${prefix(code)}storm-watch/">Snow forecast</a></nav>`;
    html = html.replace(/(<section class="(?:region|state)-hero">[\s\S]*?)(<\/section>)/,(_,a,b)=>a+directory+b)
      .replace(/<section class="(state|region)-panel"[^>]*><h2>/, '<section id="local-trails" class="$1-panel"><h2>');
    assert(first && html.includes('id="local-trails"'),'Directory anchor missing '+path);
  }
  html = html.replace('XC forecast intelligence by Chris Izworski.', 'XC snow forecast.')
    .replace('Midwest XC by Chris Izworski.', 'Midwest XC.')
    .replace('XC conditions by Chris Izworski.', 'XC conditions.')
    .replace('Live weekend decision board','Weekend snow forecast')
    .replace('Live storm decision board','Snowfall outlook')
    .replace('Live XC intelligence','Modeled snow and timing');
  if (!html.includes('href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>')) {
    html = html.replace('</footer>','<div class="xc-credit">Built by <a href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a></div></footer>');
  }
  html = html.replaceAll('https://www.michigan.gov/dnr/things-to-do/cross-country-skiing',dnr);
  writeFileSync(file(path),html);
}
for (const xml of ['sitemap.xml','forecast-sitemap.xml','midwest/sitemap.xml',...['minnesota','wisconsin'].flatMap(s=>[s+'/sitemap.xml',s+'/intent-sitemap.xml'])]) {
  const path = 'dist/'+xml;
  const dated=read(path).replace(/<lastmod>[^<]+<\/lastmod>/g,'<lastmod>'+date+'</lastmod>');
  writeFileSync(path,dated.replace(/<loc>([^<]+)<\/loc>(\s*)<lastmod>[^<]+<\/lastmod>/g,(tag,link,gap)=>
    hubs[new URL(link).pathname] || trails.has(new URL(link).pathname) ? '<loc>'+link+'</loc>'+gap+'<lastmod>2026-12-17</lastmod>' : tag));
}
console.log('Built '+titles.size+' distinct ski search pages and '+trails.size+' trail checks.');
