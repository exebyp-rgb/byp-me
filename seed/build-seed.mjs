// Generates seed/seed.sql from the data below.
// Facts come from allpowers.com.ua product pages (collected 2026-12-06).
// Run: node seed/build-seed.mjs
import { writeFileSync } from 'node:fs';

const DATE = '2026-12-06';
const SHOP = 'ALLPOWERS Україна';
const src = (slug) => [{ title: 'allpowers.com.ua — сторінка товару', url: `https://allpowers.com.ua/product/${slug}` }];
const img = (p) => `https://res.cloudinary.com/prodproduct/image/upload/${p}`;

const products = [
  {
    id: 'allpowers-r1500-lite', slug: 'allpowers-r1500-lite', name: 'ALLPOWERS R1500 Lite', aliases: 'р1500 лайт, r1500 lite, тисяча п\'ятсот лайт, лайт',
    image: img('v1763747750/products/photo/hclzrgg3uydb7kylcvxo.jpg'), price: 24990,
    summary: 'Станція на 1 кВт·год для квартири: роутер, ноутбук, холодильник і котел під час відключень.',
    specs: [['Ємність', '1056 Вт·год'], ['Потужність', '1600 Вт (пік 3200 Вт)'], ['Акумулятор', 'LiFePO₄, 3500+ циклів'], ['UPS', '≈15 мс'], ['Заряджання', 'мережа, сонце, авто, мережа + сонце'], ['Розміри', '413 × 312 × 265 мм'], ['Вага', '≈15 кг'], ['Керування', 'Bluetooth, Wi-Fi']],
    pros: ['LiFePO₄ — довгий ресурс', 'Пік 3200 Вт для інструменту та техніки', 'Керування зі смартфона'],
    cons: ['UPS ≈15 мс — повільніше, ніж у P1800 (<10 мс)', 'Близько 15 кг'],
  },
  {
    id: 'allpowers-p1800', slug: 'allpowers-p1800', name: 'ALLPOWERS P1800', aliases: 'п1800, p1800, пе тисяча вісімсот',
    image: img('v1789626965/products/photo/i3me1jqtjzikhtwqg8ab.jpg'), price: 27490,
    summary: '1 кВт·год і 1800 Вт: котел, холодильник, мікрохвильовка, комп’ютер.',
    specs: [['Ємність', '1024 Вт·год'], ['Потужність', '1800 Вт (пік 3600 Вт)'], ['Акумулятор', 'LiFePO₄, 3500–4000 циклів'], ['UPS', '<10 мс'], ['Розетки', '4 × AC 230 В'], ['USB-C', 'PD до 140 Вт / 100 Вт']],
    pros: ['Швидкий UPS <10 мс — для котла та ПК', '1800 Вт номіналу', '4 розетки 230 В'],
    cons: ['Ємність трохи менша, ніж у R1500 Lite'],
  },
  {
    id: 'allpowers-r2500', slug: 'allpowers-r2500', name: 'ALLPOWERS R2500', aliases: 'р2500, r2500, дві п\'ятсот, двадцять п\'ять',
    image: img('v1763748822/products/photo/lvxaooy393wmgys38zhn.jpg'), price: 38000,
    summary: '2 кВт·год для будинку: довгі відключення без генератора.',
    specs: [['Ємність', '2016 Вт·год'], ['Потужність', '2500 Вт (пік 4000 Вт)'], ['Акумулятор', 'LiFePO₄, 3500+ циклів'], ['Заряджання', 'мережа, сонце, авто, мережа + сонце']],
    pros: ['Удвічі більше енергії, ніж у станцій на 1 кВт·год', '2500 Вт — тягне потужну техніку'],
    cons: ['Дорожча і важча за моделі на 1 кВт·год'],
  },
  {
    id: 'allpowers-r3500', slug: 'allpowers-r3500', name: 'ALLPOWERS R3500', aliases: 'р3500, r3500, три п\'ятсот, тридцять п\'ять',
    image: img('v1764150220/products/photo/xjgw5vyfnzqysquymr7w.jpg'), price: 59990,
    summary: '3,2 кВт·год і 3200 Вт: обігрівач, насос, інструмент.',
    specs: [['Ємність', '3168 Вт·год'], ['Потужність', '3200 Вт (пік 6000 Вт)'], ['Заряджання', 'мережа, сонце, генератор, авто, комбіноване']],
    pros: ['Велика ємність для приватного будинку', 'Пік 6000 Вт'],
    cons: ['Ціна вища за 2 кВт·год-моделі в ~1,6 раза'],
  },
  {
    id: 'allpowers-r4000', slug: 'allpowers-r4000', name: 'ALLPOWERS R4000', aliases: 'р4000, r4000, чотири тисячі, сорок',
    image: img('v1764150296/products/photo/lx4wif8goswckruk2y4v.jpg'), price: 79990,
    summary: 'Флагман: ≈3,5 кВт·год і до 2000 Вт сонячного входу.',
    specs: [['Ємність', '≈3456–3600 Вт·год (за даними магазину)'], ['Потужність', '≈3600–4000 Вт (пік ~6000 Вт)'], ['Сонячний вхід', 'MPPT до 2000 Вт'], ['Акумулятор', 'LiFePO₄']],
    pros: ['До 2000 Вт від сонця', 'Найпотужніша станція в лінійці'],
    cons: ['Магазин дає діапазон характеристик — уточнюйте точні цифри'],
    verified: 0,
  },
  {
    id: 'allpowers-r600', slug: 'allpowers-r600', name: 'ALLPOWERS R600', aliases: 'р600, r600, шістсот',
    image: img('v1763747055/products/photo/hmpez7lawerd8fpfemtn.jpg'), price: null,
    summary: 'Компактна станція на 299 Вт·год: роутер, телефони, ноутбук, кемпінг.',
    specs: [['Ємність', '299 Вт·год'], ['Потужність', '600 Вт (пік 1200 Вт)'], ['Акумулятор', 'LiFePO₄, 3500+ циклів до 80%'], ['Заряджання', 'мережа до ~400 Вт, сонце до 220 Вт, авто 12/24 В'], ['Виходи', '2 × AC, 2 × USB-C, 2 × USB-A, 12 В, бездротова 15 Вт']],
    pros: ['Легка і компактна', 'Бездротова зарядка телефону'],
    cons: ['Не для холодильника чи котла на всю ніч'],
  },
  {
    id: 'allpowers-bs5000-pro', slug: 'allpowers-bs5000-pro', name: 'ALLPOWERS BS5000 Pro', aliases: 'бс5000, bs5000, бс п\'ять тисяч, балконна',
    image: img('v1789627855/products/photo/f1jxmepqiqoegwjpi7jc.jpg'), price: 84990,
    summary: 'Домашній накопичувач 5,2 кВт·год з підключенням до мережі будинку.',
    specs: [['Ємність', '5222 Вт·год (до 15,6 кВт·год з 3 блоками)'], ['Потужність', '2400 Вт (пік 4800 Вт)'], ['Акумулятор', 'LiFePO₄, 6000+ циклів'], ['Мережа', 'Plug and Play, 800 Вт за замовчуванням, захист від зворотного струму']],
    pros: ['6000+ циклів', 'Масштабується до 15,6 кВт·год'],
    cons: ['Стаціонарна, не для перенесення'],
  },
  {
    id: 'allpowers-b1000', slug: 'allpowers-b1000-expansion-battery', name: 'ALLPOWERS B1000 (додаткова батарея)', aliases: 'б1000, b1000, батарея тисяча',
    image: img('v1769431647/products/photo/nqr5jaehf3sk2ax1msu9.webp'), price: null, category: 'Додаткові батареї',
    summary: 'Додаткова батарея 1152 Вт·год для сумісних станцій ALLPOWERS.',
    specs: [['Ємність', '1152 Вт·год'], ['Акумулятор', 'LiFePO₄, 3500+ циклів до 80%']],
    pros: ['Збільшує автономність без нової станції'], cons: ['Працює лише з сумісними станціями ALLPOWERS'],
  },
  {
    id: 'allpowers-b3000', slug: 'allpowers-b3000-expansion-battery', name: 'ALLPOWERS B3000 (додаткова батарея)', aliases: 'б3000, b3000, батарея три тисячі',
    image: img('v1769430475/products/photo/sxrhjkhodkc9zkl9n0hp.jpg'), price: null, category: 'Додаткові батареї',
    summary: 'Додаткова батарея 3072 Вт·год для сумісних станцій ALLPOWERS.',
    specs: [['Ємність', '3072 Вт·год'], ['Акумулятор', 'LiFePO₄, 3500+ циклів до 80%']],
    pros: ['Велика ємність для довгих відключень'], cons: ['Працює лише з сумісними станціями ALLPOWERS'],
  },
];

