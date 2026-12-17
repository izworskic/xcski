// A score orders places to check. It cannot declare a trail open.
(function(root){
  'use strict';
  function miles(a,b){
    const rad=Math.PI/180;
    const h=Math.sin((a.lat-b.lat)*rad/2)**2+
      Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
    return 7917.6*Math.asin(Math.min(1,Math.sqrt(h)));
  }
  const key=t=>t.code+'-'+t.id;
  const valid=n=>Number.isFinite(n)&&n>=0&&n<=300;
  const inches=n=>n==='T'?'Trace':valid(n)?(n>0&&n<.05?'<0.1':n.toFixed(1))+' in':'Unknown';
  const state={MI:'michigan',WI:'wisconsin',MN:'minnesota'};
  function station(t,p,now=Date.now()){
    if(p?.state!==t.code||!Array.isArray(p.rows)||!Array.isArray(p.dates))return null;
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:t.code==='MI'?'America/Detroit':'America/Chicago'}).format(now);
    const yesterday=new Date(Date.parse(today)-86400000).toISOString().slice(0,10);
    const rows=[];
    for(const r of p.rows){
      const distance=miles(t,r);
      if(!(distance<=20)||!Array.isArray(r.days))continue;
      for(const [i,date] of p.dates.entries()){
        if(date!==today&&date!==yesterday)continue;
        const [depth,snow]=r.days?.[i]||[];
        if(![depth,snow].some(n=>n==='T'||valid(n)))continue;
        rows.push({depth,snow,date,name:r.name,distance});
      }
    }
    rows.sort((a,b)=>b.date.localeCompare(a.date)||a.distance-b.distance);
    const depthRef=rows.find(r=>r.depth==='T'||valid(r.depth));
    const snowRef=rows.find(r=>r.snow==='T'||valid(r.snow));
    if(!depthRef&&!snowRef)return null;
    return {depth:depthRef?.depth??null,snow:snowRef?.snow??null,depthRef,snowRef};
  }
  function evidence(t,data={}){
    const {readings,models,reports}=data[t.code]||{};
    const row=models?.get(t.id);
    const report=reports?.find(r=>r.state===state[t.code]&&r.trailId===t.id&&r.decisionEligible===true&&
      r.provenance==='provider' && Date.parse(r.updatedAt)<=Date.now());
    return {obs:station(t,readings),model:row?.current,weekend:row?.weekend,report};
  }
  function nearby(trails,origin,code,radius,feature){
    return trails.filter(t=>(code==='MW'||t.code===code)&&(!feature||t[feature]===true))
      .map(t=>({t,distance:miles(t,origin)})).filter(r=>r.distance<=radius)
      .sort((a,b)=>a.distance-b.distance||key(a.t).localeCompare(key(b.t)));
  }
  // Same thin-cover boundary as XC_INTEL.surfaceState. A trace means less
  // than measurable depth. Missing or conflicting depths never activate this.
  function thin(obs,model){
    const low=n=>n==='T'||(valid(n)&&n<2);
    return low(obs?.depth)&&low(model?.depth);
  }
  function value({distance,t,obs,model,weekend,report},radius,period){
    const clamp=n=>Math.min(1,Math.max(0,n));
    const points=(n,cap,weight)=>valid(n)?weight*clamp(n/cap):0;
    const reach=40*clamp(1-distance/radius);
    // Observation and model get separate budgets. No substitution or double counting.
    const cover=points(obs?.depth,8,18)+points(model?.depth,8,12);
    // Reserve part of the 30-point cover budget for a nearby snowmaking
    // option only when both natural readings are below two inches.
    const fallback=t?.snowmaking&&thin(obs,model)?12:0;
    const fresh=points(obs?.snow,3,6)+points(model?.snow24,3,4);
    const day=period==='today'?model:weekend?.available?weekend[period]:null;
    const timing=points(day?.snowScore,100,10);
    const access=report?.openState==='open'?10:report?.openState==='partial'?4:0;
    return {reach,cover,fallback,fresh,timing,access,total:reach+cover+fallback+fresh+timing+access};
  }
  function rank(candidates,data,radius,period){
    const ranked=[],held=[];
    for(const c of candidates){
      const r={...c,...evidence(c.t,data)};
      if(r.report?.openState==='closed'){held.push(r);continue}
      r.points=value(r,radius,period);
      ranked.push(r);
    }
    ranked.sort((a,b)=>b.points.total-a.points.total||a.distance-b.distance||key(a.t).localeCompare(key(b.t)));
    return {ranked,held};
  }
  // Use named destinations for approximate catalog coordinates.
  // Supplemental park sources in the Saginaw Valley have no modeled profile.
  const parks=[
    {code:'MI',id:'city-forest',name:'Midland City Forest',town:'Midland',lat:43.678,lon:-84.257,
      lit:true,skate:true,rentals:true,label:'City Forest ski conditions',
      url:'https://www.cityofmidlandmi.gov/267/Cross-Country-Skiing',
      tip:'Taking a new skier? Check the lighted beginner loop and rental hours with the city.'},
    {code:'MI',id:'pine-haven',name:'Pine Haven Pathway',town:'Sanford',lat:43.699251,lon:-84.424628,
      label:'Pine Haven trail map and access',url:'https://www.michigan.gov/recsearch/trails/pine-haven-pathway',
      tip:'Pick a loop by its difficulty signs. Check with Midland County for the latest trail work.'}
  ];
  const addresses={
    'MI-city-forest':'2840 E Monroe Road, Midland, MI 48642',
    'MI-pine-haven':'43.699251,-84.424628',
    'WI-lapham':'W329N846 Cty Hwy C, Delafield, WI',
    'MI-vasa':'4450 Bartlett Rd, Williamsburg, MI 49690',
    'MI-abr':'E5299 West Pioneer Road, Ironwood, MI 49938',
    'MN-hyland':'10145 Bush Lake Road, Bloomington, MN 55438'
  };
  function directions(t){
    const destination=addresses[key(t)]||[t.name,t.town,t.code,'USA'].join(', ');
    return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+encodeURIComponent(destination);
  }
  function advice({t,obs,model:m,report,weekend},period='today'){
    if(report?.openState==='closed')return 'The provider lists a closure. Check the latest notice for your loop.';
    if(thin(obs,m)){
      if(t.snowmaking)return 'Natural cover looks thin. Check whether the crew has opened a snowmaking loop before you drive.';
      const snow=period!=='today'&&weekend?.available&&weekend[period]?.dailySnow;
      if(snow>=1)return 'Thin cover now. If the forecast snow arrives, look for a grooming pass after it stops.';
      return 'Both readings show thin natural cover. I’d wait for a report of a packed base before making the drive.';
    }
    if(period!=='today'){
      const day=weekend?.available&&weekend[period];
      if(!day)return 'No forecast for that day yet. Check the report again before you pack.';
      if(day.dailyRain>=.05)return 'Rain is in the forecast. Look for a grooming update after it passes.';
      if(day.dailySnow>=1)return 'Snow is in the forecast. Check whether the crew will be out before your start.';
      if(day.maxToday>35)return 'A warm afternoon could soften the tracks. Check the morning report.';
    }
    if(valid(obs?.depth)&&valid(m?.depth)&&Math.abs(m.depth-obs.depth)>=4)
      return 'The station and model disagree. Look for a base report from the trail itself.';
    if(t.snowmaking&&((valid(obs?.depth)&&obs.depth<2)||(valid(m?.depth)&&m.depth<2)))
      return 'Thin natural cover? Check the snowmaking loop before ruling this one out.';
    if((valid(obs?.snow)&&obs.snow>=2)||(valid(m?.snow24)&&m.snow24>=2))
      return 'Fresh snow can bury the tracks. Look for a grooming pass after the snow stopped.';
    if(m?.freezeThaw)return 'A thaw followed by a freeze can leave a hard track. Look for a fresh morning pass.';
    if(m?.maxToday>35)return 'The afternoon could get sticky. Check for a morning grooming update.';
    return t.tip || 'Look for the last grooming pass on the loop you want to ski.';
  }
  const api={parks,thin,miles,key,state,inches,station,evidence,nearby,value,rank,directions,advice};
  if(typeof module!=='undefined')module.exports=api;
  if(!root)return;
  const cache=new Map();
  async function source(url,ttl){
    const prior=cache.get(url);
    if(prior?.until>Date.now())return prior.pending;
    const pending=fetch(url,{signal:AbortSignal.timeout(9500)}).then(r=>{
      if(!r.ok)throw Error('No reading');
      return r.json();
    }).catch(()=>{cache.delete(url);return null});
    cache.set(url,{until:Date.now()+ttl,pending});
    return pending;
  }
  async function load(codes){
    return Object.fromEntries(await Promise.all([...new Set(codes)].map(async code=>{
      const name=state[code];
      const [readings,p,live]=await Promise.all([
        source('/api/xc-snow?state='+code,1800000),
        root.XC_MODEL?.state(name).catch(()=>null),
        source('/api/xc-live?state='+name,300000)
      ]);
      return [code,{readings,models:root.XC_MODEL?.isFresh(p)?root.XC_MODEL.byId(p):null,
        stamp:p?root.XC_MODEL.stamp(p):null,reports:live?.state===name&&Array.isArray(live.records)?live.records:[]}];
    })));
  }
  const milesText=n=>n<1?'<1 mi':Math.round(n)+' mi';
  function observation(obs){
    if(!obs)return 'No station reading within 20 mi for today or yesterday.';
    const label=r=>{
      const day=new Date(r.date+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
      return day+' · '+r.name+' · '+milesText(r.distance)+' from trail';
    };
    if(obs.depthRef===obs.snowRef)return 'Station · '+label(obs.depthRef);
    return [obs.snowRef&&'Snowfall · '+label(obs.snowRef),obs.depthRef&&'Ground · '+label(obs.depthRef)].filter(Boolean).join(' / ');
  }
  root.XC_LOCAL={...api,load,observation,milesText};
  const slot=document.querySelector('[data-spot]');
  if(slot){
    const t=JSON.parse(slot.dataset.spot);
    source('/api/xc-snow?state='+t.code,1800000).then(p=>{
      const obs=station(t,p);
      slot.textContent=observation(obs)+(obs?' — daily snowfall '+inches(obs.snow)+' · on the ground '+inches(obs.depth)+'. Trail base may differ.':'');
    });
  }
})(typeof window==='undefined'?null:window);
