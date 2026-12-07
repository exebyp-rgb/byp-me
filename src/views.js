// Server-rendered HTML. Mobile first, no frameworks, no decoration.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uah = (n) => (n ? `${Number(n).toLocaleString('uk-UA').replace(/\u00a0|,/g, ' ')} ₴` : null);

const DISCLOSURE = 'BYP не продає товари. Ви купуєте в офіційному магазині за його ціною, з його доставкою та гарантією. Частина посилань партнерські: магазин платить нам комісію, для вас ціна не змінюється.';

export function layout(title, body, { desc = '', head = '', scripts = '', bodyClass = '', canonical = '' } = {}) {
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta name="theme-color" content="#0f172a"><link rel="stylesheet" href="/static/app.css">${head}</head>
<body class="${bodyClass}">${body}${scripts}</body></html>`;
}

function bestOffer(p) {
  return (p.offers || [])[0] || null;
}

function keySpecs(p, n = 3) {
  return (p.specs || []).slice(0, n).map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join('');
}

function buyButton(o, host, cls = 'btn') {
  if (!o) return '';
  return `<a class="${cls}" href="/go/${o.id}?h=${esc(host)}" rel="nofollow sponsored noopener" target="_blank">Купити в ${esc(o.shop)}</a>`;
}

function priceBlock(o) {
  if (!o) return '<div class="price muted">Немає пропозицій</div>';
  const p = uah(o.price);
  if (!p) return '<div class="price muted">Ціна — у магазині</div>';
  return `<div class="price">${p}${o.old_price ? ` <s>${uah(o.old_price)}</s>` : ''}${o.in_stock ? '' : ' <small class="muted">немає в наявності</small>'}</div>`;
}

export function productCard(p, host, { boosted = false, pos = 0 } = {}) {
  const o = bestOffer(p);
  if (boosted) {
    return `<article class="card leader" data-id="${esc(p.id)}" data-pos="${pos}" id="p-${esc(p.id)}">
  <div class="leader-badge">✓ Краще рішення на сьогодні</div>
  <a class="card-img" href="/${esc(host)}/${esc(p.id)}">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="eager" width="480" height="480">` : '<span class="noimg">Фото немає</span>'}</a>
  <div class="card-body">
    <h2><a href="/${esc(host)}/${esc(p.id)}">${esc(p.name)}</a></h2>
    ${priceBlock(o)}
    <div class="actions">${buyButton(o, host, 'btn big')}</div>
    ${o ? `<p class="trust">Офіційний магазин ${esc(o.shop)} · гарантія та доставка магазину · ціна без переплат</p>` : ''}
    ${p.pros?.length ? `<ul class="why">${p.pros.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ''}
    <ul class="specs">${keySpecs(p, 4)}</ul>
    <a class="more" href="/${esc(host)}/${esc(p.id)}">Усі характеристики →</a>
  </div>
</article>`;
  }
  return `<article class="card" data-id="${esc(p.id)}" data-pos="${pos}" id="p-${esc(p.id)}">
  <a class="card-img" href="/${esc(host)}/${esc(p.id)}">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="480" height="480">` : '<span class="noimg">Фото немає</span>'}</a>
  <div class="card-body">
    <h2><a href="/${esc(host)}/${esc(p.id)}">${esc(p.name)}</a></h2>
    ${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ''}
    <ul class="specs">${keySpecs(p)}</ul>
    ${priceBlock(o)}
    <div class="actions">${buyButton(o, host)}<a class="btn ghost" href="/${esc(host)}/${esc(p.id)}">Деталі</a></div>
  </div>
</article>`;
}

export function storefrontPage(host, items) {
  const boostedId = items.some((i) => i.id === host.boosted_product_id) ? host.boosted_product_id : null;
  const leader = items.find((i) => i.id === boostedId);
  const body = `<header class="top"><a href="/" class="logo">BYP</a><span class="host">${esc(host.name)}</span><span id="live" class="live-dot" hidden>● LIVE</span></header>
<main class="wrap">
  <section id="hero" class="hero${leader ? '' : ' empty'}">${leader ? productCard(leader, host.slug, { boosted: true, pos: leader.position }) : ''}</section>
  <p class="tagline" id="tagline"${leader ? ' hidden' : ''}>${esc(host.tagline || '')}</p>
  <h3 class="others-title" id="others-title"${leader ? '' : ' hidden'}>Інші моделі з ефіру</h3>
  <section id="list" class="list">${items.filter((p) => p.id !== boostedId).map((p) => productCard(p, host.slug, { pos: p.position })).join('')}</section>
  ${items.length ? '' : '<p class="muted">Добірка ефіру ще порожня.</p>'}
  <p class="disclosure">${esc(DISCLOSURE)}</p>
</main>`;
  return layout(`${host.name} — вітрина ефіру | BYP`, body, {
    desc: host.tagline,
    scripts: `<script>window.BYP=${JSON.stringify({ host: host.slug, boosted: boostedId })}</script><script src="/static/store.js" defer></script>`,
  });
}

