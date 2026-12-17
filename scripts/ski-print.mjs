// Original, schematic winter prints. Coordinates are drawing units, never a basemap.
const themes = {
  MI:['#e1f1ee','#fcedcf','#ffab57','#9bc4c6','#568c94','#23606c','#123e48'],
  WI:['#f6ebd4','#ffe4b5','#ff8959','#c8bc8e','#719485','#31655b','#173f3d'],
  MN:['#e1ebf8','#fff0e5','#ff9869','#aabbdc','#698bb6','#38577f','#1b3859'],
  MW:['#e1efef','#ffdfb5','#ff8249','#a5bec7','#749aa7','#346178','#143c50']
};
export function print(code) {
  const [sky,paper,sun,haze,ridge,pines,ink] = themes[code];
  const mn=code==='MN',wi=code==='WI',lake=code==='MI'||code==='MW';
  let seed=381;
  const rand=()=> (seed = seed*16807 % 2147483647)/2147483647;
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  function firs(x,y,count,step,size,paint) {
    return '<g fill="'+paint+'">'+repeat(count,i=>{
      const h=Math.round(size*(.38+.8*rand()));
      return `<use href="#fir" x="${Math.round(x+i*step+step*rand()/2)}" y="${y-h+Math.round(4*rand())}" width="${Math.round(h*.54)}" height="${h}"/>`;
    })+'</g>';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 232" width="780" height="232">
  <defs>
    <linearGradient id="d" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".6" stop-color="${paper}"/></linearGradient>
    <symbol id="fir" viewBox="0 0 54 100"><path d="M25 100V86L0 91l16-22-11 4 15-23-12 5 14-22-10 5L27 0l12 35-7-3 14 20-11-2 14 22-11-4 16 20-25-3v15z"/></symbol>
    <symbol id="skier" viewBox="0 0 60 80">
      <path stroke="${ink}" d="M1 76l38-2m-26-6 44 8m-3-52L41 72M14 28 4 65" fill="none" stroke-width="1.6"/>
      <path d="M28 37 15 49l10 23m4-33 12 14 8 19" fill="none" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="32" cy="9" r="6.5" fill="${ink}"/>
      <path d="M30 15Q20 15 20 41l16 1 3-23z" fill="#bd4128"/>
      <path d="M16 27l-1 7 11-12m10-1 8 13 9-11" stroke="#bd4128" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M25 8Q30 -4 39 6l-1 3z" fill="#e64d21"/><path d="m22 26 15 2" stroke="#fff1d2" stroke-width="3"/>
    </symbol>
  </defs>
  <rect width="780" height="232" fill="url(#d)"/><circle cx="${wi?488:528}" cy="75" r="49" fill="${sun}"/>
  <path fill="#fff" opacity=".64" d="M290 59h215l-70-5-53 2zM498 94h180l-86-5-12 2zM571 38h162l-90-6z"/>
  <path fill="${haze}" d="M0 80Q120 50 280 99T525 101Q668 59 780 82V220H0Z"/>
  <path fill="${ridge}" d="M0 94Q150 130 298 97T555 120Q656 112 780 73V206H0Z"/>
  ${mn?'<g fill="'+pines+'">'+repeat(22,i=>{const h=Math.floor(17+rand()*52);return `<rect x="${315+12*i}" y="${148-h}" width="13" height="${h}"/>`})+'<path d="M386 118V67l8-14 8 14v51M441 129V72h14v57"/></g>':''}
  ${firs(82,141,66,11,34,pines)}
  ${lake?`<path fill="${haze}" d="M0 140h780v43H0z"/><path fill="${paper}" d="m435 143 122 1-41 4 46 2-83 4 28-7zM300 152h152l-76 4z"/>`:''}
  <path fill="#f7fbfa" d="M0 127Q221 128 376 160T780 126V232H0Z"/>
  ${firs(148,162,14,15,70,pines)}${firs(593,149,11,14,80,pines)}
  ${wi||code==='MW'?`<g transform="translate(534 114)"><path fill="#aa4927" d="M0 12h62v26H0z"/><path fill="${ink}" d="M0 13 20-6l22 20v24H0z"/><path fill="#fff" d="m-7 15 25-26h28l23 26H43L19-4 1 15z"/><path fill="#ffda78" d="M6 18h8v9H6zM22 17h9v20h-9zM47 18h9v9h-9z"/></g>`:''}
  <path fill="${haze}" d="M0 168q280-21 419 35l-274 18L0 215ZM780 143c-43 51-198 36-256 56l256 26z"/>
  <g stroke="${ridge}" stroke-width="2" fill="none" opacity=".7">
  <path d="M490 159C312 181 660 169 605 241M495 159C349 181 690 169 665 240M481 159C298 181 624 173 553 241M472 159C290 179 597 178 487 240"/></g>
  <path fill="${pines}" d="M0 150Q243 181 465 232H0ZM780 148 590 201l190-20Z"/>
  ${firs(80,195,12,17,112,ink)}${firs(635,165,5,24,128,ink)}${firs(698,204,3,31,175,ink)}
  <use href="#skier" x="432" y="108" width="52" height="67"/>
  <g fill="${ink}"><path d="M0 169Q249 172 407 232H0ZM780 166l-161 45 82-4-42 25h121z"/></g>
  </svg>`;
}
