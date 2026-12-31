import { FACEBOOK_URL, SITE_OWNER, SOURCE_CODE_URL } from "@/lib/site-owner";
import { PUBLIC_LIST_SOURCES, PUBLISHED_WARNING_SOURCES } from "@/lib/report-origin";

/**
 * /about, /contact and /privacy: who runs the site, how to reach them, and
 * what happens to data. English first, then the same text in Malay.
 *
 * Every statement here describes what the code does, so a change to what is
 * collected, stored or sent out changes this text too. Pinned by
 * lib/__tests__/site-pages.test.ts, which reads the code for each outside
 * service and cookie. Light markup as in the blog: blank line = new block,
 * "- " bullets, "1. " numbers, **bold**, [label](/path or https://...).
 */
export interface SitePageLocale {
  h1: string;
  intro: string;
  sections: { id?: string; heading: string; content: string }[];
}

export interface SitePage {
  slug: "about" | "contact" | "privacy";
  schemaType: "AboutPage" | "ContactPage" | "WebPage";
  metaTitle: string;
  metaDescription: string;
  /** Last time the text changed (YYYY-MM-DD). */
  updatedAt: string;
  en: SitePageLocale;
  ms: SitePageLocale;
}

const LISTS = PUBLIC_LIST_SOURCES.map((s) => `- ${s}`).join("\n");
const WARNINGS = PUBLISHED_WARNING_SOURCES.map((s) => `- ${s}`).join("\n");

const owner = {
  en: SITE_OWNER.name ? `its founder, **${SITE_OWNER.name}**,` : "its founder",
  ms: SITE_OWNER.name ? `pengasasnya, **${SITE_OWNER.name}**,` : "pengasasnya",
};

const email = {
  en: SITE_OWNER.email ? `- **Email:** ${SITE_OWNER.email}\n` : "",
  ms: SITE_OWNER.email ? `- **E-mel:** ${SITE_OWNER.email}\n` : "",
};

