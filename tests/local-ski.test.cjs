const fs=require('node:fs');
const assert=require('node:assert/strict');
const test=require('node:test');
const X=require('../xc-local.js');
const snow=require('../api/xc-snow.js');
const {daysAt,reading,stations}=snow._test;
const {validSnow}=require('../api/xc-model.js')._test;
const trails=JSON.parse(fs.readFileSync('dist/ski-atlas.js','utf8').match(/\nstartSkiAtlas\((\[.*\])\);/)[1]);
const all=trails.concat(X.parks);
const home=trails.find(t=>t.id==='abr'&&t.code==='MI');
const now=new Date('2026-12-17T05:15:00Z');
const dates=daysAt(now,'MI');
const cases=[];
function gate(name,points,run){
  cases.push({name,points});
  test(name+' · '+points+' points',run);
}
gate('Locality and feature constraints across every origin',25,()=>{
  assert.equal(trails.length,172);
  let count=0;
  for(const t of all){
    assert(t.lat>41&&t.lat<50&&t.lon>-98&&t.lon<-82);
    for(const state of [t.code,'MW'])for(const range of [15,30,50,80])for(const feature of ['','lit','skate','snowmaking','rentals']){
      const near=X.nearby(all,t,state,range,feature);
      const {ranked}=X.rank(near,{},range,'today');
      if(!feature)assert(ranked.some(r=>r.t===t));
      assert(ranked.every(r=>r.distance<=range&&(!feature||r.t[feature])&&(r.t.code===state||state==='MW')));
      assert(ranked.every((r,i)=>i===0||r.distance>=ranked[i-1].distance));
      count++;
    }
  }
  console.log('Locality cases',count);
});
gate('Border crossings and sparse choices',10,()=>{
  const near=X.nearby(all,home,'MW',30);
  assert(near.some(r=>r.t.code==='WI'));
  assert(!near.some(r=>r.t.code==='MN'));
  assert(X.nearby(all,home,'MI',30).every(r=>r.t.code==='MI'));
  const bay={lat:43.59,lon:-83.89};
  assert.equal(X.nearby(all,bay,'MI',15).length,0);
  assert.deepEqual(X.nearby(all,bay,'MI',50).map(r=>r.t.id),['city-forest','pine-haven']);
});
gate('Observed daily snow, depth and missing values',15,()=>{
  assert.deepEqual(dates,['2026-12-16','2026-12-17']);
  assert.equal(daysAt(now,'MN')[1],'2026-12-16');
  for(const v of [null,{},'','M','S','-1',false,305])assert.equal(reading(v),null);
  assert.equal(reading('T'),'T');assert.equal(reading('0'),0);
  const meta={uid:4,name:'Check',ll:[home.lon,home.lat],state:'MI'};
  const raw={data:[{meta,data:[['4.5','T'],['M','2.2']]}]};
  const rows=stations(raw,'MI');
  assert.equal(stations(raw,'WI').length,0);
  const p={rows,state:'MI',dates};
  assert.equal(X.station(home,p,now).depth,4.5);
  assert.equal(X.station(home,p,now).depthRef.date,dates[0]);
  assert.equal(X.station(home,p,now).snowRef.date,dates[1]);
  const both={...p,rows:[...rows,{name:'Other',lat:home.lat+.01,lon:home.lon,days:[[null,null],[7,null]]}]};
  const separate=X.station(home,both,now);
  assert.equal(separate.depthRef.name,'Other');
  assert.equal(separate.snowRef.name,'Check');
  assert.equal(separate.depth,7);
  assert.equal(X.station(home,{...p,rows:[{...rows[0],days:[[null,'T'],[null,2]]}]},now).depth,null);
  assert.equal(X.station(home,p,now).snow,2.2);
  assert.equal(X.station(home,p,Date.parse('2026-12-20T12:00Z')),null);
  assert.equal(X.station({...home,lat:44},p,now),null);
  assert.equal(X.inches(null),'Unknown');
  assert.equal(X.inches('T'),'Trace');
  assert.equal(X.inches(0),'0.0 in');
});
gate('Incomplete weather never becomes zero',10,()=>{
  const d={hourly:Object.fromEntries(['snow_depth','snowfall','rain','temperature_2m'].map(k=>[k,Array(96).fill(0)]))};
  assert(validSnow(d,95));assert(!validSnow(d,70));
  d.hourly.snow_depth[95]=null;assert(!validSnow(d,95));
  d.hourly.snow_depth[95]=0;d.hourly.snowfall[44]=null;assert(!validSnow(d,95));
  d.hourly.snowfall.pop();assert(!validSnow(d,95));
});
gate('A dated closure outranks perfect snow and unknown stays unknown',10,()=>{
  const c=X.nearby(all,home,'MI',30);
  const report={trailId:'abr',state:'michigan',decisionEligible:true,provenance:'provider',openState:'closed',updatedAt:new Date().toISOString()};
  const data={MI:{reports:[report],models:new Map([['abr',{current:{depth:25,snow24:4,snowScore:100}}]])}};
  assert.equal(X.rank(c,data,30,'today').held[0].t.id,'abr');
  assert(!X.rank(c,data,30,'today').ranked.some(r=>r.t.id==='abr'));
  report.decisionEligible=false;
  assert.equal(X.rank(c,data,30,'today').ranked[0].t.id,'abr');
});
gate('Snow and trip timing can change the order',10,()=>{
  const t={...home,id:'other'};
  const r=[{t:home,distance:3},{t,distance:5}];
  const model={depth:8,snow24:3,snowScore:90};
  const data={MI:{models:new Map([['other',{current:model}]])}};
  assert.equal(X.rank(r,{},50,'today').ranked[0].t,home);
  assert.equal(X.rank(r,data,50,'today').ranked[0].t,t);
  const p=X.value({distance:0,obs:{depth:10,snow:3},model:{...model,snowScore:100},report:{openState:'open'}},50,'today');
  assert.equal(p.total,100);
  const weekend={available:true,saturday:{snowScore:10},sunday:{snowScore:100}};
  assert(X.value({distance:0,weekend},50,'sunday').total>X.value({distance:0,weekend},50,'saturday').total);
  const grayling=X.nearby(trails,{lat:44.66,lon:-84.71},'MI',50);
  const date=daysAt(new Date(),'MI')[1];
  const dry={MI:{models:new Map(grayling.map(({t})=>[t.id,{current:{depth:0,snow24:0}}])),
    readings:{state:'MI',dates:[date],rows:[{lat:44.66,lon:-84.71,days:[[0,0]]}]}}};
  const low=X.rank(grayling,dry,50,'today').ranked;
  assert.equal(low[0].t.id,'forbush');
  assert.equal(low[0].points.fallback,12);
  assert.match(X.advice(low[0]),/whether.*snowmaking/);
  assert.match(X.advice(low.find(r=>r.t.id==='hanson')),/packed base/);
  for(const [station,modeled] of [[null,0],[0,null],[2,0],[0,2],[6,5]]){
    const opt=X.value({t:low[0].t,distance:0,obs:{depth:station},model:{depth:modeled}},50,'today');
    assert.equal(opt.fallback,0);
  }
  assert.equal(X.rank(grayling,{},50,'today').ranked[0].t.id,'hanson');
  assert.match(X.advice({t,model}),/tracks/);
  assert.match(X.advice({t,model:{freezeThaw:true}}),/thaw/);
  assert.match(X.advice({t:{snowmaking:true},model:{depth:0}}),/snowmaking/);
});
gate('Each profile has a report, a destination and a backup',10,()=>{
  for(const t of all){
    const u=new URL(X.directions(t));
    assert.equal(u.origin+u.pathname,'https://www.google.com/maps/dir/');
    assert(!u.searchParams.has('origin')&&u.searchParams.get('destination'));
    assert.equal(u.searchParams.get('api'),'1');
    assert.equal(u.searchParams.get('travelmode'),'driving');
    assert(t.url.startsWith('https://'));
    if(t.path){
      const html=fs.readFileSync('dist'+t.path+'index.html','utf8');
      assert(html.includes(X.directions(t).replaceAll('&','&amp;')));
      assert(html.includes('#near-'+X.key(t))&&html.includes('data-spot='));
    }
  }
});
gate('Station endpoint is bounded and fails without fabricated readings',10,async()=>{
  const saved=global.fetch;
  const res={setHeader(){},status(n){this.code=n;return this},json(body){this.body=body}};
  try{
    let count=0;
    global.fetch=async url=>{
      count++;
      const params=JSON.parse(new URL(url).searchParams.get('params'));
      assert.equal(params.state,'MI');assert.deepEqual(params.elems,['snwd','snow']);
      return {ok:true,json:async()=>({data:[]})};
    };
    for(const state of ['XX','constructor','__proto__',['MI'],null]){
      await snow({method:'GET',query:{state}},res);assert.equal(res.code,400);
    }
    await snow({method:'GET',query:{state:'MI'}},res);assert.equal(res.code,200);assert.equal(count,1);
    global.fetch=async()=>{throw Error('offline')};
    await snow({method:'GET',query:{state:'MI'}},res);assert.equal(res.code,503);
    assert.equal(res.body.rows,undefined);
  }finally{global.fetch=saved}
});
assert.equal(cases.reduce((n,c)=>n+c.points,0),100);
