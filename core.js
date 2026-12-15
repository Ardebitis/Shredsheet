// Shredsheet Career: shared rules engine (used by the control panel and the overlay).
// Class and challenge TEXT comes from data.js; the matching LOGIC lives here.
'use strict';

const TIER_NAMES = ['None', 'Van', 'Bus', 'Plane'];         // band Fame tiers (plus Plane ranks)
const VENUE_TIERS = ['None', 'Van', 'Bus', 'Plane', 'Elite'];  // venue tiers; Elite venues need Plane II
const ELITE_RANK = 2;
const INSTRUMENTS = ['Guitar', 'Bass', 'Drums', 'Vocals', 'Keys', 'Pro Guitar', 'Pro Bass', 'Pro Drums', 'Pro Keys', 'Harmonies'];

// ---------- Economy settings (tune freely) ----------
const ECONOMY = {
  cutPerTicket: { None: 2, Van: 3, Bus: 5, Plane: 8, Elite: 12 },        // band's cut per ticket, by venue tier
  fallbackCap: { None: 300, Van: 1000, Bus: 5000, Plane: 18000, Elite: 30000 },
  soldOutBonus: 0.10,       // extra pay when every song earns 5 stars or better
  repeatShowRate: 0.5,      // pay for playing a venue you've already played
  travelBase: { home: 0, stay: 0, van: 300, bus: 2000, domestic: 5000, abroad: 10000 },   // flat fare per trip; the rest of that city is then free
  travelLabel: { home: 'Home city: no travel', stay: 'Already in town from your last gig: no travel', van: 'Gas money', bus: 'Tour bus', domestic: 'Flights', abroad: 'International flights' },
  // Ticket draw: each song sells tickets as if it earned at most this many stars (fans are not affected).
  // Upgrades are permanent and bought once each, in order.
  drawStart: 3,
  drawLevels: [
    { name: 'Street team', stars: 3.5, price: 6000, text: 'Flyers and word of mouth.' },
    { name: 'Publicist', stars: 4, price: 40000, text: 'Press and radio interviews.' },
    { name: 'Booking agent', stars: 4.5, price: 200000, text: 'Better dates and better ticket deals.' },
    { name: 'Tour promoter', stars: 5, price: 600000, text: 'Full rooms, and the sold-out bonus.' },
  ],
  priceMult: [1, 5, 30, 200],                                 // boost prices by your Fame tier (None, Van, Bus, Plane)
  boosts: [
    { id: 'radio', name: 'Radio ad', base: 150, text: '+2 bonus stars at your next gig.' },
    { id: 'pyro', name: 'Pyro and lights', base: 300, text: '+1 bonus star per song at your next Bus or Plane gig. If your next gig is smaller, it waits for a bigger one.' },
    { id: 'session', name: 'Session player', base: 250, text: 'Borrow any class as an extra stand-in for your next gig.', needsClass: true },
    { id: 'merch', name: 'Merch table', base: 100, text: '+50% cash from your next gig.' },
    { id: 'bribe', name: 'Bribe the booker', base: 200, text: 'At your next gig, one song may ignore the setlist requirement.' },
  ],
};

const cityById = Object.fromEntries(DATA.cities.map(c => [c.id, c]));
const venueById = Object.fromEntries(DATA.venues.map(v => [v.id, v]));
const classByName = Object.fromEntries(DATA.classes.map(c => [c.name, c]));

function tierIdx(name) { return VENUE_TIERS.indexOf(name); }
function rateFor(tierName) { return DATA.tiers[tierIdx(tierName)].rate; }

function roman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}

// Fame tier, including Plane ranks (Plane II at 2x the Plane threshold, and so on).
function fameFor(fans) {
  const t = DATA.tiers;
  const plane = t[3].unlock;
  if (fans >= plane) {
    const rank = Math.floor(fans / plane);
    return {
      idx: 3, rank, label: rank >= 2 ? 'Plane ' + roman(rank) : 'Plane', key: 'Plane-' + rank,
      next: 'Plane ' + roman(rank + 1), base: rank * plane, nextAt: (rank + 1) * plane,
    };
  }
  let i = 0;
  for (let k = 0; k < 4; k++) if (fans >= t[k].unlock) i = k;
  return { idx: i, rank: 0, label: t[i].name, key: t[i].name, next: t[i + 1].name, base: t[i].unlock, nextAt: t[i + 1].unlock };
}

