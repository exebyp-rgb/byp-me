// /malunok/screen: OBS browser source. Plays the drawing the host put on air; shows what is being animated now.
// ?sound=1 — play the video's audio (OBS allows autoplay with sound; a normal browser may mute it).
(() => {
  const sound = new URLSearchParams(location.search).has('sound');
  const video = document.getElementById('video');
  const idle = document.getElementById('idle');
  const caption = document.getElementById('caption');
  const working = document.getElementById('working');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let current = null;

  async function play() {
    video.muted = !sound;
    try { await video.play(); } catch { video.muted = true; video.play().catch(() => {}); }
  }

  async function tick() {
    let d;
    try { d = await (await fetch('/api/malunok/screen', { cache: 'no-store' })).json(); } catch { return; }
    const key = d.onair ? `${d.onair.id}|${d.onair.shown_at}` : null;
    if (key !== current) {
      current = key;
      if (d.onair) {
        video.src = d.onair.video_url;
        caption.innerHTML = d.onair.nick ? `Малюнок від <b>@${esc(d.onair.nick)}</b>` : 'Малюнок від нашого глядача 💛';
        video.hidden = false; caption.hidden = false; idle.hidden = true;
        play();
      } else {
        video.pause(); video.removeAttribute('src'); video.load();
        video.hidden = true; caption.hidden = true; idle.hidden = false;
      }
    }
    working.hidden = !d.working.length;
    working.innerHTML = d.working.length ? `<div class="wt">✨ Оживлюємо зараз</div>${d.working.map((w) => `<div class="w"><img src="/malunok/img/${w.id}" alt=""><span>${w.nick ? '@' + esc(w.nick) : 'малюнок глядача'}</span></div>`).join('')}` : '';
  }
  tick();
  setInterval(tick, 3000);
})();
