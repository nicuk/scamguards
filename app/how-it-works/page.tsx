import { Metadata } from "next";
import {
  Shield,
  Search,
  FileText,
  AlertTriangle,
  CheckCircle,
  XCircle,
  HelpCircle,
  Lock,
  Users,
  ShieldAlert,
  ShieldCheck,
  ClipboardPaste,
  Sparkles,
  Brain,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PAGE_SEO, SITE_URL, generatePageGraphSchema, generateFAQSchema, generateBreadcrumbSchema, SHARE_IMAGES } from "@/lib/seo-config";
import { T } from "@/components/i18n/t";
import { jsonLdScript } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: PAGE_SEO.howItWorks.title,
  description: PAGE_SEO.howItWorks.description,
  keywords: PAGE_SEO.howItWorks.keywords,
  alternates: {
    canonical: `${SITE_URL}/how-it-works`,
  },
  openGraph: {
    images: SHARE_IMAGES,
    title: PAGE_SEO.howItWorks.title,
    description: PAGE_SEO.howItWorks.description,
    url: `${SITE_URL}/how-it-works`,
    type: "website",
  },
};

const pageFAQs = [
  {
    question: "Is this a replacement for police reports?",
    answer: "No. ScamGuards is a community awareness tool, not a substitute for official reporting. If you've been scammed, always report to the police and your bank.",
    questionMs: "Adakah ini menggantikan laporan polis?",
    answerMs: "Tidak. ScamGuards ialah alat amaran komuniti, bukan pengganti laporan rasmi. Jika anda kena scam, sentiasa lapor kepada polis dan bank anda.",
  },
  {
    question: "What if I'm incorrectly reported?",
    answer: "You can submit a dispute through our dispute form. We take false reports seriously and will review all disputes.",
    questionMs: "Bagaimana jika saya dilaporkan dengan salah?",
    answerMs: "Anda boleh menghantar pertikaian melalui borang pertikaian kami. Kami memandang serius laporan palsu dan akan menyemak semua pertikaian.",
  },
  {
    question: "How accurate are the results?",
    answer: "Results are based on community reports and AI analysis. They provide an indication of risk but should not be treated as definitive proof of fraud or safety.",
    questionMs: "Sejauh mana keputusan ini tepat?",
    answerMs: "Keputusan berdasarkan laporan komuniti dan analisis AI. Ia memberi gambaran tentang risiko, tetapi bukan bukti muktamad tentang penipuan atau keselamatan.",
  },
  {
    question: "Can I report anonymously?",
    answer: "Yes. We do not ask for your name or email when you report. However, reports with evidence are weighted more heavily in our analysis.",
    questionMs: "Boleh saya lapor tanpa nama?",
    answerMs: "Ya. Kami tidak meminta nama atau e-mel anda untuk menghantar laporan. Laporan yang ada bukti diberi lebih berat dalam analisis kami.",
  },
];

function PageJsonLd() {
  const faqSchema = generateFAQSchema(pageFAQs.map(({ question, answer }) => ({ question, answer })));
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "How It Works", url: `${SITE_URL}/how-it-works` },
  ]);

  const checkHowTo = {
    "@type": "HowTo",
    name: "How to check if someone is a scammer in Malaysia",
    description: "Use ScamGuards to instantly check if a phone number, email, or bank account has been reported as a scam.",
    step: [
      { "@type": "HowToStep", position: 1, name: "Copy details", text: "Copy the phone number, bank account, or email of the person you want to check." },
      { "@type": "HowToStep", position: 2, name: "Paste into ScamGuards", text: "Go to scamguards.app/search and paste the details into the search box." },
      { "@type": "HowToStep", position: 3, name: "Get instant results", text: "Our AI searches community reports and shows you a risk level with confidence score." },
    ],
    totalTime: "PT10S",
  };

  const reportHowTo = {
    "@type": "HowTo",
    name: "How to report a scammer in Malaysia",
    description: "Report a scammer on ScamGuards to protect other Malaysians from the same fraud.",
    step: [
      { "@type": "HowToStep", position: 1, name: "Go to Report page", text: "Visit scamguards.app/submit and describe what happened." },
      { "@type": "HowToStep", position: 2, name: "Paste scammer details", text: "Paste the scammer's phone number, bank account, email, or your chat conversation. AI extracts the key details." },
      { "@type": "HowToStep", position: 3, name: "Submit", text: "Submit your report. The next person who checks that number or account will see the warning." },
    ],
    totalTime: "PT2M",
  };

  const pageGraph = generatePageGraphSchema(
    `${SITE_URL}/how-it-works`,
    PAGE_SEO.howItWorks.title,
    PAGE_SEO.howItWorks.description,
    [faqSchema, breadcrumbSchema, checkHowTo, reportHowTo]
  );

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(pageGraph) }}
    />
  );
}

