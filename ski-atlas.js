// Only a validated pair of catalog IDs can enter a bookmark.
function startSkiAtlas(trails) {
  'use strict';
  const byId=id=>document.getElementById(id);
  const code=document.body.dataset.atlas;
  const names={MI:'michigan',WI:'wisconsin',MN:'minnesota'};
  const key=t=>t.code+'-'+t.id;
  const catalog=new Map(trails.map(t=>[key(t),t]));
  const ui=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    el.textContent=text;
    return el;
  };
  const link=(text,href,cls)=>Object.assign(ui('a',text,cls),{href});
  const button=byId('atlas-search'), drawer=byId('atlas-drawer');
  function search(open) {
    drawer.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
    if (open) drawer.querySelector('input').focus();
    else button.focus();
  }
  if(!byId('xc-find').hidden){
    button.hidden=false;
    button.addEventListener('click',()=>search(drawer.hidden));
    drawer.addEventListener('keydown',e=>{if(e.key==='Escape')search(false)});
  }
  const inches=value=>Number.isFinite(value)&&value>=0 ? value.toFixed(1)+' in' : 'Unknown';
  const amenities=t=>[t.skate?'Skate':null,t.lit?'Lighted':null,t.rentals?'Rentals':null,t.snowmaking?'Snowmaking':null].filter(Boolean).join(' · ');
  // Every reader shares the same cached state request. Superseded answers cannot repaint.
  const pending=new WeakMap();
  async function snow(t,target,withForecast){
    const request={};
    pending.set(target,request);
    target.textContent='Checking modeled snow…';
    try{
      const payload=await XC_MODEL.state(names[t.code]);
      if(pending.get(target)!==request)return;
      const row=XC_MODEL.byId(payload).get(t.id);
      const time=XC_MODEL.stamp(payload);
      if (!XC_MODEL.isFresh(payload)) {
        target.textContent=time+' · Check the local report.';
        return;
      }
      if(!row?.current)throw Error('Missing trail');
      const metrics=ui('div','','atlas-metrics');
      function metric(title,value){
        const cell=ui('div',title);
        cell.append(ui('b',inches(value)));
        metrics.append(cell);
      }
      metric('Model depth',row.current.depth);
      metric('New in 24h',row.current.snow24);
      if(withForecast&&row.weekend?.available){
        metric('Sat snow',row.weekend.saturday?.dailySnow);
        metric('Sun snow',row.weekend.sunday?.dailySnow);
      }
      target.replaceChildren(metrics,ui('small',time));
    }catch{
      if(pending.get(target)===request)target.textContent='No model reading. Check the local report.';
    }
  }

  const pair=byId('compare'),bookmark=byId('pair-link');
  const selects=[byId('pair-0'),byId('pair-1')];
  const shortcuts=document.querySelectorAll('[data-pair-jump]');
  const defaults=pair.dataset.default.split(',');
  function savedPair(){
    const ids=location.hash.slice(1).split(',');
    return ids.length===2&&ids[0]!==ids[1]&&ids.every(id=>catalog.has(id))?ids:null;
  }
  const initial=savedPair();
  const vs=byId('atlas-vs');
  let selected=null;
  function offer(t) {
    selected=t;
    if(!vs)return;
    vs.hidden=!t;
  }
  if(vs)window.addEventListener('atlas-selection',e=>offer(catalog.get(code+'-'+e.detail)));
  for(const [i,select] of selects.entries()){
    for (const [k,name] of Object.entries(names)){
      const group=document.createElement('optgroup');
      group.label=name[0].toUpperCase()+name.slice(1);
      for(const t of trails.filter(t=>t.code===k))group.append(new Option(t.name+' · '+t.town,key(t)));
      select.append(group);
    }
    select.value=(initial||defaults)[i];
    select.addEventListener('change',()=>showPair(true));
  }
  function showPair(changeURL=false){
    const ids=selects.map(s=>s.value);
    selects.forEach((s,i)=>{
      for(const opt of s.options) opt.disabled=opt.value===ids[1-i];
      const t=catalog.get(ids[i]),read=s.closest('label').nextElementSibling;
      const weather=ui('div','','atlas-note');
      read.replaceChildren(ui('strong',t.town+', '+t.code),ui('p',amenities(t)||'Check trail facilities'),
        link(t.name+' →',t.path),weather,link(t.label+' →',t.url,'ski-source-link'));
      snow(t,weather,true);
    });
    const hash='#'+ids.join(',');
    bookmark.href=hash;
    if(changeURL)history.replaceState(null,'',hash);
  }
  function revisit(){
    const ids=savedPair();
    if(!ids)return;
    selects.forEach((s,i)=>s.value=ids[i]);
    showPair();
    pair.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',revisit);
  // Move focus as well as the viewport. Only the bookmark is a navigation link.
  function compareHere(trail){
    const ids=selects.map(s=>s.value);
    if(trail){
      const id=key(trail);
      selects[0].value=id;
      selects[1].value=ids.find(value=>value!==id);
    }
    showPair();
    if(location.hash!==bookmark.hash)history.pushState(history.state,'',bookmark.hash);
    pair.querySelector('h2').focus({preventScroll:true});
    pair.scrollIntoView({block:'start'});
  }
  shortcuts.forEach(button=>button.addEventListener('click',()=>compareHere()));
  if(vs)vs.addEventListener('click',()=>compareHere(selected));
  const copy=ui('button','Copy link');
  copy.type='button';
  let resetCopy;
  if(navigator.clipboard?.writeText){
    bookmark.before(copy);
    bookmark.hidden=true;
    copy.addEventListener('click',async()=>{
      try{
        await navigator.clipboard.writeText(bookmark.href);
        copy.textContent='Link copied';
        clearTimeout(resetCopy);
        resetCopy=setTimeout(()=>copy.textContent='Copy link',1800);
      } catch {
        bookmark.hidden=false;
        copy.hidden=true;
        bookmark.focus();
      }
    });
  }
  pair.hidden=false;
  shortcuts.forEach(button=>{button.hidden=false});
  showPair();
  if(initial)requestAnimationFrame(revisit);

  // Retain Leaflet's accessible zoom names and draw its symbols without relying on a glyph font.
  for (const z of document.querySelectorAll('.leaflet-control-zoom a')) {
    const plus=z.classList.contains('leaflet-control-zoom-in');
    z.setAttribute('aria-label',plus?'Zoom in':'Zoom out');
    const glyph=ui('span','',plus?'zoom-symbol plus':'zoom-symbol');
    glyph.setAttribute('aria-hidden','true');
    z.replaceChildren(glyph);
  }
  if(code==='MI'){
    const map=window.XC_MAP;
    if(map){
      // Retain an overview across width changes, until the visitor chooses a trail.
      const fit=()=>map.fitBounds(window.XC_TRAILS.map(t=>[t.lat,t.lon]),{padding:[18,18],maxZoom:7,animate:false});
      map.on('resize',()=>{if(!byId('xc-trail').value)fit()});
      document.querySelectorAll('.map-btn').forEach(b=>b.addEventListener('click',()=>byId('map').scrollIntoView({block:'center'})));
      document.querySelectorAll('.bar .f').forEach(b=>b.addEventListener('click',()=>{
        const selected=window.XC_MARKERS[byId('xc-trail').value];
        if(selected&&!map.hasLayer(selected))window.XC_CLEAR_TRAIL?.();
        fit();
      }));
    }
    return;
  }
  if(code==='MW')return;
  const area=byId('atlas-area'),select=byId('atlas-trail');
  const local=trails.filter(t=>t.code===code),pins=window.SKI_PINS;
  const buttons=[...document.querySelectorAll('[data-place]')];
  const extent=byId('atlas-extent');
  const current=id=>catalog.get(code+'-'+id);
  const focus={central:'ninemile','northwest-birkie':'birkie','southeast-kettle':'lapham','twin-cities':'hyland'};
  function choose(id,fromMap=false){
    const t=current(id);
    if(!t)return;
    select.value=t.id;
    offer(t);
    const near=byId('atlas-near');
    near.hidden=false;
    near.href='/'+names[code]+'/regions/'+t.area+'/';
    near.textContent='More in this region →';
    byId('atlas-name').textContent=t.name;
    byId('atlas-town').textContent=t.town+', '+t.code;
    byId('atlas-access').textContent=[t.pass ? t.pass[0].toUpperCase()+t.pass.slice(1) : '',amenities(t)].filter(Boolean).join(' · ');
    byId('atlas-profile').href=t.path;
    byId('atlas-source').href=t.url;
    byId('atlas-source').textContent=t.label+' →';
    if(code==='MN'){
      document.querySelector('.atlas-caption h2').textContent=
        area.value==='twin-cities' ? 'Twin Cities trail checks' : 'Minnesota trail checks';
    }
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.place===(code==='MN'?id:area.value))));
    pins?.highlight(id,fromMap);
    snow(t,byId('atlas-snow'),false);
  }
  function region(value,id,fromMap=false){
    area.value=value;
    const rows=local.filter(t=>!value||t.area===value);
    const next=rows.find(t=>t.id===(id||focus[value]))||rows[0];
    select.replaceChildren(...rows.map(t=>new Option(t.name,t.id)));
    if(!fromMap)pins?.frame(rows);
    choose(next.id,fromMap);
  }
  area.addEventListener('change',()=>region(area.value));
  select.addEventListener('change',()=>choose(select.value));
  for(const b of buttons)b.addEventListener('click',()=>{
    const pick=b.dataset.place;
    if(code==='MN')region(current(pick).area,pick);
    else region(pick);
  });
  if(pins){
    extent.hidden=false;
    extent.addEventListener('click',()=>region('',select.value));
    window.addEventListener('atlas-pin',e=>region(current(e.detail).area,e.detail,true));
  }
  document.querySelector('.atlas-chips').hidden=false;
  document.querySelector('.atlas-selects').hidden=false;
  region(area.value);
}
