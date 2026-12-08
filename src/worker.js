import { DurableObject } from 'cloudflare:workers';
import { matchCommand } from './matcher.js';
import { importFromUrl, slugify } from './importer.js';
import { prompterHint } from './prompter.js';
import { malunokApi, malunokPage } from './malunok.js';
import { layout, esc, productCard, productPage, storefrontPage, landingPage, adminPage, loginPage, analyticsPage, aboutPage, termsPage, privacyPage } from './views.js';

const RESERVED = new Set(['api', 'go', 'live', 'static', 'catalog', 'control', 'analytics', 'login', 'logout', 'favicon.ico', 'robots.txt', 'sitemap.xml', 'pro-nas', 'umovy', 'konfidentsiinist', 'malunok']);
const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python|monitor/i;

// ---------- live room: one Durable Object per host, pushes BOOST to every open storefront ----------
export class LiveRoom extends DurableObject {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/broadcast') {
      const msg = await req.text();
      for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch {} }
      return Response.json({ sent: this.ctx.getWebSockets().length });
    }
    if (url.pathname === '/count') return Response.json({ viewers: this.ctx.getWebSockets().length });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected websocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, msg) { if (msg === 'ping') ws.send('pong'); }
  webSocketClose(ws, code) { try { ws.close(code, 'bye'); } catch {} }
  webSocketError(ws) { try { ws.close(1011, 'error'); } catch {} }
}

const room = (env, host) => env.LIVE.get(env.LIVE.idFromName(host));

// ---------- helpers ----------
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...extra } });
const parse = (s, d = []) => { try { return JSON.parse(s); } catch { return d; } };

function cookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}
// Host pages are open without a login (owner's choice, 08.12.2026). Set the worker var REQUIRE_LOGIN=1 to bring the token login back.
function isAdmin(req, env) {
  if (env.REQUIRE_LOGIN !== '1') return true;
  const t = cookie(req, 'byp_admin') || (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  return !!env.ADMIN_TOKEN && !!t && timingSafeEqual(t, env.ADMIN_TOKEN);
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// traffic source label: ?src=tiktok, else remembered cookie, else referrer host
function trafficSource(req, url) {
  const clean = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30) || null;
  const p = clean(url.searchParams.get('src'));
  if (p) return p;
  const c = clean(cookie(req, 'byp_src'));
  if (c) return c;
  try { const r = new URL(req.headers.get('referer') || ''); if (r.hostname !== url.hostname) return clean(r.hostname.replace(/^(www|m)\./, '').split('.')[0]); } catch {}
  return null;
}
const srcCookie = (url) => {
  const v = String(url.searchParams.get('src') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
  return v ? { 'set-cookie': `byp_src=${v}; Path=/; Max-Age=604800; Secure; SameSite=Lax` } : {};
};

// add SubIDs to affiliate links so the network reports sales per host / source / product / day
export function withSubids(link, { host, src, product }) {
  let u;
  try { u = new URL(link); } catch { return link; }
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const set = { subid: host, subid1: src, subid2: product, subid3: day };
  for (const [k, v] of Object.entries(set)) if (v && !u.searchParams.has(k)) u.searchParams.set(k, String(v).slice(0, 50));
  return u.href;
}

function hydrate(row) {
  if (!row) return row;
  return { ...row, specs: parse(row.specs), pros: parse(row.pros), cons: parse(row.cons), sources: parse(row.sources) };
}

async function getHost(env, slug) {
  return env.DB.prepare('SELECT * FROM hosts WHERE slug = ?').bind(slug).first();
}

async function offersFor(env, ids) {
  if (!ids.length) return {};
  const { results } = await env.DB.prepare(
    `SELECT * FROM offers WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY in_stock DESC, affiliate_url IS NULL, price IS NULL, price ASC`
  ).bind(...ids).all();
  const map = {};
  for (const o of results) (map[o.product_id] ||= []).push(o);
  return map;
}

async function showItems(env, host) {
  const { results } = await env.DB.prepare(
    `SELECT p.*, s.position FROM show_items s JOIN products p ON p.id = s.product_id WHERE s.host_slug = ? ORDER BY s.position`
  ).bind(host).all();
  const offers = await offersFor(env, results.map((r) => r.id));
  return results.map((r) => ({ ...hydrate(r), offers: offers[r.id] || [] }));
}

async function getProduct(env, id) {
  const p = hydrate(await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(id).first());
  if (!p) return null;
  p.offers = (await offersFor(env, [id]))[id] || [];
  return p;
}

function logEvent(env, ctx, ev) {
  ctx.waitUntil(env.DB.prepare('INSERT INTO events (host_slug, type, product_id, offer_id, source, detail) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(ev.host ?? null, ev.type, ev.product ?? null, ev.offer ?? null, ev.source ?? null, ev.detail ?? null).run().catch(() => {}));
}

async function boost(env, ctx, host, productId, source) {
  const product = await getProduct(env, productId);
  if (!product) return { ok: false, error: 'product_not_found' };
  const at = new Date().toISOString();
  await env.DB.prepare('UPDATE hosts SET boosted_product_id = ?, boosted_at = ?, pending_product_id = NULL, pending_at = NULL WHERE slug = ?').bind(productId, at, host).run();
  logEvent(env, ctx, { host, type: 'boost', product: productId, source });
  const pos = (await env.DB.prepare('SELECT position FROM show_items WHERE host_slug = ? AND product_id = ?').bind(host, productId).first())?.position || 0;
  const msg = JSON.stringify({ type: 'boost', id: productId, at, card: productCard(product, host, { boosted: true, pos }) });
  const res = await room(env, host).fetch('https://room/broadcast', { method: 'POST', body: msg });
  const { sent } = await res.json();
  return { ok: true, product: { id: product.id, name: product.name }, viewers: sent, link: `/${host}/${product.id}`, at };
}

// ---------- admin API ----------
async function api(req, env, ctx, path) {
  const url = new URL(req.url);

  if (path === '/api/login' && req.method === 'POST') {
    const { token } = await req.json().catch(() => ({}));
    if (!env.ADMIN_TOKEN || !token || !timingSafeEqual(String(token), env.ADMIN_TOKEN)) return json({ ok: false }, 401);
    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'content-type': 'application/json', 'set-cookie': `byp_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000` },
    });
  }

  // malunok: public upload + on-air screen, the rest admin only
  if (path === '/api/malunok' || path.startsWith('/api/malunok/')) return malunokApi(req, env, ctx, path, isAdmin(req, env));

  // public: current state for polling fallback
  const pub = path.match(/^\/api\/public\/([a-z0-9-]+)\/state$/);
  if (pub) {
    const h = await getHost(env, pub[1]);
    return h ? json({ boosted: h.boosted_product_id, at: h.boosted_at }) : json({ error: 'not_found' }, 404);
  }

  // public: contact form -> email via Resend
  if (path === '/api/contact' && req.method === 'POST') {
    const f = await req.json().catch(() => ({}));
    const name = String(f.name || '').trim().slice(0, 100);
    const email = String(f.email || '').trim().slice(0, 200);
    const message = String(f.message || '').trim().slice(0, 4000);
    // honeypot + "filled in under 3 seconds" = bot; pretend success
    if (f.website || Date.now() - Number(f.t || 0) < 3000) return json({ ok: true });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 5) return json({ ok: false, error: 'invalid' }, 400);
    if (!env.RESEND_API_KEY) return json({ ok: false, error: 'not_configured' }, 503);
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.CONTACT_FROM || 'BYP.me <noreply@byp.me>',
        to: [env.CONTACT_TO || 'hello@byp.me'],
        reply_to: email,
        subject: `byp.me: повідомлення від ${name || email}`,
        text: `Ім'я: ${name || '—'}\nEmail: ${email}\n\n${message}`,
      }),
    });
    if (!r.ok) return json({ ok: false, error: 'send_failed' }, 502);
    logEvent(env, ctx, { type: 'contact' });
    return json({ ok: true });
  }

  // public: Admitad postback -> conversions. URL set in Admitad: /api/postback?key=...&order_id={order_id}&status={status}...
  if (path === '/api/postback') {
    const q = url.searchParams;
    if (!env.POSTBACK_KEY || !timingSafeEqual(String(q.get('key') || ''), env.POSTBACK_KEY)) return json({ ok: false }, 403);
    const orderId = q.get('order_id') || q.get('action_id');
    if (!orderId) return json({ ok: false, error: 'order_id' }, 400);
    const num = (k) => { const n = Number(String(q.get(k) || '').replace(',', '.')); return Number.isFinite(n) && q.get(k) ? n : null; };
    const raw = String(q.get('status') || '').toLowerCase();
    const status = /approved|confirmed|1$/.test(raw) ? 'approved' : /declined|rejected|cancel|2$/.test(raw) ? 'declined' : 'pending';
    const v = (k) => (q.get(k) || '').slice(0, 100) || null;
    await env.DB.prepare(`INSERT INTO conversions (order_id, network, program, status, order_sum, payment, currency, subid, subid1, subid2, subid3, action_date, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, datetime('now'))
      ON CONFLICT(order_id) DO UPDATE SET status=?4, order_sum=COALESCE(?5, order_sum), payment=COALESCE(?6, payment), program=COALESCE(?3, program), updated_at=datetime('now')`)
      .bind(String(orderId).slice(0, 100), v('network') || 'admitad', v('offer_name'), status, num('order_sum'), num('payment'), v('currency'), v('subid'), v('subid1'), v('subid2'), v('subid3'), v('action_date')).run();
    return json({ ok: true });
  }

  // Listener (Chromebook) posts filtered chat; its own token can do nothing else
  if (path === '/api/chat' && req.method === 'POST') {
    const bearer = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const okListener = env.LISTENER_TOKEN && bearer && timingSafeEqual(bearer, env.LISTENER_TOKEN);
    if (!okListener && !isAdmin(req, env)) return json({ error: 'unauthorized' }, 401);
    const host = url.searchParams.get('host') || 'vic';
    const { items = [] } = await req.json().catch(() => ({}));
    const clean = items.slice(0, 200).map((m) => ({
      platform: String(m.platform || 'other').slice(0, 20), author: String(m.author || '').slice(0, 60),
      text: String(m.text || '').trim().slice(0, 300), q: m.q ? 1 : 0, score: Math.max(0, Math.min(20, Number(m.score) || 0)),
    })).filter((m) => m.text);
    if (!clean.length) return json({ ok: true, saved: 0 });
    const res = await env.DB.batch(clean.map((m) => env.DB.prepare('INSERT INTO chat (host_slug, platform, author, text, is_q, score) VALUES (?, ?, ?, ?, ?, ?) RETURNING id, ts')
      .bind(host, m.platform, m.author, m.text, m.q, m.score)));
    const saved = clean.map((m, i) => ({ id: res[i].results[0].id, ts: res[i].results[0].ts, ...m, status: 'new' }));
    ctx.waitUntil(room(env, `${host}:ctl`).fetch('https://room/broadcast', { method: 'POST', body: JSON.stringify({ type: 'chat', items: saved }) }).catch(() => {}));
    return json({ ok: true, saved: saved.length });
  }

  if (!isAdmin(req, env)) return json({ error: 'unauthorized' }, 401);
  const host = url.searchParams.get('host') || 'vic';

  if (path === '/api/show' && req.method === 'GET') {
    const h = await getHost(env, host);
    const items = await showItems(env, host);
    const viewers = await (await room(env, host).fetch('https://room/count')).json();
    return json({ host: h, items, ...viewers });
  }
  if (path === '/api/show' && req.method === 'POST') {
    const { product_ids = [] } = await req.json();
    const stmts = [env.DB.prepare('DELETE FROM show_items WHERE host_slug = ?').bind(host)];
    product_ids.forEach((id, i) => stmts.push(env.DB.prepare('INSERT INTO show_items (host_slug, product_id, position) VALUES (?, ?, ?)').bind(host, id, i + 1)));
    await env.DB.batch(stmts);
    return json({ ok: true, count: product_ids.length });
  }
  if (path === '/api/boost' && req.method === 'POST') {
    const { product_id, source = 'manual' } = await req.json();
    const r = await boost(env, ctx, host, product_id, source);
    return json(r, r.ok ? 200 : 404);
  }
  if (path === '/api/boost/command' && req.method === 'POST') {
    const { text } = await req.json();
    const items = await showItems(env, host);
    const m = matchCommand(text, items.map((i) => ({ id: i.id, name: i.name, aliases: i.aliases, position: i.position })));
    logEvent(env, ctx, { host, type: 'command', product: m.item?.id, source: 'voice', detail: JSON.stringify({ text, status: m.status }) });
    if (m.status === 'confirm') {
      const h = await getHost(env, host);
      if (!h?.pending_product_id) return json({ ok: false, status: 'no_suggestion' });
      return json({ ...(await boost(env, ctx, host, h.pending_product_id, 'confirm')), status: 'ok', by: 'confirm' });
    }
    if (m.status !== 'ok') {
      return json({ ok: false, status: m.status, query: m.query, candidates: (m.candidates || []).map((c) => ({ id: c.item.id, name: c.item.name, position: c.item.position })) });
    }
    return json({ ...(await boost(env, ctx, host, m.item.id, 'voice')), status: 'ok', score: Math.round(m.score * 100) / 100 });
  }
  // copilot (or the host by hand) proposes a product; the host confirms with "так, бустим"
  if (path === '/api/suggest' && req.method === 'POST') {
    const { product_id } = await req.json();
    if (product_id) {
      const p = await env.DB.prepare('SELECT p.id, p.name FROM show_items s JOIN products p ON p.id = s.product_id WHERE s.host_slug = ? AND p.id = ?').bind(host, product_id).first();
      if (!p) return json({ ok: false, error: 'not_in_show' }, 404);
      await env.DB.prepare('UPDATE hosts SET pending_product_id = ?, pending_at = ? WHERE slug = ?').bind(p.id, new Date().toISOString(), host).run();
      logEvent(env, ctx, { host, type: 'suggest', product: p.id });
      return json({ ok: true, product: p });
    }
    await env.DB.prepare('UPDATE hosts SET pending_product_id = NULL, pending_at = NULL WHERE slug = ?').bind(host).run();
    return json({ ok: true, product: null });
  }
  // AI prompter: viewer question / host speech -> short hint; the suggested product waits for "так, бустим"
  if (path === '/api/prompter' && req.method === 'POST') {
    if (!env.ANTHROPIC_API_KEY) return json({ ok: false, error: 'not_configured' }, 503);
    const b = await req.json().catch(() => ({}));
    const question = String(b.question || '').trim().slice(0, 1000);
    const transcript = String(b.transcript || '').trim().slice(-2000);
    if (!question && !transcript) return json({ ok: false, error: 'empty' }, 400);
    const items = await showItems(env, host);
    let r;
    try { r = await prompterHint(env, { items, question, transcript }); } catch (e) { return json({ ok: false, error: String(e.status || e.message || e).slice(0, 200) }, 502); }
    let suggested = null;
    if (r.product_id && b.suggest !== false) {
      await env.DB.prepare('UPDATE hosts SET pending_product_id = ?, pending_at = ? WHERE slug = ?').bind(r.product_id, new Date().toISOString(), host).run();
      suggested = items.find((i) => i.id === r.product_id)?.name || null;
    }
    logEvent(env, ctx, { host, type: 'prompt', product: r.product_id || null, detail: JSON.stringify({ q: question.slice(0, 200), hint: r.hint, usage: r.usage }) });
    return json({ ok: true, ...r, suggested });
  }
  if (path === '/api/chat' && req.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT id, platform, author, text, is_q q, score, status, ts FROM chat WHERE host_slug = ? AND ts >= datetime('now', '-3 hours') ORDER BY id DESC LIMIT 100`).bind(host).all();
    return json({ items: results.reverse() });
  }
  const chatSet = path.match(/^\/api\/chat\/(\d+)$/);
  if (chatSet && req.method === 'POST') {
    const { status } = await req.json().catch(() => ({}));
    if (!['new', 'done', 'skip'].includes(status)) return json({ error: 'status' }, 400);
    await env.DB.prepare('UPDATE chat SET status = ? WHERE id = ? AND host_slug = ?').bind(status, Number(chatSet[1]), host).run();
    return json({ ok: true });
  }
  if (path === '/api/unboost' && req.method === 'POST') {
    await env.DB.prepare('UPDATE hosts SET boosted_product_id = NULL, boosted_at = NULL WHERE slug = ?').bind(host).run();
    await room(env, host).fetch('https://room/broadcast', { method: 'POST', body: JSON.stringify({ type: 'unboost' }) });
    return json({ ok: true });
  }

  if (path === '/api/products' && req.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM products ORDER BY brand, name').all();
    const offers = await offersFor(env, results.map((r) => r.id));
    return json(results.map((r) => ({ ...hydrate(r), offers: offers[r.id] || [] })));
  }
  if (path === '/api/products' && req.method === 'POST') {
    const p = await req.json();
    if (!p.name) return json({ error: 'name_required' }, 400);
    const id = p.id || slugify(p.name);
    const today = new Date().toISOString().slice(0, 10);
    const stmts = [
      env.DB.prepare(`INSERT INTO products (id, name, brand, category, image, aliases, summary, specs, pros, cons, sources, verified, updated_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
        ON CONFLICT(id) DO UPDATE SET name=?2, brand=?3, category=?4, image=?5, aliases=?6, summary=?7, specs=?8, pros=?9, cons=?10, sources=?11, verified=?12, updated_at=?13`)
        .bind(id, p.name, p.brand || null, p.category || 'Зарядні станції', p.image || null, p.aliases || '', p.summary || null,
          JSON.stringify(p.specs || []), JSON.stringify(p.pros || []), JSON.stringify(p.cons || []), JSON.stringify(p.sources || []), p.verified ? 1 : 0, today),
      env.DB.prepare('DELETE FROM offers WHERE product_id = ?').bind(id),
    ];
    for (const o of p.offers || []) {
      if (!o.url) continue;
      const until = /^\d{4}-\d{2}-\d{2}$/.test(o.promo_until || '') ? o.promo_until : null;
      stmts.push(env.DB.prepare('INSERT INTO offers (product_id, shop, url, affiliate_url, price, old_price, in_stock, updated_at, promo_code, promo_note, promo_until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, o.shop || new URL(o.url).hostname, o.url, o.affiliate_url || null, o.price ? Number(o.price) : null, o.old_price ? Number(o.old_price) : null, o.in_stock === false ? 0 : 1, today,
          o.promo_code || null, o.promo_note || null, until));
    }
    await env.DB.batch(stmts);
    return json({ ok: true, id });
  }
  const del = path.match(/^\/api\/products\/([a-z0-9-]+)$/);
  if (del && req.method === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM show_items WHERE product_id = ?').bind(del[1]),
      env.DB.prepare('DELETE FROM offers WHERE product_id = ?').bind(del[1]),
      env.DB.prepare('DELETE FROM products WHERE id = ?').bind(del[1]),
    ]);
    return json({ ok: true });
  }
  if (path === '/api/import' && req.method === 'POST') {
    const { url: target } = await req.json();
    try { return json({ ok: true, draft: await importFromUrl(target) }); } catch (e) { return json({ ok: false, error: String(e.message || e) }, 422); }
  }
  return json({ error: 'not_found' }, 404);
}

// ---------- router ----------
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    let path = url.pathname.replace(/\/+$/, '') || '/';
    const seg = path.split('/').filter(Boolean);

    if (seg[0] === 'static' || path === '/favicon.ico') return env.ASSETS.fetch(req);
    if (path === '/robots.txt') return new Response(`User-agent: *\nDisallow: /control\nDisallow: /catalog\nDisallow: /analytics\nDisallow: /go/\nDisallow: /api/\nSitemap: ${url.origin}/sitemap.xml\n`);
    if (seg[0] === 'api') return api(req, env, ctx, path);

    if (path === '/sitemap.xml') {
      const { results } = await env.DB.prepare('SELECT s.host_slug, p.id, p.updated_at FROM show_items s JOIN products p ON p.id = s.product_id').all();
      const hosts = [...new Set(results.map((r) => r.host_slug))];
      const urls = [`${url.origin}/`, `${url.origin}/pro-nas`, `${url.origin}/umovy`, `${url.origin}/konfidentsiinist`, ...hosts.map((h) => `${url.origin}/${h}`), ...results.map((r) => `${url.origin}/${r.host_slug}/${r.id}`)];
      return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('')}</urlset>`, { headers: { 'content-type': 'application/xml' } });
    }

    // live websocket: /live/vic
    // control room (chat questions for the host), admin only: /live/vic/ctl
    if (seg[0] === 'live' && seg[1] && seg[2] === 'ctl') {
      if (!isAdmin(req, env)) return new Response('unauthorized', { status: 401 });
      return room(env, `${seg[1]}:ctl`).fetch(req);
    }
    if (seg[0] === 'live' && seg[1]) return room(env, seg[1]).fetch(req);

    // affiliate redirect: /go/123?h=vic
    if (seg[0] === 'go' && /^\d+$/.test(seg[1] || '')) {
      const offer = await env.DB.prepare('SELECT * FROM offers WHERE id = ?').bind(Number(seg[1])).first();
      if (!offer) return html(layout('Не знайдено', '<p>Посилання не знайдено.</p>'), 404);
      const h = url.searchParams.get('h');
      const src = trafficSource(req, url);
      if (!BOT_UA.test(req.headers.get('user-agent') || '')) {
        logEvent(env, ctx, { host: h, type: 'click', product: offer.product_id, offer: offer.id, source: src, detail: offer.affiliate_url ? 'affiliate' : 'direct' });
      }
      const target = offer.affiliate_url ? withSubids(offer.affiliate_url, { host: h, src, product: offer.product_id }) : offer.url;
      return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store' } });
    }

    if (seg[0] === 'malunok') return malunokPage(req, env, seg, isAdmin(req, env));

    if (path === '/') return html(landingPage(await showItems(env, 'vic').catch(() => [])));
    if (path === '/pro-nas') return html(aboutPage());
    if (path === '/umovy') return html(termsPage());
    if (path === '/konfidentsiinist') return html(privacyPage());
    if (path === '/login' && env.REQUIRE_LOGIN !== '1') return Response.redirect(`${url.origin}${url.searchParams.get('next') || '/control'}`, 302);
    if (path === '/login') return html(loginPage(url.searchParams.get('next') || '/control'));
    if (path === '/logout') return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': 'byp_admin=; Path=/; Max-Age=0' } });

    if (['control', 'catalog', 'analytics'].includes(seg[0])) {
      if (!isAdmin(req, env)) return Response.redirect(`${url.origin}/login?next=${encodeURIComponent(path)}`, 302);
      if (seg[0] === 'analytics') return html(await analyticsPage(env, url.searchParams.get('days')));
      return html(adminPage(seg[0]));
    }

    if (RESERVED.has(seg[0])) return html(layout('Не знайдено', '<p>Сторінку не знайдено.</p>'), 404);

    // storefront: /vic and /vic/<product>
    const host = await getHost(env, seg[0]);
    if (!host) return html(layout('Не знайдено', '<p>Вітрину не знайдено.</p>'), 404);
    const isBot = BOT_UA.test(req.headers.get('user-agent') || '');

    if (seg.length === 1) {
      const items = await showItems(env, host.slug);
      if (!isBot) logEvent(env, ctx, { host: host.slug, type: 'view', source: trafficSource(req, url) });
      return html(storefrontPage(host, items), 200, { 'cache-control': 'no-store', ...srcCookie(url) });
    }
    if (seg.length === 2) {
      const product = await getProduct(env, seg[1]);
      if (!product) return html(layout('Не знайдено', '<p>Товар не знайдено.</p>'), 404);
      if (url.searchParams.get('fragment')) return html(productCard(product, host.slug, { boosted: url.searchParams.get('fragment') === 'card' }));
      if (!isBot) logEvent(env, ctx, { host: host.slug, type: 'view', product: product.id, source: trafficSource(req, url) });
      return html(productPage(host, product), 200, srcCookie(url));
    }
    return html(layout('Не знайдено', '<p>Сторінку не знайдено.</p>'), 404);
  },
};
