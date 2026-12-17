// Search stays in this tab. The build appends the same audited catalog used by the maps.
function mountTrailFinder(catalog) {
  const root = document.getElementById('xc-find');
  if (!root) return;
  const query = root.querySelector('input');
  const area = root.querySelector('[name=area]');
  const feature = root.querySelector('[name=feature]');
  const list = root.querySelector('ul');
  const count = root.querySelector('output');
  const more = root.querySelector('[data-more]');
  const clean = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const entries = catalog.map(t => ({ ...t, search: clean([t.name,t.town,t.region,t.state,t.code,t.alias].join(' ')) }));
  let limit = 6;
  function render() {
    const terms = clean(query.value).split(' ').filter(Boolean);
    const active = query.value.trim() || feature.value || area.value !== area.dataset.default;
    const matches = entries.filter(t =>
      (!area.value || t.code === area.value) && (!feature.value || t[feature.value]) &&
      terms.every(term => t.search.includes(term)));
    const visible = active ? matches.slice(0,limit) : [];
    list.replaceChildren();
    count.textContent = !active ? '' : matches.length ?
      `Showing ${visible.length} of ${matches.length} trail systems` :
      'No match. Try a nearby town, clear the filter or choose all states.';
    more.hidden = visible.length === matches.length || !active;
    for (const trail of visible) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = trail.path;
      const location = document.createElement('span');
      location.textContent = `${trail.town}, ${trail.code}`;
      link.append(trail.name, location);
      li.append(link);
      list.append(li);
    }
  }
  function resetLimit() { limit = 6; render(); }
  query.addEventListener('input',resetLimit);
  area.addEventListener('change',resetLimit);
  feature.addEventListener('change',resetLimit);
  query.addEventListener('keydown', e => {
    if (e.key === 'Enter' && list.firstChild) { e.preventDefault(); list.querySelector('a').focus(); }
  });
  root.querySelector('[data-clear]').addEventListener('click', () => {
    query.value = feature.value = '';
    area.value = area.dataset.default;
    resetLimit();
    query.focus();
  });
  more.addEventListener('click', () => {
    const firstNew = limit;
    limit += 12;
    render();
    list.children[firstNew]?.querySelector('a').focus();
  });
  root.hidden = false;
  const jump = document.querySelector('a[href="#xc-find"]');
  if (jump) {
    jump.hidden = false;
    jump.addEventListener('click', () => query.focus({preventScroll:true}));
  }
  render();
}
