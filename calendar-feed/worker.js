// Musiofile calendar feed, a Cloudflare Worker. Paste this whole file into the Worker editor.
// It turns /<key>.ics into a calendar. The key in the address opens one encrypted feed, read only.
// Nothing is stored here.
const RELAYS = ['wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://relay.damus.io'];
const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const ask = (url, d) => new Promise(done => {
  const found = []; let ws;
  const end = () => { clearTimeout(t); try { ws.close() } catch {} done(found) };
  const t = setTimeout(end, 5000);
  try {
    ws = new WebSocket(url);
    ws.addEventListener('open', () => ws.send(JSON.stringify(['REQ', 'f', {kinds: [30078], '#d': [d], limit: 10}])));
    ws.addEventListener('message', m => { try { const x = JSON.parse(m.data); if (x[0] === 'EVENT' && found.length < 20) found.push(x[2]); else if (x[0] === 'EOSE' || x[0] === 'CLOSED') end() } catch {} });
    ws.addEventListener('error', end); ws.addEventListener('close', end);
  } catch { end() }
});

const text = s => String(s ?? '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n').replace(/[\x00-\x1f]/g, '');
const fold = l => { const out = []; let s = '', n = 0; for (const c of l) { const w = enc.encode(c).length; if (n + w > 73) { out.push(s); s = ' '; n = 1 } s += c; n += w } return [...out, s].join('\r\n') };
const ics = f => {
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Musiofile//Feed//EN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + text(f.name), 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const v of f.events || []) {
    if (!/^\d{8}(T\d{6}Z)?$/.test(v.s) || !/^\d{8}(T\d{6}Z)?$/.test(v.e) || !/^[a-z0-9]+$/.test(v.id)) continue;
    const p = v.s.length === 8 ? ';VALUE=DATE:' : ':';
    lines.push('BEGIN:VEVENT', 'UID:' + v.id + '@musiofile', 'DTSTAMP:' + now, 'DTSTART' + p + v.s, 'DTEND' + p + v.e, 'SUMMARY:' + text(v.t), 'LOCATION:' + text(v.p), 'DESCRIPTION:' + text(v.u), 'END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
};

export default {
  async fetch(request) {
    const m = /^\/([0-9a-f]{64})\.ics$/.exec(new URL(request.url).pathname);
    if (!m) return new Response('Musiofile calendar feed', {status: 404});
    const raw = Uint8Array.from(m[1].match(/../g), x => parseInt(x, 16));
    const d = 'musiofile:feed:' + hex(await crypto.subtle.digest('SHA-256', raw)).slice(0, 32);
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const all = (await Promise.all(RELAYS.map(r => ask(r, d)))).flat().filter(e => typeof e?.content === 'string').sort((a, b) => b.created_at - a.created_at);
    for (const e of all) try { // only someone in the band can make content that this key opens
      const [iv, c] = e.content.split('.').map(b64);
      const f = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, c)));
      return new Response(ics(f), {headers: {'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300', 'Referrer-Policy': 'no-referrer'}});
    } catch {}
    return new Response('No calendar found right now', {status: 503, headers: {'Retry-After': '600'}});
  }
};
