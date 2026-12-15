/**
 * Bilingual landing pages for searches the site had no page for (Search
 * Console, Sep and Dec 2026): checking a bank account / akaun keldai, and
 * "who called me" / nombor tidak dikenali.
 *
 * Rules for this copy: every outside fact names its official source (PDRM,
 * MyGOV, Bank Negara Malaysia, the Penal Code); no statistic appears without
 * one; ScamGuards reports are described as user-submitted and not
 * individually verified. Section text uses the blog's light markup:
 * blank line = new block, "- " bullets, "1. " numbered items, **bold**,
 * [label](/path or https://...).
 */

export interface LandingSection {
  heading: string;
  content: string;
}

export interface LandingFaq {
  question: string;
  answer: string;
}

export interface LandingLocale {
  h1: string;
  intro: string;
  sections: LandingSection[];
  faqs: LandingFaq[];
}

export interface LandingPage {
  slug: string;
  /** Short name for links from other pages. */
  linkTitle: string;
  linkDescription: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  /** Last time the text changed (YYYY-MM-DD). Drives the sitemap lastmod. */
  updatedAt: string;
  ms: LandingLocale;
  en: LandingLocale;
  sources: { label: string; url: string }[];
}

const SEMAK_MULE = "https://semakmule.rmp.gov.my/";
const NSRC_MYGOV = "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline";

