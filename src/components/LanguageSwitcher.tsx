import { useLocale } from "../hooks/useLocale";
import { SUPPORTED_LANGS, LANG_LABELS, LANG_FLAGS, type Lang } from "../i18n/translations";

// Simple 2-button toggle — no dropdown needed for just RU/EN
export function LanguageSwitcher() {
  const { lang, setLang } = useLocale();

  return (
    <div className="lang-switcher-row" role="group" aria-label="Language">
      {SUPPORTED_LANGS.map((l: Lang) => (
        <button
          key={l}
          className={`lang-tab ${l === lang ? "active" : ""}`}
          onClick={() => setLang(l)}
          aria-pressed={l === lang}
        >
          <span>{LANG_FLAGS[l]}</span>
          <span>{LANG_LABELS[l]}</span>
          {l === lang && (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
              strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 4 }}>
              <path d="M20 6L9 17l-5-5" />
            </svg>
          )}
        </button>
      ))}
    </div>
  );
}
