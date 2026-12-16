// Shredsheet Career: live spectator link.
// The streamer's panel writes the career to a secret GitHub Gist after each change;
// index.html?watch=<gist id> reads it back and shows a read-only panel.
'use strict';

const LIVE = (() => {
  const API = 'https://api.github.com/gists';
  const FILE = 'shredsheet-career.json';
  const TOKEN_KEY = 'shred.gistToken';
  const cfgKey = pid => 'shred.live.' + pid;
  const POLL_MS = 30000;
  const watchId = (new URLSearchParams(location.search).get('watch') || '').replace(/[^0-9a-f]/gi, '');

  const status = { state: 'off', at: 0, msg: '' };   // off | sending | ok | error
  let onStatus = () => {};
  let timer = null, pending = null, busy = false;

  const headers = tok => ({
    Accept: 'application/vnd.github+json',
    ...(tok ? { Authorization: 'Bearer ' + tok } : {}),
  });
  const token = () => Store.get(TOKEN_KEY) || '';
  const setToken = t => (t ? Store.set(TOKEN_KEY, t) : Store.del(TOKEN_KEY));
  const cfg = pid => Store.get(cfgKey(pid)) || null;
  const setCfg = (pid, c) => (c ? Store.set(cfgKey(pid), c) : Store.del(cfgKey(pid)));
  // a Clone Hero library can run to thousands of songs; spectators only need its size
  const payload = p => {
    const { chSongs, ...rest } = p;
    if (chSongs && chSongs.length) rest.chSongCount = chSongs.length;
    return JSON.stringify({ app: 'shredsheet-career', version: 1, sharedAt: Date.now(), profile: rest });
  };
  const set = (state, msg = '') => { status.state = state; status.msg = msg; if (state === 'ok') status.at = Date.now(); onStatus(status); };

  async function call(method, url, body, tok) {
    let r;
    try {
      r = await fetch(url, {
        method, cache: 'no-store',
        headers: { ...headers(tok), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw new Error("Couldn't reach GitHub. Check your connection."); }
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).message || ''; } catch (e) { /* no body */ }
      if (r.status === 401) throw new Error('GitHub rejected the token. It may have expired: make a new one and start sharing again.');
      if (r.status === 404) throw new Error("That gist is gone, or this token can't write to it. Stop sharing and start again.");
      if (r.status === 403 || r.status === 422) throw new Error(`GitHub refused: ${m || r.status}. Make sure the token has the "gist" scope.`);
      throw new Error(`GitHub said ${r.status}${m ? ': ' + m : ''}`);
    }
    return r.status === 204 ? null : r.json();
  }

  // ---------- streamer side ----------
  async function start(p, tok) {
    set('sending');
    try {
      const g = await call('POST', API, {
        description: `Shredsheet Career: ${p.band} (live spectator feed)`,
        public: false,
        files: { [FILE]: { content: payload(p) } },
      }, tok);
      setToken(tok);
      setCfg(p.id, { gist: g.id, on: true });
      set('ok');
      return g.id;
    } catch (e) { set('error', e.message); throw e; }
  }
  async function stop(pid, removeGist) {
    const c = cfg(pid);
    setCfg(pid, null);
    clearTimeout(timer); pending = null;
    set('off');
    if (removeGist && c && token()) { try { await call('DELETE', `${API}/${c.gist}`, null, token()); } catch (e) { /* already gone */ } }
  }
  function pause(pid, paused) { const c = cfg(pid); if (!c) return; c.on = !paused; setCfg(pid, c); set(paused ? 'off' : status.state === 'off' ? 'ok' : status.state); }
  function queue(p, now) {
    const c = cfg(p.id);
    if (!c || !c.on || !token()) return;
    pending = p;
    clearTimeout(timer);
    timer = setTimeout(flush, now ? 0 : 2500);   // wait for a burst of edits to settle
  }
  async function flush() {
    if (busy) { timer = setTimeout(flush, 1000); return; }
    const p = pending; pending = null;
    if (!p) return;
    const c = cfg(p.id);
    if (!c || !c.on) return;
    busy = true; set('sending');
    try { await call('PATCH', `${API}/${c.gist}`, { files: { [FILE]: { content: payload(p) } } }, token()); set('ok'); }
    catch (e) { set('error', e.message); }
    busy = false;
  }
  function watchUrl(gist) {
    const base = location.href.replace(/[^/]*([?#].*)?$/, '');
    return base + '?watch=' + gist;
  }

  // ---------- spectator side ----------
  let etag = '', lastText = '';
  async function fetchWatched() {
    const h = headers();
    if (etag) h['If-None-Match'] = etag;          // unchanged gists answer 304, which is cheap
    let r;
    try { r = await fetch(`${API}/${watchId}`, { headers: h, cache: 'no-store' }); }
    catch (e) { throw Object.assign(new Error("Couldn't reach GitHub."), { retry: POLL_MS }); }
    if (r.status === 304) return null;
    if (r.status === 404) throw Object.assign(new Error('This live link has ended or never existed.'), { gone: true });
    if (r.status === 403 || r.status === 429) {
      const reset = Number(r.headers.get('x-ratelimit-reset')) * 1000;
      const wait = Math.max(60000, Math.min(15 * 60000, (reset || 0) - Date.now()));
      throw Object.assign(new Error('GitHub is limiting how often this page can check.'), { retry: wait });
    }
    if (!r.ok) throw Object.assign(new Error('GitHub said ' + r.status), { retry: POLL_MS });
    etag = r.headers.get('ETag') || '';
    const g = await r.json();
    const f = (g.files && (g.files[FILE] || Object.values(g.files)[0])) || null;
    if (!f) throw Object.assign(new Error('This gist has no career in it.'), { gone: true });
    let text = f.content;
    if (f.truncated) text = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
    if (text === lastText) return null;
    lastText = text;
    const obj = JSON.parse(text);
    return { profile: obj.profile || obj, sharedAt: obj.sharedAt || Date.parse(g.updated_at) || Date.now() };
  }

  return {
    watchId, POLL_MS, status, token, setToken, cfg, start, stop, pause, queue, watchUrl, fetchWatched,
    set onStatus(fn) { onStatus = fn || (() => {}); },
  };
})();
