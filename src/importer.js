// Importer: shop or affiliate URL -> product draft (name, image, price, description, shop).
// Reads JSON-LD Product, Open Graph and product:price meta. The draft is reviewed by a human before saving.

const TR = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: '' };

export function slugify(s) {
  return [...String(s).toLowerCase()].map((c) => TR[c] ?? c).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

const decode = (s) => String(s || '')
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = (s) => decode(decode(s)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key.replace(/[.:]/g, '\\$&')}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  if (!tag) return null;
  const c = tag.match(/content=["']([^"']*)["']/i);
  return c ? decode(c[1]) : null;
}

function jsonLdProduct(html) {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, raw] of blocks) {
    let data;
    try { data = JSON.parse(raw.trim()); } catch { continue; }
    const stack = [data];
    while (stack.length) {
      const n = stack.pop();
      if (!n || typeof n !== 'object') continue;
      if (Array.isArray(n)) { stack.push(...n); continue; }
      const t = [].concat(n['@type'] || []);
      if (t.includes('Product')) return n;
      if (n['@graph']) stack.push(n['@graph']);
    }
  }
  return null;
}

const toPrice = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.,]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

export function parseProductHtml(html, pageUrl) {
  const ld = jsonLdProduct(html);
  const offer = ld ? [].concat(ld.offers || [])[0] : null;
  const name = strip(ld?.name || meta(html, 'og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1] || '')
    .replace(/\s+[—|-]\s+[^—|-]+$/, '').replace(/^(Купити|Портативна зарядна станція|Зарядна станція)\s+/i, '');
  const image = [].concat(ld?.image || [])[0]?.url || [].concat(ld?.image || [])[0] || meta(html, 'og:image');
  const price = toPrice(offer?.price ?? offer?.lowPrice ?? meta(html, 'product:price:amount') ?? meta(html, 'product:price.amount'));
  const description = strip(ld?.description || meta(html, 'description') || meta(html, 'og:description') || '');
  const brand = typeof ld?.brand === 'string' ? ld.brand : ld?.brand?.name || null;
  const availability = String(offer?.availability || '');
  const host = new URL(pageUrl).hostname.replace(/^www\./, '');
  return {
    id: slugify(name),
    name,
    brand,
    image: image ? new URL(image, pageUrl).href : null,
    summary: description.slice(0, 240),
    description: description.slice(0, 2000),
    sources: [{ title: `${host} — сторінка товару`, url: pageUrl }],
    offers: [{ shop: host, url: pageUrl, price, in_stock: availability ? /InStock|PreOrder/i.test(availability) : !!price }],
  };
}

export async function importFromUrl(target) {
  let u;
  try { u = new URL(target); } catch { throw new Error('Некоректне посилання'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Потрібне http(s) посилання');
  const res = await fetch(u.href, {
    redirect: 'follow',
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; BYP-Importer/1.0)', 'accept-language': 'uk-UA,uk;q=0.9' },
    cf: { cacheTtl: 300 },
  });
  if (!res.ok) throw new Error(`Магазин відповів ${res.status}. Додайте товар вручну.`);
  const finalUrl = res.url || u.href;
  const draft = parseProductHtml(await res.text(), finalUrl);
  // if an affiliate link was pasted, keep it as the affiliate URL and the shop page as the plain URL
  if (new URL(finalUrl).hostname !== u.hostname) draft.offers[0].affiliate_url = u.href;
  if (!draft.name) throw new Error('Не вдалося знайти назву товару на сторінці');
  return draft;
}
