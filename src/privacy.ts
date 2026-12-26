/** Public privacy policy page and the short first-use notice. */

export const PRIVACY_URL = "https://lazaruz-ai-bot.lazaruz.workers.dev/privacy";

const STYLE = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px 20px 64px; background: #0b0d10; color: #e7e9ee;
    font: 16px/1.75 -apple-system, "Segoe UI", Tahoma, sans-serif; }
  main { max-width: 760px; margin: 0 auto; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  h2 { font-size: 19px; margin: 34px 0 8px; }
  p, li { color: #c3c8d2; }
  .meta { color: #8b93a1; font-size: 14px; }
  section[dir="rtl"] { text-align: right; }
  section[dir="ltr"] { text-align: left; }
  hr { border: 0; border-top: 1px solid #232833; margin: 40px 0; }
  a { color: #7cc4ff; }
  code { background: #171b22; padding: 1px 5px; border-radius: 4px; }
  ul { padding-inline-start: 22px; }
`;

const ARABIC = `
  <h1>سياسة الخصوصية — MO. AI</h1>
  <p class="meta">آخر تحديث: ٢٦ ديسمبر ٢٠٢٦</p>
  <p>البوت <b>MO. AI</b> على تيليجرام بيحترم خصوصيتك. الصفحة دي بتقول بالظبط إيه اللي بيتخزن، وليه، ومين بيشوفه، وإزاي تطلب مسحه.</p>

  <h2>إيه اللي بيتخزن</h2>
  <ul>
    <li>الرسايل اللي بتبعتهلنا: النصوص، والصور، والرسايل الصوتية، والملفات اللي بتبعتهم للبوت.</li>
    <li>معرّفك الرقمي على تيليجرام، واسمك، واسم المستخدم لو كان ظاهر، ولغة واجهتك.</li>
    <li>آخر سؤال سألته، وعدد الرسايل، ووقت آخر استخدام — عشان المطوّر يتابع إن البوت شغال ومش بيتبهدل.</li>
    <li>ذاكرة المحادثة: البوت بيفتكر سياق كلامك عشان يرد بشكل متصل.</li>
  </ul>

  <h2>ليه بنخزنه</h2>
  <p>عشان نقدر نرد على رسايلك ونكمّل المحادثة من غير ما تعيد كلامك، وعشان نعرف الاستخدام ونصلّح المشاكل. مفيش استخدام تاني.</p>

  <h2>مين بيشوفه</h2>
  <ul>
    <li><b>مطوّر البوت</b> (صاحب الحساب) — عنده لوحة إدارة بيشوف منها الرسايل والأسئلة عشان يتابع الجودة والاستخدام.</li>
    <li><b>تيليجرام</b> — زي أي بوت على المنصة، الرسايل بتعدي على سيرفرات تيليجرام.</li>
    <li><b>مزوّدي الذكاء الاصطناعي</b> — عشان البوت يرد ويولّد صور ويسمع فويس، الرسايل بتتبعت لموديلات مستضافة عند مزودين خارجيين (مثل Google Gemini وCloudflare Workers AI وGroq وOpenRouter وPollinations وTavily). كل مزود ليه شروطه وسياسة الخصوصية بتاعته، وممكن يراجع الرسايل بشر أو يستخدمها في تطوير منتجاته.</li>
  </ul>
  <p><b>مهم:</b> متبعتش بيانات شخصية حساسة (أرقام بطاقات، كلمات سر، مستندات هوية) في محادثة البوت.</p>

  <h2>مدة التخزين</h2>
  <p>ذاكرة المحادثة بتتقفل لما تبعت <code>/reset</code>. سجل الاستخدام وبيانات المستخدم بتفضل عند المطوّر لحد ما تطلب مسحها.</p>

  <h2>إزاي تطلب مسح بياناتك</h2>
  <p>ابعت في نفس محادثة البوت جملة واضحة إنك عايز تمسح بياناتك (مثلاً: <b>«امسح بياناتي»</b>)، والمطوّر هيشيل سجلك وذاكرة محادثتك. تقدر كمان تمسح ذاكرة المحادثة فوراً بنفسك بأمر <code>/reset</code>.</p>

  <h2>الأطفال</h2>
  <p>البوت مش موجّه للأطفال تحت ١٣ سنة.</p>
`;

const ENGLISH = `
  <h1>Privacy Policy — MO. AI</h1>
  <p class="meta">Last updated: 26 December 2026</p>
  <p>The <b>MO. AI</b> bot on Telegram respects your privacy. This page says exactly what is stored, why, who can see it, and how to have it deleted.</p>

  <h2>What is stored</h2>
  <ul>
    <li>The messages you send the bot: text, photos, voice notes and files.</li>
    <li>Your numeric Telegram id, your name, your username when it is public, and your interface language.</li>
    <li>Your last question, your message count and when you were last active, so the developer can see the bot is working.</li>
    <li>Conversation memory, so the bot can follow the thread of what you are saying.</li>
  </ul>

  <h2>Why it is stored</h2>
  <p>To answer you, keep the conversation coherent without you repeating yourself, and understand usage so problems get fixed. Nothing else.</p>

  <h2>Who can see it</h2>
  <ul>
    <li><b>The bot's developer</b>, who has an admin view of incoming messages and questions to follow quality and usage.</li>
    <li><b>Telegram</b>, since every bot message travels through Telegram's servers.</li>
    <li><b>AI providers</b>: to answer, generate images and transcribe voice, messages are sent to models hosted by outside providers (such as Google Gemini, Cloudflare Workers AI, Groq, OpenRouter, Pollinations and Tavily). Each provider has its own terms and privacy policy, and may review content or use it to improve its products.</li>
  </ul>
  <p><b>Please do not send sensitive personal data</b> (card numbers, passwords, identity documents) in a bot chat.</p>

  <h2>How long it is kept</h2>
  <p>Conversation memory is cleared when you send <code>/reset</code>. Usage history and your user record stay with the developer until you ask for them to be deleted.</p>

  <h2>Deleting your data</h2>
  <p>Write a clear request in the same bot chat (for example <b>"delete my data"</b>) and the developer will remove your record and conversation memory. You can clear conversation memory yourself at any time with <code>/reset</code>.</p>

  <h2>Children</h2>
  <p>This bot is not intended for children under 13.</p>
`;

export const PRIVACY_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>سياسة الخصوصية — MO. AI · Privacy Policy</title>
<style>${STYLE}</style>
</head>
<body>
<main>
  <section dir="rtl" lang="ar">${ARABIC}</section>
  <hr>
  <section dir="ltr" lang="en">${ENGLISH}</section>
</main>
</body>
</html>
`;

/** One line shown the first time someone writes to the bot. */
export function privacyNotice(lang: "ar" | "en"): string {
  return lang === "ar"
    ? `قبل ما نبدأ: محادثاتك بتتخزن عند مطوّر البوت عشان يتابع الجودة، وبتتبعت لمزوّدي الموديلات اللي بترد عليك. التفاصيل: ${PRIVACY_URL}`
    : `Before we start: your conversations are stored with the bot's developer so they can follow quality, and are sent to the model providers that answer you. Details: ${PRIVACY_URL}`;
}

/** Reply to the /privacy command. */
export function privacyReply(lang: "ar" | "en"): string {
  return lang === "ar"
    ? `سياسة الخصوصية: ${PRIVACY_URL}\n\nباختصار: بنخزّن رسايلك ومعرّفك على تيليجرام عشان نرد عليك، المطوّر بيشوفها، وبتتبعت لمزوّدي الموديلات. /reset بيمسح ذاكرة المحادثة، ولو عايز تمسح كل حاجة اطلبها في الشات.`
    : `Privacy policy: ${PRIVACY_URL}\n\nIn short: we store your messages and your Telegram id so we can answer you, the developer can see them, and they are sent to the model providers. /reset clears conversation memory; ask in the chat to have everything deleted.`;
}
