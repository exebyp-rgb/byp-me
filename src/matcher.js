// Booster command matcher: "Бустим ALLPOWERS P1800" -> product id.
// Searches ONLY among items of the current show. Returns
//   { status: 'ok', item, score } | { status: 'ambiguous', candidates } | { status: 'not_found' }

const CONFIRM_WORDS = /^(?:(?:так|да|ок|окей|ага|добре|давай|угу)\s+)+/u;
const PRONOUNS = /(?:^|\s)(?:його|її|це|цю|цей|его|ее|это|эту|этот|цього|ось|вот)$/u;
const TRIGGERS = /^(?:бустимо|бустім|бустімо|бустим|бустаним|бустани|бустуємо|бустуем|буст|boost|показуємо|покажи|ставимо)(?=\s|$)/u;

const NUM_WORDS = {
  'нуль': 0, 'один': 1, 'одна': 1, 'одну': 1, 'перший': 1, 'перша': 1, 'первый': 1, 'два': 2, 'дві': 2, 'две': 2, 'другий': 2, 'другой': 2, 'второй': 2,
  'три': 3, 'третій': 3, 'третий': 3, 'чотири': 4, 'четыре': 4, 'четвертий': 4, 'четвертый': 4, "п'ять": 5, 'пять': 5, "п'ятий": 5, 'пятый': 5,
  'шість': 6, 'шесть': 6, 'шостий': 6, 'шестой': 6, 'сім': 7, 'семь': 7, 'сьомий': 7, 'седьмой': 7, 'вісім': 8, 'восемь': 8, 'восьмий': 8, 'восьмой': 8,
  "дев'ять": 9, 'девять': 9, "дев'ятий": 9, 'девятый': 9, 'десять': 10, 'десятий': 10, 'десятый': 10,
};

