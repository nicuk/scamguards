import { SCAM_TYPES, type ScamGuideSection, type ScamType } from "@/lib/scam-data";
import { BY_TYPE_SOURCE } from "@/lib/scam-stats";

/**
 * The Bahasa Melayu version of each guide in lib/scam-data.ts, at
 * /ms/scams/<slug>. Same facts, figures and order as the English guide: what
 * is not a matter of language (the icon, the live list of reports, the
 * sources) comes from the English one. lib/__tests__/malay-guides.test.ts
 * fails when a guide has no Malay version, a part is missing, or a figure in
 * the English text is not in the Malay text.
 */
export interface MalayGuide {
  slug: string;
  title: string;
  /** Page heading when "<title> di Malaysia" is not what people search for. */
  h1?: string;
  metaTitle: string;
  metaDescription: string;
  tldr: string;
  stats?: string;
  what: string;
  sections?: ScamGuideSection[];
  howItWorks: string[];
  redFlags: string[];
  whatToDo: string[];
  realExample?: string;
  faqs: { question: string; answer: string }[];
  keywords: string[];
  /** Last time the Malay text changed (YYYY-MM-DD). */
  updatedAt: string;
}

const MALAY_GUIDES_UPDATED = "2026-12-31";

export const MALAY_GUIDES: MalayGuide[] = [
  {
    slug: "macau-scam",
    title: "Macau Scam",
    metaTitle: "Macau Scam: Cara Kenal Panggilan Polis Palsu | ScamGuards",
    metaDescription:
      "Terima panggilan daripada 'polis', 'bank' atau 'LHDN' yang minta transfer duit? Itu Macau scam. Kenali tanda amaran dan apa perlu dibuat.",
    tldr: "Macau scam ialah panggilan telefon daripada orang yang menyamar sebagai polis, pegawai bank atau pegawai kerajaan, dan mendesak anda memindahkan wang ke \"akaun selamat\". Polis mengira panggilan ini di bawah penipuan telekomunikasi, jenayah dalam talian paling kerap di Malaysia: 28,698 kes dan kerugian RM715.7 juta dari Januari hingga November 2025.",
    stats: "28,698 kes penipuan telekomunikasi · Kerugian RM715.7 juta, Januari hingga November 2025 (Sumber: PDRM)",
    what: "Dalam Macau scam, penjenayah menelefon anda dan menyamar sebagai polis, pegawai bank, pegawai mahkamah, atau agensi seperti LHDN dan KWSP. Mereka mendakwa anda terlibat dalam pengubahan wang haram, ada cukai tertunggak atau ada waran tangkap. Kemudian mereka mendesak anda memindahkan wang ke \"akaun selamat\" untuk membersihkan nama anda.",
    howItWorks: [
      "Anda menerima panggilan yang tidak dijangka daripada orang yang mengaku dari polis, bank, LHDN atau mahkamah",
      "Mereka memberitahu IC atau akaun bank anda dikaitkan dengan kes jenayah atau pengubahan wang haram",
      "Panggilan disambungkan kepada \"pegawai atasan\" yang bersuara tegas dan mengugut",
      "Mereka mendesak anda memindahkan semua simpanan ke \"akaun selamat\" yang sebenarnya dikawal oleh mereka",
      "Sebaik sahaja anda transfer, wang itu terus dipindahkan melalui beberapa akaun dan dikeluarkan",
    ],
    redFlags: [
      "Panggilan mengejut yang mendakwa anda terlibat dalam jenayah yang anda tidak tahu langsung",
      "Pemanggil melarang anda memberitahu sesiapa, terutamanya keluarga atau bank",
      "Anda diminta memindahkan wang ke \"akaun selamat\" atau \"akaun pegangan\"",
      "Ugutan tangkapan atau tindakan undang-undang jika anda tidak ikut arahan dengan segera",
      "Pemanggil memberi \"nombor kes\" atau \"nombor laporan polis\" palsu",
      "Panggilan disambungkan daripada seorang \"pegawai\" kepada \"pegawai\" lain supaya nampak meyakinkan",
    ],
    whatToDo: [
      "Letak telefon serta-merta. Polis sebenar tidak akan minta anda memindahkan wang melalui telefon",
      "Telefon polis sendiri di 999 atau balai berdekatan untuk mengesahkan",
      "Jika mereka mengaku dari bank, telefon talian rasmi bank anda",
      "Laporkan nombor telefon itu di ScamGuards supaya orang lain diberi amaran",
      "Beritahu keluarga dan kawan tentang panggilan itu supaya mereka tidak terpedaya",
    ],
    faqs: [
      {
        question: "Betul ke polis akan telefon saya tentang sesuatu kes?",
        answer:
          "Polis Malaysia tidak akan menelefon anda untuk meminta pindahan wang. Jika memang ada kes, anda akan menerima saman rasmi atau pegawai akan datang sendiri. Mana-mana panggilan yang meminta wang ialah scam.",
      },
      {
        question: "Macam mana kalau pemanggil tahu nama penuh dan nombor IC saya?",
        answer:
          "Scammer membeli data peribadi yang bocor. Tahu nama atau nombor IC anda tidak membuktikan mereka pegawai sebenar. Pihak berkuasa memang sudah ada maklumat anda dan tidak perlu menelefon untuk mengesahkannya.",
      },
      {
        question: "Boleh ke dapat balik duit selepas kena Macau scam?",
        answer:
          "Sangat sukar, tetapi bertindaklah dengan cepat. Hubungi bank anda segera supaya mereka cuba menahan wang di akaun penerima. Telefon juga Pusat Respons Scam Kebangsaan (NSRC) di 997, dan buat laporan polis.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "macau scam",
      "macau scam malaysia",
      "scam panggilan polis",
      "panggilan polis palsu",
      "penipuan macau scam",
      "scammer call lhdn",
      "cara lapor macau scam",
    ],
  },
  {
    slug: "tcg-collectibles-scam",
    title: "Scam Kad One Piece & Pokemon",
    h1: "Scam Kad One Piece & Pokemon di Malaysia",
    metaTitle: "Scam Kad One Piece & Pokemon: Cara Semak | ScamGuards",
    metaDescription:
      "Cara semak penjual kad One Piece atau Pokemon di Malaysia sebelum bayar, tanda amaran, cara kenal kad palsu, dan penjual yang baru dilaporkan.",
    tldr: "Dalam scam kad, penjual menerima transfer bank anda untuk kad One Piece, Pokemon atau kad lain, kemudian tidak menghantar apa-apa atau menghantar kad palsu. Sebelum bayar, semak nombor telefon dan akaun bank penjual di ScamGuards dan Semak Mule PDRM, minta video langsung kad yang sebenar, dan bayar semasa jumpa atau melalui checkout platform.",
    what: "Scam kad TCG (trading card game) dan barang koleksi kebanyakannya berlaku di tempat yang hanya menerima transfer bank terus: group WhatsApp, group Facebook dan chat marketplace. Penjual memuat naik gambar kad yang mereka tidak ada, atau mengambil 'pre-order' untuk kotak yang tidak pernah sampai. Kami tidak menemui angka polis yang khusus untuk scam kad di Malaysia.",
    sections: [
      {
        heading: "Cara Semak Penjual Kad Sebelum Bayar",
        content:
          "1. **Minta nombor akaun bank sebelum setuju membeli.** Anda perlukannya untuk membuat semakan, dan penjual sebenar tiada sebab untuk menyembunyikannya.\n2. **Cari nombor telefon dan akaun itu** di [ScamGuards](/search), kemudian di [Semak Mule PDRM](https://semakmule.rmp.gov.my/). Laporan di kedua-duanya berbeza.\n3. **Bandingkan nama.** Nama yang dipaparkan aplikasi bank anda patut sepadan dengan orang yang berurusan dengan anda.\n4. **Minta video call atau video baharu** kad itu, depan dan belakang, di sebelah kertas yang tertulis nama anda dan tarikh hari ini.\n5. **Cari gambar itu** di Google Lens untuk lihat sama ada ia diambil daripada iklan lain.\n6. **Pilih cara bayar.** Jumpa dan periksa kad, atau guna checkout platform. Di Carousell, itu bermaksud butang **Buy**, yang disertakan dengan Buyer Protection.\n\nTiada laporan tidak bermakna penjual itu selamat. Ia cuma bermakna belum ada sesiapa melaporkannya.",
      },
      {
        heading: "Pre-Order: Cara Beli yang Paling Berisiko",
        content:
          "Untuk pre-order, anda membayar berminggu-minggu sebelum kad dijangka sampai. Penipu sempat mengutip wang daripada ramai pembeli sebelum orang pertama mengadu.\n\nIa pernah berlaku di negara jiran. Pada 2024, seorang lelaki di Singapura dipenjara selepas mengambil hampir S$115,000 daripada 25 pengguna Carousell untuk kad Pokemon dan One Piece ([Malay Mail](https://www.malaymail.com/news/singapore/2024/07/05/jail-for-man-who-cheated-around-rm345000-from-carousell-users-who-pre-ordered-pokemon-one-piece-trading-cards/142771)).\n\nJika mahu pre-order, beli daripada kedai yang ada alamat fizikal, bayar dengan kad atau checkout platform, dan jangan bayar harga penuh ke akaun peribadi.",
      },
      {
        heading: "Cara Kenal Kad Palsu",
        content:
          "Tiada satu ujian pun yang boleh memberi kepastian, jadi bandingkan kad itu dengan kad yang anda tahu tulen. Syarikat penggredan CGC memeriksa sekeping kad One Piece palsu dan menemui perbezaan ini ([CGC](https://www.cgccards.com/news/article/13180/)):\n\n- **Tulisan.** Lebih besar dan lebih tebal daripada kad tulen. Font yang pelik dan kesalahan ejaan antara tanda paling jelas kad palsu.\n- **Cap.** Kad One Piece tulen ada cap kecil 'One Piece Card Game' yang hampir lut sinar di penjuru kiri bawah. Pada kad palsu, cap itu dicetak dengan kasar dan tidak lut sinar.\n- **Tekstur dan gambar.** Teksturnya terlalu sekata dan gambarnya kurang terperinci.\n\nUntuk kad yang mahal, minta kad yang sudah digred, dan semak nombor sijilnya di laman web syarikat penggredan itu sendiri.",
      },
    ],
    howItWorks: [
      "Penipu menyertai group kad di WhatsApp atau Facebook, atau membuat iklan di marketplace, dan menyamar sebagai pengumpul atau kedai",
      "Mereka memuat naik gambar kad atau kotak yang belum dibuka, selalunya diambil daripada iklan orang lain",
      "Harganya menarik, tetapi tidak terlalu murah sampai nampak mencurigakan",
      "Mereka minta transfer bank terus, atau deposit untuk 'tempah' kad",
      "Selepas anda bayar, mereka memberi alasan, kemudian block anda dan keluar dari group",
    ],
    redFlags: [
      "Hanya terima transfer bank: tak boleh jumpa, tiada COD, tiada checkout platform",
      "Nama akaun tidak sepadan dengan penjual, atau akaun bertukar setiap kali",
      "Enggan video call atau tunjuk kad bersama nama anda",
      "Profil baharu, atau tiada jualan lepas yang boleh disahkan dengan pembeli sebenar",
      "Mendesak anda bayar segera kerana 'ramai lagi tanya'",
      "Pre-order yang minta bayaran penuh berminggu-minggu lebih awal ke akaun peribadi",
      "Admin group kata penjual sudah ditapis, tetapi tidak dapat menerangkan caranya",
    ],
    whatToDo: [
      "Semak nombor telefon dan akaun bank penjual di ScamGuards dan Semak Mule sebelum bayar",
      "Jumpa dan periksa kad, atau bayar melalui checkout platform",
      "Minta video langsung kad itu bersama nama anda dan tarikh hari ini",
      "Jika sudah bayar, telefon talian penipuan bank anda dan 997 dengan segera, kemudian buat laporan polis",
      "Simpan perbualan, iklan, resit transfer dan nombor akaun",
      "Laporkan nombor dan akaun penjual di ScamGuards supaya pengumpul lain diberi amaran",
    ],
    realExample:
      "Pengasas ScamGuards sendiri kena tipu semasa membeli dalam group WhatsApp bernama \"COZ on One Piece\", sebuah komuniti pengumpul kad One Piece. Group itu mendakwa menapis penipu, tetapi seorang penjual mengambil bayaran dan tidak pernah menghantar kad. Sebab itulah ScamGuards dibina.",
    faqs: [
      {
        question: "Macam mana nak semak penjual kad Pokemon atau One Piece itu scammer?",
        answer:
          "Cari nombor telefon dan nombor akaun bank mereka di ScamGuards dan Semak Mule PDRM sebelum bayar. Kemudian minta video langsung kad itu bersama nama anda. Jika mereka enggan, atau hanya terima transfer bank, jangan beli.",
      },
      {
        question: "Selamat ke beli kad dalam group WhatsApp dan Facebook?",
        answer:
          "Anggap setiap penjual di situ sebagai orang yang tidak dikenali. Anda biasanya bayar terus ke akaun bank seseorang, tanpa platform yang memegang wang itu. Peraturan group yang melarang scammer tidak melindungi bayaran anda.",
      },
      {
        question: "Penjual kad sudah ambil duit dan block saya. Apa nak buat?",
        answer:
          "Telefon talian penipuan bank anda dan Pusat Respons Scam Kebangsaan (NSRC) di 997 secepat mungkin; 997 dibuka 24 jam sehari. Kemudian buat laporan polis dengan perbualan, resit dan nombor akaun. Wang tidak dijamin dapat balik, tetapi bertindak awal memberi peluang terbaik.",
      },
      {
        question: "Saya terima kad palsu. Boleh minta refund?",
        answer:
          "Jika anda bayar melalui checkout platform, buat permohonan refund sebelum anda mengesahkan barang sudah diterima, dan sertakan gambar kad itu di sebelah kad tulen. Jika anda bayar melalui transfer bank, telefon bank anda dan 997, dan buat laporan polis.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "scammer kad pokemon",
      "scam kad one piece",
      "penjual kad scammer",
      "kad pokemon palsu",
      "kad one piece palsu",
      "semak penjual kad",
      "scam pre order kad",
      "scammer carousell kad",
    ],
  },
  {
    slug: "love-scam",
    title: "Love Scam",
    h1: "Love Scam di Malaysia: Tanda Penipuan Cinta Online",
    metaTitle: "Love Scam: Tanda Penipuan Cinta Online | ScamGuards",
    metaDescription:
      "Cara love scam berlaku di Malaysia, tanda amaran, cara semak profil atau nombor telefon, dan apa perlu dibuat jika anda sudah hantar duit.",
    tldr: "Love scam berlaku apabila scammer membina hubungan cinta palsu dengan anda secara online, kemudian meminta wang. Polis merekodkan 978 kes love scam di Malaysia dari Januari hingga November 2025, dengan kerugian RM43.7 juta. Itu kira-kira RM44,700 bagi setiap kes, dan ia hanya mengira mangsa yang tampil membuat laporan.",
    stats: "978 kes · Kerugian RM43.7 juta, Januari hingga November 2025 · Kira-kira RM44,700 setiap kes (Sumber: PDRM)",
    what: "Dalam love scam (penipuan cinta), scammer mencipta identiti palsu di internet untuk menjalin hubungan cinta dengan anda. Selama berminggu-minggu atau berbulan-bulan mereka memenangi kepercayaan dan kasih sayang anda, kemudian mula meminta wang. Alasannya mungkin kecemasan, tambang untuk datang berjumpa anda, bil hospital atau peluang perniagaan.",
    howItWorks: [
      "Scammer menghubungi anda di aplikasi dating, Facebook, Instagram atau WhatsApp dengan profil yang menarik",
      "Mereka membina hubungan emosi selama berhari-hari atau berminggu-minggu dengan mesej tanpa henti dan video call (kadang-kadang menggunakan deepfake)",
      "Mereka mewujudkan keadaan terdesak dengan cerita sedih: kecemasan perubatan, terkandas di luar negara, perniagaan bermasalah",
      "Mereka meminta wang melalui transfer bank, mata wang kripto atau kad hadiah",
      "Selepas mendapat wang, mereka meminta lagi atau terus hilang",
    ],
    redFlags: [
      "Mereka mengaku berada di luar negara (tentera, pekerja pelantar minyak, doktor) dan tidak pernah boleh berjumpa",
      "Hubungan bergerak terlalu cepat, dengan luahan cinta yang keterlaluan",
      "Sentiasa ada alasan untuk tidak video call, atau kualiti videonya teruk secara mencurigakan",
      "Mereka mula meminta wang beberapa minggu selepas berkenalan, walaupun jumlah pertama itu kecil",
      "Profil media sosial mereka ada sangat sedikit post dan kawan, atau baru dibuka",
      "Mereka kata mahu datang melawat anda, tetapi selalu ada \"masalah\" yang memerlukan wang dahulu",
    ],
    whatToDo: [
      "Hentikan semua komunikasi jika anda mengesyaki love scam. Orang yang anda sayangi itu tidak wujud",
      "Cari gambar profil mereka dengan carian imej untuk lihat sama ada ia dicuri",
      "Semak nombor telefon atau e-mel mereka di ScamGuards",
      "Bercakap dengan keluarga atau kawan tentang hubungan itu. Scammer memang sengaja mengasingkan anda",
      "Laporkan kepada polis dan bank anda jika sudah menghantar wang",
      "Laporkan butiran scammer itu di ScamGuards untuk melindungi orang lain",
    ],
    faqs: [
      {
        question: "Macam mana nak tahu ia love scam?",
        answer:
          "Tanda paling besar: mereka meminta wang. Pasangan yang ikhlas tidak akan meminta transfer bank daripada orang yang belum pernah mereka jumpa. Jika seseorang yang belum pernah anda jumpa meminta wang atas apa-apa alasan, hampir pasti ia scam.",
      },
      {
        question: "Boleh ke scammer guna video call?",
        answer:
          "Boleh. Ada scammer yang menggunakan video yang sudah dirakam atau teknologi deepfake. Berwaspada jika kualiti video sentiasa teruk, jika mereka mengelak menunjukkan sesuatu yang anda minta, atau jika panggilan selalu \"terputus\".",
      },
      {
        question: "Saya malu. Perlu ke saya buat laporan?",
        answer:
          "Ya. Mangsa love scam bukan orang bodoh; scammer ini memang mahir memanipulasi emosi. Laporan anda membantu polis mengesan sindiket dan melindungi orang lain. Anda boleh melapor tanpa nama di ScamGuards.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "love scam",
      "love scam malaysia",
      "penipuan cinta",
      "scam cinta online",
      "tanda love scam",
      "love scam whatsapp",
      "cara lapor love scam",
    ],
  },
  {
    slug: "investment-scam",
    title: "Scam Pelaburan",
    h1: "Scam Pelaburan di Malaysia: Forex, Crypto dan Skim Ponzi",
    metaTitle: "Scam Pelaburan: Forex, Crypto, Skim Ponzi | ScamGuards",
    metaDescription:
      "Scam pelaburan menjanjikan pulangan terjamin daripada forex, crypto atau emas. Cara kenal platform palsu, semak dengan SC dan BNM, dan buat laporan.",
    tldr: "Scam pelaburan menjanjikan pulangan terjamin melalui forex, crypto atau skim Ponzi. Kerugiannya paling besar antara semua scam online di Malaysia: 9,296 kes dan lebih RM1.37 bilion hilang dari Januari hingga November 2025, kira-kira separuh daripada semua kerugian scam online dalam tempoh itu. Jika seseorang menjanjikan pulangan terjamin, anggap ia scam.",
    stats: "9,296 kes · Kerugian lebih RM1.37 bilion, Januari hingga November 2025 · Kerugian tertinggi antara semua jenis (Sumber: PDRM)",
    what: "Scam pelaburan menjanjikan pulangan yang terlalu tinggi dengan risiko yang kecil atau tiada langsung. Di Malaysia, ia biasanya muncul sebagai skim dagangan forex, platform mata wang kripto, program pelaburan emas, atau skim Ponzi dan piramid. Scammer membina laman web dan aplikasi yang nampak profesional, menunjukkan tangkapan skrin keuntungan palsu, dan menggunakan \"pelabur berjaya\" untuk menarik mangsa.",
    howItWorks: [
      "Anda nampak iklan di media sosial, atau dijemput kawan menyertai peluang pelaburan yang \"eksklusif\"",
      "Platform itu menunjukkan pulangan yang hebat setiap bulan dan nampak profesional",
      "Anda bermula dengan jumlah kecil dan melihat \"keuntungan\" di skrin. Kadang-kadang mereka benarkan anda mengeluarkan sedikit wang supaya anda percaya",
      "Anda melabur lebih banyak, dan selalunya mengajak keluarga dan kawan kerana ada bonus ajakan",
      "Apabila anda cuba mengeluarkan jumlah besar, platform itu meminta \"bayaran cukai\" atau \"yuran proses\", dan akhirnya tutup",
    ],
    redFlags: [
      "Pulangan terjamin. Tiada pelaburan sah yang boleh menjamin keuntungan",
      "Pulangan jauh lebih tinggi daripada kadar pasaran, terutamanya jika dibayar setiap bulan",
      "Anda didesak mengajak keluarga dan kawan untuk mendapat bonus (struktur piramid)",
      "Syarikat itu tidak berdaftar dengan Suruhanjaya Sekuriti Malaysia (SC) atau Bank Negara",
      "Nama syarikat itu ADA dalam senarai amaran pelabur SC atau senarai amaran pengguna kewangan BNM",
      "Sukar mengeluarkan wang, atau diminta membayar \"yuran\" sebelum wang boleh dikeluarkan",
    ],
    whatToDo: [
      "Semak syarikat itu dalam senarai amaran pelabur SC di www.sc.com.my",
      "Semak butiran orang itu di ScamGuards sebelum melabur",
      "Jangan melabur wang yang anda tidak sanggup hilang hanya kerana janji di media sosial",
      "Laporkan kepada Suruhanjaya Sekuriti Malaysia jika skim itu melibatkan sekuriti",
      "Laporkan kepada BNM jika ia melibatkan perbankan atau pinjaman wang",
      "Laporkan butiran scammer itu di ScamGuards untuk memberi amaran kepada orang lain",
    ],
    faqs: [
      {
        question: "Macam mana nak semak syarikat pelaburan itu sah?",
        answer:
          "Semak laman web Suruhanjaya Sekuriti Malaysia (sc.com.my) dan Bank Negara Malaysia (bnm.gov.my) untuk senarai entiti berlesen. Semak juga senarai amaran mereka untuk syarikat yang sudah dikenal pasti. Jika syarikat itu tidak berdaftar, jangan melabur.",
      },
      {
        question: "Kawan saya sudah untung, jadi mesti betul kan?",
        answer:
          "Memang begitu cara skim Ponzi berfungsi. Pelabur awal dibayar dengan wang pelabur baharu supaya skim itu nampak benar. Apabila orang baharu semakin kurang, skim itu runtuh dan kebanyakan orang hilang semuanya. Keuntungan kawan anda datang daripada kerugian orang lain.",
      },
      {
        question: "Saya sudah melabur dalam skim scam. Boleh dapat balik duit?",
        answer:
          "Buat laporan polis dengan segera, dan laporkan kepada SC atau BNM. Jika jumlahnya besar, dapatkan nasihat peguam. Peluang untuk mendapat semula wang itu rendah, tetapi bertindak cepat boleh membantu. Simpan semua bukti: tangkapan skrin, transaksi dan perbualan.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "scam pelaburan",
      "penipuan pelaburan",
      "scam pelaburan forex",
      "scam crypto malaysia",
      "skim ponzi malaysia",
      "semak syarikat pelaburan",
      "pelaburan palsu",
    ],
  },
  {
    slug: "ecommerce-scam",
    title: "Scam Beli Barang Online",
    h1: "Scam Beli Barang Online: Facebook, Mudah dan Penjual WhatsApp",
    metaTitle: "Scam Beli Online: Semak Penjual Facebook, Mudah",
    metaDescription:
      "Beli di Facebook Marketplace, Mudah atau WhatsApp? Cara semak penjual sebelum bayar, tanda amaran, dan penjual yang baru dilaporkan di Malaysia.",
    tldr: "Dalam scam beli online, penjual palsu di Shopee, Carousell, Facebook Marketplace atau Lazada mengambil wang anda dan tidak menghantar barang. Polis merekodkan 14,881 kes penipuan e-dagang dari Januari hingga November 2025, dengan kerugian RM123.7 juta. Peraturan paling penting: jangan sekali-kali bayar di luar sistem perlindungan pembayaran platform.",
    stats: "14,881 kes · Kerugian RM123.7 juta, Januari hingga November 2025 · Jenis kedua paling kerap (Sumber: PDRM)",
    what: "Scam beli online melibatkan penjual palsu di platform seperti Shopee, Lazada, Carousell, Facebook Marketplace dan Mudah. Mereka mengiklankan barang (selalunya barang elektronik, barang berjenama atau tiket konsert) dengan harga menarik dan mengambil bayaran. Selepas itu mereka tidak menghantar apa-apa, atau menghantar barang palsu, rosak atau lain daripada yang dipesan.",
    sections: [
      {
        heading: "Cara Semak Penjual di Facebook Marketplace, Mudah atau WhatsApp",
        content:
          "Di sini anda biasanya membayar terus ke akaun bank orang yang tidak dikenali, dan tiada sesiapa memegang wang itu untuk anda. Jadi semak dahulu:\n\n1. **Minta nombor telefon dan akaun bank sebelum setuju membeli.** Penjual sebenar tiada sebab untuk menyembunyikannya.\n2. **Cari kedua-duanya** di [ScamGuards](/search) dan [Semak Mule PDRM](https://semakmule.rmp.gov.my/).\n3. **Berhenti di skrin pengesahan aplikasi bank** dan bandingkan nama penerima dengan nama penjual. Tidak sepadan? Batalkan. Lihat [cara semak akaun bank](/semak-akaun-bank-scammer).\n4. **Minta video baharu barang itu** bersama nama anda dan tarikh hari ini di atas kertas.\n5. **Cari gambar itu** di Google Lens untuk lihat sama ada ia diambil daripada iklan lain.\n6. **Jumpa dan periksa barang sebelum bayar**, di tempat awam. Jika barang perlu dipos, guna platform yang ada checkout sendiri.\n\nBeli di Shopee, Lazada atau Carousell? Platform itu ada checkout, jadi nasihatnya berbeza: [cara kenal pasti penjual palsu di Shopee dan Carousell](/blog/scam-shopee-carousell-malaysia-bm).",
      },
      {
        heading: "Penjual Pun Boleh Kena Scam",
        content:
          "- **Tangkapan skrin bayaran palsu.** 'Pembeli' menghantar resit dan mahu barang itu sekarang. Pastikan wang sudah masuk dalam aplikasi bank anda sendiri sebelum menyerahkan apa-apa.\n- **'Anda perlu bayar dahulu untuk terima duit.'** Anda tidak perlu membayar yuran, memasukkan nombor kad atau berkongsi TAC untuk menerima bayaran.\n- **Pautan untuk 'tuntut' bayaran.** Jangan buka. Ia bertujuan mencuri login bank anda.",
      },
      {
        heading: "Sudah Bayar, Tetapi Kedai Tak Hantar Barang?",
        content:
          "Mula-mula, tentukan masalah anda yang mana satu.\n\n**Scammer yang sudah hilang:** telefon talian penipuan bank anda dan 997, kemudian buat laporan polis. Ikut [langkah-langkah jika kena tipu online](/blog/kena-tipu-online-apa-nak-buat).\n\n**Perniagaan sebenar yang enggan memulangkan wang:** anda mungkin boleh membuat tuntutan di Tribunal Tuntutan Pengguna Malaysia. Ia mendengar tuntutan sehingga RM50,000, dan yuran pemfailan ialah RM5 ([TTPM](https://ttpm.kpdn.gov.my/soalan-lazim.html)). Soalan Lazimnya tidak menyatakan sama ada ia meliputi orang perseorangan yang menjual barang sendiri, jadi tanya dahulu di 1-800-88-9811.",
      },
    ],
    howItWorks: [
      "Penipu membuat iklan barang yang dicari ramai dengan harga sedikit di bawah pasaran (tidak terlalu murah sampai mencurigakan)",
      "Mereka mungkin ada ulasan palsu, atau akaun baharu yang dibuat supaya nampak boleh dipercayai",
      "Mereka memujuk anda membayar di luar sistem perlindungan platform (transfer bank terus, urusan di WhatsApp)",
      "Selepas anda bayar, mereka hilang, menghantar barang palsu, atau menghantar kotak kosong",
      "Jika anda bayar melalui platform, mereka mungkin memberi nombor penghantaran palsu supaya wang dilepaskan secara automatik",
    ],
    redFlags: [
      "Penjual minta anda bayar di luar platform (transfer bank terus, WhatsApp)",
      "Harga jauh lebih rendah daripada semua penjual lain untuk barang yang sama",
      "Akaun penjual sangat baharu, dengan sedikit atau tiada ulasan sebenar",
      "Penjual mendesak: 'tinggal satu sahaja', 'ada orang lain nak beli'",
      "Gambar barang nampak seperti gambar stok, atau dicuri daripada iklan lain",
      "Penjual tidak dapat memberi butiran khusus tentang barang itu apabila ditanya",
    ],
    whatToDo: [
      "Sentiasa bayar melalui sistem pembayaran platform, bukan transfer terus",
      "Semak nombor telefon atau akaun bank penjual di ScamGuards sebelum bayar",
      "Baca ulasan dengan teliti dan cari corak ulasan palsu (ayat hampir sama, tarikh yang sama)",
      "Guna COD (bayar semasa terima) jika ada, terutamanya untuk barang mahal",
      "Buka pertikaian melalui platform jika anda menerima barang yang salah atau palsu",
      "Laporkan penjual itu di ScamGuards supaya pembeli lain diberi amaran",
    ],
    faqs: [
      {
        question: "Selamat ke beli barang di Facebook Marketplace?",
        answer:
          "Anggap setiap penjual sebagai orang yang tidak dikenali. Jika anda bayar melalui transfer bank, tiada sesiapa memegang wang itu untuk anda. Semak nombor telefon dan akaun bank penjual dahulu, dan jumpa untuk memeriksa barang sebelum bayar.",
      },
      {
        question: "Selamat ke beli di Shopee dan Lazada?",
        answer:
          "Secara umumnya ya, JIKA anda bayar melalui platform dan tidak transfer wang terus. Kedua-dua platform ada perlindungan pembeli. Risikonya meningkat apabila penjual memujuk anda berurusan di luar platform.",
      },
      {
        question: "Macam mana nak minta refund dari Shopee atau Lazada?",
        answer:
          "Buka pertikaian melalui pusat penyelesaian platform sebelum tempoh pengesahan automatik tamat. Sertakan bukti (gambar barang yang salah, tangkapan skrin perbualan). Platform akan melihat bukti kedua-dua pihak sebelum membuat keputusan.",
      },
      {
        question: "Orang guna gambar saya untuk menipu. Apa nak buat?",
        answer:
          "Laporkan iklan palsu itu kepada platform dengan segera. Simpan tangkapan skrin sebagai bukti. Buat laporan polis jika seseorang menyamar sebagai anda. Laporkan juga di ScamGuards supaya orang yang menyemak akaun itu diberi amaran.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "scam beli online",
      "penipuan beli online",
      "cara semak penjual online",
      "scammer facebook marketplace",
      "scammer mudah",
      "scam shopee",
      "scam carousell",
      "penjual online tak hantar barang",
      "semak penjual facebook",
    ],
  },
  {
    slug: "gold-silver-scam",
    title: "Scam Emas & Perak",
    h1: "Scam Pelaburan Emas & Perak di Malaysia",
    metaTitle: "Scam Emas & Perak: Peniaga Palsu | ScamGuards",
    metaDescription:
      "Peniaga emas dan perak palsu menjanjikan harga murah atau jaminan beli balik. Kenali tanda amaran dan cara semak peniaga sebelum anda bayar.",
    tldr: "Scam emas dan perak di Malaysia mengambil kesempatan atas kepercayaan orang kita kepada logam berharga. Peniaga palsu menawarkan harga bawah pasaran atau jaminan beli balik, kemudian hilang bersama wang anda. Bank Negara Malaysia dan Suruhanjaya Sekuriti ada menerbitkan senarai amaran, jadi semak nama syarikat di situ sebelum bayar.",
    what: "Scammer emas dan perak membuka perniagaan palsu, menawarkan emas pada harga bawah pasaran, menjalankan skim simpanan emas dengan pulangan terjamin, atau menjual barang saduran emas sebagai emas tulen. Ada yang beroperasi seperti perniagaan biasa selama berbulan-bulan sebelum hilang bersama wang pelabur.",
    howItWorks: [
      "Syarikat menawarkan emas pada harga jauh di bawah pasaran, kononnya kerana membeli \"terus dari lombong\"",
      "Mereka mungkin ada kedai, pejabat atau laman web yang hebat supaya nampak sah",
      "Skim simpanan emas menjanjikan pulangan bulanan atas \"pelaburan\" emas anda",
      "Pada mulanya pulangan dibayar menggunakan wang pelabur baharu (struktur Ponzi)",
      "Apabila cukup wang dikutip, syarikat itu hilang dan pejabatnya dikosongkan",
    ],
    redFlags: [
      "Harga emas jauh lebih rendah daripada harga LBMA atau pasaran tempatan. Kalau terlalu murah, besar kemungkinan bukan emas tulen",
      "Pulangan bulanan terjamin. Harga emas turun naik, jadi pulangan tidak boleh dijamin",
      "Syarikat itu tidak dapat menunjukkan pendaftaran atau lesen yang boleh anda semak sendiri",
      "Taktik jualan yang mendesak dan tawaran \"masa terhad\"",
      "Mereka tidak memberi sijil ketulenan (assay) atau dokumen yang lengkap untuk emas itu",
      "Anda tidak boleh mengambil emas anda. Ia sentiasa \"disimpan dengan selamat\" untuk anda",
    ],
    whatToDo: [
      "Minta butiran pendaftaran peniaga dan semak sendiri dengan pihak berkuasa sebelum membeli. Untuk aduan pengguna, hubungi KPDN",
      "Sahkan ketulenan emas dengan ujian bebas",
      "Semak butiran peniaga di ScamGuards sebelum berurusan",
      "Semak senarai amaran pengguna BNM untuk skim emas yang sudah dikenal pasti",
      "Jika melabur, ambil sendiri emas itu. Jangan tinggalkan emas dengan pihak yang bukan bank",
      "Laporkan peniaga yang mencurigakan di ScamGuards untuk melindungi pembeli lain",
    ],
    faqs: [
      {
        question: "Macam mana nak tahu emas itu tulen?",
        answer:
          "Emas tulen biasanya datang dengan sijil ketulenan dan cap mutu (916, 999 dan sebagainya), dan boleh diuji oleh mana-mana tukang emas bebas. Berwaspada jika penjual enggan membenarkan ujian bebas atau tidak memberi dokumen.",
      },
      {
        question: "Selamat ke akaun simpanan emas?",
        answer:
          "Pilih akaun simpanan emas daripada bank berlesen (contohnya Maybank, CIMB atau Public Bank). Pihak bukan bank yang menawarkan simpanan emas dengan pulangan terjamin berkemungkinan besar scam.",
      },
      {
        question: "Saya melabur dalam skim emas yang sudah tutup. Apa nak buat?",
        answer:
          "Buat laporan polis dengan segera. Laporkan juga kepada Bank Negara dan KPDN. Jika boleh, cari mangsa lain dan dapatkan nasihat peguam tentang tindakan bersama. Simpan semua rekod transaksi dan perbualan.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "scam emas",
      "penipuan emas",
      "scam pelaburan emas",
      "peniaga emas palsu",
      "skim simpanan emas scam",
      "emas palsu",
      "scam perak",
    ],
  },
  {
    slug: "loan-scam",
    title: "Scam Pinjaman",
    h1: "Scam Pinjaman: Cara Semak Syarikat Pinjaman Berlesen",
    metaTitle: "Scam Pinjaman: Semak Lesen KPKT Dahulu | ScamGuards",
    metaDescription:
      "Diminta bayar yuran sebelum pinjaman masuk? Jangan bayar. Cara semak syarikat pinjaman berlesen KPKT atau scam, dan apa nak buat jika sudah bayar.",
    tldr: "Scam pinjaman ialah tawaran pinjaman peribadi palsu yang biasanya diiklankan di Facebook, TikTok, WhatsApp atau Telegram. Selepas anda memohon, anda diberitahu pinjaman sudah lulus, tetapi perlu bayar yuran, insurans atau deposit dahulu. Anda bayar, yuran lain pula diminta, dan pinjaman tidak pernah masuk. Pemberi pinjam wang di Malaysia dilesenkan oleh Kementerian Perumahan dan Kerajaan Tempatan (KPKT), jadi semak lesen mereka sebelum membayar apa-apa.",
    what: "Dalam scam pinjaman, seseorang menyamar sebagai pemberi pinjam wang, ejen bank atau 'perunding pinjaman' dan menjanjikan kelulusan segera, selalunya 'tanpa CTOS, tanpa CCRIS, blacklist pun boleh'. Mereka mengumpul IC, slip gaji dan butiran bank anda, memberitahu pinjaman sudah lulus, kemudian meminta anda membayar sesuatu sebelum wang dilepaskan: yuran proses, duti setem, insurans, 'deposit untuk buktikan anda mampu bayar', atau bayaran untuk 'buka beku' pinjaman. Setiap bayaran diikuti alasan baharu untuk membayar lagi. Pinjaman itu tidak wujud.",
    sections: [
      {
        heading: "Cara Semak Syarikat Pinjaman Itu Betul atau Scam",
        content:
          "Buat ini sebelum anda hantar IC, slip gaji atau apa-apa bayaran.\n\n1. **Semak lesen.** Cari nama syarikat itu dalam aplikasi percuma KPKT, **i-KrediKom**, atau telefon KPKT di **03-8000 8000** ([KPKT](https://www.kpkt.gov.my/index.php/pages/view/585)). Aplikasi itu meliputi Semenanjung Malaysia; untuk pemberi pinjam di Sabah, Sarawak atau Labuan, tanya pihak berkuasa pelesenan di sana ([RinggitPlus](https://ringgitplus.com/en/blog/personal-finance-news/new-digital-portal-to-monitor-licensed-moneylenders-in-real-time.html)).\n2. **Telefon sendiri syarikat itu.** Scammer meminjam nama syarikat berlesen yang sebenar. Guna nombor telefon dalam rekod rasmi, bukan nombor dalam iklan atau chat.\n3. **Baca iklan itu.** KPKT menyatakan iklan pemberi pinjam wang mesti memaparkan nombor lesen, nombor permit iklan, nama, alamat dan nombor telefon pemberi pinjam, serta kadar faedah.\n4. **Tanya di mana anda akan tandatangan.** KPKT menyatakan transaksi pinjaman hanya boleh dilakukan di alamat premis yang diluluskan. Jika semuanya melalui WhatsApp, berhenti.\n5. **Semak nombor telefon dan akaun bank mereka** di [ScamGuards](/search) dan [Semak Mule](https://semakmule.rmp.gov.my/).\n\n**Pinjaman bank?** Telefon bank itu di nombor pada laman webnya sendiri, dan tanya sama ada ejen dan tawaran itu benar.",
      },
      {
        heading: "Kena Blacklist: Boleh ke Mohon Pinjaman Online?",
        content:
          "Di sinilah anda perlu paling berhati-hati. 'Blacklist pun lulus' disasarkan kepada orang yang ditolak bank dan mungkin sanggup bayar yuran kerana terdesak.\n\n- **Tiada siapa boleh jamin lulus** sebelum melihat pendapatan dan dokumen anda. Tawaran seperti itu ialah tanda amaran.\n- **Soalan Lazim KPKT tidak menyebut tentang rekod kredit**, jadi setiap pemberi pinjam berlesen membuat keputusan sendiri. Semak lesen dahulu, seperti di atas.\n- **Jangan bayar untuk diluluskan**, untuk 'bersihkan' rekod CCRIS atau CTOS, atau untuk lepaskan wang pinjaman.\n\n**Susah nak bayar hutang bank?** Bercakap dengan **AKPK** sebelum meminjam lagi. Ia ditubuhkan oleh Bank Negara Malaysia, bantuan pengurusan hutangnya percuma, dan ia tidak menggunakan ejen: telefon **03-2616 7766** ([AKPK](https://www.akpk.org.my/debt-management)).",
      },
    ],
    howItWorks: [
      "Anda nampak iklan atau terima mesej menawarkan pinjaman segera yang mudah lulus, walaupun rekod kredit anda teruk",
      "'Ejen' itu memindahkan perbualan ke WhatsApp atau Telegram dan minta salinan IC, slip gaji dan butiran akaun bank anda",
      "Mereka hantar surat kelulusan atau perjanjian yang nampak rasmi, kadang-kadang guna nama syarikat sebenar atau logo kerajaan",
      "Sebelum duit dilepaskan, anda diminta transfer yuran atau deposit ke akaun bank, selalunya akaun atas nama individu",
      "Selepas anda bayar, caj baharu pula muncul (denda 'salah nombor akaun', cukai, insurans, yuran buka beku) sehingga anda berhenti bayar, kemudian mereka block anda",
    ],
    redFlags: [
      "Anda diminta bayar apa-apa sebelum duit pinjaman masuk ke akaun anda",
      "Bayaran diminta ke akaun bank peribadi, bukan akaun syarikat di premis pemberi pinjam",
      "Kelulusan 'dijamin' walau apa pun rekod kredit anda",
      "Iklan tiada nombor lesen pemberi pinjam wang atau nombor permit iklan",
      "Nama pemberi pinjam tiada dalam senarai pemberi pinjam wang berlesen KPKT",
      "Semua urusan melalui WhatsApp atau Telegram, tiada pejabat yang boleh dikunjungi",
      "Mereka minta login perbankan internet, TAC atau OTP anda",
      "Kadar faedah melebihi had sah bagi pemberi pinjam wang berlesen (18% setahun tanpa cagaran, 12% dengan cagaran, menurut KPKT)",
    ],
    whatToDo: [
      "Semak lesen pemberi pinjam dalam aplikasi i-KrediKom KPKT, atau telefon KPKT di 03-8000 8000, sebelum hantar dokumen atau buat bayaran",
      "Jangan sekali-kali bayar yuran atau deposit untuk 'lepaskan' pinjaman",
      "Semak akaun bank yang mereka minta anda bayar di ScamGuards dan Semak Mule PDRM sebelum transfer",
      "Jika sudah bayar, telefon talian penipuan bank anda dan Pusat Respons Scam Kebangsaan (NSRC) di 997 segera, kemudian buat laporan polis",
      "Jika anda pernah hantar salinan IC atau selfie bersama IC, semak rekod CCRIS anda melalui eCCRIS Bank Negara Malaysia untuk pinjaman yang anda tidak mohon",
      "Laporkan nombor telefon dan akaun bank itu di ScamGuards supaya peminjam lain diberi amaran",
    ],
    faqs: [
      {
        question: "Bolehkah pemberi pinjam wang berlesen minta bayaran sebelum pinjaman diberi?",
        answer:
          "Menurut Soalan Lazim pemberi pinjam wang KPKT, di bawah seksyen 23 Akta Pemberi Pinjam Wang 1951, kos pinjaman yang boleh dikenakan hanyalah duti setem dan kos guaman yang dibenarkan oleh Akta; caj lain boleh dituntut semula oleh peminjam atau ditolak daripada hutang. 'Yuran proses' atau 'deposit' yang diminta sebelum duit dilepaskan ialah tanda biasa scam pinjaman.",
      },
      {
        question: "Bagaimana nak semak pemberi pinjam wang berlesen?",
        answer:
          "Cari nama pemberi pinjam dalam aplikasi i-KrediKom KPKT (Semenanjung Malaysia), atau telefon KPKT di 03-8000 8000. KPKT juga menyatakan setiap iklan pemberi pinjam wang mesti memaparkan nombor lesen, nombor permit iklan, nama, alamat dan nombor telefon pemberi pinjam, serta kadar faedah.",
      },
      {
        question: "Boleh ke saya mohon pinjaman peribadi online jika saya blacklist?",
        answer:
          "Berhati-hati, kerana scammer menyasarkan orang yang pernah ditolak bank. Tiada pemberi pinjam boleh menjamin kelulusan, dan KPKT menyatakan transaksi pinjaman wang berlesen hanya boleh dilakukan di premis yang diluluskan. Semak lesen dahulu, dan jangan bayar yuran untuk diluluskan. Untuk hutang bank, AKPK membantu secara percuma di 03-2616 7766.",
      },
      {
        question: "Berapa kadar faedah maksimum pemberi pinjam wang berlesen?",
        answer:
          "Menurut KPKT, tidak melebihi 12% setahun bagi pinjaman bercagar dan 18% setahun bagi pinjaman tidak bercagar.",
      },
      {
        question: "Saya sudah hantar IC kepada pemberi pinjam palsu. Apa nak buat?",
        answer:
          "Semak rekod CCRIS anda melalui eCCRIS Bank Negara Malaysia untuk pinjaman atau kad yang anda tidak mohon, beritahu bank anda, dan buat laporan polis. Jika anda juga sudah membayar, telefon bank dan 997 secepat mungkin.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "scam pinjaman",
      "scammer pinjaman",
      "semak syarikat pinjaman berlesen",
      "pinjaman blacklist online",
      "penipuan pinjaman peribadi",
      "pinjaman bayar dulu scam",
      "semak lesen kpkt",
      "pinjaman peribadi segera scam",
    ],
  },
  {
    slug: "telegram-job-scam",
    title: "Scam Kerja Telegram",
    h1: "Scam Kerja Telegram dan Kerja Part Time di Malaysia",
    metaTitle: "Scam Kerja Telegram & Kerja Part Time | ScamGuards",
    metaDescription:
      "Kerja 'like dan share', bayaran kecil di awal, kemudian diminta deposit. Cara scam kerja Telegram dan WhatsApp berlaku, dan apa perlu dibuat.",
    tldr: "Scam kerja Telegram menawarkan kerja sambilan mudah, seperti like video, follow akaun atau beri rating produk, dengan komisen. Bayaran kecil pertama memang masuk, untuk menang kepercayaan anda. Kemudian anda diminta bayar deposit atau 'top up' untuk buka tugasan lebih besar atau keluarkan pendapatan, dan duit itu hilang. Jabatan Siasatan Jenayah Komersial (JSJK) Bukit Aman melaporkan kes penipuan kerja sambilan meningkat lebih dua kali ganda pada 2025 berbanding 2024.",
    stats:
      "Kes penipuan kerja sambilan meningkat lebih dua kali ganda pada 2025 berbanding 2024 (Sumber: Jabatan Siasatan Jenayah Komersial PDRM, Januari 2026)",
    what: "Scam kerja sambilan, yang selalunya dijalankan melalui Telegram atau WhatsApp, membayar anda sedikit di awal untuk tugasan online yang mudah, kemudian meminta anda pula membayar. 'Kerja' itu mengikut skrip: seorang 'penyambut tetamu' atau 'mentor' memberi tugasan, group yang penuh dengan 'ahli' lain berkongsi tangkapan skrin pendapatan, dan sebuah laman web menunjukkan baki anda bertambah. Untuk menyiapkan set tugasan seterusnya atau mengeluarkan wang, anda perlu transfer dahulu. Baki di laman web itu tidak pernah dibayar. Ada juga yang mahu menggunakan akaun bank anda untuk 'terima gaji' atau memindahkan wang, dan itu menjadikan anda keldai akaun.",
    howItWorks: [
      "Anda terima mesej dari nombor tidak dikenali di WhatsApp atau Telegram, atau nampak iklan, menawarkan kerja dari rumah dengan gaji harian lumayan",
      "Tugasan pertama mudah, contohnya like video, follow akaun atau beri rating produk, dan anda terima komisen kecil",
      "Anda dimasukkan ke group Telegram di mana 'ahli' lain berkongsi tangkapan skrin pendapatan besar",
      "Anda diminta bayar untuk tugasan 'prepaid' atau 'merchant', atau top up akaun, dengan janji pulangan lebih besar",
      "Baki di laman web mereka makin besar, tetapi untuk keluarkan duit perlu bayar lagi (cukai, yuran, 'combo task' yang perlu disiapkan), dan akhirnya anda diblock",
    ],
    redFlags: [
      "Tawaran kerja yang anda tidak pernah mohon, dari nombor tidak dikenali di WhatsApp atau Telegram",
      "Dibayar hanya untuk like, follow, share atau review",
      "Diminta bayar deposit, yuran latihan, permit atau 'top up' untuk dapat atau kekalkan kerja",
      "Pendapatan anda hanya wujud sebagai baki di laman web atau aplikasi mereka",
      "Bayaran ke akaun bank peribadi yang bertukar daripada satu tugasan ke tugasan lain",
      "Didesak menyiapkan set tugasan dengan cepat, atau 'combo task' yang memerlukan wang lagi",
      "Diminta guna akaun bank anda sendiri untuk terima atau pindahkan duit bagi pihak 'syarikat'",
    ],
    whatToDo: [
      "Berhenti bayar. Duit yang dibayar untuk 'buka' pengeluaran tidak akan dipulangkan",
      "Jangan bayar untuk dapat kerja: JSJK Bukit Aman menyatakan majikan sebenar tidak akan minta pemohon membayar",
      "Semak akaun bank dan nombor telefon yang mereka beri di ScamGuards dan Semak Mule PDRM",
      "Jangan benarkan sesiapa guna akaun bank, kad ATM atau perbankan internet anda, walau apa pun tawarannya",
      "Jika sudah bayar, telefon talian penipuan bank anda dan Pusat Respons Scam Kebangsaan (NSRC) di 997 segera, kemudian buat laporan polis",
      "Laporkan akaun Telegram atau WhatsApp itu dalam aplikasi, dan laporkan nombor serta akaun bank di ScamGuards",
    ],
    faqs: [
      {
        question: "Mereka sudah bayar komisen. Masih boleh jadi scam?",
        answer:
          "Ya. Bayaran kecil di awal ialah cara scam ini menang kepercayaan sebelum minta anda bayar. Kerja yang bayar anda untuk like kemudian minta anda deposit duit ialah scam, walaupun bayaran pertama memang masuk.",
      },
      {
        question: "Majikan sebenar akan minta saya bayar untuk mula kerja?",
        answer:
          "Tidak. Pengarah Jabatan Siasatan Jenayah Komersial Bukit Aman, Datuk Rusdi Mohd Isa, berkata pada Januari 2026 bahawa majikan yang sah tidak akan meminta pemohon membayar untuk mendapat kerja.",
      },
      {
        question: "Mereka nak guna akaun bank saya untuk terima gaji. Boleh?",
        answer:
          "Tidak. Membenarkan orang lain guna atau kawal akaun bank anda ialah kesalahan di bawah seksyen 424B Kanun Keseksaan, yang ditambah pada 2024 untuk menangani akaun keldai. Tolak, dan laporkan permintaan itu.",
      },
      {
        question: "Boleh ke saya dapat balik deposit yang sudah dibayar?",
        answer:
          "Bertindak cepat: telefon bank anda dan 997 sebaik sahaja anda sedar, kerana wang hanya boleh ditahan selagi ia masih dalam akaun penerima. Wang tidak dijamin dapat balik. Berwaspada dengan sesiapa yang kemudian menawarkan untuk mendapatkan semula wang anda dengan bayaran; itu selalunya scam kedua.",
      },
    ],
    updatedAt: MALAY_GUIDES_UPDATED,
    keywords: [
      "scam kerja telegram",
      "scam kerja part time",
      "penipuan kerja sambilan",
      "scam like dan share",
      "kerja online scam",
      "scam kerja whatsapp",
      "kerja part time scam",
    ],
  },
];

/** Malay wording for source labels that are not simply names. */
const SOURCE_LABELS_MS: Record<string, string> = {
  [BY_TYPE_SOURCE.url]: "Angka PDRM bagi Januari hingga November 2025, dilaporkan oleh The Vibes (Dis 2025)",
  "https://www.rmp.gov.my/": "Jabatan Siasatan Jenayah Komersial PDRM",
  "https://www.bnm.gov.my/financial-consumer-alert-list": "Bank Negara Malaysia: Senarai Amaran Pengguna Kewangan",
  "https://www.sc.com.my/investor-alert-list": "Suruhanjaya Sekuriti Malaysia: Senarai Amaran Pelabur",
  "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline": "MyGOV: Talian NSRC 997",
  "https://www.cgccards.com/news/article/13180/": "CGC Cards: amaran kad One Piece palsu (dalam bahasa Inggeris)",
  "https://www.malaymail.com/news/singapore/2024/07/05/jail-for-man-who-cheated-around-rm345000-from-carousell-users-who-pre-ordered-pokemon-one-piece-trading-cards/142771":
    "Malay Mail (Jul 2024): penjara kerana scam pre-order kad Pokemon dan One Piece di Singapura (dalam bahasa Inggeris)",
  "https://www.malaymail.com/news/malaysia/2024/12/17/police-bust-up-40-groups-running-online-scams-from-malaysia-collar-426-suspects/160241":
    "Malay Mail (Dis 2024): polis tumpaskan 40 kumpulan scam online (dalam bahasa Inggeris)",
  "https://ttpm.kpdn.gov.my/soalan-lazim.html": "Tribunal Tuntutan Pengguna Malaysia (TTPM): Soalan Lazim",
  "https://freemalaysiatoday.com/category/nation/2024/09/03/32600-fraud-scam-posts-removed-by-mcmc-this-year":
    "Free Malaysia Today (Sep 2024): MCMC buang post penipuan dan scam (dalam bahasa Inggeris)",
  "https://www.kpdn.gov.my/": "Kementerian Perdagangan Dalam Negeri dan Kos Sara Hidup (KPDN)",
  "https://www.kpkt.gov.my/index.php/pages/view/585": "KPKT: Soalan Lazim pemberi pinjam wang (lesen, had faedah, i-KrediKom)",
  "https://ringgitplus.com/en/blog/personal-finance-news/new-digital-portal-to-monitor-licensed-moneylenders-in-real-time.html":
    "RinggitPlus (Nov 2025): di mana hendak semak lesen pemberi pinjam wang (dalam bahasa Inggeris)",
  "https://www.akpk.org.my/debt-management": "AKPK: bantuan percuma untuk hutang bank",
  "https://www.thestar.com.my/news/nation/2026/01/26/steep-rise-in-part-time-job-scams-last-year-says-bukit-aman-commercial-crime-chief":
    "The Star (Jan 2026): pengarah JSJK tentang peningkatan scam kerja sambilan (dalam bahasa Inggeris)",
  "https://www.thestar.com.my/news/nation/2026/01/10/cops-no-fees-for-job-applications":
    "The Star (Jan 2026): JSJK, tiada bayaran untuk mohon kerja (dalam bahasa Inggeris)",
};

/** The same source, labelled in Malay where the label is more than a name. */
export function malaySourceLabel(source: { label: string; url: string }): string {
  return SOURCE_LABELS_MS[source.url] ?? source.label;
}

export function getMalayGuide(slug: string): MalayGuide | undefined {
  return MALAY_GUIDES.find((g) => g.slug === slug);
}

/** The Malay guide of an English one. Every guide has one, so a gap fails the build. */
export function malayGuideFor(scam: ScamType): MalayGuide {
  const guide = getMalayGuide(scam.slug);
  if (!guide) throw new Error(`lib/scam-data-ms.ts has no Malay version of the "${scam.slug}" guide`);
  return guide;
}

/** Both versions of every guide, in the order the English list has. */
export const GUIDE_PAIRS = SCAM_TYPES.map((en) => ({ en, ms: malayGuideFor(en) }));
