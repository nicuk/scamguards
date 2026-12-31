import type { SCAM_TYPES as SCAM_TYPE_KEYS } from "@/lib/constants";
import { BY_TYPE_SOURCE } from "@/lib/scam-stats";

/** An extra part of a guide. `content` uses the blog's light markup. */
export interface ScamGuideSection {
  heading: string;
  content: string;
}

export interface ScamType {
  slug: string;
  title: string;
  /** Page heading when "<title> in Malaysia" is not what people search for. */
  h1?: string;
  metaTitle: string;
  metaDescription: string;
  heroEmoji: string;
  tldr: string;
  /**
   * A headline figure with its source named. Optional: leave it out rather
   * than state a number no official source gives.
   */
  stats?: string;
  what: string;
  /** Shown before "How This Scam Works". */
  sections?: ScamGuideSection[];
  /**
   * A report scam_type key (lib/constants.ts). When set, the page lists the
   * newest identifiers reported under that type, live from the database.
   */
  reportedType?: keyof typeof SCAM_TYPE_KEYS;
  howItWorks: string[];
  redFlags: string[];
  whatToDo: string[];
  /** Optional for the same reason as stats: never invent an example. */
  realExample?: string;
  sources: { label: string; url: string }[];
  faqs: { question: string; answer: string }[];
  keywords: string[];
  /** Last time the guide's text changed (YYYY-MM-DD). Drives the sitemap lastmod. */
  updatedAt: string;
}

// Date of the last content change to the six original guides (git log).
const ORIGINAL_GUIDES_UPDATED = "2026-12-24";

