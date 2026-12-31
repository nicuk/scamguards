import Link from "next/link";
import { Shield, Facebook, Heart } from "lucide-react";
import { LocaleLink } from "@/components/i18n/locale-link";
import { T } from "@/components/i18n/t";

export function Footer() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="space-y-4">
            <Link href="/" className="flex items-center space-x-2">
              <Shield className="h-6 w-6 text-primary" />
              <span className="font-bold text-lg">ScamGuards</span>
            </Link>
            <p className="text-sm text-muted-foreground">
              <T
                en="Community-powered scam detection for Malaysia. Together, we can help protect each other from fraud."
                ms="Semakan scam oleh komuniti untuk Malaysia. Bersama-sama, kita boleh melindungi satu sama lain daripada penipuan."
              />
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h2 className="font-semibold mb-4"><T en="Quick Links" ms="Pautan Pantas" /></h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/search"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Search" ms="Semak" />
                </Link>
              </li>
              <li>
                <Link
                  href="/submit"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Report a Scam" ms="Lapor Scam" />
                </Link>
              </li>
              <li>
                <Link
                  href="/most-reported"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Most Reported" ms="Paling Dilaporkan" />
                </Link>
              </li>
              <li>
                <Link
                  href="/check"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Reported Numbers" ms="Nombor Dilaporkan" />
                </Link>
              </li>
              <li>
                <Link
                  href="/semak-akaun-bank-scammer"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Check a Bank Account" ms="Semak Akaun Bank" />
                </Link>
              </li>
              <li>
                <Link
                  href="/how-it-works"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="How It Works" ms="Cara Ia Berfungsi" />
                </Link>
              </li>
              <li>
                <LocaleLink
                  href="/scams"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Scam Types" ms="Jenis Scam" />
                </LocaleLink>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Blog & Guides" ms="Blog & Panduan" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h2 className="font-semibold mb-4"><T en="About" ms="Maklumat" /></h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="About ScamGuards" ms="Tentang ScamGuards" />
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Contact" ms="Hubungi Kami" />
                </Link>
              </li>
              <li>
                <Link
                  href="/disclaimer"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Disclaimer" ms="Penafian" />
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Privacy Policy" ms="Dasar Privasi" />
                </Link>
              </li>
              <li>
                <Link
                  href="/dispute"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <T en="Dispute a Report" ms="Pertikaikan Laporan" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Community */}
          <div>
            <h2 className="font-semibold mb-4"><T en="Community" ms="Komuniti" /></h2>
            <ul className="space-y-3 text-sm">
              <li className="text-muted-foreground">
                <T
                  en="Help protect Malaysians from scams by reporting suspicious activity."
                  ms="Bantu lindungi rakyat Malaysia daripada scam dengan melaporkan aktiviti yang mencurigakan."
                />
              </li>
              <li>
                <a
                  href="https://www.facebook.com/profile.php?id=61587108193943"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
                >
                  <Facebook className="h-4 w-4" />
                  <span><T en="Follow us on Facebook" ms="Ikuti kami di Facebook" /></span>
                </a>
              </li>
              <li>
                <Link
                  href="/donate"
                  className="inline-flex items-center gap-2 text-pink-600 dark:text-pink-400 hover:text-pink-500 transition-colors font-medium"
                >
                  <Heart className="h-4 w-4" />
                  <span><T en="Support ScamGuards" ms="Sokong ScamGuards" /></span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t mt-8 pt-8 flex flex-col md:flex-row justify-between items-center">
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} ScamGuards Malaysia.{" "}
            <T en="All rights reserved." ms="Hak cipta terpelihara." />
          </p>
          <p className="text-xs text-muted-foreground mt-2 md:mt-0 max-w-md text-right">
            <T
              en="Reports are sent in by users or copied from public lists and published warnings, and are not checked one by one. Also check"
              ms="Laporan dihantar oleh pengguna atau disalin daripada senarai awam dan amaran yang diterbitkan, dan tidak disemak satu per satu. Semak juga"
            />{" "}
            <a href="https://semakmule.rmp.gov.my/" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">PDRM SemakMule</a>
            {" "}<T en="or" ms="atau" />{" "}
            <a href="https://www.bnm.gov.my/financial-consumer-alert-list" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary"><T en="BNM Consumer Alert" ms="Senarai Amaran BNM" /></a>.
          </p>
        </div>
      </div>
    </footer>
  );
}
