/**
 * Terms of Service and Privacy Policy text for the website.
 * Keep in step with the mobile app (app/terms.tsx and app/privacyPolicy.tsx in the mobile repo).
 */

export interface LegalSection {
  title: string;
  /** Optional lead-in paragraph. */
  intro?: string;
  bullets?: string[];
  /** Optional closing paragraph(s). */
  paragraphs?: string[];
}

export const LEGAL_LAST_UPDATED = "December 5, 2026";
export const LEGAL_SUPPORT_EMAIL = "success@studentspark.online";

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: "Acceptance & Eligibility",
    bullets: [
      "By creating an account, signing in or using StudentSpark (the app or the website), you agree to these Terms and to our Privacy Policy.",
      "If you are under 18, you may use StudentSpark only through your school or with the permission of a parent or guardian, who also accepts these Terms for you.",
      "If you use StudentSpark for a school or organisation, you confirm that you are allowed to accept these Terms for it.",
    ],
  },
  {
    title: "Types of Accounts",
    intro: "There are two kinds of accounts on StudentSpark:",
    bullets: [
      "Independent accounts: you sign up by yourself. You control the account and choose your own plan.",
      "School accounts: your school creates the account or links you to it. The school controls the account, the school data in it and what you can access. It can change, suspend or remove the account.",
      "Being in a school doesn't stop you from buying your own personal plan or Spark Credits. See \"Plans & Payments\" for who pays for what.",
    ],
  },
  {
    title: "Signing In & Account Security",
    bullets: [
      "Sign in with your email and password, or with the login ID your school gave you (for example a matric, admission or staff number). Independent accounts can also sign in with Google.",
      "When you sign in on a new device, we may email you a 6-digit code to check that it's really you. Some schools turn this on for all their users.",
      "Signing in on a new device may sign you out on your other device for the same account.",
      "Forgot your password? We email you a 6-digit code to reset it. If your school set up your account without a real email address, ask your school admin to reset your password.",
      "Give accurate information and keep it up to date. Keep your password and codes private and don't share your account.",
      "You are responsible for what happens on your account. Tell us (or your school) straight away if you think someone else has used it.",
    ],
  },
  {
    title: "Schools, School Admins & School Data",
    bullets: [
      "School admins manage their school on StudentSpark: students, staff, classes, results, attendance, fees and settings. Schools decide which features their users can use.",
      "A school admin can add other admins and limit them to certain areas (for example, only fees or only results). Admins are responsible for who they give access to and what those people do with it. Remove access as soon as someone no longer needs it.",
      "Schools are responsible for the data they add and for keeping it accurate (results, attendance, fees, circulars and similar records). They must be allowed to add it, including any parent or guardian consent needed for children.",
      "Questions about grades, fees, promotions or other school decisions should go to your school first. StudentSpark provides the tools but doesn't make those decisions.",
      "If a school's access is suspended or its plan ends, its users may lose access to school features for a while.",
    ],
  },
  {
    title: "Our Services",
    intro: "StudentSpark brings learning and school management together, including:",
    bullets: [
      "AI study tools: note and full-textbook summaries, quizzes, an AI tutor, smart study plans, a past-question predictor and a study tracker.",
      "Academics: results and report cards, GPA/CGPA, attendance with class PINs, live class rankings, academic calendars and departmental past questions.",
      "E-library and marketplace: e-books, notes and handouts published by lecturers, schools and students.",
      "Portals for teachers and lecturers (gradebook, CBT tests, attendance, notes), school administrators (students, staff, classes, sessions, broadsheets, promotions, circulars, vacancies), school finance (invoices and fee collection), parents and guardians, course reps and the SUG hub.",
      "Community and fun: study communities and chat, brain games, quiz battles, tournaments, olympiads and leaderboards.",
      "Opportunities: scholarships, education news, the schools directory and admissions, and refer-and-earn.",
    ],
    paragraphs: [
      "Some features are only available when your school has turned them on, or on certain plans. Features may change as we improve the service.",
    ],
  },
  {
    title: "Plans & Payments",
    bullets: [
      "Personal plans: Free, Premium and Pro, paid monthly or yearly. A plan runs for the period you paid for. It doesn't renew by itself.",
      "School plans: the school pays per student, per term. Students don't pay for their school's plan.",
      "Whichever covers you: personal study features (such as AI tools, chats, the e-library, games and olympiads) can be unlocked by your school's plan or by your own plan. We may make some features available only on personal plans. The app shows what covers you.",
      "School features (such as results, attendance, CBT tests and fees) follow your school's plan.",
      "The Free plan has daily limits. When you reach a limit, you can wait for the next day, upgrade your plan or use Spark Credits.",
      "During our launch, some features may be free. Prices, plans and limits can change. We'll tell you in the app before a change affects you.",
      "Payments are processed by Paystack. Prices are in Nigerian Naira (₦) unless stated otherwise. Paid features unlock once Paystack confirms the payment.",
      "School fees paid through StudentSpark go to the school. Your school sets fee amounts and handles its receipts and fee refunds.",
      "Except where the law requires it, or where the app says otherwise, payments for plans and digital content already delivered are not refundable. If a charge looks wrong, contact us and we'll check it with Paystack.",
    ],
  },
  {
    title: "Spark Credits",
    bullets: [
      "Spark Credits are prepaid credits you buy through Paystack.",
      "You use them for actions beyond your free limits, for example extra AI use, extra games and hints, publishing to the public marketplace or applying to opportunities. The app shows the cost before you spend credits, and you can choose whether credits are used automatically.",
      "If an action fails after credits were taken, they are returned to you.",
      "Credits are not money. They can't be cashed out or moved to another account.",
      "Credits don't expire while StudentSpark is running. Unused credits end when you delete your account.",
      "Credits are not refundable, except where the law requires it or when a payment failed or credits weren't delivered.",
      "Credit prices and the cost of each action can change. We'll show the current prices in the app.",
    ],
  },
  {
    title: "AI Features & Academic Integrity",
    bullets: [
      "AI features use third-party AI providers (currently OpenAI and Google Gemini) to process the content you submit. See the Privacy Policy for details.",
      "AI summaries, answers, study plans and past-question predictions can be wrong or incomplete. They support your studies but don't replace your teachers, lecturers, textbooks or official course materials.",
      "Past-question predictions are estimates based on patterns. They don't guarantee what will appear in any exam.",
      "Follow your school's academic integrity rules. Don't use StudentSpark to cheat in exams, tests or CBT assessments, or to hand in AI output as your own work where that isn't allowed.",
    ],
  },
  {
    title: "Your Content",
    bullets: [
      "You keep ownership of the notes, documents and other content you upload or post.",
      "You give StudentSpark a limited licence to store, process (including with AI providers), display and send your content, only as needed to run and improve the service.",
      "Only upload material you have the right to use. Textbooks and other copyrighted works you upload are for your personal study only and must not be shared further.",
      "We may remove content that breaks these Terms or the law, or that is the subject of a valid copyright complaint.",
    ],
  },
  {
    title: "E-Library, Marketplace & Lecturer Royalties",
    bullets: [
      "Buying an e-book or handout gives you a personal, non-transferable licence to read it in StudentSpark. It doesn't transfer ownership of the work.",
      "Don't copy, screenshot, share, resell or strip watermarks from paid content. Paid content may be watermarked and protected against screen capture.",
      "You can publish notes and handouts to a class, your school or the public marketplace. Publishing to the public marketplace may need a personal plan or Spark Credits. The app shows the rule before you publish.",
      "People who publish content confirm they own it or have the right to share or sell it, and that it doesn't infringe anyone else's rights.",
      "Don't publish other people's work without permission, leaked or confidential exam papers, plagiarised or misleading material, or anything illegal, hateful, sexual or harmful. We may remove such content and hold any earnings from it.",
      "Royalties are calculated from net sales using the revenue share shown in the app, and paid to the verified bank account on file. We may hold or reverse royalties linked to refunds, chargebacks, fraud or rights disputes.",
    ],
  },
  {
    title: "Referrals & Wallet",
    bullets: [
      "Referral commissions are earned at the rate shown in the app when people you refer make qualifying payments.",
      "Self-referrals, fake accounts, spam and any other tricks are not allowed. We may cancel earnings gained this way and suspend the accounts involved.",
      "Withdrawals are paid to a verified bank account in your name, subject to the minimum amounts and checks shown in the app.",
    ],
  },
  {
    title: "Communities, Chat, Games & Conduct",
    intro: "To keep StudentSpark safe for everyone, especially younger learners, you must not:",
    bullets: [
      "Harass, bully, threaten or impersonate anyone, or post hateful, violent, sexual or otherwise inappropriate content.",
      "Share other people's personal information without their permission.",
      "Spam, advertise without permission, or post scams or harmful links.",
      "Cheat in games, quiz battles, tournaments or olympiads, or use bugs to get an advantage.",
      "Try to get into accounts, schools or data you aren't allowed to see, or disrupt or reverse-engineer the service.",
    ],
    paragraphs: [
      "We and school admins may moderate, remove content and restrict accounts that break these rules. Report abuse through Help & Support in the app.",
    ],
  },
  {
    title: "Help & Support",
    bullets: [
      "Independent users and school admins: contact StudentSpark through Help & Support in the app. You can open a support ticket (and attach screenshots), email us, or call or WhatsApp us on the numbers shown there.",
      "Students, teachers, parents and staff in a school: your school admins help you first. Tickets you open go to them, and they can pass the issue on to StudentSpark if needed.",
      "Don't put passwords, codes or card details in a ticket.",
    ],
  },
  {
    title: "Notifications & Messages",
    paragraphs: [
      "We send service messages (for example, sign-in and reset codes, receipts, results, circulars and support replies) by email and push notification. You can turn off push notifications in your device settings, but some essential account emails can't be switched off while your account is active.",
    ],
  },
  {
    title: "Availability & Maintenance",
    paragraphs: [
      "We work hard to keep StudentSpark available, but the service may sometimes be down for maintenance, upgrades or reasons outside our control. The app will let you know when our servers can't be reached or are under maintenance. We aren't responsible for losses caused by short periods of downtime.",
    ],
  },
  {
    title: "Deleting Your Account & Suspension",
    bullets: [
      "You can delete your account at any time from Profile → Delete account. You'll confirm with your password.",
      "When you delete your account, your personal data and study content are removed and the account is anonymised. Withdraw any wallet balance first. Unused Spark Credits and plan time end with the account.",
      "Some records stay: records your school needs (such as grades, attendance and fee records) and payment and credit records we must keep for accounting and the law. We keep them without your personal details where we can. See the Privacy Policy.",
      "If you are the only admin of a school, add another admin before you delete your account.",
      "Your school can also remove a school account.",
      "We may suspend or close accounts that break these Terms, put others at risk or must be closed by law.",
    ],
  },
  {
    title: "Intellectual Property",
    paragraphs: [
      "The StudentSpark name, logo, app design, software and original content belong to StudentSpark or its licensors. You may not copy, change or distribute them without our written permission. Content published by lecturers, schools and other users belongs to them.",
    ],
  },
  {
    title: "Disclaimers & Limitation of Liability",
    bullets: [
      "StudentSpark is provided \"as is\" and \"as available\". As far as the law allows, we don't promise that the service or AI output will be error-free or meet every need.",
      "As far as the law allows, we aren't liable for indirect losses, or for losses caused by schools, other users or third-party services.",
      "Our total liability for any claim is limited to the amount you paid us in the 12 months before the claim. Nothing in these Terms limits rights you have under consumer protection law.",
    ],
  },
  {
    title: "Governing Law & Changes",
    bullets: [
      "These Terms are governed by the laws of the Federal Republic of Nigeria. We'll first try to settle any dispute informally. If that fails, it will go to the competent courts in Nigeria.",
      "We may update these Terms. If we make big changes, we'll tell you in the app or by email before they take effect. If you keep using StudentSpark after that, you accept the updated Terms.",
    ],
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: "Who We Are & Who This Covers",
    intro:
      "StudentSpark is an education platform for students, teachers and lecturers, school administrators, school finance staff, student union (SUG) officials and parents or guardians. This policy explains how we handle personal data when you use the StudentSpark app and website.",
    bullets: [
      "Independent accounts (you signed up yourself): StudentSpark decides how your data is used. In law, we are the \"data controller\".",
      "School accounts (created or linked by a school, college or university): your school decides what school records are kept about you, such as results, attendance and fees. For those records the school is the data controller. StudentSpark looks after the data for the school and follows its instructions.",
      "Parents and guardians can see information about children the school has linked to them.",
    ],
    paragraphs: [
      "We handle personal data in line with the Nigeria Data Protection Act 2023 (NDPA), the rules and guidance of the Nigeria Data Protection Commission (NDPC), and other laws that apply.",
    ],
  },
  {
    title: "Information We Collect",
    intro: "Depending on your role and the features you use, we collect:",
    bullets: [
      "Account details: name, email address, phone number (if given), password (stored only as a secure hash), role, school, department, class or level, matric or admission number, and login or staff IDs issued by your school.",
      "Sign-in and security data: the 6-digit codes we email for new-device sign-in and password resets (they expire after a short time), a scrambled (hashed) ID for devices you have signed in on, session tokens and sign-in history.",
      "For school admins: the extra admins you add and the areas you let them manage.",
      "Profile photo, if you choose to upload one.",
      "Content you upload or create: notes, slides, PDFs, documents, full textbooks, images, study plans, quiz answers, flashcards, AI tutor conversations, and e-books, notes or handouts you publish.",
      "Academic records provided by schools and teachers: results, grades, GPA/CGPA, report cards, broadsheets, CBT test scores, attendance (including class PIN check-ins), behaviour/trait ratings, timetables and academic calendars.",
      "Payments and finance: fee invoices, payment references, amounts, purchase history, plans, Spark Credits bought and spent, wallet balance, referral commissions and royalties, plus the bank details you give for withdrawals or payouts.",
      "Community and messaging content: posts, comments, chat messages and voice notes, course-rep and SUG announcements and school circulars.",
      "Support tickets: the title, description, screenshots you attach and the replies.",
      "Games and competitions: quiz-battle results, tournament and olympiad entries, scores, streaks and leaderboard positions.",
      "Opportunities: applications you send for scholarships, school vacancies or admissions.",
      "Device and technical data: device model, operating system, app version, push-notification token, IP address, crash and diagnostic logs, and basic connection checks used to tell you when our service is unavailable.",
    ],
  },
  {
    title: "How We Use Your Data",
    bullets: [
      "To create and protect your account, verify your email and sign you in, including with email codes on new devices and for password resets.",
      "To provide the features you use: AI summaries, quizzes, study plans, the AI tutor, past-question predictions, the tracker, e-library and marketplace, results, attendance, fees, communities, games and tournaments.",
      "To work out what covers you (your school's plan or your own plan) and to apply free daily limits and Spark Credits.",
      "To let schools run their portals: managing students, staff, admins, classes, sessions, grading, promotions, circulars, fees and reports.",
      "To process payments, issue receipts, pay royalties and referral commissions, and prevent fraud.",
      "To answer support tickets and other requests for help.",
      "To send service messages and push notifications, such as results released, fee reminders, circulars, chat replies, support replies and when a document has finished processing.",
      "To keep the platform safe: moderating communities, enforcing our Terms, spotting abuse and protecting paid content (for example, watermarking e-books).",
      "To fix bugs, measure performance and improve StudentSpark, using combined or de-identified data where possible.",
      "To meet legal, tax, accounting and regulatory duties.",
    ],
    paragraphs: [
      "Legal bases: our contract with you (or with your school), your consent (which you can withdraw at any time, for example for push notifications), our legitimate interest in running a safe and useful service, and our legal duties.",
    ],
  },
  {
    title: "AI Features & Third-Party AI Providers",
    intro:
      "StudentSpark's AI features are powered by third-party AI providers, currently OpenAI and Google (Gemini).",
    bullets: [
      "When you use an AI feature, the content needed for that request (for example, text from the notes or textbook you uploaded, or your question to the AI tutor) is sent to the provider to create the result.",
      "If your teacher or school uses AI to help draft report-card remarks, the student's name and the results needed for the remark are sent to the provider. Staff can edit the draft before it is used.",
      "Large documents such as full textbooks are processed in the background. You'll get a notification when your summary is ready.",
      "The providers process this content under their own API terms and privacy policies. We send only what the feature needs, and we don't sell your content.",
      "AI output can be wrong or incomplete. Always check important information against your course materials.",
      "Please don't put sensitive personal information (for example, health details or other people's personal data) in documents you upload for AI processing.",
    ],
  },
  {
    title: "Support Tickets",
    bullets: [
      "When you open a support ticket, we store its title, description, any screenshots you attach and the replies.",
      "Tickets from students, teachers, parents and staff in a school go to that school's admins, who can read and answer them. They can pass the issue on to StudentSpark staff if needed.",
      "Tickets from independent users and school admins go to StudentSpark staff.",
      "Ticket details are also sent by email to the support team handling them, so they can reply quickly.",
      "Please don't put passwords, codes or card details in a ticket.",
    ],
  },
  {
    title: "Payments",
    bullets: [
      "Payments for plans, Spark Credits, e-books and school fees are processed by Paystack.",
      "You enter your card details directly with Paystack. We never see or store your full card number, CVV or PIN.",
      "We keep payment references, amounts, dates and what you paid for, so we can confirm payments, issue receipts, keep accounts and prevent fraud.",
    ],
  },
  {
    title: "Who We Share Data With",
    intro: "We do NOT sell your personal information. We share it only as follows:",
    bullets: [
      "Within your school: administrators, teachers and finance staff see the records they need for their role, and school admins see support tickets from their school. Parents and guardians see records of children linked to them.",
      "With other users, when you choose to: community posts, chat messages, leaderboard names and scores, and tournament results are visible to other participants.",
      "Cloudinary: secure storage and delivery of uploaded files, documents, e-books, screenshots and profile photos.",
      "Paystack: payment processing for fees, purchases, plans, Spark Credits and payouts.",
      "OpenAI and Google (Gemini): AI processing as described above.",
      "Expo push service, Google Firebase Cloud Messaging and Apple Push Notification service: delivering push notifications.",
      "Email delivery providers: sending codes, receipts, support messages and service emails. Where your school sends circulars through channels such as WhatsApp, it uses the contact details it holds for that purpose.",
      "Hosting, database and infrastructure providers that run our servers.",
      "Authorities or other parties, when the law requires it, to protect rights and safety, or as part of a merger or acquisition (with the same privacy protections).",
    ],
    paragraphs: [
      "Our service providers may only use your data to provide services to us, under written agreements that require proper security.",
    ],
  },
  {
    title: "International Transfers",
    paragraphs: [
      "Some of our providers (for example, AI, hosting, cloud storage and notification services) process data outside Nigeria, including in the United States and the European Union. When that happens, we rely on safeguards recognised under the NDPA, such as adequacy decisions, contract protections or other lawful transfer methods.",
    ],
  },
  {
    title: "Children & Minors",
    bullets: [
      "Many StudentSpark learners are under 18, for example secondary school students. Accounts for children should be created or linked by their school, or used with the permission and supervision of a parent or guardian.",
      "For school students, the school decides what data is kept about its students (it is the data controller). It must have the right to add that data, including any parent or guardian consent the law requires.",
      "Parents and guardians can follow their child's results, attendance, fees and circulars through the Parent portal. They can contact the school, or us, to see, correct or delete a child's data.",
      "We collect only what is needed to provide education services to children, and we don't use children's data for advertising profiles.",
      "If you believe a child has given us personal data without proper consent, contact us and we'll take steps to delete it.",
    ],
  },
  {
    title: "Data Security",
    bullets: [
      "Encryption in transit (HTTPS/TLS) for data travelling between the app or website and our servers.",
      "Passwords are stored only as secure hashes. Sign-ins on new devices can be confirmed with an email code, and codes expire quickly.",
      "Role-based access and school-level separation, so people only see the data their role allows. Extra school admins can be limited to certain areas.",
      "Protection for paid content, such as e-book watermarking and screen-capture restrictions.",
      "Limited staff access, monitoring and regular review of our security practices.",
    ],
    paragraphs: [
      "No system is completely secure. If we learn of a personal data breach that affects you, we'll tell you and the NDPC as the law requires.",
    ],
  },
  {
    title: "Data Retention & Account Deletion",
    bullets: [
      "Account data is kept while your account is active.",
      "You can delete your account from Profile → Delete account by confirming with your password. Your personal data (such as your name, email, phone and photo) and study content (such as notes, uploads and AI results) are removed and the account is anonymised within 30 days. Copies in backups are removed within 90 days.",
      "Records your school needs (such as grades, attendance and fee records) stay for as long as your school needs them or the law requires, because schools often have to keep academic records for a long time. We keep them without your personal details where we can.",
      "Payment, Spark Credit, payout and accounting records are kept for as long as tax and financial laws require (usually up to 7 years), without your personal details where we can.",
      "Technical logs are usually deleted or anonymised within 12 months.",
      "If you are the only admin of a school, you must add another admin before you can delete your account.",
      "School accounts can also be removed by the school. Some school records can only be deleted or released by the school. We'll help you send your request to the right place.",
    ],
  },
  {
    title: "Your Rights",
    intro: "Under the Nigeria Data Protection Act 2023 (NDPA), you have the right to:",
    bullets: [
      "Be told how your data is used (this policy).",
      "See your personal data and get a copy of it.",
      "Correct data that is wrong or incomplete.",
      "Ask us to delete your data, or to limit how we use it.",
      "Object to processing based on legitimate interests, and to direct marketing.",
      "Data portability: get your data in a commonly used format.",
      "Withdraw consent at any time, for example by turning off push notifications in your device settings.",
      "Not be subject to decisions made only by automated processing that have legal or similarly serious effects on you.",
      "Complain to the Nigeria Data Protection Commission (NDPC).",
    ],
    paragraphs: [
      "To use these rights, contact us through Help & Support in the app, or email us from the address on your account. If you have a school account, requests about school records may need to go through your school. We may need to confirm who you are, and we'll respond within the time the law requires.",
    ],
  },
  {
    title: "Notifications & Device Permissions",
    bullets: [
      "Push notifications are optional. You can turn them off at any time in your device settings.",
      "We only access files and photos you pick yourself (for example, notes to upload, a screenshot for a support ticket or a profile photo). We don't scan your gallery or storage.",
      "The camera is used only when you choose to take a photo, for example to scan a past-question paper.",
      "The microphone is used only when you record a voice note in a chat.",
      "We don't collect your location or contacts.",
    ],
  },
  {
    title: "Changes to This Policy",
    paragraphs: [
      "We may update this policy as StudentSpark grows. If we make big changes, we'll tell you in the app or by email before they take effect. The date at the top always shows the latest version.",
    ],
  },
];
