// ─── Lightweight i18n — zero dependencies ────────────────────────────────────
// Supports: RU, EN, PL, DE, ZH, AR, FR, ES
// Usage: const { t, lang, setLang } = useLocale();
//        t("nav.home") → "Главная"

export const SUPPORTED_LANGS = ["ru", "en", "pl", "de", "zh", "ar", "fr", "es"] as const;
export type Lang = (typeof SUPPORTED_LANGS)[number];

export const LANG_LABELS: Record<Lang, string> = {
  ru: "Русский",
  en: "English",
  pl: "Polski",
  de: "Deutsch",
  zh: "中文",
  ar: "العربية",
  fr: "Français",
  es: "Español",
};

export const LANG_FLAGS: Record<Lang, string> = {
  ru: "🇷🇺", en: "🇬🇧", pl: "🇵🇱", de: "🇩🇪",
  zh: "🇨🇳", ar: "🇸🇦", fr: "🇫🇷", es: "🇪🇸",
};

// RTL languages
export const RTL_LANGS = new Set<Lang>(["ar"]);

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
  },
  home: {
    hero_title: "Примерь дверь до покупки",
    hero_sub: "AR-визуализация прямо в вашем интерьере. Без приложения.",
    cta_catalog: "Открыть каталог",
    cta_ar: "Попробовать AR",
    features_title: "Почему ARdesign?",
    f1_title: "Без приложения",
    f1_desc: "Работает в браузере на любом смартфоне",
    f2_title: "Реальный масштаб",
    f2_desc: "Дверь в точных размерах прямо у вашего проёма",
    f3_title: "Быстро",
    f3_desc: "3D-модель загружается за секунды",
  },
  catalog: {
    title: "Каталог дверей",
    search: "Поиск...",
    filter_all: "Все",
    filter_entrance: "Входные",
    filter_interior: "Межкомнатные",
    no_results: "Ничего не найдено",
    view_ar: "Примерить AR",
    price: "Цена",
    from: "от",
  },
  product: {
    ar_view: "Примерить в AR",
    reviews: "Отзывы",
    no_reviews: "Нет отзывов",
    add_review: "Оставить отзыв",
    rating: "Оценка",
    submit_review: "Отправить",
    dimensions: "Размеры",
    manufacturer: "Производитель",
  },
  auth: {
    login: "Войти",
    register: "Зарегистрироваться",
    logout: "Выйти",
    email: "Email",
    password: "Пароль",
    forgot: "Забыли пароль?",
    no_account: "Нет аккаунта?",
    have_account: "Уже есть аккаунт?",
    consent: "Я принимаю условия оферты и политику конфиденциальности",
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
    privacy: "Политика конфиденциальности",
    terms: "Оферта",
    contact: "Контакты",
    rights: "Все права защищены",
  },
};

const en: DeepPartial<Translations> = {
  nav: { home: "Home", catalog: "Catalog", dashboard: "Dashboard", settings: "Settings", billing: "Billing" },
  home: {
    hero_title: "Try the door before you buy",
    hero_sub: "AR visualization right in your interior. No app needed.",
    cta_catalog: "Open catalog",
    cta_ar: "Try AR",
    features_title: "Why ARdesign?",
    f1_title: "No app needed",
    f1_desc: "Works in any smartphone browser",
    f2_title: "True scale",
    f2_desc: "Door in exact dimensions at your doorway",
    f3_title: "Fast",
    f3_desc: "3D model loads in seconds",
  },
  catalog: {
    title: "Door catalog",
    search: "Search...",
    filter_all: "All",
    filter_entrance: "Entrance",
    filter_interior: "Interior",
    no_results: "Nothing found",
    view_ar: "Try in AR",
    price: "Price",
    from: "from",
  },
  product: {
    ar_view: "Try in AR",
    reviews: "Reviews",
    no_reviews: "No reviews yet",
    add_review: "Leave a review",
    rating: "Rating",
    submit_review: "Submit",
    dimensions: "Dimensions",
    manufacturer: "Manufacturer",
  },
  auth: {
    login: "Sign in",
    register: "Create account",
    logout: "Sign out",
    email: "Email",
    password: "Password",
    forgot: "Forgot password?",
    no_account: "Don't have an account?",
    have_account: "Already have an account?",
    consent: "I accept the terms of service and privacy policy",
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
    terms: "Terms of Service",
    contact: "Contact",
    rights: "All rights reserved",
  },
};

