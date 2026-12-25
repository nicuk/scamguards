/**
 * What each blog post adds around its text: a direct answer at the top, two or
 * three FAQs (also sent as FAQPage data) and the official pages to check.
 * Both the visible blocks and the structured data are drawn from here, so they
 * cannot drift apart. lib/__tests__/blog-answers.test.ts requires an entry for
 * every post, and an answer unless the post already opens with one.
 *
 * Answers are plain text: say only what the post or an official source says.
 */

export interface BlogAnswers {
  /** 1-3 sentences. Leave out only when the first section is the short answer. */
  answer?: string;
  faqs: { question: string; answer: string }[];
  sources: { label: string; url: string }[];
}

const SEMAK_MULE = { label: "PDRM: Semak Mule", url: "https://semakmule.rmp.gov.my/" };
const NSRC = {
  label: "MyGOV: NSRC 997 hotline",
  url: "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline",
};
const MCMC = { label: "MCMC: Aduan (complaints portal)", url: "https://aduan.mcmc.gov.my/" };
const BNM_ALERT = {
  label: "Bank Negara Malaysia: Financial Consumer Alert List",
  url: "https://www.bnm.gov.my/financial-consumer-alert-list",
};
const SC_ALERT = {
  label: "Securities Commission Malaysia: Investor Alert List",
  url: "https://www.sc.com.my/investor-alert-list",
};
const MOTAC_HOMESTAY = {
  label: "MOTAC: Program Pengalaman Homestay Malaysia",
  url: "https://www.motac.gov.my/program-pengalaman-homestay-malaysia/",
};
const BNM_CCRIS = { label: "Bank Negara Malaysia: CCRIS", url: "https://www.bnm.gov.my/ccris" };
const BNM_FAIR = {
  label: "Bank Negara Malaysia: Fair Treatment of Financial Consumers",
  url: "https://www.bnm.gov.my/-/pd-fair-treatment24",
};

