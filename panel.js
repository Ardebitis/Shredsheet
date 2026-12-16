// Shredsheet Career: control panel
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString();
const starStr = n => n >= 6 ? '★★★★★ gold' : '★'.repeat(n) + '☆'.repeat(5 - n);

let index = loadIndex();
let P = null;            // active profile
let tab = 'band';
const ui = { search: '', filter: 'playable', tier: 'all', area: 'all', onlyUndownloaded: false, ignoreRules: false, view: 'map', city: '' };

// ---------- profiles ----------
function ensureProfile() {
  if (index.active) P = loadProfile(index.active);
  if (!P && index.profiles.length) { index.active = index.profiles[0].id; P = loadProfile(index.active); }
  if (!P) createProfile('My Band');
}
function createProfile(name) {
  P = newProfile(name);
  index.profiles.push({ id: P.id, band: P.band });
  index.active = P.id;
  saveProfile(P); saveIndex(index);
}
function save() {
  saveProfile(P);
  const entry = index.profiles.find(x => x.id === P.id);
  if (entry) entry.band = P.band;
  saveIndex(index);
  renderHeader();
  LIVE.queue(P);
}
function switchProfile(id) { index.active = id; saveIndex(index); P = loadProfile(id); mapState.vb = null; ui.city = ''; render(); }

// ---------- header ----------
function renderHeader() {
  const fans = totalFans(P);
  const f = fameFor(fans);
  const pct = Math.max(0, Math.min(100, (fans - f.base) / (f.nextAt - f.base) * 100));
  $('#fame').innerHTML = `
    <span class="tier t-${TIER_NAMES[f.idx]}">${esc(f.label)}</span>
    <div><div class="fans"><b>${fmt(fans)}</b> fans · <b class="${P.cash < 0 ? 'neg' : 'cash'}">${money(P.cash)}</b></div><div class="bar"><i style="width:${pct}%"></i></div>
    <div class="muted">${fmt(f.nextAt - fans)} to ${esc(f.next)}</div></div>`;
  const sel = $('#profileSelect');
  if (sel) sel.innerHTML = index.profiles.map(x => `<option value="${x.id}" ${x.id === P.id ? 'selected' : ''}>${esc(x.band || 'Untitled band')}</option>`).join('');
}

// ---------- tabs ----------
function render() {
  document.body.classList.toggle('ch', !!P.cloneHero);
  if (P.cloneHero && tab === 'rewards') tab = 'owned';
  const ownedTab = document.querySelector('#tabs [data-tab="owned"]');
  if (ownedTab) ownedTab.textContent = P.cloneHero ? 'Song library' : 'Owned songs';
  renderHeader();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  ({ band: renderBand, venues: renderVenues, cash: renderCash, gear: renderGear, rewards: renderRewards, owned: renderOwned, settings: renderStream })[tab]();
}

function usCityOptions(selected) {
  const byState = {};
  DATA.cities.filter(c => !c.world).forEach(c => { (byState[c.state] = byState[c.state] || []).push(c); });
  return '<option value="">Choose a home city…</option>' + Object.keys(byState).map(st =>
    byState[st].map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('')).join('');
}
function worldCityOptions(selected) {
  return '<option value="">Choose a foreign city…</option>' + DATA.cities.filter(c => c.world && !c.elite)
    .map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}

