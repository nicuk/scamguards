import { bankHotlineList } from "@/lib/bank-hotlines";
import type { CheckType } from "@/lib/utils/check-url";

/**
 * Bilingual landing pages for searches the site had no page for (Search
 * Console, Sep and Dec 2026): checking a bank account / akaun keldai, and
 * "who called me" / nombor tidak dikenali; and the other sites that check
 * scammers, written from what each one says on its own site on the date the
 * page gives.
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
  /** Show a box under the introduction that checks one of these right there. */
  checkForm?: "account";
  /**
   * List the newest identifiers of this type with an active report, live from
   * the database. The route must also `export const revalidate`, and
   * lib/check-page-cache.ts clears it after a moderator's change.
   */
  reportedList?: CheckType;
}

const SEMAK_MULE = "https://semakmule.rmp.gov.my/";
const NSRC_MYGOV = "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline";
const BNM_ALERT_LIST = "https://www.bnm.gov.my/financial-consumer-alert-list";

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
      "Cek akaun bank scammer sebelum transfer: tampal nombor akaun, semak di Semak Mule PDRM, lihat nama pemilik. Percuma. Check a bank account for scam reports.",
    keywords: [
      "semak akaun bank scammer",
      "semak akaun bank pdrm",
      "semak akaun keldai",
      "akaun keldai",
      "akaun scammer check",
      "no akaun scammer",
      "check scammer bank account malaysia",
      "semak nombor akaun penipu",
      "cek akaun bank scammer",
      "semak akaun yang ada report",
      "semak pemilik akaun bank",
      "mule account malaysia",
    ],
    checkForm: "account",
    reportedList: "account",
    updatedAt: "2026-12-31",
    ms: {
      h1: "Semak akaun bank scammer sebelum anda transfer",
      intro:
        "Untuk semak akaun bank scammer, tampal nombor akaun di kotak ScamGuards di bawah, semak nombor yang sama di Semak Mule PDRM, dan lihat nama penerima dalam aplikasi bank anda sebelum sahkan transfer. Ketiga-tiganya percuma.",
      sections: [
        {
          heading: "Tiga cara semak akaun scammer",
          content:
            "Satu semakan tidak mencukupi, kerana setiap cara menunjukkan perkara yang berbeza. Guna ketiga-tiganya sebelum bayar kepada penjual, 'ejen' atau 'syarikat' yang anda tidak kenal.\n\n**Sudah transfer kepada scammer?** Telefon bank anda dan **997** sekarang. Nombor talian bank ada di bahagian akhir panduan ini.",
          table: {
            caption: "Tiga cara semak akaun bank scammer, dan had setiap satu",
            columns: ["Cara", "Apa yang anda nampak", "Hadnya"],
            rows: [
              ["1. ScamGuards", "Bilangan laporan, sumber berasingan, jenis scam dan tarikh", "Pangkalan data masih kecil; laporan tidak disahkan satu per satu"],
              ["2. Semak Mule PDRM", "Sama ada akaun itu ada dalam laporan polis", "Hanya kes yang sampai kepada polis"],
              ["3. Skrin DuitNow dalam aplikasi bank", "Nama pemilik akaun, sebelum anda sahkan", "Nama yang sepadan tidak bermakna akaun itu selamat"],
            ],
          },
        },
        {
          heading: "Cara 1: semak akaun yang ada report di ScamGuards",
          content:
            "1. Salin nombor akaun bank yang diberi kepada anda.\n2. Tampal di kotak di bahagian atas halaman ini, atau di [halaman semak](/search). Nombor akaun sahaja: tak perlu pilih bank, tak perlu daftar.\n3. Jika no akaun itu pernah dilaporkan, anda akan nampak jumlah laporan, berapa sumber berasingan, jenis penipuan dan bila laporan itu dimasukkan.\n\nSetiap akaun yang dilaporkan juga ada halaman sendiri. Lihat semuanya di [senarai akaun bank yang dilaporkan](/check/account).\n\nLaporan di ScamGuards dihantar oleh pengguna atau disalin daripada senarai awam, dan tidak disahkan satu per satu. Tiada laporan tidak bermaksud akaun itu selamat; ia cuma bermaksud belum ada sesiapa melaporkannya di sini.",
        },
        {
          heading: "Cara 2: semak akaun bank di Semak Mule PDRM",
          content:
            "1. Buka [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my/), portal Jabatan Siasatan Jenayah Komersial (JSJK) Polis Diraja Malaysia.\n2. Di bawah **Semak Akaun yang ada Report**, pilih kategori **No Akaun Bank**.\n3. Masukkan nombor akaun, taip perkataan dalam imej, kemudian tekan **Semak**.\n\nPortal itu juga menyemak nombor telefon dan nama syarikat. Pada 31 Disember 2026, ia menyatakan 288,239 akaun bank penipu telah direkodkan.\n\nSemak di kedua-dua tempat. Semak Mule berdasarkan laporan polis. ScamGuards mengumpul laporan orang ramai, termasuk kes yang mungkin belum dilaporkan kepada polis. Mahu semak di tempat lain juga? Lihat [laman semak scammer selain Semak Mule](/semak-mule-vs-scamguards).",
        },
        {
          heading: "Cara 3: semak nama pemilik akaun bank",
          content:
            "Kami tidak tahu mana-mana laman awam yang memberi nama pemilik sesuatu nombor akaun, tetapi aplikasi bank anda menunjukkannya semasa membuat transfer:\n\n1. Dalam aplikasi bank anda, pilih transfer DuitNow, kemudian masukkan bank dan nombor akaun penerima.\n2. **Berhenti di skrin pengesahan.** Nama penerima dipaparkan sebelum anda sahkan. Terma DuitNow UOB, misalnya, menyatakan anda bertanggungjawab memastikan nama yang dipaparkan itu ialah penerima yang dimaksudkan ([UOB](https://www.uob.com.my/assets/pdf/tnc/DuitNow-tnc-bm.pdf)).\n3. Bandingkan nama itu dengan nama penjual, syarikat atau 'ejen'. **Tidak sepadan? Batalkan, jangan sahkan.**\n\nNama yang sepadan pula bukan bukti akaun itu selamat, kerana akaun keldai pun ada pemilik sebenar. Jadi semak juga nombor akaun itu.\n\nDi ScamGuards, halaman akaun memaparkan nama hanya jika sekurang-kurangnya dua pelapor berasingan memberi nama yang sama.",
        },
        {
          heading: "Tanda akaun bank yang mencurigakan",
          content:
            "- Penjual atau syarikat minta anda bayar ke akaun atas nama individu, bukan nama syarikat\n- Nama penerima yang dipaparkan oleh aplikasi bank anda tidak sepadan dengan nama penjual atau syarikat\n- Nombor akaun bertukar setiap kali anda perlu bayar\n- Anda didesak bayar segera 'sebelum tawaran tamat'\n- Pinjaman atau kerja yang minta anda bayar dulu sebelum duit diberi (lihat [scam pinjaman](/ms/scams/loan-scam))",
        },
        {
          heading: "Apa itu akaun keldai?",
          content:
            "Akaun keldai (mule account) ialah akaun bank yang digunakan sindiket untuk menerima dan memindahkan wang hasil penipuan. Akaun itu selalunya milik orang lain yang menyewakan atau menjual akaun mereka, jadi **nama pada akaun selalunya bukan nama scammer sebenar**. Sebab itu, semak nombor akaun, bukan nama.\n\nKanun Keseksaan dipinda pada 2024 untuk menangani akaun keldai. Membenarkan orang lain menggunakan atau mengawal akaun bank anda kini satu kesalahan di bawah seksyen 424B, dan menjalankan transaksi melalui akaun tanpa tujuan yang sah ialah kesalahan di bawah seksyen 424C.\n\n**Jangan sewa, jual atau pinjamkan akaun bank, kad ATM atau perbankan internet anda kepada sesiapa**, walaupun ditawarkan bayaran atau 'kerja sambilan'. Tawaran seperti ini biasa dalam [scam kerja Telegram](/ms/scams/telegram-job-scam).\n\nAkaun anda sendiri yang disekat? Lihat [akaun bank dibekukan kerana scammer](/blog/akaun-bank-dibekukan-kerana-scammer).",
        },
        {
          heading: "Cara report akaun bank scammer",
          content:
            "**Belum bayar?** [Laporkan nombor akaun itu di ScamGuards](/submit) bersama apa yang berlaku. Ia mengambil masa kira-kira dua minit, tanpa daftar. Laporan dengan keterangan yang cukup diterbitkan terus, supaya orang seterusnya yang menyemak akaun itu nampak amaran anda.\n\n**Sudah bayar?** Bank dan 997 dahulu, seperti di bawah. Kemudian buat laporan polis, dan masukkan nombor akaun, nama bank serta nama pada akaun itu. Panduan penuh, termasuk contoh laporan polis: [cara report scammer](/blog/cara-lapor-penipu-malaysia).",
        },
        {
          heading: "Sudah transfer? Buat ini segera",
          content: `1. **Telefon talian penipuan bank anda** dan minta transaksi itu disekat.\n2. **Telefon 997**, Pusat Respons Scam Kebangsaan (NSRC). Portal rasmi kerajaan MyGOV menyatakan talian ini beroperasi setiap hari, 24 jam, dan menasihatkan mangsa menelefon dalam tempoh 24 jam selepas sedar ditipu supaya akaun dan transaksi boleh disekat.\n3. Buat laporan polis di balai polis berhampiran.\n4. Simpan bukti: resit transfer, nombor akaun penerima, tangkapan skrin perbualan.\n5. [Laporkan akaun itu di ScamGuards](/submit) supaya orang seterusnya yang menyemak nampak amaran.\n\nPemulihan wang tidak dijamin, tetapi laporan yang cepat memberi peluang terbaik.\n\n**Talian penipuan bank:**\n\n${bankHotlineList("ms")}`,
        },
      ],
      faqs: [
        {
          question: "Di mana nak check akaun scammer?",
          answer:
            "Di tiga tempat: ScamGuards untuk laporan orang ramai, Semak Mule PDRM (semakmule.rmp.gov.my) untuk laporan polis, dan skrin DuitNow dalam aplikasi bank anda untuk nama pemilik akaun. Ketiga-tiganya percuma.",
        },
        {
          question: "Perlu tahu nama bank untuk semak no akaun scammer?",
          answer:
            "Tidak. Di ScamGuards dan di Semak Mule, anda masukkan nombor akaun sahaja. Nama bank hanya diperlukan semasa membuat transfer DuitNow.",
        },
        {
          question: "Bagaimana nak tahu akaun bank itu milik scammer?",
          answer:
            "Jika nombor akaun itu pernah dilaporkan di ScamGuards atau ada di Semak Mule PDRM, berhenti dan jangan bayar. Jika tiada rekod, ia belum bermaksud selamat, jadi perhatikan tanda lain: nama penerima tidak sepadan, akaun atas nama individu, atau anda didesak bayar segera.",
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
        "To check a scammer's bank account in Malaysia, paste the account number into the ScamGuards box at the top of this page, look up the same number on PDRM's Semak Mule, and read the recipient's name in your banking app before you confirm the transfer. All three are free.",
      sections: [
        {
          heading: "Three ways to check a bank account",
          content:
            "One check is not enough, because each one shows something different. Use all three before you pay a seller, agent or 'company' you don't know.\n\n**Already transferred to a scammer?** Call your bank and **997** now. The banks' numbers are at the end of this guide.",
          table: {
            caption: "Three ways to check a scammer's bank account, and what each one misses",
            columns: ["Check", "What you see", "Its limit"],
            rows: [
              ["1. ScamGuards", "How many reports, separate sources, the type of scam and the dates", "The database is still small; reports are not individually verified"],
              ["2. PDRM's Semak Mule", "Whether the account is in police reports", "Only cases that reached the police"],
              ["3. The DuitNow screen in your banking app", "The account owner's name, before you confirm", "A matching name doesn't prove the account is safe"],
            ],
          },
        },
        {
          heading: "1. Check the account on ScamGuards",
          content:
            "1. Copy the bank account number you were given.\n2. Paste it into the box at the top of this page, or into the [ScamGuards search](/search). The number alone is enough: no bank to pick, no sign-up.\n3. If the account has been reported, you'll see how many reports there are, how many separate sources, the scam types and when they were added.\n\nEvery reported account also has its own page. Browse them in the [list of reported bank accounts](/check/account).\n\nReports on ScamGuards are user-submitted or copied from public lists, and not individually verified. No reports does not mean an account is safe; it only means nobody has reported it here yet.",
        },
        {
          heading: "2. Check the account on PDRM's Semak Mule",
          content:
            "1. Open [semakmule.rmp.gov.my](https://semakmule.rmp.gov.my/), the Royal Malaysia Police Commercial Crime Investigation Department (CCID) portal.\n2. Under **Semak Akaun yang ada Report**, choose the category **No Akaun Bank**.\n3. Enter the account number, type the word shown in the picture, then press **Semak**.\n\nThe portal also checks phone numbers and company names. On 31 December 2026 it said it had 288,239 scammer bank accounts on record.\n\nUse both. Semak Mule is built from police reports; ScamGuards collects reports from the public, including cases that may never have reached the police. To check elsewhere too, see [websites to check a scammer besides Semak Mule](/semak-mule-vs-scamguards).",
        },
        {
          heading: "3. Check who owns the bank account",
          content:
            "We don't know of any public website that gives you the owner of an account number, but your banking app shows the name while you make a transfer:\n\n1. In your banking app, choose a DuitNow transfer, then enter the recipient's bank and account number.\n2. **Stop at the confirmation screen.** The recipient's name is shown before you confirm. UOB's DuitNow terms, for example, say it is your responsibility to make sure the name shown is the person you mean to pay ([UOB, in Malay](https://www.uob.com.my/assets/pdf/tnc/DuitNow-tnc-bm.pdf)).\n3. Compare it with the name of the seller, company or agent. **No match? Cancel, don't confirm.**\n\nA matching name doesn't prove the account is safe either, because a mule account has a real owner too. So check the account number as well.\n\nOn ScamGuards, an account's page shows a name only when at least two separate reporters gave the same one.",
        },
        {
          heading: "Signs a bank account is suspicious",
          content:
            "- A seller or company asks you to pay a personal account instead of a company account\n- The recipient name your banking app shows doesn't match the seller or company\n- The account number changes every time you need to pay\n- You are pushed to pay now 'before the offer ends'\n- A loan or job asks you to pay before you receive anything (see [loan scams](/scams/loan-scam))",
        },
        {
          heading: "What is a mule account (akaun keldai)?",
          content:
            "A mule account is a bank account that a syndicate uses to receive and move scam money. It usually belongs to someone else who rented or sold it, so **the name on the account is often not the scammer's**. Check the account number, not the name.\n\nThe Penal Code was amended in 2024 to target mule accounts. Letting someone else use or control your bank account is now an offence under section 424B, and carrying out transactions through an account with no legitimate purpose is an offence under section 424C.\n\n**Never rent, sell or lend your bank account, ATM card or online banking to anyone**, even for pay or a 'part-time job'. Offers like that are common in [Telegram job scams](/scams/telegram-job-scam).",
        },
        {
          heading: "How to report a scammer's bank account",
          content:
            "**Haven't paid?** [Report the account number on ScamGuards](/submit) with what happened. It takes about two minutes, with no sign-up. A report with a proper description is published straight away, so the next person who checks the account sees your warning.\n\n**Already paid?** Your bank and 997 come first, as below. Then make a police report that includes the account number, the bank and the name on the account. Full guide, with a sample police report: [how to report a scammer](/blog/how-to-report-scammer-malaysia).",
        },
        {
          heading: "Already transferred? Do this now",
          content: `1. **Call your bank's fraud line** and ask them to stop the transaction.\n2. **Call 997**, the National Scam Response Centre (NSRC). The official MyGOV portal says the line runs daily, 24 hours, and advises calling within 24 hours of discovering the scam so that accounts and transactions can be blocked.\n3. Make a police report at the nearest police station.\n4. Keep evidence: the transfer receipt, the account number you paid, screenshots of the chat.\n5. [Report the account on ScamGuards](/submit) so the next person who checks it sees the warning.\n\nRecovery is never guaranteed, but a fast report gives you the best chance.\n\n**Bank fraud lines:**\n\n${bankHotlineList("en")}`,
        },
      ],
      faqs: [
        {
          question: "Where can I check a scammer's bank account in Malaysia?",
          answer:
            "In three places: ScamGuards for reports from the public, PDRM's Semak Mule (semakmule.rmp.gov.my) for police reports, and the DuitNow screen in your banking app for the account owner's name. All three are free.",
        },
        {
          question: "How do I know if a bank account belongs to a scammer?",
          answer:
            "If the account number has been reported on ScamGuards or appears on PDRM's Semak Mule, stop and don't pay. If there's no record, that is not proof it's safe, so watch for the other signs: the recipient's name doesn't match, the account is a personal one, or you are being rushed.",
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
      { label: "Bank Negara Malaysia: Financial Consumer Alert List", url: BNM_ALERT_LIST },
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
    updatedAt: "2026-12-31",
    ms: {
      h1: "Siapa call saya? Semak nombor tidak dikenali",
      intro:
        "Panggilan atau mesej dari nombor yang anda tidak kenal tidak semestinya penipuan. Tetapi sebelum anda telefon balik, kongsi apa-apa maklumat atau buat bayaran, semak dulu nombor itu.",
      sections: [
        {
          heading: "Semak nombor itu dalam 10 saat",
          content:
            "1. Salin nombor yang menelefon atau menghantar mesej kepada anda.\n2. Tampal di [halaman semak ScamGuards](/search). Apa-apa format boleh: 012-345 6789, 0123456789 atau +60123456789.\n3. Jika nombor itu pernah dilaporkan, anda akan nampak jumlah laporan, berapa sumber berasingan, jenis penipuan dan tarikh laporan.\n\nSetiap nombor yang dilaporkan ada halaman sendiri. Lihat semuanya di [senarai nombor telefon yang dilaporkan](/check/phone). Laporan dihantar oleh pengguna atau disalin daripada senarai awam, dan tidak disahkan satu per satu.\n\nAnda juga boleh semak nombor telefon di [Semak Mule](https://semakmule.rmp.gov.my/), portal Jabatan Siasatan Jenayah Komersial PDRM, yang menyemak nombor telefon, akaun bank dan nama syarikat berdasarkan laporan polis.",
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
            "1. Copy the number that called or messaged you.\n2. Paste it into the [ScamGuards search](/search). Any format works: 012-345 6789, 0123456789 or +60123456789.\n3. If the number has been reported, you'll see how many reports there are, how many separate sources, the scam types and the dates.\n\nEvery reported number has its own page. Browse them in the [list of reported phone numbers](/check/phone). Reports are user-submitted or copied from public lists, and not individually verified.\n\nYou can also check a phone number on [Semak Mule](https://semakmule.rmp.gov.my/), the Royal Malaysia Police Commercial Crime Investigation Department portal, which checks phone numbers, bank accounts and company names against police reports.",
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
    linkTitle: "Laman semak scammer selain Semak Mule",
    linkDescription:
      "Websites to check a scammer in Malaysia besides Semak Mule: what each one checks, where its reports come from, and what it misses.",
    linkDescriptionMs:
      "SiapaCall, SemakCall, SemakScam, PenipuMY dan lain-lain: apa yang setiap laman semak, dari mana maklumatnya, dan hadnya.",
    metaTitle: "Website Semak Scammer Selain Semak Mule | ScamGuards",
    metaDescription:
      "Nombor telefon, akaun bank atau syarikat: laman mana untuk semak scammer selain Semak Mule. Websites to check a scammer in Malaysia besides Semak Mule.",
    keywords: [
      "website semak scammer selain semak mule",
      "laman web semak scammer",
      "semak scammer malaysia",
      "semak mule alternative",
      "scam checker malaysia",
      "best scam checker malaysia",
      "semak mule vs penipumy",
      "siapacall",
      "semakscam",
      "whoscall malaysia",
    ],
    updatedAt: "2026-12-31",
    ms: {
      h1: "Laman web semak scammer selain Semak Mule",
      intro:
        "Selain Semak Mule PDRM, ada beberapa laman percuma untuk semak scammer di Malaysia. Untuk nombor telefon: SiapaCall atau SemakCall. Untuk akaun bank: SemakScam, PenipuMY atau ScamGuards. Untuk syarikat pelaburan: senarai amaran Bank Negara dan Suruhanjaya Sekuriti. Mulakan dengan Semak Mule, kemudian semak sekurang-kurangnya satu lagi, kerana tiada satu laman pun yang ada semua scammer.",
      sections: [
        {
          heading: "Perbandingan ringkas",
          content:
            "**Untuk makluman anda: halaman ini ditulis oleh ScamGuards**, salah satu laman dalam senarai ini. Maklumat tentang yang lain diambil daripada laman mereka sendiri dan satu laporan berita, dibaca pada 31 Disember 2026, dan mungkin sudah berubah. Semuanya boleh digunakan secara percuma; Whoscall juga ada pelan berbayar.",
          table: {
            caption: "Laman dan aplikasi untuk semak scammer di Malaysia, 31 Disember 2026",
            columns: ["Laman", "Boleh semak", "Sumber maklumat", "Perlu daftar?"],
            rows: [
              ["Semak Mule (PDRM)", "Akaun bank, nombor telefon, nama syarikat", "Laporan polis", "Tidak"],
              ["SiapaCall", "Nombor telefon", "Laporan pengguna, dan nombor rasmi yang disemak editornya", "Tidak"],
              ["SemakCall", "Nombor telefon", "Direktori nombor rasmi, laporan pengguna dan amaran awam", "Tidak"],
              ["Whoscall", "Nombor telefon, pautan, tangkapan skrin", "Pangkalan data sendiri; data Semak Mule (kerjasama 2023)", "Perlu pasang aplikasi"],
              ["SemakScam", "Nama syarikat, laman web, akaun bank, nombor telefon", "Semak Mule, senarai amaran Bank Negara dan SC", "Tidak"],
              ["PenipuMY", "Nombor telefon, akaun bank, username, syarikat, pautan", "Laporan pengguna; Semak Mule dan caller ID untuk ahli", "Carian tidak; butiran penuh ya (percuma)"],
              ["ScamGuards (laman ini)", "Nombor telefon, akaun bank, e-mel", "Laporan pengguna, senarai awam dan amaran yang diterbitkan", "Tidak"],
              ["Senarai amaran Bank Negara", "Nama syarikat atau skim kewangan", "Bank Negara Malaysia", "Tidak"],
              ["Senarai amaran SC", "Nama syarikat atau individu pelaburan", "Suruhanjaya Sekuriti Malaysia (SC)", "Tidak"],
              ["JagaShield", "Teks mesej, invois, permintaan bayaran", "AI, corak scam yang diketahui dan senarai amaran rasmi", "Tidak"],
            ],
          },
        },
        {
          heading: "Untuk nombor telefon: siapa yang call?",
          content:
            "- **[SiapaCall](https://siapacall.my/)**: baca apa yang orang lain kata tentang panggilan daripada nombor itu, sama ada scam, kurier, telemarketing atau pemungut hutang. Menyemak dan melapor tidak memerlukan akaun.\n- **[SemakCall](https://semakcall.my/)**: lihat sama ada nombor itu talian rasmi bank, kurier atau agensi kerajaan, dan apa yang dilaporkan oleh orang lain. Tiada aplikasi atau log masuk.\n- **[Whoscall](https://whoscall.com/en)**: aplikasi caller ID. Ia mengenal pasti nombor yang tidak dikenali semasa panggilan masuk dan boleh menyekat panggilan scam. Pada 2023, polis mengumumkan kerjasama supaya ia menggunakan data Semak Mule ([Lowyat.NET](https://www.lowyat.net/2023/291717/police-whoscall-online-scams/)).\n\nKetiga-tiganya untuk panggilan, bukan akaun bank. Tak pasti panggilan itu scam atau tidak? Lihat [tanda panggilan penipuan](/nombor-tidak-dikenali).",
        },
        {
          heading: "Untuk akaun bank, sebelum anda transfer",
          content:
            "- **[SemakScam](https://semakscam.com/)**: tampal nama syarikat, laman web, nombor akaun, nombor telefon atau seluruh mesej. Satu carian menyemak Semak Mule serta senarai amaran Bank Negara dan SC. Ia projek bebas, bukan agensi kerajaan.\n- **[PenipuMY](https://penipu.my/)**: menerima juga username media sosial dan pautan. Sesiapa boleh mencari dan melihat ringkasan laporan. Profil penuh, carian Semak Mule dan caller ID di situ memerlukan akaun percuma.\n- **[ScamGuards](/search)** (laman ini): nombor telefon, akaun bank atau e-mel. Setiap satu yang dilaporkan ada halaman sendiri dengan jenis scam, bilangan laporan dan sumbernya, tanpa perlu mendaftar.\n\n**Had kami:** pangkalan data ScamGuards masih kecil. Pada 31 Disember 2026, kira-kira 160 nombor, akaun dan e-mel ada halaman di sini, dan lebih separuh disalin daripada senarai awam atau amaran yang diterbitkan. Laporan tidak disahkan satu per satu.\n\nLangkah penuh sebelum bayar: [semak akaun bank scammer](/semak-akaun-bank-scammer).",
        },
        {
          heading: "Untuk syarikat pelaburan",
          content:
            "- **[Senarai amaran Bank Negara Malaysia](https://www.bnm.gov.my/financial-consumer-alert-list)**: syarikat dan skim yang dikenal pasti tidak diberi kebenaran oleh Bank Negara. Ada 692 entri pada 31 Disember 2026.\n- **[Senarai amaran Suruhanjaya Sekuriti (SC)](https://www.sc.com.my/investor-alert-list)**: syarikat dan individu yang tidak diberi kebenaran, termasuk klon yang menyamar sebagai syarikat sebenar.\n\nTiada dalam senarai tidak bermakna syarikat itu berlesen. Bank Negara sendiri menyatakannya di halaman senarai itu. Baca juga [cara check website dan syarikat scammer](/blog/cara-check-website-scammer) dan [scam pelaburan](/ms/scams/investment-scam).",
        },
        {
          heading: "Untuk mesej, invois atau tawaran",
          content:
            "[JagaShield](https://jagashield.my/) menyemak teks, bukan nombor: tampal mesej, invois atau permintaan bayaran, atau muat naik PDF. Ia menggunakan AI, dan menyatakan bahawa apa yang anda tampal tidak disimpan.\n\nDi mana-mana laman yang membaca mesej anda, termasuk ScamGuards, padam nama dan butiran peribadi anda dahulu.",
        },
        {
          heading: "Kenapa Semak Mule tetap yang pertama",
          content:
            "[Semak Mule](https://semakmule.rmp.gov.my/) ialah portal Jabatan Siasatan Jenayah Komersial PDRM, dan MyGOV mengesyorkannya untuk menyemak nombor telefon, akaun bank atau nama syarikat. Pada 31 Disember 2026, portal itu menyatakan 288,239 akaun bank dan 227,125 nombor telefon penipu telah direkodkan.\n\nHadnya: ia berdasarkan laporan polis. Jika mangsa belum membuat laporan, akaun itu tidak akan muncul. Sebab itu semakan kedua di laman lain berguna.",
        },
        {
          heading: "Jika tiada rekod di mana-mana",
          content:
            "Ia tidak bermakna selamat. Scammer kerap menukar nombor dan akaun. Bayar melalui checkout platform atau semasa berjumpa, dan jangan layan sesiapa yang mendesak anda.\n\nSudah bayar? Telefon talian penipuan bank anda dan **997** dengan segera. MyGOV menyatakan talian itu beroperasi setiap hari, 24 jam. Kemudian ikut [cara report scammer](/blog/cara-lapor-penipu-malaysia).",
        },
      ],
      faqs: [
        {
          question: "Apakah website untuk semak scammer selain Semak Mule?",
          answer:
            "Untuk nombor telefon: SiapaCall dan SemakCall. Untuk akaun bank: SemakScam, PenipuMY dan ScamGuards. Untuk syarikat pelaburan: senarai amaran Bank Negara Malaysia dan Suruhanjaya Sekuriti. Semuanya percuma untuk menyemak.",
        },
        {
          question: "Apakah laman terbaik untuk semak scammer di Malaysia?",
          answer:
            "Mulakan dengan Semak Mule, portal rasmi PDRM, untuk nombor telefon dan akaun bank. Kemudian semak satu laman lain, kerana ada kes yang tidak dilaporkan kepada polis. Pilih mengikut apa yang anda ada: nombor telefon, nombor akaun atau nama syarikat.",
        },
        {
          question: "Laman mana yang tidak perlu daftar?",
          answer:
            "Semak Mule, SiapaCall, SemakCall, SemakScam, JagaShield dan ScamGuards. Di PenipuMY, carian tidak perlu akaun tetapi butiran penuh perlu akaun percuma. Whoscall ialah aplikasi yang perlu dipasang.",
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
      h1: "Websites to check a scammer in Malaysia besides Semak Mule",
      intro:
        "Besides PDRM's Semak Mule, several free websites let you check a scammer in Malaysia. For a phone number: SiapaCall or SemakCall. For a bank account: SemakScam, PenipuMY or ScamGuards. For an investment company: the alert lists of Bank Negara and the Securities Commission. Start with Semak Mule, then check at least one more, because no single site has every scammer.",
      sections: [
        {
          heading: "Side by side",
          content:
            "**Please note: this page is written by ScamGuards**, one of the sites listed. What it says about the others comes from their own websites and one news report, read on 31 December 2026, and may have changed since. All of them are free to use; Whoscall also has a paid plan.",
          table: {
            caption: "Websites and apps to check a scammer in Malaysia, 31 December 2026",
            columns: ["Site", "What you can check", "Where its information comes from", "Sign-up needed?"],
            rows: [
              ["Semak Mule (PDRM)", "Bank account, phone number, company name", "Police reports", "No"],
              ["SiapaCall", "Phone number", "User reports, and official numbers checked by its editors", "No"],
              ["SemakCall", "Phone number", "A directory of official numbers, user reports and public warnings", "No"],
              ["Whoscall", "Phone number, link, screenshot", "Its own database; Semak Mule data (2023 partnership)", "You install an app"],
              ["SemakScam", "Company name, website, bank account, phone number", "Semak Mule, and the Bank Negara and SC alert lists", "No"],
              ["PenipuMY", "Phone number, bank account, username, company, link", "User reports; Semak Mule and caller ID for members", "Not to search; yes for full details (free)"],
              ["ScamGuards (this site)", "Phone number, bank account, email", "User reports, public lists and published warnings", "No"],
              ["Bank Negara alert list", "Name of a company or financial scheme", "Bank Negara Malaysia", "No"],
              ["SC alert list", "Name of an investment company or person", "Securities Commission Malaysia (SC)", "No"],
              ["JagaShield", "Text of a message, invoice or payment request", "AI, known scam patterns and official alert lists", "No"],
            ],
          },
        },
        {
          heading: "For a phone number: who called?",
          content:
            "- **[SiapaCall](https://siapacall.my/)**: read what other people say about calls from that number, whether scam, courier, telemarketing or debt collector. Checking and reporting need no account.\n- **[SemakCall](https://semakcall.my/)**: see whether the number is an official line of a bank, courier or government agency, and what others have reported. No app or login.\n- **[Whoscall](https://whoscall.com/en)**: a caller ID app. It identifies unknown numbers as they call and can block scam calls. In 2023 the police announced a partnership for it to use Semak Mule data ([Lowyat.NET](https://www.lowyat.net/2023/291717/police-whoscall-online-scams/)).\n\nAll three are for calls, not bank accounts. Not sure whether a call was a scam? See the [signs of a scam call](/nombor-tidak-dikenali).",
        },
        {
          heading: "For a bank account, before you transfer",
          content:
            "- **[SemakScam](https://semakscam.com/)**: paste a company name, website, account number, phone number or a whole message. One search checks Semak Mule and the Bank Negara and SC alert lists. It is an independent project, not a government agency.\n- **[PenipuMY](https://penipu.my/)**: also takes social media usernames and links. Anyone can search and see a report summary. Full profiles, its Semak Mule lookup and caller ID need a free account.\n- **[ScamGuards](/search)** (this site): a phone number, bank account or email. Everything that has been reported has its own page with the type of scam, the number of reports and where they came from, with no sign-up.\n\n**Our limit:** the ScamGuards database is still small. On 31 December 2026, about 160 numbers, accounts and emails had a page here, and more than half were copied from public lists or published warnings. Reports are not individually verified.\n\nThe full steps before you pay: [check a scammer's bank account](/semak-akaun-bank-scammer).",
        },
        {
          heading: "For an investment company",
          content:
            "- **[Bank Negara Malaysia's alert list](https://www.bnm.gov.my/financial-consumer-alert-list)**: companies and schemes identified as not authorised by Bank Negara. It had 692 entries on 31 December 2026.\n- **[The Securities Commission (SC) alert list](https://www.sc.com.my/investor-alert-list)**: unauthorised companies and individuals, including clones that impersonate real firms.\n\nNot being on a list does not mean a company is licensed. Bank Negara says so itself on the list's page. See also [investment scams](/scams/investment-scam).",
        },
        {
          heading: "For a message, invoice or offer",
          content:
            "[JagaShield](https://jagashield.my/) checks text, not numbers: paste a message, invoice or payment request, or upload a PDF. It uses AI, and says that what you paste is not stored.\n\nOn any site that reads your messages, ScamGuards included, take out your own name and personal details first.",
        },
        {
          heading: "Why Semak Mule still comes first",
          content:
            "[Semak Mule](https://semakmule.rmp.gov.my/) is the portal of PDRM's Commercial Crime Investigation Department, and MyGOV recommends it for checking a phone number, bank account or company name. On 31 December 2026 the portal said it had 288,239 scammer bank accounts and 227,125 phone numbers on record.\n\nIts limit: it is built from police reports. If the victims have not made one yet, the account won't show up. That is why a second check elsewhere helps.",
        },
        {
          heading: "If nothing comes up anywhere",
          content:
            "That does not mean it is safe. Scammers change numbers and accounts often. Pay through a platform's checkout or when you meet, and walk away from anyone who rushes you.\n\nAlready paid? Call your bank's fraud line and **997** straight away. MyGOV lists the line as open daily, 24 hours. Then follow [how to report a scammer](/blog/how-to-report-scammer-malaysia).",
        },
      ],
      faqs: [
        {
          question: "What websites can I use to check a scammer besides Semak Mule?",
          answer:
            "For a phone number: SiapaCall and SemakCall. For a bank account: SemakScam, PenipuMY and ScamGuards. For an investment company: the alert lists of Bank Negara Malaysia and the Securities Commission. All of them are free to check.",
        },
        {
          question: "What is the best website to check a scammer in Malaysia?",
          answer:
            "Start with Semak Mule, PDRM's official portal, for phone numbers and bank accounts. Then check one other site, because some cases are never reported to the police. Choose by what you have: a phone number, an account number or a company name.",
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
      { label: "Bank Negara Malaysia: Financial Consumer Alert List", url: BNM_ALERT_LIST },
      { label: "Securities Commission Malaysia: Investor Alert List", url: "https://www.sc.com.my/investor-alert-list" },
      { label: "SiapaCall", url: "https://siapacall.my/" },
      { label: "SemakCall", url: "https://semakcall.my/" },
      { label: "Whoscall", url: "https://whoscall.com/en" },
      { label: "Lowyat.NET (Jan 2023): police partner with Whoscall", url: "https://www.lowyat.net/2023/291717/police-whoscall-online-scams/" },
      { label: "SemakScam", url: "https://semakscam.com/" },
      { label: "PenipuMY", url: "https://penipu.my/" },
      { label: "JagaShield", url: "https://jagashield.my/" },
    ],
    outsideHosts: [
      "www.sc.com.my",
      "siapacall.my",
      "semakcall.my",
      "whoscall.com",
      "www.lowyat.net",
      "semakscam.com",
      "penipu.my",
      "jagashield.my",
    ],
  },
];

export function getLandingPage(slug: string): LandingPage | undefined {
  return LANDING_PAGES.find((p) => p.slug === slug);
}