function newProfile(name) {
  return {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    version: 1,
    band: name || 'New Band',
    homeCity: '',
    members: [0, 1, 2, 3].map(() => ({ name: '', instrument: '', cls: '', dualCity: '' })),
    records: {},          // venueId -> { stars, bonus, songs, at, plays }
    challengeLog: [],     // { id, name, tierLabel, tierKey, rateTier, fans, note, at }
    downloaded: {},       // venueId -> true
    nowPlaying: '',
    setsPlayed: 0,
    fanRequestAtSet: -1,  // setsPlayed value when the last Fan Request was logged
    wildcardUses: {},     // memberIndex -> [tierKey,...] (stand-in Wildcard: once per Fame tier)
    cash: 0,
    boosts: {},           // armed one-gig boosts: id -> true (session: class name)
    ledger: [],           // { at, label, amount }
    lastCity: '',         // city of the last venue played (travel there is free)
    owned: { games: { ...DEFAULT_GAMES }, songs: {} }, // on-disc songs the player has (Owned Songs tab)
    drawLevel: 0,
    settings: { eventChance: EVENT_DEFAULT_CHANCE, eventsOff: {} },
    rolled: {},           // venue id -> random event rolled when booked (null = none)         // ticket draw upgrades bought (ECONOMY.drawLevels)
    events: [],
    created: Date.now(),
  };
}

function normalize(p) {
  if (!p) return p;
  if (typeof p.cash !== 'number') p.cash = 0;
  p.boosts = p.boosts || {};
  p.ledger = p.ledger || [];
  p.records = p.records || {};
  p.challengeLog = p.challengeLog || [];
  p.downloaded = p.downloaded || {};
  p.wildcardUses = p.wildcardUses || {};
  p.lastCity = p.lastCity || '';
  p.drawLevel = p.drawLevel || 0;
  ownedState(p);
  eventSettings(p);
  p.rolled = p.rolled || {};
  return p;
}

function venueFans(v, rec) { return rec ? (rec.stars + rec.bonus) * rateFor(v.fame) : 0; }

function totalFans(p) {
  let f = 0;
  for (const [id, rec] of Object.entries(p.records)) { const v = venueById[id]; if (v) f += venueFans(v, rec); }
  for (const c of p.challengeLog) f += c.fans;
  return f;
}

function homeOf(p) { return cityById[p.homeCity] || null; }

// Can this band play this venue right now? Returns { ok, why }.
function access(v, p, fame) {
  const T = fame.idx;
  const t = tierIdx(v.fame);
  const home = homeOf(p);
  if (v.fame === 'Elite') return fame.idx >= 3 && fame.rank >= ELITE_RANK
    ? { ok: true, why: 'Elite venue: open at Plane ' + roman(ELITE_RANK) }
    : { ok: false, why: 'Elite venue: needs Plane ' + roman(ELITE_RANK) };
  if (T >= 3) return { ok: true, why: 'Plane tier: the whole map is open' };
  if (home && !v.world && t <= T) {
    if (T === 0 && v.city === home.id) return { ok: true, why: 'Your home city' };
    if (T === 1 && (home.van ? v.van === home.van : v.city === home.id)) return { ok: true, why: 'Your home Van Region' };
    if (T === 2 && (home.bus ? v.bus === home.bus : v.city === home.id)) return { ok: true, why: 'Your home Bus Region' };
  }
  for (let i = 0; i < p.members.length; i++) {
    const m = p.members[i];
    if (m.cls === 'Dual Citizenship' && m.dualCity && m.dualCity === v.city) {
      const limit = T + (i === 0 ? 1 : 0);
      if (t <= limit) return { ok: true, why: i === 0 ? 'Dual Citizenship (one tier early)' : 'Dual Citizenship' };
    }
  }
  if (!home) return { ok: false, why: 'Pick a home city on the Band tab' };
  if (t > T) return { ok: false, why: 'Needs ' + v.fame + ' tier' };
  if (v.world) return { ok: false, why: 'Abroad: opens at Plane tier' };
  if (T === 0) return { ok: false, why: 'Outside your home city' };
  if (T === 1) return { ok: false, why: 'Outside your home Van Region' };
  return { ok: false, why: 'Outside your home Bus Region' };
}

