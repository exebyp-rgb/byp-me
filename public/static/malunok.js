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
      s.textContent = 'Не вдалося відкрити фото. Спробуйте інший файл (JPG або PNG).';
    }
  };

  const errors = {
    consent: 'Підтвердіть згоду на показ в ефірі.',
    image: 'Фото не підійшло. Спробуйте інше фото малюнка.',
    full: 'На сьогодні черга заповнена. Спробуйте завтра!',
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!dataUrl) { s.textContent = 'Спочатку оберіть фото малюнка.'; return; }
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
        f.innerHTML = `<div class="panel ml-done"><h2>Дякуємо! Малюнок у черзі 🎉</h2>
          <p>Ваш номер у черзі: <b>${b.position}</b>. ${b.auto ? 'Малюнок пройшов перевірку й уже оживає — покажемо його в прямому ефірі.' : 'Малюнок покажемо в прямому ефірі після перевірки.'}</p>
          <p>Підпишіться, щоб не пропустити свій малюнок.</p>
          <a class="btn ghost" href="/malunok">Надіслати ще один</a></div>`;
        return;
      }
      if (b.error === 'rejected') { s.textContent = `Цей малюнок не підходить: ${b.reason || 'спробуйте інше фото'}. Надішліть фото саме малюнка — без людей і особистих даних.`; btn.disabled = false; return; }
      s.textContent = b.error === 'too_often' ? `Один малюнок раз на ${b.minutes} хвилин. Спробуйте трохи пізніше.` : (errors[b.error] || 'Не вдалося надіслати. Спробуйте ще раз.');
    } catch {
      s.textContent = 'Немає з’єднання. Спробуйте ще раз.';
    }
    btn.disabled = false;
  };
})();
