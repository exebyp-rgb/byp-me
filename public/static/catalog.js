// Catalog: import by URL, edit, delete.
(() => {
  const app = document.getElementById('app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = async (path, body, method) => {
    const r = await fetch(path, { method: method || (body ? 'POST' : 'GET'), headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) location.href = '/login?next=/catalog';
    return r.json();
  };
  let products = [];
  let editing = null;

  // text <-> structures
  const specsToText = (s) => (s || []).map(([k, v]) => `${k}: ${v}`).join('\n');
  const textToSpecs = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, '']; });
  const lines = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
  const offersToText = (o) => (o || []).map((x) => [x.shop, x.url, x.affiliate_url || '', x.price || '', x.in_stock === 0 || x.in_stock === false ? 'немає' : 'є', x.old_price || '', x.promo_code || '', x.promo_note || '', x.promo_until || ''].join(' | ').replace(/( \| )+$/, '')).join('\n');
  const num = (v) => (v && /\d/.test(v) ? Number(v.replace(/\D/g, '')) : null);
  const textToOffers = (t) => lines(t).map((l) => {
    const [shop, url, affiliate_url, price, stock, old_price, promo_code, promo_note, promo_until] = l.split('|').map((x) => x.trim());
    return { shop, url, affiliate_url, price: num(price), in_stock: stock !== 'немає', old_price: num(old_price), promo_code, promo_note, promo_until };
  });
  const sourcesToText = (s) => (s || []).map((x) => `${x.title} | ${x.url}`).join('\n');
  const textToSources = (t) => lines(t).map((l) => { const [title, url] = l.split('|').map((x) => x.trim()); return { title, url: url || title }; });

  async function load() { products = await api('/api/products'); render(); }

  function form(p) {
    return `<form id="edit" class="panel">
<h2>${p.id ? 'Редагування' : 'Новий товар'}</h2>
<div class="row"><div><label>Назва</label><input name="name" value="${esc(p.name)}" required></div><div><label>ID / адреса</label><input name="id" value="${esc(p.id)}" placeholder="генерується з назви"></div></div>
<div class="row"><div><label>Бренд</label><input name="brand" value="${esc(p.brand)}"></div><div><label>Категорія</label><input name="category" value="${esc(p.category || 'Зарядні станції')}"></div></div>
<label>Голосові псевдоніми (через кому)</label><input name="aliases" value="${esc(p.aliases)}" placeholder="п1800, пе тисяча вісімсот">
<label>Фото (URL)</label><input name="image" value="${esc(p.image)}">
<label>Коротко (1–2 речення для вітрини)</label><textarea name="summary">${esc(p.summary)}</textarea>
<label>Характеристики — «Назва: значення», кожна з нового рядка</label><textarea name="specs" rows="6">${esc(specsToText(p.specs))}</textarea>
<div class="row"><div><label>Переваги (рядками)</label><textarea name="pros">${esc((p.pros || []).join('\n'))}</textarea></div><div><label>Що врахувати (рядками)</label><textarea name="cons">${esc((p.cons || []).join('\n'))}</textarea></div></div>
<label>Пропозиції — «Магазин | URL | партнерський URL | ціна | є/немає | стара ціна | промокод | умова промокоду | діє до РРРР-ММ-ДД». Кінцеві поля можна не писати</label><textarea name="offers" rows="3">${esc(offersToText(p.offers))}</textarea>
<label>Джерела — «Назва | URL»</label><textarea name="sources" rows="2">${esc(sourcesToText(p.sources))}</textarea>
${p.description ? `<details><summary>Опис зі сторінки магазину</summary><p class="muted">${esc(p.description)}</p></details>` : ''}
<label style="font-weight:400"><input type="checkbox" name="verified" style="width:auto"${p.verified ? ' checked' : ''}> Факти перевірено за джерелом</label>
<div class="row" style="margin-top:10px"><button class="btn">Зберегти</button><button type="button" class="btn ghost" data-act="cancel">Скасувати</button></div>
<p id="msg"></p></form>`;
  }

  function render() {
    app.innerHTML = `<h1>Каталог · ${products.length} товарів</h1>
<div class="panel"><label>Додати за посиланням магазину або партнерським посиланням</label>
<div class="row"><input id="url" placeholder="https://allpowersukraine.com/products/..."><button class="btn" data-act="import">Імпорт</button><button class="btn ghost" data-act="new">Вручну</button></div><p id="imsg" class="muted"></p></div>
${editing ? form(editing) : ''}
<div class="panel">${products.map((p) => `<div class="show-item" data-id="${esc(p.id)}">${p.image ? `<img src="${esc(p.image)}" alt="">` : ''}
<span class="nm">${esc(p.name)} ${p.verified ? '' : '<span class="tag">перевірити</span>'}<br><small class="muted">${(p.offers || []).map((o) => `${esc(o.shop)}: ${o.price ? `${o.price} ₴` : '—'}${o.affiliate_url ? ' · партн.' : ' · <b>без партн. посилання</b>'}`).join('; ')} · оновлено ${esc(p.updated_at)}</small></span>
<button class="btn small ghost" data-act="edit">Змінити</button><button class="btn small ghost" data-act="del">✕</button></div>`).join('')}</div>`;
  }

  app.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || !b.dataset.act) return;
    const id = b.closest('[data-id]')?.dataset.id;
    if (b.dataset.act === 'import') {
      const url = document.getElementById('url').value.trim();
      const m = document.getElementById('imsg');
      m.textContent = 'Завантажую сторінку…';
      const r = await api('/api/import', { url });
      if (!r.ok) { m.textContent = r.error; m.className = 'err'; return; }
      const exists = products.find((p) => p.id === r.draft.id);
      editing = exists ? { ...exists, offers: [...exists.offers, ...r.draft.offers.filter((o) => !exists.offers.some((x) => x.url === o.url))] } : r.draft;
      render();
      document.getElementById('edit').scrollIntoView({ behavior: 'smooth' });
    }
    if (b.dataset.act === 'new') { editing = { offers: [] }; render(); }
    if (b.dataset.act === 'cancel') { editing = null; render(); }
    if (b.dataset.act === 'edit') { editing = products.find((p) => p.id === id); render(); document.getElementById('edit').scrollIntoView({ behavior: 'smooth' }); }
    if (b.dataset.act === 'del' && confirm(`Видалити ${id}? Його буде прибрано і з ефіру.`)) { await api(`/api/products/${id}`, null, 'DELETE'); load(); }
  });

  app.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      id: f.get('id').trim() || undefined, name: f.get('name').trim(), brand: f.get('brand').trim(), category: f.get('category').trim(),
      aliases: f.get('aliases').trim(), image: f.get('image').trim(), summary: f.get('summary').trim(),
      specs: textToSpecs(f.get('specs')), pros: lines(f.get('pros')), cons: lines(f.get('cons')),
      offers: textToOffers(f.get('offers')), sources: textToSources(f.get('sources')), verified: f.get('verified') === 'on',
    };
    const r = await api('/api/products', body);
    const m = document.getElementById('msg');
    if (r.ok) { editing = null; await load(); } else { m.textContent = r.error; m.className = 'err'; }
  });

  load();
})();