// Bonus stars for one setlist. songs: [{ stars (0-6, gold = 6), fc (bool), solos (int) }]
function computeBonuses(p, v, songs) {
  const home = homeOf(p);
  const n = songs.length;
  const t = tierIdx(v.fame);
  const inHomeCity = !!home && v.city === home.id;
  const inHomeVan = !!home && !v.world && (home.van ? v.van === home.van : inHomeCity);
  const any = f => songs.some(f);
  const all = f => n > 0 && songs.every(f);
  const lines = [];
  const boosts = p.boosts || {};
  const crew = p.members.slice();
  if (boosts.session) crew.push({ name: 'Session player', cls: boosts.session, session: true });
  crew.forEach((m, i) => {
    if (!m.cls || !n) return;
    const P = i === 0;
    let a = 0, why = '';
    switch (m.cls) {
      case 'Shredder': {
        const solos = songs.reduce((s, x) => s + (x.solos || 0), 0);
        if (P) { a = solos; why = solos + ' solo(s) at 100%'; } else { a = solos > 0 ? 1 : 0; why = solos > 0 ? 'hit a solo at 100%' : 'no 100% solo'; }
        break;
      }
      case 'Perfectionist': {
        const fcs = songs.filter(x => x.fc).length;
        if (P) { a = 2 * fcs; why = fcs + ' full combo(s)'; } else { a = any(x => x.fc || x.stars >= 6) ? 1 : 0; why = a ? 'gold stars or a full combo' : 'no gold stars or full combo'; }
        break;
      }
      case 'Closer': {
        const last = songs[n - 1];
        if (P) { a = last.stars; why = 'last song paid twice'; } else { a = last.stars >= 5 ? 1 : 0; why = a ? 'last song 5+ stars' : 'last song under 5 stars'; }
        break;
      }
      case 'Opener': {
        if (P) { let k = 0; while (k < n && songs[k].stars >= 5) k++; a = k; why = k + ' song(s) at 5+ from the top'; }
        else { a = songs[0].stars >= 5 ? 1 : 0; why = a ? 'first song 5+ stars' : 'first song under 5 stars'; }
        break;
      }
      case 'Steady Hand': {
        const ok = all(x => x.stars >= 4);
        a = ok ? (P ? n : 1) : 0; why = ok ? 'every song 4+ stars' : 'a song under 4 stars';
        break;
      }
      case 'Hometown Hero':
        if (P) { a = inHomeVan ? n : 0; why = inHomeVan ? 'in your home Van Region' : 'outside your home Van Region'; }
        else { a = inHomeCity ? 1 : 0; why = inHomeCity ? 'in your home city' : 'outside your home city'; }
        break;
      case 'Tour Manager':
        if (P) { a = inHomeCity ? 0 : n; why = inHomeCity ? 'in your home city' : 'away from your home city'; }
        else { a = inHomeVan ? 0 : 1; why = inHomeVan ? 'inside your home Van Region' : 'outside your home Van Region'; }
        break;
      case 'Headliner':
        a = t >= 2 ? (P ? n : 1) : 0; why = t >= 2 ? 'a ' + v.fame + ' venue' : 'below Bus';
        break;
      default:
        a = 0; why = 'utility class (no bonus stars)';
    }
    lines.push({ member: i, who: P ? (m.name || 'You') : (m.name || 'Stand-in ' + i), cls: m.cls, role: P ? 'player' : 'stand-in', amount: a, why });
  });
  if (n && boosts.radio) lines.push({ who: 'Boost', cls: 'Radio ad', role: 'boost', amount: 2, why: '+2 bonus stars' });
  if (n && boosts.pyro) lines.push({ who: 'Boost', cls: 'Pyro and lights', role: 'boost', amount: t >= 2 ? n : 0, why: t >= 2 ? '+1 per song' : 'saved for your next Bus or Plane gig' });
  const ev = activeEvent(p, v);
  if (n && ev) {
    const line = (amount, why) => lines.push({ who: 'Event', cls: eventDef(ev).name, role: 'event', amount, why });
    if (ev.id === 'encore') line(songs[n - 1].stars >= 4 ? 2 : 0, songs[n - 1].stars >= 4 ? '4★ or better on the encore' : 'needs 4★ on the last song');
    if (ev.id === 'shuffle') { const k = songs.filter(s => s.stars >= 4).length; line(k, `+1 for each of ${k} song${k === 1 ? '' : 's'} at 4★ or better`); }
    if (ev.id === 'critic') {
      const all = songs.every(s => s.stars >= 4), st = songs.reduce((s, x) => s + x.stars, 0);
      line(all ? Math.ceil(st * 0.25) : 0, all ? 'glowing review: +25% of your stars' : 'needs 4★ on every song');
    }
  }
  return lines;
}

