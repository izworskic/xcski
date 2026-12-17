'use strict';
// Local search shares one state request per data source. The user origin stays on device.
function mountSkiPicker(trails,code,{ui,link,amenities,pick,pair}){
  const X=window.XC_LOCAL;
  const id=s=>document.getElementById('ski-'+s);
  const start=id('start'),places=id('places'),box=id('content'),title=id('title'),progress=id('progress'),list=id('list');
  const feature=id('feature'),radius=id('radius'),day=id('day');
  const destinations=trails.concat(X.parks);
  const choices=new Map(),all=new Map(destinations.map(t=>[X.key(t),t]));
  // Town markers are approximate. For smaller towns use the center of catalog points.
  const towns=new Map();
  for(const t of destinations){
    if(code!=='MW'&&t.code!==code)continue;
    for(const town of t.town.split(/ \/ | to /)){
      const name=town+', '+t.code;
      if(!towns.has(name))towns.set(name,[]);
      towns.get(name).push(t);
    }
    choices.set(t.name+' · '+t.town+', '+t.code,t);
  }
  for(const [name,rows] of towns){
    const mean=k=>rows.reduce((n,t)=>n+t[k],0)/rows.length;
    choices.set(name,{lat:mean('lat'),lon:mean('lon')});
  }
  const centers={
    MI:{'Bay City':[43.59,-83.89],Saginaw:[43.42,-83.95],Midland:[43.62,-84.25],
      Detroit:[42.33,-83.05],Flint:[43.02,-83.69],'Grand Rapids':[42.96,-85.67],
      'Ann Arbor':[42.28,-83.74],Lansing:[42.73,-84.56],Kalamazoo:[42.29,-85.59],
      Grayling:[44.66,-84.71],Marquette:[46.54,-87.4],Ironwood:[46.45,-90.17],
      'Traverse City':[44.76,-85.62],Petoskey:[45.37,-84.96]},
    WI:{Milwaukee:[43.04,-87.91],Madison:[43.07,-89.4],Wausau:[44.96,-89.63],
      'Green Bay':[44.51,-88.02],Appleton:[44.26,-88.41],Hayward:[46.01,-91.48],
      Cable:[46.21,-91.29],'Eau Claire':[44.81,-91.5],'La Crosse':[43.81,-91.25],
      Superior:[46.72,-92.1],Ashland:[46.59,-90.88],Rhinelander:[45.64,-89.41]},
    MN:{Minneapolis:[44.98,-93.27],'St. Paul':[44.95,-93.09],Duluth:[46.79,-92.1],
      'St. Cloud':[45.56,-94.16],Rochester:[44.02,-92.47],Mankato:[44.16,-94],
      Bemidji:[47.47,-94.88],'Grand Marais':[47.75,-90.33],Ely:[47.9,-91.87]}
  };
  for(const [k,cities] of Object.entries(centers))
    if(k===code||code==='MW')for(const [name,[lat,lon]] of Object.entries(cities))choices.set(name+', '+k,{lat,lon});
  for(const name of [...choices.keys()].sort())places.append(new Option(name,name));
  const norm=x=>x.toLowerCase().replace(/saint /g,'st ').replace(/[^a-z0-9]/g,'');
  function match(text){
    const q=norm(text);
    if(!q)return;
    const rows=[...choices.entries()];
    const exact=rows.find(([name])=>norm(name)===q||norm(name.split(',')[0])===q);
    if(exact)return exact;
    const matches=rows.filter(([name,t])=>norm(name).startsWith(q)||t.id===q);
    if(matches.length===1)return matches[0];
  }
  const action=(text,fn)=>{
    const b=ui('button',text);
    b.type='button';
    b.addEventListener('click',fn);
    return b;
  };
  function drive(t){
    return Object.assign(link('Google Maps directions',X.directions(t),'ski-drive'),{target:'_blank',rel:'noopener noreferrer'});
  }
  const date=d=>d?new Date(d+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}):'';
  function facts(r,stamp,when){
    const {obs,model:m,weekend:w,report}=r;
    const wrap=ui('div','','ski-facts');
    if(report)wrap.append(ui('strong',report.provider+' lists '+report.openState+' · '+new Date(report.updatedAt).toLocaleString('en-US')+' · Confirm your loop.'));
    if(obs){
      const row=ui('div','','ski-snow');
      for(const [label,n] of [['Daily snowfall',obs.snow],['On the ground',obs.depth]]){
        const cell=ui('div',label);
        cell.prepend(ui('b',X.inches(n)));
        row.append(cell);
      }
      wrap.append(row);
    }
    wrap.append(ui('small',X.observation(obs)));
    if(m){
      wrap.append(ui('p','Model · Depth '+X.inches(m.depth)+' · 24h snow '+X.inches(m.snow24)+' · 72h snow '+X.inches(m.snow72)+
        (Number.isFinite(m.temp)?' · '+Math.round(m.temp)+'°F':'')));
      if(w?.available){
        const period=when==='today'?['saturday','sunday']:[when];
        const outlook=period.map(k=>{
          const d=w[k];
          return (date(d?.date)||k.slice(0,3))+' '+X.inches(d?.dailySnow)+(Number.isFinite(d?.maxToday)?' / high '+Math.round(d.maxToday)+'°F':'');
        });
        wrap.append(ui('p','Forecast snow · '+outlook.join(' · ')));
      }else if(when!=='today')wrap.append(ui('p','Weekend forecast unavailable.'));
      wrap.append(ui('small',stamp));
    }else wrap.append(ui('small',r.t.path?'No fresh model reading for this trail.':'Local park · Outside the modeled trail network.'));
    wrap.append(ui('p',X.advice(r,when),'ski-voice'));
    if(r.t.tip&&r.t.tip!==wrap.lastChild.textContent&&r.t.path&&['vasa','hyland','wirth','lapham','birkie','hickory','abr','huronmeadows'].includes(r.t.id))
      wrap.append(ui('p',r.t.tip));
    return wrap;
  }
  let seq=0,origin=null,current=[],chosen=null;
  function display(name,message,focus){
    box.hidden=false;
    list.replaceChildren();
    title.textContent=name;
    progress.textContent=message;
    if(focus){
      title.focus({preventScroll:true});
      box.scrollIntoView({block:'start'});
    }
  }
  function card(r,index,data,when){
    const {t,points}=r;
    const el=ui('article','','ski-choice');
    const lead=points.fallback?'Check snowmaking':X.thin(r.obs,r.model)?'Thin cover':'Check first';
    const label=ui('p',(index===0?lead:'Alternative '+index)+' · '+X.milesText(r.distance)+' · '+t.town+', '+t.code,'atlas-eyebrow');
    const flags=[amenities(t),t.pass].filter(Boolean).join(' · ');
    el.append(label,ui('h3',t.name));
    if(flags)el.append(ui('p',flags,'ski-flags'));
    el.append(facts(r,data[t.code].stamp,when));
    const links=ui('div','','ski-links');
    links.append(link(t.label,t.url,'ski-source-link'),drive(t));
    if(t.path)links.append(link('Trail details',t.path));
    if(t.path&&code!=='MW')links.append(action('Show on map',()=>pick(t)));
    if(index>0&&t.path&&current[0].t.path)links.append(action('Compare with first',()=>pair(current[0].t,t)));
    const why=ui('details');
    why.append(ui('summary','Why this trail?'),ui('p',[
      'Distance '+points.reach.toFixed(1)+'/40','cover '+(points.cover+points.fallback).toFixed(1)+'/30'+(points.fallback?' (includes 12 for a snowmaking option)':''),
      'fresh snow '+points.fresh.toFixed(1)+'/10','forecast '+points.timing.toFixed(1)+'/10',
      'provider '+points.access+'/10'].join(' · ')+'. This is a check order. Confirm access and grooming before driving.'));
    el.append(links,why);
    return el;
  }
  async function find(focus=true){
    const n=++seq;
    if(!origin)origin=match(start.value);
    if(!origin){
      display('Choose a starting point','Try a listed town, trail or your current location.',false);
      start.focus();
      const examples={MI:['Bay City','Grayling','Traverse City'],WI:['Wausau','Madison','Hayward'],MN:['Minneapolis','Duluth','Bemidji'],MW:['Ironwood','Duluth','Hudson']};
      for(const name of examples[code])list.append(action(name,()=>{start.value=name;find()}));
      return;
    }
    const [name,place]=origin,range=Number(radius.value),when=day.value;
    start.value=name;
    if(location.hash.startsWith('#near-')&&location.hash!=='#near-'+X.key(place))history.replaceState(null,'',location.pathname+location.search);
    const rows=X.nearby(destinations,place,code,range,feature.value).filter(r=>!origin[2]||r.t!==place);
    const heading=(origin[2]?'Backups near ':'Near ')+name;
    display(heading,'Checking '+rows.length+' trails within '+range+' mi…',focus);
    if(!rows.length){
      progress.textContent='No matching trails within '+range+' straight-line miles. Try a wider radius or change the trail feature.';
      if(range<80)list.append(action('Widen to 80 mi',()=>{radius.value='80';find()}));
      if(feature.value)list.append(action('Show all features',()=>{feature.value='';find()}));
      return;
    }
    const data=await X.load(rows.map(r=>r.t.code));
    if(seq!==n)return;
    const veto=code==='MI'&&document.getElementById('xc-verdict')?.dataset.state==='no-go'
      ?document.getElementById('xc-trail').value:null;
    const {ranked,held}=X.rank(rows.filter(r=>r.t.id!==veto),data,range,when);
    current=ranked.slice(0,4);
    const limit=current.length;
    const count=ranked.filter(r=>r.obs).length;
    const model=ranked.filter(r=>r.model).length;
    progress.textContent=limit+' shown of '+rows.length+' checked · '+range+' mi straight-line radius. '+
      count+' with station readings · '+model+' with model data. Confirm the grooming date and winter parking.';
    if(rows.some(r=>r.t.id===veto))progress.textContent+=' Your confirmed closure has been set aside.';
    if(!count&&!model&&!held.length)progress.textContent+=' Snow unavailable. Showing nearby sources by distance.';
    for(const r of held)list.append(link(r.t.name+' · Closure reported '+new Date(r.report.updatedAt).toLocaleDateString('en-US')+' — check the source ↗',r.t.url,'ski-source-link'));
    if(!limit)progress.textContent+=' No remaining matches. Try a wider radius.';
    current.forEach((r,i)=>list.append(card(r,i,data,when)));
  }
  function clear(){
    seq++;
    origin=null;
    current=[];
    box.hidden=true;
    list.replaceChildren();
  }
  start.addEventListener('input',clear);
  id('close').addEventListener('click',()=>{
    clear();start.value='';start.focus();
    if(location.hash.startsWith('#near-'))history.replaceState(null,'',location.pathname+location.search);
  });
  id('origin').addEventListener('submit',e=>{e.preventDefault();find()});
  for(const select of [feature,radius,day])select.addEventListener('change',()=>{if(origin||start.value)find(false)});
  id('gps').addEventListener('click',()=>{
    clear();
    const n=seq;
    display('Finding your location','Coordinates stay on this page. You can also type a town.',false);
    function fallback(){if(seq===n){start.value='';find(false)}}
    if(!navigator.geolocation)return fallback();
    navigator.geolocation.getCurrentPosition(p=>{
      if(seq!==n)return;
      origin=['your location',{lat:p.coords.latitude,lon:p.coords.longitude}];
      find();
    },fallback,{timeout:8000,maximumAge:0});
  });
  const focusPlace=t=>{origin=[t.name,t,true];find()};
  const extra=ui('div','','ski-focused');
  const before=document.getElementById('atlas-vs');
  if(before)(code==='MI'?before:before.parentElement).before(extra);
  async function selected(t){
    chosen=t;
    extra.replaceChildren();
    if(!t)return;
    const panel=ui('div');
    extra.append(panel,drive(t),action('Nearby trails',()=>focusPlace(t)));
    const data=await X.load([t.code]);
    if(chosen!==t)return;
    const r={t,...X.evidence(t,data)};
    panel.append(facts(r,data[t.code].stamp,'today'));
  }
  if(code==='MI'){
    const verdict=document.getElementById('xc-verdict');
    let last=false;
    new MutationObserver(()=>{
      const closed=verdict.dataset.state==='no-go';
      if(last!==closed&&origin)find(false);
      last=closed;
    }).observe(verdict,{attributes:true,attributeFilter:['data-state']});
  }
  document.getElementById('local-ski').hidden=false;
  function restore(){
    const t=all.get(location.hash.replace(/^#near-/,''));
    if(t&&(code==='MW'||code===t.code)&&location.hash.startsWith('#near-'))focusPlace(t);
  }
  restore();
  window.addEventListener('hashchange',restore);
  return {selected,drive};
}
