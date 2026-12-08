// Server-rendered HTML. Mobile first, no frameworks, no decoration.
import { SITE } from './site.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uah = (n) => (n ? `${Number(n).toLocaleString('uk-UA').replace(/\u00a0|,/g, ' ')} ₴` : null);

const DISCLOSURE = 'BYP не продає товари. Ви купуєте в офіційному магазині за його ціною, з його доставкою та гарантією. Частина посилань партнерські: магазин платить нам комісію, для вас ціна не змінюється.';

export function footer() {
  const contacts = [
    SITE.email && `<a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a>`,
    SITE.phone && `<a href="tel:${esc(SITE.phone.replace(/[^\d+]/g, ''))}">${esc(SITE.phone)}</a>`,
  ].filter(Boolean).join(' · ');
  return `<footer class="foot"><div class="wrap">
  <nav class="foot-nav"><a href="/pro-nas">Про нас і контакти</a><a href="/umovy">Умови використання</a><a href="/konfidentsiinist">Політика конфіденційності</a></nav>
  <p>${esc(SITE.owner)}, РНОКПП ${esc(SITE.rnokpp)}${SITE.address ? `, ${esc(SITE.address)}` : ''}${contacts ? `<br>${contacts}` : ''}</p>
  <p>BYP — інформаційний сервіс підбору товарів. Не є продавцем: оплату, доставку й гарантію забезпечує магазин. Частина посилань партнерські.</p>
  <p>© ${new Date().getUTCFullYear()} ${esc(SITE.brand)}</p>
</div></footer>`;
}

export function layout(title, body, { desc = '', head = '', scripts = '', bodyClass = '', canonical = '', foot = true } = {}) {
  return `<!doctype html><html lang="uk"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}${SITE.verifyMeta}
<meta name="theme-color" content="#0f172a"><link rel="stylesheet" href="/static/app.css">${head}</head>
<body class="${bodyClass}">${body}${foot ? footer() : ''}${scripts}</body></html>`;
}

const pageHeader = '<header class="top"><a href="/" class="logo">BYP</a><span class="host">Boost Your Product</span></header>';

export function aboutPage() {
  const rows = [
    ['Суб’єкт господарювання', SITE.owner],
    ['РНОКПП', SITE.rnokpp],
    ['Адреса', SITE.address],
    ['Email', SITE.email && `<a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a>`],
    ['Телефон', SITE.phone && `<a href="tel:${esc(SITE.phone.replace(/[^\d+]/g, ''))}">${esc(SITE.phone)}</a>`],
  ].filter(([, v]) => v);
  const body = `${pageHeader}<main class="wrap legal">
  <h1>Про BYP</h1>
  <p>BYP (Boost Your Product) — сервіс консультацій у прямих ефірах TikTok і YouTube. Щодня ведучий розбирає нову тему — енергонезалежність, смартфони, техніку для дому, інструмент, авто, знижки дня: порівнює моделі, рахує під умови глядача, відповідає на питання в чаті й перевіряє, чи знижка справжня.</p>
  <p>Модель, про яку йдеться в ефірі, з’являється першою на вітрині <a href="/vic">byp.me/vic</a>. Звідти глядач переходить до офіційного інтернет-магазину й купує товар там за звичайною ціною магазину.</p>
  <h2>Як ми заробляємо</h2>
  <p>BYP не продає товари, не приймає оплату й не доставляє замовлення. Частина посилань на вітрині партнерські: якщо ви купите товар після переходу, магазин сплатить нам комісію. Для вас ціна не змінюється.</p>
  <h2>Реквізити й контакти</h2>
  <table class="spec-table">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${k === 'Email' || k === 'Телефон' ? v : esc(v)}</td></tr>`).join('')}</table>
  <p>Питання щодо товару, оплати, доставки чи гарантії вирішує магазин, у якому ви зробили покупку.</p>
  <h2 id="napysaty">Написати нам</h2>
  <form id="contact" class="contact">
    <label>Ім’я<input name="name" maxlength="100" autocomplete="name"></label>
    <label>Email для відповіді<input name="email" type="email" maxlength="200" required autocomplete="email"></label>
    <label>Повідомлення<textarea name="message" rows="5" maxlength="4000" required></textarea></label>
    <label class="hp" aria-hidden="true">Сайт<input name="website" tabindex="-1" autocomplete="off"></label>
    <button class="btn">Надіслати</button>
    <p id="contact-status" class="muted" role="status"></p>
  </form>
