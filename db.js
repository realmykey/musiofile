// Data layer: signed Nostr events (kind 30078) on public relays.
// A player and a band are each a key pair. Whoever holds a band's key can edit the band.
const DB = (() => {
const KIND = 30078, PRE = 'musiofile:', HEX = /^[0-9a-f]{64}$/, RID = /^[a-z0-9]{12}$/;
const S = {people: {}, bands: {}, blocks: {}, posts: {}, gigs: {}, events: {}};
const T = {people: ['profile', 'player'], bands: ['band', 'band'], blocks: ['wall:', 'wall'], posts: ['post:', 'post'], gigs: ['gig:', 'gig'], events: ['plan:', null]};
const tag = t => 'musiofile-' + t;
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const un = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('mf.' + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem('mf.' + k, JSON.stringify(v)); return true } catch { return false } }
};

/* ---------- cleaning: everything from a relay was written by a stranger ---------- */
const s = (v, n = 200) => typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '';
const yr = v => /^\d{4}$/.test(s(v)) ? s(v) : '';
const date = v => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s(v)) ? v : '';
const time = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(s(v)) ? v : '';
const num = (v, a, b, d) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const list = (v, f, n = 40) => Array.isArray(v) ? v.slice(0, n).map(f).filter(Boolean) : [];
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const keysOf = (v, re, f, n = 100) => Object.fromEntries(Object.entries(obj(v)).filter(([k]) => re.test(k)).slice(0, n).map(([k, x]) => [k, f(x)]).filter(x => x[1] !== undefined));
const link = v => /^https:\/\//i.test(s(v, 500)) ? s(v, 500) : '';
const pic = v => {
  v = s(v, 60000);
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)) return v;
  return CONFIG.MEDIA.some(m => v.startsWith(m + '/') && /^[0-9a-f]{64}(\.\w{2,5})?$/.test(v.slice(m.length + 1))) ? v : '';
};
const theme = v => /^#[0-9a-f]{6}$/i.test(v?.bg) && /^#[0-9a-f]{6}$/i.test(v?.acc) ? {bg: v.bg, acc: v.acc, font: num(+v.font, 0, 7, 0) | 0} : undefined;
const pks = v => list(v, x => HEX.test(x) && x, 60);
const links = v => list(v, x => link(x?.u) && {u: link(x.u)}, 12);
const when = o => ({title: s(o.title), date: date(o.date), start: time(o.start), end: time(o.end), place: s(o.place)});
const CLEAN = {
  people: o => ({name: s(o.name, 80), real: s(o.real, 80), city: s(o.city, 80), bio: s(o.bio, 3000), photo: pic(o.photo), links: links(o.links), theme: theme(o.theme), bands: pks(o.bands),
    instruments: list(o.instruments, i => s(i?.n, 60) && {n: s(i.n, 60), y: yr(i.y)}, 20), history: list(o.history, h => s(h?.b, 80) && {b: s(h.b, 80), f: yr(h.f), t: yr(h.t)}),
    hideActivity: s(o.hideActivity, 1), activity: keysOf(o.activity, /^\d{4}-\d\d$/, x => num(x, 0, 999, undefined))}),
  bands: o => ({name: s(o.name, 80), genre: s(o.genre, 80), city: s(o.city, 80), since: yr(o.since), bio: s(o.bio, 3000), photo: pic(o.photo), links: links(o.links), theme: theme(o.theme), members: pks(o.members),
    guests: list(o.guests, g => s(g?.n, 60) && {n: s(g.n, 60), r: s(g.r, 60)}), timeline: list(o.timeline, t => s(t?.t) && {y: yr(t.y), t: s(t.t)}, 80)}),
  blocks: o => ({type: ['photo', 'poster', 'track'].includes(o.type) ? o.type : 'note', text: s(o.text, 1500), title: s(o.title), date: date(o.date), place: s(o.place), url: link(o.url), img: pic(o.img), color: s(o.color, 12),
    x: num(o.x, 0, 90, 2), y: num(o.y, 0, 1500, 2), w: num(o.w, 14, 100, 28), r: num(o.r, -10, 10, 0), z: num(o.z, 0, 1e5, 1) | 0}),
  posts: o => ({kind: ['gig', 'jam'].includes(o.kind) ? o.kind : 'player', title: s(o.title, 120), text: s(o.text, 3000), city: s(o.city, 80), date: date(o.date), band: HEX.test(o.band) ? o.band : '', contact: s(o.contact, 120), url: link(o.url), img: pic(o.img), at: num(o.at, 0, Date.now(), 0)}),
  gigs: o => ({...when(o), type: 'gig'}),
  events: o => ({...when(o), type: ['jam', 'gig', 'meeting'].includes(o.type) ? o.type : 'rehearsal', plan: s(o.plan, 8000), links: links(o.links), journal: s(o.journal, 20000), public: s(o.public, 1),
    goals: keysOf(o.goals, /^[a-z0-9]{12}$/, g => g && s(g.t) ? {t: s(g.t), d: !!g.d, o: num(g.o, 0, 1e15, 0)} : undefined), going: keysOf(o.going, HEX, x => !!x), there: keysOf(o.there, HEX, x => !!x)})
};
const usable = (c, o) => c === 'people' || c === 'bands' || c === 'posts' ? !!(o.name || o.title) : c === 'events' || c === 'gigs' ? !!o.date : true;