export const SCAM_TYPES: ScamType[] = [
  {
    slug: "macau-scam",
    title: "Macau Scam",
    metaTitle: "Macau Scam Malaysia - How to Spot & Report | ScamGuards",
    metaDescription:
      "Learn how Macau scams work in Malaysia. Scammers impersonate police, bank officers, or court officials to steal your money. Know the red flags and report scammers.",
    heroEmoji: "📞",
    tldr: "A Macau scam is a phone call from someone impersonating police, bank officers, or government officials who demand you transfer money to a \"safe account.\" Police count these calls under telecommunications fraud, the most common online crime in Malaysia: 28,698 cases and RM715.7 million lost from January to November 2025.",
    stats: "28,698 telecommunications fraud cases · RM715.7 million lost, January to November 2025 (Source: PDRM)",
    what: "A Macau scam is when criminals call you pretending to be police officers, bank officials, court officers, or government agencies like LHDN (tax) or KWSP. They claim you're involved in money laundering, have unpaid taxes, or a warrant for your arrest — then pressure you to transfer money to a \"safe account\" to clear your name.",
    howItWorks: [
      "You receive an unexpected call from someone claiming to be from the police, bank, LHDN, or court",
      "They tell you your IC or bank account is linked to a criminal case or money laundering",
      "They transfer you to a \"senior officer\" who sounds authoritative and threatening",
      "They pressure you to transfer all your savings to a \"safe account\" controlled by them",
      "Once you transfer, the money is immediately moved through multiple accounts and withdrawn",
    ],
    redFlags: [
      "Unexpected calls claiming you're involved in a crime you know nothing about",
      "Caller asks you NOT to tell anyone, especially family or your bank",
      "Requests to transfer money to a \"safe account\" or \"holding account\"",
      "Threats of arrest or legal action if you don't comply immediately",
      "Caller provides a fake \"case number\" or \"police report number\"",
      "Being transferred between multiple \"officers\" to build credibility",
    ],
    whatToDo: [
      "Hang up immediately — real police never ask for money transfers over the phone",
      "Call the real police at 999 or your local balai to verify",
      "Call your bank's official hotline if they claim to be from a bank",
      "Report the phone number on ScamGuards so others are warned",
      "Tell your family and friends about the call so they don't fall for it",
    ],
    sources: [
      { label: BY_TYPE_SOURCE.label, url: BY_TYPE_SOURCE.url },
      { label: "PDRM Commercial Crime Division", url: "https://www.rmp.gov.my/" },
      { label: "BNM Fraud Alerts", url: "https://www.bnm.gov.my/financial-consumer-alert-list" },
    ],
    faqs: [
      {
        question: "Will the police really call me about a case?",
        answer:
          "No. Malaysian police will never call you to demand money transfers. If there's a real case, they will issue an official summons or visit you in person. Any phone call asking for money is a scam.",
      },
      {
        question: "What if the caller knows my full name and IC number?",
        answer:
          "Scammers buy leaked personal data from data breaches. Knowing your name or IC does not make them legitimate. Real authorities already have your details and don't need to call to verify.",
      },
      {
        question: "Can I get my money back after a Macau scam?",
        answer:
          "It's very difficult but act fast. Report to your bank immediately to freeze the receiving account. File a police report, and call the National Scam Response Centre on 997.",
      },
    ],
    updatedAt: ORIGINAL_GUIDES_UPDATED,
    keywords: [
      "macau scam malaysia",
      "macau scam phone call",
      "police scam call malaysia",
      "penipuan macau",
      "scam panggilan polis",
      "how to report macau scam",
    ],
  },
  {
    slug: "tcg-collectibles-scam",
    title: "TCG & Collectibles Scam",
    h1: "One Piece & Pokemon Card Scams in Malaysia",
    metaTitle: "One Piece & Pokemon Card Scams in Malaysia | ScamGuards",
    metaDescription:
      "How to check a One Piece or Pokemon card seller in Malaysia before you pay, the red flags, and recently reported sellers. Cara semak penjual kad.",
    heroEmoji: "🃏",
    tldr: "In a card scam, a seller takes your bank transfer for a One Piece, Pokemon or other trading card, then sends nothing or sends a fake. Before you pay, check the seller's phone number and bank account on ScamGuards and PDRM's Semak Mule, ask for a live video of the exact card, and pay on meetup or through a platform's own checkout.",
    what: "TCG (trading card game) and collectibles scams happen mostly where the only way to pay is a direct bank transfer: WhatsApp groups, Facebook groups and marketplace chats. The seller posts photos of a card they don't have, or takes 'pre-orders' for boxes that never arrive. We found no separate police figure for card scams in Malaysia.",
    reportedType: "collectibles_scam",
    sections: [
      {
        heading: "How to Check a Card Seller Before You Pay",
        content:
          "1. **Ask for the bank account number before you agree to buy.** You need it to check it, and a real seller has no reason to hold it back.\n2. **Search the phone number and the account** on [ScamGuards](/search), then on PDRM's [Semak Mule](https://semakmule.rmp.gov.my/). They hold different reports.\n3. **Compare the names.** The name your bank app shows should match the person you are dealing with.\n4. **Ask for a live video call or a fresh video** of the exact card, front and back, next to a paper with your name and today's date.\n5. **Search the photos.** Run them through Google Lens to see if they came from another listing.\n6. **Choose how you pay.** Meet up and inspect the card, or use a platform's own checkout. On Carousell that means the **Buy** button, which comes with Buyer Protection.\n\nFinding no reports does not make a seller safe. It only means nobody has reported them yet.",
      },
      {
        heading: "Pre-Orders: The Riskiest Way to Buy",
        content:
          "With a pre-order you pay weeks before anyone expects a delivery, so a scammer has time to collect from many buyers before the first one complains.\n\nIt has happened across the border. In 2024 a man in Singapore was jailed after taking nearly S$115,000 from 25 Carousell users for Pokemon and One Piece cards ([Malay Mail](https://www.malaymail.com/news/singapore/2024/07/05/jail-for-man-who-cheated-around-rm345000-from-carousell-users-who-pre-ordered-pokemon-one-piece-trading-cards/142771)).\n\nIf you do pre-order, buy from a shop with a physical address, pay by card or platform checkout, and never pay the full price into a personal account.",
      },
      {
        heading: "How to Spot a Fake Card",
        content:
          "No single test settles it, so compare the card side by side with one you know is genuine. The grading company CGC examined a counterfeit One Piece card and found these differences ([CGC](https://www.cgccards.com/news/article/13180/)):\n\n- **The text.** It was larger and bolder than on the real card. Odd fonts and spelling mistakes are among the clearest signs of a fake.\n- **The stamp.** Real One Piece cards have a small, nearly transparent 'One Piece Card Game' stamp in the bottom left corner. On the fake it was printed harshly and was not transparent.\n- **The texture and artwork.** The texture was too uniform and the picture had less detail.\n\nFor an expensive card, ask for one that is already graded, and look up its certificate number on the grading company's own website.",
      },
    ],
    howItWorks: [
      "The scammer joins card groups on WhatsApp or Facebook, or lists on a marketplace, and poses as a collector or shop",
      "They post photos of cards or sealed boxes, often taken from another seller's listing",
      "The price is good, but not so low that it looks suspicious",
      "They ask for a direct bank transfer, or a deposit to 'reserve' the card",
      "After you pay they delay with excuses, then block you and leave the group",
    ],
    redFlags: [
      "Bank transfer only: no meetup, no cash on delivery, no platform checkout",
      "The account name doesn't match the seller, or a new account is given each time",
      "They won't do a video call or show the card with your name beside it",
      "A new profile, or one with no past sales you can check with a real buyer",
      "Pressure to pay now because 'others are asking'",
      "A pre-order that needs full payment weeks ahead into a personal account",
      "A group admin says sellers are screened but can't tell you how",
    ],
    whatToDo: [
      "Check the seller's phone number and bank account on ScamGuards and Semak Mule before paying",
      "Meet up and inspect the card, or pay through a platform's own checkout",
      "Ask for a live video of the exact card with your name and today's date",
      "If you already paid, call your bank's fraud line and 997 straight away, then make a police report",
      "Keep the chat, the listing, the transfer receipt and the account number",
      "Report the seller's number and account on ScamGuards so the next collector is warned",
    ],
    realExample:
      "The founder of ScamGuards was scammed while buying in a WhatsApp group called \"COZ on One Piece\", a community for One Piece card collectors. The group claimed to filter out scammers, but a seller collected payment and never delivered. ScamGuards was built because of it.",
    sources: [
      { label: "PDRM: Semak Mule", url: "https://semakmule.rmp.gov.my/" },
      { label: "MyGOV: NSRC 997 Hotline", url: "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline" },
      { label: "CGC Cards: counterfeit One Piece card alert", url: "https://www.cgccards.com/news/article/13180/" },
      { label: "Malay Mail (Jul 2024): jail for Pokemon and One Piece card pre-order scam in Singapore", url: "https://www.malaymail.com/news/singapore/2024/07/05/jail-for-man-who-cheated-around-rm345000-from-carousell-users-who-pre-ordered-pokemon-one-piece-trading-cards/142771" },
    ],
    faqs: [
      {
        question: "How do I check if a One Piece or Pokemon card seller is a scammer?",
        answer:
          "Search their phone number and bank account number on ScamGuards and on PDRM's Semak Mule before you pay. Then ask for a live video of the exact card with your name beside it. If they refuse, or only accept a bank transfer, don't buy.",
      },
      {
        question: "Are WhatsApp and Facebook card groups safe to buy from?",
        answer:
          "Treat every seller there as a stranger. You usually pay straight into someone's bank account, with no platform holding the money. A group rule against scammers does not protect your payment.",
      },
      {
        question: "The seller took my money and blocked me. What do I do?",
        answer:
          "Call your bank's fraud line and the National Scam Response Centre on 997 as soon as possible; 997 is open 24 hours a day. Then make a police report with the chat, the receipt and the account number. Getting the money back is never guaranteed, but calling early gives you the best chance.",
      },
      {
        question: "I received fake cards. Can I get a refund?",
        answer:
          "If you paid through a platform's checkout, open a refund request before you confirm you received the item, with photos next to a genuine card. If you paid by bank transfer, call your bank and 997 and make a police report.",
      },
    ],
    updatedAt: "2026-12-24",
    keywords: [
      "one piece card scam malaysia",
      "pokemon card scam malaysia",
      "tcg scam malaysia",
      "one piece card scammer",
      "scammer kad pokemon",
      "scam kad one piece",
      "check card seller malaysia",
      "carousell card scammer",
      "fake one piece card",
      "collectibles scam malaysia",
    ],
  },
  {
    slug: "love-scam",
    title: "Love Scam",
    metaTitle: "Love Scam Malaysia: Signs & How to Report | ScamGuards",
    metaDescription:
      "How love scams work in Malaysia, the warning signs, how to check a profile or phone number, and what to do if you already sent money.",
    heroEmoji: "💔",
    tldr: "A love scam is when a scammer builds a fake romantic relationship with you online, then asks for money. Police recorded 978 love scam cases in Malaysia from January to November 2025, with RM43.7 million lost. That is about RM44,700 per case, and it counts only the people who came forward.",
    stats: "978 cases · RM43.7 million lost, January to November 2025 · About RM44,700 per case (Source: PDRM)",
    what: "A love scam (romance scam) is when a scammer creates a fake online identity to build a romantic relationship with you. Over weeks or months, they gain your trust and affection — then start asking for money. They may claim to need funds for emergencies, travel to visit you, medical bills, or business opportunities. Victims often lose hundreds of thousands of ringgit.",
    howItWorks: [
      "Scammer contacts you on dating apps, Facebook, Instagram, or even WhatsApp with an attractive profile",
      "They build an emotional connection over days or weeks with constant messaging and video calls (sometimes using deepfakes)",
      "They create urgency with a sob story — medical emergency, stuck overseas, business gone wrong",
      "They ask for money via bank transfer, cryptocurrency, or gift cards",
      "After getting money, they either ask for more or disappear completely",
    ],
    redFlags: [
      "They claim to be overseas (military, oil rig worker, doctor abroad) and can never meet in person",
      "The relationship moves unusually fast with intense emotional declarations",
      "They always have excuses for why they can't video call (or the video quality is suspiciously poor)",
      "They start asking for money within weeks of connecting — no matter how small at first",
      "Their social media profile has very few posts, few friends, or was recently created",
      "They claim to want to visit you but always have a \"problem\" requiring money first",
    ],
    whatToDo: [
      "Stop all communication if you suspect a love scam — the person you love doesn't exist",
      "Do a reverse image search on their profile photos to check if they're stolen",
      "Check their phone number or email on ScamGuards",
      "Talk to family or friends about the relationship — scammers isolate you on purpose",
      "Report to police and your bank if you've already sent money",
      "Report the scammer's details on ScamGuards to protect others",
    ],
    sources: [
      { label: BY_TYPE_SOURCE.label, url: BY_TYPE_SOURCE.url },
      { label: "PDRM Online Scam Syndicate Busts", url: "https://www.malaymail.com/news/malaysia/2024/12/17/police-bust-up-40-groups-running-online-scams-from-malaysia-collar-426-suspects/160241" },
    ],
    faqs: [
      {
        question: "How do I know if it's a love scam?",
        answer:
          "The biggest red flag: they ask for money. Real romantic partners don't ask strangers they've never met for bank transfers. If someone you've never met in person asks for money for any reason, it is almost certainly a scam.",
      },
      {
        question: "Can scammers use video calls?",
        answer:
          "Yes. Some scammers use pre-recorded videos or deepfake technology. If the video quality is always poor, they avoid showing specific things you ask for, or the call always \"drops\", be suspicious.",
      },
      {
        question: "I'm embarrassed. Should I still report?",
        answer:
          "Absolutely. Love scam victims are not stupid — these scammers are professionals who manipulate emotions for a living. Reporting helps police track syndicates and protects future victims. You can report anonymously on ScamGuards.",
      },
    ],
    updatedAt: ORIGINAL_GUIDES_UPDATED,
    keywords: [
      "love scam malaysia",
      "romance scam malaysia",
      "dating scam",
      "penipuan cinta",
      "love scam whatsapp",
      "how to spot love scam",
    ],
  },
  {
    slug: "investment-scam",
    title: "Investment Scam",
    metaTitle:
      "Investment Scam Malaysia: Forex, Crypto, Ponzi | ScamGuards",
    metaDescription:
      "Investment scams in Malaysia promise guaranteed returns from forex, crypto or gold. How to spot a fake platform, check it with SC and BNM, and report it.",
    heroEmoji: "📈",
    tldr: "Investment scams promise guaranteed returns through forex, crypto, or Ponzi schemes. They cost Malaysians more than any other online scam: 9,296 cases and over RM1.37 billion lost from January to November 2025, about half of everything lost to online scams in that period. If someone promises guaranteed returns, treat it as a scam.",
    stats: "9,296 cases · Over RM1.37 billion lost, January to November 2025 · Highest losses of any type (Source: PDRM)",
    what: "Investment scams promise unrealistically high returns with little or no risk. In Malaysia, these commonly take the form of forex trading schemes, cryptocurrency platforms, gold investment programs, or Ponzi/pyramid structures. Scammers create professional-looking websites and apps, show fake profit screenshots, and use \"successful\" investors (often paid actors) to recruit victims.",
    howItWorks: [
      "You see an ad on social media or get invited by a friend to an \"exclusive\" investment opportunity",
      "The platform shows impressive returns (often 10-30% monthly) and has a professional-looking interface",
      "You start with a small amount and see \"profits\" in your dashboard — sometimes they even let you withdraw small amounts to build trust",
      "You invest more, often bringing in family and friends (pyramid recruitment bonuses)",
      "When you try to withdraw a large amount, the platform demands \"tax payments\" or \"processing fees\" — then eventually shuts down",
    ],
    redFlags: [
      "Guaranteed returns — no legitimate investment can guarantee profit",
      "Returns that are way above market rates (anything over 1-2% monthly is suspect)",
      "Pressure to recruit friends and family for bonuses (pyramid structure)",
      "The company is not registered with Securities Commission Malaysia (SC) or Bank Negara",
      "You can't find the company on SC's investor alert list or BNM's financial consumer alert",
      "Difficulty withdrawing funds or being asked to pay \"fees\" to unlock withdrawals",
    ],
    whatToDo: [
      "Check the company against SC Malaysia's investor alert list at www.sc.com.my",
      "Check the person's details on ScamGuards before investing",
      "Never invest money you can't afford to lose based on social media promises",
      "Report to Securities Commission Malaysia if the scheme involves securities",
      "Report to BNM if it involves banking or money lending",
      "Report the scammer's details on ScamGuards to warn others",
    ],
    sources: [
      { label: "Securities Commission Malaysia Investor Alert", url: "https://www.sc.com.my/investor-alert-list" },
      { label: "BNM Financial Consumer Alert", url: "https://www.bnm.gov.my/financial-consumer-alert-list" },
      { label: BY_TYPE_SOURCE.label, url: BY_TYPE_SOURCE.url },
    ],
    faqs: [
      {
        question: "How do I check if an investment company is legitimate?",
        answer:
          "Check the Securities Commission Malaysia website (sc.com.my) and Bank Negara Malaysia (bnm.gov.my) for licensed entities. Also check their investor alert lists for known scam companies. If the company isn't registered, don't invest.",
      },
      {
        question: "My friend made money from it, so it must be real?",
        answer:
          "This is exactly how Ponzi schemes work. Early investors get paid using money from new investors to build credibility. When recruitment slows, the scheme collapses and most people lose everything. Your friend's profit came from someone else's loss.",
      },
      {
        question: "I invested in a scam. Can I recover my money?",
        answer:
          "File a police report immediately. Report to SC Malaysia or BNM. If the amount is significant, consult a lawyer. Chances of recovery are low but acting quickly improves them. Document everything — screenshots, transactions, communications.",
      },
    ],
    updatedAt: ORIGINAL_GUIDES_UPDATED,
    keywords: [
      "investment scam malaysia",
      "forex scam malaysia",
      "crypto scam malaysia",
      "ponzi scheme malaysia",
      "penipuan pelaburan",
      "fake investment platform",
      "scam pelaburan forex",
    ],
  },
  {
    slug: "ecommerce-scam",
    title: "E-commerce Scam",
    h1: "Online Shopping Scams in Malaysia: Facebook, Mudah and Chat Sellers",
    metaTitle:
      "Facebook Marketplace Scam Malaysia: Check a Seller",
    metaDescription:
      "Buying on Facebook Marketplace, Mudah or WhatsApp? How to check a seller in Malaysia before you pay, with recently reported sellers. Cara semak penjual online.",
    heroEmoji: "🛒",
    tldr: "E-commerce scams are fake sellers on Shopee, Carousell, Facebook Marketplace, and Lazada who take your money and never deliver. Police recorded 14,881 e-commerce fraud cases from January to November 2025, with RM123.7 million lost. The number one rule: never pay outside the platform's payment protection system.",
    stats: "14,881 cases · RM123.7 million lost, January to November 2025 · Second most common type (Source: PDRM)",
    reportedType: "ecommerce_scam",
    sections: [
      {
        heading: "How to Check a Seller on Facebook Marketplace, Mudah or WhatsApp",
        content:
          "Here you usually pay a stranger's bank account directly, and nobody holds the money for you. So check first:\n\n1. **Get the phone number and bank account before you agree to buy.** A real seller has no reason to hold them back.\n2. **Search both** on [ScamGuards](/search) and PDRM's [Semak Mule](https://semakmule.rmp.gov.my/).\n3. **Stop at your bank app's confirmation screen** and compare the recipient's name with the seller's. If it doesn't match, cancel. More on this: [checking a bank account](/semak-akaun-bank-scammer).\n4. **Ask for a new video of the item** with your name and today's date on paper.\n5. **Search the photos** on Google Lens to see if they came from another listing.\n6. **Meet and inspect it before you pay**, in a public place. For anything that has to be posted, use a platform with its own checkout.\n\nBuying on Shopee, Lazada or Carousell? Those have a checkout, so the advice is different: [how to check a Shopee or Carousell seller](/blog/shopee-carousell-scams-malaysia).",
      },
      {
        heading: "Sellers Get Scammed Too",
        content:
          "- **Fake payment screenshot.** The 'buyer' sends a receipt and wants the item now. Check that the money is in your account in your own banking app before you hand anything over.\n- **'You must pay first to receive the money.'** You never need to pay a fee, enter your card number or share a TAC to receive a payment.\n- **A link to 'claim' the payment.** Don't open it. It is there to collect your bank login.",
      },
      {
        heading: "Paid a Shop That Won't Deliver?",
        content:
          "First decide which problem you have.\n\n**A scammer who vanished:** call your bank's fraud line and 997, then make a police report. Follow [how to get your money back](/blog/how-to-get-money-back-scammed-malaysia).\n\n**A real business that won't refund you:** you may be able to claim at the Consumer Claims Tribunal (Tribunal Tuntutan Pengguna Malaysia). It hears claims of up to RM50,000, and filing costs RM5 ([TTPM](https://ttpm.kpdn.gov.my/soalan-lazim.html)). Its FAQ doesn't say whether it covers private individuals selling their own things, so ask first on 1-800-88-9811.",
      },
    ],
    what: "E-commerce scams involve fake sellers on platforms like Shopee, Lazada, Carousell, Facebook Marketplace, and Mudah. They list products (often electronics, branded goods, or concert tickets) at attractive prices, collect payment, and either send nothing, send a fake/broken item, or send a completely different product.",
    howItWorks: [
      "Scammer creates a listing for a popular product at a price just below market (not suspiciously cheap)",
      "They may have fake reviews or a recently created account with some manufactured credibility",
      "They convince you to pay outside the platform's protection system (direct bank transfer, WhatsApp deal)",
      "After payment, they either ghost you, send a fake item, or send an empty box",
      "If you paid through the platform, they may send a fake tracking number to trigger auto-release of funds",
    ],
    redFlags: [
      "Seller asks you to pay outside the platform (direct bank transfer, WhatsApp)",
      "Price is significantly lower than all other sellers for the same product",
      "Seller account is very new with few or no genuine reviews",
      "Seller pushes urgency: \"last piece\", \"someone else is about to buy\"",
      "Product photos look like stock images or are stolen from other listings",
      "Seller can't provide specific details about the product when asked",
    ],
    whatToDo: [
      "Always pay through the platform's built-in payment system (never direct transfer)",
      "Check the seller's phone number or bank account on ScamGuards before paying",
      "Read reviews carefully — look for patterns in fake reviews (similar language, posted on same dates)",
      "Use COD (Cash on Delivery) when available, especially for high-value items",
      "File a dispute through the platform if you receive a wrong or fake item",
      "Report the seller on ScamGuards to warn others",
    ],
    sources: [
      { label: BY_TYPE_SOURCE.label, url: BY_TYPE_SOURCE.url },
      { label: "Tribunal Tuntutan Pengguna Malaysia (TTPM): FAQ, in Malay", url: "https://ttpm.kpdn.gov.my/soalan-lazim.html" },
      { label: "PDRM: Semak Mule", url: "https://semakmule.rmp.gov.my/" },
      { label: "Free Malaysia Today: MCMC removals of fraud and scam posts (Sep 2024)", url: "https://freemalaysiatoday.com/category/nation/2024/09/03/32600-fraud-scam-posts-removed-by-mcmc-this-year" },
    ],
    faqs: [
      {
        question: "Is Facebook Marketplace safe in Malaysia?",
        answer:
          "Treat every seller as a stranger. If you pay by bank transfer, nobody holds the money for you. Search the seller's phone number and bank account first, and meet to inspect the item before you pay.",
      },
      {
        question: "Is it safe to buy on Shopee and Lazada?",
        answer:
          "Generally yes, IF you pay through the platform and don't transfer money directly. Both platforms have buyer protection. The risk increases when sellers convince you to deal outside the platform.",
      },
      {
        question: "How do I get a refund from Shopee/Lazada?",
        answer:
          "Open a dispute through the platform's resolution center before the auto-confirm period ends. Provide evidence (photos of wrong item, chat screenshots). The platform looks at the evidence from both sides before it decides.",
      },
      {
        question: "Someone is using my photos to scam people. What do I do?",
        answer:
          "Report the fake listing to the platform immediately. Take screenshots as evidence. File a police report if someone is impersonating you. Report on ScamGuards so people checking that account are warned.",
      },
    ],
    updatedAt: "2026-12-25",
    keywords: [
      "shopee scam malaysia",
      "carousell scam malaysia",
      "lazada scam",
      "online shopping scam",
      "facebook marketplace scam malaysia",
      "penipuan beli online",
      "mudah scam",
      "check facebook seller malaysia",
      "cara semak penjual online",
    ],
  },
  {
    slug: "gold-silver-scam",
    title: "Gold & Silver Investment Scam",
    metaTitle:
      "Gold & Silver Scam Malaysia: Fake Dealers | ScamGuards",
    metaDescription:
      "Fake gold and silver dealers in Malaysia promise below-market prices or guaranteed buy-back. The red flags, and how to check a dealer before you pay.",
    heroEmoji: "🥇",
    tldr: "Gold and silver scams in Malaysia exploit cultural trust in precious metals. Fake dealers offer below-market prices or guaranteed buy-back schemes, then vanish with your money. Bank Negara Malaysia and the Securities Commission both publish alert lists, so check the company there before you pay.",
    what: "Gold and silver scams in Malaysia exploit the cultural value of precious metals. Scammers create fake dealerships, offer gold at below-market prices, run gold savings schemes with guaranteed returns, or sell gold-plated items as solid gold. Some operate as legitimate-looking businesses for months before disappearing with investors' money.",
    howItWorks: [
      "Company offers gold at prices 10-20% below the market rate, claiming they buy \"direct from mines\"",
      "They may show a physical shop, office, or impressive online presence to look legitimate",
      "Gold savings accounts promise monthly returns of 2-5% on your gold \"investment\"",
      "They pay returns initially using new investors' money (Ponzi structure)",
      "When enough money is collected, the company vanishes — office emptied overnight",
    ],
    redFlags: [
      "Gold prices significantly below LBMA or local market rates — if it's too cheap, it's not real gold",
      "Guaranteed monthly returns on gold investment — gold prices fluctuate, returns can't be guaranteed",
      "Company not registered with Bank Negara or Ministry of Domestic Trade",
      "High-pressure sales tactics and \"limited time\" offers",
      "They don't provide assay certificates or proper documentation for the gold",
      "You can't take physical delivery of your gold — it's always \"stored safely\" for you",
    ],
    whatToDo: [
      "Only buy from dealers registered with the Ministry of Domestic Trade and Consumer Affairs",
      "Verify gold purity with independent assay testing",
      "Check the dealer's details on ScamGuards before transacting",
      "Check BNM's consumer alert list for known fraudulent gold schemes",
      "If investing, always take physical delivery — never leave gold with a non-bank entity",
      "Report suspicious dealers on ScamGuards to protect other buyers",
    ],
    sources: [
      { label: "BNM Financial Consumer Alert List", url: "https://www.bnm.gov.my/financial-consumer-alert-list" },
      { label: "SC Malaysia Investor Alert", url: "https://www.sc.com.my/investor-alert-list" },
      { label: "Ministry of Domestic Trade and Cost of Living (KPDN)", url: "https://www.kpdn.gov.my/" },
    ],
    faqs: [
      {
        question: "How do I know if gold is real?",
        answer:
          "Genuine gold comes with assay certificates, hallmark stamps (916, 999, etc.), and can be tested by any independent goldsmith. Be suspicious if the seller refuses independent testing or doesn't provide documentation.",
      },
      {
        question: "Are gold savings accounts safe?",
        answer:
          "Only gold savings accounts with licensed banks (Maybank, CIMB, Public Bank, etc.) are safe. Any non-bank entity offering gold savings with guaranteed returns is very likely a scam.",
      },
      {
        question: "I invested in a gold scheme that closed. What do I do?",
        answer:
          "File a police report immediately. Report to Bank Negara and the Ministry of Domestic Trade. Join other victims to file a class action if possible. Document all transactions and communications.",
      },
    ],
    updatedAt: ORIGINAL_GUIDES_UPDATED,
    keywords: [
      "gold scam malaysia",
      "silver scam malaysia",
      "gold investment scam",
      "fake gold dealer",
      "penipuan emas",
      "gold savings scam malaysia",
      "precious metals fraud",
    ],
  },
  {
    slug: "loan-scam",
    title: "Loan Scam",
    h1: "Loan Scams in Malaysia (Scam Pinjaman): Is This Lender Real?",
    metaTitle: "Is This Loan a Scam? Check a Lender (KPKT) | ScamGuards",
    metaDescription:
      "Asked to pay a fee before your loan comes through? Don't. How to check a lender's KPKT licence in Malaysia. Cara semak syarikat pinjaman berlesen atau scam.",
    heroEmoji: "💸",
    tldr: "A loan scam is a fake offer of a fast personal loan, usually advertised on Facebook, TikTok, WhatsApp or Telegram. Once you apply, you are told the loan is approved but that you must first pay a fee, insurance or a deposit. You pay, more fees follow, and the loan never arrives. Moneylenders in Malaysia are licensed by the Ministry of Housing and Local Government (Kementerian Perumahan dan Kerajaan Tempatan, KPKT), so check a lender's licence before you pay anyone anything.",
    what: "In a loan scam, someone poses as a moneylender, a bank agent or a 'loan consultant' and promises quick approval, often 'no CTOS, no CCRIS, blacklist also can'. They collect your IC, payslip and bank details, announce that the loan is approved, and then ask you to pay something before the money is released: a processing fee, stamp duty, insurance, a 'deposit to prove you can repay', or a payment to 'unfreeze' the loan. Every payment is followed by another reason to pay. The loan does not exist.",
    // Shows once five loan-scam identifiers have a report (MIN_REPORTED_TO_SHOW)
    reportedType: "loan_scam",
    sections: [
      {
        heading: "How to Check If a Loan Company Is Real",
        content:
          "Do this before you send your IC, your payslip or any money.\n\n1. **Look up the licence.** Search the company in KPKT's free **i-KrediKom** app, or call KPKT on **03-8000 8000** ([KPKT](https://www.kpkt.gov.my/index.php/pages/view/585)). The app covers Peninsular Malaysia; for a lender in Sabah, Sarawak or Labuan, ask the licensing authority there ([RinggitPlus](https://ringgitplus.com/en/blog/personal-finance-news/new-digital-portal-to-monitor-licensed-moneylenders-in-real-time.html)).\n2. **Call the company yourself.** Scammers borrow the names of real, licensed companies. Use the phone number on the official record, not the one in the ad or the chat.\n3. **Read the ad.** KPKT says a moneylender's ad must show the licence number, the advertising permit number, the lender's name, address and phone number, and the interest rate.\n4. **Ask where you will sign.** KPKT says a licensed lender's loan transactions may only be done at its approved premises. If everything happens on WhatsApp, stop.\n5. **Search the phone number and bank account** on [ScamGuards](/search) and [Semak Mule](https://semakmule.rmp.gov.my/).\n\n**Is it a bank loan?** Call the bank on the number on its own website and ask whether the agent and the offer are real.",
      },
      {
        heading: "Blacklisted: Can I Still Get a Loan Online?",
        content:
          "Be most careful here. 'Blacklist pun lulus' (approved even if you're blacklisted) is aimed at people whom banks have turned down, and who may pay a fee out of worry.\n\n- **Nobody can guarantee approval** before looking at your income and documents. An offer that does is a warning sign.\n- **KPKT's moneylender FAQ says nothing about credit records**, so whether to lend to you is each licensed lender's own decision. Check the licence first, as above.\n- **Never pay to be approved**, to 'clear' your CCRIS or CTOS record, or to unlock the money.\n\n**Struggling with bank debts?** Talk to **AKPK** before you borrow again. It was set up by Bank Negara Malaysia, its debt management help is free, and it never uses agents: call **03-2616 7766** ([AKPK](https://www.akpk.org.my/debt-management)).",
      },
    ],
    howItWorks: [
      "You see an ad or get a message offering a fast loan with easy approval, even for people with a poor credit record",
      "The 'agent' moves the chat to WhatsApp or Telegram and asks for a copy of your IC, your payslip and your bank account details",
      "They send a loan agreement or approval letter that looks official, sometimes using a real company's name or a government logo",
      "Before the money is released, they ask you to transfer a fee or deposit to a bank account, often one in a person's name",
      "After you pay, they invent another charge (a 'wrong account number' penalty, tax, insurance, an unfreezing fee) until you stop paying, then they block you",
    ],
    redFlags: [
      "You are asked to pay anything before the loan money reaches you",
      "The fee goes to a personal bank account, not a company account at a lender's premises",
      "Approval is 'guaranteed' whatever your credit record",
      "The ad has no moneylender licence number or advertising permit number",
      "The lender cannot be found on KPKT's list of licensed moneylenders",
      "Everything happens on WhatsApp or Telegram, with no office you can visit",
      "They ask for your online banking login, TAC or OTP",
      "The interest quoted is above the legal limit for licensed moneylenders (18% a year unsecured, 12% secured, according to KPKT)",
    ],
    whatToDo: [
      "Check the lender's licence in KPKT's i-KrediKom app, or call KPKT on 03-8000 8000, before you share documents or pay",
      "Never pay a fee or deposit to 'release' a loan",
      "Check the bank account they want you to pay on ScamGuards and on PDRM's Semak Mule before you transfer anything",
      "If you already paid, call your bank's fraud line and the National Scam Response Centre on 997 straight away, then make a police report",
      "If you sent a copy of your IC or a selfie with it, check your CCRIS record with Bank Negara Malaysia (eCCRIS) for loans you did not take",
      "Report the phone number and bank account on ScamGuards so the next borrower is warned",
    ],
    sources: [
      { label: "KPKT: Moneylenders FAQ (licensing, interest limits, i-KrediKom)", url: "https://www.kpkt.gov.my/index.php/pages/view/585" },
      { label: "RinggitPlus (Nov 2025): where to check a moneylender's licence", url: "https://ringgitplus.com/en/blog/personal-finance-news/new-digital-portal-to-monitor-licensed-moneylenders-in-real-time.html" },
      { label: "AKPK: free help with bank debt", url: "https://www.akpk.org.my/debt-management" },
      { label: "Bank Negara Malaysia: Financial Consumer Alert List", url: "https://www.bnm.gov.my/financial-consumer-alert-list" },
      { label: "Bank Negara Malaysia: CCRIS", url: "https://www.bnm.gov.my/ccris" },
      { label: "MyGOV: NSRC 997 Hotline", url: "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline" },
      { label: "PDRM: Semak Mule", url: "https://semakmule.rmp.gov.my/" },
    ],
    faqs: [
      {
        question: "Can a licensed moneylender charge me a fee before I get the loan?",
        answer:
          "KPKT's moneylender FAQ says that under section 23 of the Moneylenders Act 1951, the only loan costs a licensed moneylender may charge are stamp duty and the legal costs allowed by the Act; any other charge can be claimed back by the borrower or set off against the debt. A 'processing fee' or 'deposit' demanded before the money is paid out is the classic sign of a loan scam.",
      },
      {
        question: "How do I check if a moneylender is licensed?",
        answer:
          "Search the lender in KPKT's i-KrediKom app (Peninsular Malaysia), or call KPKT on 03-8000 8000. KPKT also says every moneylender advertisement must show the licence number, the advertising permit number, the lender's name, address and phone number, and the interest rate.",
      },
      {
        question: "Can I get a personal loan online in Malaysia if I'm blacklisted?",
        answer:
          "Be very careful: scammers target people who have been turned down. No lender can guarantee approval, and KPKT says a licensed moneylender's transactions may only be done at its approved premises. Check the licence first, and never pay a fee to be approved. For bank debts, AKPK gives free help on 03-2616 7766.",
      },
      {
        question: "What interest can a licensed moneylender charge?",
        answer:
          "According to KPKT, no more than 12% a year for a secured loan and 18% a year for an unsecured loan.",
      },
      {
        question: "I sent my IC to a fake lender. What should I do?",
        answer:
          "Check your CCRIS record through Bank Negara Malaysia's eCCRIS for any loan or card you did not apply for, tell your bank, and make a police report. If you also paid money, call your bank and 997 as soon as possible.",
      },
    ],
    updatedAt: "2026-12-25",
    keywords: [
      "loan scam malaysia",
      "is this loan company legit malaysia",
      "semak syarikat pinjaman berlesen",
      "pinjaman blacklist online",
      "scam pinjaman",
      "scammer pinjaman",
      "penipuan pinjaman peribadi",
      "pinjaman bayar dulu scam",
      "fake moneylender malaysia",
      "check licensed moneylender kpkt",
    ],
  },
  {
    slug: "telegram-job-scam",
    title: "Telegram Job Scam",
    metaTitle: "Telegram Job Scam (Scam Kerja Part Time) | ScamGuards",
    metaDescription:
      "'Like and share' tasks, small first payouts, then deposits to unlock your pay. How Telegram and WhatsApp job scams work in Malaysia, and what to do.",
    heroEmoji: "💼",
    tldr: "A Telegram job scam offers easy part-time work, such as liking videos, following accounts or rating products, for commission. The first small payouts are real, to win your trust. Then you are told to pay a deposit or 'top up' to unlock bigger tasks or withdraw your earnings, and that money is gone. Bukit Aman's Commercial Crime Investigation Department (CCID) reported that part-time job scam cases more than doubled in 2025 compared with 2024.",
    stats:
      "Part-time job scam cases more than doubled in 2025 compared with 2024 (Source: PDRM Commercial Crime Investigation Department, January 2026)",
    what: "A part-time job scam, often run through Telegram or WhatsApp, pays you a little at first for simple online tasks and then asks you to pay in. The 'job' is a script: a 'receptionist' or 'mentor' gives you tasks, a group full of other 'members' posts screenshots of their earnings, and a website shows your balance growing. To complete the next task set or to withdraw, you must transfer money first. The balance on the website is never paid out. Some versions also ask to use your bank account to 'receive salary' or move money, which makes you a money mule.",
    howItWorks: [
      "You get a message from an unknown number on WhatsApp or Telegram, or see an ad, offering part-time work from home for good daily pay",
      "The first tasks are simple, such as liking videos, following accounts or rating products, and you receive a small commission",
      "You are added to a Telegram group where other 'members' post screenshots of big earnings",
      "You are told to pay for 'prepaid' or 'merchant' tasks, or to top up your account, promising a bigger return",
      "Your balance on their website grows, but withdrawing needs another payment (a tax, a fee, a 'combo task' to finish), and eventually you are blocked",
    ],
    redFlags: [
      "A job offer you never applied for, from an unknown number on WhatsApp or Telegram",
      "Being paid simply to like, follow, share or review",
      "Any request to pay a deposit, training fee, permit fee or 'top up' to get or keep the job",
      "Your earnings exist only as a balance on their website or app",
      "Payments go to personal bank accounts that change from task to task",
      "Pressure to finish a task set quickly, or a 'combo task' that needs more money",
      "Being asked to use your own bank account to receive or pass on money for the 'company'",
    ],
    whatToDo: [
      "Stop paying. Money paid to 'unlock' a withdrawal is not returned",
      "Never pay to get a job: Bukit Aman's CCID says a genuine employer will not ask applicants to pay",
      "Check the bank accounts and phone numbers they gave you on ScamGuards and on PDRM's Semak Mule",
      "Never let anyone use your bank account, ATM card or online banking, whatever they offer",
      "If you already paid, call your bank's fraud line and the National Scam Response Centre on 997 straight away, then make a police report",
      "Report the Telegram or WhatsApp account in the app, and report the numbers and accounts on ScamGuards",
    ],
    sources: [
      { label: "The Star (Jan 2026): CCID director on the rise in part-time job scams", url: "https://www.thestar.com.my/news/nation/2026/01/26/steep-rise-in-part-time-job-scams-last-year-says-bukit-aman-commercial-crime-chief" },
      { label: "The Star (Jan 2026): CCID, no fees for job applications", url: "https://www.thestar.com.my/news/nation/2026/01/10/cops-no-fees-for-job-applications" },
      { label: "MyGOV: NSRC 997 Hotline", url: "https://www.malaysia.gov.my/en/topics/nsrc-997-hotline" },
      { label: "PDRM: Semak Mule", url: "https://semakmule.rmp.gov.my/" },
    ],
    faqs: [
      {
        question: "They already paid me a commission. Can it still be a scam?",
        answer:
          "Yes. Small early payouts are how these scams earn your trust before asking you to pay in. A job that pays you for likes and then asks you to deposit money is a scam, however real the first payment was.",
      },
      {
        question: "Would a real employer ask me to pay to start work?",
        answer:
          "No. Bukit Aman's Commercial Crime Investigation Department director, Comm Datuk Rusdi Mohd Isa, said in January 2026 that a legitimate employer will not require applicants to pay for a job.",
      },
      {
        question: "They want to use my bank account to receive salary or payments. Is that OK?",
        answer:
          "No. Letting someone else use or control your bank account is an offence under section 424B of the Penal Code, added in 2024 to target mule accounts. Say no, and report the request.",
      },
      {
        question: "Can I get my deposits back?",
        answer:
          "Act fast: call your bank and 997 as soon as you realise, because money can only be held while it is still in the receiving account. Recovery is never guaranteed. Be wary of anyone who later offers to recover your money for a fee; that is often a second scam.",
      },
    ],
    updatedAt: "2026-12-13",
    keywords: [
      "telegram job scam malaysia",
      "part time job scam malaysia",
      "scam kerja part time",
      "scam kerja telegram",
      "like and share job scam",
      "task scam malaysia",
      "penipuan kerja sambilan",
    ],
  },
];

export function getScamBySlug(slug: string): ScamType | undefined {
  return SCAM_TYPES.find((s) => s.slug === slug);
}

export function getAllScamSlugs(): string[] {
  return SCAM_TYPES.map((s) => s.slug);
}
