'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');

const states={
  michigan:['forbush','vasa','abr','hickory'],
  minnesota:['hyland','wirth','battlecreek','elmcreek'],
  wisconsin:['ninemile','iola','birkie','lapham']
};
// Synthetic values only. Exercise the exact shipped clients without analytics, ads or an upstream weather request.
function payload(state,stale){
  const date=Date.now()-(stale?1200000:30000);
  return {state,generatedAt:new Date(date).toISOString(),cache:{freshSeconds:600},rows:states[state].map((id,i)=>({
    id,delta:3,current:{depth:6+i,snow24:i,snow72:2+i,snowTomorrow:1,temp:27,maxToday:29,minToday:16,snowScore:63,
      surface:{label:'Fixture surface',detail:'Synthetic'},bestWindow:{label:'Morning',score:65,detail:'Synthetic'}},
    storm:{signal:'none'},weekend:{available:true,betterDay:'Saturday',summary:'Synthetic weekend.',
      saturday:{dailySnow:1,maxToday:29,snowScore:65},sunday:{dailySnow:1.5,maxToday:33,snowScore:51}}
  }))};
}
module.exports=async function atlas(browser,baseURL,outDir,local=false){
  const runs=[];
  const routes=[['mi','',61],['wi','wisconsin/',51],['mn','minnesota/',60],['mw','midwest/',0]];
  const ctx=await browser.newContext({reducedMotion:'reduce',viewport:{width:390,height:844}});
  const errors=[];
  const page=await ctx.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  let stale=false,fail=false;
  const origin=new URL(baseURL).origin;
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===origin){
      const state=u.searchParams.get('state');
      if(u.pathname==='/api/xc-model'){
        if(fail&&state==='minnesota')return route.abort();
        return route.fulfill({json:payload(state,stale)});
      }
      if(u.pathname==='/api/xc-snow'){
        assert.equal(u.search,'?state='+state);
        if(fail)return route.abort();
        const locations={MI:[[44.66,-84.71],[46.45,-90.17]],WI:[[44.96,-89.63]],MN:[[44.98,-93.27]]};
        return route.fulfill({json:{state,dates:[new Intl.DateTimeFormat('sv-SE',{timeZone:state==='MI'?'America/Detroit':'America/Chicago'}).format(new Date())],
          rows:locations[state].map(([lat,lon])=>({name:'Fixture station',lat,lon,days:[[9,2.5]]}))}});
      }
      if(u.pathname==='/api/xc-live')return route.fulfill({json:{providers:[],records:[]}});
      if(fail&&u.pathname.startsWith('/print-'))return route.abort();
      if(local&&req.isNavigationRequest()){
        const r=await route.fetch();
        return route.fulfill({response:r,body:(await r.text()).replace(/ integrity="[^"]+"/g,'')});
      }
      return route.continue();
    }
    if(u.hostname==='unpkg.com'&&u.pathname.includes('leaflet')){
      if(local&&/leaflet\.(js|css)$/.test(u.pathname))return route.fulfill({path:'/usr/share/javascript/leaflet/'+path.basename(u.pathname),headers:{'Access-Control-Allow-Origin':'*'}});
      return route.continue();
    }
    if(!local&&!fail&&u.hostname==='tile.openstreetmap.org')return route.continue();
    return route.abort();
  });
  const shot=name=>page.screenshot({path:path.join(outDir,name+'.png'),animations:'disabled'});
  const loc=s=>page.locator(s);
  for(const [tag,dir,pins] of routes){
    await page.goto(baseURL+dir);
    await loc('#compare').waitFor();
    if(pins&&!local)await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile')].some(t=>t.naturalWidth>0),null,{timeout:22000});
    if(tag==='mw')await loc('[data-period="1"]').waitFor();
    for(const width of [360,390,768,1440]){
      await page.setViewportSize({width,height:width<600?844:1000});
      await page.waitForTimeout(225);
      const result=await page.evaluate(()=>({
        overflow:document.documentElement.scrollWidth-innerWidth,
        pins:document.querySelectorAll('.leaflet-marker-icon').length,
        actions:[...document.querySelectorAll('.atlas-chips button,.atlas-tools a,.atlas-tools button,.atlas-actions a')].filter(e=>e.offsetWidth).map(e=>Math.round(e.getBoundingClientRect().height)),
        firstAction:document.querySelector('#atlas-search').getBoundingClientRect().bottom,
        plate:performance.getEntriesByType('resource').some(r=>r.name.includes('/print-')&&r.decodedBodySize>0)
      }));
      assert.equal(result.pins,pins,tag+' pin count');
      assert.equal(result.overflow,0,tag+' overflow at '+width);
      assert.ok(Math.min(...result.actions)>=44,tag+' touch height at '+width);
      assert.ok(result.firstAction<520&&result.plate,tag+' first screen');
      runs.push({tag,width,...result});
      await shot(tag+'-'+width);
    }
    await page.setViewportSize({width:390,height:844});
    await page.addScriptTag({content:require('axe-core').source});
    const findings=await page.evaluate(async()=>{
      const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
      return r.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary]);
    });
    assert.deepEqual(findings,[],tag+' accessibility '+JSON.stringify(findings).slice(0,760));
    assert.equal(await loc('#pair-0').inputValue(),'');
    assert.equal(await loc('#pair-1').inputValue(),'');
    const town={mi:'Grayling',wi:'Wausau',mn:'Minneapolis',mw:'Ironwood'}[tag];
    await loc('#ski-start').fill(town);
    await loc('#ski-start').press('Enter');
    await loc('.ski-choice').first().waitFor();
    assert.match(await loc('.ski-choice').first().innerText(),/Fixture station/);
    assert.deepEqual(await loc('.ski-choice').first().locator('.ski-snow b').allTextContents(),['2.5 in','9.0 in']);
    assert((await loc('.ski-choice').count())<=4);
    if(tag==='mw')assert.match(await loc('#ski-list').innerText(),/WI/i);
    assert.equal(await loc('#ski-title').evaluate(e=>e===document.activeElement),true);
    const href=new URL(await loc('.ski-choice .ski-drive').first().getAttribute('href'));
    assert.equal(href.hostname,'www.google.com');
    assert.equal(href.searchParams.get('origin'),null);
    assert(!page.url().includes(town));
    const extra=await page.evaluate(async()=> (await axe.run(document.getElementById('local-ski'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
    assert.deepEqual(extra,[],tag+' picker '+JSON.stringify(extra).slice(0,620));
    for(const width of [360,390,768,1440]){
      await page.setViewportSize({width,height:width<600?844:1000});
      await loc('#ski-content').evaluate(el=>el.scrollIntoView({block:'start'}));
      await page.waitForTimeout(100);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
      assert(await loc('.ski-choice a,.ski-choice button').evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44)));
      await shot(tag+'-local-'+width);
    }
    await page.setViewportSize({width:390,height:844});
    await loc('#ski-radius').selectOption('15');
    await loc('.ski-choice').first().waitFor();
    assert(!/\b(?:[2-9]\d|1[6-9]) MI ·/.test(await loc('#ski-list').innerText()));
    if(tag!=='mw'){
      const first=new URL(await loc('.ski-choice').first().locator('a[href^="/"]').getAttribute('href'),baseURL).pathname.split('/').at(-2);
      await loc('.ski-choice').first().getByRole('button',{name:'Show on map'}).click();
      assert.equal(await loc(tag==='mi'?'#xc-trail':'#atlas-trail').inputValue(),first);
    }
    await loc('#ski-close').click();
    if(tag==='mi'){
      await loc('#ski-start').fill('Bay City');
      await loc('.ski-submit').click();
      assert.match(await loc('#ski-progress').textContent(),/No matching trails/);
      await loc('#ski-radius').selectOption('50');
      await loc('.ski-choice').first().waitFor();
      assert.equal(await loc('.ski-choice').count(),2);
      assert.match(await loc('#ski-list').textContent(),/Midland City Forest/);
      assert.match(await loc('#ski-list').textContent(),/Pine Haven/);
      assert.equal(await loc('#ski-list .ski-drive').count(),2);
      await loc('#ski-close').click();
    }
    if(tag==='mw'){
      const value=loc('[data-state-pulse="michigan"] b');
      for(const [i,num] of [[0,'1.5'],[1,'7.5'],[2,'2.5'],[0,'1.5']]){
        await loc('[data-period="'+i+'"]').click();
        assert.equal(await value.textContent(),num+' in');
      }
    }else if(tag==='mi'){
      for(const id of ['forbush','vasa','forbush']){
        await loc('#xc-trail').selectOption(id);
        assert.match(await loc('#xc-trail-profile').getAttribute('href'),new RegExp(id));
        assert.equal(await loc('#xc-report').inputValue(),'unknown');
        await loc('#xc-report').selectOption('open');
      }
      await loc('#xc-trail').selectOption('');
      assert.equal(await loc('#xc-report').inputValue(),'unknown');
    }else{
      const steps=tag==='wi'?[['central','ninemile'],['northwest-birkie','birkie'],['central','ninemile']]:
        [['hyland','hyland'],['wirth','wirth'],['hyland','hyland']];
      for(const [place,id] of steps){
        await loc('[data-place="'+place+'"]').click();
        assert.equal(await loc('#atlas-trail').inputValue(),id);
        assert.equal(await loc('.chosen-pin').getAttribute('data-trail-id'),id);
        assert.equal(await loc('#atlas-profile').getAttribute('href'),'/'+dir+'trails/'+id+'/');
      }
      const other=tag==='wi'?'lapham':'wirth';
      await loc('[data-trail-id="'+other+'"]').evaluate(el=>el.click());
      assert.equal(await loc('#atlas-trail').inputValue(),other);
      await loc('#atlas-extent').click();
      assert.equal(await loc('#atlas-trail option').count(),pins);
    }
    if(tag==='mi'){
      await ctx.grantPermissions(['geolocation'],{origin});
      await ctx.setGeolocation({latitude:43.59,longitude:-83.89});
      await loc('#ski-gps').click();
      await loc('.ski-choice').first().waitFor();
      assert.match(await loc('#ski-title').textContent(),/your location/);
      assert.match(await loc('#ski-list').textContent(),/Midland City Forest/);
      assert(!page.url().includes('43.59'));
      await loc('#ski-close').click();
      await ctx.clearPermissions();
    }
    await loc('#atlas-search').click();
    const input=loc('#xc-find input');
    assert(await input.evaluate(e=>e===document.activeElement));
    await input.fill('ZZZZ');
    assert.match(await loc('#xc-find output').textContent(),/No match/);
    await loc('#xc-find [name=area]').selectOption('MN');
    await input.fill('Bloomington');
    await input.press('Enter');
    assert.equal(await loc('#xc-find a:focus').getAttribute('href'),'/minnesota/trails/hyland/');
    await page.keyboard.press('Escape');
    const compare=loc('button[data-pair-jump]');
    await compare.click();
    const atPair=()=>loc('#compare h2').evaluate(el=>el===document.activeElement &&
      el.getBoundingClientRect().top>=0 && el.getBoundingClientRect().bottom<innerHeight/2);
    assert(await atPair(),tag+' compare focuses the visible pair');
    await compare.focus();
    await compare.press('Enter');
    assert(await atPair(),tag+' keyboard returns to the same comparison');
    await loc('#pair-0').selectOption('MN-hyland');
    await loc('#pair-1').selectOption('WI-lapham');
    await page.waitForFunction(()=>location.hash==='#MN-hyland,WI-lapham');
    await loc('#compare').scrollIntoViewIfNeeded();
    assert(await loc('#compare').evaluate(el=>parseFloat(getComputedStyle(el).paddingInlineStart)>=12 && el.scrollWidth<=el.clientWidth));
    await shot(tag+'-pair');
    await page.reload();
    assert.equal(await loc('#pair-0').inputValue(),'MN-hyland');
    assert.equal(await loc('#pair-1').inputValue(),'WI-lapham');
    assert.equal(await loc('.pair-read .ski-source-link').first().getAttribute('href'),'https://www.threeriversparks.org/page/trail-conditions-cross-country-skiing');
    if(tag!=='mw'){
      const [field,id,first]=tag==='mi'?['#xc-trail','vasa','MI-vasa']:
        tag==='wi'?['#atlas-trail','lapham','WI-lapham']:['#atlas-trail','wirth','MN-wirth'];
      if(tag==='wi')await loc('#atlas-extent').click();
      await loc(field).selectOption(id);
      await loc('button#atlas-vs').click();
      assert(await atPair(),tag+' chosen trail focuses comparison');
      assert.equal(await loc('#pair-0').inputValue(),first);
      assert.equal(await loc('#pair-1').inputValue(),'MN-hyland');
      assert.equal(new URL(page.url()).hash,'#'+first+',MN-hyland');
    }
  }
  // Replay a thin-cover morning in Grayling. The operator still decides.
  const dry=await ctx.newPage();
  await dry.route('**/api/xc-model?state=michigan',route=>{
    const rows=['hanson','forbush','hartwick'].map(id=>({id,current:{...payload('michigan').rows[0].current,depth:0,snow24:0,snow72:0,snowScore:0}}));
    return route.fulfill({json:{...payload('michigan'),rows}});
  });
  await dry.route('**/api/xc-snow?state=MI',route=>route.fulfill({json:{
    state:'MI',dates:[new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(new Date())],
    rows:[{lat:44.66,lon:-84.71,name:'Fixture station',days:[[0,0]]}]
  }}));
  await dry.goto(baseURL);
  await dry.fill('#ski-start','Grayling');
  await dry.click('.ski-submit');
  await dry.locator('.ski-choice').first().waitFor({timeout:6000});
  const first=await dry.locator('.ski-choice').first().innerText();
  assert.match(first,/Forbush Corner Nordic/);
  assert.match(first,/Check whether the crew/);
  assert.doesNotMatch(first,/in in /);
  assert.equal(await dry.locator('#xc-verdict').getAttribute('data-state'),'caution');
  await dry.screenshot({path:path.join(outDir,'mi-thin.png')});
  await dry.close();
  stale=fail=true;
  for(const [tag,dir] of routes){
    await page.goto(baseURL+dir);
    await loc('#compare').waitFor();
    await page.waitForTimeout(250);
    assert.equal(await loc('#compare .atlas-metrics').count(),0);
    if(tag!=='mn')assert.match(await loc('#compare').innerText(),/Older model/);
    if(tag==='wi'||tag==='mn'){
      assert.ok(await loc('#atlas-source').isVisible());
      await loc('#atlas-extent').click();
      assert.match(await loc('#map-note').innerText(),/missing|unavailable/i);
    }
    if(tag==='mw')assert.equal(await loc('[data-state-pulse] b').count(),0);
    await shot(tag+'-failure');
    await loc('#ski-start').fill({mi:'Grayling',wi:'Wausau',mn:'Duluth',mw:'Ironwood'}[tag]);
    await loc('.ski-submit').click();
    await loc('.ski-choice').first().waitFor();
    assert.equal(await loc('#ski-list .ski-snow').count(),0);
    assert.match(await loc('#ski-progress').textContent(),/Snow unavailable/);
    assert(await loc('.ski-drive').first().isVisible());
  }
  // If tiles fail late, the warning above the focused native selector must not shift it.
  await page.setViewportSize({width:768,height:960});
  let rejectTiles;
  const pendingTiles=new Promise(resolve=>{rejectTiles=resolve});
  // A pending tile holds the load event. Never wait on that event or font readiness here.
  const failSafe=setTimeout(rejectTiles,6000);
  await page.route('https://tile.openstreetmap.org/**',async r=>{
    await pendingTiles;
    return r.abort();
  });
  await page.goto(baseURL,{waitUntil:'domcontentloaded'});
  const choice=loc('#xc-trail');
  await choice.focus();
  await choice.evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.waitForFunction(()=>document.activeElement===document.getElementById('xc-trail'));
  const top=()=>choice.evaluate(el=>el.getBoundingClientRect().top+window.scrollY);
  const beforeFailure=await top();
  clearTimeout(failSafe);
  const warning=loc('#xc-map-fallback');
  const initialWarning=await warning.innerText();
  rejectTiles();
  assert.doesNotMatch(initialWarning,/Map tiles could not be loaded/);
  await page.waitForFunction(()=>document.getElementById('xc-map-fallback').innerText.includes('Map tiles could not be loaded'));
  assert(Math.abs(await top()-beforeFailure)<2,'Michigan tablet selector moved on tile failure');
  assert(await choice.evaluate(el=>el===document.activeElement));
  await shot('mi-selector-768');
  assert.deepEqual(errors,[]);
  await ctx.close();
  const plain=await browser.newContext({javaScriptEnabled:false,viewport:{width:360,height:844}});
  await plain.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const p=await plain.newPage();
  for(const [tag,dir,n] of routes){
    await p.goto(baseURL+dir);
    assert.equal(await p.locator('.atlas-line nav a').count(),4);
    assert.equal(await p.locator(tag==='mw'?'.atlas-destination':tag==='mi'?'.xc-profile':'.state-trail-card').count(),n||3);
    assert(!await p.locator('#atlas-search').isVisible());
    const links=await p.locator('.atlas-tools a:visible').evaluateAll(nodes=>nodes.map(a=>a.getBoundingClientRect().toJSON()));
    assert(links.length>=2 && links.slice(1).every((next,i)=>next.left-links[i].right>=8),tag+' static navigation spacing');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  }
  await plain.close();
  // Keep external station coverage separate from deterministic fixtures. A
  // regional outage must not prevent shipping working directory links.
  const stations={};
  const {station,state:statesByCode}=require('../xc-local.js');
  const catalog=require('../api/_xc-registry.cjs').states;
  if(!local)for(const state of ['MI','WI','MN']){
    const res={setHeader(){},status(n){this.code=n;return this},json(body){
      const observations=catalog[statesByCode[state]].trails.map(t=>station({...t,code:state},body));
      stations[state]={status:this.code,dates:body.dates,count:body.rows?.length,
        totalTrails:observations.length,
        withBoth:observations.filter(r=>r?.depthRef&&r.snowRef).length,
        withGround:observations.filter(r=>r?.depthRef).length,
        withSnowfall:observations.filter(r=>r?.snowRef).length,
        ground:body.rows?.filter(r=>r.days.some(d=>d[0]!==null)).length,
        snowfall:body.rows?.filter(r=>r.days.some(d=>d[1]!==null)).length};
    }};
    await require('../api/xc-snow.js')({method:'GET',query:{state}},res);
  }
  return {stations,screens:runs,success:true,source:'synthetic comparison values',tiles:local?'offline':'real'};
};
