import { createContext, useContext, useState, useCallback } from "react";
import {
  type Lang, type SUPPORTED_LANGS,
  RTL_LANGS, getTranslations, detectLang, saveLang,
} from "../i18n/translations";

// ─── Context ──────────────────────────────────────────────────────────────────
export interface LocaleContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  isRTL: boolean;
}

export const LocaleContext = createContext<LocaleContextValue | null>(null);

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used inside <LocaleProvider>");
  return ctx;
}

// ─── Provider factory (used in App.tsx) ──────────────────────────────────────
export function createLocaleState() {
  const [lang, setLangState] = useState<Lang>(detectLang);

  const setLang = useCallback((newLang: Lang) => {
    saveLang(newLang);
    setLangState(newLang);
    // Update dir for RTL support
    document.documentElement.dir = RTL_LANGS.has(newLang) ? "rtl" : "ltr";
    document.documentElement.lang = newLang;
  }, []);

  const t = useCallback((key: string, vars?: Record<string, string | number>): string => {
    const parts = key.split(".");
    const dict = getTranslations(lang);
    let result: unknown = dict;
    for (const p of parts) {
      if (result && typeof result === "object") {
        result = (result as Record<string, unknown>)[p];
      } else {
        result = undefined;
        break;
      }
    }
    let str = typeof result === "string" ? result : key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(`{{${k}}}`, String(v));
      }
    }
    return str;
  }, [lang]);

  return {
    lang,
    setLang,
    t,
    isRTL: RTL_LANGS.has(lang),
  };
}
