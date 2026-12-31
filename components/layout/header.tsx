"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Menu, X, Globe, Heart } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language-context";
import { localizedPath } from "@/lib/page-language";

export function Header() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { lang, setLang, t } = useLanguage();

  const navLinks = [
    { href: "/", label: t("home") },
    { href: "/search", label: t("search") },
    { href: "/submit", label: t("reportScam") },
    { href: "/most-reported", label: lang === "ms" ? "Paling Dilaporkan" : "Most Reported" },
    { href: "/how-it-works", label: t("howItWorks") },
    { href: localizedPath("/scams", lang), label: lang === "ms" ? "Jenis Scam" : "Scam Types" },
  ];

  const toggleLanguage = () => setLang(lang === "en" ? "ms" : "en");
  // The button names the language it switches to. Its spoken label starts with
  // the text it shows, so "click EN" works for voice control.
  const otherLanguage = lang === "en" ? "BM" : "EN";
  const switchTitle = lang === "en" ? "Tukar ke Bahasa Melayu" : "Switch to English";
  const switchLabel = `${otherLanguage}: ${switchTitle}`;

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2">
            <Shield className="h-8 w-8 text-primary" />
            <span className="font-bold text-xl">ScamGuards</span>
            <span className="hidden sm:inline lg:hidden 2xl:inline text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
              {t("malaysiaTag")}
            </span>
          </Link>

          {/* Desktop Navigation: below lg the links do not fit on one line */}
          <nav className="hidden lg:flex items-center space-x-4 xl:space-x-5">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "whitespace-nowrap text-sm font-medium transition-colors hover:text-primary",
                  pathname === link.href
                    ? "text-primary"
                    : "text-muted-foreground"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Desktop CTA + Language Toggle */}
          <div className="hidden lg:flex items-center space-x-3">
            {/* Language Toggle */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border hover:bg-muted transition-colors"
              title={switchTitle}
              aria-label={switchLabel}
            >
              <Globe className="h-4 w-4" />
              <span>{otherLanguage}</span>
            </button>
            <Button asChild variant="outline" size="sm" className="hidden xl:inline-flex">
              <Link href="/search">{t("checkNow")}</Link>
            </Button>
            <Link
              href="/donate"
              className="flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-md bg-pink-500/10 text-pink-700 dark:text-pink-400 border border-pink-500/20 hover:bg-pink-500/20 transition-colors"
            >
              <Heart className="h-3.5 w-3.5" />
              <span>{lang === "ms" ? "Sumbang" : "Donate"}</span>
            </Link>
          </div>

          {/* Mobile: Language + Menu Button */}
          <div className="lg:hidden flex items-center gap-2">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border"
              aria-label={switchLabel}
            >
              <Globe className="h-3.5 w-3.5" />
              {otherLanguage}
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={lang === "ms" ? "Buka atau tutup menu" : "Toggle menu"}
            >
              {mobileMenuOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <nav className="lg:hidden py-4 border-t">
            <div className="flex flex-col space-y-4">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "text-sm font-medium transition-colors hover:text-primary",
                    pathname === link.href
                      ? "text-primary"
                      : "text-muted-foreground"
                  )}
                >
                  {link.label}
                </Link>
              ))}
              <Button asChild size="sm" className="w-full">
                <Link href="/search">{t("checkNow")}</Link>
              </Button>
              <Link
                href="/donate"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 text-sm font-medium text-pink-700 dark:text-pink-400 py-2"
              >
                <Heart className="h-4 w-4" />
                {lang === "ms" ? "Sumbang" : "Donate"}
              </Link>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