/* ---------- keys ---------- */
const K = ls.get('keys', {me: null, bands: {}, left: []});
let me = K.me ? N.getPublicKey(un(K.me)) : null;
const secret = pk => pk === me ? K.me : K.bands[pk];
const box = {};
const self = pk => box[pk] ??= N.nip44.v2.utils.getConversationKey(un(secret(pk)), pk);
const keepKeys = () => { if (!ls.set('keys', K)) throw new Error('This browser is blocking storage, so your key can’t be kept. Turn off private browsing and try again.') };

/* ---------- store ---------- */
const latest = new Map(), subs = new Map(), relays = [], acks = new Map(), pend = new Map();
const on = {change() {}, fail() {}};
let ct; const changed = () => { ct ??= setTimeout(() => { ct = null; on.change() }, 80) };
const addr = ev => ev.pubkey + ':' + (ev.tags.find(t => t[0] === 'd')?.[1] ?? '');
let pt; const flushCache = () => { clearTimeout(pt); pt = null; if (!pend.size) return; const o = ls.get('ev', {}); for (const [a, x] of pend) if (!o[a] || o[a].ev.created_at < x.ev.created_at || o[a].ev.id === x.ev.id) o[a] = x; pend.clear(); ls.set('ev', o) };
const cache = (ev, sent, now) => { pend.set(addr(ev), {ev, s: sent ? 1 : 0}); if (now) flushCache(); else pt ??= setTimeout(flushCache, 400) };
const ingest = (ev, fromRelay) => {
  try {
    if (ev?.kind !== KIND || !HEX.test(ev.pubkey) || !Array.isArray(ev.tags) || typeof ev.content !== 'string' || ev.content.length > 100000) return;
    if (ev.created_at > Date.now() / 1000 + 900) return;
    const a = addr(ev), d = a.slice(65); if (!d.startsWith(PRE)) return;
    const old = latest.get(a); if (old && (old.created_at > ev.created_at || old.id === ev.id || (old.created_at === ev.created_at && old.id < ev.id))) return;
    const name = d.slice(PRE.length), mine = !!secret(ev.pubkey);
    if (name.startsWith('feed:')) { if (mine && (!fromRelay || N.verifyEvent(ev))) latest.set(a, ev); return }
    const c = name === 'keys' ? 'keys' : Object.keys(T).find(k => T[k][0].endsWith(':') ? name.startsWith(T[k][0]) : name === T[k][0]);
    if (!c || ((c === 'events' || c === 'keys') && !mine)) return;
    if (fromRelay && !N.verifyEvent(ev)) return;
    const o = obj(JSON.parse(c === 'events' || c === 'keys' ? N.nip44.v2.decrypt(ev.content, self(ev.pubkey)) : ev.content));
    if (c === 'keys') { latest.set(a, ev); if (ev.pubkey === me) mergeKeys(o); return }
    const rid = T[c][0].endsWith(':') ? name.slice(T[c][0].length) : ''; if (rid && !RID.test(rid) || !rid && T[c][0].endsWith(':')) return;
    const id = ev.pubkey + rid, v = o.deleted ? null : CLEAN[c](o);
    latest.set(a, ev);
    if (v && usable(c, v)) S[c][id] = {...v, id, rid, owner: ev.pubkey}; else delete S[c][id];
    if (mine && fromRelay) cache(ev, 1);
    changed();
  } catch { /* unreadable event: ignore */ }
};
const emit = (pk, d, content, t, priv) => {
  const body = typeof content === 'string' ? content : JSON.stringify(content);
  if (new Blob([body]).size > 45000) throw new Error('That’s too much for one entry. Shorten the text a little.');
  const a = pk + ':' + PRE + d, tags = [['d', PRE + d]]; if (t) tags.push(['t', tag(t)]);
  const ev = N.finalizeEvent({kind: KIND, created_at: Math.max(Math.floor(Date.now() / 1000), (latest.get(a)?.created_at ?? 0) + 1), tags, content: priv ? N.nip44.v2.encrypt(body, self(pk)) : body}, un(secret(pk)));
  const plain = JSON.parse(JSON.stringify(ev)); ingest(plain); cache(plain, 0, true); send(plain); return plain;
};
const save = (c, owner, rid, data) => {
  if (!secret(owner)) throw new Error('Only the owner can change this.');
  const [d, t] = T[c]; emit(owner, d + (rid || ''), CLEAN[c](data), t, c === 'events'); return owner + (rid || '');
};
// Calendar feed: a short copy of a band's plans, encrypted with a key made from the band's own key.
// Whoever has the feed address can read titles, times and places, but can't edit or see the rest.
const b64 = b => btoa(Array.from(b, x => String.fromCharCode(x)).join(''));
const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const feedKey = pk => sha(new TextEncoder().encode('musiofile-feed:' + secret(pk)));
const feed = async (pk, f) => {
  const k = await feedKey(pk), iv = crypto.getRandomValues(new Uint8Array(12)), key = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt']);
  const c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(JSON.stringify(f))));
  emit(pk, 'feed:' + hex(await sha(k)).slice(0, 32), b64(iv) + '.' + b64(c));
};
const remove = (c, id) => {
  const o = S[c][id]; if (!o || !secret(o.owner)) return;
  const [d, t] = T[c], ev = emit(o.owner, d + o.rid, {deleted: true}, t, c === 'events');
  const del = JSON.parse(JSON.stringify(N.finalizeEvent({kind: 5, created_at: ev.created_at, tags: [['a', KIND + ':' + o.owner + ':' + PRE + d + o.rid], ['k', String(KIND)]], content: ''}, un(secret(o.owner)))));
  relays.forEach(r => r.up && r.ws.send(JSON.stringify(['EVENT', del])));
};

