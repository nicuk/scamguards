import Link from "next/link";
import { T } from "@/components/i18n/t";
import { CheckCircle, Users, ExternalLink, ShieldCheck } from "lucide-react";

// Places to check as well. They are NOT where our reports come from: only name
// a list as a source if lib/report-origin.ts does (scam-claims.test.ts).
const ALSO_CHECK = [
  { name: "PDRM Semak Mule", url: "https://semakmule.rmp.gov.my/", tag: "Police: phone, bank account, company", tagMs: "Polis: telefon, akaun bank, syarikat" },
  { name: "BNM Consumer Alert List", url: "https://www.bnm.gov.my/financial-consumer-alert-list", tag: "Bank Negara: unlicensed companies", tagMs: "Bank Negara: syarikat tidak berlesen" },
  { name: "SC Investor Alert List", url: "https://www.sc.com.my/investor-alert-list", tag: "Securities Commission: investments", tagMs: "Suruhanjaya Sekuriti: pelaburan" },
];

export function TrustSection() {
  return (
    <section className="py-20 bg-background">
      <div className="container mx-auto px-4">
        <div className="max-w-4xl mx-auto">
          <div className="grid md:grid-cols-2 gap-12 items-center mb-16">
            <div>
              <h2 className="text-3xl font-bold mb-4">
                <T en="Community-Powered Protection" ms="Dilindungi oleh Komuniti" />
              </h2>
              <p className="text-muted-foreground mb-6">
                <T en="ScamGuards relies on reports from the community. When someone encounters a scam, they can share the details to help protect others." ms="ScamGuards bergantung kepada laporan komuniti. Apabila seseorang terjumpa scam, mereka boleh berkongsi maklumatnya untuk melindungi orang lain." />
              </p>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-success mt-0.5 shrink-0" />
                  <span><T en="Neutral, fact-based assessments — not accusations" ms="Penilaian neutral berdasarkan fakta, bukan tuduhan" /></span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-success mt-0.5 shrink-0" />
                  <span><T en="Dispute mechanism for those incorrectly reported" ms="Saluran pertikaian bagi mereka yang dilaporkan dengan salah" /></span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-success mt-0.5 shrink-0" />
                  <span><T en="No account, name or email needed to check or report" ms="Tidak perlu akaun, nama atau e-mel untuk menyemak atau melapor" /></span>
                </li>
              </ul>
            </div>
            <div className="bg-muted/50 rounded-lg p-8">
              <div className="flex items-center gap-4 mb-6">
                <Users className="h-12 w-12 text-primary" />
                <div>
                  <p className="text-3xl font-bold"><T en="Community" ms="Komuniti" /></p>
                  <p className="text-muted-foreground"><T en="Driven Platform" ms="Platform yang digerakkan bersama" /></p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                <T en="Together, we can create a safer environment for all Malaysians by sharing information about suspicious activities." ms="Bersama-sama, kita boleh menjadikan Malaysia lebih selamat dengan berkongsi maklumat tentang aktiviti mencurigakan." />
              </p>
            </div>
          </div>

          {/* Data Sources */}
          <div className="border-t pt-12">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-2 text-sm font-medium text-primary mb-3">
                <ShieldCheck className="h-4 w-4" />
                <T en="Where Our Reports Come From" ms="Dari Mana Laporan Kami Datang" />
              </div>
              <p className="text-muted-foreground text-sm max-w-xl mx-auto">
                <T
                  en="Some reports are sent in by users. Others were copied from public lists and published warnings, and each page names its source. We do not check every report, so treat one as a warning, not proof."
                  ms="Sebahagian laporan dihantar oleh pengguna. Yang lain disalin daripada senarai awam dan amaran yang diterbitkan, dan setiap halaman menamakan sumbernya. Kami tidak menyemak setiap laporan, jadi anggap ia satu amaran, bukan bukti."
                />{" "}
                <Link href="/about" className="underline hover:text-primary">
                  <T en="How reports work" ms="Cara laporan berfungsi" />
                </Link>
              </p>
              <p className="text-sm font-medium mt-6"><T en="Also check these official sites, which are separate from ScamGuards" ms="Semak juga laman rasmi ini, yang berasingan daripada ScamGuards" /></p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-w-2xl mx-auto">
              {ALSO_CHECK.map((src) => (
                <a
                  key={src.name}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-border/50 bg-card hover:border-primary/30 hover:shadow-sm transition-all text-sm group"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium truncate group-hover:text-primary transition-colors">{src.name}</p>
                    <p className="text-xs text-muted-foreground"><T en={src.tag} ms={src.tagMs} /></p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
