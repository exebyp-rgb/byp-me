// Host control panel: show list, manual BOOST, voice BOOST (Web Speech API), copilot suggestion + "так, бустим".
(() => {
  const HOST = new URLSearchParams(location.search).get('host') || 'vic';
  const app = document.getElementById('app');
  const TRIGGER = /(бустимо|бустім|бустімо|бустим|бустаним|бустани|бустуємо|бустуем|буст|boost)(\s|$)/i;
  let state = { items: [], host: {}, viewers: 0 };
  let all = [];
  let rec = null, listening = false;
  const logs = [];
  // AI prompter: host reads a viewer question aloud ("питають: ...") or types it; the hint is spoken into the earpiece
  const ASK = /^(питають|питання|запитують|запитання|суфлер|суфлере|підкажи|спрашивают|вопрос)[\s,:]*/i;
  const heardLines = [];
  let hint = null, thinking = false;

  const api = async (path, body, method) => {
    const r = await fetch(`${path}${path.includes('?') ? '&' : '?'}host=${HOST}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) location.href = '/login?next=/control';
    return r.json();
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- chat from the Listener: questions queue + reading into the earpiece ----
  let chat = [];
  let lastRead = null;
  const PLAT = { tiktok: 'TikTok', youtube: 'YouTube' };
  const NEXT = /(наступне|наступн[еий] питання|следующий вопрос|далі питання)/i;
  const DONE = /(відповів|готово|питання закрите|ответил)/i;
  const SKIP = /(пропусти|пропускаю|пропустим)/i;
  const speakQ = [];
  let speaking = false;
  function speakQueued(text) {
    if (!('speechSynthesis' in window)) return;
    speakQ.push(text);
    if (speakQ.length > 4) speakQ.splice(0, speakQ.length - 4);
    if (!speaking) speakNext();
  }
  function speakNext() {
    const t = speakQ.shift();
    if (!t) { speaking = false; return; }
    speaking = true;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'uk-UA';
    u.rate = 1.1;
    u.onend = u.onerror = () => setTimeout(speakNext, 300);
    speechSynthesis.speak(u);
  }
  const pending = () => chat.filter((m) => m.status === 'new' && (m.q || localStorage.bypOnlyQ === '0')).sort((a, b) => b.score - a.score || a.id - b.id);
  function readQuestion(m) {
    if (!m) { speakQueued('Нових питань немає'); return; }
    lastRead = m;
    m.read = true;
    speakQueued(`${PLAT[m.platform] || ''}: ${m.text}`);
    renderChat();
  }
  async function setChat(id, status) {
    const m = chat.find((x) => x.id === id);
    if (m) m.status = status;
    renderChat();
    await api(`/api/chat/${id}`, { status }).catch(() => {});
  }
  function addChat(items) {
    const known = new Set(chat.map((m) => m.id));
    const fresh = items.filter((m) => !known.has(m.id)).map((m) => ({ ...m, q: !!m.q }));
    chat = [...chat, ...fresh].slice(-200);
    if (localStorage.bypReadQ !== '0') {
      fresh.filter((m) => m.q && m.status === 'new' && !m.read).sort((a, b) => b.score - a.score).slice(0, 2).forEach(readQuestion);
    }
    renderChat();
  }
  function chatHtml() {
    const list = pending();
    const other = chat.filter((m) => !m.q).length;
    return `${list.slice(0, 15).map((m) => `<div class="chat-q${m.read ? ' read' : ''}" data-cid="${m.id}">
  <span class="plat ${esc(m.platform)}">${esc(PLAT[m.platform] || m.platform)}</span>
  <span class="nm"><b>${esc(m.author)}</b>: ${esc(m.text)}</span>
  <button class="btn small ghost" data-act="cread" title="Прочитати в навушник">🔊</button>
  <button class="btn small ghost" data-act="chint" title="Підказка суфлера">Підказка</button>
  <button class="btn small ghost" data-act="cdone" title="Відповів">✓</button>
  <button class="btn small ghost" data-act="cskip" title="Пропустити">✕</button>
</div>`).join('') || '<p class="muted">Нових питань немає. Listener на Chromebook надсилає їх сюди під час ефіру.</p>'}
<p class="muted" style="margin:6px 0 0">У черзі: ${list.length} · інших повідомлень за ефір: ${other} · зв'язок: <b id="chatlive">${chatWs && chatWs.readyState === 1 ? 'online' : 'оновлення раз на 10 с'}</b></p>`;
  }
  function renderChat() { const el = document.getElementById('chatq'); if (el) el.innerHTML = chatHtml(); }
  let chatWs = null, chatRetry = 2000;
  function chatConnect() {
    try { chatWs = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live/${HOST}/ctl`); } catch { return; }
    chatWs.onopen = () => { chatRetry = 2000; renderChat(); };
    chatWs.onmessage = (e) => { if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.type === 'chat') addChat(m.items); };
    chatWs.onclose = () => { renderChat(); setTimeout(chatConnect, chatRetry); chatRetry = Math.min(chatRetry * 2, 30000); };
  }
  async function chatPoll() { try { const r = await api('/api/chat'); if (r.items) addChat(r.items.map((m) => ({ ...m, read: m.status !== 'new' || chat.length === 0 }))); } catch {} }

  function say(text, force) {
    if (!('speechSynthesis' in window) || !(force || document.getElementById('tts').checked)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'uk-UA';
    u.rate = 1.15;
    speechSynthesis.speak(u);
  }
  function log(msg, cls = '') {
    logs.unshift(`<div class="${cls}">${new Date().toLocaleTimeString('uk-UA')} ${esc(msg)}</div>`);
    logs.length = Math.min(logs.length, 50);
    const el = document.getElementById('log');
    if (el) el.innerHTML = logs.join('');
  }

  async function load() {
    [state, all] = await Promise.all([api('/api/show'), api('/api/products')]);
    render();
  }

  function render() {
    const boosted = state.host?.boosted_product_id;
    const inShow = new Set(state.items.map((i) => i.id));
    const cur = state.items.find((i) => i.id === boosted);
    const pend = state.items.find((i) => i.id === state.host?.pending_product_id);
    const link = `${location.host}/${HOST}`;
    app.innerHTML = `
<h1>Пульт ефіру</h1>
<div class="panel">
  <div class="row"><span>Посилання для закріпу і біо (одне на весь ефір): <a href="/${HOST}" target="_blank"><b>${esc(link)}</b></a></span><button class="btn small ghost" id="copy">Копіювати</button></div>
  <p class="muted" style="margin:6px 0 0">Окремі посилання для кожного акаунта, щоб бачити, звідки продажі: ${['tiktok', 'youtube', 'telegram'].map((s) => `<code>${esc(link)}?src=${s}</code>`).join(' · ')}</p>
  <div class="row" style="margin-top:8px"><b style="flex:0 0 auto">Нагорі вітрини:</b><span id="cur">${cur ? esc(cur.name) : '<span class="muted">нічого</span>'}</span><span class="muted" style="flex:0 0 auto">відкрито вітрин: <b id="viewers">${state.viewers ?? 0}</b></span>${cur ? '<button class="btn small gray" id="unboost">Зняти</button>' : ''}</div>
</div>
${pend ? `<div class="panel" style="border:2px solid #f59e0b"><div class="row"><span>Суфлер пропонує: <b>${esc(pend.name)}</b>. Скажіть «так, бустим».</span><button class="btn red" id="confirm">Бустим</button><button class="btn small ghost" id="reject">Відхилити</button></div></div>` : ''}
<div class="panel chat">
  <h2 style="margin-top:0">Питання з чату</h2>
  <div class="row">
    <label style="font-weight:400;margin:0"><input type="checkbox" id="readq"${localStorage.bypReadQ === '0' ? '' : ' checked'} style="width:auto"> читати нові питання в навушник</label>
    <label style="font-weight:400;margin:0"><input type="checkbox" id="onlyq"${localStorage.bypOnlyQ === '0' ? '' : ' checked'} style="width:auto"> лише питання</label>
    <button class="btn small" id="nextq">Наступне питання</button>
  </div>
  <p class="muted" style="margin:6px 0">Голосом (з 🎤): «наступне питання», «відповів», «пропусти», «суфлер» — підказка до щойно прочитаного питання.</p>
  <div id="chatq">${chatHtml()}</div>
</div>
<div class="panel prompter">
  <h2 style="margin-top:0">AI-суфлер</h2>
  <div class="row"><input id="ask" placeholder="Питання глядача з чату, напр.: скільки протягне котел 120 Вт?"><button class="btn small" id="askbtn">${thinking ? '…' : 'Підказка'}</button></div>
  <label style="font-weight:400;margin:6px 0 0"><input type="checkbox" id="ptts"${localStorage.bypPtts === '0' ? '' : ' checked'} style="width:auto"> читати підказку в навушник</label>
  <p class="muted" style="margin:6px 0">Голосом: увімкніть 🎤 і прочитайте питання вголос, почавши зі слова «питають…» або «суфлер, …». Суфлер бачить лише товари зі списку ефіру.</p>
  <div id="hint">${hintHtml()}</div>
</div>
<div class="panel">
  <div class="row">
    <button class="btn mic${listening ? ' on' : ''}" id="mic">${listening ? '■ Слухаю…' : '🎤 Голос'}</button>
    <select id="lang" style="max-width:140px"><option value="uk-UA">Українська</option><option value="ru-RU">Русский</option></select>
    <label style="flex:0 0 auto;margin:0;font-weight:400"><input type="checkbox" id="tts"${localStorage.bypTts === '0' ? '' : ' checked'} style="width:auto"> підтвердження голосом</label>
  </div>
  <p class="muted" style="margin:6px 0">Скажіть «бустим R2500», «бустим ecoflow» або «бустим номер 3». Якщо суфлер підказав модель — просто «так, бустим». Booster знає лише товари зі списку ефіру нижче, тому складіть його до початку.</p>
  <div class="row"><input id="cmd" placeholder="Текстова команда: бустим р1500 лайт"><button class="btn small" id="send">Виконати</button></div>
  <div id="heard" class="muted" style="min-height:1.4em;margin-top:6px"></div>
  <div id="log" class="log">${logs.join('')}</div>
</div>
<h2>Список ефіру <small class="muted">— Booster шукає лише тут</small></h2>
<div class="panel" id="show">${state.items.map((p, i) => `
  <div class="show-item${p.id === boosted ? ' on' : ''}" data-id="${esc(p.id)}">
    <span class="pos">${i + 1}</span>${p.image ? `<img src="${esc(p.image)}" alt="">` : ''}
    <span class="nm">${esc(p.name)}<br><small class="muted">${esc(p.aliases || '')}</small></span>
    <button class="btn small ghost" data-act="up" title="Вище">↑</button>
    <button class="btn small ghost" data-act="remove" title="Прибрати з ефіру">✕</button>
    <button class="btn small ghost" data-act="suggest" title="Підказка суфлера: товар чекає на «так, бустим»">Підказати</button>
    <button class="btn red" data-act="boost">BOOST</button>
  </div>`).join('') || '<p class="muted">Додайте товари з каталогу нижче.</p>'}</div>
<h2>Додати з каталогу</h2>
<div class="panel">${all.filter((p) => !inShow.has(p.id)).map((p) => `<div class="show-item" data-id="${esc(p.id)}"><span class="nm">${esc(p.name)}</span><button class="btn small" data-act="add">Додати</button></div>`).join('') || '<p class="muted">Усі товари каталогу вже в ефірі. <a href="/catalog">Відкрити каталог</a></p>'}</div>`;
    document.getElementById('lang').value = localStorage.bypLang || 'uk-UA';
  }

  function hintHtml() {
    if (thinking) return '<p class="muted">Суфлер думає…</p>';
    if (!hint) return '';
    if (hint.error) return `<p class="err">${esc(hint.error)}</p>`;
    return `<p class="hint-text">${esc(hint.hint || 'Підказка не потрібна.')}</p>${hint.facts?.length ? `<div class="facts">${hint.facts.map((f) => `<span>${esc(f)}</span>`).join('')}</div>` : ''}${hint.suggested ? `<p class="muted">Пропонує на вітрину: <b>${esc(hint.suggested)}</b> — скажіть «так, бустим».</p>` : ''}`;
  }

  async function prompt(question) {
    if (thinking) return;
    thinking = true; render();
    const r = await api('/api/prompter', { question, transcript: heardLines.join(' / ') }).catch(() => ({ ok: false, error: 'network' }));
    thinking = false;
    if (!r.ok) {
      hint = { error: r.error === 'not_configured' ? 'Суфлер не підключено: потрібен ключ ANTHROPIC_API_KEY у секретах воркера.' : r.error === '401' ? 'Ключ Anthropic недійсний — створіть новий і оновіть секрет ANTHROPIC_API_KEY.' : `Помилка суфлера: ${r.error}` };
    } else {
      hint = r;
      if (r.suggested) state.host.pending_product_id = r.product_id;
      if (r.hint && localStorage.bypPtts !== '0') say(r.hint, true);
      log(`Суфлер: ${question ? `«${question}» → ` : ''}${r.hint || '—'}`);
    }
    render();
  }

  async function saveOrder(ids) {
    await api('/api/show', { product_ids: ids });
    await load();
  }

  async function doBoost(id, source = 'manual') {
    const r = await api('/api/boost', { product_id: id, source });
    if (r.ok) {
      log(`BOOST ${r.product.name} · отримали ${r.viewers} вітрин`, 'ok');
      say(`Бустимо ${r.product.name}`);
      state.host.boosted_product_id = id;
      state.host.pending_product_id = null;
      render();
    } else log(`Помилка: ${r.error}`, 'err');
  }

  async function suggest(id) {
    const r = await api('/api/suggest', { product_id: id });
    state.host.pending_product_id = r.product?.id || null;
    if (r.product) { log(`Підказка: ${r.product.name}`); say(`Пропоную ${r.product.name}. Скажи: так, бустим`); }
    render();
  }

  async function command(text) {
    const r = await api('/api/boost/command', { text });
    if (r.ok) {
      log(`«${text}» → ${r.product.name}${r.by === 'confirm' ? ' (підтверджено)' : ` (збіг ${r.score})`}`, 'ok');
      state.host.pending_product_id = null;
      say(`Бустимо ${r.product.name}`);
      state.host.boosted_product_id = r.product.id;
      render();
    } else if (r.status === 'no_suggestion') {
      log(`«${text}» — немає підказки, назвіть модель`, 'err');
      say('Назви модель');
    } else if (r.status === 'ambiguous') {
      const names = r.candidates.map((c) => `${c.position}: ${c.name}`).join(' або ');
      log(`«${text}» — неоднозначно: ${names}`, 'err');
      say(`Уточни: ${r.candidates.map((c) => `номер ${c.position}, ${c.name}`).join(', або ')}`);
    } else {
      log(`«${text}» — товар не знайдено серед ефіру`, 'err');
      say('Не знайшов такий товар в ефірі');
    }
  }

  // ---- voice ----
  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { log('Браузер не підтримує розпізнавання мови. Відкрийте пульт у Chrome.', 'err'); return; }
    rec = new SR();
    rec.lang = document.getElementById('lang').value;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) {
          const m = t.match(TRIGGER);
          if (m) command(t.slice(m.index));
          else if (NEXT.test(t)) readQuestion(pending()[0]);
          else if (DONE.test(t) && lastRead) setChat(lastRead.id, 'done');
          else if (SKIP.test(t) && lastRead) setChat(lastRead.id, 'skip');
          else if (ASK.test(t)) { const rest = t.replace(ASK, '').trim(); prompt(rest.length > 3 ? rest : (lastRead?.text || rest)); }
          heardLines.push(t);
          if (heardLines.length > 6) heardLines.shift();
        } else interim += t;
      }
      document.getElementById('heard').textContent = interim;
    };
    rec.onerror = (e) => { if (e.error !== 'no-speech') log(`Мікрофон: ${e.error}`, 'err'); };
    rec.onend = () => { if (listening) { try { rec.start(); } catch {} } };
    rec.start();
    listening = true;
    render();
  }
  function stopVoice() {
    listening = false;
    try { rec && rec.stop(); } catch {}
    render();
  }

  app.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.closest('[data-id]')?.dataset.id;
    const ids = state.items.map((i) => i.id);
    switch (btn.dataset.act || btn.id) {
      case 'boost': return doBoost(id);
      case 'up': { const i = ids.indexOf(id); if (i > 0) { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; await saveOrder(ids); } return; }
      case 'remove': return saveOrder(ids.filter((x) => x !== id));
      case 'add': return saveOrder([...ids, id]);
      case 'mic': return listening ? stopVoice() : startVoice();
      case 'send': { const v = document.getElementById('cmd').value.trim(); if (v) command(TRIGGER.test(v) ? v : `бустим ${v}`); return; }
      case 'copy': await navigator.clipboard.writeText(`https://${location.host}/${HOST}`); log('Посилання скопійовано'); return;
      case 'suggest': return suggest(id);
      case 'nextq': return readQuestion(pending()[0]);
      case 'cread': case 'chint': case 'cdone': case 'cskip': {
        const cid = Number(btn.closest('[data-cid]')?.dataset.cid);
        const m = chat.find((x) => x.id === cid);
        if (!m) return;
        if (btn.dataset.act === 'cread') return readQuestion(m);
        if (btn.dataset.act === 'chint') { lastRead = m; return prompt(m.text); }
        return setChat(cid, btn.dataset.act === 'cdone' ? 'done' : 'skip');
      }
      case 'askbtn': { const v = document.getElementById('ask').value.trim(); if (v) prompt(v); return; }
      case 'confirm': return doBoost(state.host.pending_product_id, 'confirm');
      case 'reject': return suggest(null);
      case 'unboost': await api('/api/unboost', {}); state.host.boosted_product_id = null; log('BOOST знято'); return render();
    }
  });
  app.addEventListener('keydown', (e) => {
    if (e.target.id === 'cmd' && e.key === 'Enter') document.getElementById('send').click();
    if (e.target.id === 'ask' && e.key === 'Enter') document.getElementById('askbtn').click();
  });
  app.addEventListener('change', (e) => {
    if (e.target.id === 'tts') localStorage.bypTts = e.target.checked ? '1' : '0';
    if (e.target.id === 'readq') localStorage.bypReadQ = e.target.checked ? '1' : '0';
    if (e.target.id === 'onlyq') { localStorage.bypOnlyQ = e.target.checked ? '1' : '0'; renderChat(); }
    if (e.target.id === 'ptts') localStorage.bypPtts = e.target.checked ? '1' : '0';
    if (e.target.id === 'lang') { localStorage.bypLang = e.target.value; if (listening) { stopVoice(); startVoice(); } }
  });

  load().then(() => { chatPoll(); chatConnect(); });
  setInterval(() => { if (!chatWs || chatWs.readyState !== 1) chatPoll(); else chatWs.send('ping'); }, 10000);
  setInterval(async () => { try { const s = await api('/api/show'); const v = document.getElementById('viewers'); if (v) v.textContent = s.viewers ?? 0; } catch {} }, 15000);
})();
