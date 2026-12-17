(() => {
  'use strict';

  const promises = new Map();
  const valid = new Set(['michigan','wisconsin','minnesota']);

  async function state(stateKey) {
    const key = String(stateKey || '').toLowerCase();
    if (!valid.has(key)) throw new Error(`invalid XC model state: ${key}`);
    if (stamps.has(key) && !isFresh(stamps.get(key))) {
      stamps.delete(key);
      promises.delete(key);
    }
    if (!promises.has(key)) {
      promises.set(key, fetch(`/api/xc-model?state=${encodeURIComponent(key)}`, { headers:{ accept:'application/json' } })
        .then(async response => {
          if (!response.ok) throw new Error(`XC model ${response.status}`);
          const payload = await response.json();
          if (!payload || payload.state !== key || !Array.isArray(payload.rows)) throw new Error('XC model payload malformed');
          stamps.set(key,{state:key,generatedAt:payload.generatedAt,cache:payload.cache});
          return payload;
        })
        .catch(error => {
          promises.delete(key);
          throw error;
        }));
    }
    return promises.get(key);
  }

  function byId(payload) {
    return new Map((payload?.rows || []).map(row => [row.id, row]));
  }

  // Never substitute page-load time for the generation time of a cached snapshot.
  const stamps = new Map();
  function isFresh(payload, now=Date.now()){
    const when=typeof payload?.generatedAt==='string'? Date.parse(payload.generatedAt):NaN;
    const limit=payload?.cache?.freshSeconds;
    return Number.isFinite(when)&&when<=now&&Number.isFinite(limit)&&limit>0&&now-when<=limit*1000;
  }
  function stamp(payload, now = Date.now()) {
    const time = typeof payload?.generatedAt === 'string' ? Date.parse(payload.generatedAt) : NaN;
    const ttl = payload?.cache?.freshSeconds;
    if (!Number.isFinite(time) || time > now || !Number.isFinite(ttl) || ttl <= 0) {
      return 'Model time unverified';
    }
    const timezone = payload.state === 'michigan' ? 'America/Detroit' : 'America/Chicago';
    const display = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'
    }).format(time);
    return (now - time > ttl * 1000 ? 'Older model · ' : 'Model snapshot · ') + display;
  }
  function timestamps() {
    return [...stamps.keys()].sort().map(key => key[0].toUpperCase() + key.slice(1) + ' ' + stamp(stamps.get(key))).join(' / ');
  }
  window.XC_MODEL = { state, byId, stamp, timestamps, isFresh };
})();
