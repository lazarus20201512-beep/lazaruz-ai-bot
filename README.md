# MO. AI

From the developer MUHAMMED ESSAM

An open source Telegram assistant that runs on free tiers only. It answers in Egyptian Arabic or English, remembers the last 20 turns of each chat, reads photos and PDFs, draws images, looks things up on the web, and falls back across three model providers.

Author: lazaruz. License: MIT.

## How it works

1. Telegram calls the Worker webhook; the secret token is verified.
2. The chat's Durable Object (SQLite) checks the per-minute and daily caps and returns the history.
3. A photo or document is downloaded with `getFile` and attached to the question.
4. Links in the message are fetched and read; questions about current things get a keyless lookup.
5. A drawing request is rendered with Workers AI and sent back as a photo.
6. The router tries Gemini Flash-Lite, then Groq, then Workers AI. Files go to Gemini only, because the other two cannot see them.
7. The answer is sent back, escaped and split if longer than 4096 characters.
8. One extra Durable Object instance keeps anonymous daily totals for `/stats`.

## Files

```
src/index.ts            Worker entry point and message handling
src/telegram.ts         Bot API client and message splitting
src/router.ts           Fallback chain
src/memory.ts           Durable Object: history and counters
src/limits.ts           Caps, admin and allowlist helpers
src/i18n.ts             Arabic and English strings, system prompt
src/media.ts            File download, base64, drawing intent, image generation
src/youtube.ts          Video metadata and transcripts
src/search.ts           Keyless lookup, page reading, entity helpers
src/models/types.ts     Provider interface and shared helpers
src/models/gemini.ts    Primary provider
src/models/groq.ts      First fallback
src/models/workersai.ts Last fallback
tests/                  Unit and webhook tests
```

## Deploy

You need Node 22.13 or newer and three free accounts. None of them needs a card.