/* ---------- relays ---------- */
const mark = id => { for (const [a, ev] of latest) if (ev.id === id && secret(ev.pubkey)) cache(ev, 1) };
const send = ev => {
  const up = relays.filter(r => r.up);
  const x = {ok: false, no: 0, n: up.length, why: ''}; acks.set(ev.id, x);
  up.forEach(r => r.ws.send(JSON.stringify(['EVENT', ev])));
  x.t = setTimeout(() => { if (!x.ok) on.fail(x.why); acks.delete(ev.id) }, up.length ? 10000 : 1500);
};
const unsent = () => { flushCache(); for (const x of Object.values(ls.get('ev', {}))) if (!x.s && secret(x.ev.pubkey) && !acks.has(x.ev.id) && latest.get(addr(x.ev))?.id === x.ev.id) send(x.ev) };
const connect = r => {
  clearTimeout(r.t); let ws; try { ws = r.ws = new WebSocket(r.url) } catch { return }
  ws.onopen = () => { r.up = true; r.tries = 0; for (const [id, q] of subs) ws.send(JSON.stringify(['REQ', id, ...q.f])); setTimeout(unsent, 300); changed() };
  ws.onmessage = m => {
    let d; try { d = JSON.parse(m.data) } catch { return } if (!Array.isArray(d)) return;
    if (d[0] === 'EVENT') ingest(d[2], true);
    else if (d[0] === 'EOSE' || d[0] === 'CLOSED') { const q = subs.get(d[1]); if (q && d[0] === 'EOSE') { q.done = true; changed() } }
    else if (d[0] === 'OK') { const x = acks.get(d[1]); if (d[2] || /^(duplicate|replaced)/.test(d[3] || '')) { mark(d[1]); if (x) { x.ok = true } } else if (x) x.why = s(d[3], 160) }
  };
  ws.onclose = () => { if (r.ws !== ws) return; r.up = false; r.t = setTimeout(() => connect(r), Math.min(60000, 1500 * 2 ** r.tries++)); changed() };
};
const sub = (id, f) => {
  const key = JSON.stringify(f), q = subs.get(id); if (q?.key === key) return;
  subs.set(id, {f, key, done: false}); relays.forEach(r => r.up && r.ws.send(JSON.stringify(['REQ', id, ...f])));
};
const subMine = () => me && sub('mine', [me, ...Object.keys(K.bands)].map(a => ({kinds: [KIND], authors: [a], limit: 500})));
const watch = list => { list = [...new Set(list)].filter(x => HEX.test(x)).slice(0, 60); if (list.length) sub('page', [{kinds: [KIND], authors: list, '#t': Object.values(T).filter(t => t[1]).map(t => tag(t[1])), limit: 500}]) };
const done = id => !!subs.get(id)?.done;

