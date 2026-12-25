"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Language, detectLanguage, setLanguage as saveLanguage, translations } from "./i18n";

type LanguageContextType = {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: keyof typeof translations.en) => string;
};

/**
 * <html lang> describes the page. The server sends "en" for every page (one
 * root layout), and this used to replace it with the visitor's menu language,
 * so Malay guides were labelled English. A page written in one language marks
 * itself with data-page-lang; the rest follow the menu language.
 */
function syncDocumentLang(menuLang: Language): void {
  const page = document.querySelector<HTMLElement>("[data-page-lang]");
  document.documentElement.lang = page?.dataset.pageLang ?? (menuLang === "ms" ? "ms-MY" : "en-MY");
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>("en");
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const detectedLang = detectLanguage();
    setLangState(detectedLang);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted) syncDocumentLang(lang);
  }, [mounted, lang, pathname]);

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    saveLanguage(newLang);
  };

  const t = (key: keyof typeof translations.en): string => {
    return translations[lang][key] || translations.en[key] || key;
  };

  // Prevent hydration mismatch
  if (!mounted) {
    return (
      <LanguageContext.Provider value={{ lang: "en", setLang, t: (key) => translations.en[key] || key }}>
        {children}
      </LanguageContext.Provider>
    );
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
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
