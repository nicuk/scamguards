import type { CheckType } from "@/lib/utils/check-url";

/**
 * Bilingual landing pages for searches the site had no page for (Search
 * Console, Sep and Dec 2026): checking a bank account / akaun keldai, and
 * "who called me" / nombor tidak dikenali; and (24 Dec 2026) a comparison of
 * the checkers, written from what each one says on its own site that day.
 *
 * Rules for this copy: every outside fact names its official source (PDRM,
 * MyGOV, Bank Negara Malaysia, the Penal Code); no statistic appears without
 * one; ScamGuards reports are described as user-submitted and not
 * individually verified. Section text uses the blog's light markup:
 * blank line = new block, "- " bullets, "1. " numbered items, **bold**,
 * [label](/path or https://...).
 */

export interface LandingTable {
  /** Read out by screen readers and shown under the table. */
  caption: string;
  /** Header row. The first cell heads the row labels. */
  columns: string[];
  rows: string[][];
}

export interface LandingSection {
  heading: string;
  content: string;
  /** Shown after the text. */
  table?: LandingTable;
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
  /** The same, for links from Malay pages. */
  linkDescriptionMs: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  /** Last time the text changed (YYYY-MM-DD). Drives the sitemap lastmod. */
  updatedAt: string;
  ms: LandingLocale;
  en: LandingLocale;
  sources: { label: string; url: string }[];
  /**
   * Hosts this page may link to besides gov.my: a statement about another
   * checker, or about how a bank's transfer screen works, cites its own site.
   */
  outsideHosts?: string[];
  /**
   * List the newest identifiers of this type with an active report, live from
   * the database. The route must also `export const revalidate`, and
   * lib/check-page-cache.ts clears it after a moderator's change.
   */
  reportedList?: CheckType;
}

const SEMAK_MULE = "https://semakmule.rmp.gov.my/";
const NSRC_MYGOV = "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline";