// ---------- Cash ----------
function travelCategory(v, p) {
  const home = homeOf(p);
  if (!home) return 'domestic';
  if (v.city === home.id) return 'home';
  if (p.lastCity && v.city === p.lastCity) return 'stay';
  if (p.members.some(m => m.cls === 'Dual Citizenship' && m.dualCity === v.city)) return 'home';
  if (v.world) return 'abroad';
  if (home.van && v.van === home.van) return 'van';
  if (home.bus && v.bus === home.bus) return 'bus';
  return 'domestic';
}
function travelCost(v, p) {
  const cat = travelCategory(v, p);
  return { cat, label: ECONOMY.travelLabel[cat], cost: ECONOMY.travelBase[cat] };
}
const round10 = x => Math.round(x / 10) * 10;
function drawStars(p) { const l = p.drawLevel || 0; return l ? ECONOMY.drawLevels[l - 1].stars : ECONOMY.drawStart; }
function nextDraw(p) { return ECONOMY.drawLevels[p.drawLevel || 0] || null; }
function buyDraw(p) {
  const d = nextDraw(p);
  if (!d) return { ok: false, msg: 'Your ticket draw is already maxed out.' };
  if (p.cash < d.price) return { ok: false, msg: 'Not enough cash.' };
  p.cash -= d.price;
  p.drawLevel = (p.drawLevel || 0) + 1;
  addLedger(p, `${d.name} (ticket draw ${d.stars}★)`, -d.price);
  return { ok: true, price: d.price, level: d };
}
function ticketSales(p, v, songs, limit) {
  const n = songs.length || 1;
  const cap = typeof v.cap === 'number' ? v.cap : ECONOMY.fallbackCap[v.fame];
  const counted = songs.reduce((s, x) => s + Math.min(5, limit, x.stars), 0);
  const fill = Math.min(1, counted / (5 * n));
  const soldOut = limit >= 5 && songs.length > 0 && songs.every(x => x.stars >= 5);
  let t = cap * fill * ECONOMY.cutPerTicket[v.fame] * (soldOut ? 1 + ECONOMY.soldOutBonus : 1);
  if (p.records[v.id]) t *= ECONOMY.repeatShowRate;
  return { cap, fill, soldOut, tickets: round10(t) };
}
function gigCash(p, v, songs) {
  const ev = activeEvent(p, v);
  const limit = ev && ev.id === 'viral' ? 5 : drawStars(p);
  const { cap, fill, soldOut, tickets } = ticketSales(p, v, songs, limit);
  const full = ticketSales(p, v, songs, 5).tickets;   // what the same set would sell with a maxed-out draw
  const lostToDraw = full - tickets;
  const repeat = !!p.records[v.id];
  const merch = round10(tickets * ((p.boosts && p.boosts.merch ? 0.5 : 0) + (ev && ev.id === 'merch' ? 0.5 : 0)));
  let eventCash = 0;
  if (ev && songs.length) {
    const avg = songs.reduce((s, x) => s + x.stars, 0) / songs.length;
    if (ev.id === 'bet' && avg >= 4) eventCash = round10(tickets * 0.5);
    if (ev.id === 'opener' && songs[0].stars >= 3) eventCash = round10(tickets * 0.25);
    if (ev.id === 'scalpers') eventCash = -round10(tickets * 0.25);
    if (ev.id === 'rowdy' && !songs.every(x => x.stars >= 5)) eventCash = -round10(tickets * 0.2);
  }
  const eventLabel = ev ? eventDef(ev).name : '';
  const tr = travelCost(v, p);
  return { cap, fill, soldOut, repeat, tickets, merch, eventCash, eventLabel, draw: limit, lostToDraw, travel: tr.cost, travelLabel: tr.label, net: tickets + merch + eventCash - tr.cost };
}
function boostPrice(b, fame) { return b.base * ECONOMY.priceMult[fame.idx]; }
function buyBoost(p, id, cls) {
  const b = ECONOMY.boosts.find(x => x.id === id);
  const fame = fameFor(totalFans(p));
  const price = boostPrice(b, fame);
  if (p.boosts[id]) return { ok: false, msg: 'You already have this boost ready.' };
  if (b.needsClass && !cls) return { ok: false, msg: 'Pick a class for the session player.' };
  if (p.cash < price) return { ok: false, msg: 'Not enough cash.' };
  p.cash -= price;
  p.boosts[id] = b.needsClass ? cls : true;
  addLedger(p, b.name + (b.needsClass ? ' (' + cls + ')' : ''), -price);
  return { ok: true, price };
}
function addLedger(p, label, amount) {
  p.ledger = p.ledger || [];
  p.ledger.push({ at: Date.now(), label, amount });
  if (p.ledger.length > 200) p.ledger = p.ledger.slice(-200);
}

