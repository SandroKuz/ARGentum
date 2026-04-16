// ─── Lightweight i18n — zero dependencies ────────────────────────────────────
// Supports: RU (primary), EN (international)
// Usage: const { t, lang, setLang } = useLocale();
//        t("nav.home") → "Главная"

export const SUPPORTED_LANGS = ["ru", "en"] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

export const LANG_LABELS: Record<Lang, string> = {
  ru: "Русский",
  en: "English",
};

export const LANG_FLAGS: Record<Lang, string> = {
  ru: "🇷🇺",
  en: "🇬🇧",
};

// ─── Translation map ──────────────────────────────────────────────────────────
type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
type Translations = typeof ru;

const ru = {
  nav: {
    home: "Главная",
    catalog: "Каталог",
    dashboard: "Дашборд",
    settings: "Настройки",
    billing: "Тариф",
    login: "Войти",
    logout: "Выйти",
    start_free: "Начать бесплатно",
  },
  home: {
    hero_title: "Примерь дверь до покупки",
    hero_sub: "AR-визуализация прямо в вашем интерьере. Без приложения.",
    cta_try: "Примерить бесплатно",
    cta_how: "Как это работает ↓",
    hint_no_reg: "✓ Без регистрации · 3 примерки бесплатно",
    how_title: "Три шага до AR примерки",
    how_sub: "От открытия сайта до результата — меньше 15 секунд",
    how_cta: "Попробовать сейчас — бесплатно",
    catalog_title: "Каталог",
    catalog_sub: "Примерьте любой предмет в своём интерьере",
    reviews_title: "Что говорят покупатели",
    pipeline_title: "Как работает AI-генерация",
    pipeline_sub: "Загрузите фото двери — получите 3D модель за 2 минуты",
    seller_eyebrow: "Для продавцов дверей",
    seller_title: "Дайте клиентам примерить ваши двери дома",
    seller_desc: "Загрузите фото — AI создаст 3D. Покупатели сразу примерят в своей комнате. 64% меньше возвратов. Современный имидж. Больше продаж.",
    seller_cta: "Подключить свой магазин",
    seller_link: "Условия для продавцов →",
    live_just_viewed: "Только что смотрели в AR",
    live_min_ago: "мин назад",
    pain_eyebrow: "Узнаёшь себя?",
    pain_title: "Покупка двери — это стресс",
    pain_sub: "ARdesign решает все три главных страха",
  },
  catalog: {
    title: "Каталог дверей",
    search: "Поиск по названию или производителю...",
    all_manufacturers: "Все производители",
    sort_popular: "Популярные",
    sort_cheaper: "Дешевле",
    sort_pricier: "Дороже",
    clear: "Очистить",
    compare: "Сравнить",
    choose_more: "Выберите ещё {{n}}",
    hit: "Хит",
    new: "Новинка",
    not_found: "Ничего не найдено по запросу «{{q}}»",
    reset_search: "Сбросить поиск",
    no_models: "Нет моделей по выбранному фильтру",
    compare_title: "Сравнение",
    compare_close: "Закрыть",
    manufacturer: "Производитель",
    width_mm: "Ширина, мм",
    height_mm: "Высота, мм",
    price: "Цена",
    add_compare: "Добавить в сравнение",
    remove_compare: "Убрать из сравнения",
    door_slot: "+ Дверь {{n}}",
    back: "Назад",
    wishlist: "Избранное",
    try_ar: "Примерить в AR",
    entrance: "Входные двери",
    interior: "Межкомнатные двери",
    furniture: "Мебель",
    lighting: "Освещение",
  },
  product: {
    ar_view: "Поставить в комнату",
    ar_reset: "Переместить",
    ar_scan_wall: "Медленно ведите к стене",
    ar_scan_floor: "Медленно ведите к полу",
    ar_scan_sub: "Найдите поверхность — нажмите для установки",
    depth_badge: "Depth AR",
    recommended: "Рекомендовано магазином",
    ar_free: "AR бесплатно",
    reviews: "Отзывы",
    no_reviews: "Нет отзывов",
    add_review: "Оставить отзыв",
    rating: "Оценка",
    submit_review: "Отправить",
    dimensions: "Размеры",
    manufacturer: "Производитель",
  },
  auth: {
    login_title: "Добро пожаловать",
    login_sub: "Войдите в свой аккаунт",
    register_title: "Создать аккаунт",
    register_sub: "Начните работу с ARdesign бесплатно",
    login_btn: "Войти",
    register_btn: "Создать аккаунт",
    email: "Email",
    password: "Пароль",
    password_hint: "Минимум 6 символов",
    role_label: "Вы",
    role_buyer: "🏠 Покупатель",
    role_seller: "🏪 Продавец",
    consent: "Принимаю",
    consent_oferta: "публичную оферту",
    consent_and: "и",
    consent_privacy: "политику конфиденциальности",
    consent_error: "Необходимо принять условия использования и политику конфиденциальности",
    have_account: "Уже есть аккаунт?",
    no_account: "Нет аккаунта?",
    sign_in: "Войти",
    create_free: "Создать бесплатно",
    error_generic: "Ошибка",
    meta_register: "Регистрация — ARdesign",
    meta_login: "Вход — ARdesign",
    meta_desc: "Войдите или зарегистрируйтесь в ARdesign",
  },
  settings: {
    title: "Настройки",
    account: "Аккаунт",
    appearance: "Внешний вид",
    notifications: "Уведомления",
    language: "Язык",
    theme: "Тема оформления",
    theme_light: "Светлая",
    theme_dark: "Тёмная",
    theme_system: "Системная",
    change_password: "Сменить пароль",
    plan: "Тариф",
    change_plan: "Изменить",
    api_key: "API ключ",
    show: "Показать",
    hide: "Скрыть",
    copy: "Копировать",
    copied: "✓ Скопировано",
    logout: "Выйти из аккаунта",
    delete_account: "Удалить аккаунт",
    delete_warning: "Все данные будут удалены навсегда",
    delete_confirm: "Удалить аккаунт навсегда?",
    delete_desc: "Ваши данные, история просмотров и настройки будут удалены. Это действие нельзя отменить.",
    delete_yes: "Да, удалить",
    cancel: "Отмена",
    download_data: "Скачать мои данные",
    downloading: "Загрузка...",
  },
  quota: {
    free_used: "Использовано {{used}} из {{limit}} бесплатных AR-просмотров",
    upgrade: "Получить безлимит",
    pro_badge: "Pro",
  },
  billing: {
    title: "Выберите тариф",
    free_title: "Free",
    free_desc: "3 AR-просмотра",
    pro_title: "Pro",
    pro_desc: "Безлимитный AR",
    pro_price: "20 BYN/мес",
    current: "Текущий тариф",
    upgrade: "Перейти на Pro",
  },
  cookie: {
    message: "Мы используем cookies для работы сервиса.",
    accept: "Принять",
    decline: "Отклонить",
  },
  errors: {
    not_found: "Страница не найдена",
    go_home: "На главную",
    quota_exceeded: "Квота AR-просмотров исчерпана",
    upgrade_to_pro: "Перейти на Pro",
  },
  footer: {
    privacy: "Конфиденциальность",
    terms: "Оферта",
    sellers: "Продавцам",
    login: "Войти",
    tagline: "WebAR для дверей · Беларусь · СНГ",
    rights: "Все права защищены",
    payments: "Платежи обрабатываются через BePaid (WebPay). Оплата также через ЕРИП.",
  },
};