const ABOUT: SitePage = {
  slug: "about",
  schemaType: "AboutPage",
  metaTitle: "About ScamGuards: Who Runs It & How Reports Work",
  metaDescription:
    "Who runs ScamGuards, where its scam reports come from, what is and isn't checked, and how to correct a report. Tentang ScamGuards dan cara laporan disemak.",
  updatedAt: "2026-12-29",
  en: {
    h1: "About ScamGuards",
    intro:
      "ScamGuards is a free website where people in Malaysia can check a phone number, bank account or email before they pay, and report one that scammed them.",
    sections: [
      {
        heading: "Who runs it",
        content: `ScamGuards is run by ${owner.en} as an independent project. It started after the founder lost money to a seller in a WhatsApp group for One Piece trading cards. The seller took the payment, sent nothing and disappeared.\n\nScamGuards is **not** part of the police, Bank Negara Malaysia, any bank or any government agency. The [source code is public](${SOURCE_CODE_URL}).`,
      },
      {
        id: "sources",
        heading: "Where the reports come from",
        content: `**Some come from users.** Anyone can [send a report](/submit) without signing up.\n\n**Some were copied from public lists** in April 2026, so that known numbers could be found here too. The page for each one says so and names its list:\n\n${LISTS}\n\n**Some were copied from published warnings**, starting in December 2026: news reports that quote the police, and notices from a school or company whose name was being used. So far these are from:\n\n${WARNINGS}\n\nWe did not check those lists or warnings ourselves, and being on one does not prove a number belongs to a scammer. Scammers can fake the number a call seems to come from, and old numbers get new owners.`,
      },
      {
        id: "checks",
        heading: "What is checked, and what is not",
        content:
          "**We do not verify each report.** A report is a warning sign, not proof. Here is what does happen:\n\n- A report with a proper description is published straight away. A very thin one waits for a moderator.\n- Several reports from the same network count as one reporter, so one person cannot make a number look worse by reporting it again and again.\n- A name is shown only when at least two separate reporters gave the same name.\n- A moderator can hide a report, or take a number off the [most reported list](/most-reported).\n- \"Verified by moderator\" counts only reports a moderator marked.\n\nFinding nothing here does not mean a number is safe. Check [PDRM's Semak Mule](https://semakmule.rmp.gov.my/) as well.",
      },
      {
        id: "corrections",
        heading: "If a report about you is wrong",
        content:
          "[File a dispute](/dispute) and a moderator will review it. If the dispute is upheld, the page says so and we ask search engines to stop showing it. Filing a dispute does not hide a report by itself.",
      },
      {
        heading: "How it is paid for",
        content:
          "Checking and reporting are free. The site is supported by sponsor slots, which are labelled, and by [donations](/donate). Paying does not change, hide or remove a report.",
      },
    ],
  },
  ms: {
    h1: "Tentang ScamGuards",
    intro:
      "ScamGuards ialah laman web percuma untuk orang di Malaysia menyemak nombor telefon, akaun bank atau e-mel sebelum membayar, dan melaporkan yang telah menipu mereka.",
    sections: [
      {
        heading: "Siapa yang mengendalikannya",
        content: `ScamGuards dikendalikan oleh ${owner.ms} sebagai projek bebas. Ia bermula selepas pengasasnya kehilangan wang kepada penjual dalam kumpulan WhatsApp kad One Piece. Penjual itu mengambil bayaran, tidak menghantar apa-apa, lalu menghilangkan diri.\n\nScamGuards **bukan** sebahagian daripada polis, Bank Negara Malaysia, mana-mana bank atau agensi kerajaan. [Kod sumbernya terbuka kepada umum](${SOURCE_CODE_URL}).`,
      },
      {
        heading: "Dari mana datangnya laporan",
        content: `**Sebahagiannya daripada pengguna.** Sesiapa boleh [menghantar laporan](/submit) tanpa mendaftar.\n\n**Sebahagiannya disalin daripada senarai awam** pada April 2026, supaya nombor yang sudah diketahui boleh dicari di sini juga. Halaman setiap satu menyatakannya dan menamakan senarai asalnya:\n\n${LISTS}\n\n**Sebahagiannya disalin daripada amaran yang diterbitkan**, bermula Disember 2026: berita yang memetik polis, dan notis daripada sekolah atau syarikat yang namanya disalahgunakan. Setakat ini, sumbernya ialah:\n\n${WARNINGS}\n\nKami tidak menyemak senarai atau amaran itu sendiri, dan berada di dalamnya tidak membuktikan nombor itu milik scammer. Scammer boleh memalsukan nombor yang tertera semasa menelefon, dan nombor lama boleh bertukar pemilik.`,
      },
      {
        heading: "Apa yang disemak, dan apa yang tidak",
        content:
          "**Kami tidak mengesahkan setiap laporan.** Laporan ialah tanda amaran, bukan bukti. Ini yang kami buat:\n\n- Laporan dengan keterangan yang cukup diterbitkan terus. Laporan yang terlalu ringkas menunggu moderator.\n- Beberapa laporan daripada rangkaian yang sama dikira sebagai seorang pelapor, jadi seorang tidak boleh memburukkan satu nombor dengan melaporkannya berulang kali.\n- Nama dipaparkan hanya apabila sekurang-kurangnya dua pelapor berasingan memberi nama yang sama.\n- Moderator boleh menyembunyikan laporan, atau mengeluarkan nombor daripada [senarai paling banyak dilaporkan](/most-reported).\n- \"Verified by moderator\" hanya mengira laporan yang ditandakan oleh moderator.\n\nTiada rekod di sini tidak bermakna nombor itu selamat. Semak juga di [Semak Mule PDRM](https://semakmule.rmp.gov.my/).",
      },
      {
        heading: "Jika laporan tentang anda salah",
        content:
          "[Hantar pertikaian](/dispute) dan moderator akan menyemaknya. Jika pertikaian diterima, halaman itu akan menyatakannya dan kami meminta enjin carian berhenti memaparkannya. Menghantar pertikaian sahaja tidak menyembunyikan laporan.",
      },
      {
        heading: "Bagaimana ia dibiayai",
        content:
          "Semakan dan laporan adalah percuma. Laman ini disokong oleh ruang penaja, yang dilabelkan, dan [sumbangan](/donate). Bayaran tidak mengubah, menyembunyikan atau membuang laporan.",
      },
    ],
  },
};