</main>`;
  const script = `<script>(()=>{const f=document.getElementById('contact'),s=document.getElementById('contact-status'),t=Date.now();f.onsubmit=async(e)=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));d.t=t;f.querySelector('button').disabled=true;s.textContent='Надсилаємо…';try{const r=await fetch('/api/contact',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)});if(r.ok){f.reset();s.textContent='Дякуємо! Ми відповімо на вказаний email.';}else{s.textContent=r.status===400?'Перевірте email і текст повідомлення.':'Не вдалося надіслати. Напишіть нам на ${esc(SITE.email)}.';}}catch{s.textContent='Немає з’єднання. Спробуйте ще раз.';}f.querySelector('button').disabled=false;};})();</script>`;
  return layout('Про нас і контакти | BYP', body, { desc: 'Про сервіс BYP, реквізити та контакти.', scripts: script });
}

export function termsPage() {
  const body = `${pageHeader}<main class="wrap legal">
  <h1>Умови використання</h1>
  <p class="muted">Редакція від ${esc(SITE.updated)}</p>
  <p>Сайт byp.me (далі — Сайт) належить ${esc(SITE.owner)} (РНОКПП ${esc(SITE.rnokpp)}). Користуючись Сайтом, ви погоджуєтеся з цими умовами.</p>
  <h2>1. Що таке Сайт</h2>
  <p>Сайт — безкоштовний інформаційний сервіс. Він показує добірки товарів, їхні характеристики, ціни та посилання на інтернет-магазини. Сайт не є інтернет-магазином: на ньому не можна оформити замовлення чи оплатити товар.</p>
  <h2>2. Покупка товарів</h2>
  <p>Договір купівлі-продажу ви укладаєте безпосередньо з магазином, на сайт якого перейшли. Ціну, наявність, оплату, доставку, гарантію, повернення й обмін визначає магазин за своїми правилами та законодавством України.</p>
  <h2>3. Точність інформації</h2>
  <p>Ми беремо характеристики й ціни з офіційних джерел і вказуємо дату оновлення. Ціни та наявність у магазині можуть змінитися раніше, ніж на Сайті. Остаточна ціна — та, що показує магазин під час оформлення замовлення. Поради в ефірах і на Сайті мають довідковий характер.</p>
  <h2>4. Партнерські посилання</h2>
  <p>Частина посилань партнерські. Якщо ви купите товар після переходу, магазин або партнерська мережа може сплатити нам винагороду. Ціна для вас від цього не змінюється.</p>
  <h2>5. Інтелектуальна власність</h2>
  <p>Назви та зображення товарів належать їхнім виробникам і використовуються для опису товару. Тексти й оформлення Сайту не можна копіювати без згоди власника.</p>
  <h2>6. Відповідальність</h2>
  <p>Власник Сайту не відповідає за якість товарів і дії магазинів. Претензії щодо замовлення направляйте магазину.</p>
  <h2>7. Зміни умов</h2>
  <p>Ми можемо оновлювати ці умови. Нова редакція діє з моменту публікації на цій сторінці.</p>
  <p>Контакти власника — на сторінці <a href="/pro-nas">Про нас</a>.</p>
