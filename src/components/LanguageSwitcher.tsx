import { useState } from "react";
import { useLocale } from "../hooks/useLocale";
import { SUPPORTED_LANGS, LANG_LABELS, LANG_FLAGS, type Lang } from "../i18n/translations";

export function LanguageSwitcher() {
  const { lang, setLang } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button
        className="lang-switcher-btn"
        onClick={() => setOpen(v => !v)}
        aria-label="Change language"
        aria-expanded={open}
      >
        <span>{LANG_FLAGS[lang]}</span>
        <span className="lang-code">{lang.toUpperCase()}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
          strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <>
          {/* backdrop */}
          <div
            style={{ position: "fixed", inset: 0, zIndex: 99 }}
            onClick={() => setOpen(false)}
          />
          <div className="lang-dropdown" role="listbox" aria-label="Select language">
            {SUPPORTED_LANGS.map((l: Lang) => (
              <button
                key={l}
                role="option"
                aria-selected={l === lang}
                className={`lang-option ${l === lang ? "active" : ""}`}
                onClick={() => { setLang(l); setOpen(false); }}
              >
                <span>{LANG_FLAGS[l]}</span>
                <span>{LANG_LABELS[l]}</span>
                {l === lang && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: "auto" }}>
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