const CONTACT: SitePage = {
  slug: "contact",
  schemaType: "ContactPage",
  metaTitle: "Contact ScamGuards (Hubungi Kami)",
  metaDescription:
    "How to reach ScamGuards: report a scammer, dispute a report, ask about your data, or send a message. Lost money? Call your bank and 997 first. Hubungi ScamGuards.",
  updatedAt: "2026-12-15",
  en: {
    h1: "Contact ScamGuards",
    intro:
      "Just lost money? Call your bank and 997 first. We cannot freeze a transfer or get money back, and messages to us are not answered round the clock.",
    sections: [
      {
        heading: "Pick the right place",
        content:
          "- **Report a scammer:** use the [report form](/submit). No sign-up.\n- **A report about you is wrong:** use the [dispute form](/dispute). It asks for an email address so a moderator can reply.\n- **See, correct or remove your own data:** use the [dispute form](/dispute) and write \"data request\" in the reason. See the [privacy policy](/privacy).\n- **Report to the authorities:** see [how to report a scammer in Malaysia](/blog/how-to-report-scammer-malaysia).",
      },
      {
        heading: "Anything else",
        content: `For press, partnerships, sponsorship or a problem with the site:\n\n${email.en}- **Facebook:** [message the ScamGuards page](${FACEBOOK_URL})\n\nWe will never ask you for a password, a TAC or OTP code, or a payment to remove a report. If someone does that in our name, it is a scam.`,
      },
    ],
  },
  ms: {
    h1: "Hubungi ScamGuards",
    intro:
      "Baru kehilangan wang? Telefon bank anda dan 997 dahulu. Kami tidak boleh membekukan pemindahan atau mendapatkan wang anda semula, dan mesej kepada kami tidak dijawab sepanjang masa.",
    sections: [
      {
        heading: "Pilih tempat yang betul",
        content:
          "- **Lapor scammer:** guna [borang laporan](/submit). Tidak perlu mendaftar.\n- **Laporan tentang anda salah:** guna [borang pertikaian](/dispute). Ia meminta alamat e-mel supaya moderator boleh membalas.\n- **Lihat, betulkan atau padam data anda:** guna [borang pertikaian](/dispute) dan tulis \"permintaan data\" sebagai sebab. Lihat [dasar privasi](/privacy).\n- **Lapor kepada pihak berkuasa:** lihat [cara report scammer di Malaysia](/blog/cara-lapor-penipu-malaysia).",
      },
      {
        heading: "Perkara lain",
        content: `Untuk media, kerjasama, penajaan atau masalah dengan laman ini:\n\n${email.ms}- **Facebook:** [hantar mesej kepada halaman ScamGuards](${FACEBOOK_URL})\n\nKami tidak akan meminta kata laluan, kod TAC atau OTP, atau bayaran untuk membuang laporan. Jika ada yang berbuat demikian atas nama kami, itu penipuan.`,
      },
    ],
  },
};