</main>`;
  return layout('Умови використання | BYP', body, { desc: 'Умови використання сайту byp.me.' });
}

export function privacyPage() {
  const body = `${pageHeader}<main class="wrap legal">
  <h1>Політика конфіденційності</h1>
  <p class="muted">Редакція від ${esc(SITE.updated)}</p>
  <p>Володілець даних — ${esc(SITE.owner)} (РНОКПП ${esc(SITE.rnokpp)}). Політика відповідає Закону України «Про захист персональних даних».</p>
  <h2>1. Які дані ми збираємо</h2>
  <p>Відвідувачам не потрібно реєструватися чи залишати ім’я, телефон або email. Ми записуємо знеособлену статистику: яку сторінку чи товар переглянули, на яку кнопку «Купити» натиснули, з якого джерела прийшли (наприклад, з ефіру) і час події. IP-адреси й імена в цю статистику не потрапляють.</p>
  <p>Якщо ви пишете нам через форму на сторінці «Про нас», ми отримуємо ваше ім’я, email і текст повідомлення. Їх використовуємо лише для відповіді. Лист доставляє сервіс Resend; на сайті ці дані не зберігаються.</p>
  <h2>1.1. Малюнки для ефіру (byp.me/malunok)</h2>
  <p>Якщо ви надсилаєте малюнок через сторінку <a href="/malunok">byp.me/malunok</a>, ми отримуємо фото малюнка й нік, якщо ви його вказали (нік необов’язковий). Мета — оживити малюнок за допомогою штучного інтелекту й показати результат (з ніком, якщо його вказано) у нашому прямому ефірі TikTok або YouTube; підставою є ваша згода, яку ви підтверджуєте у формі. Для автоматичної перевірки малюнок передається сервісу Google Gemini, для генерації відео — сервісу Kie.ai. Щоб обмежити спам, ми зберігаємо знеособлений хеш IP-адреси (не саму адресу). Малюнки й ніки видаляються автоматично через 30 днів; раніше — на ваш запит за контактами на сторінці <a href="/pro-nas">Про нас</a>. Будь ласка, не надсилайте фото дітей, облич, імен чи інших персональних даних.</p>
  <h2>2. Технічні дані</h2>
  <p>Сайт працює на інфраструктурі Cloudflare. Cloudflare обробляє технічні дані запитів (зокрема IP-адресу) для доставки сторінок, захисту від атак і знеособленої веб-аналітики без cookie.</p>
  <h2>3. Cookie</h2>
  <p>Для відвідувачів Сайт не встановлює рекламних чи відстежувальних cookie. Технічний cookie використовується лише для входу ведучого в панель керування.</p>
  <h2>4. Перехід у магазин</h2>
  <p>Коли ви натискаєте «Купити», ви переходите на сайт магазину, іноді через партнерську мережу (наприклад, Admitad). Ці сервіси можуть встановлювати власні cookie, щоб зарахувати покупку. Їхню роботу регулюють їхні власні політики конфіденційності.</p>
  <h2>5. Мета обробки</h2>
  <p>Статистику використовуємо, щоб розуміти, які товари корисні глядачам, і покращувати вітрину. Ми не продаємо й не передаємо дані третім особам, крім випадків, передбачених законом.</p>
  <h2>6. Ваші права</h2>
  <p>Ви маєте права, передбачені статтею 8 Закону «Про захист персональних даних», зокрема знати про обробку даних, вимагати їх виправлення чи видалення. Звернення надсилайте за контактами на сторінці <a href="/pro-nas">Про нас</a>.</p>