/* ---------- identity ---------- */
const syncKeys = () => me && emit(me, 'keys', {bands: K.bands, left: K.left}, null, true);
const mergeKeys = o => {
  const left = [...new Set([...K.left, ...pks(o.left)])], theirs = keysOf(o.bands, HEX, x => HEX.test(x) ? x : undefined, 200); let grew = false;
  for (const [p, k] of Object.entries(theirs)) if (!K.bands[p] && !left.includes(p) && N.getPublicKey(un(k)) === p) { K.bands[p] = k; grew = true }
  for (const p of left) delete K.bands[p];
  const more = Object.keys(K.bands).some(p => !theirs[p]) || left.length > pks(o.left).length;
  K.left = left; ls.set('keys', K); if (grew) subMine(); if (more) setTimeout(syncKeys, 50); changed();
};
const readKey = t => { t = String(t).trim(); if (/nsec1[a-z0-9]+/.test(t)) { const d = N.nip19.decode(t.match(/nsec1[a-z0-9]+/)[0]); return hex(d.data) } if (HEX.test(t)) return t; throw new Error('That isn’t a recovery key. It starts with nsec1.') };
const setMe = h => { K.me = h; keepKeys(); me = N.getPublicKey(un(h)); delete box[me]; subMine(); changed(); return me };
const api = {
  feed, feedUrl: async pk => CONFIG.FEED.replace(/\/$/, '') + '/' + hex(await feedKey(pk)) + '.ics',
  S, on, ls, save, remove, watch, done, syncKeys,
  get me() { return me }, get bands() { return Object.keys(K.bands) }, can: pk => !!secret(pk),
  create: () => { const p = setMe(hex(N.generateSecretKey())); api.fresh = true; return p },
  restore: t => { const h = readKey(t); K.bands = {}; K.left = []; ls.set('ev', {}); return setMe(h) },
  key: () => N.nip19.nsecEncode(un(K.me)),
  newBand: () => { const k = hex(N.generateSecretKey()), p = N.getPublicKey(un(k)); K.bands[p] = k; keepKeys(); syncKeys(); subMine(); return p },
  bandOf: t => N.getPublicKey(un(readKey(t))),
  join: t => { const h = readKey(t), p = N.getPublicKey(un(h)); K.left = K.left.filter(x => x !== p); K.bands[p] = h; keepKeys(); syncKeys(); subMine(); return p },
  invite: pk => N.nip19.nsecEncode(un(K.bands[pk])),
  leave: pk => { delete K.bands[pk]; K.left.push(pk); keepKeys(); syncKeys(); for (const i in S.events) if (S.events[i].owner === pk) delete S.events[i]; subMine(); changed() },
  signOut: () => { ['keys', 'ev', 'saved', 'mute', 'again', 'steps'].forEach(k => localStorage.removeItem('mf.' + k)); location.hash = 'bands'; location.reload() },
  status: () => relays.map(r => [r.url, !!r.up]),
  waiting: () => Object.values(ls.get('ev', {})).filter(x => !x.s).length,

  // Photos go to a media server. If none takes it, a small copy travels inside the entry itself.
  async upload(big, small) {
    const h = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', await big.arrayBuffer())));
    const now = Math.floor(Date.now() / 1000), au = N.finalizeEvent({kind: 24242, created_at: now - 5, tags: [['t', 'upload'], ['x', h], ['expiration', String(now + 600)]], content: 'Upload photo'}, un(K.me));
    for (const m of CONFIG.MEDIA) try {
      const r = await fetch(m + '/upload', {method: 'PUT', body: big, signal: AbortSignal.timeout(20000), headers: {Authorization: 'Nostr ' + btoa(JSON.stringify(au)), 'Content-Type': 'image/jpeg'}});
      if (r.ok) return m + '/' + h + '.jpg';
    } catch { /* try the next one */ }
    return small();
  },
  start() {
    for (const x of Object.values(ls.get('ev', {}))) if (secret(x.ev?.pubkey)) ingest(x.ev);
    for (const [t, n] of [['player', 400], ['band', 400], ['post', 200], ['gig', 300]]) sub(t, [{kinds: [KIND], '#t': [tag(t)], limit: n}]);
    subMine(); for (const url of CONFIG.RELAYS) { const r = {url, tries: 0}; relays.push(r); connect(r) }
    addEventListener('online', () => relays.forEach(r => { if (!r.up) { r.tries = 0; connect(r) } }));
    addEventListener('storage', e => { if (e.key === 'mf.keys' && ls.get('keys', {}).me !== K.me) location.reload() });
    addEventListener('pagehide', flushCache); setInterval(unsent, 60000);
    // Relays may drop old entries, so each device sends its own ones again once a week.
    if (Date.now() - ls.get('again', 0) > 6048e5) setTimeout(async () => { if (!relays.some(r => r.up)) return; for (const x of Object.values(ls.get('ev', {}))) { if (latest.get(addr(x.ev))?.id === x.ev.id) relays.forEach(r => r.up && r.ws.send(JSON.stringify(['EVENT', x.ev]))); await new Promise(r => setTimeout(r, 400)) } ls.set('again', Date.now()) }, 20000);
  }
};
return api;
})();
