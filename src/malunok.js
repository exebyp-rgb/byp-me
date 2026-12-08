// Malunok: "send a child's drawing, we animate it live on air".
// Viewer uploads on /malunok -> host approves on /malunok/admin -> Kie.ai (Grok Imagine) animates it
// -> /malunok/screen (OBS browser source) plays the result on air. The video is never handed out on the site.
import { layout, esc } from './views.js';

const KIE = 'https://api.kie.ai/api/v1/jobs';
// The style lock goes into every prompt; the mood says what kind of animation the parent asked for.
const STYLE = "Bring this child's drawing to life. Keep the exact hand-drawn look: the same lines, crayon or marker texture, colors, paper and proportions. Do not make it realistic or 3D, do not add text. Static camera, kid-friendly.";
export const MOODS = {
  smile: { label: '😊 Нехай посміхнеться', prompt: 'Joyful and warm: the characters smile, wave, blink and bounce happily; sunny, cheerful mood.' },
  funny: { label: '🤪 Смішна', prompt: 'Funny and playful: the characters make a silly cartoon move — a goofy dance, a funny face, a little slapstick wobble or a surprised jump. Make a child laugh.' },
  calm: { label: '🌙 Спокійна казка', prompt: 'Calm and soothing like a bedtime fairy tale: slow gentle motion, soft breathing, drifting clouds or stars, swaying grass, a peaceful cozy feeling.' },
  surprise: { label: '🎁 Сюрприз', prompt: 'Add one delightful unexpected magical twist that fits the drawing — something comes alive, sparkles, grows, flies or transforms in a wonderful way — while the drawing stays recognizable.' },
};
export const DEFAULT_MOOD = 'smile';
export const promptFor = (mood) => `${STYLE} ${(MOODS[mood] || MOODS[DEFAULT_MOOD]).prompt}`;
const DEFAULT_PROMPT = promptFor(DEFAULT_MOOD);

// Kie image-to-video models, one adapter each (field names differ per model; see docs.kie.ai/market/...).
// Only clips up to $0.10 (owner's cap). "usd" = real charge seen on 08.12.2026 (credits x $0.005).
// Tried and dropped: PixVerse V6 540p $0.144, Gemini Omni 1.2 Flash 720p $0.18 (good sound, too expensive), Hailuo 02 $0.06; Seedance 2.5 Flash, Kling 4.0 Flash cost more still.
export const MODELS = {
  grok15: { label: 'Grok Imagine 1.5 · 480p · 4 с', usd: 0.048, build: (img, p) => ({ model: 'grok-imagine-video-1-5-preview', input: { prompt: p, image_urls: [img], aspect_ratio: 'auto', resolution: '480p', duration: 4, enable_audio: true, nsfw_checker: true } }) },
  seedanceMini: { label: 'Seedance 2.0 Mini · 480p · 4 с', usd: 0.076, build: (img, p) => ({ model: 'bytedance/seedance-2-mini', input: { prompt: p, first_frame_url: img, aspect_ratio: 'adaptive', resolution: '480p', duration: 4, generate_audio: true, nsfw_checker: true } }) },
};
// labels of models tried in tests and removed, so old results still say what made them
export const RETIRED = { hailuo02: 'Hailuo 02 · 512p · 6 с', pixverse6: 'PixVerse V6 · 540p', geminiOmni12: 'Gemini Omni 1.2 Flash · 720p', seedance25Flash: 'Seedance 2.5 Flash', kling4Flash: 'Kling 4.0 Flash' };
// Grok is the main model (best price/quality/sound in the 08.12.2026 test); Seedance 2.0 Mini takes over when Grok fails.
const defaultModel = (env) => (MODELS[env.MALUNOK_MODEL] ? env.MALUNOK_MODEL : 'grok15');
const fallbackModel = (env) => (MODELS[env.MALUNOK_FALLBACK] ? env.MALUNOK_FALLBACK : 'seedanceMini');
const MAX_IMG = 2_000_000;      // data URL chars (~1.5 MB JPEG)
const UPLOAD_GAP_MIN = 10;      // one drawing per device per N minutes
const KEEP_DAYS = 30;

