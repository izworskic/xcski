(() => {
  'use strict';
  const ctx=window.STATE_XC_PAGE;
  const root=document.getElementById('state-xc-map');
  const note=document.getElementById('map-note');
  if(!ctx||!root||!ctx.trails?.length)return;
  if(!window.L){
    root.hidden=true;
    note.textContent='Map unavailable. Use the trail list to choose a place.';
    return;
  }
  const map=L.map(root,{scrollWheelZoom:false,zoomControl:true});
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
  });
  let loaded=false;
  tiles.on('tileload',()=>{ loaded=true; });
  tiles.on('tileerror',()=>{ note.textContent='Some map tiles are missing. Use the trail list for locations.'; });
  tiles.addTo(map);
  setTimeout(()=>{if(!loaded)note.textContent='Map background unavailable. Use the trail list.'},6500);
  const markers=new Map();
  for (const t of ctx.trails) {
    if(!Number.isFinite(t.lat)||!Number.isFinite(t.lon))continue;
    const icon=L.divIcon({className:'state-xc-marker',html:'<span></span>',iconSize:[22,22],iconAnchor:[11,11]});
    const marker=L.marker([t.lat,t.lon],{icon,title:t.name}).addTo(map);
    marker.on('add',()=>{
      const pin=marker.getElement();
      pin.dataset.trailId=t.id;
      pin.setAttribute('role','button');
      pin.setAttribute('aria-label',t.name);
    });
    const popup=document.createElement('div'),name=document.createElement('strong'),profile=document.createElement('a');
    name.textContent=t.name;
    profile.href='/'+ctx.slug+'/trails/'+t.id+'/';
    profile.textContent='Trail details →';
    popup.append(name,document.createElement('br'),t.town,document.createElement('br'),profile);
    marker.bindPopup(popup);
    marker.on('click',()=>window.dispatchEvent(new CustomEvent('atlas-pin',{detail:t.id})));
    markers.set(t.id,marker);
  }
  let active,shown=ctx.trails;
  function frame(rows){
    shown=rows;
    map.closePopup();
    const points=rows.map(t=>markers.get(t.id)?.getLatLng()).filter(Boolean);
    if(points.length)map.fitBounds(points,{padding:[35,35],maxZoom:11,animate:false});
  }
  function highlight(id,fromMap){
    active=id;
    markers.forEach((m,k)=>{
      m.getElement().classList.toggle('chosen-pin',k===id);
      m.setZIndexOffset(k===id?1000:0);
    });
    const pin=markers.get(id);
    if(!pin){note.textContent='This trail has no verified point.';return}
    if(fromMap){shown=[{id}] }else{
      map.closePopup();
      if(!map.getBounds().pad(-.05).contains(pin.getLatLng()))map.panTo(pin.getLatLng(),{animate:false});
    }
  }
  map.on('resize',()=>{frame(shown);if(active)highlight(active,false)});
  frame(ctx.trails);
  window.SKI_PINS={frame,highlight};
})();