export const LANDING_PAGES: LandingPage[] = [
  {
    slug: "semak-akaun-bank-scammer",
    linkTitle: "Semak akaun bank scammer (akaun keldai)",
    linkDescription:
      "Check a bank account before you transfer: ScamGuards, PDRM's Semak Mule, and what an akaun keldai is.",
    metaTitle: "Semak Akaun Bank Scammer & Akaun Keldai | ScamGuards",
    metaDescription:
      "Semak nombor akaun bank sebelum transfer: cari di ScamGuards dan Semak Mule PDRM. Apa itu akaun keldai, dan apa nak buat jika sudah bayar. Check a bank account before you pay.",
    keywords: [
      "semak akaun bank scammer",
      "semak akaun keldai",
      "akaun keldai",
      "semak mule",
      "check scammer bank account malaysia",
      "semak nombor akaun penipu",
      "cara semak akaun bank scammer",
      "mule account malaysia",
    ],
    updatedAt: "2026-12-15",
    ms: {
      h1: "Semak akaun bank scammer sebelum anda transfer",
      intro:
        "Sebelum bayar kepada penjual, 'ejen' atau 'syarikat' yang anda tidak kenal, semak dulu nombor akaun bank mereka. Ia percuma dan mengambil masa kurang seminit.",
      sections: [
        {
          heading: "Cara semak akaun bank di ScamGuards",
          content:
            "1. Salin nombor akaun bank yang diberi kepada anda.\n2. Tampal di [halaman semak ScamGuards](/search). Tak perlu daftar.\n3. Jika akaun itu pernah dilaporkan, anda akan nampak jumlah laporan, berapa pelapor berasingan, jenis penipuan dan tarikh laporan.\n\nSetiap akaun yang dilaporkan juga ada halaman sendiri. Lihat semuanya di [senarai akaun bank yang dilaporkan](/check/account).\n\nLaporan di ScamGuards dihantar oleh pengguna atau disalin daripada senarai awam, dan tidak disahkan satu per satu. Tiada laporan tidak bermaksud akaun itu selamat; ia cuma bermaksud belum ada sesiapa melaporkannya di sini.",
        },
        {
          heading: "Semak juga di Semak Mule (PDRM)",
          content:
            "Semak Mule ialah portal Jabatan Siasatan Jenayah Komersial (JSJK) Polis Diraja Malaysia di [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my/). Di situ anda boleh menyemak nombor akaun bank, nombor telefon dan nama syarikat yang dikaitkan dengan laporan polis.\n\nSemak di kedua-dua tempat. Semak Mule berdasarkan laporan polis. ScamGuards mengumpul laporan orang ramai, termasuk kes yang mungkin belum dilaporkan kepada polis.",
        },
        {
          heading: "Apa itu akaun keldai?",
          content:
            "Akaun keldai (mule account) ialah akaun bank yang digunakan sindiket untuk menerima dan memindahkan wang hasil penipuan. Akaun itu selalunya milik orang lain yang menyewakan atau menjual akaun mereka, jadi **nama pada akaun selalunya bukan nama scammer sebenar**. Sebab itu, semak nombor akaun, bukan nama.\n\nKanun Keseksaan dipinda pada 2024 untuk menangani akaun keldai. Membenarkan orang lain menggunakan atau mengawal akaun bank anda kini satu kesalahan di bawah seksyen 424B, dan menjalankan transaksi melalui akaun tanpa tujuan yang sah ialah kesalahan di bawah seksyen 424C.\n\n**Jangan sewa, jual atau pinjamkan akaun bank, kad ATM atau perbankan internet anda kepada sesiapa**, walaupun ditawarkan bayaran atau 'kerja sambilan'. Tawaran seperti ini biasa dalam [scam kerja Telegram](/scams/telegram-job-scam).",
        },
        {
          heading: "Tanda akaun bank yang mencurigakan",
          content:
            "- Penjual atau syarikat minta anda bayar ke akaun atas nama individu, bukan nama syarikat\n- Nama penerima yang dipaparkan oleh aplikasi bank anda tidak sepadan dengan nama penjual atau syarikat\n- Nombor akaun bertukar setiap kali anda perlu bayar\n- Anda didesak bayar segera 'sebelum tawaran tamat'\n- Pinjaman atau kerja yang minta anda bayar dulu sebelum duit diberi (lihat [scam pinjaman](/scams/loan-scam))",
        },
        {
          heading: "Sudah transfer? Buat ini segera",
          content:
            "1. **Telefon talian penipuan bank anda** dan minta transaksi itu disekat.\n2. **Telefon 997**, Pusat Respons Scam Kebangsaan (NSRC). Portal rasmi kerajaan MyGOV menyatakan talian ini beroperasi setiap hari, 24 jam, dan menasihatkan mangsa menelefon dalam tempoh 24 jam selepas sedar ditipu supaya akaun dan transaksi boleh disekat.\n3. Buat laporan polis di balai polis berhampiran.\n4. Simpan bukti: resit transfer, nombor akaun penerima, tangkapan skrin perbualan.\n5. [Laporkan akaun itu di ScamGuards](/submit) supaya orang seterusnya yang menyemak nampak amaran.\n\nPemulihan wang tidak dijamin, tetapi laporan yang cepat memberi peluang terbaik.",
        },
      ],
      faqs: [
        {
          question: "Bagaimana nak tahu akaun bank itu milik scammer?",
          answer:
            "Tampal nombor akaun di halaman semak ScamGuards dan di Semak Mule PDRM (semakmule.rmp.gov.my). Jika akaun itu pernah dilaporkan, berhenti dan jangan bayar. Jika tiada rekod, ia belum bermaksud selamat, jadi perhatikan tanda-tanda lain.",
        },
        {
          question: "Kenapa nama pada akaun bukan nama orang yang saya berurusan?",
          answer:
            "Sindiket penipuan sering guna akaun keldai, iaitu akaun milik orang lain. Nama yang tidak sepadan ialah tanda amaran yang serius.",
        },
        {
          question: "Apa jadi jika saya benarkan orang lain guna akaun bank saya?",
          answer:
            "Ia satu kesalahan di bawah seksyen 424B Kanun Keseksaan, yang ditambah pada 2024 untuk menangani akaun keldai. Jangan sewa, jual atau pinjamkan akaun anda.",
        },
        {
          question: "Saya sudah transfer kepada scammer. Siapa perlu saya hubungi dahulu?",
          answer:
            "Bank anda dan NSRC di 997, secepat mungkin. MyGOV menasihatkan anda menelefon 997 dalam tempoh 24 jam selepas sedar ditipu.",
        },
      ],
    },
    en: {
      h1: "Check a scammer's bank account before you transfer",
      intro:
        "Before you pay a seller, agent or 'company' you don't know, check their bank account number first. It is free and takes less than a minute.",
      sections: [
        {
          heading: "How to check a bank account on ScamGuards",
          content:
            "1. Copy the bank account number you were given.\n2. Paste it into the [ScamGuards search](/search). No sign-up.\n3. If the account has been reported, you'll see how many reports there are, how many separate reporters, the scam types and the dates.\n\nEvery reported account also has its own page. Browse them in the [list of reported bank accounts](/check/account).\n\nReports on ScamGuards are user-submitted or copied from public lists, and not individually verified. No reports does not mean an account is safe; it only means nobody has reported it here yet.",
        },
        {
          heading: "Also check PDRM's Semak Mule",
          content:
            "Semak Mule is the Royal Malaysia Police Commercial Crime Investigation Department (CCID) portal at [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my/). It lets you check bank account numbers, phone numbers and company names linked to police reports.\n\nUse both. Semak Mule is built from police reports; ScamGuards collects reports from the public, including cases that may never have reached the police.",
        },
        {
          heading: "What is a mule account (akaun keldai)?",
          content:
            "A mule account is a bank account that a syndicate uses to receive and move scam money. It usually belongs to someone else who rented or sold it, so **the name on the account is often not the scammer's**. Check the account number, not the name.\n\nThe Penal Code was amended in 2024 to target mule accounts. Letting someone else use or control your bank account is now an offence under section 424B, and carrying out transactions through an account with no legitimate purpose is an offence under section 424C.\n\n**Never rent, sell or lend your bank account, ATM card or online banking to anyone**, even for pay or a 'part-time job'. Offers like that are common in [Telegram job scams](/scams/telegram-job-scam).",
        },
        {
          heading: "Signs a bank account is suspicious",
          content:
            "- A seller or company asks you to pay a personal account instead of a company account\n- The recipient name your banking app shows doesn't match the seller or company\n- The account number changes every time you need to pay\n- You are pushed to pay now 'before the offer ends'\n- A loan or job asks you to pay before you receive anything (see [loan scams](/scams/loan-scam))",
        },
        {
          heading: "Already transferred? Do this now",
          content:
            "1. **Call your bank's fraud line** and ask them to stop the transaction.\n2. **Call 997**, the National Scam Response Centre (NSRC). The official MyGOV portal says the line runs daily, 24 hours, and advises calling within 24 hours of discovering the scam so that accounts and transactions can be blocked.\n3. Make a police report at the nearest police station.\n4. Keep evidence: the transfer receipt, the account number you paid, screenshots of the chat.\n5. [Report the account on ScamGuards](/submit) so the next person who checks it sees the warning.\n\nRecovery is never guaranteed, but a fast report gives you the best chance.",
        },
      ],
      faqs: [
        {
          question: "How do I know if a bank account belongs to a scammer?",
          answer:
            "Paste the account number into ScamGuards search and into PDRM's Semak Mule (semakmule.rmp.gov.my). If it has been reported, stop and don't pay. If there's no record, that is not proof it's safe, so watch for the other warning signs.",
        },
        {
          question: "Is it an offence to let someone use my bank account?",
          answer:
            "Yes. Section 424B of the Penal Code, added in 2024 to target mule accounts, makes it an offence to let another person use or control your bank account.",
        },
        {
          question: "I already paid a scammer. Who do I call first?",
          answer:
            "Your bank and the NSRC on 997, as fast as you can. MyGOV advises calling 997 within 24 hours of discovering the scam.",
        },
      ],
    },
    sources: [
      { label: "PDRM: Semak Mule", url: SEMAK_MULE },
      { label: "MyGOV: NSRC 997 Hotline", url: NSRC_MYGOV },
      { label: "Bank Negara Malaysia: Financial Consumer Alert List", url: "https://www.bnm.gov.my/financial-consumer-alert-list" },
    ],
  },
  {
    slug: "nombor-tidak-dikenali",
    linkTitle: "Siapa call saya? Semak nombor tidak dikenali",
    linkDescription:
      "Got a call or WhatsApp from a number you don't know? Check whether it has been reported, and the signs of a scam call.",
    metaTitle: "Siapa Call Saya? Semak Nombor Tidak Dikenali | ScamGuards",
    metaDescription:
      "Dapat panggilan atau WhatsApp dari nombor tidak dikenali? Semak sama ada nombor itu pernah dilaporkan scammer. Who called me from this number in Malaysia? Check it free.",
    keywords: [
      "nombor tidak dikenali",
      "siapa call saya",
      "semak nombor telefon",
      "check nombor telefon",
      "who called me from this number malaysia",
      "whose number is this malaysia",
      "unknown number malaysia",
      "scam call malaysia",
    ],
    updatedAt: "2026-12-15",
    ms: {
      h1: "Siapa call saya? Semak nombor tidak dikenali",
      intro:
        "Panggilan atau mesej dari nombor yang anda tidak kenal tidak semestinya penipuan. Tetapi sebelum anda telefon balik, kongsi apa-apa maklumat atau buat bayaran, semak dulu nombor itu.",
      sections: [
        {
          heading: "Semak nombor itu dalam 10 saat",
          content:
            "1. Salin nombor yang menelefon atau menghantar mesej kepada anda.\n2. Tampal di [halaman semak ScamGuards](/search). Apa-apa format boleh: 012-345 6789, 0123456789 atau +60123456789.\n3. Jika nombor itu pernah dilaporkan, anda akan nampak jumlah laporan, berapa pelapor berasingan, jenis penipuan dan tarikh laporan.\n\nSetiap nombor yang dilaporkan ada halaman sendiri. Lihat semuanya di [senarai nombor telefon yang dilaporkan](/check/phone). Laporan dihantar oleh pengguna atau disalin daripada senarai awam, dan tidak disahkan satu per satu.\n\nAnda juga boleh semak nombor telefon di [Semak Mule](https://semakmule.rmp.gov.my/), portal Jabatan Siasatan Jenayah Komersial PDRM, yang menyemak nombor telefon, akaun bank dan nama syarikat berdasarkan laporan polis.",
        },
        {
          heading: "Tanda panggilan penipuan",
          content:
            "- Pemanggil mendakwa dari polis, mahkamah, bank, LHDN atau Bank Negara, dan berkata anda terlibat dalam kes\n- Anda diminta pindahkan wang ke 'akaun selamat' atau 'akaun simpanan'\n- Anda diminta beri nombor TAC, OTP, kata laluan atau butiran kad\n- Anda diminta rahsiakan panggilan itu daripada keluarga atau bank\n- Anda didesak bertindak segera, atau diugut dengan tangkapan\n\nBank Negara Malaysia menyatakan ia tidak akan sekali-kali meminta orang ramai memindahkan wang untuk 'simpanan selamat'. Panggilan seperti ini ialah [Macau scam](/scams/macau-scam).",
        },
        {
          heading: "Apa nak buat",
          content:
            "1. **Letak telefon.** Jangan sambung bercakap, jangan tekan pautan.\n2. Jika pemanggil mendakwa dari bank atau agensi, telefon semula nombor rasmi mereka (di belakang kad bank atau laman web rasmi), bukan nombor yang diberi pemanggil.\n3. Jika anda sudah beri kod atau buat bayaran, telefon talian penipuan bank anda dan **997** (NSRC) segera. Portal MyGOV menyatakan talian 997 beroperasi setiap hari, 24 jam.\n4. [Laporkan nombor itu di ScamGuards](/submit) supaya orang lain diberi amaran.\n5. Panggilan dan SMS penipuan juga boleh diadukan kepada MCMC di [aduan.mcmc.gov.my](https://aduan.mcmc.gov.my/).",
        },
        {
          heading: "Nombor itu tiada dalam rekod?",
          content:
            "Itu cuma bermaksud belum ada sesiapa melaporkannya. Penipu kerap bertukar nombor. Jika panggilan itu menunjukkan mana-mana tanda di atas, anggap ia penipuan. Jika mereka beri nombor akaun bank untuk bayaran, [semak akaun bank itu juga](/semak-akaun-bank-scammer).",
        },
      ],
      faqs: [
        {
          question: "Bagaimana nak tahu siapa yang call saya?",
          answer:
            "Tampal nombor itu di halaman semak ScamGuards untuk lihat sama ada ia pernah dilaporkan, dan semak juga di Semak Mule PDRM. Jika tiada rekod, jangan beri maklumat peribadi atau buat bayaran sehingga anda pasti siapa pemanggil itu.",
        },
        {
          question: "Polis atau Bank Negara call minta saya transfer duit. Betul ke?",
          answer:
            "Bank Negara Malaysia menyatakan ia tidak akan sekali-kali meminta orang ramai memindahkan wang untuk simpanan selamat. Letak telefon dan hubungi agensi itu melalui nombor rasmi mereka.",
        },
        {
          question: "Saya sudah beri kod TAC kepada pemanggil. Apa perlu buat?",
          answer:
            "Telefon talian penipuan bank anda segera untuk sekat akaun, kemudian telefon NSRC di 997 dan buat laporan polis.",
        },
      ],
    },
    en: {
      h1: "Who called me? Check an unknown number",
      intro:
        "A call or message from a number you don't know isn't always a scam. But before you call back, share anything or pay, check the number first.",
      sections: [
        {
          heading: "Check the number in 10 seconds",
          content:
            "1. Copy the number that called or messaged you.\n2. Paste it into the [ScamGuards search](/search). Any format works: 012-345 6789, 0123456789 or +60123456789.\n3. If the number has been reported, you'll see how many reports there are, how many separate reporters, the scam types and the dates.\n\nEvery reported number has its own page. Browse them in the [list of reported phone numbers](/check/phone). Reports are user-submitted or copied from public lists, and not individually verified.\n\nYou can also check a phone number on [Semak Mule](https://semakmule.rmp.gov.my/), the Royal Malaysia Police Commercial Crime Investigation Department portal, which checks phone numbers, bank accounts and company names against police reports.",
        },
        {
          heading: "Signs of a scam call",
          content:
            "- The caller says they are from the police, a court, a bank, LHDN or Bank Negara, and that you are involved in a case\n- You are asked to move money to a 'safe account'\n- You are asked for a TAC, OTP, password or card details\n- You are told to keep the call secret from your family or bank\n- You are rushed, or threatened with arrest\n\nBank Negara Malaysia says it will never ask individuals to transfer money for safekeeping. Calls like this are a [Macau scam](/scams/macau-scam).",
        },
        {
          heading: "What to do",
          content:
            "1. **Hang up.** Don't keep talking and don't tap any links.\n2. If the caller claimed to be a bank or agency, call them back on their official number (on the back of your card or their official website), never a number the caller gives you.\n3. If you already gave a code or paid, call your bank's fraud line and **997** (NSRC) at once. The MyGOV portal says 997 runs daily, 24 hours.\n4. [Report the number on ScamGuards](/submit) so others are warned.\n5. You can also complain about scam calls and SMS to MCMC at [aduan.mcmc.gov.my](https://aduan.mcmc.gov.my/).",
        },
        {
          heading: "No record for the number?",
          content:
            "That only means nobody has reported it yet. Scammers change numbers often. If the call shows any of the signs above, treat it as a scam. If they gave you a bank account to pay, [check the bank account too](/semak-akaun-bank-scammer).",
        },
      ],
      faqs: [
        {
          question: "How can I find out who called me in Malaysia?",
          answer:
            "Paste the number into ScamGuards search to see whether it has been reported, and check it on PDRM's Semak Mule too. If there's no record, don't share personal details or pay until you are sure who the caller is.",
        },
        {
          question: "Someone from the police or Bank Negara called asking me to transfer money. Is it real?",
          answer:
            "Bank Negara Malaysia says it will never ask individuals to transfer money for safekeeping. Hang up and contact the agency on its official number.",
        },
        {
          question: "I gave my TAC code to a caller. What now?",
          answer:
            "Call your bank's fraud line straight away to block your account, then call the NSRC on 997 and make a police report.",
        },
      ],
    },
    sources: [
      { label: "PDRM: Semak Mule", url: SEMAK_MULE },
      { label: "MyGOV: NSRC 997 Hotline", url: NSRC_MYGOV },
      {
        label: "Bank Negara Malaysia: Caution on bogus calls impersonating BNM officials",
        url: "https://www.bnm.gov.my/en/news/caution-on-bogus-calls-from-persons-impersonating-bank-negara-malaysia-officials/",
      },
      { label: "MCMC: Aduan (complaints portal)", url: "https://aduan.mcmc.gov.my/" },
    ],
  },
];

export function getLandingPage(slug: string): LandingPage | undefined {
  return LANDING_PAGES.find((p) => p.slug === slug);
}