const en: DeepPartial<Translations> = {
  nav: {
    home: "Home",
    catalog: "Catalog",
    dashboard: "Dashboard",
    settings: "Settings",
    billing: "Billing",
    login: "Sign in",
    logout: "Sign out",
    start_free: "Start free",
  },
  home: {
    hero_title: "Try the door before you buy",
    hero_sub: "AR visualization right in your interior. No app needed.",
    cta_try: "Try for free",
    cta_how: "How it works ↓",
    hint_no_reg: "✓ No sign-up · 3 free AR views",
    how_title: "Three steps to AR try-on",
    how_sub: "From opening the site to result — under 15 seconds",
    how_cta: "Try now — free",
    catalog_title: "Catalog",
    catalog_sub: "Try any item in your interior",
    reviews_title: "What customers say",
    pipeline_title: "How AI generation works",
    pipeline_sub: "Upload a door photo — get a 3D model in 2 minutes",
    seller_eyebrow: "For door sellers",
    seller_title: "Let customers try your doors at home",
    seller_desc: "Upload a photo — AI creates 3D. Buyers try it in their room. 64% fewer returns. Modern brand. More sales.",
    seller_cta: "Connect your store",
    seller_link: "Seller terms →",
    live_just_viewed: "Just viewed in AR",
    live_min_ago: "min ago",
    pain_eyebrow: "Sound familiar?",
    pain_title: "Buying a door is stressful",
    pain_sub: "ARdesign solves all three major fears",
  },
  catalog: {
    title: "Door catalog",
    search: "Search by name or manufacturer...",
    all_manufacturers: "All manufacturers",
    sort_popular: "Popular",
    sort_cheaper: "Cheaper",
    sort_pricier: "Pricier",
    clear: "Clear",
    compare: "Compare",
    choose_more: "Choose {{n}} more",
    hit: "Hot",
    new: "New",
    not_found: "Nothing found for «{{q}}»",
    reset_search: "Clear search",
    no_models: "No models for the selected filter",
    compare_title: "Comparison",
    compare_close: "Close",
    manufacturer: "Manufacturer",
    width_mm: "Width, mm",
    height_mm: "Height, mm",
    price: "Price",
    add_compare: "Add to comparison",
    remove_compare: "Remove from comparison",
    door_slot: "+ Door {{n}}",
    back: "Back",
    wishlist: "Wishlist",
    try_ar: "Try in AR",
    entrance: "Entrance doors",
    interior: "Interior doors",
    furniture: "Furniture",
    lighting: "Lighting",
  },
  product: {
    ar_view: "Place in room",
    ar_reset: "Move",
    ar_scan_wall: "Slowly point at the wall",
    ar_scan_floor: "Slowly point at the floor",
    ar_scan_sub: "Find a surface — tap to place",
    depth_badge: "Depth AR",
    recommended: "Recommended by store",
    ar_free: "AR free",
    reviews: "Reviews",
    no_reviews: "No reviews yet",
    add_review: "Leave a review",
    rating: "Rating",
    submit_review: "Submit",
    dimensions: "Dimensions",
    manufacturer: "Manufacturer",
  },
  auth: {
    login_title: "Welcome back",
    login_sub: "Sign in to your account",
    register_title: "Create account",
    register_sub: "Start with ARdesign for free",
    login_btn: "Sign in",
    register_btn: "Create account",
    email: "Email",
    password: "Password",
    password_hint: "Minimum 6 characters",
    role_label: "You are",
    role_buyer: "🏠 Buyer",
    role_seller: "🏪 Seller",
    consent: "I accept the",
    consent_oferta: "terms of service",
    consent_and: "and",
    consent_privacy: "privacy policy",
    consent_error: "Please accept the terms of service and privacy policy",
    have_account: "Already have an account?",
    no_account: "Don't have an account?",
    sign_in: "Sign in",
    create_free: "Create for free",
    error_generic: "Error",
    meta_register: "Register — ARdesign",
    meta_login: "Sign in — ARdesign",
    meta_desc: "Sign in or register at ARdesign",
  },
  settings: {
    title: "Settings",
    account: "Account",
    appearance: "Appearance",
    notifications: "Notifications",
    language: "Language",
    theme: "Color theme",
    theme_light: "Light",
    theme_dark: "Dark",
    theme_system: "System",
    change_password: "Change password",
    plan: "Plan",
    change_plan: "Change",
    api_key: "API key",
    show: "Show",
    hide: "Hide",
    copy: "Copy",
    copied: "✓ Copied",
    logout: "Sign out",
    delete_account: "Delete account",
    delete_warning: "All data will be deleted permanently",
    delete_confirm: "Delete account permanently?",
    delete_desc: "Your data, view history, and settings will be deleted. This action cannot be undone.",
    delete_yes: "Yes, delete",
    cancel: "Cancel",
    download_data: "Download my data",
    downloading: "Downloading...",
  },
  quota: {
    free_used: "Used {{used}} of {{limit}} free AR views",
    upgrade: "Get unlimited",
    pro_badge: "Pro",
  },
  billing: {
    title: "Choose your plan",
    free_title: "Free",
    free_desc: "3 AR views",
    pro_title: "Pro",
    pro_desc: "Unlimited AR",
    pro_price: "20 BYN/mo",
    current: "Current plan",
    upgrade: "Upgrade to Pro",
  },
  cookie: {
    message: "We use cookies to operate the service.",
    accept: "Accept",
    decline: "Decline",
  },
  errors: {
    not_found: "Page not found",
    go_home: "Go home",
    quota_exceeded: "AR view quota exceeded",
    upgrade_to_pro: "Upgrade to Pro",
  },
  footer: {
    privacy: "Privacy Policy",
    terms: "Terms",
    sellers: "Sellers",
    login: "Sign in",
    tagline: "WebAR for doors · Belarus · CIS",
    rights: "All rights reserved",
    payments: "Payments processed via BePaid (WebPay). Also available via ERIP.",
  },
};