function renderBand() {
  const home = homeOf(P);
  const fans = totalFans(P);
  const rows = VENUE_TIERS.map(t => {
    const vs = DATA.venues.filter(v => v.fame === t);
    const done = vs.filter(v => P.records[v.id]);
    return `<tr><td><span class="badge t-${t}">${t}</span></td><td class="num">${vs.length}</td><td class="num">${done.length}</td><td class="num">${fmt(done.reduce((s, v) => s + venueFans(v, P.records[v.id]), 0))}</td></tr>`;
  }).join('');
  const chFans = P.challengeLog.reduce((s, c) => s + c.fans, 0);
  $('#main').innerHTML = `
    <h2>Your band</h2>
    <p class="lead">Set up your band once. The venue list, bonus stars and gear bonuses all follow from what you choose here. Gear pays off on whatever instrument you (member 1) play.</p>
    <div class="grid2">
      <div class="card">
        <div class="field"><label for="bandName">Band name</label><input type="text" id="bandName" value="${esc(P.band)}" maxlength="60"></div>
        <div class="field"><label for="homeCity">Home city</label><select id="homeCity">${usCityOptions(P.homeCity)}</select></div>
        <div class="row muted" style="font-size:13px">
          <span>Home Van Region: <b>${esc(home ? (home.van || 'None (Plane only)') : '—')}</b></span>
          <span>Home Bus Region: <b>${esc(home ? (home.bus || 'None (Plane only)') : '—')}</b></span>
        </div>
      </div>
      <div class="card">
        <table>
          <thead><tr><th>Tier</th><th class="num">Venues</th><th class="num">Played</th><th class="num">Fans earned</th></tr></thead>
          <tbody>${rows}
          ${P.challengeLog.length ? `<tr><td>Challenges (retired)</td><td></td><td class="num">${P.challengeLog.length}</td><td class="num">${fmt(chFans)}</td></tr>` : ''}
          <tr><td><b>Total</b></td><td class="num">${DATA.venues.length}</td><td class="num">${Object.keys(P.records).length}</td><td class="num"><b>${fmt(fans)}</b></td></tr></tbody>
        </table>
      </div>
    </div>
    <h3>Members</h3>
    <div class="card">
      <table class="members">
        <thead><tr><th>Member</th><th>Name</th><th>Instrument</th><th>Class</th><th>Ability</th></tr></thead>
        <tbody>${P.members.map((m, i) => {
          const c = classByName[m.cls];
          const ability = c ? (i === 0 ? c.player : c.standin) : '';
          const dual = m.cls === 'Dual Citizenship' ? `<select data-m="${i}" data-k="dualCity" style="margin-top:6px">${worldCityOptions(m.dualCity)}</select>` : '';
          return `<tr>
            <td><b>${i === 0 ? 'You' : 'Stand-in ' + i}</b></td>
            <td><input type="text" data-m="${i}" data-k="name" value="${esc(m.name)}" maxlength="40" placeholder="${i === 0 ? 'Your name' : 'Name'}"></td>
            <td><select data-m="${i}" data-k="instrument"><option value="">—</option>${INSTRUMENTS.map(x => `<option ${x === m.instrument ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
            <td><select data-m="${i}" data-k="cls"><option value="">No class</option>${DATA.classes.map(x => `<option ${x.name === m.cls ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${dual}</td>
            <td class="ability">${c ? `<b>${i === 0 ? 'As the player' : 'As a stand-in'}:</b> ${esc(ability)}` : '<span class="muted">Pick a class</span>'}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>`;
  $('#bandName').addEventListener('change', e => { P.band = e.target.value.trim() || 'Untitled band'; save(); });
  $('#homeCity').addEventListener('change', e => { P.homeCity = e.target.value; save(); renderBand(); });
  document.querySelectorAll('.members [data-m]').forEach(el => el.addEventListener('change', e => {
    const m = P.members[+e.target.dataset.m];
    m[e.target.dataset.k] = e.target.value;
    if (e.target.dataset.k === 'cls' && m.cls !== 'Dual Citizenship') m.dualCity = '';
    save(); renderBand();
  }));
}

// ---------- venues ----------
function venueMatches(v, a, rec, q) {
  const city = cityById[v.city];
  if (ui.filter === 'playable' && !(a.ok || ui.ignoreRules)) return false;
  if (ui.filter === 'done' && !rec) return false;
  if (ui.filter === 'todo' && rec) return false;
  if (ui.tier !== 'all' && v.fame !== ui.tier) return false;
  if (q && !(v.name + ' ' + v.loc + ' ' + city.name + ' ' + v.reward + ' ' + v.req).toLowerCase().includes(q)) return false;
  return true;
}
function renderVenues() {
  const fame = fameFor(totalFans(P));
  const q = ui.search.trim().toLowerCase();
  const areaOf = c => c.world ? c.continent + ' (abroad)' : c.bus || 'Alaska & Hawaii';
  const areas = [...new Set(DATA.cities.map(areaOf))];
  const all = DATA.venues.map(v => ({ v, a: access(v, P, fame), rec: P.records[v.id] }));
  const list = all.filter(({ v, a, rec }) => venueMatches(v, a, rec, q) && (ui.view === 'map' || ui.area === 'all' || areaOf(cityById[v.city]) === ui.area));
  const groups = [];
  for (const it of list) {
    const g = groups[groups.length - 1];
    if (g && g.city === it.v.city) g.items.push(it); else groups.push({ city: it.v.city, items: [it] });
  }
  const listHtml = groups.length ? groups.map(g => {
    const c = cityById[g.city];
    return `<section class="city"><div class="city-head"><h3>${esc(c.name)}</h3><span class="muted">${esc(cityRegionText(c))}</span></div>
    <div class="venues">${g.items.map(venueCard).join('')}</div></section>`;
  }).join('') : `<div class="empty">No venues match. ${ui.filter === 'playable' ? 'Try "All venues" to browse the whole map.' : ''}</div>`;
  $('#main').innerHTML = `
    <h2>Venues</h2>
    <p class="lead">${homeOf(P) ? `You're at <b>${esc(fame.label)}</b> tier. "Playable now" shows every venue your band can book.${cityById[P.lastCity] && P.lastCity !== P.homeCity ? ` Your band is in <b>${esc(cityById[P.lastCity].name)}</b> from your last gig, so venues there need no travel.` : ''}` : 'Pick a home city on the Band tab to see which venues you can play.'}</p>
    <div class="filters">
      <div class="seg" role="group" aria-label="View">
        <button class="${ui.view === 'map' ? 'on' : ''}" data-view="map">Map</button><button class="${ui.view === 'list' ? 'on' : ''}" data-view="list">List</button>
      </div>
      <input type="search" id="vSearch" placeholder="Search venues, cities, rewards…" value="${esc(ui.search)}">
      <select id="vFilter">
        ${[['playable', 'Playable now'], ['all', 'All venues'], ['todo', 'Not completed'], ['done', 'Completed']].map(([k, l]) => `<option value="${k}" ${ui.filter === k ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <select id="vTier"><option value="all">All tiers</option>${VENUE_TIERS.map(t => `<option ${ui.tier === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${ui.view === 'list' ? `<select id="vArea"><option value="all">All areas</option>${areas.map(a => `<option ${ui.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}
      <span class="muted">${list.length} venue${list.length === 1 ? '' : 's'}${ui.view === 'map' ? (n => ' in ' + n + (n === 1 ? ' city' : ' cities'))(new Set(list.map(x => x.v.city)).size) : ''}</span>
    </div>
    ${ui.view === 'map' ? mapHtml() : listHtml}`;
  $('#vSearch').addEventListener('input', e => { ui.search = e.target.value; debounceVenues(); });
  $('#vFilter').addEventListener('change', e => { ui.filter = e.target.value; renderVenues(); });
  $('#vTier').addEventListener('change', e => { ui.tier = e.target.value; renderVenues(); });
  if ($('#vArea')) $('#vArea').addEventListener('change', e => { ui.area = e.target.value; renderVenues(); });
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { ui.view = b.dataset.view; renderVenues(); }));
  if (ui.view === 'map') initMap(all, list, fame);
  bindVenueButtons($('#main'));
}
function bindVenueButtons(root) {
  // the map's city panel sits inside #main, so skip buttons that already have a handler
  const fresh = sel => [...root.querySelectorAll(sel)].filter(b => !b.dataset.bound && (b.dataset.bound = '1'));
  fresh('[data-play]').forEach(b => b.addEventListener('click', () => openPlay(b.dataset.play)));
  fresh('[data-now]').forEach(b => b.addEventListener('click', () => {
    if (P.nowPlaying === b.dataset.now) { P.nowPlaying = ''; save(); render(); }
    else bookShow(b.dataset.now);
  }));
}
// Booking a show (confirm, then maybe roll a random event)
async function bookShow(id) {
  const v = venueById[id];
  const st = eventSettings(P);
  const rolled = P.rolled && id in P.rolled;
  const note = rolled ? (P.rolled[id] ? 'This show already has a random event waiting for it.' : '')
    : st.eventChance > 0 ? `Once you book it, there's a ${st.eventChance}% chance of a random event.` : '';
  if (!await ask({ title: `Book ${v.name}?`, text: `${v.loc} · ${setLength(P, v)}-song set. ${note}`.trim(), ok: 'Book it' })) return false;
  P.nowPlaying = id;
  const ev = rollEvent(P, v);
  save(); render();
  if (ev && !rolled) await showEvent(v, ev);
  else toast('Show booked', v.name + (ev ? ' · ' + EVENTS.find(e => e.id === ev.id).name : ''));
  return true;
}
function showEvent(v, ev) {
  const d = EVENTS.find(e => e.id === ev.id);
  return ask({ title: '🎲 Random event: ' + d.name, text: eventText(ev), ok: "Let's play", cancel: false });
}
function eventBox(v) {
  const ev = activeEvent(P, v); if (!ev) return '';
  const d = EVENTS.find(e => e.id === ev.id);
  return `<div class="event-box ${d.kind}"><b>🎲 ${esc(d.name)}</b> ${esc(eventText(ev))}</div>`;
}

function cityRegionText(c) { return c.world ? c.continent : [c.van, c.bus].filter(Boolean).join(' · ') || 'No region'; }

// ---------- map ----------
const REGION_FILL = { East: '#3b3358', Midwest: '#26425a', South: '#4b3628', West: '#284637' };
function boxFor(ids, pad = 60) {
  const pts = ids.map(id => MAP.cities[id]).filter(Boolean);
  if (!pts.length) return [0, 40, MAP.w, MAP.h - 80];
  let x0 = Math.min(...pts.map(p => p[0])) - pad, x1 = Math.max(...pts.map(p => p[0])) + pad;
  let y0 = Math.min(...pts.map(p => p[1])) - pad, y1 = Math.max(...pts.map(p => p[1])) + pad;
  const minW = 160; if (x1 - x0 < minW) { const cx = (x0 + x1) / 2; x0 = cx - minW / 2; x1 = cx + minW / 2; }
  return [x0, y0, x1 - x0, y1 - y0];
}
function mapPresets() {
  const home = homeOf(P);
  const fame = fameFor(totalFans(P));
  const ids = f => DATA.cities.filter(f).map(c => c.id);
  const presets = [];
  if (home) {
    const inReach = fame.idx >= 2 && home.bus ? ids(c => c.bus === home.bus) : fame.idx >= 1 && home.van ? ids(c => c.van === home.van) : [home.id];
    presets.push(['home', 'My region', boxFor(inReach, 50)]);
  }
  presets.push(['na', 'North America', boxFor(ids(c => c.continent === 'North America' && !['anchorage-ak', 'honolulu-hi'].includes(c.id)), 40)]);
  presets.push(['eu', 'Europe', boxFor(ids(c => c.continent === 'Europe'), 40)]);
  presets.push(['ap', 'Asia-Pacific', boxFor(ids(c => (c.continent === 'Asia' || c.continent === 'Oceania') && c.id !== 'dubai-uae' && c.id !== 'mumbai-india'), 60)]);
  presets.push(['af', 'Africa & Middle East', boxFor(ids(c => c.continent === 'Africa' || c.id === 'dubai-uae' || c.id === 'mumbai-india'), 80)]);
  presets.push(['sa', 'South America', boxFor(ids(c => c.continent === 'South America'), 80)]);
  presets.push(['world', 'World', [0, 40, MAP.w, MAP.h - 80]]);
  return presets;
}
function mapHtml() {
  const home = homeOf(P);
  const fame = fameFor(totalFans(P));
  const reach = s => home && ((fame.idx === 1 && home.van && s.van === home.van) || (fame.idx === 2 && home.bus && s.bus === home.bus) || fame.idx >= 3);
  return `<div class="mapwrap">
    <div class="mapbox">
      <div class="map-tools">${mapPresets().map(([k, l]) => `<button class="ghost small" data-preset="${k}">${esc(l)}</button>`).join('')}
        <span class="spacer"></span><button class="ghost small" id="zoomIn" aria-label="Zoom in">+</button><button class="ghost small" id="zoomOut" aria-label="Zoom out">−</button></div>
      <svg id="worldmap" viewBox="0 40 ${MAP.w} ${MAP.h - 80}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="World map of venue cities">
        <rect x="-5000" y="-5000" width="12000" height="12000" fill="#0a0b10"/>
        <path d="${MAP.land}" fill="#262a3c"/>
        <g>${MAP.states.map(s => `<path d="${s.d}" fill="${REGION_FILL[s.bus] || '#23273a'}" class="${reach(s) ? 'reach' : 'state'}"/>`).join('')}</g>
        <path d="${MAP.borders}" fill="none" stroke="#0b0c11" stroke-width=".7" vector-effect="non-scaling-stroke"/>
        <g id="markers"></g>
      </svg>
      <div class="legend"><span><i class="dot gold"></i>Venues to play</span><span><i class="dot green"></i>All cleared</span><span><i class="dot part"></i>Cleared what you can</span><span><i class="dot grey"></i>Locked</span><span><i class="dot here"></i>Where your band is</span><span><i class="dot elite"></i>Elite venue</span><span class="muted">Scroll or use +/− to zoom, drag to move. Tinted states are within reach.</span></div>
    </div>
    <aside class="citypanel" id="cityPanel"></aside>
  </div>`;
}
let mapState = { vb: null };
function initMap(all, list, fame) {
  const svg = $('#worldmap');
  const presets = mapPresets();
  if (!mapState.vb) mapState.vb = (presets.find(p => p[0] === (fame.idx >= 3 ? 'world' : 'home')) || presets[presets.length - 1])[2].slice();
  const matchedByCity = {};
  for (const it of list) (matchedByCity[it.v.city] = matchedByCity[it.v.city] || []).push(it);
  const byCity = {};
  for (const it of all) (byCity[it.v.city] = byCity[it.v.city] || []).push(it);
  const info = DATA.cities.map(c => {
    const its = byCity[c.id] || [];
    const todo = its.filter(x => x.a.ok && !x.rec).length;
    const done = its.filter(x => x.rec).length;
    const state = done === its.length ? 'green' : todo ? 'gold' : done ? 'part' : 'grey';
    return { c, todo, done, total: its.length, state, match: (matchedByCity[c.id] || []).length };
  });
  const draw = () => {
    if (!svg.isConnected) { if (mapState.ro) mapState.ro.disconnect(); return; }
    const [x, y, w, h] = mapState.vb;
    svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    const rect = svg.getBoundingClientRect();
    const upp = Math.max(w / Math.max(200, rect.width || 900), h / Math.max(100, rect.height || 450)); // user units per screen pixel
    const showLabels = w < 900;
    // Labels: place greedily in screen space, trying right, left, above, below; skip if they'd overlap.
    const placed = info.filter(o => o.match || o.c.id === ui.city).map(o => { const [x, y] = MAP.cities[o.c.id]; const r = 7 * upp; return [x - r, y - r, x + r, y + r]; });
    const order = info.slice().sort((a, b) => (b.c.id === ui.city) - (a.c.id === ui.city) || (b.match > 0) - (a.match > 0) || b.todo - a.todo);
    const labelFor = {};
    if (showLabels) for (const o of order) {
      if (!o.match && o.c.id !== ui.city) continue;
      const [cx, cy] = MAP.cities[o.c.id];
      const short = o.c.name.split(',')[0].replace(' & Burlington', '');
      const tw = short.length * 7 * upp, th = 13 * upp, gap = 10 * upp;
      const tries = [[cx + gap, cy + 4 * upp, 'start'], [cx - gap, cy + 4 * upp, 'end'], [cx, cy - gap, 'middle'], [cx, cy + gap + th * .8, 'middle']];
      for (const [tx, ty, anchor] of tries) {
        const x0 = anchor === 'start' ? tx : anchor === 'end' ? tx - tw : tx - tw / 2;
        const box = [x0, ty - th * .8, x0 + tw, ty + th * .2];
        const own = (() => { const r = 7 * upp; return [cx - r, cy - r, cx + r, cy + r]; })();
        if (placed.some(b => !(b[0] === own[0] && b[1] === own[1]) && !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
        placed.push(box); labelFor[o.c.id] = { tx, ty, anchor, short }; break;
      }
    }
    $('#markers').innerHTML = info.map(o => {
      const [cx, cy] = MAP.cities[o.c.id];
      const dim = !o.match;
      const r = (dim ? 3.5 : 6) * upp;
      const sel = ui.city === o.c.id;
      const L = labelFor[o.c.id];
      const here = o.c.id === P.lastCity;
      return `<g class="marker ${o.state} ${o.c.elite ? 'elite' : ''} ${dim ? 'dim' : ''} ${sel ? 'sel' : ''}" data-city="${o.c.id}" tabindex="0" role="button" aria-label="${esc(o.c.name)}: ${o.todo} to play, ${o.done} of ${o.total} cleared">
        <title>${esc(o.c.name)}: ${o.todo} to play, ${o.done}/${o.total} cleared</title>
        ${here ? `<circle class="here" cx="${cx}" cy="${cy}" r="${r * (sel ? 1.6 : 1) + 5 * upp}" stroke-width="${2 * upp}" stroke-dasharray="${3 * upp} ${2 * upp}"/>` : ''}
        <circle cx="${cx}" cy="${cy}" r="${r * (sel ? 1.6 : 1)}" stroke-width="${1.5 * upp}"/>
        ${o.todo && !dim && showLabels ? `<text x="${cx}" y="${cy + 3.5 * upp * (sel ? 1.3 : 1)}" font-size="${9 * upp * (sel ? 1.3 : 1)}" class="count">${o.todo}</text>` : ''}
        ${L ? `<text x="${L.tx}" y="${L.ty}" font-size="${12 * upp}" text-anchor="${L.anchor}" class="label">${esc(L.short)}</text>` : ''}
      </g>`;
    }).join('');
  };
  const toSvg = (cx, cy) => { const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  const zoomAt = (f, px, py) => {
    let [x, y, w, h] = mapState.vb;
    const nw = Math.min(MAP.w * 1.2, Math.max(40, w * f)), nh = h * nw / w;
    if (px === undefined) { px = x + w / 2; py = y + h / 2; }
    mapState.vb = [px - (px - x) * nw / w, py - (py - y) * nh / h, nw, nh];
    draw();
  };
  svg.addEventListener('wheel', e => { e.preventDefault(); const p = toSvg(e.clientX, e.clientY); zoomAt(e.deltaY > 0 ? 1.2 : 1 / 1.2, p.x, p.y); }, { passive: false });
  let drag = null;
  svg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, vb: mapState.vb.slice(), moved: false }; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    const rect = svg.getBoundingClientRect();
    const upp = Math.max(drag.vb[2] / rect.width, drag.vb[3] / rect.height);
    mapState.vb = [drag.vb[0] - dx * upp, drag.vb[1] - dy * upp, drag.vb[2], drag.vb[3]];
    draw();
  });
  svg.addEventListener('pointerup', e => {
    const wasDrag = drag && drag.moved; drag = null;
    if (wasDrag) return;
    const m = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-city]');
    if (m) selectCity(m.dataset.city);
  });
  svg.addEventListener('keydown', e => { const m = e.target.closest && e.target.closest('[data-city]'); if (m && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectCity(m.dataset.city); } });
  const selectCity = id => { ui.city = id; draw(); renderCityPanel(all, fame); };
  document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => { mapState.vb = presets.find(p => p[0] === b.dataset.preset)[2].slice(); draw(); }));
  $('#zoomIn').addEventListener('click', () => zoomAt(1 / 1.4));
  $('#zoomOut').addEventListener('click', () => zoomAt(1.4));
  draw();
  renderCityPanel(all, fame);
  if (mapState.ro) mapState.ro.disconnect();
  mapState.ro = new ResizeObserver(() => draw());
  mapState.ro.observe(svg);
}
function renderCityPanel(all, fame) {
  const panel = $('#cityPanel');
  const c = cityById[ui.city];
  if (!c) {
    const todoCities = DATA.cities.filter(ci => all.some(x => x.v.city === ci.id && x.a.ok && !x.rec));
    panel.innerHTML = `<h3 style="margin-top:0">Pick a city</h3><p class="muted">Click a marker to see its venues. Gold cities have venues you can play right now.</p>
      ${todoCities.length ? `<div class="chips">${todoCities.slice(0, 40).map(ci => `<button class="ghost small" data-pick="${ci.id}">${esc(ci.name)}</button>`).join('')}</div>` : ''}`;
    panel.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      ui.city = b.dataset.pick;
      const [x, y] = MAP.cities[ui.city]; const w = Math.min(mapState.vb[2], 500);
      mapState.vb = [x - w / 2, y - w * 0.27, w, w * 0.54];
      renderVenues();
    }));
    return;
  }
  const its = all.filter(x => x.v.city === c.id);
  panel.innerHTML = `<div class="row"><h3 style="margin:0">${esc(c.name)}</h3><span class="spacer"></span><button class="ghost small" id="closeCity" aria-label="Close">✕</button></div>
    <div class="muted" style="font-size:13px;margin-bottom:10px">${esc(cityRegionText(c))} · ${its.filter(x => x.rec).length}/${its.length} cleared</div>
    <div class="venues one">${its.map(venueCard).join('')}</div>`;
  $('#closeCity').addEventListener('click', () => { ui.city = ''; renderVenues(); });
  bindVenueButtons(panel);
}
let vTimer;
function debounceVenues() { clearTimeout(vTimer); vTimer = setTimeout(() => { const pos = $('#vSearch').selectionStart; renderVenues(); const s = $('#vSearch'); s.focus(); s.setSelectionRange(pos, pos); }, 200); }

function venueCard({ v, a, rec }) {
  const playable = a.ok || ui.ignoreRules;
  const status = rec
    ? `<div class="status ok">Best: ${rec.stars} stars + ${rec.bonus} bonus = ${fmt(venueFans(v, rec))} fans</div>`
    : `<div class="status ${a.ok ? 'ok' : ''}">${a.ok ? '✓ ' : '🔒 '}${esc(a.why)}</div>`;
  return `<article class="venue ${playable ? '' : 'locked'} ${rec ? 'done' : ''} ${P.nowPlaying === v.id ? 'playing' : ''}">
    <div class="row"><span class="badge t-${v.fame}">${v.fame}</span><span class="name">${esc(v.name)}</span></div>
    <div class="muted" style="font-size:12px">${esc(v.loc)}${v.cap ? ' · ~' + fmt(v.cap) + ' capacity' : ''}</div>
    <div class="req"><b>${v.len}-song set:</b> ${esc(v.req)}</div>
    ${v.fame === 'Elite' ? `<div class="reward">💰 Elite show: cash and fans only, no song</div>` : P.cloneHero ? '' : `<div class="reward">🎵 ${esc(v.reward)}<span class="era">${esc(v.era)}</span><span class="era">${esc(v.type)}</span></div>${rewardSongs(v) ? `<details class="songs-peek"><summary>${v.songs.length} songs</summary><ol class="songlist">${v.songs.map(s => `<li>${songLabel(s)}</li>`).join('')}</ol></details>` : ''}`}
    ${travelLine(v)}
    ${eventBox(v)}
    ${status}
    ${v.notes ? `<details><summary>Notes</summary>${esc(v.notes)}</details>` : ''}
    <div class="actions">
      <button class="primary small" data-play="${v.id}" ${playable ? '' : 'disabled'}>Record a set</button>
      <button class="ghost small" data-now="${v.id}">${P.nowPlaying === v.id ? 'Cancel booking' : 'Book this show'}</button>
    </div>
  </article>`;
}

function travelLine(v) {
  if (!homeOf(P)) return '';
  const t = travelCost(v, P);
  return `<div class="muted" style="font-size:12px">${t.cost ? '🚐 ' + esc(t.label) + ': ' + money(t.cost) : '🏠 ' + esc(t.label)}</div>`;
}

// ---------- play dialog ----------
let play = null;
async function openPlay(id) {
  const v = venueById[id];
  if (P.nowPlaying !== id && !(await bookShow(id))) return;
  const n = setLength(P, v);
  play = { v, songs: Array.from({ length: n }, () => ({ stars: 5, fc: false, solos: 0 })), adjust: 0 };
  P.nowPlaying = id; save();
  renderPlay();
  $('#playDialog').showModal();
}
function renderPlay() {
  const { v, songs } = play;
  const lines = computeBonuses(P, v, songs);
  const stars = songs.reduce((s, x) => s + x.stars, 0);
  const bonus = Math.max(0, lines.reduce((s, l) => s + l.amount, 0) + play.adjust);
  const rate = rateFor(v.fame);
  const rec = P.records[v.id];
  const oldTotal = rec ? rec.stars + rec.bonus : 0;
  const gain = Math.max(0, stars + bonus - oldTotal) * rate;
  const cash = gigCash(P, v, songs);
  const armed = ECONOMY.boosts.filter(b => P.boosts[b.id]);
  const boostNote = armed.length ? `<div class="note"><b>Boosts for this gig:</b> ${armed.map(b => esc(b.name) + (b.needsClass ? ' (' + esc(P.boosts[b.id]) + ')' : '')).join(', ')}.
    ${P.boosts.bribe ? ' Bribe the booker: one song may ignore the setlist requirement.' : ''}${P.boosts.pyro && tierIdx(v.fame) < 2 ? ' Pyro and lights waits for a Bus or Plane gig.' : ''}</div>` : '';
  const wild = P.members.map((m, i) => ({ m, i })).filter(x => x.m.cls === 'Wildcard');
  const fame = fameFor(totalFans(P));
  const wildNote = wild.map(({ m, i }) => {
    if (i === 0) return `<div class="note"><b>Wildcard (you):</b> once per setlist, one song may ignore the setlist requirement.</div>`;
    const used = (P.wildcardUses[i] || []).includes(fame.key);
    return `<div class="note"><b>Wildcard (${esc(m.name || 'Stand-in ' + i)}):</b> once per Fame tier, one song may ignore the setlist requirement.
      ${used ? `<span class="muted">Already used at ${esc(fame.label)}.</span>` : `<button class="small ghost" id="useWild" data-i="${i}">Use it for this set</button>`}</div>`;
  }).join('');
  const gearNow = activeGear(P), need = gearNeeds(gearNow);
  const gearNote = gearNow ? `<div class="note"><b>Gear: ${esc(gearNow.name)}.</b> ${esc(gearRuleText(gearNow))}.${P.cloneHero && need.genre ? ' ' + CH_GENRE_NOTE : ''}</div>` : '';
  const ev = activeEvent(P, v);
  const rowLabel = i => {
    if (!ev || !ev.songs.length) return '';
    if (ev.id === 'shuffle' && ev.songs[i]) return ev.songs[i];
    if (ev.id === 'opener' && i === 0) return ev.songs[0];
    if (ev.id === 'encore' && i === songs.length - 1) return ev.songs[0];
    return '';
  };
  $('#playDialog').innerHTML = `
    <div class="dlg-head"><span class="badge t-${v.fame}">${v.fame}</span><b>${esc(v.name)}</b><span class="muted">${esc(v.loc)}</span></div>
    <div class="dlg-body">
      ${eventBox(v)}
      <div class="req"><b>${songs.length}-song set:</b> ${ev && ev.id === 'shuffle' ? '<s>' + esc(v.req) + '</s> Waived tonight: Shuffle night picks the songs.' : esc(v.req)}</div>
      ${P.cloneHero && v.fame !== 'Elite' ? '' : `<div class="reward" style="color:var(--gold-2)">${v.fame === 'Elite' ? 'Elite show: no song, just cash and fans' : `Reward: ${esc(v.reward)} <span class="era">${esc(v.era)}</span>`}</div>`}
      ${wildNote}${boostNote}${gearNote}
      <table class="songs" style="margin-top:12px">
        <thead><tr><th>Song</th>${need.genre ? '<th>Genre</th>' : ''}${need.diff ? '<th>Your part</th>' : ''}<th>Stars</th><th>Full combo</th><th>Solos at 100%</th></tr></thead>
        <tbody>${songs.map((s, i) => `<tr>
          <td>${i + 1}${rowLabel(i) ? ` <span class="row-song">${esc(rowLabel(i).t)} <span class="muted">– ${esc(rowLabel(i).a)}</span></span>` : ''}</td>
          ${need.genre ? `<td><select data-s="${i}" data-k="genre" aria-label="Genre of song ${i + 1}"><option value="">Genre…</option>${GENRES.map(g => `<option ${s.genre === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></td>` : ''}
          ${need.diff ? `<td><select data-s="${i}" data-k="diff" aria-label="Difficulty of your part in song ${i + 1}"><option value="">Dots…</option>${DIFFS.map((d, k) => `<option value="${k}" ${String(s.diff) === String(k) ? 'selected' : ''}>${k} · ${d}</option>`).join('')}</select></td>` : ''}
          <td><select data-s="${i}" data-k="stars">${[0, 1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${s.stars === n ? 'selected' : ''}>${n === 6 ? 'Gold (6)' : n + ' star' + (n === 1 ? '' : 's')}</option>`).join('')}</select></td>
          <td><input type="checkbox" data-s="${i}" data-k="fc" ${s.fc ? 'checked' : ''} aria-label="Full combo on song ${i + 1}"></td>
          <td><input type="number" min="0" max="20" data-s="${i}" data-k="solos" value="${s.solos}" aria-label="Solos at 100% on song ${i + 1}"></td>
        </tr>`).join('')}</tbody>
      </table>
      <div class="row" style="margin-top:8px"><button class="ghost small" id="addSong">+ Song</button><button class="ghost small" id="delSong" ${songs.length <= 1 ? 'disabled' : ''}>− Song</button>
        <span class="muted" style="font-size:12px">Only change the song count if the venue's rules allow it.</span></div>
      <div class="summary">
        <div class="stat"><div class="k">Stars</div><div class="v">${stars}</div></div>
        <div class="stat"><div class="k">Bonus stars</div><div class="v">${bonus}</div></div>
        <div class="stat"><div class="k">Total × ${rate}</div><div class="v">${fmt((stars + bonus) * rate)}</div></div>
        <div class="stat"><div class="k">New fans</div><div class="v" style="color:var(--ok)">+${fmt(gain)}</div></div>
      </div>
      ${rec ? `<div class="muted" style="font-size:13px">Your best here: ${rec.stars} + ${rec.bonus} = ${oldTotal}. Replays only pay for improvement.</div>` : ''}
      <h3 style="margin-top:14px">Bonus stars</h3>
      ${lines.length ? `<ul class="lines">${lines.map(l => `<li><b>+${l.amount}</b> ${esc(l.cls)} ${l.role === 'boost' ? '(boost)' : l.role === 'event' ? '(event)' : l.role === 'gear' ? '(gear)' : `(${esc(l.who)}, ${l.role})`}: ${esc(l.why)}</li>`).join('')}</ul>` : '<p class="muted">No classes set. Add them on the Band tab.</p>'}
      <h3 style="margin-top:14px">Cash</h3>
      <table class="cashtable"><tbody>
        <tr><td>Ticket sales: ~${fmt(cash.cap)} capacity × ${Math.round(cash.fill * 100)}% full${cash.draw < 5 ? ` (draw counts up to ${cash.draw}★ a song)` : ''} × $${ECONOMY.cutPerTicket[v.fame]}${cash.soldOut ? ' + ' + Math.round(ECONOMY.soldOutBonus * 100) + '% sold-out bonus' : ''}${cash.repeat ? ' × ' + Math.round(ECONOMY.repeatShowRate * 100) + '% (repeat show)' : ''}</td><td class="num">${money(cash.tickets)}</td></tr>
        ${cash.lostToDraw > 0 ? `<tr><td colspan="2" class="muted" style="font-size:12px">A maxed-out ticket draw would have sold ${money(cash.lostToDraw)} more. Upgrades are on the Cash tab.</td></tr>` : ''}
        ${cash.eventCash ? `<tr><td>${esc(cash.eventLabel)} (event)</td><td class="num ${cash.eventCash < 0 ? 'neg' : ''}">${money(cash.eventCash)}</td></tr>` : ''}
        ${cash.merch ? `<tr><td>Merch table</td><td class="num">${money(cash.merch)}</td></tr>` : ''}
        <tr><td>${esc(cash.travelLabel)}</td><td class="num">${cash.travel ? money(-cash.travel) : '$0'}</td></tr>
        <tr><td><b>Net</b></td><td class="num"><b class="${cash.net < 0 ? 'neg' : 'cash'}">${money(cash.net)}</b></td></tr>
      </tbody></table>
      <div class="row" style="margin-top:10px"><label for="adj" class="muted">Manual adjustment</label><input type="number" id="adj" value="${play.adjust}" style="width:80px"><span class="muted" style="font-size:12px">For house rules or corrections.</span></div>
    </div>
    <div class="dlg-foot"><button class="ghost" id="cancelPlay">Cancel</button><span class="spacer"></span><button class="primary" id="savePlay">Save set</button></div>`;
  const d = $('#playDialog');
  d.querySelectorAll('[data-s]').forEach(el => el.addEventListener('change', e => {
    const s = play.songs[+e.target.dataset.s], k = e.target.dataset.k;
    s[k] = k === 'fc' ? e.target.checked : k === 'genre' ? e.target.value : k === 'diff' ? (e.target.value === '' ? '' : Number(e.target.value)) : Math.max(0, parseInt(e.target.value, 10) || 0);
    renderPlay();
  }));
  $('#addSong').addEventListener('click', () => { play.songs.push({ stars: 5, fc: false, solos: 0 }); renderPlay(); });
  $('#delSong').addEventListener('click', () => { play.songs.pop(); renderPlay(); });
  $('#adj').addEventListener('change', e => { play.adjust = parseInt(e.target.value, 10) || 0; renderPlay(); });
  $('#cancelPlay').addEventListener('click', () => d.close());
  const uw = $('#useWild');
  if (uw) uw.addEventListener('click', () => { const i = uw.dataset.i; (P.wildcardUses[i] = P.wildcardUses[i] || []).push(fame.key); save(); renderPlay(); });
  $('#savePlay').addEventListener('click', () => {
    const res = recordSet(P, v, play.songs, play.adjust);
    save(); d.close();
    if (res.firstClear && P.cloneHero && v.fame !== 'Elite') toast('Venue cleared!', `${v.name}, ${v.loc}`);
    else if (res.firstClear) toast(v.fame === 'Elite' ? 'Elite show complete!' : 'New song unlocked!', v.fame === 'Elite' ? `${v.name}, ${v.loc}` : `${v.reward} (${v.era})`);
    toast(res.improved ? `+${fmt(res.fansGained)} fans` : 'No new fans', res.improved ? `${v.name}: ${res.newTotal} total stars` : `Your best here is still ${res.oldTotal}.`);
    toast(`${money(res.cash.net)} cash`, res.cash.travel ? `After ${money(res.cash.travel)} for ${res.cash.travelLabel.toLowerCase()}` : 'No travel costs');
    if (res.fameAfter.key !== res.fameBefore.key) toast('Tier up!', `You're now ${res.fameAfter.label}.`);
    render();
  });
}

// ---------- cash & boosts ----------
function drawCard() {
  const cur = drawStars(P), next = nextDraw(P), lvl = P.drawLevel || 0;
  const steps = [{ name: 'Starting draw', stars: ECONOMY.drawStart, price: 0 }, ...ECONOMY.drawLevels];
  return `<div class="card draw" style="margin-bottom:18px">
    <div class="row" style="align-items:flex-start">
      <div style="flex:1;min-width:260px">
        <h3 style="margin:0 0 4px">Ticket draw: ${cur}★</h3>
        <p class="muted" style="font-size:13px;margin:0">Each song sells tickets as if it earned at most ${cur} stars. Fans aren't affected. Upgrades are permanent.</p>
      </div>
      ${next ? `<div style="text-align:right"><div><b>Next: ${esc(next.name)}</b> → ${next.stars}★</div><div class="muted" style="font-size:12px">${esc(next.text)}</div>
        <div class="row" style="justify-content:flex-end;margin-top:6px"><span class="cash">${money(next.price)}</span><button class="primary small" id="buyDraw" ${P.cash < next.price ? 'disabled' : ''}>Hire</button></div></div>`
        : '<div class="cash"><b>Maxed out</b>: full rooms and the sold-out bonus.</div>'}
    </div>
    <div class="draw-steps">${steps.map((s, i) => `<div class="draw-step ${i <= lvl ? 'done' : ''} ${i === lvl + 1 ? 'next' : ''}"><b>${s.stars}★</b><span>${esc(s.name)}</span><span class="muted">${s.price ? money(s.price) : 'Free'}</span></div>`).join('')}</div>
  </div>`;
}
function renderCash() {
  const fame = fameFor(totalFans(P));
  $('#main').innerHTML = `
    <h2>Cash &amp; boosts</h2>
    <p class="lead">Every gig pays ticket sales, minus travel when you leave your home city. Spend it on permanent ticket draw upgrades and one-gig boosts. Boost prices rise with your Fame tier.</p>
    ${drawCard()}
    <div class="grid2">
      <div class="card">
        <div class="stat" style="margin-bottom:14px"><div class="k">Cash</div><div class="v ${P.cash < 0 ? 'neg' : 'cash'}">${money(P.cash)}</div></div>
        <div class="boosts">${ECONOMY.boosts.map(b => {
          const price = boostPrice(b, fame);
          const armed = P.boosts[b.id];
          return `<div class="boost ${armed ? 'armed' : ''}">
            <div class="row"><b>${esc(b.name)}</b><span class="spacer"></span><span class="cash">${money(price)}</span></div>
            <div class="muted" style="font-size:13px">${esc(b.text)}</div>
            ${armed ? `<div class="armed-tag">✓ Ready for your next gig${b.needsClass ? ': ' + esc(armed) : ''}</div>` :
              `<div class="row">${b.needsClass ? `<select data-cls="${b.id}"><option value="">Pick a class…</option>${DATA.classes.map(c => `<option>${esc(c.name)}</option>`).join('')}</select>` : ''}
              <button class="primary small" data-buy="${b.id}" ${P.cash < price ? 'disabled' : ''}>Buy</button></div>`}
          </div>`;
        }).join('')}</div>
      </div>
      <div class="card">
        <h3 style="margin-top:0">How gigs pay</h3>
        <table><tbody>
          <tr><th>Tier</th><th class="num">Cut per ticket</th></tr>
          ${VENUE_TIERS.map(t => `<tr><td><span class="badge t-${t}">${t}</span></td><td class="num">$${ECONOMY.cutPerTicket[t]}</td></tr>`).join('')}
        </tbody></table>
        <p class="muted" style="font-size:13px">Ticket sales = capacity × how full the room was (your stars out of 5 per song, counted up to your ticket draw) × your cut. With a 5★ draw, every song at 5 stars or better adds ${Math.round(ECONOMY.soldOutBonus * 100)}%. A repeat show at a venue you've played pays ${Math.round(ECONOMY.repeatShowRate * 100)}%.</p>
        <p class="muted" style="font-size:13px">Travel is a flat fare per trip: ${Object.entries(ECONOMY.travelBase).filter(([k]) => k !== 'home').map(([k, x]) => esc(ECONOMY.travelLabel[k].toLowerCase()) + ' ' + money(x)).join(', ')}. Your home city, Dual Citizenship cities, and the city of your last gig are free, so clearing a city in one trip pays only one fare.</p>
      </div>
    </div>
    <h3>Recent cash</h3>
    ${P.ledger.length ? `<div class="card"><table><tbody>${P.ledger.slice().reverse().slice(0, 30).map(e => `<tr><td>${esc(e.label)}</td><td class="num ${e.amount < 0 ? 'neg' : 'cash'}">${money(e.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Play a gig to earn your first cash.</p>'}`;
  const drawBtn = $('#buyDraw');
  if (drawBtn) drawBtn.addEventListener('click', () => {
    const r = buyDraw(P);
    if (!r.ok) { toast("Can't buy that", r.msg); return; }
    pushEvent(P, 'draw', `${r.level.name} hired!`, `Ticket draw is now ${r.level.stars}★`);
    save(); toast(`${r.level.name} hired!`, `Ticket draw is now ${r.level.stars}★ · ${money(r.price)} spent`); render();
  });
  document.querySelectorAll('[data-buy]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.buy;
    const sel = $(`[data-cls="${id}"]`);
    const r = buyBoost(P, id, sel ? sel.value : null);
    if (!r.ok) { toast("Can't buy that", r.msg); return; }
    save(); toast('Boost ready', `${money(r.price)} spent`); render();
  }));
}

// ---------- gear ----------
function renderGear() {
  const st = gearState(P), part = partOf(P.members[0].instrument), active = activeGear(P);
  const order = [part, ...Object.keys(PARTS).filter(k => k !== part)].filter(Boolean);
  const card = g => {
    const own = st.owned.includes(g.id), on = st.equipped[g.part] === g.id;
    return `<div class="gear ${own ? 'owned' : ''} ${on ? 'equipped' : ''}">
      <div class="row"><b>${esc(g.name)}</b><span class="spacer"></span>${on ? '<span class="gear-tag">Equipped</span>' : own ? '<span class="gear-tag muted">Owned</span>' : `<span class="cash">${money(g.price)}</span>`}</div>
      <div class="gear-rule">${esc(gearRuleText(g))}</div>
      <div class="muted" style="font-size:12px">${esc(g.text)}</div>
      <div class="row" style="margin-top:6px">${own ? (on ? '' : `<button class="ghost small" data-equip="${g.id}">Equip</button>`)
        : `<button class="primary small" data-gear="${g.id}" ${P.cash < g.price ? 'disabled' : ''}>Buy</button>`}</div>
    </div>`;
  };
  $('#main').innerHTML = `
    <h2>Gear</h2>
    <p class="lead">Real instruments that earn bonus stars on the songs that suit them. Own as many as you like and equip one per instrument; only the gear for the part you play counts. You have <b class="cash">${money(P.cash || 0)}</b>.</p>
    ${part ? `<div class="note">You play <b>${esc(P.members[0].instrument)}</b>, so your ${PARTS[part].toLowerCase()} gear counts. ${active ? `Equipped: <b>${esc(active.name)}</b>. The set dialog asks for ${[gearNeeds(active).genre && "each song's genre", gearNeeds(active).diff && 'your part\'s difficulty'].filter(Boolean).join(' and ')}.` : 'Nothing equipped yet.'}</div>`
      : `<div class="note">Pick your instrument on the Band tab (member 1) to see which gear counts for you.</div>`}
    ${P.cloneHero ? `<div class="note">${CH_GENRE_NOTE}</div>` : ''}
    ${order.map(k => `<h3>${PARTS[k]}${k === part ? ' <span class="muted" style="font-size:13px">(your instrument)</span>' : ''}</h3>
      <div class="gear-grid">${GEAR.filter(g => g.part === k).map(card).join('')}</div>`).join('')}
    <p class="muted" style="font-size:13px;margin-top:14px">Difficulty is the number of dots the game shows for your part on song select: 0 Warmup, 1 Apprentice, 2 Solid, 3 Moderate, 4 Challenging, 5 Nightmare, 6 Impossible (devils).</p>`;
  document.querySelectorAll('[data-gear]').forEach(b => b.addEventListener('click', () => {
    const r = buyGear(P, b.dataset.gear);
    if (!r.ok) { toast("Can't buy that", r.msg); return; }
    save(); toast('New gear!', `${r.gear.name} · ${money(r.gear.price)}`); render();
  }));
  document.querySelectorAll('[data-equip]').forEach(b => b.addEventListener('click', () => { equipGear(P, b.dataset.equip); save(); render(); }));
}

// ---------- rewards ----------
function songLabel(s) { return esc(s.t) + (s.a ? ` <span class="muted">– ${esc(s.a)}</span>` : ''); }
function todoText(earned) {
  const lines = [];
  earned.forEach(v => {
    const s = rewardSongs(v);
    if (!s) { if (!P.downloaded[v.id]) lines.push(v.reward.replace(/^"([^"]+)" – /, '$1 – ')); return; }
    const todo = s.filter((_, i) => !songDone(P, v, i));
    if (!todo.length) return;
    lines.push(`${v.reward}:`);
    todo.forEach(x => lines.push(`  ${x.t}${x.a ? ' – ' + x.a : ''}`));
  });
  return lines.join('\n');
}
function renderRewards() {
  const earned = Object.keys(P.records).map(id => venueById[id]).filter(v => v && v.fame !== 'Elite');
  const shown = earned.filter(v => !ui.onlyUndownloaded || !rewardDone(P, v));
  const left = earned.reduce((n, v) => n + songsLeft(P, v), 0);
  const cell = v => {
    const s = rewardSongs(v);
    if (!s) { const own = ownedSource(P, v, 0); return esc(v.reward) + (own ? ` <span class="owned-tag">on ${esc(own)}</span>` : ''); }
    const done = s.filter((_, i) => songDone(P, v, i)).length;
    return `<b>${esc(v.reward)}</b> <span class="muted" style="font-size:12px">${done}/${s.length} downloaded</span>
      <ol class="songlist">${s.map((x, i) => ui.onlyUndownloaded && songDone(P, v, i) ? '' :
        (own => `<li value="${i + 1}"><label><input type="checkbox" data-song="${v.id}" data-si="${i}" ${songDone(P, v, i) ? 'checked' : ''} ${own ? 'disabled' : ''}> ${songLabel(x)}${own ? ` <span class="owned-tag">on ${esc(own)}</span>` : ''}</label></li>`)(ownedSource(P, v, i))).join('')}</ol>`;
  };
  $('#main').innerHTML = `
    <h2>Rewards</h2>
    <p class="lead">Every song you've unlocked, with packs and albums broken out song by song. Tick them off as you download them. Songs you already have on a disc (see Owned songs) are ticked for you. ${left ? `<b>${left}</b> song${left === 1 ? '' : 's'} still to download.` : ''}</p>
    <div class="row" style="margin-bottom:12px">
      <label class="row"><input type="checkbox" id="onlyUndl" ${ui.onlyUndownloaded ? 'checked' : ''}> Only show songs I haven't downloaded</label>
      <span class="spacer"></span>
      ${left ? '<button class="ghost small" id="copyTodo">Copy my to-download list</button>' : ''}
    </div>
    ${shown.length ? `<div class="card"><table class="rewards"><thead><tr><th>Downloaded</th><th>Reward</th><th>Era</th><th>Type</th><th>From</th></tr></thead><tbody>
      ${shown.map(v => `<tr><td><input type="checkbox" data-dl="${v.id}" ${rewardDone(P, v) ? 'checked' : ''} ${!rewardSongs(v) && ownedSource(P, v, 0) ? 'disabled' : ''} aria-label="Downloaded all of ${esc(v.reward)}"></td>
        <td>${cell(v)}</td><td><span class="era" style="margin:0">${esc(v.era)}</span></td><td>${esc(v.type)}</td><td class="muted">${esc(v.name)}, ${esc(v.loc)}</td></tr>`).join('')}
    </tbody></table></div>` : `<div class="empty">${earned.length ? 'All caught up.' : 'Complete a venue to unlock your first song.'}</div>`}
    <p class="muted" style="font-size:13px;margin-top:14px">Era tags: RB1/2 = before Oct 26, 2010 · RB3 = Oct 26, 2010 to Oct 5, 2015 · RB4 = Oct 6, 2015 onward · RBN1.0 / RBN2.0 = RB4 DLC that first came out on the Rock Band Network.</p>`;
  $('#onlyUndl').addEventListener('change', e => { ui.onlyUndownloaded = e.target.checked; renderRewards(); });
  document.querySelectorAll('[data-dl]').forEach(c => {
    const v = venueById[c.dataset.dl];
    if (rewardSongs(v) && !rewardDone(P, v) && songsLeft(P, v) < v.songs.length) c.indeterminate = true;
    c.addEventListener('change', e => { setDownloaded(P, v, null, e.target.checked); save(); renderRewards(); });
  });
  document.querySelectorAll('[data-song]').forEach(c => c.addEventListener('change', e => {
    setDownloaded(P, venueById[c.dataset.song], Number(c.dataset.si), e.target.checked); save(); renderRewards();
  }));
  const copyBtn = $('#copyTodo');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const text = todoText(earned);
    try { await navigator.clipboard.writeText(text); toast('Copied', `${left} song${left === 1 ? '' : 's'} to download.`); }
    catch (e) { await ask({ title: 'Your to-download list', text: 'Copying was blocked here. Select all of this text and copy it yourself.', input: text, area: true, ok: 'Done' }); }
  });
}

