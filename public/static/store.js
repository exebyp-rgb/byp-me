// Storefront live sync: BOOST puts one product into the leader block on top, the rest stays far below.
(() => {
  const { host } = window.BYP;
  let current = window.BYP.boosted;
  const hero = document.getElementById('hero');
  const list = document.getElementById('list');
  const live = document.getElementById('live');
  const tagline = document.getElementById('tagline');
  const othersTitle = document.getElementById('others-title');

  const toEl = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
  const fetchCard = async (id, kind) => { const r = await fetch(`/${host}/${id}?fragment=${kind}`); return r.ok ? r.text() : null; };

  // put a plain card back into the list at its show position
  function insertPlain(el) {
    const pos = Number(el.dataset.pos) || 0;
    const after = [...list.children].find((c) => (Number(c.dataset.pos) || 0) > pos);
    list.insertBefore(el, after || null);
  }

  async function demoteLeader() {
    const old = hero.querySelector('.card.leader');
    if (!old) return;
    const h = await fetchCard(old.dataset.id, 'plain');
    old.remove();
    if (!h) return;
    const el = toEl(h);
    el.dataset.pos = old.dataset.pos;
    insertPlain(el);
  }

  async function apply(id, cardHtml) {
    if (!id || id === current) return;
    current = id;
    const leaderHtml = cardHtml || await fetchCard(id, 'card');
    if (!leaderHtml) return;
    await demoteLeader();
    document.getElementById(`p-${id}`)?.remove();
    hero.replaceChildren(toEl(leaderHtml));
    hero.classList.remove('empty');
    tagline.hidden = true;
    othersTitle.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (navigator.vibrate) navigator.vibrate(40);
  }

  async function unboost() {
    current = null;
    await demoteLeader();
    hero.classList.add('empty');
    tagline.hidden = false;
    othersTitle.hidden = true;
  }

  let ws, retry = 1000, pollTimer;
  function poll() {
    clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      try {
        const s = await (await fetch(`/api/public/${host}/state`, { cache: 'no-store' })).json();
        if (s.boosted) apply(s.boosted); else if (current) unboost();
      } catch {}
    }, 5000);
  }
  function connect() {
    if (ws && ws.readyState <= 1) return;
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live/${host}`); } catch { poll(); return; }
    ws.onopen = () => { retry = 1000; live.hidden = false; clearInterval(pollTimer); };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data);
      if (m.type === 'boost') apply(m.id, m.card);
      if (m.type === 'unboost') unboost();
    };
    ws.onclose = () => { live.hidden = true; poll(); setTimeout(connect, retry); retry = Math.min(retry * 2, 30000); };
  }
  connect();
  setInterval(() => ws && ws.readyState === 1 && ws.send('ping'), 25000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') connect(); });
})();