export default function HowItWorksPage() {
  return (
    <>
      <PageJsonLd />
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-16">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
              <HelpCircle className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mb-4"><T en="How ScamGuards Works" ms="Cara ScamGuards Berfungsi" /></h1>
            <p className="text-muted-foreground max-w-2xl mx-auto text-lg">
              <T en="Whether you've been scammed or you're about to deal with someone new — ScamGuards helps you in 3 steps." ms="Sama ada anda sudah kena scam atau mahu berurusan dengan orang baru, ScamGuards membantu anda dalam 3 langkah." />
            </p>
          </div>

          {/* PATH A: Already a Victim */}
          <section className="mb-20">
            <div className="flex items-center gap-3 mb-2">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-red-500/10">
                <ShieldAlert className="h-5 w-5 text-red-500" />
              </div>
              <h2 className="text-2xl font-bold"><T en="Already a Victim?" ms="Sudah Jadi Mangsa?" /></h2>
            </div>
            <p className="text-muted-foreground mb-8 ml-[52px]">
              <T en="Make sure there isn't another. Report the scammer so the next person is warned." ms="Jangan biar orang lain pula yang kena. Laporkan scammer itu supaya orang seterusnya diberi amaran." />
            </p>

            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <Card className="relative">
                <div className="absolute -top-3 left-5 bg-red-500 text-white w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                  1
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-5 w-5 text-red-500" />
                    <T en="Tell Your Story" ms="Ceritakan Kisah Anda" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">
                    <T en="Paste the scammer's phone number, bank account, email — or just paste the whole conversation. Our AI extracts the key details." ms="Tampal nombor telefon, akaun bank atau e-mel scammer, atau tampal sahaja seluruh perbualan. AI kami akan mencari maklumat penting." />
                  </p>
                </CardContent>
              </Card>

              <Card className="relative border-2 border-red-500/20 bg-red-500/5">
                <div className="absolute -top-3 left-5 bg-gradient-to-r from-red-500 to-orange-500 text-white w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                  2
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Brain className="h-5 w-5 text-red-500" />
                    <T en="AI Processes" ms="AI Memproses" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">
                    <T en="Our AI identifies phone numbers, bank accounts, and patterns from your report and adds it to the database." ms="AI kami mengenal pasti nombor telefon, akaun bank dan corak dalam laporan anda, lalu menambahnya ke pangkalan data." />
                  </p>
                </CardContent>
              </Card>

              <Card className="relative">
                <div className="absolute -top-3 left-5 bg-red-500 text-white w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                  3
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Users className="h-5 w-5 text-red-500" />
                    <T en="Protect Others" ms="Lindungi Orang Lain" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">
                    <T en="The next person who checks that number or account will see the warning. They can stop before they pay." ms="Orang seterusnya yang menyemak nombor atau akaun itu akan nampak amaran anda." />
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="text-center">
              <Link
                href="/submit"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold transition-all shadow-md hover:shadow-lg"
              >
                <FileText className="h-4 w-4" />
                <T en="Report a Scammer" ms="Lapor Scammer" />
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>

          {/* PATH B: About to Deal */}
          <section className="mb-20">
            <div className="flex items-center gap-3 mb-2">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-500/10">
                <ShieldCheck className="h-5 w-5 text-blue-500" />
              </div>
              <h2 className="text-2xl font-bold"><T en="About to Buy or Transfer?" ms="Nak Beli atau Transfer?" /></h2>
            </div>
            <p className="text-muted-foreground mb-8 ml-[52px]">
              <T en="Check here first. 10 seconds could save you thousands." ms="Semak di sini dahulu. 10 saat boleh menyelamatkan ribuan ringgit." />
            </p>

            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <Card className="relative">
                <div className="absolute -top-3 left-5 bg-blue-500 text-white w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                  1
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ClipboardPaste className="h-5 w-5 text-blue-500" />
                    <T en="Copy & Paste" ms="Salin & Tampal" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">
                    <T en="Grab the seller's phone number, bank account, or email from the chat. Paste it into ScamGuards." ms="Ambil nombor telefon, akaun bank atau e-mel penjual daripada chat. Tampal di ScamGuards." />
                  </p>
                </CardContent>
              </Card>

              <Card className="relative border-2 border-blue-500/20 bg-blue-500/5">
                <div className="absolute -top-3 left-5 bg-gradient-to-r from-blue-500 to-purple-500 text-white w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                  2
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-5 w-5 text-blue-500" />
                    <T en="AI Scans Instantly" ms="AI Terus Menyemak" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">
                    <T en="Our AI searches community reports and analyzes patterns — results in seconds." ms="AI kami mencari dalam laporan komuniti dan menganalisis corak. Keputusan keluar dalam beberapa saat." />
                  </p>
                </CardContent>
              </Card>

              <Card className="relative">
                <div className="absolute -top-3 left-5 bg-blue-500 text-white w-7 h-7 rounded-full flex items-center justify-center font-bold text-sm">
                  3
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CheckCircle className="h-5 w-5 text-blue-500" />
                    <T en="Decide Safely" ms="Buat Keputusan" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-sm">
                    <T en="See a clear risk level with a confidence score before you pay. Suspicious, unknown, or clear." ms="Lihat tahap risiko dan skor keyakinan sebelum anda bayar: mencurigakan, tidak diketahui atau tiada tanda." />
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="text-center">
              <Link
                href="/search"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold transition-all shadow-md hover:shadow-lg"
              >
                <Search className="h-4 w-4" />
                <T en="Check Now (Free)" ms="Semak Sekarang (Percuma)" />
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>

          {/* Result Types */}
          <section className="mb-16">
            <h2 className="text-2xl font-bold mb-8 text-center">
              <T en="Understanding Results" ms="Memahami Keputusan" />
            </h2>
            <div className="grid md:grid-cols-3 gap-6">
              <Card className="border-destructive/30">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-8 w-8 text-destructive" />
                    <div>
                      <CardTitle className="text-destructive"><T en="Suspicious" ms="Mencurigakan" /></CardTitle>
                      <CardDescription><T en="Exercise caution" ms="Berhati-hati" /></CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    <T en="The information you searched has appeared in one or more community reports. This does not confirm fraud, but suggests extra caution is warranted." ms="Maklumat yang anda semak ada dalam satu atau lebih laporan komuniti. Ini tidak mengesahkan penipuan, tetapi anda patut lebih berhati-hati." />
                  </p>
                </CardContent>
              </Card>

              <Card className="border-muted">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <HelpCircle className="h-8 w-8 text-muted-foreground" />
                    <div>
                      <CardTitle><T en="No Known Info" ms="Tiada Maklumat" /></CardTitle>
                      <CardDescription><T en="No reports found" ms="Tiada laporan dijumpai" /></CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    <T en="We found no matching reports in our database. This does not mean it's safe — the information may simply not have been reported yet." ms="Kami tidak menjumpai laporan yang sepadan. Ini tidak bermakna ia selamat; mungkin belum ada orang yang melaporkannya." />
                  </p>
                </CardContent>
              </Card>

              <Card className="border-success/30">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <CheckCircle className="h-8 w-8 text-success" />
                    <div>
                      <CardTitle className="text-success"><T en="Clear" ms="Tiada Tanda" /></CardTitle>
                      <CardDescription><T en="No suspicious patterns" ms="Tiada corak mencurigakan" /></CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    <T en="No suspicious patterns were detected based on available data. Always verify through official channels for important transactions." ms="Tiada corak mencurigakan dikesan berdasarkan data yang ada. Sentiasa sahkan melalui saluran rasmi untuk transaksi penting." />
                  </p>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* What We Do / Don't Do */}
          <section className="mb-16">
            <div className="grid md:grid-cols-2 gap-8">
              <Card className="border-success/30 bg-success/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-success">
                    <CheckCircle className="h-5 w-5" />
                    <T en="What We Do" ms="Apa Yang Kami Buat" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                      <span><T en="Collect community reports about suspicious activity" ms="Mengumpul laporan komuniti tentang aktiviti mencurigakan" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                      <span><T en="Provide risk assessments based on reported data" ms="Memberi penilaian risiko berdasarkan data yang dilaporkan" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                      <span><T en="Allow disputes for incorrectly reported information" ms="Membenarkan pertikaian jika maklumat dilaporkan dengan salah" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                      <span><T en="Use neutral, non-accusatory language" ms="Menggunakan bahasa neutral yang tidak menuduh" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                      <span><T en="Mask numbers and names in the report excerpts on our home page" ms="Menyembunyikan nombor dan nama dalam petikan laporan di halaman utama" /></span>
                    </li>
                  </ul>
                </CardContent>
              </Card>

              <Card className="border-destructive/30 bg-destructive/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-destructive">
                    <XCircle className="h-5 w-5" />
                    <T en="What We Don't Do" ms="Apa Yang Kami Tidak Buat" />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-destructive mt-1 flex-shrink-0" />
                      <span><T en="Verify or confirm that someone is a scammer" ms="Mengesahkan bahawa seseorang itu scammer" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-destructive mt-1 flex-shrink-0" />
                      <span><T en="Make accusations or legal determinations" ms="Membuat tuduhan atau keputusan undang-undang" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-destructive mt-1 flex-shrink-0" />
                      <span><T en={"Guarantee that \"clear\" results are safe"} ms={"Menjamin keputusan \"tiada tanda\" itu selamat"} /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-destructive mt-1 flex-shrink-0" />
                      <span><T en="Replace official law enforcement or bank verification" ms="Menggantikan polis atau pengesahan bank" /></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-destructive mt-1 flex-shrink-0" />
                      <span><T en="Sell personal data or give it to sponsors" ms="Menjual data peribadi atau memberikannya kepada penaja" /></span>
                    </li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* Privacy Section */}
          <section className="mb-16">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-5 w-5" />
                  <T en="Privacy & Data Protection" ms="Privasi & Perlindungan Data" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground">
                  <T en="ScamGuards is committed to protecting user privacy while providing a useful service to the community." ms="ScamGuards komited melindungi privasi pengguna sambil memberi khidmat yang berguna kepada komuniti." />
                </p>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-0.5" />
                    <span>
                      <T en="What you report about a scammer is public, so leave your own details out of it" ms="Apa yang anda laporkan tentang scammer adalah umum, jadi jangan masukkan maklumat anda sendiri" />
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-0.5" />
                    <span>
                      <T en="You can check and report without an account, a name or an email" ms="Anda boleh menyemak dan melapor tanpa akaun, nama atau e-mel" />
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-0.5" />
                    <span>
                      <T en="Disputes can be submitted to challenge incorrect reports" ms="Pertikaian boleh dihantar untuk membantah laporan yang salah" />
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-0.5" />
                    <span>
                      <Link href="/privacy" className="underline hover:text-primary">
                        <T en="Read the privacy policy" ms="Baca dasar privasi" />
                      </Link>
                    </span>
                  </li>
                </ul>
              </CardContent>
            </Card>
          </section>

          {/* FAQ */}
          <section>
            <h2 className="text-2xl font-bold mb-8 text-center">
              <T en="Frequently Asked Questions" ms="Soalan Lazim" />
            </h2>
            <div className="space-y-4">
              {pageFAQs.map((faq, i) => (
                <Card key={i}>
                  <CardHeader>
                    <CardTitle className="text-lg"><T en={faq.question} ms={faq.questionMs} /></CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground"><T en={faq.answer} ms={faq.answerMs} /></p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