// ---------- owned songs ----------
const CH_GENRE_NOTE = 'Clone Hero genres are free-form, so pick the closest match from Rock Band\'s list. It\'s a judgment call.';
function renderLibrary() {
  const songs = P.chSongs || [], n = chCount(P);
  const q = (ui.libQuery || '').toLowerCase();
  const hits = q ? songs.filter(s => (s.a + ' ' + s.t).toLowerCase().includes(q)) : songs;
  const shown = hits.slice(0, 300);
  $('#main').innerHTML = `
    <h2>Song library</h2>
    <p class="lead">Clone Hero mode: the songs you can play come from Clone Hero's <b>songs.txt</b>. Random events pick songs from here. ${n ? `<b>${fmt(n)}</b> songs in your library.` : ''}</p>
    <div class="card">
      <p style="margin:0 0 8px;font-size:14px">In Clone Hero, export your song list to <b>songs.txt</b> (one "Artist , Song" per line), then choose that file or paste its contents below. Importing replaces your current library.</p>
      <div class="row"><label class="ghost small file-btn">Choose songs.txt<input type="file" id="chFile" accept=".txt,text/plain" hidden></label>
        <span class="spacer"></span>${songs.length ? '<button class="danger small" id="chClear">Clear library</button>' : ''}</div>
      <textarea id="chPaste" rows="4" placeholder="Or paste here, e.g.\nDragonForce , Troopers of the Stars" style="width:100%;margin-top:10px"></textarea>
      <div class="row" style="margin-top:8px"><button class="primary small" id="chImport">Import pasted list</button></div>
    </div>
    ${songs.length ? `<div class="row" style="margin:16px 0 8px"><input id="libSearch" type="search" placeholder="Search ${fmt(songs.length)} songs" value="${esc(ui.libQuery || '')}" style="flex:1;max-width:420px"><span class="muted" style="font-size:13px">${q ? `${fmt(hits.length)} match${hits.length === 1 ? '' : 'es'}` : ''}${hits.length > shown.length ? ` · showing the first ${shown.length}` : ''}</span></div>
      <div class="card"><ol class="songlist">${shown.map(s => `<li>${esc(s.t)} <span class="muted">– ${esc(s.a)}</span></li>`).join('')}</ol></div>`
      : n ? `<p class="muted">${fmt(n)} songs (the full list stays with the band).</p>` : '<div class="empty">No songs yet. Import your songs.txt above.</div>'}`;
  const load = (text, from) => {
    const r = parseSongsTxt(text);
    if (!r.songs.length) { toast('No songs found', 'Each line should look like "Artist , Song".'); return; }
    P.chSongs = r.songs; save(); ui.libQuery = ''; renderLibrary();
    toast('Library imported', `${fmt(r.songs.length)} songs from ${from}${r.skipped ? ` · ${r.skipped} line${r.skipped === 1 ? '' : 's'} skipped` : ''}`);
  };
  $('#chFile').addEventListener('change', async e => { const f = e.target.files[0]; if (f) load(await f.text(), f.name); });
  $('#chImport').addEventListener('click', () => load($('#chPaste').value, 'the pasted list'));
  const clr = $('#chClear');
  if (clr) clr.addEventListener('click', async () => { if (await ask({ title: 'Clear your song library?', text: 'Random events will have no songs to pick until you import again.', ok: 'Clear', danger: true })) { P.chSongs = []; save(); renderLibrary(); } });
  const s = $('#libSearch');
  if (s) s.addEventListener('input', e => { ui.libQuery = e.target.value; const pos = e.target.selectionStart; renderLibrary(); const n2 = $('#libSearch'); n2.focus(); n2.setSelectionRange(pos, pos); });
}
function renderOwned() {
  if (P.cloneHero) return renderLibrary();
  const discs = DATA.discs || [];
  const total = discs.reduce((n, g) => n + discOwnedCount(P, g), 0);
  const all = discs.reduce((n, g) => n + g.songs.length, 0);
  ui.openDisc = ui.openDisc || {};
  $('#main').innerHTML = `
    <h2>Owned songs</h2>
    <p class="lead">Tick each game whose on-disc songs you can play in Rock Band 3 Deluxe. Open a game to untick any songs you don't have. <b>${total}</b> of ${all} on-disc songs owned.</p>
    <div class="discs">${discs.map(g => {
      const n = discOwnedCount(P, g), on = !!ownedState(P).games[g.id];
      const skipped = g.songs.filter(s => s.noExport).length;
      return `<div class="card disc ${on ? 'on' : ''}">
        <div class="row">
          <label class="row disc-head"><input type="checkbox" data-game="${g.id}" ${on ? 'checked' : ''}> <b>${esc(g.name)}</b></label>
          <span class="spacer"></span><span class="muted" style="font-size:13px">${n} / ${g.songs.length} songs</span>
        </div>
        ${skipped ? `<p class="muted" style="font-size:12px;margin:6px 0 0">${skipped} songs weren't in the official export to Rock Band 2 and 3, so they start unticked: ${g.songs.filter(s => s.noExport).map(s => esc(s.t)).join(', ')}. Tick them if you have them.</p>` : ''}
        <details data-open="${g.id}" ${ui.openDisc[g.id] ? 'open' : ''}><summary>Songs</summary>
          <ol class="songlist">${g.songs.map((s, i) => `<li><label><input type="checkbox" data-dsong="${g.id}" data-si="${i}" ${discSongOwned(P, g, i) ? 'checked' : ''}> ${esc(s.t)} <span class="muted">– ${esc(s.a)} (${s.y})</span></label></li>`).join('')}</ol>
        </details>
      </div>`;
    }).join('')}</div>
    <p class="muted" style="font-size:13px;margin-top:14px">Rock Band 3 starts ticked, since Rock Band 3 Deluxe runs on it. Setlists are from Wikipedia's song list for each game. Green Day: Rock Band counts each two-song medley as one entry.</p>`;
  document.querySelectorAll('[data-game]').forEach(c => c.addEventListener('change', e => { setDiscGame(P, c.dataset.game, e.target.checked); save(); renderOwned(); }));
  document.querySelectorAll('[data-dsong]').forEach(c => c.addEventListener('change', e => { setDiscSong(P, c.dataset.dsong, Number(c.dataset.si), e.target.checked); save(); renderOwned(); }));
  document.querySelectorAll('details[data-open]').forEach(d => d.addEventListener('toggle', () => { ui.openDisc[d.dataset.open] = d.open; }));
}