</main>`;
  return layout('Політика конфіденційності | BYP', body, { desc: 'Як byp.me обробляє дані відвідувачів.' });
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

export const discount = (o) => (o?.price && o?.old_price > o.price ? Math.round((1 - o.price / o.old_price) * 100) : 0);

const promoActive = (o) => o?.promo_code && (!o.promo_until || o.promo_until >= new Date().toISOString().slice(0, 10));

function promoBlock(o) {
  if (!promoActive(o)) return '';
  const until = o.promo_until ? ` · до ${o.promo_until.slice(8, 10)}.${o.promo_until.slice(5, 7)}` : '';
  return `<div class="promo"><span>Промокод <b>${esc(o.promo_code)}</b>${o.promo_note ? ` — ${esc(o.promo_note)}` : ''}${until}</span><button type="button" class="btn small ghost" data-copy="${esc(o.promo_code)}" onclick="navigator.clipboard.writeText(this.dataset.copy).then(()=>{this.textContent='Скопійовано ✓'})">Скопіювати</button></div>`;
}

function priceBlock(o) {
  if (!o) return '<div class="price muted">Немає пропозицій</div>';
  const p = uah(o.price);
  if (!p) return `<div class="price muted">Ціна — у магазині</div>${promoBlock(o)}`;
  const d = discount(o);
  return `<div class="price">${p}${d ? ` <s>${uah(o.old_price)}</s> <span class="off">−${d}%</span>` : ''}${o.in_stock ? '' : ' <small class="muted">немає в наявності</small>'}</div>${promoBlock(o)}`;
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
  ${offers.length ? `<h2>Де купити</h2><table class="offers">${offers.map((x) => `<tr><td>${esc(x.shop)}</td><td>${uah(x.price) || 'ціна в магазині'}${discount(x) ? ` <span class="off">−${discount(x)}%</span>` : ''}${promoActive(x) ? `<br><small>код <b>${esc(x.promo_code)}</b></small>` : ''}</td><td>${x.in_stock ? 'є' : 'немає'}</td><td><a class="btn small" href="/go/${x.id}?h=${esc(host.slug)}" rel="nofollow sponsored noopener" target="_blank">Купити</a></td></tr>`).join('')}</table>` : ''}
  <p class="sources">Джерела: ${(p.sources || []).map((s) => `<a href="${esc(s.url)}" rel="nofollow noopener" target="_blank">${esc(s.title)}</a>`).join(', ') || '—'}. Оновлено ${esc(p.updated_at)}.${p.verified ? '' : ' <b>Дані уточнюються.</b>'}</p>
  <p class="disclosure">${esc(DISCLOSURE)}</p>
</main>`;
  return layout(`${p.name}: ціна, характеристики, де купити | BYP`, body, {
    desc: p.summary || `${p.name} — характеристики та ціни`,
    head: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  });
}

export function landingPage(items = []) {
  const picks = items.slice(0, 6);
  const topics = [
    ['Енергонезалежність', 'зарядні станції, інвертори, генератори, сонячні панелі'],
    ['Смартфони й гаджети', 'який флагман брати зараз, а який — після акції'],
    ['Техніка для дому', 'від кавоварки до пральної машини: що зламається, а що прослужить'],
    ['Інструмент і сад', 'шуруповерти, генератори, техніка для ділянки'],
    ['Авто', 'шини, акумулятори, запчастини: як не переплатити'],
    ['Спорт і туризм', 'спорядження для походу, зали й дороги'],
    ['Знижки дня', 'збираємо справжні акції ринку й перевіряємо історію ціни'],
  ];
  const body = `<header class="top"><span class="logo">BYP</span><span class="host">Boost Your Product</span></header>
<main class="wrap landing">
  <p class="kicker">Прямі ефіри щодня · TikTok і YouTube</p>
  <h1>Відгук можна купити. Живу відповідь — ні.</h1>
  <p class="lead">Огляди знімають за сценарієм, відгуки пишуть на замовлення. У прямому ефірі не сховаєшся: ви питаєте — ведучий відповідає одразу, порівнює моделі під ваші умови й показує, де саме сьогодні справді вигідна ціна.</p>
  <p><a class="btn big" href="/vic">Відкрити вітрину ефіру</a></p>

  <h2>Сила живої розмови</h2>
  <ul class="why-live">
    <li><b>Відповідь за секунди, а не за три дні в коментарях.</b> Запитали в чаті — почули відповідь, поки товар ще на екрані.</li>
    <li><b>Рахуємо під вас, а не «в середньому».</b> Скільки годин протягне станція з вашим котлом, чи потягне ноутбук вашу програму, яка шина під ваш стиль їзди.</li>
    <li><b>Тільки справжні знижки.</b> Перед ефіром перевіряємо історію ціни. Фейкові «−50%» ми не показуємо.</li>
    <li><b>Чесно про мінуси.</b> Кожна модель має слабкі місця. Ми про них кажемо до покупки, а не ви дізнаєтесь після.</li>
  </ul>

  <h2>Про що ми говоримо в ефірах</h2>
  <p>Тема ефіру — будь-яка, де вибір складний, а помилка дорога. Сьогодні енергетика, завтра смартфони, у вихідні — знижки тижня.</p>
  <ul class="cats">${topics.map(([t, d]) => `<li><b>${t}</b> — ${d}.</li>`).join('')}</ul>

  <h2>Як це працює</h2>
  <ol class="steps">
    <li>Заходьте в ефір і питайте в чаті — про будь-яку модель, бюджет чи сумнів.</li>
    <li>Модель, яку радить ведучий, миттєво з’являється першою на вітрині за посиланням із закріпу.</li>
    <li>Купуєте в офіційному магазині за його звичайною ціною — з його доставкою та гарантією.</li>
  </ol>
  ${picks.length ? `<h2>Моделі з останнього ефіру</h2><section class="list">${picks.map((p) => productCard(p, 'vic', { pos: p.position })).join('')}</section>` : ''}

  <section class="partners">
    <h2>Магазинам і брендам</h2>
    <p>Хочете, щоб ваш товар чесно розібрали в прямому ефірі перед аудиторією, яка вже готова купувати? Ми працюємо через партнерські програми й показуємо лише офіційні магазини. <a href="/pro-nas#napysaty">Напишіть нам</a>.</p>
  </section>
  <p class="disclosure">${esc(DISCLOSURE)}</p>
</main>`;
  return layout('BYP — живі ефіри-консультації: обираємо товари разом із вами', body, {
    desc: 'Щоденні прямі ефіри в TikTok і YouTube: порівнюємо техніку, гаджети, енергетику та товари для дому, відповідаємо на питання й шукаємо справжні знижки. Купівля в офіційних магазинах України.',
  });
}

