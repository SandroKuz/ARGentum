# Telegram — настройка бота (логин + заявки)

> Один бот закрывает 3 задачи: вход на сайте через Telegram, приватные
> уведомления о заявках, и кнопка «Написать боту» на `/business`.

## 0. Username vs. отображаемое имя — главная путаница

В Telegram у бота ДВА разных «имени»:

| Что | Где видно | Пример | Меняется? |
|---|---|---|---|
| **@username** | после `t.me/`, в заголовке BotFather «Edit @… info» | `Design_AR_bot` | нет (фиксируется при /newbot) |
| **Display name** | заголовок чата, поле «Name» | `@AR_design_bot` или «ARdesign» | да, в любой момент |

> ⚠️ Везде, где нужен «username бота» (env, ссылки, виджет) — берётся
> **@username** (`Design_AR_bot`), а НЕ display name. Это причина №1 ошибки
> «Bot domain invalid».

**Как узнать точно:** @BotFather → `/mybots` → выбери бота. Заголовок сообщения
«**Edit @Design_AR_bot info.**» — то, что между `@` и ` info` = username.

**Проверка за 5 секунд:** открой `t.me/Design_AR_bot` — должен открыться твой
бот. Если «нет такого» — username другой, смотри заголовок BotFather ещё раз.

---

## 1. Токен бота (для уведомлений о заявках)

1. @BotFather → `/mybots` → выбери бота → **API Token** → скопируй
   (`8245953053:AAF...`)
2. В `.env.production`:
   ```bash
   TELEGRAM_BOT_TOKEN=8245953053:AAF...
   ```

## 2. Личный chat_id (куда приходят заявки — приватно)

1. Напиши своему боту `/start`
2. Напиши `@userinfobot` → `/start` → он пришлёт твой **Id** (положительное
   число, напр. `123456789`)
3. В `.env.production`:
   ```bash
   TELEGRAM_CHAT_ID=123456789
   ```

> ⚠️ ID с префиксом `-100…` = это КАНАЛ/группа (видят подписчики). Для
> приватных заявок — твой личный положительный ID.

## 3. Telegram-логин на сайте (кнопка «Войти через Telegram»)

### 3a. Настрой domain (устраняет «Bot domain invalid»)

@BotFather → `/mybots` → выбери бота → **Bot Settings** → **Domain** →
введи ровно:
```
ardesign.by
```
Без `https://`, без `www`, без `/` в конце. Если ввести с протоколом или
слэшем — Telegram не сматчит origin сайта → «Bot domain invalid».

> Альтернатива: команда `/setdomain` в @BotFather → выбери бота → `ardesign.by`.

### 3b. Пропиши username в окружение фронта

```bash
VITE_TG_BOT_USERNAME=Design_AR_bot
```

> ⚠️ Vite вшивает `VITE_*` переменные в бандл **на этапе build**. После
> изменения — обязательно пересобрать (`npm run build`) и передеплоить,
> иначе старое значение останется в JS. Это причина №2, почему «всё сделал,
> а ошибка осталась»: domain настроен, но бандл собран со старым username.

### 3c. Чек-лист «почему всё ещё Bot domain invalid»

- [ ] `VITE_TG_BOT_USERNAME` = **username** (`Design_AR_bot`), не display name
- [ ] Domain в BotFather = `ardesign.by` (без протокола/слэша)
- [ ] Domain настроен на ТОТ ЖЕ бот, что в `VITE_TG_BOT_USERNAME`
- [ ] После правки env сделан `npm run build` + редеплой (Vite bake!)
- [ ] Открыто по `https://ardesign.by` (не по IP, не по staging-домену)

Пока не починено — на сайте таб «Telegram» не дефолтный: вход открывается
на Email, виджет Telegram грузится только по клику (ошибку видит лишь тот,
кто сам нажал таб). Код: `src/components/PasswordlessLogin.tsx`.

---

## 4. Кнопка «Написать боту» на `/business`

Ссылки на `/business` ведут на `t.me/Design_AR_bot` — это ЛИЧНЫЙ ДИАЛОГ
с ботом (не публичный канал). Магазин жмёт → открывает чат с ботом → пишет.

> Чтобы founder получал эти сообщения, бот должен пересылать входящие в твой
> `TELEGRAM_CHAT_ID` (bot webhook / getUpdates forward). Пока этого нет —
> сообщения копятся в диалоге бота; проверяй их вручную, либо настрой
> forward-логику отдельной задачей.

---

## Сводка переменных

```bash
# .env.production
TELEGRAM_BOT_TOKEN=8245953053:AAF...     # уведомления о заявках
TELEGRAM_CHAT_ID=123456789               # твой личный ID (приватно)
VITE_TG_BOT_USERNAME=Design_AR_bot       # логин-виджет (требует build!)
```