// ---------- stream & data ----------
function overlayUrl() {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  return base + 'overlay.html?profile=' + encodeURIComponent(P.id);
}
function eventsSettingsHtml() {
  const st = eventSettings(P), pool = ownedSongs(P).length;
  const kinds = { good: 'Good', bad: 'Bad', twist: 'Twist' };
  return `<h2>Clone Hero mode</h2>
    <div class="card">
      <label class="row" style="gap:10px;cursor:pointer"><input type="checkbox" id="chMode" ${P.cloneHero ? 'checked' : ''}><b>Play this career in Clone Hero</b></label>
      <p class="muted" style="font-size:13px;margin:8px 0 0">Your song library comes from Clone Hero's songs.txt instead of the Rock Band checklists, and venues don't award songs: you play for fans and cash. Your Rock Band ticks and downloads are kept if you switch back.</p>
    </div>
    <h2 style="margin-top:28px">Random events</h2>
    <p class="lead">When you book a show there's a chance of a random event for it. Each show rolls once: cancelling and re-booking doesn't re-roll.</p>
    <div class="card">
      <div class="row"><label for="evChance"><b>Chance per show</b></label><input type="range" id="evChance" min="0" max="100" step="5" value="${st.eventChance}" style="flex:1;max-width:360px"><b id="evChanceVal" style="min-width:48px">${st.eventChance}%</b></div>
      <p class="muted" style="font-size:13px">Song-picking events choose from the ${pool} songs you can play (${P.cloneHero ? 'your Clone Hero song library' : "the Owned songs tab plus rewards you've ticked as downloaded"}). Untick any events you don't want.</p>
      <div class="ev-list">${EVENTS.map(e => `<label class="ev ${e.kind}"><input type="checkbox" data-ev="${e.id}" ${st.eventsOff[e.id] ? '' : 'checked'}>
        <span><b>${esc(e.name)}</b> <span class="ev-kind">${kinds[e.kind]}</span><br><span class="muted">${esc(eventText({ id: e.id, songs: [] }, true))}</span></span></label>`).join('')}</div>
    </div>`;
}
function renderStream() {
  const url = overlayUrl();
  $('#main').innerHTML = `
    ${eventsSettingsHtml()}
    <h2 style="margin-top:28px">Stream overlay</h2>
    <p class="lead">Add the overlay to OBS as a Browser Source. It updates live as you record sets and challenges.</p>
    <div class="grid2">
      <div class="card">
        <div class="field"><label>Overlay link for this career</label><code class="url" id="ovUrl">${esc(url)}</code></div>
        <div class="row"><button class="primary small" id="copyUrl">Copy link</button><a class="muted" href="${esc(url)}" target="_blank" rel="noopener">Open in a new tab</a></div>
        <h3>Setting it up in OBS</h3>
        <ol style="font-size:14px;padding-left:18px;margin:0">
          <li><b>Overlay:</b> Sources → + → Browser. Paste the overlay link, set 1920 × 1080, and leave the background transparent.</li>
          <li><b>Control panel:</b> Docks → Custom Browser Docks, and add this page's address. OBS docks and Browser Sources share storage, so the overlay sees your updates instantly.</li>
          <li>Use the dock to record sets. Your career lives inside OBS; use Export below to copy it to your normal browser too.</li>
        </ol>
        <p class="muted" style="font-size:12px">Options you can add to the link: <code>&amp;pos=br</code> (bottom-right; also bl, tl, tr), <code>&amp;scale=1.3</code>, <code>&amp;hidereward=1</code> (keep the reward a surprise until you clear the venue).</p>
      </div>
      <div class="card"><div class="field"><label>Preview</label></div><iframe class="preview" src="${esc(url)}" title="Overlay preview"></iframe></div>
    </div>
    <h2 style="margin-top:28px">Live spectator link</h2>
    <p class="lead">Give friends a read-only copy of this whole panel that updates as you play. It's sent through a secret GitHub Gist on your account: only people with the link can find it.</p>
    <div class="card" id="liveCard"></div>
    <h2 style="margin-top:28px">Your data</h2>
    <p class="lead">Careers are saved in this browser only. Back up now and then, or move a career to another browser, with a file or as copied text. If file downloads don't work (for example inside an OBS dock), use Copy as text.</p>
    <div class="card">
      <div class="row">
        <button class="ghost" id="exportBtn">Export to a file</button>
        <button class="ghost" id="copyCareer">Copy as text</button>
        <button class="ghost" id="pasteCareer">Paste a career</button>
        <label class="ghost" style="border:1px solid var(--line);border-radius:8px;padding:8px 14px;cursor:pointer;font-weight:600">Import a file<input type="file" id="importFile" accept=".json,application/json" hidden></label>
        <span class="spacer"></span>
        <label class="row"><input type="checkbox" id="ignoreRules" ${ui.ignoreRules ? 'checked' : ''}> Let me record locked venues (house rules)</label>
        <button class="danger" id="deleteBtn">Delete this career</button>
      </div>
    </div>`;
  renderLiveCard();
  $('#chMode').addEventListener('change', e => {
    P.cloneHero = e.target.checked; save(); render();
    toast(P.cloneHero ? 'Clone Hero mode on' : 'Clone Hero mode off', P.cloneHero ? (chCount(P) ? `${chCount(P)} songs in your library.` : 'Import your songs.txt on the Song library tab.') : 'Back to Rock Band songs and unlocks.');
  });
  $('#evChance').addEventListener('input', e => { $('#evChanceVal').textContent = e.target.value + '%'; });
  $('#evChance').addEventListener('change', e => { eventSettings(P).eventChance = Number(e.target.value); save(); });
  document.querySelectorAll('[data-ev]').forEach(c => c.addEventListener('change', e => {
    const off = eventSettings(P).eventsOff;
    if (e.target.checked) delete off[c.dataset.ev]; else off[c.dataset.ev] = true;
    save();
  }));
  $('#copyUrl').addEventListener('click', async () => { try { await navigator.clipboard.writeText(url); toast('Copied', 'Overlay link copied.'); } catch (e) { toast('Copy failed', 'Select the link and copy it manually.'); } });
  $('#exportBtn').addEventListener('click', exportProfile);
  $('#copyCareer').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(careerText()); toast('Copied', 'Paste it into a text file to keep it, or into "Paste a career" elsewhere.'); }
    catch (e) { await ask({ title: 'Copy your career', text: 'Copying was blocked here. Select all of this text and copy it yourself.', input: careerText(), area: true, ok: 'Done' }); }
  });
  $('#pasteCareer').addEventListener('click', async () => {
    const t = await ask({ title: 'Paste a career', text: 'Paste text from "Copy as text" or the contents of an exported file.', input: '', area: true, ok: 'Import' });
    if (t) applyImport(t);
  });
  $('#importFile').addEventListener('change', importProfile);
  $('#ignoreRules').addEventListener('change', e => { ui.ignoreRules = e.target.checked; });
  $('#deleteBtn').addEventListener('click', async () => {
    if (!await ask({ title: `Delete "${P.band}"?`, text: "This can't be undone unless you've exported it.", ok: 'Delete', danger: true })) return;
    LIVE.stop(P.id, true);
    Store.del(profileKey(P.id));
    index.profiles = index.profiles.filter(x => x.id !== P.id);
    index.active = index.profiles[0]?.id || '';
    saveIndex(index); P = null; ensureProfile(); tab = 'band'; render();
  });
}
// ---------- live spectator link (streamer side) ----------
const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Shredsheet%20Career%20live%20link';
function liveStatusText() {
  const s = LIVE.status, c = LIVE.cfg(P.id);
  if (c && !c.on) return '<span class="muted">⏸ Paused. Spectators see your career as it was when you paused.</span>';
  if (s.state === 'sending') return '<span class="muted">Sending your latest changes…</span>';
  if (s.state === 'error') return `<span class="neg">⚠ ${esc(s.msg)}</span>`;
  if (s.at) return `<span class="cash">● Live.</span> <span class="muted">Last sent ${new Date(s.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Spectators catch up within about 30 seconds.</span>`;
  return '<span class="cash">● Live.</span> <span class="muted">Your next change will be sent automatically.</span>';
}
LIVE.onStatus = () => { const el = $('#liveStatus'); if (el) el.innerHTML = liveStatusText(); };
function renderLiveCard() {
  const card = $('#liveCard'); if (!card) return;
  const c = LIVE.cfg(P.id);
  const local = location.protocol === 'file:' || !/^https?:$/.test(location.protocol);
  const warn = local ? `<p class="neg" style="font-size:13px">This page is open from a file on your computer, so the link would only work for you. Open the panel from your GitHub Pages site before sharing.</p>` : '';
  if (c) {
    const url = LIVE.watchUrl(c.gist);
    card.innerHTML = `${warn}
      <div class="field"><label>Spectator link for ${esc(P.band)}</label><code class="url">${esc(url)}</code></div>
      <div class="row"><button class="primary small" id="liveCopy">Copy link</button><a class="muted" href="${esc(url)}" target="_blank" rel="noopener">Open it in a new tab</a></div>
      <p id="liveStatus" style="font-size:14px">${liveStatusText()}</p>
      <div class="row">
        <button class="ghost small" id="livePause">${c.on ? 'Pause sharing' : 'Resume sharing'}</button>
        <button class="ghost small" id="liveSend" ${c.on ? '' : 'disabled'}>Send now</button>
        <span class="spacer"></span>
        <button class="danger small" id="liveStop">Stop sharing</button>
      </div>
      <p class="muted" style="font-size:12px">Sharing is set up in this browser only. If you play from an OBS dock, set it up there. Each career gets its own link.</p>`;
    $('#liveCopy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Copied', 'Spectator link copied.'); } catch (e) { toast('Copy failed', 'Select the link and copy it manually.'); } };
    $('#livePause').onclick = () => { LIVE.pause(P.id, c.on); if (!c.on) LIVE.queue(P, true); renderLiveCard(); };
    $('#liveSend').onclick = () => LIVE.queue(P, true);
    $('#liveStop').onclick = async () => {
      if (!await ask({ title: 'Stop sharing?', text: 'This deletes the gist, so the spectator link stops working. You can start again later, but you will get a new link.', ok: 'Stop sharing', danger: true })) return;
      await LIVE.stop(P.id, true); renderLiveCard(); toast('Sharing stopped', 'The spectator link no longer works.');
    };
    return;
  }
  const saved = LIVE.token();
  card.innerHTML = `${warn}
    <ol style="font-size:14px;padding-left:18px;margin:0 0 12px">
      <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Create a GitHub token</a> with only the <b>gist</b> box ticked. Pick any expiry; when it runs out, make a new one and start sharing again.</li>
      <li>Paste the token below and press <b>Start sharing</b>. You get a link to send to friends.</li>
    </ol>
    ${saved ? `<p style="font-size:14px">Using the GitHub token you saved in this browser. <button class="ghost small" id="liveForget">Forget it</button></p>`
      : `<div class="field"><label for="liveToken">GitHub token</label><input type="password" id="liveToken" placeholder="ghp_…" autocomplete="off" spellcheck="false" style="width:100%"></div>`}
    <div class="row"><button class="primary" id="liveStart">Start sharing</button><span id="liveStatus" style="font-size:14px">${LIVE.status.state === 'error' ? liveStatusText() : ''}</span></div>
    <p class="muted" style="font-size:12px">The token stays in this browser and is never part of an export. It can only create and edit gists, nothing else on your GitHub account.</p>`;
  if (saved) $('#liveForget').onclick = () => { LIVE.setToken(''); renderLiveCard(); };
  $('#liveStart').onclick = async () => {
    const tok = saved || ($('#liveToken').value || '').trim();
    if (!tok) { toast('Paste a token first', 'Use the link in step 1 to create one.'); return; }
    $('#liveStart').disabled = true;
    try { await LIVE.start(P, tok); toast('Live!', 'Copy the spectator link and send it to friends.'); }
    catch (e) { /* message shown in the status line */ }
    renderLiveCard();
  };
}