// Record a played set. Returns a summary of what changed.
function recordSet(p, v, songs, manualAdjust) {
  const before = totalFans(p);
  const fameBefore = fameFor(before);
  const stars = songs.reduce((s, x) => s + x.stars, 0);
  const lines = computeBonuses(p, v, songs);
  const bonus = Math.max(0, lines.reduce((s, l) => s + l.amount, 0) + (manualAdjust || 0));
  const cash = gigCash(p, v, songs);
  const usedBoosts = Object.keys(p.boosts || {}).filter(k => k !== 'pyro' || tierIdx(v.fame) >= 2);
  const old = p.records[v.id];
  const firstClear = !old;
  const newTotal = stars + bonus;
  const oldTotal = old ? old.stars + old.bonus : -1;
  const improved = newTotal > oldTotal;
  if (improved) p.records[v.id] = { stars, bonus, songs, at: Date.now(), plays: (old ? old.plays || 1 : 0) + 1 };
  else old.plays = (old.plays || 1) + 1;
  p.setsPlayed = (p.setsPlayed || 0) + 1;
  p.cash = (p.cash || 0) + cash.net;
  addLedger(p, 'Gig: ' + v.name + (cash.travel ? ' (after ' + cash.travelLabel.toLowerCase() + ')' : ''), cash.net);
  for (const k of usedBoosts) delete p.boosts[k];
  p.lastCity = v.city;
  const event = activeEvent(p, v);
  if (p.rolled) delete p.rolled[v.id];
  const after = totalFans(p);
  const fameAfter = fameFor(after);
  const res = { stars, bonus, lines, newTotal, oldTotal, improved, firstClear, fansGained: after - before, fameBefore, fameAfter, cash, usedBoosts, event };
  if (firstClear && v.fame === 'Elite') pushEvent(p, 'reward', 'Elite show complete!', v.name + ', ' + v.loc);
  else if (firstClear) pushEvent(p, 'reward', 'New song unlocked!', v.reward + ' (' + v.era + ')');
  if (fameAfter.key !== fameBefore.key) pushEvent(p, 'tier', 'Tier up: ' + fameAfter.label + '!', after.toLocaleString() + ' fans');
  pushEvent(p, 'set', v.name, (improved ? '+' + (after - before).toLocaleString() + ' fans · ' : '') + money(cash.net));
  return res;
}

function money(x) { return (x < 0 ? '−$' : '$') + Math.abs(Math.round(x)).toLocaleString(); }

function pushEvent(p, kind, title, sub) {
  p.events = p.events || [];
  p.events.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), kind, title, sub });
  if (p.events.length > 40) p.events = p.events.slice(-40);
}

// ---------- Owned on-disc songs ----------
// p.owned.games: game id -> true when the player has that disc's songs (RB3 is ticked by default: RB3DX needs it).
// p.owned.songs: 'game#index' -> true/false for single songs that differ from their game's box.
const DEFAULT_GAMES = { rb3: true };
function ownedState(p) {
  if (!p.owned) p.owned = { games: { ...DEFAULT_GAMES }, songs: {} };
  p.owned.games = p.owned.games || {}; p.owned.songs = p.owned.songs || {};
  return p.owned;
}
function discById(id) { return (DATA.discs || []).find(g => g.id === id); }
function discDefault(p, g, i) { return !!ownedState(p).games[g.id] && !g.songs[i].noExport; }
function discSongOwned(p, g, i) { const o = ownedState(p), k = g.id + '#' + i; return k in o.songs ? !!o.songs[k] : discDefault(p, g, i); }
function discOwnedCount(p, g) { return g.songs.filter((_, i) => discSongOwned(p, g, i)).length; }
function setDiscGame(p, id, on) {
  const o = ownedState(p);
  if (on) o.games[id] = true; else delete o.games[id];
  Object.keys(o.songs).forEach(k => { if (k.startsWith(id + '#')) delete o.songs[k]; });
}
function setDiscSong(p, id, i, on) {
  const o = ownedState(p), g = discById(id), k = id + '#' + i;
  if (on === discDefault(p, g, i)) delete o.songs[k]; else o.songs[k] = on;
}
const songKey = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
let ownIdx = null, ownSig = '';
function ownedIndex(p) {
  const sig = JSON.stringify(ownedState(p));
  if (ownIdx && sig === ownSig) return ownIdx;
  ownIdx = new Map(); ownSig = sig;
  (DATA.discs || []).forEach(g => g.songs.forEach((s, i) => {
    if (!discSongOwned(p, g, i)) return;
    const k = songKey(s.t);
    if (!ownIdx.has(k)) ownIdx.set(k, []);
    ownIdx.get(k).push({ a: songKey(s.a), game: g.name });
  }));
  return ownIdx;
}
// Name of an owned disc that already has this reward song, or ''.
function ownedSource(p, v, i) {
  if (!v) return '';
  let t, a;
  if (v.songs && v.songs.length) { t = v.songs[i].t; a = v.songs[i].a; }
  else { const m = String(v.reward).match(/^"(.+)" – (.+)$/); if (!m) return ''; t = m[1]; a = m[2]; }
  const hits = ownedIndex(p).get(songKey(t));
  if (!hits) return '';
  const who = songKey(a || v.reward);
  const hit = hits.find(x => x.a && (who.includes(x.a) || x.a.includes(songKey(a || '') || '\u0000')));
  return hit ? hit.game : '';
}