const pl: DeepPartial<Translations> = {
  nav: { home: "Strona główna", catalog: "Katalog", dashboard: "Panel", settings: "Ustawienia", billing: "Abonament" },
  home: {
    hero_title: "Wypróbuj drzwi przed zakupem",
    hero_sub: "Wizualizacja AR w Twoim wnętrzu. Bez aplikacji.",
    cta_catalog: "Otwórz katalog",
    cta_ar: "Wypróbuj AR",
  },
  catalog: { title: "Katalog drzwi", search: "Szukaj...", filter_all: "Wszystkie", filter_entrance: "Wejściowe", filter_interior: "Wewnętrzne", no_results: "Nic nie znaleziono", view_ar: "Wypróbuj AR" },
  auth: { login: "Zaloguj się", register: "Utwórz konto", logout: "Wyloguj", email: "Email", password: "Hasło", consent: "Akceptuję regulamin i politykę prywatności" },
  settings: { title: "Ustawienia", language: "Język", theme_light: "Jasny", theme_dark: "Ciemny", theme_system: "Systemowy", delete_account: "Usuń konto", cancel: "Anuluj", download_data: "Pobierz moje dane" },
  errors: { not_found: "Strona nie znaleziona", go_home: "Strona główna" },
  footer: { privacy: "Polityka prywatności", terms: "Regulamin", contact: "Kontakt", rights: "Wszelkie prawa zastrzeżone" },
};

const de: DeepPartial<Translations> = {
  nav: { home: "Startseite", catalog: "Katalog", dashboard: "Dashboard", settings: "Einstellungen", billing: "Tarif" },
  home: {
    hero_title: "Türe vor dem Kauf ausprobieren",
    hero_sub: "AR-Visualisierung in Ihrem Interieur. Keine App nötig.",
    cta_catalog: "Katalog öffnen",
    cta_ar: "AR ausprobieren",
  },
  catalog: { title: "Türenkatalog", search: "Suchen...", filter_all: "Alle", filter_entrance: "Eingangstüren", filter_interior: "Innentüren", no_results: "Nichts gefunden", view_ar: "AR ansehen" },
  auth: { login: "Anmelden", register: "Registrieren", logout: "Abmelden", email: "E-Mail", password: "Passwort", consent: "Ich akzeptiere die AGB und Datenschutzerklärung" },
  settings: { title: "Einstellungen", language: "Sprache", theme_light: "Hell", theme_dark: "Dunkel", theme_system: "System", delete_account: "Konto löschen", cancel: "Abbrechen", download_data: "Meine Daten herunterladen" },
  errors: { not_found: "Seite nicht gefunden", go_home: "Zur Startseite" },
  footer: { privacy: "Datenschutzerklärung", terms: "AGB", contact: "Kontakt", rights: "Alle Rechte vorbehalten" },
};

const zh: DeepPartial<Translations> = {
  nav: { home: "首页", catalog: "目录", dashboard: "仪表板", settings: "设置", billing: "套餐" },
  home: {
    hero_title: "购买前试门",
    hero_sub: "直接在您的室内AR可视化。无需安装应用。",
    cta_catalog: "打开目录",
    cta_ar: "试用AR",
  },
  catalog: { title: "门目录", search: "搜索...", filter_all: "全部", filter_entrance: "入户门", filter_interior: "室内门", no_results: "未找到结果", view_ar: "AR试用" },
  auth: { login: "登录", register: "注册", logout: "退出", email: "邮箱", password: "密码", consent: "我接受服务条款和隐私政策" },
  settings: { title: "设置", language: "语言", theme_light: "亮色", theme_dark: "深色", theme_system: "系统", delete_account: "删除账户", cancel: "取消", download_data: "下载我的数据" },
  errors: { not_found: "页面未找到", go_home: "返回首页" },
  footer: { privacy: "隐私政策", terms: "服务条款", contact: "联系我们", rights: "版权所有" },
};

