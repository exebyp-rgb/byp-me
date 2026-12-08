# BYP — состояние проекта и как продолжить (для нового компьютера и нового сеанса Claude)

Обновлено 07.12.2026. **Новый сеанс Claude: начните с этого файла.**

## Где что лежит

| Что | Где |
|---|---|
| Весь код | GitHub `exebyp-rgb/byp-me`, ветка main (публичный репозиторий: секретов в нём нет) |
| Сайт | Cloudflare Worker `byp`, домен byp.me. Аккаунт Cloudflare — тот же Google-логин, что и в Resend |
| База | Cloudflare D1 `byp` (товары, эфир, события, продажи, чат) |
| Секреты воркера | Хранятся только в Cloudflare: ADMIN_TOKEN, RESEND_API_KEY, POSTBACK_KEY, LISTENER_TOKEN. Прочитать их нельзя, только задать заново (см. ниже) |
| Почта | hello@byp.me пересылается в личный Gmail (Cloudflare Email Routing). Отправка с сайта — через Resend |
| Партнёрка | Admitad, площадка 3031439 «Консультація в прямому ефірі» |
| TikTok | @yourhitlive (Victor Hit). На 07.12 было 148 подписчиков; эфир в TikTok обычно доступен от 1000 |
| YouTube | «Що купити? \| BYP Live», хэндл @byp_me (переименован 07.12.2026 из Cryptofun / @vectorhh), id канала UClCyRl4zfvN9gLc5rVba-aA. Аватар и баннер пока старые, крипто-тематики |

## Как продолжить на новом ПК

1. Установите Git и Node.js 22. Затем в PowerShell:
   ```
   cd $HOME\Desktop
   git clone https://github.com/exebyp-rgb/byp-me.git byp
   cd byp; npm install
   npx wrangler login
   ```
   При `wrangler login` войдите в аккаунт Cloudflare, на котором подключён byp.me.
2. Откройте Claude (вкладка Code) в папке `Desktop\byp` и попросите: «прочитай docs/HANDOFF.md и продолжай».
3. Выкладка: `npx wrangler deploy`. Миграции базы: `npx wrangler d1 migrations apply byp --remote`.

## Если нужен секрет, а его нет под рукой

Секрет задаётся заново. Старое значение при этом перестаёт работать.

```
node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
npx wrangler secret put ADMIN_TOKEN      # пароль входа в /control, /catalog, /analytics
npx wrangler secret put LISTENER_TOKEN   # токен слушателя чата; затем обновить .env на Chromebook
npx wrangler secret put POSTBACK_KEY     # ключ постбека Admitad; затем обновить ссылку постбека в Admitad
npx wrangler deploy                      # обязательно: без него воркер не видит новый секрет
```

Ключ Resend (RESEND_API_KEY) создаётся заново в resend.com → API Keys.

## Что сделано

- **Витрина** byp.me/vic:
  - BOOST в реальном времени: голосом из пульта или кнопкой;
  - карточки товаров, промокоды, бейдж скидки.
- **Пульт /control:**
  - список эфира, голосовые команды «бустим …»;
  - отдельные ссылки ?src= для каждого аккаунта;
  - панель «Питання з чату» читает вопросы в наушник. Голосовые команды: «наступне питання», «відповів», «пропусти», «суфлер»;
  - текстовый AI-суфлёр (Claude). Ждёт ключ ANTHROPIC_API_KEY, но по плану его заменит голосовой ассистент.
- **Каталог /catalog:** импорт товара по ссылке, поля промокода и старой цены.
- **Аналитика /analytics:** просмотры, клики, источники, продажи по постбеку.
- **Слушатель чата** (`listener/`, Node). Читает TikTok (неофициальная библиотека) и YouTube (официальный API), фильтрует сообщения и отправляет их в `/api/chat`. Установка на Chromebook — одной командой из `listener/README.md`.
- **Юридическое:** подвал с данными ФОП, страницы /pro-nas, /umovy, /konfidentsiinist, контактная форма.
- **Документы:**
  - `docs/admitad-offers-and-hot-streams.md` — программы Admitad и формат эфиров;
  - `docs/ai-voice-assistant-options.md` — Gemini, OpenAI или Claude для голосового ассистента;
  - `docs/cpa-ukraine-rating-2026-12.md` — рейтинг CPA-сетей.

## Решения и договорённости

- **Общий план** (составлен с ChatGPT, см. таблицу модулей в README):
  - эфиры идут из нативных приложений TikTok и YouTube;
  - Listener сам читает чат, ведущий ходит по складу и чат не смотрит;
  - голосовой ассистент в реальном времени говорит в наушник;
  - позже — компьютерное зрение с камеры телефона на лбу: чтение маркировки и моделей товаров.
- **Модель для голоса пока не выбрана.** Сначала живой тест Gemini Live против OpenAI realtime-mini. По цене впереди Gemini. Claude отдельно не согласовывали: он подходит только для текстовых задач.
- **После каждого изменения — коммит и пуш, плюс `wrangler deploy`.** Ничего не должно оставаться только на локальном диске.
- **Выкладка только через `npx wrangler deploy` в воркер `byp`.** Не подключайте репозиторий к Cloudflare Git builds: 08.12.2026 такой воркер `byp-me` перехватывал byp.me без ключей, его удалили. Кто сейчас отвечает на byp.me и какие ключи он видит — https://byp.me/api/malunok/diag.
- **Личный Gmail не писать** в публичный репозиторий.

## Заявки Admitad (проверено 08.12.2026)

- **Подключена:** ALLPOWERS UA (5%, оплата через 38 дней). Партнёрский магазин — **allpowersukraine.com** (Shopify, `products.json`), а не allpowers.com.ua: deeplink на чужой домен ведёт на главную. 08.12 в каталог добавлены офферы «ALLPOWERS UA (офіційний)» с deeplink `https://zmgig.com/g/muqldz8qwc139fb5ceaec628098d9a/?ulp=<url>`; на витрине партнёрский оффер в наличии показывается первым. По решению владельца офферы и источники allpowers.com.ua удалены 08.12.
- **На модерации, осталось около 4 дней:** Kvshop (2.33%), Samsung (1.75%), Mirson (10%), Storgom (3.62–4.10%), Rooler (5%), АТЛ (6%).
- **Отказ после модерации:** Foxtrot и Daddy Store — без указания причины; EXIST — «нецільова аудиторія».
- **Отказ по типу трафика:** Telemart, Citrus.
- **Недоступны для площадки:** Decathlon, iCases.

После одобрения:
1. Вставить партнёрские ссылки и промокоды в каталог.
2. Указать в Admitad ссылку постбека `https://byp.me/api/postback?key=<POSTBACK_KEY>&order_id={...}&status={...}&payment={...}&order_sum={...}&subid={...}&subid1={...}&subid2={...}&subid3={...}`. Если POSTBACK_KEY потерян, задать новый.
3. Сделать импорт товарных фидов и блок «Гаряче сьогодні».

## Следующие шаги

1. Слушатель на Chromebook (`listener/README.md`). Для YouTube нужен API-ключ Google Cloud.
2. Тест голосового ассистента: страница /assistant с Gemini Live и OpenAI realtime-mini. Нужны ключи.
3. Отправка ссылки в чат YouTube (Messenger). Нужна авторизация канала через Google.
4. Набрать 1000 подписчиков в TikTok короткими роликами, чтобы открылись эфиры.
