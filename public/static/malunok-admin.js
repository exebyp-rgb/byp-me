// /malunok/admin: moderation queue -> generation -> "on air"
(() => {
  const app = document.getElementById('app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ago = (ts) => { if (!ts) return ''; const s = Math.round((Date.now() - new Date(ts.replace(' ', 'T') + 'Z')) / 1000); return s < 60 ? `${s} с` : s < 3600 ? `${Math.floor(s / 60)} хв` : `${Math.floor(s / 3600)} год`; };
  let data = { items: [] };
  let knownNew = null;
  const prompts = {}; // edited prompts survive re-render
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
    const head = `<div class="ml-meta"><b>${i.nick ? '@' + esc(i.nick) : '<i>без ніка</i>'}</b> <span class="muted">#${i.id} · ${ago(i.created_at)} тому</span></div>`;
    if (i.status === 'new') {
      const p = prompts[i.id] ?? '';
      return `<div class="ml-card" data-id="${i.id}">${img}<div>${head}
        <div class="row"><button class="btn small" data-act="approve">✅ Оживити</button><button class="btn small red" data-act="reject">✕ Відхилити</button><button class="btn small ghost" data-act="prompt">Промпт</button></div>
        <textarea class="ml-prompt" rows="4" placeholder="Свій промпт (порожньо = стандартний)" ${open.has(i.id) ? '' : 'hidden'}>${esc(p)}</textarea></div></div>`;
    }
    if (i.status === 'generating') return `<div class="ml-card" data-id="${i.id}">${img}<div>${head}<p>⏳ Оживлюємо… ${ago(i.approved_at)}</p></div></div>`;
    if (i.status === 'done') {
      const onair = i.shown_at && i.id === data.onairId;
      return `<div class="ml-card ${onair ? 'onair' : ''}" data-id="${i.id}"><video src="${esc(i.video_url)}" muted loop playsinline preload="metadata" onmouseenter="this.play()" onmouseleave="this.pause()"></video><div>${head}
        <p class="muted">${onair ? '🔴 Зараз в ефірі' : i.shown_at ? `Показано ${ago(i.shown_at)} тому` : '✨ Готово, ще не показано'}${i.credits ? ` · ${i.credits} кр.` : ''}</p>
        <div class="row"><button class="btn small" data-act="air">${i.shown_at ? '↻ Ще раз в ефір' : '▶ В ефір'}</button>${onair ? '<button class="btn small gray" data-act="unair">Прибрати з екрана</button>' : ''}</div></div></div>`;
    }
    if (i.status === 'failed') return `<div class="ml-card" data-id="${i.id}">${img}<div>${head}<p class="err">Помилка: ${esc(i.error)}</p>
      <div class="row"><button class="btn small" data-act="approve">↻ Ще раз</button><button class="btn small ghost" data-act="delete">Видалити</button></div></div></div>`;
    return `<div class="ml-card dim" data-id="${i.id}">${img}<div>${head}<p class="muted">Відхилено</p><div class="row"><button class="btn small ghost" data-act="approve">Все ж оживити</button><button class="btn small ghost" data-act="delete">Видалити</button></div></div></div>`;
  }

  function render() {
    const by = (s) => data.items.filter((i) => i.status === s);
    const fresh = by('new').reverse(); // oldest first: fair queue
    const done = by('done').sort((a, b) => (!!a.shown_at - !!b.shown_at) || b.id - a.id);
    const c = data.config || {};
    const st = data.stats || {};
    const section = (title, list, empty) => `<div class="panel"><h2>${title} <span class="muted">${list.length || ''}</span></h2>${list.length ? list.map(card).join('') : `<p class="muted">${empty}</p>`}</div>`;
    app.innerHTML = `
      ${c.keySet ? '' : '<div class="panel err">KIE_API_KEY не задано: оживлення не працюватиме. <code>npx wrangler secret put KIE_API_KEY</code></div>'}
      <div class="kpis"><div><b>${st.uploads || 0}</b><span>надіслали сьогодні</span></div><div><b>${st.generations || 0} / ${c.maxGenerationsPerDay || '—'}</b><span>оживлень сьогодні</span></div><div><b>${Math.round((st.credits || 0) * 0.005 * 100) / 100} $</b><span>витрачено (≈)</span></div></div>
      <p class="muted ml-note">${esc(c.model)} · ${esc(c.resolution)} · ${c.duration} с. Екран для OBS: <a href="/malunok/screen?sound=1" target="_blank">/malunok/screen?sound=1</a></p>
      ${section('🆕 На модерації', fresh, 'Нових малюнків немає. Нагадайте в ефірі: byp.me/malunok')}
      ${section('⏳ Оживлюються', by('generating'), 'Нічого не генерується.')}
      ${section('✨ Готові', done, 'Поки немає готових.')}
      ${section('Помилки', by('failed'), '—')}
      <details class="panel"><summary>Відхилені (${by('rejected').length})</summary>${by('rejected').map(card).join('')}</details>
      <details class="panel"><summary>Стандартний промпт</summary><p class="muted ml-note">${esc(data.defaultPrompt)}</p></details>`;
  }

  app.addEventListener('input', (e) => { const el = e.target.closest('[data-id]'); if (e.target.classList.contains('ml-prompt') && el) prompts[el.dataset.id] = e.target.value; });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const id = Number(b.closest('[data-id]').dataset.id);
    const a = b.dataset.act;
    if (a === 'prompt') { open.has(id) ? open.delete(id) : open.add(id); render(); return; }
    if (a === 'delete' && !confirm('Видалити малюнок назавжди?')) return;
    act(id, a, a === 'approve' ? { prompt: prompts[id] || '' } : {});
  });

  async function load() {
    // don't rebuild the page while the host is typing a prompt
    if (document.activeElement?.classList?.contains('ml-prompt')) return;
    const r = await fetch('/api/malunok/queue');
    if (r.status === 401) { location.href = '/login?next=/malunok/admin'; return; }
    data = await r.json();
    const onair = data.items.filter((i) => i.status === 'done' && i.shown_at).sort((a, b) => (a.shown_at < b.shown_at ? 1 : -1))[0];
    data.onairId = onair?.id;
    const newIds = data.items.filter((i) => i.status === 'new').map((i) => i.id);
    if (knownNew && newIds.some((id) => !knownNew.has(id))) beep();
    knownNew = new Set(newIds);
    render();
  }
  load();
  setInterval(load, 4000);
})();
