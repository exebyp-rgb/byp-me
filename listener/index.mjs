// BYP Listener: reads TikTok LIVE and YouTube Live chat, filters it and sends viewer questions to byp.me.
// The host's control panel (/control) reads them into the earpiece.
// Run: node --env-file=.env index.mjs
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import { createFilter } from './filter.mjs';

const cfg = {
  url: (process.env.BYP_URL || 'https://byp.me').replace(/\/+$/, ''),
  host: process.env.BYP_HOST || 'vic',
  token: process.env.LISTENER_TOKEN || '',
  tiktok: (process.env.TIKTOK_USER || '').replace(/^@/, ''),
  ytKey: process.env.YT_API_KEY || '',
  ytChannel: process.env.YT_CHANNEL_ID || '',
  ytVideo: process.env.YT_VIDEO_ID || '',
  ytPollMs: Math.max(Number(process.env.YT_POLL_MS) || 8000, 5000),
  showAll: process.env.SHOW_ALL === '1',
};
if (!cfg.token) { console.error('LISTENER_TOKEN is missing in .env'); process.exit(1); }
if (!cfg.tiktok && !cfg.ytKey) { console.error('Set TIKTOK_USER and/or YT_API_KEY in .env'); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const time = () => new Date().toLocaleTimeString('uk-UA');
const filter = createFilter();
const stats = { in: 0, kept: 0, q: 0, sent: 0, dropped: {} };
let buffer = [];

function onMessage(msg) {
  stats.in++;
  const r = filter(msg);
  if (r.drop) { stats.dropped[r.drop] = (stats.dropped[r.drop] || 0) + 1; if (cfg.showAll) console.log(`  · [${r.drop}] ${msg.text}`); return; }
  stats.kept++;
  if (r.keep.q) stats.q++;
  console.log(`${time()} ${r.keep.q ? '❓' : '  '} [${msg.platform}] ${msg.author}: ${r.keep.text}`);
  buffer.push(r.keep);
  if (buffer.length > 300) buffer = buffer.slice(-300);
}

// ---- send to byp.me every 2 s ----
async function flush() {
  if (!buffer.length) return;
  const items = buffer;
  buffer = [];
  try {
    const res = await fetch(`${cfg.url}/api/chat?host=${encodeURIComponent(cfg.host)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify({ items }),
    });
    if (res.status === 401 || res.status === 403) { console.error('byp.me rejected LISTENER_TOKEN — check .env'); return; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    stats.sent += items.length;
  } catch (e) {
    console.error(`send failed (${e.message}), will retry`);
    buffer = [...items, ...buffer].slice(-300);
  }
}
setInterval(flush, 2000);
setInterval(() => console.log(`${time()} stats: in ${stats.in}, kept ${stats.kept}, questions ${stats.q}, sent ${stats.sent}, dropped ${JSON.stringify(stats.dropped)}`), 60000);

// ---- TikTok LIVE (unofficial, by @username) ----
async function tiktokLoop() {
  for (;;) {
    const conn = new TikTokLiveConnection(cfg.tiktok, { processInitialData: false });
    const ended = new Promise((resolve) => {
      conn.on(ControlEvent.DISCONNECTED, () => resolve('disconnected'));
      conn.on(WebcastEvent.STREAM_END, () => resolve('stream end'));
    });
    conn.on(WebcastEvent.CHAT, (d) => onMessage({ platform: 'tiktok', author: d.user?.nickname || d.user?.uniqueId || '?', text: d.comment }));
    conn.on(WebcastEvent.QUESTION_NEW, (d) => {
      const q = d.questionDetails || d.details || {};
      onMessage({ platform: 'tiktok', author: q.user?.nickname || q.user?.uniqueId || '?', text: q.questionText || q.text || '', forceQuestion: true });
    });
    conn.on(ControlEvent.ERROR, (e) => console.error('TikTok error:', e?.info || e?.message || e));
    try {
      const s = await conn.connect();
      console.log(`${time()} TikTok: connected to @${cfg.tiktok} live (room ${s.roomId})`);
      console.log(`${time()} TikTok: ${await ended}, reconnecting in 30 s`);
      await sleep(30000);
    } catch (e) {
      const offline = /offline|isn't online|not online/i.test(String(e?.message || e)) || e?.constructor?.name === 'UserOfflineError';
      console.log(`${time()} TikTok: ${offline ? `@${cfg.tiktok} is not live yet` : `connect failed: ${String(e?.message || e).slice(0, 160)}`}, retry in 60 s`);
      await sleep(60000);
    }
    try { await conn.disconnect(); } catch {}
  }
}

// ---- YouTube Live (official Data API, API key) ----
const YT = 'https://www.googleapis.com/youtube/v3';
async function yt(path, params) {
  const u = new URL(`${YT}/${path}`);
  for (const [k, v] of Object.entries({ ...params, key: cfg.ytKey })) u.searchParams.set(k, v);
  const r = await fetch(u);
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error?.message || `HTTP ${r.status}`), { status: r.status, reason: j.error?.errors?.[0]?.reason });
  return j;
}
async function findLiveChat() {
  let videoId = cfg.ytVideo;
  if (!videoId && cfg.ytChannel) {
    const s = await yt('search', { part: 'id', channelId: cfg.ytChannel, eventType: 'live', type: 'video', maxResults: '1' }); // 100 quota units
    videoId = s.items?.[0]?.id?.videoId;
  }
  if (!videoId) return null;
  const v = await yt('videos', { part: 'liveStreamingDetails', id: videoId });
  return v.items?.[0]?.liveStreamingDetails?.activeLiveChatId || null;
}
async function youtubeLoop() {
  for (;;) {
    let chatId;
    try { chatId = await findLiveChat(); } catch (e) { console.log(`${time()} YouTube: ${e.message}, retry in 2 min`); await sleep(120000); continue; }
    if (!chatId) { console.log(`${time()} YouTube: no live stream yet, retry in 2 min`); await sleep(120000); continue; }
    console.log(`${time()} YouTube: connected to live chat`);
    let pageToken = '';
    let first = true;
    for (;;) {
      try {
        const j = await yt('liveChat/messages', { liveChatId: chatId, part: 'snippet,authorDetails', maxResults: '200', ...(pageToken ? { pageToken } : {}) });
        pageToken = j.nextPageToken || pageToken;
        if (!first) { // skip history on connect
          for (const m of j.items || []) {
            const s = m.snippet || {};
            const text = s.displayMessage || s.textMessageDetails?.messageText || s.superChatDetails?.userComment || '';
            if (!text) continue;
            onMessage({ platform: 'youtube', author: m.authorDetails?.displayName || '?', text, paid: !!s.superChatDetails });
          }
        }
        first = false;
        await sleep(Math.max(j.pollingIntervalMillis || 0, cfg.ytPollMs));
      } catch (e) {
        if (e.reason === 'liveChatEnded' || e.status === 404 || e.status === 403) { console.log(`${time()} YouTube: chat ended or unavailable (${e.reason || e.status}), searching again in 2 min`); await sleep(120000); break; }
        console.log(`${time()} YouTube: ${e.message}, retry in 15 s`);
        await sleep(15000);
      }
    }
  }
}

console.log(`BYP Listener → ${cfg.url} (host ${cfg.host}). TikTok: ${cfg.tiktok ? '@' + cfg.tiktok : 'off'}. YouTube: ${cfg.ytKey ? 'on' : 'off'}.`);
if (cfg.tiktok) tiktokLoop();
if (cfg.ytKey) youtubeLoop();
