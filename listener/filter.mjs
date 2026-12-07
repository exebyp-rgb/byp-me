// Chat filter: drop spam, repeats and noise; mark questions and score them so the host hears the useful ones first.

const Q_WORDS = /(^|\s)(скільки|який|яка|яке|які|якого|чи|як|де|коли|чому|навіщо|нащо|а є|є\s|підкаж|порад|сколько|какой|какая|какое|какие|как|где|когда|почему|зачем|есть ли|а есть|можно|подскаж|посовет|ціна|цена|почому|почём|почем|скинь|посилання|ссылк|промокод|знижк|скидк|гаранті|гаранти|доставк|відрізня|отлича|краще|лучше|порівня|сравни|потягне|потянет|вистачить|хватит)/i;
const TECH = /\d|вт|квт|w\b|kw|ah|аг|ємніст|емкост|акум|батар|інвертор|инвертор|генератор|станці|станци|котел|холодильн|bluetti|ecoflow|allpowers|anker|samsung|xiaomi/i;
const SPAM = /(https?:\/\/|www\.|t\.me\/|@\w{3,}.*(подпиш|підпиш|follow)|заработ|заробіт|казино|casino|крипт|crypto|(^|\s)ставк)/i;
const NOISE = /^[\p{P}\p{S}\p{Emoji_Presentation}\p{Extended_Pictographic}\s\d]*$/u;

const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function createFilter({ repeatWindowMs = 120000, userCooldownMs = 15000, now = () => Date.now() } = {}) {
  const seen = new Map(); // normalized text -> ts
  const users = new Map(); // platform:user -> ts

  return function filter(msg) {
    const text = String(msg.text || '').replace(/\s+/g, ' ').trim();
    const t = now();
    if (text.length < 3 || NOISE.test(text)) return { drop: 'noise' };
    if (SPAM.test(text)) return { drop: 'spam' };
    const key = norm(text);
    if (key.length < 3) return { drop: 'noise' };
    const last = seen.get(key);
    seen.set(key, t);
    if (last !== undefined && t - last < repeatWindowMs) return { drop: 'repeat' };
    const u = `${msg.platform}:${msg.author}`;
    const isQ = msg.forceQuestion || text.includes('?') || Q_WORDS.test(` ${text}`);
    const lastU = users.get(u);
    if (!isQ && lastU !== undefined && t - lastU < userCooldownMs) return { drop: 'flood' };
    users.set(u, t);
    if (seen.size > 2000) for (const [k, v] of seen) if (t - v > repeatWindowMs) seen.delete(k);
    let score = 0;
    if (isQ) score += 2;
    if (TECH.test(text)) score += 1;
    if (text.length >= 12 && text.length <= 200) score += 1;
    if (msg.forceQuestion) score += 2;
    if (msg.paid) score += 3;
    return { keep: { ...msg, text: text.slice(0, 300), q: isQ, score } };
  };
}
