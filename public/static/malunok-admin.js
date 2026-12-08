// /malunok/admin: moderation queue -> generation -> "on air"
(() => {
  const app = document.getElementById('app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ago = (ts) => { if (!ts) return ''; const s = Math.round((Date.now() - new Date(ts.replace(' ', 'T') + 'Z')) / 1000); return s < 60 ? `${s} с` : s < 3600 ? `${Math.floor(s / 60)} хв` : `${Math.floor(s / 3600)} год`; };
  let data = { items: [] };
  let knownNew = null;
  let lastSig = '';
  const prompts = {}; // edited prompts survive re-render
  const picks = {};   // chosen model / mood per drawing, same reason
  const usd = (n) => `$${(Math.round(n * 100) / 100).toFixed(2)}`;
  const tags = (i) => `${i.model ? `<span class="ml-tag">${esc(data.models?.[i.model]?.label || data.retired?.[i.model] || i.model)}</span>` : ''}${i.mood && data.moods?.[i.mood] ? `<span class="ml-tag">${esc(data.moods[i.mood])}</span>` : ''}${i.parent_id ? `<span class="ml-tag">порівняння #${i.parent_id}</span>` : ''}`;
  const pick = (i) => (picks[i.id] ||= { model: i.model || data.config?.model, mood: i.mood || 'smile' });
  const opts = (i) => { const p = pick(i); return `<div class="ml-opts">
    <select data-pick="model">${Object.entries(data.models || {}).map(([k, m]) => `<option value="${k}"${k === p.model ? ' selected' : ''}>${esc(m.label)} · ~${usd(m.usd)}</option>`).join('')}</select>
    <select data-pick="mood">${Object.entries(data.moods || {}).map(([k, l]) => `<option value="${k}"${k === p.mood ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`; };
  const open = new Set();

  const beep = () => { try { const a = new AudioContext(), o = a.createOscillator(); o.frequency.value = 880; o.connect(a.destination); o.start(); o.stop(a.currentTime + 0.15); } catch {} };

  async function act(id, what, body = {}) {
    const btns = app.querySelectorAll(`[data-id="${id}"] button`);
    btns.forEach((b) => (b.disabled = true));
    const r = await fetch(`/api/malunok/${id}/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) alert(b.error === 'daily_limit' ? 'Денний ліміт генерацій вичерпано (MALUNOK_MAX_GENERATIONS).' : `Помилка: ${b.error || r.status}`);
    await load();
  }

  function card(i) {
    const img = `<img src="/malunok/img/${i.id}" alt="" loading="lazy">`;
    const modNote = i.moderation ? `<p class="muted ml-note">🤖 ${esc(i.moderation.replace(/^ok: /, 'пройшов: ').replace(/^reject: /, 'відхилено: ').replace(/^unsure: /, 'не впевнений: '))}</p>` : '';
    const head = `<div class="ml-meta"><b>${i.nick ? '@' + esc(i.nick) : '<i>без ніка</i>'}</b> <span class="muted">#${i.id} · ${ago(i.created_at)} тому</span><br>${tags(i)}</div>${modNote}`;
    if (i.status === 'new') {
      const p = prompts[i.id] ?? '';
      return `<div class="ml-card" data-id="${i.id}">${img}<div>${head}
        ${opts(i)}<div class="row"><button class="btn small" data-act="approve">✅ Оживити</button><button class="btn small gray" data-act="compare">🧪 Усі моделі</button><button class="btn small red" data-act="reject">✕ Відхилити</button><button class="btn small ghost" data-act="prompt">Промпт</button></div>
        <textarea class="ml-prompt" rows="4" placeholder="Свій промпт (порожньо = стандартний)" ${open.has(i.id) ? '' : 'hidden'}>${esc(p)}</textarea></div></div>`;
    }
    if (i.status === 'generating') return `<div class="ml-card" data-id="${i.id}">${img}<div>${head}<p>⏳ Оживлюємо… ${ago(i.approved_at)}</p></div></div>`;
    if (i.status === 'done') {
      const onair = i.shown_at && i.id === data.onairId;
      return `<div class="ml-card ${onair ? 'onair' : ''}" data-id="${i.id}"><button class="ml-play" data-video="${esc(i.video_url)}" title="Дивитися зі звуком"><video src="${esc(i.video_url)}" muted loop playsinline preload="metadata" onmouseenter="this.play()" onmouseleave="this.pause()"></video><span>▶</span></button><div>${head}
        ${i.error ? `<p class="muted ml-note">↪ ${esc(i.error)}</p>` : ''}<p class="muted">${onair ? '🔴 Зараз в ефірі' : i.shown_at ? `Показано ${ago(i.shown_at)} тому` : '✨ Готово, ще не показано'}${i.credits ? ` · ${i.credits} кр. ≈ ${usd(i.credits * 0.005)}` : ''}</p>
        <div class="row"><button class="btn small" data-act="air">${i.shown_at ? '↻ Ще раз в ефір' : '▶ В ефір'}</button>${onair ? '<button class="btn small gray" data-act="unair">Прибрати з екрана</button>' : ''}</div></div></div>`;
    }
    if (i.status === 'failed') return `<div class="ml-card" data-id="${i.id}">${img}<div>${head}<p class="err">Помилка: ${esc(i.error)}</p>${opts(i)}
      <div class="row"><button class="btn small" data-act="approve">↻ Ще раз</button><button class="btn small ghost" data-act="delete">Видалити</button></div></div></div>`;
    return `<div class="ml-card dim" data-id="${i.id}">${img}<div>${head}<p class="muted">Відхилено</p>${opts(i)}<div class="row"><button class="btn small ghost" data-act="approve">Все ж оживити</button><button class="btn small ghost" data-act="delete">Видалити</button></div></div></div>`;
  }

  function render() {
    const by = (s) => data.items.filter((i) => i.status === s);
    const fresh = by('new').reverse(); // oldest first: fair queue
    const done = by('done').sort((a, b) => (!!a.shown_at - !!b.shown_at) || b.id - a.id);
    const c = data.config || {};
    const st = data.stats || {};
    const section = (title, list, empty) => `<div class="panel"><h2>${title} <span class="muted">${list.length || ''}</span></h2>${list.length ? list.map(card).join('') : `<p class="muted">${empty}</p>`}</div>`;
    app.innerHTML = `
      <div class="kpis"><div><b>${st.uploads || 0}</b><span>надіслали сьогодні</span></div><div><b>${st.generations || 0} / ${c.maxGenerationsPerDay || '—'}</b><span>оживлень сьогодні</span></div><div><b>${Math.round((st.credits || 0) * 0.005 * 100) / 100} $</b><span>витрачено (≈)</span></div>${c.balance?.ok ? `<div><b>${usd(c.balance.credits * 0.005)}</b><span>баланс Kie · ≈ ${Math.floor(c.balance.credits / 9.6)} роликів Grok</span></div>` : `<div><b class="err">—</b><span>баланс Kie недоступний${c.balance?.error === 'no_key' ? ' (ключ не видно)' : ''}</span></div>`}</div>
      <p class="muted ml-note">${c.autoModeration ? `🤖 Автомодерація увімкнена: схвалені малюнки оживають і виходять в ефір самі (по ${c.airSeconds} с кожен). У «На модерації» лишаються тільки сумнівні.` : '⚠ Автомодерація вимкнена: потрібен GEMINI_API_KEY. Поки що малюнки треба схвалювати вручну.'}</p>
      <p class="muted ml-note">Основна модель: ${esc(data.models?.[c.model]?.label || c.model)}. Якщо вона не впорається — автоматично резервна: ${esc(data.models?.[c.fallback]?.label || c.fallback)}. «🧪 Усі моделі» — тест одного малюнка на обох без ефіру. Екран для OBS: <a href="/malunok/screen?sound=1" target="_blank">/malunok/screen?sound=1</a></p>
      ${section(c.autoModeration ? '🤔 Сумнівні (вирішіть вручну)' : '🆕 На модерації', fresh, c.autoModeration ? 'Сумнівних немає — усе вирішує автомодерація.' : 'Нових малюнків немає. Нагадайте в ефірі: byp.me/malunok')}
      ${section('⏳ Оживлюються', by('generating'), 'Нічого не генерується.')}
      ${section('✨ Готові', done, 'Поки немає готових.')}
      ${section('Помилки', by('failed'), '—')}
      <details class="panel"><summary>Відхилені (${by('rejected').length})</summary>${by('rejected').map(card).join('')}</details>
      <details class="panel"><summary>Стандартний промпт</summary><p class="muted ml-note">${esc(data.defaultPrompt)}</p></details>`;
  }

  app.addEventListener('change', (e) => { const el = e.target.closest('[data-id]'); if (e.target.dataset.pick && el) { const id = Number(el.dataset.id); picks[id] = { ...pick({ id }), [e.target.dataset.pick]: e.target.value }; } });
  app.addEventListener('input', (e) => { const el = e.target.closest('[data-id]'); if (e.target.classList.contains('ml-prompt') && el) prompts[el.dataset.id] = e.target.value; });
  // full-size player with sound
  const box = document.createElement('div');
  box.className = 'ml-box'; box.hidden = true;
  box.innerHTML = '<video controls playsinline loop></video><button class="btn ghost" aria-label="Закрити">✕ Закрити</button>';
  document.body.appendChild(box);
  const boxVideo = box.querySelector('video');
  const closeBox = () => { boxVideo.pause(); boxVideo.removeAttribute('src'); box.hidden = true; };
  box.addEventListener('click', (e) => { if (e.target === box || e.target.tagName === 'BUTTON') closeBox(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) closeBox(); });

  app.addEventListener('click', (e) => {
    const pv = e.target.closest('.ml-play');
    if (pv) { boxVideo.src = pv.dataset.video; box.hidden = false; boxVideo.muted = false; boxVideo.play().catch(() => {}); return; }
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const id = Number(b.closest('[data-id]').dataset.id);
    const a = b.dataset.act;
    if (a === 'prompt') { open.has(id) ? open.delete(id) : open.add(id); render(); return; }
    if (a === 'delete' && !confirm('Видалити малюнок назавжди?')) return;
    if (a === 'compare') {
      const total = Object.values(data.models).reduce((s, m) => s + m.usd, 0);
      if (!confirm(`Оживити цей малюнок усіма моделями (${Object.keys(data.models).length} шт., ≈ ${usd(total)})? Результати з'являться в «Готові».`)) return;
    }
    const p = picks[id] || {};
    act(id, a, ['approve', 'compare'].includes(a) ? { prompt: prompts[id] || '', model: p.model, mood: p.mood } : {});
  });

  async function load() {
    // don't rebuild the page while the host is typing a prompt
    if (document.activeElement?.classList?.contains('ml-prompt') || document.activeElement?.tagName === 'SELECT' || !box.hidden) return;
    const r = await fetch('/api/malunok/queue');
    if (r.status === 401) { location.href = '/login?next=/malunok/admin'; return; }
    data = await r.json();
    const onair = data.items.filter((i) => i.status === 'done' && i.shown_at).sort((a, b) => (a.shown_at < b.shown_at ? 1 : -1))[0];
    data.onairId = onair?.id;
    const newIds = data.items.filter((i) => i.status === 'new').map((i) => i.id);
    if (knownNew && newIds.some((id) => !knownNew.has(id))) beep();
    knownNew = new Set(newIds);
    const sig = JSON.stringify([data.items, data.stats, data.config?.balance]);
    if (sig === lastSig) return; // nothing new: keep the page as is, no flicker
    lastSig = sig;
    render();
  }
  load();
  setInterval(load, 4000);
})();
