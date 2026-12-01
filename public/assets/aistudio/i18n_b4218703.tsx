import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import bundled from "./data/i18n.json";
import type { Keys, Languages } from "./types";

const LANGS = bundled as Languages;
interface Ctx { lang: string; setLang: (l: string) => void; t: (k: Keys) => string; langs: Languages; }
const I18nContext = createContext<Ctx>(null!);

/** Provides translations. Per-key fallback to English; sets <html lang/dir> (RTL for Urdu, Kashmiri, Sindhi). */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState(() => localStorage.getItem("lang") || "en");
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGS[lang]?.rtl ? "rtl" : "ltr";
    localStorage.setItem("lang", lang);
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, langs: LANGS, t: (k) => LANGS[lang]?.t[k] || LANGS.en.t[k] }), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
export const useI18n = () => useContext(I18nContext);