export const LANDING_PAGES: LandingPage[] = [
  {
    slug: "semak-akaun-bank-scammer",
    linkTitle: "Semak akaun bank scammer (akaun keldai)",
    linkDescription:
      "Check a bank account before you transfer: ScamGuards, PDRM's Semak Mule, and what an akaun keldai is.",
    linkDescriptionMs:
      "Semak akaun bank sebelum anda transfer: ScamGuards, Semak Mule PDRM, dan apa itu akaun keldai.",
    metaTitle: "Semak Akaun Bank Scammer & Nama Pemilik | ScamGuards",
    metaDescription:
      "Cek akaun bank scammer sebelum transfer: semak report, nama pemilik akaun dan akaun keldai. Percuma, tanpa daftar. Check a bank account for scam reports.",
    keywords: [
      "semak akaun bank scammer",
      "semak akaun keldai",
      "akaun keldai",
      "semak mule",
      "check scammer bank account malaysia",
      "semak nombor akaun penipu",
      "cara semak akaun bank scammer",
      "cek akaun bank scammer",
      "semak akaun yang ada report",
      "semak pemilik akaun bank",
      "mule account malaysia",
    ],
    reportedList: "account",
    updatedAt: "2026-12-25",
    ms: {
      h1: "Semak akaun bank scammer sebelum anda transfer",
      intro:
        "Sebelum bayar kepada penjual, 'ejen' atau 'syarikat' yang anda tidak kenal, semak dulu nombor akaun bank mereka. Ia percuma dan mengambil masa kurang seminit.",
      sections: [
        {
          heading: "Cara semak akaun yang ada report",
          content:
            "1. Salin nombor akaun bank yang diberi kepada anda.\n2. Tampal di [halaman semak ScamGuards](/search). Tak perlu daftar.\n3. Jika akaun itu pernah dilaporkan, anda akan nampak jumlah laporan, berapa pelapor berasingan, jenis penipuan dan tarikh laporan.\n\nSetiap akaun yang dilaporkan juga ada halaman sendiri. Lihat semuanya di [senarai akaun bank yang dilaporkan](/check/account).\n\nLaporan di ScamGuards dihantar oleh pengguna atau disalin daripada senarai awam, dan tidak disahkan satu per satu. Tiada laporan tidak bermaksud akaun itu selamat; ia cuma bermaksud belum ada sesiapa melaporkannya di sini.",
        },
        {
          heading: "Semak juga di Semak Mule (PDRM)",
          content:
            "Semak Mule ialah portal Jabatan Siasatan Jenayah Komersial (JSJK) Polis Diraja Malaysia di [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my/). Di situ anda boleh menyemak nombor akaun bank, nombor telefon dan nama syarikat yang dikaitkan dengan laporan polis.\n\nSemak di kedua-dua tempat. Semak Mule berdasarkan laporan polis. ScamGuards mengumpul laporan orang ramai, termasuk kes yang mungkin belum dilaporkan kepada polis.",
        },
        {
          heading: "Boleh semak nama pemilik akaun bank?",
          content:
            "Boleh, sebahagiannya. Kami tidak tahu mana-mana laman awam yang memberi nama pemilik sesuatu nombor akaun, tetapi anda boleh melihatnya semasa membuat transfer:\n\n1. Dalam aplikasi bank anda, pilih transfer DuitNow, kemudian masukkan bank dan nombor akaun penerima.\n2. **Berhenti di skrin pengesahan.** Nama penerima dipaparkan sebelum anda sahkan. Terma DuitNow UOB, misalnya, menyatakan anda bertanggungjawab memastikan nama yang dipaparkan itu ialah penerima yang dimaksudkan ([UOB](https://www.uob.com.my/assets/pdf/tnc/DuitNow-tnc-bm.pdf)).\n3. Bandingkan nama itu dengan nama penjual, syarikat atau 'ejen'. **Tidak sepadan? Batalkan, jangan sahkan.**\n\nNama yang sepadan pula bukan bukti akaun itu selamat, kerana akaun keldai pun ada pemilik sebenar. Jadi semak juga nombor akaun itu.\n\nDi ScamGuards, halaman akaun memaparkan nama hanya jika sekurang-kurangnya dua pelapor berasingan memberi nama yang sama.",
        },
        {
          heading: "Apa itu akaun keldai?",
          content:
            "Akaun keldai (mule account) ialah akaun bank yang digunakan sindiket untuk menerima dan memindahkan wang hasil penipuan. Akaun itu selalunya milik orang lain yang menyewakan atau menjual akaun mereka, jadi **nama pada akaun selalunya bukan nama scammer sebenar**. Sebab itu, semak nombor akaun, bukan nama.\n\nKanun Keseksaan dipinda pada 2024 untuk menangani akaun keldai. Membenarkan orang lain menggunakan atau mengawal akaun bank anda kini satu kesalahan di bawah seksyen 424B, dan menjalankan transaksi melalui akaun tanpa tujuan yang sah ialah kesalahan di bawah seksyen 424C.\n\n**Jangan sewa, jual atau pinjamkan akaun bank, kad ATM atau perbankan internet anda kepada sesiapa**, walaupun ditawarkan bayaran atau 'kerja sambilan'. Tawaran seperti ini biasa dalam [scam kerja Telegram](/ms/scams/telegram-job-scam).\n\nAkaun anda sendiri yang disekat? Lihat [akaun bank dibekukan kerana scammer](/blog/akaun-bank-dibekukan-kerana-scammer).",
        },
        {
          heading: "Tanda akaun bank yang mencurigakan",
          content:
            "- Penjual atau syarikat minta anda bayar ke akaun atas nama individu, bukan nama syarikat\n- Nama penerima yang dipaparkan oleh aplikasi bank anda tidak sepadan dengan nama penjual atau syarikat\n- Nombor akaun bertukar setiap kali anda perlu bayar\n- Anda didesak bayar segera 'sebelum tawaran tamat'\n- Pinjaman atau kerja yang minta anda bayar dulu sebelum duit diberi (lihat [scam pinjaman](/ms/scams/loan-scam))",
        },
        {
          heading: "Cara report akaun bank scammer",
          content:
            "**Belum bayar?** [Laporkan nombor akaun itu di ScamGuards](/submit) bersama apa yang berlaku. Ia mengambil masa kira-kira dua minit, tanpa daftar. Laporan dengan keterangan yang cukup diterbitkan terus, supaya orang seterusnya yang menyemak akaun itu nampak amaran anda.\n\n**Sudah bayar?** Bank dan 997 dahulu, seperti di bawah. Kemudian buat laporan polis, dan masukkan nombor akaun, nama bank serta nama pada akaun itu. Panduan penuh, termasuk contoh laporan polis: [cara report scammer](/blog/cara-lapor-penipu-malaysia).",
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
          question: "Macam mana nak semak nama pemilik akaun bank?",
          answer:
            "Masukkan nombor akaun itu dalam aplikasi bank anda seperti mahu membuat transfer DuitNow. Nama penerima dipaparkan sebelum anda sahkan. Jika nama itu tidak sepadan dengan orang yang anda berurusan, batalkan.",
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
          heading: "How to check a bank account for reports",
          content:
            "1. Copy the bank account number you were given.\n2. Paste it into the [ScamGuards search](/search). No sign-up.\n3. If the account has been reported, you'll see how many reports there are, how many separate reporters, the scam types and the dates.\n\nEvery reported account also has its own page. Browse them in the [list of reported bank accounts](/check/account).\n\nReports on ScamGuards are user-submitted or copied from public lists, and not individually verified. No reports does not mean an account is safe; it only means nobody has reported it here yet.",
        },
        {
          heading: "Also check PDRM's Semak Mule",
          content:
            "Semak Mule is the Royal Malaysia Police Commercial Crime Investigation Department (CCID) portal at [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my/). It lets you check bank account numbers, phone numbers and company names linked to police reports.\n\nUse both. Semak Mule is built from police reports; ScamGuards collects reports from the public, including cases that may never have reached the police.",
        },
        {
          heading: "Can you check who owns a bank account?",
          content:
            "Partly. We don't know of any public website that gives you the owner of an account number, but you can see the name while making a transfer:\n\n1. In your banking app, choose a DuitNow transfer, then enter the recipient's bank and account number.\n2. **Stop at the confirmation screen.** The recipient's name is shown before you confirm. UOB's DuitNow terms, for example, say it is your responsibility to make sure the name shown is the person you mean to pay ([UOB, in Malay](https://www.uob.com.my/assets/pdf/tnc/DuitNow-tnc-bm.pdf)).\n3. Compare it with the name of the seller, company or agent. **No match? Cancel, don't confirm.**\n\nA matching name doesn't prove the account is safe either, because a mule account has a real owner too. So check the account number as well.\n\nOn ScamGuards, an account's page shows a name only when at least two separate reporters gave the same one.",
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
          heading: "How to report a scammer's bank account",
          content:
            "**Haven't paid?** [Report the account number on ScamGuards](/submit) with what happened. It takes about two minutes, with no sign-up. A report with a proper description is published straight away, so the next person who checks the account sees your warning.\n\n**Already paid?** Your bank and 997 come first, as below. Then make a police report that includes the account number, the bank and the name on the account. Full guide, with a sample police report: [how to report a scammer](/blog/how-to-report-scammer-malaysia).",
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
          question: "How can I check the name of a bank account owner in Malaysia?",
          answer:
            "Enter the account number in your banking app as if you were making a DuitNow transfer. The recipient's name is shown before you confirm. If it doesn't match the person you are dealing with, cancel.",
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
      { label: "UOB: DuitNow terms and conditions (Bahasa Melayu)", url: "https://www.uob.com.my/assets/pdf/tnc/DuitNow-tnc-bm.pdf" },
    ],
    outsideHosts: ["www.uob.com.my"],
  },
  {
    slug: "nombor-tidak-dikenali",
    linkTitle: "Siapa call saya? Semak nombor tidak dikenali",
    linkDescription:
      "Got a call or WhatsApp from a number you don't know? Check whether it has been reported, and the signs of a scam call.",
    linkDescriptionMs:
      "Dapat panggilan atau WhatsApp daripada nombor yang tidak dikenali? Semak sama ada ia pernah dilaporkan, dan kenali tanda panggilan scam.",
    metaTitle: "Siapa Call Saya? Semak Nombor Tidak Dikenali | ScamGuards",
    metaDescription:
      "Dapat panggilan atau WhatsApp dari nombor tidak dikenali? Semak sama ada ia pernah dilaporkan scammer. Who called me in Malaysia? Check the number free.",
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
            "- Pemanggil mendakwa dari polis, mahkamah, bank, LHDN atau Bank Negara, dan berkata anda terlibat dalam kes\n- Anda diminta pindahkan wang ke 'akaun selamat' atau 'akaun simpanan'\n- Anda diminta beri nombor TAC, OTP, kata laluan atau butiran kad\n- Anda diminta rahsiakan panggilan itu daripada keluarga atau bank\n- Anda didesak bertindak segera, atau diugut dengan tangkapan\n\nBank Negara Malaysia menyatakan ia tidak akan sekali-kali meminta orang ramai memindahkan wang untuk 'simpanan selamat'. Panggilan seperti ini ialah [Macau scam](/ms/scams/macau-scam).",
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
  {
    slug: "semak-mule-vs-scamguards",
    linkTitle: "Semak Mule vs ScamGuards vs PenipuMY vs Whoscall",
    linkDescription:
      "Which scam checker to use in Malaysia: what each one checks, where its reports come from, and what it misses.",
    linkDescriptionMs:
      "Laman semak scammer mana patut anda guna: apa yang disemak, dari mana laporannya datang, dan apa yang ia tidak liputi.",
    metaTitle: "Semak Mule vs PenipuMY vs Whoscall vs ScamGuards",
    metaDescription:
      "Laman semak scammer mana patut anda guna? Which scam checker to use in Malaysia: what each one checks, where its reports come from, and its limits.",
    keywords: [
      "semak mule",
      "laman semak scammer",
      "semak scammer malaysia",
      "scam checker malaysia",
      "best scam checker malaysia",
      "penipumy",
      "whoscall malaysia",
      "alternative semak mule",
    ],
    updatedAt: "2026-12-24",
    ms: {
      h1: "Semak Mule, ScamGuards, PenipuMY atau Whoscall: mana satu patut anda guna?",
      intro:
        "Mulakan dengan Semak Mule, kerana ia milik polis. Kemudian semak nombor yang sama di ScamGuards atau PenipuMY, yang mengumpul laporan orang ramai. Pasang Whoscall jika anda mahu amaran semasa telefon berbunyi. Tiada satu pun yang ada semua scammer.",
      sections: [
        {
          heading: "Perbandingan ringkas",
          content:
            "**Untuk makluman anda: halaman ini ditulis oleh ScamGuards**, salah satu laman yang dibandingkan. Maklumat tentang yang lain diambil daripada laman mereka sendiri dan laporan berita pada 24 Disember 2026, dan mungkin sudah berubah.",
          table: {
            caption: "Empat cara semak scammer di Malaysia, 24 Disember 2026",
            columns: ["", "Semak Mule", "ScamGuards", "PenipuMY", "Whoscall"],
            rows: [
              ["Dikendalikan oleh", "Jabatan Siasatan Jenayah Komersial, PDRM", "Projek bebas (laman ini)", "Laman komuniti", "Gogolook, sebuah syarikat"],
              ["Boleh semak", "Nombor telefon, akaun bank, nama syarikat", "Nombor telefon, akaun bank, e-mel", "Nombor telefon, akaun bank, username, syarikat, pautan", "Nombor telefon, pautan, tangkapan skrin"],
              ["Sumber maklumat", "Laporan polis", "Laporan pengguna dan senarai awam", "Laporan komuniti, Semak Mule, senarai BNM dan data caller ID", "Pangkalan data sendiri dan data Semak Mule"],
              ["Perlu akaun atau aplikasi?", "Tidak", "Tidak", "Carian tidak; profil penuh perlu akaun percuma", "Ya, pasang aplikasi"],
              ["Kos", "Percuma", "Percuma", "Percuma", "Percuma, dengan pelan premium berbayar"],
              ["Kelemahan utama", "Hanya kes yang sampai kepada polis", "Pangkalan data masih kecil", "Perlu daftar untuk butiran penuh", "Tidak menyemak akaun bank"],
            ],
          },
        },
        {
          heading: "Bila guna Semak Mule",
          content:
            "**Setiap kali, sebelum transfer.** [Semak Mule](https://semakmule.rmp.gov.my/) ialah portal rasmi polis, dan MyGOV mengesyorkannya untuk menyemak nombor telefon, akaun bank atau nama syarikat.\n\nHadnya: ia bergantung kepada laporan polis. Jika mangsa belum membuat laporan, akaun itu tidak akan muncul.",
        },
        {
          heading: "Bila guna ScamGuards",
          content:
            "**Untuk semakan kedua yang cepat, atau untuk melihat apa yang berlaku.** Setiap nombor, akaun atau e-mel yang dilaporkan ada halaman sendiri yang boleh dibuka tanpa mendaftar. Halaman itu menyatakan jenis scam, bilangan pelapor berasingan, dan sama ada laporan itu disalin daripada senarai awam.\n\nHadnya: kami masih kecil. Pada 24 Disember 2026, kira-kira 120 nombor, akaun dan e-mel ada halaman di sini, dan lebih separuh disalin daripada senarai awam. Laporan tidak disahkan satu per satu. [Semak sekarang](/search).",
        },
        {
          heading: "Bila guna PenipuMY",
          content:
            "**Untuk semak username media sosial, syarikat atau pautan.** [PenipuMY](https://penipu.my/) menerima lebih banyak jenis maklumat daripada kami. Ia menunjukkan padanan Semak Mule bersama laporan komuniti, dan ada aplikasi Android dengan caller ID.\n\nHadnya: carian adalah percuma, tetapi profil penuh dan beberapa alat memerlukan akaun percuma.",
        },
        {
          heading: "Bila guna Whoscall",
          content:
            "**Untuk panggilan, bukan pembayaran.** [Whoscall](https://whoscall.com/en) memaparkan amaran semasa telefon berbunyi. Sejak 2023 ia menggunakan data Semak Mule melalui kerjasama dengan polis ([Lowyat.NET](https://www.lowyat.net/2023/291717/police-whoscall-online-scams/)).\n\nHadnya: ia sebuah aplikasi yang perlu dipasang, dan laman webnya tidak menyenaraikan semakan akaun bank.",
        },
        {
          heading: "Jika tiada rekod di mana-mana",
          content:
            "Ia tidak bermakna selamat. Scammer kerap menukar nombor dan akaun. Bayar melalui checkout platform atau semasa berjumpa, dan jangan layan sesiapa yang mendesak anda.\n\nSudah bayar? Telefon talian penipuan bank anda dan **997** dengan segera. MyGOV menyatakan talian itu beroperasi setiap hari, 24 jam. Kemudian ikut [cara report scammer](/blog/cara-lapor-penipu-malaysia).",
        },
      ],
      faqs: [
        {
          question: "Apakah laman terbaik untuk semak scammer di Malaysia?",
          answer:
            "Mulakan dengan Semak Mule, portal rasmi PDRM, untuk nombor telefon dan akaun bank. Kemudian semak di laman komuniti seperti ScamGuards atau PenipuMY, kerana ada kes yang tidak dilaporkan kepada polis.",
        },
        {
          question: "Adakah ScamGuards sebahagian daripada polis atau Semak Mule?",
          answer:
            "Tidak. ScamGuards ialah projek bebas dan tiada kaitan dengan PDRM, Bank Negara Malaysia atau Semak Mule.",
        },
        {
          question: "Tiada rekod di Semak Mule. Selamat ke untuk bayar?",
          answer:
            "Belum tentu. Ia cuma bermakna tiada padanan ditemui di situ. Semak di tempat lain juga, dan bayar dengan cara yang melindungi anda.",
        },
      ],
    },
    en: {
      h1: "Semak Mule, ScamGuards, PenipuMY or Whoscall: which scam checker should you use?",
      intro:
        "Start with Semak Mule, because the police run it. Then look up the same number on ScamGuards or PenipuMY, which collect reports from the public. Install Whoscall if you want a warning while your phone is ringing. None of them has every scammer.",
      sections: [
        {
          heading: "The four compared",
          content:
            "**Please note: this page is written by ScamGuards**, one of the sites compared. What it says about the others comes from their own websites and news reports on 24 December 2026, and may have changed since.",
          table: {
            caption: "Four ways to check a scammer in Malaysia, 24 December 2026",
            columns: ["", "Semak Mule", "ScamGuards", "PenipuMY", "Whoscall"],
            rows: [
              ["Run by", "Commercial Crime Investigation Department, PDRM", "An independent project (this site)", "A community site", "Gogolook, a company"],
              ["What you can check", "Phone number, bank account, company name", "Phone number, bank account, email", "Phone number, bank account, username, company, link", "Phone number, link, screenshot"],
              ["Where its information comes from", "Police reports", "User reports and public lists", "Community reports, Semak Mule, BNM alerts and caller ID data", "Its own database and Semak Mule data"],
              ["Account or app needed?", "No", "No", "Not to search; full profiles need a free account", "Yes, install the app"],
              ["Cost", "Free", "Free", "Free", "Free, with a paid premium plan"],
              ["Main weakness", "Only cases that reached the police", "Our database is still small", "Sign-up needed for full details", "Does not check bank accounts"],
            ],
          },
        },
        {
          heading: "When to use Semak Mule",
          content:
            "**Every time, before you transfer.** [Semak Mule](https://semakmule.rmp.gov.my/) is the official police portal, and MyGOV recommends it for checking a phone number, bank account or company name.\n\nIts limit: it depends on police reports. If the victims have not made one yet, the account won't show up.",
        },
        {
          heading: "When to use ScamGuards",
          content:
            "**For a quick second check, or to see what happened.** Every reported number, account or email has its own page that you can open without signing up. It shows the type of scam, how many separate people reported it, and whether the entry was copied from a public list.\n\nOur limit: we are small. On 24 December 2026, about 120 numbers, accounts and emails had a page here, and more than half were copied from public lists. Reports are not individually verified. [Check one now](/search).",
        },
        {
          heading: "When to use PenipuMY",
          content:
            "**To check a social media username, a company or a link.** [PenipuMY](https://penipu.my/) accepts more kinds of details than we do. It shows Semak Mule matches next to community reports, and has an Android app with caller ID.\n\nIts limit: searching is free, but full profiles and some tools need a free account.",
        },
        {
          heading: "When to use Whoscall",
          content:
            "**For calls, not payments.** [Whoscall](https://whoscall.com/en) shows a warning while the phone is ringing. Since 2023 it has used Semak Mule data through a partnership with the police ([Lowyat.NET](https://www.lowyat.net/2023/291717/police-whoscall-online-scams/)).\n\nIts limit: it is an app you have to install, and its website does not list bank account checks.",
        },
        {
          heading: "If nothing comes up anywhere",
          content:
            "That does not mean it is safe. Scammers change numbers and accounts often. Pay through a platform's checkout or when you meet, and walk away from anyone who rushes you.\n\nAlready paid? Call your bank's fraud line and **997** straight away. MyGOV lists the line as open daily, 24 hours. Then follow [how to report a scammer](/blog/how-to-report-scammer-malaysia).",
        },
      ],
      faqs: [
        {
          question: "What is the best website to check a scammer in Malaysia?",
          answer:
            "Start with Semak Mule, PDRM's official portal, for phone numbers and bank accounts. Then check a community site such as ScamGuards or PenipuMY, because some cases are never reported to the police.",
        },
        {
          question: "Is ScamGuards part of the police or Semak Mule?",
          answer:
            "No. ScamGuards is an independent project with no link to PDRM, Bank Negara Malaysia or Semak Mule.",
        },
        {
          question: "Semak Mule shows no record. Is it safe to pay?",
          answer:
            "Not necessarily. It only means no match was found there. Check elsewhere too, and pay in a way that protects you.",
        },
      ],
    },
    sources: [
      { label: "PDRM: Semak Mule", url: SEMAK_MULE },
      { label: "MyGOV: cybersecurity and scams", url: "https://www.malaysia.gov.my/en/categories/safety-and-community/cybersecurity" },
      { label: "MyGOV: NSRC 997 hotline", url: NSRC_MYGOV },
      { label: "PenipuMY", url: "https://penipu.my/" },
      { label: "Whoscall", url: "https://whoscall.com/en" },
      { label: "Lowyat.NET (Jan 2023): police partner with Whoscall", url: "https://www.lowyat.net/2023/291717/police-whoscall-online-scams/" },
    ],
    outsideHosts: ["penipu.my", "whoscall.com", "www.lowyat.net"],
  },
];

export function getLandingPage(slug: string): LandingPage | undefined {
  return LANDING_PAGES.find((p) => p.slug === slug);
}