// ─── Merged translation table ─────────────────────────────────────────────────
export const translations: Record<Lang, DeepPartial<Translations>> = { ru, en };

// ─── Helper: deeply merge fallback (ru) with partial lang ────────────────────
function merge<T extends object>(base: T, over: DeepPartial<T>): T {
  const result = { ...base } as T;
  for (const k in over) {
    const key = k as keyof T;
    const ov = over[key];
    if (ov && typeof ov === "object" && !Array.isArray(ov)) {
      result[key] = merge(base[key] as object, ov as DeepPartial<object>) as T[keyof T];
    } else if (ov !== undefined) {
      result[key] = ov as T[keyof T];
    }
  }
  return result;
}

// Get full translation for a language, falling back to Russian for missing keys
export function getTranslations(lang: Lang): Translations {
  if (lang === "ru") return ru;
  return merge(ru, translations[lang] as DeepPartial<Translations>);
}

// ─── Language detection ───────────────────────────────────────────────────────
export function detectLang(): Lang {
  const stored = localStorage.getItem("lang") as Lang | null;
  if (stored && SUPPORTED_LANGS.includes(stored)) return stored;
  const nav = navigator.language?.slice(0, 2).toLowerCase() as Lang;
  if (nav && SUPPORTED_LANGS.includes(nav)) return nav;
  return "ru";
}

export function saveLang(lang: Lang) {
  localStorage.setItem("lang", lang);
}