const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const lines = [
  'DELETE FROM show_items; DELETE FROM offers; DELETE FROM products; DELETE FROM hosts;',
  `INSERT INTO hosts (slug, name, tagline) VALUES ('vic', 'Віктор', 'Енергонезалежність без переплат: чесно порівнюємо зарядні станції в прямому ефірі');`,
];
products.forEach((p, i) => {
  lines.push(`INSERT INTO products (id, name, brand, category, image, aliases, summary, specs, pros, cons, sources, verified, updated_at) VALUES (${[
    p.id, p.name, 'ALLPOWERS', p.category || 'Зарядні станції', p.image, p.aliases, p.summary,
    JSON.stringify(p.specs), JSON.stringify(p.pros), JSON.stringify(p.cons), JSON.stringify(src(p.slug)), p.verified ?? 1, DATE,
  ].map(q).join(', ')});`);
  lines.push(`INSERT INTO offers (product_id, shop, url, price, in_stock, updated_at) VALUES (${[p.id, SHOP, `https://allpowers.com.ua/product/${p.slug}`, p.price, p.price ? 1 : 0, DATE].map(q).join(', ')});`);
  lines.push(`INSERT INTO show_items (host_slug, product_id, position) VALUES ('vic', ${q(p.id)}, ${i + 1});`);
});
writeFileSync(new URL('./seed.sql', import.meta.url), lines.join('\n') + '\n');
console.log(`seed.sql: ${products.length} products`);