// ---------- Random events ----------
// Booking a show may roll one event for it (chance set per career in Settings). The roll is kept in
// p.rolled[venueId] (null = no event) until a set is recorded there, so re-booking can't re-roll it.
const EVENT_DEFAULT_CHANCE = 25;
const EVENTS = [
  { id: 'bet', name: "Promoter's bet", kind: 'good', desc: 'Average 4★ or better per song and the promoter adds a bonus of 50% of ticket sales.' },
  { id: 'viral', name: 'Viral clip', kind: 'good', desc: 'A clip of your last show blew up. Tonight your ticket draw counts as 5★.' },
  { id: 'merch', name: 'Merch rush', kind: 'good', desc: 'Fans mob the merch table: +50% cash on top of ticket sales.' },
  { id: 'critic', name: 'Critic in the crowd', kind: 'good', desc: 'Get 4★ or better on every song for a glowing review: +25% of your stars as bonus stars.' },
  { id: 'encore', name: 'Encore request', kind: 'twist', songs: 1, desc: 'The crowd wants one more: add {song} as an extra last song. It doesn\'t have to meet the venue\'s requirement; 4★ or better on it earns +2 bonus stars.' },
  { id: 'opener', name: 'Radio request', kind: 'twist', songs: 1, desc: 'A local station asks you to open with {song}. It doesn\'t have to meet the venue\'s requirement; 3★ or better on it and the station pays 25% of ticket sales.' },
  { id: 'shuffle', name: 'Shuffle night', kind: 'twist', songs: 'set', desc: "The setlist is picked for you: {songs}, in that order. The venue's requirement doesn't apply tonight, and every song at 4★ or better earns +1 bonus star." },
  { id: 'scalpers', name: 'Scalpers', kind: 'bad', desc: 'Scalpers grabbed a chunk of the tickets: ticket sales −25%.' },
  { id: 'rowdy', name: 'Rowdy crowd', kind: 'bad', desc: 'Something got broken: a repair bill of 20% of ticket sales, unless you keep the room happy with 5★ or better on every song.' },
];
function eventSettings(p) {
  p.settings = p.settings || {};
  if (typeof p.settings.eventChance !== 'number') p.settings.eventChance = EVENT_DEFAULT_CHANCE;
  p.settings.eventsOff = p.settings.eventsOff || {};
  return p.settings;
}
function eventDef(ev) { return EVENTS.find(e => e.id === (ev && ev.id)) || null; }
function activeEvent(p, v) { return (v && p.rolled && p.rolled[v.id]) || null; }
const songName = s => `"${s.t}" by ${s.a}`;
function eventText(ev, generic) {
  const d = eventDef(ev); if (!d) return '';
  if (generic) return d.desc.replace('{song}', 'a random song you own').replace('{songs}', 'random songs you own');
  return d.desc.replace('{song}', ev.songs[0] ? songName(ev.songs[0]) : 'a song').replace('{songs}', ev.songs.map(songName).join(', '));
}
function packArtist(v) {
  const m = String(v.reward).match(/ – (.+?) \(/);
  return m ? m[1] : String(v.reward).replace(/\s*\(.*\)$/, '').replace(/\s+\d+$/, '');
}
// Every song the player can play: owned discs plus downloaded rewards.
function ownedSongs(p) {
  const out = [], seen = new Set();
  const add = (t, a, src) => { const k = songKey(t) + '|' + songKey(a); if (seen.has(k)) return; seen.add(k); out.push({ t, a, src }); };
  (DATA.discs || []).forEach(g => g.songs.forEach((s, i) => { if (discSongOwned(p, g, i)) add(s.t, s.a, g.name); }));
  Object.keys(p.records || {}).forEach(id => {
    const v = venueById[id];
    if (!v || v.fame === 'Elite') return;
    const s = rewardSongs(v);
    if (s) s.forEach((x, i) => { if (p.downloaded[v.id] || p.downloaded[v.id + '#' + i]) add(x.t, x.a || packArtist(v), 'DLC'); });
    else if (p.downloaded[v.id]) { const m = String(v.reward).match(/^"(.+)" – (.+)$/); if (m) add(m[1], m[2], 'DLC'); }
  });
  return out;
}
function rollEvent(p, v, rnd = Math.random) {
  const st = eventSettings(p);
  p.rolled = p.rolled || {};
  if (v.id in p.rolled) return p.rolled[v.id];
  let ev = null;
  if (rnd() * 100 < st.eventChance) {
    const pool = ownedSongs(p), n = v.len || 2;
    const options = EVENTS.filter(e => !st.eventsOff[e.id] && (!e.songs || pool.length >= (e.songs === 'set' ? n : 1)));
    if (options.length) {
      const e = options[Math.floor(rnd() * options.length)];
      const a = pool.slice(), picked = [], k = e.songs === 'set' ? n : e.songs || 0;
      while (picked.length < k && a.length) picked.push(a.splice(Math.floor(rnd() * a.length), 1)[0]);
      ev = { id: e.id, songs: picked.map(({ t, a: artist }) => ({ t, a: artist })), at: Date.now() };
    }
  }
  p.rolled[v.id] = ev;
  if (ev) pushEvent(p, 'event', 'Random event: ' + eventDef(ev).name, v.name + ' · ' + eventText(ev));
  return ev;
}
// Song count the set dialog starts with for this venue.
function setLength(p, v) {
  const ev = activeEvent(p, v);
  if (ev && ev.id === 'shuffle' && ev.songs.length) return ev.songs.length;
  return (v.len || 2) + (ev && ev.id === 'encore' ? 1 : 0);
}

// ---------- Downloads ----------
// Singles are ticked as a whole (downloaded[venueId]). Packs and albums can also be ticked song by
// song (downloaded[venueId + '#' + songIndex]); a fully ticked pack collapses back to downloaded[venueId].
function rewardSongs(v) { return v && v.songs && v.songs.length ? v.songs : null; }
function songDone(p, v, i) { return !!(p.downloaded[v.id] || p.downloaded[v.id + '#' + i] || ownedSource(p, v, i)); }
function rewardDone(p, v) { const s = rewardSongs(v); return s ? s.every((_, i) => songDone(p, v, i)) : !!(p.downloaded[v.id] || ownedSource(p, v, 0)); }
function songsLeft(p, v) { const s = rewardSongs(v); return s ? s.filter((_, i) => !songDone(p, v, i)).length : (rewardDone(p, v) ? 0 : 1); }
function setDownloaded(p, v, i, on) {          // i = null ticks or unticks the whole reward
  const s = rewardSongs(v);
  const key = k => v.id + '#' + k;
  const clearSongs = () => { if (s) s.forEach((_, k) => delete p.downloaded[key(k)]); };
  if (i == null || !s) { clearSongs(); if (on) p.downloaded[v.id] = true; else delete p.downloaded[v.id]; return; }
  if (!on && p.downloaded[v.id]) {             // unticking one song of a finished pack
    delete p.downloaded[v.id];
    s.forEach((_, k) => { if (k !== i) p.downloaded[key(k)] = true; });
    return;
  }
  if (on) p.downloaded[key(i)] = true; else delete p.downloaded[key(i)];
  if (s.every((_, k) => p.downloaded[key(k)])) { clearSongs(); p.downloaded[v.id] = true; }
}

// ---------- Challenges ----------
function limitKind(limit) {
  const l = (limit || '').toLowerCase();
  if (l === 'once') return 'once';
  if (l.includes('fame tier')) return 'tier';
  if (l.includes('between venue')) return 'between';
  if (l.startsWith('once per')) return 'note'; // per instrument / per album / per Pro instrument
  return 'unlimited';
}

function challengeStatus(p, ch, fame) {
  const entries = p.challengeLog.filter(e => e.name === ch.name);
  const unlockIdx = tierIdx(ch.unlock);
  const kind = limitKind(ch.limit);
  if (fame.idx < unlockIdx) return { state: 'locked', text: 'Unlocks at ' + ch.unlock + ' tier', entries, kind };
  if (kind === 'once' && entries.length) return { state: 'done', text: 'Completed', entries, kind };
  if (kind === 'tier' && entries.some(e => e.tierKey === fame.key)) return { state: 'done', text: 'Done for ' + fame.label + ' (recharges at ' + fame.next + ')', entries, kind };
  if (kind === 'between' && entries.length && (p.fanRequestAtSet ?? -1) >= (p.setsPlayed || 0)) return { state: 'done', text: 'Play a venue setlist to recharge', entries, kind };
  return { state: 'open', text: kind === 'note' ? 'Available (one per ' + ch.limit.replace(/^Once per /i, '') + ')' : 'Available', entries, kind };
}

function logChallenge(p, ch, note) {
  const fans = totalFans(p);
  const fame = fameFor(fans);
  const st = challengeStatus(p, ch, fame);
  if (st.state !== 'open') return { ok: false, msg: st.text };
  if (st.kind === 'note') {
    const n = (note || '').trim();
    if (!n) return { ok: false, msg: 'Say which ' + ch.limit.replace(/^Once per /i, '') + ' this was.' };
    if (st.entries.some(e => (e.note || '').trim().toLowerCase() === n.toLowerCase())) return { ok: false, msg: 'Already logged for "' + n + '".' };
  }
  const rateTier = TIER_NAMES[fame.idx];
  const gained = ch.reward * rateFor(rateTier);
  p.challengeLog.push({ id: Date.now().toString(36), name: ch.name, tierLabel: fame.label, tierKey: fame.key, rateTier, fans: gained, note: (note || '').trim(), at: Date.now() });
  if (st.kind === 'between') p.fanRequestAtSet = p.setsPlayed || 0;
  const fameAfter = fameFor(totalFans(p));
  pushEvent(p, 'challenge', 'Challenge: ' + ch.name, '+' + gained.toLocaleString() + ' fans');
  if (fameAfter.key !== fame.key) pushEvent(p, 'tier', 'Tier up: ' + fameAfter.label + '!', totalFans(p).toLocaleString() + ' fans');
  return { ok: true, fans: gained };
}

// Progress hints for milestone challenges that the app can measure.
function challengeHint(p, ch) {
  const done = Object.keys(p.records).map(id => venueById[id]).filter(Boolean);
  const home = homeOf(p);
  switch (ch.name) {
    case 'Road Dog': return done.length + ' / 10 venues completed';
    case 'Sold Out': return done.filter(v => v.fame === 'Plane').length ? 'You have completed a Plane venue' : 'No Plane venue completed yet';
    case 'World Tour': {
      const cont = new Set(done.map(v => cityById[v.city].continent));
      return cont.size + ' / 3 continents';
    }
    case 'Local Legend': {
      if (!home) return 'Pick a home city first';
      const need = DATA.venues.filter(v => !v.world && (home.van ? v.van === home.van : v.city === home.id) && tierIdx(v.fame) <= 1);
      const have = need.filter(v => p.records[v.id]).length;
      return have + ' / ' + need.length + ' None and Van venues in your home Van Region';
    }
    default: return '';
  }
}

// ---------- Storage ----------
const Store = {
  mem: {},
  get(k) { try { const s = localStorage.getItem(k); return s == null ? null : JSON.parse(s); } catch (e) { return this.mem[k] ?? null; } },
  set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable: keep in memory */ } },
  del(k) { delete this.mem[k]; try { localStorage.removeItem(k); } catch (e) { } },
};
const KEY_INDEX = 'shred.index';
function profileKey(id) { return 'shred.profile.' + id; }
function loadIndex() { return Store.get(KEY_INDEX) || { profiles: [], active: '' }; }
function saveIndex(ix) { Store.set(KEY_INDEX, ix); }
function loadProfile(id) { return id ? normalize(Store.get(profileKey(id))) : null; }
function saveProfile(p) { p.updated = Date.now(); Store.set(profileKey(p.id), p); }

if (typeof module !== 'undefined') module.exports = { EVENTS, eventSettings, rollEvent, activeEvent, eventText, ownedSongs, setLength, ownedState, discSongOwned, discOwnedCount, setDiscGame, setDiscSong, ownedSource, drawStars, nextDraw, buyDraw, rewardSongs, songDone, rewardDone, songsLeft, setDownloaded, VENUE_TIERS, ECONOMY, gigCash, travelCost, buyBoost, boostPrice, normalize, money, fameFor, access, computeBonuses, recordSet, totalFans, newProfile, challengeStatus, logChallenge, challengeHint, cityById, venueById, roman };
