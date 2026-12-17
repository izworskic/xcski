'use strict';
// Port of chrisizworski-com/api/michigan-snow-depth.js. The only query is a state.
const bounds = {MI:[41.5,48.5,-91,-82], WI:[42,47.5,-93.5,-86], MN:[43,49.5,-98,-89]};
// ACIS snwd = measured snow on the ground. snow = daily snowfall, never depth.
const ACIS = 'https://data.rcc-acis.org/MultiStnData';
function daysAt(now,state) {
  const dayFormat = new Intl.DateTimeFormat('sv-SE', {timeZone:state==='MI'?'America/Detroit':'America/Chicago'});
  const today = dayFormat.format(now);
  return [new Date(Date.parse(today) - 86400000).toISOString().slice(0,10), today];
}
function reading(raw) {
  if (raw === 'T') return 'T';
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  if (!/^(?:\d+|\d*\.\d+)$/.test(String(raw).trim())) return null;
  const n = Number(raw);
  return n >= 0 && n <= 300 ? n : null;
}
function stations(raw,state) {
  const [south,north,west,east]=bounds[state];
  if (!Array.isArray(raw?.data)) throw Error('ACIS returned no data array');
  const rows = new Map();
  for (const item of raw.data) {
    const m = item?.meta;
    if (m?.state !== state || !Array.isArray(m.ll) || !Number.isInteger(m.uid) ||
        typeof m.name !== 'string' || !m.name.trim() || !Array.isArray(item.data) || item.data.length !== 2) continue;
    const [lon,lat] = m.ll;
    if (!Number.isFinite(lat) || lat < south || lat > north || !Number.isFinite(lon) || lon < west || lon > east) continue;
    const days = item.data.map(row => Array.isArray(row) ? [reading(row[0]),reading(row[1])] : [null,null]);
    if (days.every(row => row[0] === null && row[1] === null)) continue;
    rows.set(m.uid,{id:m.uid,name:m.name.trim().slice(0,85),lat,lon,days});
  }
  return Array.from(rows.values());
}
module.exports = async function depth(req,res) {
  res.setHeader('X-Robots-Tag','noindex');
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'GET only'});
  }
  const state = req.query?.state;
  if (typeof state!=='string'||!Object.hasOwn(bounds,state)) return res.status(400).json({error:'invalid state'});
  const now = new Date(), dates = daysAt(now,state);
  const query = {state,sdate:dates[0],edate:dates[1],elems:['snwd','snow'],
    meta:['name','ll','sids','uid','state','county'],output:'json'};
  try {
    const response = await fetch(ACIS+'?params='+encodeURIComponent(JSON.stringify(query)), {
      headers:{Accept:'application/json','User-Agent':'XC ski station checks (https://xcski.chrisizworski.com/)'},
      signal:AbortSignal.timeout(8500)
    });
    if (!response.ok) throw Error('ACIS unavailable');
    const rows = stations(await response.json(),state);
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=1800, stale-while-revalidate=300');
    return res.status(200).json({state,checked:now.toISOString(),dates,rows,source:ACIS});
  } catch {
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=60');
    return res.status(503).json({error:'Station readings temporarily unavailable'});
  }
};
module.exports._test = {reading,stations,daysAt};