const cfg = (env) => ({
  model: defaultModel(env),
  maxUploadsPerDay: Number(env.MALUNOK_MAX_UPLOADS) || 300,
  maxGenerationsPerDay: Number(env.MALUNOK_MAX_GENERATIONS) || 100,
});

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export const cleanNick = (s) => String(s || '').trim().replace(/^@+/, '').replace(/[^\p{L}\p{N}._ -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 30);

async function ipHash(req, env) {
  const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${env.ADMIN_TOKEN || 'malunok'}`));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Kie.ai ----------
async function kie(env, path, init = {}) {
  const r = await fetch(`${KIE}${path}`, { ...init, headers: { authorization: `Bearer ${env.KIE_API_KEY}`, 'content-type': 'application/json' } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.code !== 200) throw new Error(`kie ${body.code || r.status}: ${body.msg || r.statusText}`.slice(0, 300));
  return body.data;
}

// Kie must fetch the image. On byp.me it reads our public URL; on localhost the file is uploaded to Kie first (kept 24 h there).
async function imageUrlForKie(env, origin, row) {
  if (/^https:/.test(origin) && !/localhost|127\.0\.0\.1/.test(origin)) return `${origin}/malunok/img/${row.id}`;
  const r = await fetch(env.KIE_UPLOAD_URL || 'https://kieai.redpandaai.co/api/file-base64-upload', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.KIE_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ base64Data: row.img, uploadPath: 'malunok', fileName: `malunok-${row.id}.jpg` }),
  });
  const b = await r.json().catch(() => ({}));
  if (!b?.data?.downloadUrl) throw new Error(`upload ${b.code || r.status}: ${b.msg || r.statusText}`.slice(0, 300));
  return b.data.downloadUrl;
}

async function startGeneration(env, origin, id, opts = {}) {
  const c = cfg(env);
  const row = await env.DB.prepare('SELECT id, img, mood FROM malunok WHERE id = ?').bind(id).first();
  if (!row) return { ok: false, error: 'not_found' };
  const today = await env.DB.prepare("SELECT COUNT(*) n FROM malunok WHERE approved_at >= date('now')").first();
  if (today.n >= c.maxGenerationsPerDay) return { ok: false, error: 'daily_limit' };
  const modelKey = MODELS[opts.model] ? opts.model : c.model;
  const mood = MOODS[opts.mood] ? opts.mood : (MOODS[row.mood] ? row.mood : DEFAULT_MOOD);
  const text = String(opts.prompt || '').trim().slice(0, 2000) || promptFor(mood);
  // status first: the public image URL only opens once the drawing is approved
  await env.DB.prepare("UPDATE malunok SET status = 'generating', prompt = ?, model = ?, mood = ?, approved_at = datetime('now'), error = NULL, task_id = NULL, video_url = NULL, credits = NULL WHERE id = ?")
    .bind(text, modelKey, mood, id).run();
  try {
    if (!env.KIE_API_KEY) throw new Error('KIE_API_KEY не задано');
    const image = await imageUrlForKie(env, origin, row);
    const data = await kie(env, '/createTask', { method: 'POST', body: JSON.stringify(MODELS[modelKey].build(image, text)) });
    // opts.note: why the reserve model is running (shown under the result)
    await env.DB.prepare("UPDATE malunok SET task_id = ?, error = ?, checked_at = datetime('now') WHERE id = ?").bind(data.taskId, opts.note || null, id).run();
    return { ok: true, task_id: data.taskId, model: modelKey };
  } catch (e) {
    const msg = String(e.message || e).slice(0, 300);
    const fb = fallbackModel(env);
    // no reserve for a missing key or an empty balance: the reserve would fail the same way
    if (!opts.noFallback && modelKey !== fb && !/KIE_API_KEY|kie 40[12]/.test(msg)) {
      return startGeneration(env, origin, id, { ...opts, model: fb, noFallback: true, note: `${MODELS[modelKey].label} не впорався (${msg.slice(0, 120)}), зроблено резервною моделлю` });
    }
    await env.DB.prepare("UPDATE malunok SET status = 'failed', error = ? WHERE id = ?").bind(msg, id).run();
    return { ok: false, error: msg };
  }
}

// Workers have no background loop: the screen and the admin page poll, and each poll checks a few running tasks.
async function refreshRunning(env, origin) {
  if (!env.KIE_API_KEY) return;
  const { results } = await env.DB.prepare(
    "SELECT id, task_id, model, mood, prompt, error FROM malunok WHERE status = 'generating' AND task_id IS NOT NULL AND (checked_at IS NULL OR checked_at <= datetime('now', '-6 seconds')) ORDER BY id LIMIT 4"
  ).all();
  await Promise.all(results.map(async (r) => {
    await env.DB.prepare("UPDATE malunok SET checked_at = datetime('now') WHERE id = ?").bind(r.id).run();
    let d;
    try { d = await kie(env, `/recordInfo?taskId=${encodeURIComponent(r.task_id)}`); } catch { return; }
    if (d.state === 'success') {
      let urls = [];
      try { urls = JSON.parse(d.resultJson || '{}').resultUrls || []; } catch {}
      if (!urls[0]) urls = d.response?.resultUrls || [];
      if (urls[0]) await env.DB.prepare("UPDATE malunok SET status = 'done', video_url = ?, credits = ?, done_at = datetime('now') WHERE id = ?").bind(urls[0], Number(d.creditsConsumed) || null, r.id).run();
      else await env.DB.prepare("UPDATE malunok SET status = 'failed', error = 'no result url' WHERE id = ?").bind(r.id).run();
    } else if (d.state === 'fail') {
      const msg = String(d.failMsg || d.failCode || 'fail').slice(0, 300);
      const fb = fallbackModel(env);
      // main model failed after starting (moderation, timeout...): one retry on the reserve model
      if (r.model !== fb && !r.error && MODELS[r.model]) {
        await startGeneration(env, origin, r.id, { model: fb, mood: r.mood, prompt: r.prompt, noFallback: true, note: `${MODELS[r.model].label} не впорався (${msg.slice(0, 120)}), зроблено резервною моделлю` });
      } else {
        await env.DB.prepare("UPDATE malunok SET status = 'failed', error = ? WHERE id = ?").bind(msg, r.id).run();
      }
    }
  }));
}

// Kie balance for the admin page (free call; also proves the key works). Cached per isolate for a minute.
let balanceCache = { at: 0, value: null };
async function kieBalance(env) {
  if (!env.KIE_API_KEY) return { ok: false, error: 'no_key' };
  if (Date.now() - balanceCache.at < 60_000 && balanceCache.value) return balanceCache.value;
  try {
    const r = await fetch('https://api.kie.ai/api/v1/chat/credit', { headers: { authorization: `Bearer ${env.KIE_API_KEY}` } });
    const b = await r.json().catch(() => ({}));
    const value = b.code === 200 ? { ok: true, credits: Number(b.data) } : { ok: false, error: `${b.code || r.status} ${b.msg || ''}`.trim() };
    balanceCache = { at: Date.now(), value };
    return value;
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}

// ---------- API ----------
export async function malunokApi(req, env, ctx, path, admin) {
  const url = new URL(req.url);

  // public: upload a drawing
  if (path === '/api/malunok' && req.method === 'POST') {
    const f = await req.json().catch(() => ({}));
    if (f.website || Date.now() - Number(f.t || 0) < 2000) return json({ ok: true, position: 1 }); // bot: pretend success
    const nick = cleanNick(f.nick);
    const mood = MOODS[f.mood] ? f.mood : DEFAULT_MOOD;
    const img = String(f.img || '');
    if (!f.consent) return json({ ok: false, error: 'consent' }, 400);
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > MAX_IMG || img.length < 300) return json({ ok: false, error: 'image' }, 400);
    const ip = await ipHash(req, env);
    const recent = await env.DB.prepare(`SELECT id FROM malunok WHERE ip_hash = ? AND created_at >= datetime('now', '-${UPLOAD_GAP_MIN} minutes') LIMIT 1`).bind(ip).first();
    if (recent && !admin) return json({ ok: false, error: 'too_often', minutes: UPLOAD_GAP_MIN }, 429);
    const today = await env.DB.prepare("SELECT COUNT(*) n FROM malunok WHERE created_at >= date('now')").first();
    if (today.n >= cfg(env).maxUploadsPerDay) return json({ ok: false, error: 'full' }, 503);
    const row = await env.DB.prepare('INSERT INTO malunok (nick, img, ip_hash, mood) VALUES (?, ?, ?, ?) RETURNING id').bind(nick, img, ip, mood).first();
    const pos = await env.DB.prepare("SELECT COUNT(*) n FROM malunok WHERE status IN ('new', 'generating') AND id <= ?").bind(row.id).first();
    ctx.waitUntil(env.DB.prepare(`DELETE FROM malunok WHERE created_at < datetime('now', '-${KEEP_DAYS} days')`).run().catch(() => {}));
    return json({ ok: true, position: pos.n });
  }

  // public: what the on-air screen shows
  if (path === '/api/malunok/screen' && req.method === 'GET') {
    await refreshRunning(env, url.origin).catch(() => {});
    const onair = await env.DB.prepare("SELECT id, nick, video_url, shown_at FROM malunok WHERE status = 'done' AND shown_at IS NOT NULL ORDER BY shown_at DESC, id DESC LIMIT 1").first();
    const { results: working } = await env.DB.prepare("SELECT id, nick FROM malunok WHERE status = 'generating' ORDER BY id LIMIT 6").all();
    return json({ onair, working });
  }

  if (!path.startsWith('/api/malunok/')) return null;
  if (!admin) return json({ error: 'unauthorized' }, 401);

  if (path === '/api/malunok/queue' && req.method === 'GET') {
    await refreshRunning(env, url.origin).catch(() => {});
    const { results } = await env.DB.prepare(
      `SELECT id, nick, status, prompt, model, mood, parent_id, video_url, error, credits, created_at, approved_at, done_at, shown_at FROM malunok
       WHERE status IN ('new', 'generating') OR created_at >= datetime('now', '-1 day') ORDER BY id DESC LIMIT 120`
    ).all();
    const stats = await env.DB.prepare(
      `SELECT SUM(created_at >= date('now')) uploads, SUM(approved_at >= date('now')) generations, SUM(CASE WHEN done_at >= date('now') THEN credits ELSE 0 END) credits FROM malunok`
    ).first();
    const c = cfg(env);
    return json({
      items: results, stats, defaultPrompt: DEFAULT_PROMPT,
      config: { model: c.model, maxGenerationsPerDay: c.maxGenerationsPerDay, fallback: fallbackModel(env), balance: await kieBalance(env) },
      models: Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, { label: m.label, usd: m.usd }])), retired: RETIRED,
      moods: Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k, m.label])),
    });
  }

  const m = path.match(/^\/api\/malunok\/(\d+)\/(approve|compare|reject|air|unair|delete)$/);
  if (m && req.method === 'POST') {
    const id = Number(m[1]);
    const b = await req.json().catch(() => ({}));
    if (m[2] === 'approve') { const r = await startGeneration(env, url.origin, id, b); return json(r, r.ok ? 200 : 502); }
    // test mode: the same drawing through several models side by side; each copy is its own row
    if (m[2] === 'compare') {
      const keys = (Array.isArray(b.models) ? b.models : Object.keys(MODELS)).filter((k) => MODELS[k]).slice(0, 8);
      const src = await env.DB.prepare('SELECT id, nick, img, mood FROM malunok WHERE id = ?').bind(id).first();
      if (!src || !keys.length) return json({ ok: false, error: 'not_found' }, 404);
      const results = [];
      for (const [i, k] of keys.entries()) {
        let target = id;
        if (i > 0) target = (await env.DB.prepare('INSERT INTO malunok (nick, img, mood, parent_id) VALUES (?, ?, ?, ?) RETURNING id').bind(src.nick, src.img, src.mood, id).first()).id;
        results.push({ model: k, id: target, ...(await startGeneration(env, url.origin, target, { model: k, mood: b.mood, prompt: b.prompt })) });
      }
      return json({ ok: true, results });
    }
    if (m[2] === 'reject') await env.DB.prepare("UPDATE malunok SET status = 'rejected' WHERE id = ?").bind(id).run();
    if (m[2] === 'air') await env.DB.prepare("UPDATE malunok SET shown_at = strftime('%Y-%m-%d %H:%M:%f', 'now') WHERE id = ? AND status = 'done'").bind(id).run();
    if (m[2] === 'unair') await env.DB.prepare('UPDATE malunok SET shown_at = NULL WHERE id = ?').bind(id).run();
    if (m[2] === 'delete') await env.DB.prepare('DELETE FROM malunok WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }
  return json({ error: 'not_found' }, 404);
}

// ---------- pages ----------
export async function malunokPage(req, env, seg, admin) {
  const url = new URL(req.url);
  if (!seg[1]) return html(formPage());
  if (seg[1] === 'screen') return html(screenPage());
  if (seg[1] === 'admin') {
    if (!admin) return Response.redirect(`${url.origin}/login?next=/malunok/admin`, 302);
    return html(adminPage());
  }
  // image: public once approved (Kie and the screen read it); new or rejected ones only for the host
  if (seg[1] === 'img' && /^\d+$/.test(seg[2] || '')) {
    const row = await env.DB.prepare('SELECT img, status FROM malunok WHERE id = ?').bind(Number(seg[2])).first();
    if (!row || (!admin && ['new', 'rejected'].includes(row.status))) return new Response('not found', { status: 404 });
    const [, mime, b64] = row.img.match(/^data:([^;]+);base64,(.*)$/) || [];
    if (!b64) return new Response('bad image', { status: 500 });
    const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    return new Response(bin, { headers: { 'content-type': mime, 'cache-control': admin ? 'private, max-age=60' : 'public, max-age=3600' } });
  }
  return html(layout('Не знайдено', '<p>Сторінку не знайдено.</p>'), 404);
}

function formPage() {
  const body = `<header class="top"><a href="/" class="logo">BYP</a><span class="host">Малюнок оживає в ефірі</span></header>
<main class="wrap narrow ml">
  <h1>Оживимо малюнок вашої дитини — прямо в ефірі</h1>
  <p>Сфотографуйте дитячий малюнок, оберіть настрій — і ми оживимо його за допомогою штучного інтелекту та покажемо в прямому ефірі TikTok або YouTube. Безкоштовно. Кожного разу результат неочікуваний: дитина побачить, як її герої рухаються, і точно посміхнеться.</p>
  <form id="ml" class="contact">
    <label class="ml-drop" id="drop">
      <input type="file" name="file" accept="image/*">
      <span id="drop-text">📷 Обрати або сфотографувати малюнок</span>
      <img id="preview" alt="" hidden>
    </label>
    <label>Ваш нік у TikTok або YouTube <span class="muted">(необов’язково)</span><input name="nick" maxlength="40" placeholder="@nickname" autocomplete="nickname"></label>
    <p class="muted ml-note">Якщо вкажете нік — покажемо його в ефірі, щоб ви впізнали свій малюнок. Без ніка покажемо анонімно. Не вказуйте ім’я дитини.</p>
    <fieldset class="ml-moods"><legend>Яким має вийти мультик?</legend>
      ${Object.entries(MOODS).map(([k, m]) => `<label><input type="radio" name="mood" value="${k}"${k === DEFAULT_MOOD ? ' checked' : ''}><span>${esc(m.label)}</span></label>`).join('')}
    </fieldset>
    <label class="ml-check"><input type="checkbox" name="consent" required> Я дорослий (18+), малюнок намалювала моя дитина або я, і я погоджуюся на його показ у прямому ефірі (разом із ніком, якщо я його вказав).</label>
    <label class="hp" aria-hidden="true">Сайт<input name="website" tabindex="-1" autocomplete="off"></label>
    <button class="btn big">Надіслати малюнок</button>
    <p id="status" class="muted" role="status"></p>
  </form>
  <div class="panel">
    <b>Правила</b>
    <ul>
      <li>Тільки малюнок: без фото дітей, облич, імен і адрес.</li>
      <li>Ведучий переглядає кожен малюнок перед ефіром. Не все потрапляє в ефір: черга буває довгою.</li>
      <li>Результат показуємо лише в ефірі. Стежте за нами, щоб не пропустити свій малюнок.</li>
      <li>Малюнки зберігаємо до ${KEEP_DAYS} днів, потім видаляємо. Детальніше — у <a href="/konfidentsiinist">політиці конфіденційності</a>.</li>
    </ul>
  </div>
</main>`;
  return layout('Оживимо малюнок дитини в ефірі | BYP', body, {
    desc: 'Надішліть дитячий малюнок — оживимо його за допомогою ШІ й покажемо в прямому ефірі. Безкоштовно.',
    canonical: 'https://byp.me/malunok',
    scripts: '<script src="/static/malunok.js" defer></script>',
  });
}

function adminPage() {
  const nav = `<nav class="adminnav"><a href="/control">Пульт</a><a href="/catalog">Каталог</a><a href="/analytics">Аналітика</a><a href="/malunok/admin" class="on">Малюнки</a><a href="/malunok/screen" target="_blank">Екран ефіру ↗</a><a href="/malunok" target="_blank">Форма ↗</a><a href="/logout">Вийти</a></nav>`;
  return layout('Малюнки | BYP', `${nav}<main class="wrap admin ml-admin" id="app"><p class="muted">Завантаження…</p></main>`, {
    bodyClass: 'admin-body', foot: false, head: '<meta name="robots" content="noindex">',
    scripts: '<script src="/static/malunok-admin.js" defer></script>',
  });
}

function screenPage() {
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Малюнок оживає — екран ефіру</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/static/malunok-screen.css"></head>
<body><div id="stage">
  <div id="idle"><div class="big">🎨 Надішли малюнок дитини</div><div class="url">byp.me/malunok</div><div class="sub">Оживимо його прямо в ефірі — безкоштовно</div></div>
  <video id="video" playsinline loop hidden></video>
  <div id="caption" hidden></div>
</div>
<div id="working" hidden></div>
<div id="cta">Надіслати свій малюнок: <b>byp.me/malunok</b> · посилання в профілі</div>
<script src="/static/malunok-screen.js" defer></script></body></html>`;
}

export { DEFAULT_PROMPT, esc };