const ar: DeepPartial<Translations> = {
  nav: { home: "الرئيسية", catalog: "الكتالوج", dashboard: "لوحة التحكم", settings: "الإعدادات", billing: "الاشتراك" },
  home: {
    hero_title: "جرّب الباب قبل الشراء",
    hero_sub: "تصور الواقع المعزز في غرفتك. بدون تطبيق.",
    cta_catalog: "فتح الكتالوج",
    cta_ar: "تجربة AR",
  },
  catalog: { title: "كتالوج الأبواب", search: "بحث...", filter_all: "الكل", filter_entrance: "أبواب خارجية", filter_interior: "أبواب داخلية", no_results: "لا توجد نتائج", view_ar: "عرض AR" },
  auth: { login: "تسجيل الدخول", register: "إنشاء حساب", logout: "تسجيل الخروج", email: "البريد الإلكتروني", password: "كلمة المرور", consent: "أوافق على الشروط وسياسة الخصوصية" },
  settings: { title: "الإعدادات", language: "اللغة", theme_light: "فاتح", theme_dark: "داكن", theme_system: "النظام", delete_account: "حذف الحساب", cancel: "إلغاء", download_data: "تنزيل بياناتي" },
  errors: { not_found: "الصفحة غير موجودة", go_home: "الصفحة الرئيسية" },
  footer: { privacy: "سياسة الخصوصية", terms: "شروط الخدمة", contact: "اتصل بنا", rights: "جميع الحقوق محفوظة" },
};

const fr: DeepPartial<Translations> = {
  nav: { home: "Accueil", catalog: "Catalogue", dashboard: "Tableau de bord", settings: "Paramètres", billing: "Abonnement" },
  home: {
    hero_title: "Essayez la porte avant d'acheter",
    hero_sub: "Visualisation AR dans votre intérieur. Sans application.",
    cta_catalog: "Ouvrir le catalogue",
    cta_ar: "Essayer l'AR",
  },
  catalog: { title: "Catalogue de portes", search: "Rechercher...", filter_all: "Tout", filter_entrance: "Portes d'entrée", filter_interior: "Portes intérieures", no_results: "Aucun résultat", view_ar: "Voir en AR" },
  auth: { login: "Se connecter", register: "Créer un compte", logout: "Se déconnecter", email: "E-mail", password: "Mot de passe", consent: "J'accepte les CGU et la politique de confidentialité" },
  settings: { title: "Paramètres", language: "Langue", theme_light: "Clair", theme_dark: "Sombre", theme_system: "Système", delete_account: "Supprimer le compte", cancel: "Annuler", download_data: "Télécharger mes données" },
  errors: { not_found: "Page introuvable", go_home: "Accueil" },
  footer: { privacy: "Politique de confidentialité", terms: "CGU", contact: "Contact", rights: "Tous droits réservés" },
};

const es: DeepPartial<Translations> = {
  nav: { home: "Inicio", catalog: "Catálogo", dashboard: "Panel", settings: "Ajustes", billing: "Suscripción" },
  home: {
    hero_title: "Prueba la puerta antes de comprar",
    hero_sub: "Visualización AR en tu interior. Sin aplicación.",
    cta_catalog: "Abrir catálogo",
    cta_ar: "Probar AR",
  },
  catalog: { title: "Catálogo de puertas", search: "Buscar...", filter_all: "Todo", filter_entrance: "Puertas de entrada", filter_interior: "Puertas interiores", no_results: "Sin resultados", view_ar: "Ver en AR" },
  auth: { login: "Iniciar sesión", register: "Crear cuenta", logout: "Cerrar sesión", email: "Correo", password: "Contraseña", consent: "Acepto los términos y la política de privacidad" },
  settings: { title: "Ajustes", language: "Idioma", theme_light: "Claro", theme_dark: "Oscuro", theme_system: "Sistema", delete_account: "Eliminar cuenta", cancel: "Cancelar", download_data: "Descargar mis datos" },
  errors: { not_found: "Página no encontrada", go_home: "Inicio" },
  footer: { privacy: "Política de privacidad", terms: "Términos de servicio", contact: "Contacto", rights: "Todos los derechos reservados" },
};

// ─── Merged translation table ─────────────────────────────────────────────────
export const translations: Record<Lang, DeepPartial<Translations>> = {
  ru, en, pl, de, zh, ar, fr, es,
};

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
  // 1. localStorage preference
  const stored = localStorage.getItem("lang") as Lang | null;
  if (stored && SUPPORTED_LANGS.includes(stored)) return stored;

  // 2. Browser language
  const nav = navigator.language?.slice(0, 2).toLowerCase() as Lang;
  if (nav && SUPPORTED_LANGS.includes(nav)) return nav;

  // 3. Default to Russian (primary market)
  return "ru";
}

export function saveLang(lang: Lang) {
  localStorage.setItem("lang", lang);
}