const PRIVACY: SitePage = {
  slug: "privacy",
  schemaType: "WebPage",
  metaTitle: "Privacy Policy (Dasar Privasi) | ScamGuards",
  metaDescription:
    "What ScamGuards collects when you search, report or dispute, what becomes public, which companies process it, and how to ask for your data. Dasar privasi ScamGuards.",
  updatedAt: "2026-12-31",
  en: {
    h1: "Privacy policy",
    intro:
      "What we collect, what becomes public, and who else handles it. In short: you can search and report without an account, but what you write in a report is public.",
    sections: [
      {
        heading: "When you report someone",
        content:
          "**This becomes public:** the phone number, bank account, email or other detail you report, the scam type, the platform, the date and **your description, as you wrote it**. Do not put your own name, number or address in the description.\n\n**A screenshot** is stored at a web address that anyone who has it can open. Cover your own details before you upload one.\n\n**We also store:** the amount you say you lost, a one-way code (a hash) made from your internet address, and another made from your browser's settings, such as language and screen size. The codes help us count separate reporters and stop abuse. We do not save your internet address itself in our database.\n\nWe do not ask for your name or email when you report.",
      },
      {
        heading: "When you search",
        content:
          "We log that a search happened, what kind of detail it was (a phone number, say) and how many reports matched. We do not save the number, account or email you searched for in our database.\n\nWhat you search for does appear in the address of the results page, so it can be in your browser history and in our hosting company's technical logs.",
      },
      {
        heading: "When you file a dispute",
        content:
          "We store what you are disputing, your reason, your email address and a one-way code made from your internet address. These are for moderators only, and your email is used to contact you about the dispute.",
      },
      {
        id: "ai",
        heading: "Text sent to an AI service",
        content:
          "When you paste a message or a chat for us to pick out the details, that text is sent to **Alibaba Cloud's Qwen AI service**. This means it is processed outside Malaysia. When a search matches a report, only the number and kind of reports are sent there to write the summary, not what you searched for. To avoid it when reporting, type the details into the form yourself instead of pasting the chat.",
      },
      {
        heading: "Other companies that handle data for us",
        content:
          "- **Vercel** hosts the website and counts visits.\n- **Supabase** stores the database and screenshots.\n- **Google Analytics** counts visits and clicks. Our code removes reported numbers, accounts and emails from the page addresses it sends there.\n- **Stripe** handles donations. We never see your card number.\n- **Slack** receives messages from businesses that ask about sponsor slots.\n\nWe do not sell personal data, and we do not give it to sponsors.",
      },
      {
        heading: "Cookies and storage in your browser",
        content:
          "- **sg_seen**: lasts one day, so you are counted as one visitor that day.\n- **scamguard-lang**: remembers English or Malay.\n- **sg:visit-counted**: cleared when you close the tab.\n- **Google Analytics** sets its own cookies to tell visits apart. A browser that blocks tracking stops it, and the site still works.",
      },
      {
        heading: "How long we keep it",
        content:
          "A report stays until a moderator removes it, because the next person needs the warning. If you want something removed sooner, ask us.",
      },
      {
        heading: "Your rights",
        content:
          "Under Malaysia's Personal Data Protection Act 2010 you can ask to see the personal data held about you and to have it corrected. You can also ask us to delete it. Use the [contact page](/contact). If a report names your number or account, the [dispute form](/dispute) is the quickest way.",
      },
    ],
  },
  ms: {
    h1: "Dasar privasi",
    intro:
      "Apa yang kami kumpul, apa yang menjadi umum, dan siapa lagi yang mengendalikannya. Ringkasnya: anda boleh menyemak dan melapor tanpa akaun, tetapi apa yang anda tulis dalam laporan adalah umum.",
    sections: [
      {
        heading: "Apabila anda melaporkan seseorang",
        content:
          "**Ini menjadi umum:** nombor telefon, akaun bank, e-mel atau butiran lain yang anda laporkan, jenis penipuan, platform, tarikh dan **keterangan anda, seperti yang anda tulis**. Jangan letak nama, nombor atau alamat anda sendiri dalam keterangan.\n\n**Tangkap layar** disimpan di alamat web yang boleh dibuka oleh sesiapa yang memilikinya. Tutup maklumat anda sendiri sebelum memuat naik.\n\n**Kami juga menyimpan:** jumlah kerugian yang anda nyatakan, kod sehala (hash) yang dibuat daripada alamat internet anda, dan satu lagi daripada tetapan pelayar anda, seperti bahasa dan saiz skrin. Kod ini membantu kami mengira pelapor berasingan dan mencegah penyalahgunaan. Kami tidak menyimpan alamat internet anda itu sendiri dalam pangkalan data kami.\n\nKami tidak meminta nama atau e-mel anda semasa melapor.",
      },
      {
        heading: "Apabila anda membuat carian",
        content:
          "Kami merekodkan bahawa carian berlaku, jenis maklumat (contohnya nombor telefon) dan bilangan laporan yang sepadan. Kami tidak menyimpan nombor, akaun atau e-mel yang anda cari dalam pangkalan data kami.\n\nApa yang anda cari muncul dalam alamat halaman keputusan, jadi ia mungkin ada dalam sejarah pelayar anda dan log teknikal syarikat pengehosan kami.",
      },
      {
        heading: "Apabila anda menghantar pertikaian",
        content:
          "Kami menyimpan perkara yang dipertikaikan, sebab anda, alamat e-mel anda dan kod sehala yang dibuat daripada alamat internet anda. Semua ini untuk moderator sahaja, dan e-mel anda digunakan untuk menghubungi anda tentang pertikaian itu.",
      },
      {
        heading: "Teks yang dihantar kepada perkhidmatan AI",
        content:
          "Apabila anda menampal mesej atau perbualan untuk kami cari butirannya, teks itu dihantar kepada **perkhidmatan AI Qwen oleh Alibaba Cloud**. Ini bermakna ia diproses di luar Malaysia. Apabila carian sepadan dengan laporan, hanya bilangan dan jenis laporan dihantar ke sana untuk menulis ringkasan, bukan apa yang anda cari. Untuk mengelakkannya semasa melapor, taip butiran terus dalam borang dan jangan tampal perbualan.",
      },
      {
        heading: "Syarikat lain yang mengendalikan data untuk kami",
        content:
          "- **Vercel** mengehos laman web ini dan mengira lawatan.\n- **Supabase** menyimpan pangkalan data dan tangkap layar.\n- **Google Analytics** mengira lawatan dan klik. Kod kami membuang nombor, akaun dan e-mel yang dilaporkan daripada alamat halaman yang dihantar ke sana.\n- **Stripe** mengendalikan sumbangan. Kami tidak pernah melihat nombor kad anda.\n- **Slack** menerima mesej daripada perniagaan yang bertanya tentang ruang penaja.\n\nKami tidak menjual data peribadi, dan tidak memberikannya kepada penaja.",
      },
      {
        heading: "Kuki dan simpanan dalam pelayar anda",
        content:
          "- **sg_seen**: bertahan sehari, supaya anda dikira sebagai seorang pelawat pada hari itu.\n- **scamguard-lang**: mengingati pilihan bahasa Inggeris atau Melayu.\n- **sg:visit-counted**: dipadam apabila anda menutup tab.\n- **Google Analytics** menetapkan kukinya sendiri untuk membezakan lawatan. Pelayar yang menyekat penjejakan akan menghalangnya, dan laman ini tetap berfungsi.",
      },
      {
        heading: "Berapa lama kami menyimpannya",
        content:
          "Laporan kekal sehingga moderator membuangnya, kerana orang seterusnya memerlukan amaran itu. Jika anda mahu sesuatu dibuang lebih awal, minta kepada kami.",
      },
      {
        heading: "Hak anda",
        content:
          "Di bawah Akta Perlindungan Data Peribadi 2010, anda boleh meminta untuk melihat data peribadi anda yang disimpan dan membetulkannya. Anda juga boleh meminta kami memadamnya. Guna [halaman hubungi kami](/contact). Jika laporan menyebut nombor atau akaun anda, [borang pertikaian](/dispute) ialah cara terpantas.",
      },
    ],
  },
};

export const SITE_PAGES: readonly SitePage[] = [ABOUT, CONTACT, PRIVACY];

export function getSitePage(slug: SitePage["slug"]): SitePage {
  const page = SITE_PAGES.find((p) => p.slug === slug);
  if (!page) throw new Error(`Unknown site page "${slug}"`);
  return page;
}