export function loginPage(next) {
  return layout('Вхід | BYP', `<main class="wrap narrow"><h1>Вхід ведучого</h1>
<form id="login"><label>Токен доступу<input type="password" name="token" autocomplete="current-password" required></label><button class="btn">Увійти</button><p id="err" class="err" hidden>Невірний токен</p></form></main>
<script>document.getElementById('login').onsubmit=async(e)=>{e.preventDefault();const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:e.target.token.value})});if(r.ok)location.href=${JSON.stringify(next)};else document.getElementById('err').hidden=false;};</script>`, { foot: false, head: '<meta name="robots" content="noindex">' });
}

export function adminPage(kind) {
  const nav = `<nav class="adminnav"><a href="/control"${kind === 'control' ? ' class="on"' : ''}>Пульт</a><a href="/catalog"${kind === 'catalog' ? ' class="on"' : ''}>Каталог</a><a href="/analytics">Аналітика</a><a href="/malunok/admin">Малюнки</a><a href="/vic" target="_blank">Вітрина ↗</a><a href="/logout">Вийти</a></nav>`;
  return layout(kind === 'control' ? 'Пульт ефіру | BYP' : 'Каталог | BYP', `${nav}<main class="wrap admin" id="app"><p class="muted">Завантаження…</p></main>`, {
    bodyClass: 'admin-body',
    foot: false,
    head: '<meta name="robots" content="noindex">',
    scripts: `<script src="/static/${kind}.js" defer></script>`,
  });
}

