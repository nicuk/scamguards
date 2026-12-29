import Link from "next/link";
import { Shield, Facebook, Heart } from "lucide-react";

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
              Community-powered scam detection for Malaysia. Together, we can
              help protect each other from fraud.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h2 className="font-semibold mb-4">Quick Links</h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/search"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Search
                </Link>
              </li>
              <li>
                <Link
                  href="/submit"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Report a Scam
                </Link>
              </li>
              <li>
                <Link
                  href="/most-reported"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Most Reported
                </Link>
              </li>
              <li>
                <Link
                  href="/check"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Reported Numbers / <span lang="ms-MY">Nombor Dilaporkan</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/semak-akaun-bank-scammer"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  <span lang="ms-MY">Semak Akaun Bank</span> / Check a Bank Account
                </Link>
              </li>
              <li>
                <Link
                  href="/how-it-works"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  href="/scams"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Scam Types
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Blog & Guides
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h2 className="font-semibold mb-4">About</h2>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  href="/about"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  About ScamGuards
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Contact
                </Link>
              </li>
              <li>
                <Link
                  href="/disclaimer"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Disclaimer
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/dispute"
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Dispute a Report
                </Link>
              </li>
            </ul>
          </div>

          {/* Community */}
          <div>
            <h2 className="font-semibold mb-4">Community</h2>
            <ul className="space-y-3 text-sm">
              <li className="text-muted-foreground">
                Help protect Malaysians from scams by reporting suspicious
                activity.
              </li>
              <li>
                <a
                  href="https://www.facebook.com/profile.php?id=61587108193943"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
                >
                  <Facebook className="h-4 w-4" />
                  <span>Follow us on Facebook</span>
                </a>
              </li>
              <li>
                <Link
                  href="/donate"
                  className="inline-flex items-center gap-2 text-pink-600 dark:text-pink-400 hover:text-pink-500 transition-colors font-medium"
                >
                  <Heart className="h-4 w-4" />
                  <span>Support ScamGuards</span>
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t mt-8 pt-8 flex flex-col md:flex-row justify-between items-center">
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} ScamGuards Malaysia. All rights
            reserved.
          </p>
          <p className="text-xs text-muted-foreground mt-2 md:mt-0 max-w-md text-right">
            Reports are sent in by users or copied from public lists and published warnings, and are not checked one by one. Also check{" "}
            <a href="https://semakmule.rmp.gov.my/" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">PDRM SemakMule</a>
            {" "}or{" "}
            <a href="https://www.bnm.gov.my/financial-consumer-alert-list" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">BNM Consumer Alert</a>.
          </p>
        </div>
      </div>
    </footer>
  );
}