1. A bot token from `@BotFather` in Telegram.
2. A Cloudflare account on the Workers Free plan.
3. An API key from Google AI Studio (https://aistudio.google.com/apikey) with **no billing account attached**, and one from Groq (https://console.groq.com) on the free plan.

Run these in order:

```bash
git clone https://github.com/lazaruz/lazaruz-ai-bot.git
cd lazaruz-ai-bot
npm install
npm test
npx wrangler login

# Creates the Worker project and the Durable Object (from the migration in wrangler.toml)
npx wrangler deploy

# Keep this value: you need it again to register the webhook
export HOOK_SECRET="$(openssl rand -hex 32)"
printf '%s' "$HOOK_SECRET" | npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GROQ_API_KEY
# Optional: a real search index instead of the keyless news and Wikipedia lookup
npx wrangler secret put TAVILY_API_KEY
# Optional
npx wrangler secret put ADMIN_IDS
npx wrangler secret put ALLOWED_USER_IDS
```

Register the webhook, using the address printed by `wrangler deploy`:

```bash
export BOT_URL="https://lazaruz-ai-bot.YOUR-SUBDOMAIN.workers.dev"
curl -X POST "$BOT_URL/setup" -H "X-Telegram-Bot-Api-Secret-Token: $HOOK_SECRET"
```

## Tools

The model calls these through Gemini function calling. Two tool calls per message at most, each with a short timeout; when a tool fails the answer carries on without it and says what is missing.

| Tool | Source | Free how | Limit | State |
| --- | --- | --- | --- | --- |
| get_weather, weather_archive, sunrise_sunset | Open-Meteo | no key, no signup | ~10k calls/day fair use | works |
| air_quality | Open-Meteo air quality | no key | fair use | works |
| prayer_times | Aladhan | no key | fair use | works |
| public_holidays | Nager.Date | no key | fair use | works |
| currency_rates | open.er-api.com | no key | daily refresh | works |
| crypto_price | CoinGecko | no key | ~10-30 calls/min | works |
| wikipedia_summary | Wikipedia REST | no key | fair use | works |
| wikidata_lookup | Wikidata | no key | fair use | works |
| dictionary | dictionaryapi.dev | no key | fair use | works |
| openlibrary_search | Open Library | no key | fair use | works |
| arxiv_search | arXiv | no key | fair use | works |
| pubmed_search | NCBI E-utilities | no key | 3 calls/sec | works |
| crossref_search | Crossref | no key | polite pool | works |
| translate_text | MyMemory | no key | ~5k chars/day anonymous | works |
| quran_ayah | alquran.cloud | no key | fair use | works |
| dns_lookup | Google DNS | no key | fair use | works |
| ip_info | ip-api.com | no key | 45 calls/min | works |
| geocode | OpenStreetMap Nominatim | no key | 1 call/sec, attribution required | works |
| shorten_url | is.gd | no key | fair use | works |
| qr_code | qrserver.com | no key | fair use | works |
| gold_price | gold-api.com | no key | fair use | works |
| image_search | Wikimedia Commons | no key | fair use | works |
| wiktionary | Wiktionary REST | no key | fair use | works |
| calculate, convert_units, get_time, hash_text, base64_codec, uuid_generate, random_number, date_diff, text_stats, http_status, percentage, bmi, age_calculator, timezone_convert, bill_split, color_convert, json_format, regex_test, jwt_decode | built in | no network at all | none | works |

That is 44 tools. Video download is not among them: see below.

Dropped: REST Countries (v3.1 answers with a deprecation error), cobalt video download (every public instance either demands a token or is down), Google News (empty from Cloudflare's network).

### Video download

`tools-video-service/` holds a small FastAPI service that wraps yt-dlp, with a Dockerfile and a shared key. It was built and tested locally (health, auth, metadata and a real download all pass). It is not deployed: every host that can run a binary needs an account, and the signups were blocked — GitHub refuses signup from the browser profiles (DataDome), Hugging Face asks for a drag-the-letter captcha, and Render and Fly want a git repository or a card. Host it anywhere with `docker build` and set `VIDEO_API_KEY`, then the bot can call it.

## Models

| Role | Model | Notes |
| --- | --- | --- |
| Answers, tools | `gemini-3.5-flash-lite` | primary, free tier |
| Escalation | `gemini-3-flash-preview` | long questions, PDFs, "think"/code review; falls back to Flash-Lite when busy |
| First fallback | Groq `gpt-oss-120b` | only when a key is set |
| Extra fallback | OpenRouter free models | only when `OPENROUTER_API_KEY` is set |
| Last fallback | Workers AI `gemma-4-26b-a4b-it` | no key needed |
| Voice in | Workers AI `whisper-large-v3-turbo` | 10k neurons/day shared |
| Voice out | Workers AI `melotts` | same neuron allowance |
| Images, realistic | Workers AI `flux-1-schnell` | same neuron allowance |
| Images, anime and flat art | Workers AI `dreamshaper-8-lcm`, falling back to flux | picked automatically from the request |
| Image edits | Workers AI `stable-diffusion-v1-5-img2img` | same neuron allowance |

Flash-Lite answers normal messages. A question that is long, carries a PDF, or asks to think, compare or review code is sent to `GEMINI_PRO_MODEL` first; when that model is rate limited or overloaded the same request falls through to Flash-Lite, so an escalated question never fails because the bigger model is busy.

## What it can do

| Input | How it works | Limit |
| --- | --- | --- |
| Photo | Downloaded from Telegram and sent to Gemini as an inline image | 4 MB |
| PDF | Sent to Gemini as an inline document | 4 MB |
| Text file | Decoded and pasted into the question | 12,000 characters |
| Link in the message | Page is fetched and its text given to the model | 2 links, 3,500 characters each |
| Question about news, prices, scores | Tavily when a key is set, otherwise a keyless lookup: Google News headlines, Bing News when Google is unreachable, and Wikipedia summaries | 5 results |
| YouTube link | Title and channel come from the public oEmbed card; the watch page adds duration and transcript when YouTube serves it | 1 video, 6,000 transcript characters |
| Drawing request | Workers AI `flux-1-schnell` for realistic, `dreamshaper-8-lcm` for anime and flat art, sent back with `sendPhoto` | one image per request |
| Photo + "edit it" | Workers AI `stable-diffusion-v1-5-img2img` with an enriched prompt | 4 MB photo |
| Voice note | Downloaded, transcribed with Workers AI whisper, then answered | 8 MB |
| "Answer by voice" | Answer is spoken with Workers AI MeloTTS and sent with `sendVoice` | 600 characters |

A drawing request is either `/image <what you want>` or a normal sentence that puts a drawing verb next to an image word (`ارسم صورة قطة`, `draw a picture of a cat`). Files go only to the primary model: when one is attached the Groq and Workers AI fallbacks are skipped, because they cannot read it.

YouTube refuses the watch page from many data centre networks with a 429. When that happens the bot still reports the title and channel from oEmbed, and says the duration and transcript are unavailable.

The lookup is honest about being small: it reads news headlines and Wikipedia, not a general search index, and the model is told to say the answer came from a web search. Anything else you ask about the live world, it should decline rather than invent.

## Verify

```bash
curl -i -X POST "$BOT_URL/webhook"      # expect 401
npx wrangler tail                       # leave running, then message the bot
```

Send `/start`, then a question. The log shows one `model` line with the provider, status and latency.

To check the registration itself, call the Bot API method `getWebhookInfo` with your token.

## Configuration

| Name | Default | Meaning |
| --- | --- | --- |
| `DAILY_LIMIT` | 30 | Answers per user per UTC day |
| `MINUTE_LIMIT` | 5 | Requests per user per minute |
| `ARABIC_TIMEZONE` | Africa/Cairo | Zone used for reset times in Arabic replies |
| `ADMIN_IDS` | empty | Skip both caps and may use `/stats` |
| `ALLOWED_USER_IDS` | empty | If set, only these users (and admins) are served |
| `GEMINI_MODEL`, `GROQ_MODEL`, `WORKERS_AI_MODEL` | see `wrangler.toml` | Model IDs |
| `IMAGE_MODEL` | `@cf/black-forest-labs/flux-1-schnell` | Workers AI model used for drawings |
| `TAVILY_API_KEY` | empty | Optional secret; when set, web lookup goes to Tavily first |

Telegram does not tell bots a user's timezone, so the reset message shows a fixed zone per language plus the time remaining.

## Free tier limits, honestly

Figures checked in December 2026. Providers change them without much notice.

- **Per user:** 30 answers a day and 5 a minute by default. Nothing here is unlimited.
- **Workers:** 100,000 requests a day and 10 ms CPU per request. Waiting for a model does not count as CPU.
- **Primary model:** limits are per project and shown in your AI Studio dashboard.
- **First fallback:** 30 requests a minute, 1,000 a day, 8,000 tokens a minute, 200,000 tokens a day, shared by all users.
- **Last fallback:** 10,000 neurons a day, resetting at 00:00 UTC. As a rough estimate, a few hundred short replies.
- **Latency:** each provider gets 8 seconds, because a Worker has 30 seconds after answering the webhook.

- **Workers AI neurons:** drawings share the same 10,000 neuron daily allowance as the last fallback. A drawing costs far more than a text reply, so heavy drawing days can use it up.
- **Search:** Google News, Bing News and Wikipedia are free and need no key; neither has a published rate limit for this kind of use, so the bot sends one request per question that needs it and nothing more.

If all providers are out of quota, the bot says so and does not invent an answer.

## Privacy and terms

- **Free tier traffic may be used to improve the providers' products.** For the primary provider, prompts and replies can be used for training and read by human reviewers. Tell your users not to send personal or sensitive data.
- **Region restriction:** the primary provider's terms require the paid tier for apps offered to users in the European Economic Area, Switzerland or the United Kingdom. A zero cost bot must not serve those users; use `ALLOWED_USER_IDS` or remove that provider.
- **Age:** those terms also bar apps aimed at, or likely to be used by, people under 18.
- The bot stores the last 20 turns per chat and erases a chat 30 days after its last answered message. `/reset` clears the conversation at once.
- A question that needs a lookup sends the question text to Tavily when a key is configured, otherwise to Google News, Bing News and Wikipedia. A YouTube link is fetched from YouTube. A drawing sends the prompt to Workers AI. A photo, PDF or text file goes to the primary model provider only.
- **Privacy policy page.** The Worker serves one at `GET /privacy` (Arabic and English, on both `lazaruz-ai-bot` and `open-mind-ai`), the bot answers `/privacy` with the link, and the first message from a new user carries a one-line notice that conversations are stored and reachable by the developer.

### Registering the policy in BotFather (one-time, the bot owner)

Telegram's Bot Developer Terms ask every bot to publish a reachable privacy policy. The bot owner does this once, from their own Telegram account:

1. Open [@BotFather](https://t.me/BotFather) and send `/mybots`.
2. Pick the bot, then **Bot Settings → Privacy Policy** (some clients show it under **Edit Bot → Edit Privacy Policy**).
3. Send the URL: `https://lazaruz-ai-bot.lazaruz.workers.dev/privacy`
4. Confirm the answer BotFather sends back.

Without this step the policy exists but Telegram does not list it on the bot's profile.

- Logs contain the provider name, status, latency and a keyed hash of the chat ID. They never contain message text or keys. While `ADMIN_IDS` is unset, one extra `setup` line records the sender's numeric Telegram id so you can add it.

## Adding another provider

1. Create `src/models/yourprovider.ts` exporting a function that returns a `ModelProvider`:

```ts
import { fitHistory, postJson, toResponse, type ModelProvider } from "./types";

/** Creates an extra provider for any chat completions compatible API. */
export function createExtra(url: string, apiKey: string, model: string): ModelProvider {
  return {
    name: "extra",
    async generate({ system, messages }) {
      const result = (await postJson(
        url,
        { authorization: `Bearer ${apiKey}` },
        { model, messages: [{ role: "system", content: system }, ...fitHistory(messages, 8_000)] },
      )) as { choices?: { message?: { content?: string } }[] };
      return toResponse(result.choices?.[0]?.message?.content);
    },
  };
}
```

2. Add its key to `Env` in `src/index.ts` and to `.env.example`.
3. Insert it at the wanted position in `buildProviders`. Keep the total timeout under 30 seconds: with four providers, lower `PROVIDER_TIMEOUT_MS` to 6000.

## App backend (`/api/chat`)

The Android app talks to the same Worker, models, tools and memory as the Telegram bot.

- `POST /api/chat` with header `x-app-key: <APP_KEY>`.
- Body: `{"message": "...", "sessionId": "device-1", "lang": "ar", "imageBase64": "...", "imageMime": "image/jpeg", "voiceBase64": "...", "documentBase64": "...", "documentMime": "application/pdf", "documentName": "file.pdf"}`.
- Answer: `{"text": "...", "images": [{"base64": "...", "caption": "..."}], "audio": ["<base64 mp3>"]}`.
- Without the key the endpoint answers `401`; it is `503` until `APP_KEY` is set with `wrangler secret put APP_KEY`.

## Escalations

When the bot cannot draw, edit a picture or download a video, it tells the user it is passing the request to the developer, sends the request (with the photo when there is one) to the owner on Telegram, and stores it in the `Escalations` Durable Object. The owner lists open requests with `/queue`.

