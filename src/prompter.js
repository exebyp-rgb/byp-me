// AI prompter: viewer question + what the host just said -> a short hint the host hears in the earpiece.
// Answers only from the products of the current show; never invents prices or specs.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';

const RULES = `Ти — суфлер ведучого прямого ефіру BYP (TikTok, YouTube). Ведучий консультує глядачів і допомагає обрати товар. Ти чуєш, що він щойно сказав, і бачиш питання глядача. Твоя відповідь звучить у навушнику ведучого через синтезатор мови, тому вона має бути короткою.

Як відповідати:
- Мова — українська, розмовна. Поле hint — одне-два короткі речення, які ведучий може одразу переказати своїми словами. Без вступів на кшталт «Гарне питання».
- Спирайся лише на дані товарів ефіру нижче. Не вигадуй ціни, характеристики, гарантії чи наявність. Якщо даних немає, так і скажи в hint: «У картці цього немає, скажи, що уточниш у магазині».
- Розрахунки роби явно й обережно. Час роботи від станції: ємність у Вт·год × 0,85 / споживання у Вт. Округлюй вниз і кажи «приблизно».
- Чесно про мінуси: якщо модель не підходить під задачу глядача, скажи це і запропонуй іншу з ефіру.
- Знижку називай знижкою, лише якщо в даних є стара ціна. Промокод згадуй, якщо він є і діє.
- facts — до трьох коротких фактів-цифр для екрана ведучого (ціна, ємність, потужність, промокод). Можна порожній список.
- product_id — id товару з ефіру, який найкраще відповідає питанню, або порожній рядок, якщо такого немає чи питання не про вибір товару.
- Якщо репліка — не питання і підказка не потрібна, поверни hint порожнім рядком.`;

const SCHEMA = {
  type: 'object',
  properties: {
    hint: { type: 'string' },
    facts: { type: 'array', items: { type: 'string' } },
    product_id: { type: 'string' },
  },
  required: ['hint', 'facts', 'product_id'],
  additionalProperties: false,
};

const today = () => new Date().toISOString().slice(0, 10);

// compact, deterministic product sheet for the show (stable during a show -> prompt cache hits)
export function showSheet(items) {
  return items.map((p, i) => {
    const offers = (p.offers || []).map((o) => {
      const parts = [`${o.shop}: ${o.price ? `${o.price} грн` : 'ціна в магазині'}`];
      if (o.old_price && o.price && o.old_price > o.price) parts.push(`стара ціна ${o.old_price} грн`);
      if (!o.in_stock) parts.push('немає в наявності');
      if (o.promo_code && (!o.promo_until || o.promo_until >= today())) parts.push(`промокод ${o.promo_code}${o.promo_note ? ` (${o.promo_note})` : ''}${o.promo_until ? ` до ${o.promo_until}` : ''}`);
      return parts.join(', ');
    });
    return [
      `## ${i + 1}. ${p.name} [id: ${p.id}]`,
      p.brand && `Бренд: ${p.brand}`,
      p.category && `Категорія: ${p.category}`,
      p.summary && `Коротко: ${p.summary}`,
      p.specs?.length && `Характеристики: ${p.specs.map(([k, v]) => `${k}: ${v}`).join('; ')}`,
      p.pros?.length && `Переваги: ${p.pros.join('; ')}`,
      p.cons?.length && `Що врахувати: ${p.cons.join('; ')}`,
      offers.length && `Де купити: ${offers.join(' | ')}`,
    ].filter(Boolean).join('\n');
  }).join('\n\n');
}

export async function prompterHint(env, { items, question, transcript }) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const sheet = showSheet(items) || 'Список ефіру порожній.';
  const user = [
    transcript && `Що ведучий щойно говорив:\n${transcript}`,
    question && `Питання глядача:\n${question}`,
  ].filter(Boolean).join('\n\n');

  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: [
      { type: 'text', text: RULES },
      { type: 'text', text: `# Товари поточного ефіру\n\n${sheet}`, cache_control: { type: 'ephemeral' } },
    ],
    messages: [{ role: 'user', content: user || 'Підказка не потрібна.' }],
  });

  if (res.stop_reason === 'refusal') return { hint: '', facts: [], product_id: '', refused: true };
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let out;
  try { out = JSON.parse(text); } catch { return { hint: '', facts: [], product_id: '', error: 'bad_json' }; }
  const ids = new Set(items.map((p) => p.id));
  return {
    hint: String(out.hint || '').slice(0, 400),
    facts: (out.facts || []).slice(0, 3).map((f) => String(f).slice(0, 80)),
    product_id: ids.has(out.product_id) ? out.product_id : '',
    usage: { in: res.usage.input_tokens, cached: res.usage.cache_read_input_tokens || 0, out: res.usage.output_tokens },
  };
}
