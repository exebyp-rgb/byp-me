// /malunok upload form: resize the photo in the browser (max 1280 px JPEG), send as data URL
(() => {
  const f = document.getElementById('ml');
  const s = document.getElementById('status');
  const input = f.querySelector('input[type=file]');
  const preview = document.getElementById('preview');
  const dropText = document.getElementById('drop-text');
  const t = Date.now();
  let dataUrl = null;

  const resize = (file) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('decode'));
    img.src = URL.createObjectURL(file);
  });

  input.onchange = async () => {
    dataUrl = null;
    const file = input.files[0];
    if (!file) return;
    s.textContent = 'Готуємо фото…';
    try {
      dataUrl = await resize(file);
      preview.src = dataUrl;
      preview.hidden = false;
      dropText.textContent = 'Змінити фото';
      s.textContent = '';
    } catch {
      s.textContent = 'Не вдалося відкрити фото, спробуйте інше.';
    }
  };

  const errors = {
    consent: 'Поставте галочку згоди.',
    image: 'Фото не підійшло, спробуйте інше.',
    full: 'На сьогодні черга заповнена. Спробуйте завтра!',
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!dataUrl) { s.textContent = 'Спочатку додайте малюнок.'; return; }
    const d = Object.fromEntries(new FormData(f));
    const btn = f.querySelector('button');
    btn.disabled = true;
    s.textContent = 'Надсилаємо…';
    try {
      const r = await fetch('/api/malunok', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nick: d.nick, mood: d.mood, consent: !!d.consent, website: d.website, t, img: dataUrl }),
      });
      const b = await r.json().catch(() => ({}));
      if (r.ok && b.ok) {
        f.innerHTML = `<div class="panel ml-done"><h2>Готово! 🎉</h2>
          <p>Ви №<b>${b.position}</b> у черзі. ${b.auto ? 'Вже оживляємо — дивіться ефір!' : 'Покажемо в ефірі.'}</p>
          <a class="btn ghost" href="/malunok">Ще малюнок</a></div>`;
        return;
      }
      if (b.error === 'rejected') { s.textContent = `Не підходить: ${b.reason || 'потрібен саме малюнок'}`; btn.disabled = false; return; }
      s.textContent = b.error === 'too_often' ? `Наступний малюнок — за ${b.minutes} хв.` : (errors[b.error] || 'Не вдалося надіслати. Спробуйте ще раз.');
    } catch {
      s.textContent = 'Немає з’єднання. Спробуйте ще раз.';
    }
    btn.disabled = false;
  };
})();