export function productPage(host, p) {
  const offers = p.offers || [];
  const o = bestOffer(p);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, image: p.image || undefined, description: p.summary || undefined,
    brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
    offers: offers.filter((x) => x.price).map((x) => ({ '@type': 'Offer', price: x.price, priceCurrency: 'UAH', url: x.url, availability: x.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', seller: { '@type': 'Organization', name: x.shop } })),
  };
  const body = `<header class="top"><a href="/${esc(host.slug)}" class="back">← Вітрина ${esc(host.name)}</a></header>
<main class="wrap product">
  <div class="product-hero">
    ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.name)}" width="640" height="640">` : ''}
    <div>
      <h1>${esc(p.name)}</h1>
      ${p.summary ? `<p class="summary">${esc(p.summary)}</p>` : ''}
      ${priceBlock(o)}
      <div class="actions">${buyButton(o, host.slug, 'btn big')}</div>
    </div>
  </div>
  ${p.specs?.length ? `<h2>Характеристики</h2><table class="spec-table">${p.specs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
  <div class="proscons">
    ${p.pros?.length ? `<div><h2>Переваги</h2><ul class="pros">${p.pros.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${p.cons?.length ? `<div><h2>Що врахувати</h2><ul class="cons">${p.cons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
  </div>
  ${offers.length ? `<h2>Де купити</h2><table class="offers">${offers.map((x) => `<tr><td>${esc(x.shop)}</td><td>${uah(x.price) || 'ціна в магазині'}</td><td>${x.in_stock ? 'є' : 'немає'}</td><td><a class="btn small" href="/go/${x.id}?h=${esc(host.slug)}" rel="nofollow sponsored noopener" target="_blank">Купити</a></td></tr>`).join('')}</table>` : ''}
  <p class="sources">Джерела: ${(p.sources || []).map((s) => `<a href="${esc(s.url)}" rel="nofollow noopener" target="_blank">${esc(s.title)}</a>`).join(', ') || '—'}. Оновлено ${esc(p.updated_at)}.${p.verified ? '' : ' <b>Дані уточнюються.</b>'}</p>
  <p class="disclosure">${esc(DISCLOSURE)}</p>
</main>`;
  return layout(`${p.name}: ціна, характеристики, де купити | BYP`, body, {
    desc: p.summary || `${p.name} — характеристики та ціни`,
    head: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  });
}

export function landingPage() {
  const body = `<header class="top"><span class="logo">BYP</span><span class="host">Boost Your Product</span></header>
<main class="wrap landing">
  <h1>Консультація в прямому ефірі. Покупка — в один клік.</h1>
  <p>Ведучий у TikTok і YouTube допомагає обрати зарядну станцію, інвертор чи генератор: порівнює моделі, рахує автономність, відповідає на питання. Модель, про яку йдеться зараз, одразу з’являється першою на вітрині.</p>
  <ol class="steps">
    <li>Дивіться ефір і питайте в чаті.</li>
    <li>Відкрийте вітрину за посиланням із закріпу.</li>
    <li>Купуйте в офіційному магазині за його звичайною ціною.</li>
  </ol>
  <p><a class="btn big" href="/vic">Відкрити вітрину ефіру</a></p>
  <p class="disclosure">${esc(DISCLOSURE)}</p>
</main>`;
  return layout('BYP — енергонезалежність: зарядні станції з консультацією в ефірі', body, {
    desc: 'Порівняння зарядних станцій, інверторів і генераторів у прямому ефірі. Купівля в офіційних магазинах України за звичайною ціною.',
  });
}

export function loginPage(next) {
  return layout('Вхід | BYP', `<main class="wrap narrow"><h1>Вхід ведучого</h1>
<form id="login"><label>Токен доступу<input type="password" name="token" autocomplete="current-password" required></label><button class="btn">Увійти</button><p id="err" class="err" hidden>Невірний токен</p></form></main>
<script>document.getElementById('login').onsubmit=async(e)=>{e.preventDefault();const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:e.target.token.value})});if(r.ok)location.href=${JSON.stringify(next)};else document.getElementById('err').hidden=false;};</script>`);
}

export function adminPage(kind) {
  const nav = `<nav class="adminnav"><a href="/control"${kind === 'control' ? ' class="on"' : ''}>Пульт</a><a href="/catalog"${kind === 'catalog' ? ' class="on"' : ''}>Каталог</a><a href="/analytics">Аналітика</a><a href="/vic" target="_blank">Вітрина ↗</a><a href="/logout">Вийти</a></nav>`;
  return layout(kind === 'control' ? 'Пульт ефіру | BYP' : 'Каталог | BYP', `${nav}<main class="wrap admin" id="app"><p class="muted">Завантаження…</p></main>`, {
    bodyClass: 'admin-body',
    head: '<meta name="robots" content="noindex">',
    scripts: `<script src="/static/${kind}.js" defer></script>`,
  });
}

export async function analyticsPage(env, daysParam) {
  const days = Math.min(Math.max(Number(daysParam) || 7, 1), 90);
  const since = `-${days} days`;
  const q = (sql) => env.DB.prepare(sql).bind(since).all().then((r) => r.results);
  const [byDay, byProduct, commands] = await Promise.all([
    q(`SELECT date(ts) d, SUM(type='view') views, SUM(type='click') clicks, SUM(type='boost') boosts FROM events WHERE ts >= datetime('now', ?1) GROUP BY d ORDER BY d DESC`),
    q(`SELECT e.product_id, p.name, SUM(e.type='view') views, SUM(e.type='click') clicks, SUM(e.type='boost') boosts FROM events e LEFT JOIN products p ON p.id = e.product_id WHERE e.ts >= datetime('now', ?1) AND e.product_id IS NOT NULL GROUP BY e.product_id ORDER BY clicks DESC, boosts DESC`),
    q(`SELECT ts, detail, product_id FROM events WHERE type='command' AND ts >= datetime('now', ?1) ORDER BY ts DESC LIMIT 30`),
  ]);
  const tot = byDay.reduce((a, r) => ({ views: a.views + r.views, clicks: a.clicks + r.clicks, boosts: a.boosts + r.boosts }), { views: 0, clicks: 0, boosts: 0 });
  const ctr = tot.views ? `${((tot.clicks / tot.views) * 100).toFixed(1)}%` : '—';
  const table = (head, rows) => `<table class="offers"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${head.length}" class="muted">Даних ще немає</td></tr>`}</table>`;
  const body = `<nav class="adminnav"><a href="/control">Пульт</a><a href="/catalog">Каталог</a><a href="/analytics" class="on">Аналітика</a><a href="/logout">Вийти</a></nav>
<main class="wrap admin"><h1>Аналітика за ${days} дн.</h1>
<p><a href="?days=1">1 день</a> · <a href="?days=7">7 днів</a> · <a href="?days=30">30 днів</a></p>
<div class="kpis"><div><b>${tot.views}</b><span>переглядів</span></div><div><b>${tot.clicks}</b><span>переходів у магазин</span></div><div><b>${ctr}</b><span>CTR вітрини</span></div><div><b>${tot.boosts}</b><span>BOOST</span></div></div>
<h2>По днях</h2>${table(['День', 'Перегляди', 'Переходи', 'BOOST'], byDay.map((r) => `<tr><td>${r.d}</td><td>${r.views}</td><td>${r.clicks}</td><td>${r.boosts}</td></tr>`))}
<h2>По товарах</h2>${table(['Товар', 'Перегляди картки', 'Переходи', 'BOOST'], byProduct.map((r) => `<tr><td>${esc(r.name || r.product_id)}</td><td>${r.views}</td><td>${r.clicks}</td><td>${r.boosts}</td></tr>`))}
<h2>Голосові команди</h2>${table(['Час (UTC)', 'Фраза', 'Результат'], commands.map((r) => { const d = JSON.parse(r.detail || '{}'); return `<tr><td>${r.ts}</td><td>${esc(d.text)}</td><td>${esc(d.status)}${r.product_id ? ` → ${esc(r.product_id)}` : ''}</td></tr>`; }))}
<p class="muted">Продажі та комісія — у кабінеті партнерської мережі. Постбек підключимо після схвалення програм.</p></main>`;
  return layout('Аналітика | BYP', body, { bodyClass: 'admin-body', head: '<meta name="robots" content="noindex">' });
}