function exportProfile() {
  const blob = new Blob([careerText()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (P.band || 'career').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') + '_career.json';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importProfile(e) {
  const file = e.target.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = () => applyImport(r.result);
  r.readAsText(file);
}
async function applyImport(text) {
  let p;
  try {
    const obj = JSON.parse(text);
    p = obj.profile || obj;
    if (!p.members || !p.records) throw new Error('not a career');
  } catch (err) { toast('Import failed', "That isn't a Shredsheet Career export."); return; }
  const exists = index.profiles.some(x => x.id === p.id);
  if (exists && !await ask({ title: 'Replace this career?', text: `You already have "${p.band}" here. Replace it with the imported copy?`, ok: 'Replace', danger: true })) return;
  if (!exists) index.profiles.push({ id: p.id, band: p.band });
  P = p; index.active = p.id; save(); toast('Imported', p.band); tab = 'band'; render();
}
function careerText() { return JSON.stringify({ app: 'shredsheet-career', version: 1, profile: P }); }

// ---------- in-page dialogs (no alert/confirm/prompt) ----------
function ask({ title, text = '', input = null, area = false, ok = 'OK', danger = false, cancel = true }) {
  return new Promise(resolve => {
    const d = $('#askDialog');
    d.innerHTML = `<div class="dlg-head"><b>${esc(title)}</b></div>
      <div class="dlg-body">${text ? `<p style="margin-top:0">${esc(text)}</p>` : ''}
      ${input !== null ? (area ? `<textarea id="askInput" rows="8" style="width:100%;background:#0f1017;color:inherit;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(input)}</textarea>` : `<input type="text" id="askInput" value="${esc(input)}" style="width:100%">`) : ''}</div>
      <div class="dlg-foot"><span class="spacer"></span>${cancel ? '<button class="ghost" id="askNo">Cancel</button>' : ''}<button class="${danger ? 'danger' : 'primary'}" id="askYes">${esc(ok)}</button></div>`;
    const done = v => { d.close(); resolve(v); };
    if ($('#askNo')) $('#askNo').onclick = () => done(null);
    $('#askYes').onclick = () => done(input !== null ? $('#askInput').value : true);
    d.onclose = () => resolve(null);
    d.showModal();
    const inp = $('#askInput'); if (inp) { inp.focus(); if (!area) inp.select(); }
  });
}

// ---------- toasts ----------
function toast(title, sub) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<b>${esc(title)}</b><span class="muted">${esc(sub || '')}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

// ---------- boot ----------
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
$('#profileSelect').addEventListener('change', e => switchProfile(e.target.value));
$('#newProfile').addEventListener('click', async () => {
  const name = await ask({ title: 'Start a new career', text: 'Name your new band. Your other careers stay saved.', input: 'New Band', ok: 'Create' });
  if (name === null) return;
  createProfile(name.trim() || 'New Band'); tab = 'band'; render();
});
window.addEventListener('storage', e => {
  if (!LIVE.watchId && P && e.key === profileKey(P.id) && e.newValue) { P = JSON.parse(e.newValue); render(); }
});

// ---------- spectator mode (index.html?watch=<gist id>) ----------
// Read-only: nothing is saved in the spectator's browser, and every control that would
// change the career is disabled. Browsing (tabs, map, filters, search) still works.
const WATCH_OK = '#copyTodo,#libSearch,[data-view],[data-preset],#zoomIn,#zoomOut,#closeCity,#vSearch,#vFilter,#vTier,#vArea,#onlyUndl,[data-pick]';
const watch = { at: 0, seen: new Set(), first: true };
function lockDown() {
  $('#main').querySelectorAll('button,input,select,textarea').forEach(el => { if (!el.matches(WATCH_OK)) el.disabled = true; });
}
function watchAge() {
  const el = $('#watchAge'); if (!el || !watch.at) return;
  const m = Math.floor((Date.now() - watch.at) / 60000);
  el.textContent = m < 1 ? 'updated just now' : m < 60 ? `updated ${m} min ago` : `updated ${new Date(watch.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
}
function watchMessage(title, text) {
  $('#main').innerHTML = `<div class="card watch-msg"><h2>${esc(title)}</h2><p class="lead">${esc(text)}</p></div>`;
}
async function pollWatch() {
  let wait = LIVE.POLL_MS;
  try {
    const got = await LIVE.fetchWatched();
    $('#watchState').className = 'live-dot';
    if (got) {
      const fresh = normalize(got.profile);
      watch.at = got.sharedAt;
      (fresh.events || []).forEach(ev => {
        if (watch.seen.has(ev.id)) return;
        watch.seen.add(ev.id);
        if (!watch.first && ev.kind !== 'set' && Date.now() - ev.at < 10 * 60000) toast(ev.title, ev.sub);
      });
      const firstLoad = !P;
      P = fresh;
      index = { profiles: [{ id: P.id, band: P.band }], active: P.id };
      document.title = `${P.band} · Shredsheet Career (live)`;
      $('#watchBand').textContent = P.band || 'A band';
      const keepScroll = window.scrollY;
      render();
      if (!firstLoad) window.scrollTo(0, keepScroll);
      watch.first = false;
    }
    watchAge();
  } catch (e) {
    if (e.gone) { $('#watchState').className = 'live-dot off'; if (!P) watchMessage('Nothing to watch', e.message + ' Ask the band for a new link.'); else toast('Live link ended', 'Showing the last update received.'); return; }
    $('#watchState').className = 'live-dot off';
    if (!P) watchMessage('Connecting…', e.message + ' Trying again shortly.');
    wait = e.retry || wait;
  }
  setTimeout(pollWatch, wait);
}
function startWatching() {
  document.body.classList.add('watch');
  $('.profile').innerHTML = `<div class="watching"><i class="live-dot" id="watchState"></i><div><b id="watchBand">Loading…</b><div class="muted" id="watchAge">Spectator view · read-only</div></div></div>`;
  if (tab === 'settings') tab = 'band';
  // the panel saves on several actions; in spectator mode nothing is ever written
  save = () => renderHeader();
  new MutationObserver(lockDown).observe($('#main'), { childList: true, subtree: true });
  watchMessage('Connecting…', 'Loading the career from GitHub.');
  setInterval(watchAge, 15000);
  pollWatch();
}

if (LIVE.watchId) startWatching();
else { ensureProfile(); render(); }
