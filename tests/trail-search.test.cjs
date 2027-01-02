const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const read = path => fs.readFileSync('dist/'+path,'utf8');
const {urls} = JSON.parse(read('search-discovery.json'));

test('every destination has a self canonical, consistent metadata and a local next step', () => {
  const titles = new Set();
  const person = 'https://chrisizworski.com/#person';
  let checks = 0;
  for (const url of urls) {
    const path = new URL(url).pathname;
    const html = read(path.slice(1)+'index.html');
    assert(html.includes(`<link rel="canonical" href="${url}">`));
    // The Michigan home page names its maker after the written title (owner decision, 2026-12-30).
    // The written title is still what the schema, the social titles and the 60 character limit are checked against.
    const published = html.match(/<title>([^<]+)<\/title>/)[1];
    const byline = ' | Chris Izworski';
    if (path === '/') assert(published.endsWith(byline), 'the home page title names its maker');
    const title = path === '/' ? published.slice(0,-byline.length) : published;
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    assert(graph.some(node => node['@id']===person && node['@type']==='Person'));
    const page = graph.find(node=>node.url===url && (path === '/chris-izworski/' ? node['@type'] === 'ProfilePage' : /^(WebPage|CollectionPage)$/.test(node['@type'])));
    assert.equal(page.author['@id'],person);
    assert.equal(page.publisher['@id'],person);
    assert.equal(page.name,title.replaceAll('&amp;','&').replaceAll('&quot;','"'));
    assert(page.name.length <= 60 && page.description.length <= 158);
    assert(html.includes('max-image-preview:large'));
    for (const key of ['og:title','twitter:title']) assert(html.includes(`"${key}" content="${title}"`));
    assert.equal((html.match(/<meta name="description"/g)||[]).length,1);
    assert(html.includes('href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>'));
    titles.add(title);
    for (const [,href] of html.matchAll(/<a [^>]*?href="(\/[^"]*)"/g)) {
      assert(urls.includes(new URL(href,url).href.split('#')[0]),href);
    }
    if (path.includes('/trails/')) {
      checks++;
      const button = html.indexOf('class="xc-report ski-source-link" href="https://');
      assert(button > 0 && button < html.indexOf('Modeled snow and timing'),path);
      assert(html.includes('class="xc-routes"') && html.includes('weekend/">Weekend forecast'));
      if (path.startsWith('/trails/')) assert(html.includes('href="/#t-'+path.split('/')[2]+'"'));
    }
    if (path.includes('/regions/')) {
      assert.match(html,/id="local-trails" class="(?:state|region)-panel"><h2>\d+/);
    }
  }
  assert.equal(checks,172);
  assert.equal(titles.size,223);
  assert(read('trails/abr/index.html').includes('https://abrtrails.com/skiing/grooming-report/'));
  assert(read('minnesota/trails/hyland/index.html').includes('Three Rivers trail conditions'));
  assert(read('wisconsin/trails/lapham/index.html').includes('Lapham Peak ski information'));
});

test('finder maps exact catalog paths and never transmits a search',()=>{
  const js = read('trail-finder.js');
  const entries = JSON.parse(js.match(/\nmountTrailFinder\((\[.*\])\);/)[1]);
  assert.equal(new Set(entries.map(t=>t.path)).size,172);
  for (const t of entries) assert(urls.includes('https://xcski.chrisizworski.com'+t.path));
  assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|gtag\(|innerHTML|localStorage|geolocation/);
  for (const base of ['','minnesota/','wisconsin/','midwest/']) assert(read(base+'index.html').includes('id="xc-find"'));
  assert.doesNotMatch(read('index.html'),/api\.open-meteo\.com\/v1\/forecast/);
  assert.equal((read('index.html').match(/class="xc-profile"/g)||[]).length,61);
});

test('cache age uses model generation time and the provider freshness contract',()=>{
  const context={window:{}};
  vm.runInNewContext(read('xc-model-client.js'),context);
  const {stamp}=context.window.XC_MODEL;
  const now=Date.parse('2026-12-13T19:00:00Z');
  const example={generatedAt:'2026-12-13T18:50:00Z',cache:{freshSeconds:600},state:'michigan'};
  assert.match(stamp(example,now),/Model snapshot.*1:50/);
  assert.match(stamp({...example,state:'minnesota'},now+1),/Older model.*12:50/);
  for (const change of [{cache:{}},{generatedAt:null},{generatedAt:'bad'},{generatedAt:'2026-12-14T10:00:00Z'}]) {
    assert.match(stamp({...example,...change},now),/unverified/);
  }
});

test('only the four Nordic hubs use the new map and pair UI, and each sitemap matches the actual revision',()=>{
  const js=read('ski-atlas.js');
  const catalog=JSON.parse(js.match(/\nstartSkiAtlas\((\[.*\])\);/)[1]);
  assert.equal(catalog.length,172);
  assert.equal(new Set(catalog.map(t=>t.code+'-'+t.id)).size,172);
  for(const t of catalog){
    assert(urls.includes('https://xcski.chrisizworski.com'+t.path));
    assert.equal(new URL(t.url).protocol,'https:');
    assert(read(t.path.slice(1)+'index.html').includes(t.url.replaceAll('&','&amp;')));
    if(t.code!=='MI')assert(urls.includes('https://xcski.chrisizworski.com/'+t.path.split('/')[1]+'/regions/'+t.area+'/'));
  }
  const pages=new Set(['','wisconsin/','minnesota/','midwest/']);
  for(const url of urls){
    const path=new URL(url).pathname.slice(1);
    const html=read(path+'index.html');
    assert.equal(html.includes('src="/ski-atlas.js"'),pages.has(path));
    if(!pages.has(path))continue;
    assert.equal((html.match(/<h1>/g)||[]).length,1);
    assert.equal((html.match(/id="xc-find"/g)||[]).length,1);
    assert.equal((html.match(/id="compare"/g)||[]).length,1);
    assert.match(html,/"dateModified":"2026-12-17"/);
    assert(read(path+'sitemap.xml').includes('<loc>'+url+'</loc><lastmod>2026-12-17</lastmod>'));
  }
  assert.doesNotMatch(js,/localStorage|sessionStorage|gtag\(|geolocation|document\.cookie/);
});
