"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  DEFAULT_LANGUAGE,
  Language,
  savedLanguage,
  setLanguage as saveLanguage,
  translations,
} from "./i18n";
import { counterpartPath, pageLanguage } from "./page-language";

type LanguageContextType = {
  /** The page's own language if it has one, else the visitor's. */
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: keyof typeof translations.en) => string;
  /** For text used in one place: the version for the language being shown. */
  tr: (en: string, ms: string) => string;
  /** False until the visitor's saved language has been read. */
  ready: boolean;
};

const htmlLang = (lang: Language) => (lang === "ms" ? "ms-MY" : "en-MY");

/**
 * <html lang> describes the page. The server sends one value for every page
 * (one root layout), so it is corrected here. A page that marks itself with
 * data-page-lang wins; the rest follow the language being shown.
 */
function syncDocumentLang(lang: Language): void {
  const page = document.querySelector<HTMLElement>("[data-page-lang]");
  document.documentElement.lang = page?.dataset.pageLang ?? htmlLang(lang);
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

/**
 * Bahasa Melayu unless the visitor chose English with the language button, or
 * arrived on a page written in English (then the rest of the visit stays in
 * English too). The server renders the same default, so a new visitor never
 * sees the page change language.
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const ownLanguage = pageLanguage(pathname);
  const [choice, setChoice] = useState<Language>(DEFAULT_LANGUAGE);
  const [mounted, setMounted] = useState(false);
  const lang = ownLanguage ?? choice;

  useEffect(() => {
    setChoice(savedLanguage() ?? pageLanguage(window.location.pathname) ?? DEFAULT_LANGUAGE);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) syncDocumentLang(lang);
  }, [mounted, lang, pathname]);

  const setLang = (newLang: Language) => {
    setChoice(newLang);
    saveLanguage(newLang);
    // This page is written in the other language: open its counterpart
    if (pathname && ownLanguage && ownLanguage !== newLang) router.push(counterpartPath(pathname, newLang));
  };

  const t = (key: keyof typeof translations.en): string => {
    return translations[lang][key] || translations.en[key] || key;
  };

  const tr = (en: string, ms: string) => (lang === "ms" ? ms : en);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, tr, ready: mounted }}>
      <div className="min-h-screen flex flex-col" lang={htmlLang(lang)}>
        {children}
      </div>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
