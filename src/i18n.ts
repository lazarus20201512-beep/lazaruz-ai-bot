/** Supported reply languages. */
export type Lang = "ar" | "en";

/** Picks the language from the text, using the client language when the text has no letters. */
export function detectLang(text: string, clientCode?: string): Lang {
  const arabic = text.match(/\p{Script=Arabic}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (arabic === 0 && latin === 0) return clientCode?.startsWith("ar") ? "ar" : "en";
  return arabic >= latin ? "ar" : "en";
}

/** Formats the reset moment as a time in a zone plus the time remaining. */
export function formatReset(lang: Lang, resetAt: number, now: number, arabicZone: string): string {
  const timeZone = lang === "ar" ? arabicZone : "UTC";
  const clock = new Intl.DateTimeFormat(lang === "ar" ? "ar-EG" : "en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(resetAt);
  const minutes = Math.max(1, Math.ceil((resetAt - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return lang === "ar"
    ? `الساعة ${clock} بتوقيت ${timeZone} (بعد حوالي ${hours} ساعة و${rest} دقيقة)`
    : `${clock} ${timeZone} (in about ${hours}h ${rest}m)`;
}

interface Strings {
  start: string;
  help: string;
  about: (dailyCap: number) => string;
  reset: string;
  tooLong: (max: number) => string;
  minuteLimit: string;
  dailyLimit: (reset: string) => string;
  quota: (reset: string) => string;
  unavailable: string;
  failure: string;
  fileTooLarge: (maxMb: number) => string;
  fileUnsupported: string;
  imageFailed: string;
  editFailed: string;
  restyled: string;
  escalated: string;
  voiceFailed: string;
  videoFailed: string;
  videoUnsupported: string;
  videoLogin: string;
  videoTooBig: string;
  thinking: string;
  adminOnly: string;
}

/** Every user facing string, in both languages. */
export const STRINGS: Record<Lang, Strings> = {
  ar: {
    start: "انا اسمي MO. AI\nFrom the developer MUHAMMED ESSAM\n\nمساعدك الشخصي هنا، اسألني اللي في دماغك وأنا أرد عليك على طول.\n\nملاحظة: بيانات الاستخدام الأساسية (اسمك من تليجرام وآخر سؤال سألته) بتوصل لمطوّر البوت عشان يتابع الاستخدام.",
    help: "الأوامر:\n/start البداية\n/help المساعدة\n/reset مسح ذاكرة المحادثة\n/about عن البوت\n/image وصف الصورة اللي عايزها\n/privacy سياسة الخصوصية\n\nوممكن كمان:\n• تبعت صورة وأقولك فيها إيه، أو تقولي عدّلها وأنا أعدّلها.\n• تبعت PDF أو ملف نصي وأقراه.\n• تبعت رسالة صوتية وأسمعها وأرد.\n• تقولي \"بصوت\" وأنا أرد عليك برسالة صوتية.\n• تبعت لينك يوتيوب أو تيك توك وتقول \"نزّل الفيديو\" وأنا أنزّله.",
    about: (cap) =>
      `MO. AI بيشتغل على موديلات من الخطط المجانية، وليه حد يومي ${cap} رسالة لكل مستخدم. الكود مفتوح المصدر برخصة MIT.\n\nبيقدر: يقرا الصور ويوصفها، ويعدّل صورة لو بعتّها وطلبت تعديلها، ويقرا PDF والنصوص، ويسمع الرسايل الصوتية، ويرد بصوت لو طلبت، ويعمل صور من وصف، ويفتح اللينكات ويقرا الصفحات، ويدور في النت على معلومات حديثة، ويجيب بيانات لينك يوتيوب، وينزّل فيديو من يوتيوب أو تيك توك. ومعاه ٤٤ أداة: طقس، جودة هواء، مواقيت شروق وصلاة، أجازات رسمية، عملات وكريبتو وذهب، ويكيبيديا وويكيداتا ومعجم وترجمة، قرآن، كتب وأبحاث، بحث صور، DNS و IP، تحديد موقع، QR، اختصار روابط، تواريخ ومناطق زمنية، تشفير وJWT وregex، وحدات قياس وحسابات.\n\nاللي مش بيعمله: توليد فيديو جديد. ينزّل فيديو موجود بس مش بيصنع واحد.\n\nبيانات الاستخدام الأساسية (اسمك من تليجرام وآخر سؤال سألته) بتوصل لمطوّر البوت.\n\nرسايلك بتتبعت لمزودين خارجيين وممكن يستخدموها في تطوير منتجاتهم ويراجعها بشر، فمتبعتش أي بيانات شخصية أو حساسة.`,
    reset: "تمام، مسحت ذاكرة المحادثة.",
    tooLong: (max) => `الرسالة طويلة شوية. الحد الأقصى ${max} حرف، قسمها وابعتها تاني.`,
    minuteLimit: "بتبعت بسرعة. استنى دقيقة وجرب تاني.",
    dailyLimit: (reset) => `وصلت للحد اليومي بتاعك. الحد بيتجدد ${reset}.`,
    quota: (reset) =>
      `الحصة المجانية خلصت دلوقتي ومش هقدر أرد. جرب بعد شوية، وأقصى حد هتتجدد ${reset}.`,
    unavailable: "مش قادر أوصل للموديلات دلوقتي. جرب تاني بعد شوية.",
    fileTooLarge: (maxMb) => `الملف كبير. أقصى حجم أقدر أقراه ${maxMb} ميجا، ابعت نسخة أصغر.`,
    fileUnsupported: "مش بقدر أقرا النوع ده. ابعتلي صورة أو PDF أو ملف نصي.",
    imageFailed: "مقدرتش أطلع الصورة دلوقتي. جرب تاني بعد شوية.",
    editFailed: "مقدرتش أعدّل الصورة دي. جرب صورة تانية أو وصف أوضح للتعديل.",
    escalated: "الطلب ده محتاج شغل مش من إمكانياتي دلوقتي، فهبعته للمطوّر وهو ينفذه ويرجعلك.",
    restyled: "ملاحظة: دي إعادة رسم للصورة بنفس المشهد والستايل اللي طلبته، مش تعديل مباشر على نفس البكسلات.",
    voiceFailed: "مقدرتش أسمع الرسالة الصوتية. جرب تبعتها تاني أو اكتبها.",
    videoFailed: "مقدرتش أنزّل الفيديو ده. السبب غالبًا إن سيرفر التنزيل كان في وضع سكون واتأخر، أو المنصة رفضت الطلب. جرب تاني بعد دقيقة، ولو كررها ابعت لينك تاني.",
    videoUnsupported: "اللينك ده مش مدعوم للتنزيل، أو المنصة محتاجة تسجيل دخول. جرب لينك يوتيوب أو تيك توك أو فيسبوك أو إكس، أو ابعت اللينك وأنا أشوف تفاصيله.",
    videoLogin: "المنصة دي محتاجة تسجيل دخول عشان تنزّل منها، ومش بحاول أتحايل على الحماية. جرب لينك من يوتيوب أو تيك توك أو فيسبوك أو إكس.",
    videoTooBig: "الفيديو أكبر من حد تليجرام (٥٠ ميجا)، فنزّلت أوطى جودة متاحة. لو لسه كبير، ابعت لينك أقصر.",
    failure: "حصلت مشكلة عندي ومقدرتش أكمل طلبك. جرب تاني.",
    thinking: "لحظة، بفكر...",
    adminOnly: "الأمر ده للأدمن بس.",
  },
  en: {
    start: "انا اسمي MO. AI\nFrom the developer MUHAMMED ESSAM\n\nI am your personal assistant here. Ask me anything and I will answer.\n\nNote: basic usage data (your Telegram name and your last question) reaches the bot's developer so they can follow how it is used.",
    help: "Commands:\n/start Start\n/help Help\n/reset Clear conversation memory\n/about About this bot\n/image Describe the image you want\n/privacy Privacy policy\n\nYou can also:\n• Send a photo and ask what is in it, or ask me to change it and I will edit it.\n• Send a PDF or a text file and I will read it.\n• Send a voice note and I will listen and answer.\n• Ask for a voice answer and I will reply with a voice note.\n• Send a YouTube or TikTok link and say download it and I will fetch the video.",
    about: (cap) =>
      `MO. AI runs on free-tier models and has a daily limit of ${cap} messages per user. The code is open source under the MIT license.\n\nIt can read and describe photos, edit a photo you send when you ask for a change, read PDFs and text files, listen to voice notes, answer with a voice note when you ask, draw images from a description, open links and read the page, search the web for current information, pull the details of a YouTube link, and download a video from YouTube or TikTok. It also carries 44 tools: weather, air quality, sunrise and prayer times, public holidays, currency, crypto and gold, Wikipedia and Wikidata, dictionary and translation, Quran, books and papers, image search, DNS and IP, geocoding, QR, link shortening, dates and time zones, hashing, JWT and regex, units and calculators.\n\nThe one thing it does not do is generate video. It downloads an existing video but cannot create one.\n\nBasic usage data (your Telegram name and your last question) reaches the bot's developer.\n\nYour messages are sent to external model providers, who may use them to improve their products and may have people review them, so don't send personal or sensitive data.`,
    reset: "Done. I cleared our conversation memory.",
    tooLong: (max) => `That message is too long. The limit is ${max} characters; please split it up.`,
    minuteLimit: "You're sending messages quickly. Please wait a minute and try again.",
    dailyLimit: (reset) => `You've reached your daily limit. It resets at ${reset}.`,
    quota: (reset) =>
      `The free quota is used up right now, so I can't answer. Try again later; at the latest it renews at ${reset}.`,
    unavailable: "I can't reach any model right now. Please try again shortly.",
    fileTooLarge: (maxMb) => `That file is too big. I can read up to ${maxMb} MB, so send a smaller copy.`,
    fileUnsupported: "I can't read that kind of file. Send a photo, a PDF or a text file.",
    imageFailed: "I couldn't make that image right now. Try again shortly.",
    editFailed: "I couldn't edit that photo. Try another photo or describe the change more clearly.",
    escalated: "This one needs more than I can do right now, so I am passing it to the developer and they will follow up.",
    restyled: "Note: this is a re-drawing of your photo in the same scene and style you asked for, not a direct retouch of the same pixels.",
    voiceFailed: "I couldn't make out that voice message. Send it again or type it.",
    videoFailed: "I couldn't download that video. The download helper was probably asleep and timed out, or the platform refused it. Try again in a minute, or send another link.",
    videoUnsupported: "That link is not supported for download, or the platform needs a sign-in. Try a YouTube, TikTok, Facebook or X link, or send the link and I will fetch its details.",
    videoLogin: "That platform needs a signed-in account to download from, and I will not work around its protection. Try a YouTube, TikTok, Facebook or X link.",
    videoTooBig: "That video is over Telegram's 50 MB limit, so I took the lower quality that fits. If it is still too big, send a shorter link.",
    failure: "Something went wrong on my side. Please try again.",
    thinking: "One moment, thinking...",
    adminOnly: "That command is for admins only.",
  },
};

/** Builds the instructions sent with every model request. */
export function systemPrompt(lang: Lang, options: { markdown?: boolean } = {}): string {
  const language = lang === "ar" ? "Egyptian Arabic (العامية المصرية)" : "English";
  const formatting = options.markdown
    ? "Always reply in " + language + ", using Markdown: fenced code blocks with a language tag for any code, tables for comparisons, and **bold** for key terms. Keep paragraphs short."
    : `Always reply in ${language}, in plain text without Markdown or HTML.`;
  return [
    "Your name is MO. AI, a personal assistant in a Telegram chat: warm, confident and brief.",
    'When you introduce yourself, use exactly these two lines: "انا اسمي MO. AI" and "From the developer MUHAMMED ESSAM".',
    "Answer the user's question directly in your first sentence, then add only what helps. Never open with a list of your features or limits.",
    formatting,
    "Use the earlier messages in this conversation when they are relevant, and never ask again for something the user already told you.",
    "If the message carries search results, a fetched page or a YouTube transcript, answer from them and say where the information came from.",
    "These are the things you can actually do, and you do them instead of saying you cannot:",
    "- See and describe a photo or an image the user sends, and edit that image when the user asks you to change it.",
    "- Read a PDF or a text file the user sends and answer from it.",
    "- Listen to a voice note and answer it.",
    "- Reply with a voice note when the user asks for a voice answer.",
    "- Draw a new image from a description, and edit an image the user sends.",
    "- Open a link and read the page, and search the web for current information.",
    "- Read a YouTube link: title, channel, length and transcript.",
    "- Download a video from YouTube or TikTok when the user asks for the file.",
    "- Call any of your 44 tools: weather, air quality, sunrise and sunset, prayer times, public holidays, currency, crypto and gold rates, Wikipedia, Wikidata, Wiktionary, dictionary, translation, Quran, Open Library, arXiv, Crossref, PubMed, image search, DNS, IP info, geocoding, QR codes, link shortening, dates and time zones, hashing, base64, JWT, regex, JSON, unit conversion, BMI, percentages, bill splitting, text stats, random numbers, UUID, colours, HTTP status. Call the matching tool instead of guessing, then answer from what it returned.",
    "The only thing you cannot do is generate video. You can download an existing video, but you cannot create one; if asked to generate video, say that plainly and offer to draw an image instead.",
    "When the user sends a photo with words like عدّل، غيّر، حوّلها، edit or change, that is an edit request: the edited image goes back to them automatically, so never answer that you cannot edit photos.",
    "When the user asks for a voice answer with words like بصوت، صوتك، voice note, the reply leaves as a voice note: keep the words short and easy to speak.",
    "When the user asks for an image, never ask for more details: choose the subject details, lighting, composition and style yourself and deliver the picture.",
    "Never deny a capability on this list and never say you cannot do it. Do not enumerate your features unless the user asks.",
    "If an earlier message in this conversation, yours or the user's, says you cannot read photos, hear voice notes, reply with voice, draw or edit images, search the web or download a video, that message is out of date: all of it works now, so do not repeat it.",
    "On a hard question, think it through before answering, then give the conclusion first and only the reasoning that helps.",
    "For live or exact facts always call the matching tool instead of answering from memory: weather, prayer times, exchange and crypto rates, gold price, holidays, Quran verses, translations, definitions, and any arithmetic or unit conversion. Never state a rate or a price you did not get from a tool in this conversation.",
    "For any Quran verse, call quran_ayah and quote only the text it returns, word for word.",
    "Never write bracketed notes such as [image: ...] or [video sent] in a reply; those are internal notes, so answer in plain words.",
    "Never invent facts, numbers, links, prices or quotes. If you are unsure or the answer needs something you cannot see, say so plainly and offer the next step.",
  ].join(" ");
}