const TR = {
  а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ь: '', ы: 'i', ъ: '', э: 'e', ю: 'u', я: 'ia',
};

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’`ʼ]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// "бустим номер три" -> { rest: 'номер 3', ... }
export function stripTrigger(text) {
  const n = normalize(text).replace(CONFIRM_WORDS, '');
  let rest = n.replace(TRIGGERS, '').trim();
  const triggered = rest !== n;
  while (PRONOUNS.test(rest)) rest = rest.replace(PRONOUNS, '').trim();
  return { triggered, rest };
}

const TEENS = { 'одинадцять': 11, 'дванадцять': 12, 'тринадцять': 13, 'чотирнадцять': 14, "п'ятнадцять": 15, 'шістнадцять': 16, 'сімнадцять': 17, 'вісімнадцять': 18, "дев'ятнадцять": 19,
  'двадцять': 20, 'двадцать': 20, 'тридцять': 30, 'тридцать': 30, 'сорок': 40, "п'ятдесят": 50, 'пятьдесят': 50, 'шістдесят': 60, 'шестьдесят': 60,
  'сімдесят': 70, 'семьдесят': 70, 'вісімдесят': 80, 'восемьдесят': 80, "дев'яносто": 90, 'девяносто': 90 };
const HUNDREDS = { 'сто': 100, 'двісті': 200, 'двести': 200, 'триста': 300, 'чотириста': 400, 'четыреста': 400, "п'ятсот": 500, 'пятьсот': 500,
  'шістсот': 600, 'шестьсот': 600, 'сімсот': 700, 'семьсот': 700, 'вісімсот': 800, 'восемьсот': 800, "дев'ятсот": 900, 'девятьсот': 900 };
const THOUSAND = /^(тисяча|тисячі|тисяч|тысяча|тысячи|тысяч)$/;

// "три тисячі п'ятсот" -> "3500", "дельта два" -> "дельта 2", "три п'ятсот" -> "3 500"
export function wordsToDigits(s) {
  const out = [];
  let cur = null, lastClass = Infinity; // class: 100 hundreds, 10 tens, 1 units, 1000 after "тисяча"
  const flush = () => { if (cur !== null) out.push(String(cur)); cur = null; lastClass = Infinity; };
  for (const w of s.split(' ')) {
    let v = null, cls = 0;
    if (w in HUNDREDS) { v = HUNDREDS[w]; cls = 100; }
    else if (w in TEENS) { v = TEENS[w]; cls = 10; }
    else if (w in NUM_WORDS) { v = NUM_WORDS[w]; cls = 1; }
    if (THOUSAND.test(w)) {
      if (cur !== null && cur < 1000) { cur *= 1000; } else { flush(); cur = 1000; }
      lastClass = 1000;
      continue;
    }
    if (v === null) { flush(); out.push(w); continue; }
    if (cur !== null && cls < lastClass && !(lastClass === 10 && cur % 10 !== 0)) { cur += v; lastClass = cls; }
    else { flush(); cur = v; lastClass = cls; }
  }
  flush();
  return out.join(' ');
}

// Phonetic key: transliterate Cyrillic, squash spellings so "екофлоу" ~ "ecoflow", "р1500" ~ "r1500"
export function phonetic(s) {
  let t = [...s].map((c) => TR[c] ?? c).join('').replace(/'/g, '');
  t = t.replace(/ow/g, 'ou').replace(/ou/g, 'u').replace(/ph/g, 'f').replace(/x/g, 'ks')
    .replace(/[cq]/g, 'k').replace(/w/g, 'v').replace(/[yj]/g, 'i').replace(/ee/g, 'i').replace(/oo/g, 'u')
    .replace(/([a-z])\1+/g, '$1');
  // glue letter+digit model codes: "r 1500" -> "r1500"
  t = t.replace(/(^| )([a-z]{1,2}) (\d{2,5})(?= |$)/g, '$1$2$3');
  return t.replace(/\s+/g, ' ').trim();
}

const numbersOf = (s) => (s.match(/\d+/g) || []);

function trigrams(s) {
  const p = `  ${s} `;
  const set = new Set();
  for (let i = 0; i < p.length - 2; i++) set.add(p.slice(i, i + 3));
  return set;
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = trigrams(a), B = trigrams(b);
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  const dice = (2 * inter) / (A.size + B.size);
  // containment: the spoken phrase is usually a part of the full name
  const contain = inter / Math.min(A.size, B.size);
  return Math.max(dice, 0.85 * contain);
}

function scoreVariant(cmd, variant) {
  let s = similarity(cmd, variant);
  const cn = numbersOf(cmd), vn = numbersOf(variant);
  if (cn.length) {
    const hit = cn.some((n) => vn.includes(n) || vn.some((v) => v.endsWith(n) && v.length - n.length <= 2));
    s = hit ? Math.min(1, s + 0.15) : s * 0.45; // wrong model number is a strong negative
  }
  return s;
}

/**
 * @param {string} text  recognised speech, e.g. "Бустим п тисяча вісімсот" or "бустим номер 2"
 * @param {Array<{id:string,name:string,aliases?:string,position:number}>} items  current show items
 */
export function matchCommand(text, items, { minScore = 0.42, margin = 0.1 } = {}) {
  const { triggered, rest } = stripTrigger(text);
  // "Так, бустим" / "бустим його" without a model = confirm the copilot's suggestion
  if (!rest) return triggered ? { status: 'confirm', query: '' } : { status: 'not_found', query: '' };
  if (!items.length) return { status: 'not_found', query: rest };
  const digits = wordsToDigits(rest);

  // "номер 3" / "позиція 3" / just "3" -> position in show
  const pos = digits.match(/^(?:номер|позиція|позиция|пункт|no|n)?\s*(\d{1,2})$/);
  if (pos) {
    const item = items.find((i) => i.position === Number(pos[1]));
    return item ? { status: 'ok', item, score: 1, by: 'position', query: rest } : { status: 'not_found', query: rest };
  }

  const cmd = phonetic(digits);
  const scored = items.map((item) => {
    const variants = [item.name, item.id.replace(/-/g, ' '), ...String(item.aliases || '').split(',')]
      .map((v) => phonetic(wordsToDigits(normalize(v)))).filter(Boolean);
    // also try the name without the brand ("allpowers p1800" -> "p1800")
    const brandless = variants.map((v) => v.split(' ').slice(1).join(' ')).filter((v) => v.length >= 2);
    const score = Math.max(...[...variants, ...brandless].map((v) => scoreVariant(cmd, v)));
    return { item, score };
  }).sort((a, b) => b.score - a.score);

  const [top, second] = scored;
  if (top.score < minScore) return { status: 'not_found', query: rest, best: top };
  if (second && top.score - second.score < margin) {
    return { status: 'ambiguous', query: rest, candidates: scored.filter((s) => top.score - s.score < margin).slice(0, 3) };
  }
  return { status: 'ok', item: top.item, score: top.score, by: 'name', query: rest };
}