export async function analyticsPage(env, daysParam) {
  const days = Math.min(Math.max(Number(daysParam) || 7, 1), 90);
  const since = `-${days} days`;
  const q = (sql) => env.DB.prepare(sql).bind(since).all().then((r) => r.results);
  const [byDay, byProduct, commands, bySource, sales] = await Promise.all([
    q(`SELECT date(ts) d, SUM(type='view') views, SUM(type='click') clicks, SUM(type='boost') boosts FROM events WHERE ts >= datetime('now', ?1) GROUP BY d ORDER BY d DESC`),
    q(`SELECT e.product_id, p.name, SUM(e.type='view') views, SUM(e.type='click') clicks, SUM(e.type='boost') boosts FROM events e LEFT JOIN products p ON p.id = e.product_id WHERE e.ts >= datetime('now', ?1) AND e.product_id IS NOT NULL GROUP BY e.product_id ORDER BY clicks DESC, boosts DESC`),
    q(`SELECT ts, detail, product_id FROM events WHERE type='command' AND ts >= datetime('now', ?1) ORDER BY ts DESC LIMIT 30`),
    q(`SELECT COALESCE(source, '—') src, SUM(type='view') views, SUM(type='click') clicks FROM events WHERE type IN ('view','click') AND ts >= datetime('now', ?1) GROUP BY src ORDER BY views DESC LIMIT 15`).catch(() => []),
    q(`SELECT COALESCE(subid1, '—') src, COUNT(*) n, SUM(status='approved') ok, SUM(status='declined') bad, ROUND(SUM(CASE WHEN status!='declined' THEN payment ELSE 0 END), 2) pay, ROUND(SUM(order_sum)) sum FROM conversions WHERE updated_at >= datetime('now', ?1) GROUP BY src ORDER BY pay DESC`).catch(() => []),
  ]);
  const tot = byDay.reduce((a, r) => ({ views: a.views + r.views, clicks: a.clicks + r.clicks, boosts: a.boosts + r.boosts }), { views: 0, clicks: 0, boosts: 0 });
  const ctr = tot.views ? `${((tot.clicks / tot.views) * 100).toFixed(1)}%` : '—';
  const table = (head, rows) => `<table class="offers"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${head.length}" class="muted">Даних ще немає</td></tr>`}</table>`;
  const body = `<nav class="adminnav"><a href="/control">Пульт</a><a href="/catalog">Каталог</a><a href="/analytics" class="on">Аналітика</a><a href="/malunok/admin">Малюнки</a><a href="/logout">Вийти</a></nav>
<main class="wrap admin"><h1>Аналітика за ${days} дн.</h1>
<p><a href="?days=1">1 день</a> · <a href="?days=7">7 днів</a> · <a href="?days=30">30 днів</a></p>
<div class="kpis"><div><b>${tot.views}</b><span>переглядів</span></div><div><b>${tot.clicks}</b><span>переходів у магазин</span></div><div><b>${ctr}</b><span>CTR вітрини</span></div><div><b>${tot.boosts}</b><span>BOOST</span></div></div>
<h2>По днях</h2>${table(['День', 'Перегляди', 'Переходи', 'BOOST'], byDay.map((r) => `<tr><td>${r.d}</td><td>${r.views}</td><td>${r.clicks}</td><td>${r.boosts}</td></tr>`))}
<h2>По товарах</h2>${table(['Товар', 'Перегляди картки', 'Переходи', 'BOOST'], byProduct.map((r) => `<tr><td>${esc(r.name || r.product_id)}</td><td>${r.views}</td><td>${r.clicks}</td><td>${r.boosts}</td></tr>`))}
<h2>Голосові команди</h2>${table(['Час (UTC)', 'Фраза', 'Результат'], commands.map((r) => { const d = JSON.parse(r.detail || '{}'); return `<tr><td>${r.ts}</td><td>${esc(d.text)}</td><td>${esc(d.status)}${r.product_id ? ` → ${esc(r.product_id)}` : ''}</td></tr>`; }))}
<h2>Продажі (постбек Admitad)</h2>${table(['Джерело', 'Замовлень', 'Підтверджено', 'Відхилено', 'Сума замовлень, ₴', 'Комісія, ₴'], sales.map((r) => `<tr><td>${esc(r.src)}</td><td>${r.n}</td><td>${r.ok}</td><td>${r.bad}</td><td>${r.sum ?? '—'}</td><td>${r.pay ?? '—'}</td></tr>`))}
<h2>Звідки приходять глядачі</h2><p class="muted">Ставте різні посилання в різні акаунти: byp.me/vic?src=tiktok, byp.me/vic?src=youtube. Мітка потрапляє в партнерське посилання як subid1, тож продажі в Admitad теж розкладаються по джерелах.</p>${table(['Джерело', 'Перегляди вітрини', 'Переходи'], bySource.map((r) => `<tr><td>${esc(r.src)}</td><td>${r.views}</td><td>${r.clicks}</td></tr>`))}</main>`;
  return layout('Аналітика | BYP', body, { bodyClass: 'admin-body', foot: false, head: '<meta name="robots" content="noindex">' });
}