export const BLOG_ANSWERS: Record<string, BlogAnswers> = {
  "how-to-spot-tcg-scam-malaysia": {
    answer:
      "Check a card seller's phone number and bank account on ScamGuards and Semak Mule before you pay, and ask for a live video of the exact card. Don't buy if they only accept a bank transfer, refuse the video, or give an account in someone else's name.",
    faqs: [
      {
        question: "How can I tell if a card seller is using stolen photos?",
        answer:
          "Ask for a new video of the card next to a paper with your name and today's date. You can also search the photo on Google Lens to see whether it came from another listing.",
      },
      {
        question: "What is the safest way to pay for a trading card?",
        answer:
          "Meet up and inspect the card, or pay through a platform's own checkout. A direct bank transfer gives you no refund process.",
      },
    ],
    sources: [SEMAK_MULE, NSRC],
  },
  "what-to-do-if-scammed-whatsapp-malaysia": {
    answer:
      "Before you pay, search the WhatsApp number on ScamGuards and on PDRM's Semak Mule. If you already paid, call your bank's fraud line now, then 997, which is open 24 hours a day, then make a police report and keep the chat.",
    faqs: [
      {
        question: "Can I find out who owns a WhatsApp number in Malaysia?",
        answer:
          "Not from a scam checker. ScamGuards and Semak Mule show whether a number has been reported, not who it is registered to. The police can investigate that.",
      },
      {
        question: "Should I delete the WhatsApp chat after a scam?",
        answer:
          "No. Take screenshots first and keep the chat, the phone number and the transfer receipt. The bank and the police will ask for them.",
      },
      {
        question: "Can I get my money back after a WhatsApp scam?",
        answer:
          "Sometimes, but it is never guaranteed. The money can only be held while it is still in an account, so call your bank and 997 as soon as possible.",
      },
    ],
    sources: [SEMAK_MULE, NSRC, MCMC],
  },
  "protect-yourself-online-scams-malaysia": {
    answer:
      "Check the phone number or bank account before you pay, use the platform's own checkout, and never share a TAC or OTP. If someone rushes you or promises guaranteed returns, stop.",
    faqs: [
      {
        question: "How do I check if someone is a scammer before I pay?",
        answer:
          "Search their phone number and bank account on PDRM's Semak Mule and on ScamGuards. No record does not mean they are safe, so still pay in a way that protects you.",
      },
      {
        question: "Will a bank or the police ever ask for my TAC or OTP?",
        answer:
          "No. Anyone who asks for it is trying to get into your account. Hang up, and call the number on your bank card or the bank's website.",
      },
    ],
    sources: [SEMAK_MULE, BNM_ALERT, SC_ALERT],
  },
  "how-to-report-scammer-malaysia": {
    faqs: [
      {
        question: "What number do I call to report a scam in Malaysia?",
        answer:
          "Call 997, the National Scam Response Centre. It is open 24 hours a day. If money has left your account, call your bank's fraud line first.",
      },
      {
        question: "Can I report a scammer if I didn't lose any money?",
        answer:
          "Yes. Report the number in the app it came from, complain to MCMC at aduan.mcmc.gov.my, and add it to ScamGuards so other people are warned.",
      },
      {
        question: "Does reporting on ScamGuards replace a police report?",
        answer:
          "No. ScamGuards is not part of the police. A report here warns other people who search the number or account, but it does not start an investigation.",
      },
    ],
    sources: [NSRC, SEMAK_MULE, MCMC],
  },
  "malaysia-scam-statistics-2025": {
    answer:
      "Malaysians lost RM2.97 billion to online scams in 2025, across 66,204 cases, up from RM1.57 billion in 2024. From January to August 2026 they lost another RM1.18 billion across 45,683 cases, according to the Home Ministry.",
    faqs: [
      {
        question: "How much did Malaysians lose to scams in 2025?",
        answer:
          "RM2.97 billion across 66,204 online scam cases, according to a Home Ministry reply to Parliament in November 2026. An earlier reply, in January 2026, gave RM2.77 billion.",
      },
      {
        question: "What is the most common scam in Malaysia?",
        answer:
          "Phone scams. Police recorded 69,195 telecommunications fraud cases from 2023 to August 2026, more than any other type.",
      },
      {
        question: "Which scam causes the biggest losses in Malaysia?",
        answer:
          "Fake investment schemes, with RM3.28 billion lost from 2023 to August 2026, according to the Home Ministry.",
      },
    ],
    sources: [NSRC, SEMAK_MULE],
  },
  "how-to-get-money-back-scammed-malaysia": {
    answer:
      "Call your bank's fraud line straight away and ask for a fund recall, then call 997 and make a police report. Most money is not recovered: the best chance is while it is still in the account that received it.",
    faqs: [
      {
        question: "Will my bank refund me if I made the transfer myself?",
        answer:
          "Often not. Bank Negara's rules on unauthorised payments may not cover a transfer you made yourself. Report it anyway, and ask the bank for its answer in writing.",
      },
      {
        question: "Can a recovery agent get my scammed money back?",
        answer:
          "Don't pay one. The police, 997 and your bank never charge a fee to return money, and police have warned about fake recovery offers aimed at scam victims.",
      },
      {
        question: "Can I complain if my bank refuses to refund a scam?",
        answer:
          "Yes. Complain to the bank first, then to the Financial Markets Ombudsman Service (FMOS) within 6 months of its final decision. It is free. FMOS covers unauthorised transactions; ask it first if you made the transfer yourself.",
      },
    ],
    sources: [NSRC, BNM_FAIR],
  },
  "shopee-carousell-scams-malaysia": {
    answer:
      "Pay only through the platform's own checkout, and check the seller's phone number or bank account before you buy. If a seller asks you to move to WhatsApp or pay by bank transfer, walk away.",
    faqs: [
      {
        question: "Is Carousell safe if I pay by bank transfer?",
        answer:
          "You have much less protection. Buyer Protection comes with paying through the Buy button in the app, not with a bank transfer arranged in chat.",
      },
      {
        question: "What do I do if a Shopee seller sends an empty or fake parcel?",
        answer:
          "Open a return or refund request in the app before you confirm you received the order. Add photos or a video of the parcel and what was inside.",
      },
    ],
    sources: [SEMAK_MULE, NSRC],
  },
  "cara-lapor-penipu-malaysia": {
    faqs: [
      {
        question: "Nombor apa nak telefon untuk report scammer di Malaysia?",
        answer:
          "Telefon 997, Pusat Respons Scam Kebangsaan. Ia dibuka 24 jam sehari. Jika wang sudah keluar dari akaun, telefon talian penipuan bank anda dahulu.",
      },
      {
        question: "Boleh report scammer kalau tak rugi duit?",
        answer:
          "Boleh. Laporkan nombor itu dalam aplikasi, adukan kepada MCMC di aduan.mcmc.gov.my, dan tambah di ScamGuards supaya orang lain diberi amaran.",
      },
      {
        question: "Adakah laporan di ScamGuards menggantikan laporan polis?",
        answer:
          "Tidak. ScamGuards bukan sebahagian daripada polis. Laporan di sini memberi amaran kepada orang lain, tetapi tidak memulakan siasatan.",
      },
    ],
    sources: [NSRC, SEMAK_MULE, MCMC],
  },
  "kena-tipu-online-apa-nak-buat": {
    answer:
      "Telefon talian penipuan bank anda sekarang, kemudian telefon 997 (Pusat Respons Scam Kebangsaan), yang dibuka 24 jam. Selepas itu, buat laporan polis dan simpan semua perbualan serta resit transfer.",
    faqs: [
      {
        question: "Boleh dapat balik duit kena scam?",
        answer:
          "Kadang-kadang, tetapi tidak dijamin. Wang hanya boleh ditahan selagi ia masih dalam akaun, jadi telefon bank dan 997 secepat mungkin.",
      },
      {
        question: "Ada orang kata boleh dapatkan balik duit saya dengan bayaran. Betul ke?",
        answer:
          "Jangan bayar. Polis, 997 dan bank tidak mengenakan bayaran untuk memulangkan wang anda. Tawaran seperti itu ialah scam kedua.",
      },
    ],
    sources: [NSRC, SEMAK_MULE],
  },
  "scam-shopee-carousell-malaysia-bm": {
    answer:
      "Bayar hanya melalui checkout platform, dan semak nombor telefon atau akaun bank penjual sebelum membeli. Jika penjual minta anda pindah ke WhatsApp atau transfer terus ke bank, jangan teruskan.",
    faqs: [
      {
        question: "Selamat ke bayar penjual Carousell melalui transfer bank?",
        answer:
          "Perlindungannya jauh lebih kurang. Buyer Protection disertakan apabila anda bayar dengan butang Buy dalam aplikasi, bukan melalui transfer bank yang diatur dalam chat.",
      },
      {
        question: "Dapat bungkusan kosong atau barang palsu dari Shopee. Apa nak buat?",
        answer:
          "Mohon pemulangan atau bayaran balik dalam aplikasi sebelum anda sahkan pesanan diterima. Sertakan gambar atau video bungkusan dan isinya.",
      },
    ],
    sources: [SEMAK_MULE, NSRC],
  },
  "semak-nombor-telefon-scammer-malaysia": {
    faqs: [
      {
        question: "Macam mana nak semak nombor telefon scammer secara percuma?",
        answer:
          "Cari nombor itu di ScamGuards dan di Semak Mule PDRM. Kedua-duanya percuma dan tidak memerlukan pendaftaran.",
      },
      {
        question: "Tiada rekod untuk nombor itu. Adakah ia selamat?",
        answer:
          "Belum tentu. Ia cuma bermakna nombor itu belum dilaporkan di situ. Scammer kerap menukar nombor, jadi tetap bayar dengan cara yang selamat.",
      },
      {
        question: "Boleh tahu siapa pemilik nombor telefon itu?",
        answer:
          "Tidak melalui laman semakan. ScamGuards dan Semak Mule menunjukkan sama ada nombor pernah dilaporkan, bukan nama pemiliknya.",
      },
    ],
    sources: [SEMAK_MULE, MCMC, NSRC],
  },
  "love-scam-malaysia": {
    answer:
      "Love scam ialah penipuan di mana seseorang yang anda kenali secara dalam talian berpura-pura menyayangi anda untuk mendapatkan wang. Tanda paling jelas: mereka mengelak daripada berjumpa atau video call, kemudian minta wang. Jangan hantar wang kepada orang yang belum pernah anda jumpa.",
    faqs: [
      {
        question: "Macam mana nak tahu seseorang itu love scammer?",
        answer:
          "Cari gambar profil mereka di Google Lens, minta video call secara langsung, dan semak nombor telefon atau akaun bank mereka di ScamGuards dan Semak Mule. Jika mereka asyik mengelak dan minta wang, berhenti.",
      },
      {
        question: "Saya sudah hantar wang kepada love scammer. Apa nak buat?",
        answer:
          "Telefon talian penipuan bank anda dan 997 dengan segera, kemudian buat laporan polis. Jangan hantar wang lagi, walaupun mereka mengugut atau merayu.",
      },
      {
        question: "Berapa banyak kes love scam di Malaysia?",
        answer:
          "Polis merekodkan 978 kes dengan kerugian RM43.7 juta dari Januari hingga November 2025. Ini hanya kes yang dilaporkan.",
      },
    ],
    sources: [NSRC, SEMAK_MULE],
  },
  "expose-scammer-malaysia": {
    faqs: [
      {
        question: "Is it legal to post a scammer's photo and details online in Malaysia?",
        answer:
          "It can get you into trouble. Since 11 July 2025, sharing someone's personal information without permission (doxxing) can be punished with up to three years in prison. This is general information, not legal advice.",
      },
      {
        question: "What should I do instead of posting a scammer's face?",
        answer:
          "Call 997, then report the phone number and bank account where people check before paying, such as ScamGuards. The name and photo often belong to someone else.",
      },
    ],
    sources: [NSRC, SEMAK_MULE],
  },
  "cara-dedah-scammer-malaysia": {
    faqs: [
      {
        question: "Salah ke dari segi undang-undang kalau post gambar dan butiran scammer?",
        answer:
          "Anda boleh terjerat. Sejak 11 Julai 2025, menyebarkan maklumat peribadi seseorang tanpa kebenaran (doxxing) boleh dihukum penjara sehingga tiga tahun. Ini maklumat umum, bukan nasihat undang-undang.",
      },
      {
        question: "Apa yang patut dibuat selain post muka scammer?",
        answer:
          "Telefon 997, kemudian laporkan nombor telefon dan akaun bank itu di tempat orang membuat semakan sebelum bayar, seperti ScamGuards. Nama dan gambar itu selalunya milik orang lain.",
      },
    ],
    sources: [NSRC, SEMAK_MULE],
  },
  "scam-victim-help-malaysia": {
    faqs: [
      {
        question: "Where can scam victims get free help in Malaysia?",
        answer:
          "Call 997 for the scam itself, AKPK on 03-2616 7766 for help with bank debt, and Befrienders on 03-7627 2929 if you need someone to talk to. All of them are free.",
      },
      {
        question: "How do I check if a scammer took a loan in my name?",
        answer:
          "See your CCRIS record free of charge through Bank Negara's eCCRIS website. If you find a loan you never asked for, call that lender and make a police report.",
      },
      {
        question: "Can I complain if my bank refuses to refund me?",
        answer:
          "Yes. Complain to the bank first. If you disagree with its final answer, take it to the Financial Markets Ombudsman Service (FMOS) within 6 months. The service is free.",
      },
    ],
    sources: [NSRC, BNM_CCRIS, BNM_FAIR],
  },
  "bantuan-mangsa-scam-malaysia": {
    faqs: [
      {
        question: "Di mana mangsa scam boleh dapat bantuan percuma di Malaysia?",
        answer:
          "Telefon 997 untuk kes scam itu, AKPK di 03-2616 7766 untuk bantuan hutang bank, dan Befrienders di 03-7627 2929 jika anda perlukan seseorang untuk bercakap. Semuanya percuma.",
      },
      {
        question: "Macam mana nak semak kalau scammer buat pinjaman guna nama saya?",
        answer:
          "Semak rekod CCRIS anda secara percuma melalui laman eCCRIS Bank Negara. Jika ada pinjaman yang anda tidak pernah mohon, telefon pemberi pinjaman itu dan buat laporan polis.",
      },
      {
        question: "Boleh buat aduan kalau bank enggan pulangkan wang?",
        answer:
          "Boleh. Buat aduan kepada bank dahulu. Jika anda tidak setuju dengan jawapan muktamadnya, bawa kes itu ke FMOS dalam tempoh 6 bulan. Perkhidmatan ini percuma.",
      },
    ],
    sources: [NSRC, BNM_CCRIS, BNM_FAIR],
  },
  "scammer-homestay-malaysia": {
    answer:
      "Sebelum bayar deposit homestay, semak nombor telefon dan akaun bank pemilik di ScamGuards dan Semak Mule PDRM, sahkan alamat di Google Maps, dan minta video call dari dalam rumah itu. Jangan bayar jika nama akaun tidak sepadan atau mereka enggan video call.",
    faqs: [
      {
        question: "Ada senarai scammer homestay di Malaysia?",
        answer:
          "Kami tidak menemui senarai rasmi khusus untuk homestay. Semak nombor telefon dan akaun bank satu per satu di Semak Mule PDRM dan ScamGuards, kerana penipu boleh menukar nama homestay dengan mudah.",
      },
      {
        question: "Berapa deposit homestay yang patut dibayar?",
        answer:
          "Bayar sekecil yang boleh, dan hanya selepas anda mengesahkan rumah serta pemiliknya. Berhati-hati jika bayaran penuh diminta sebelum anda dapat menyemak apa-apa.",
      },
      {
        question: "Gambar homestay saya digunakan oleh scammer. Apa patut saya buat?",
        answer:
          "Laporkan iklan palsu itu kepada platform, buat laporan polis, dan letak amaran di page rasmi anda bersama nombor telefon dan nama akaun bank anda yang sebenar.",
      },
    ],
    sources: [SEMAK_MULE, MOTAC_HOMESTAY, NSRC],
  },
  "whatsapp-kena-hack-apa-nak-buat": {
    answer:
      "Buka WhatsApp di telefon anda dan daftar semula nombor anda dengan kod 6 digit yang dihantar melalui SMS atau panggilan. Semua peranti lain, termasuk penggodam, akan dilog keluar. Kemudian beritahu kenalan supaya jangan hantar duit, dan hidupkan pengesahan dua langkah.",
    faqs: [
      {
        question: "Boleh ke penggodam baca chat WhatsApp saya yang lama?",
        answer:
          "Jika dia mendaftarkan nombor anda pada telefon baharu, tidak. WhatsApp menyatakan mesej disimpan pada peranti anda, jadi perbualan terdahulu tidak dapat dibaca dengan cara itu.",
      },
      {
        question: "Boleh ke WhatsApp beritahu siapa yang hack akaun saya?",
        answer:
          "Tidak. WhatsApp menyatakan ia tidak dapat memberi maklumat tentang orang yang mengakses akaun anda, atau waktu dan lokasinya. Buat laporan polis jika ada kerugian.",
      },
      {
        question: "Kawan minta pinjam duit di WhatsApp. Macam mana nak tahu itu memang dia?",
        answer:
          "Telefon kawan itu dengan panggilan biasa dan dengar suaranya sebelum menghantar apa-apa. Jika nama pada akaun bank bukan nama kawan anda, jangan bayar.",
      },
    ],
    sources: [
      {
        label: "NFCC: Pusat Respons Scam Kebangsaan (NSRC)",
        url: "https://nfcc.jpm.gov.my/index.php/en/about-nsrc",
      },
      MCMC,
    ],
  },
  "akaun-bank-dibekukan-kerana-scammer": {
    answer:
      "Hubungi bank anda, bukan 997, dan tanya sama ada akaun itu disekat oleh bank atau atas perintah polis. Sekatan bank dirayu melalui unit aduan bank. Perintah polis di bawah seksyen 116D boleh dibatalkan oleh Mahkamah Sesyen, dan luput selepas 18 bulan tanpa pendakwaan.",
    faqs: [
      {
        question: "Boleh ke Bank Negara buka semula akaun saya?",
        answer:
          "Tidak. Bank Negara Malaysia menyatakan ia tidak campur tangan dalam keputusan bank untuk membuka semula akaun. Rayuan perlu dibuat kepada unit aduan bank anda.",
      },
      {
        question: "Kenapa bank lain menolak permohonan akaun baharu saya?",
        answer:
          "Bank Negara Malaysia menyatakan ia tidak menyimpan senarai hitam pelanggan. Ia menasihatkan anda bertanya kepada bank yang pernah anda gunakan, atau menyemak portal Semak Mule polis.",
      },
      {
        question: "Salah ke kalau saya cuma pinjamkan akaun kepada kawan?",
        answer:
          "Boleh jadi salah. Menyerahkan akaun atau kawalan akaun kepada orang lain ialah kesalahan di bawah seksyen 424B Kanun Keseksaan, dengan hukuman penjara sehingga 7 tahun.",
      },
    ],
    sources: [
      {
        label: "Bank Negara Malaysia: soalan lazim tentang akaun yang dibekukan",
        url: "https://www.bnm.gov.my/contact-us/enquiries-or-complaints/enquiries-or-requests/frequently-asked-questions/",
      },
      {
        label: "NFCC: soalan lazim NSRC 997",
        url: "https://nfcc.jpm.gov.my/index.php/en/about-nsrc",
      },
      SEMAK_MULE,
    ],
  },
  "cara-check-website-scammer": {
    answer:
      "Semak akaun bank dan nombor telefon di laman itu pada ScamGuards dan Semak Mule PDRM, cari syarikatnya di SSM e-Info, dan lihat umur domain melalui WHOIS. Jangan bayar jika laman itu baru didaftarkan dan hanya menerima transfer ke akaun peribadi.",
    faqs: [
      {
        question: "Syarikat berdaftar SSM. Selamat ke?",
        answer:
          "Tidak semestinya. Pendaftaran SSM menunjukkan syarikat itu wujud, bukan bahawa ia jujur atau berlesen untuk menawarkan pelaburan atau pinjaman.",
      },
      {
        question: "Boleh ke ScamGuards check website?",
        answer:
          "ScamGuards paling berguna untuk nombor telefon, akaun bank dan e-mel yang tertera di laman itu. Untuk laman web itu sendiri, guna WHOIS dan Google Safe Browsing.",
      },
      {
        question: "Saya cuma buka pautan scam dan tidak isi apa-apa. Bahaya ke?",
        answer:
          "Risikonya jauh lebih rendah jika anda tidak mengisi maklumat dan tidak memasang apa-apa. Tutup halaman itu, dan padam fail yang dimuat turun tanpa membukanya.",
      },
    ],
    sources: [SEMAK_MULE, SC_ALERT, BNM_ALERT],
  },
};
