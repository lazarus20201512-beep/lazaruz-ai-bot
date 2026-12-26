import * as airqualityTool from "./air_quality";
import * as base64codecTool from "./base64_codec";
import * as datediffTool from "./date_diff";
import * as hashtextTool from "./hash_text";
import * as httpstatusTool from "./http_status";
import * as randomnumberTool from "./random_number";
import * as textstatsTool from "./text_stats";
import * as uuidgenerateTool from "./uuid_generate";
import * as sunrisesunsetTool from "./sunrise_sunset";
import * as goldpriceTool from "./gold_price";
import * as imagesearchTool from "./image_search";
import * as wiktionaryTool from "./wiktionary";
import * as percentageTool from "./percentage";
import * as bmiTool from "./bmi";
import * as agecalculatorTool from "./age_calculator";
import * as timezoneconvertTool from "./timezone_convert";
import * as billsplitTool from "./bill_split";
import * as colorconvertTool from "./color_convert";
import * as jsonformatTool from "./json_format";
import * as regextestTool from "./regex_test";
import * as jwtdecodeTool from "./jwt_decode";
import * as arxivSearch from "./arxiv_search";
import * as calculateTool from "./calculate";
import * as convertUnitsTool from "./convert_units";
import * as crossrefSearch from "./crossref_search";
import * as cryptoPrice from "./crypto_price";
import * as currencyRates from "./currency_rates";
import * as dictionary from "./dictionary";
import * as dnsLookup from "./dns_lookup";
import * as geocode from "./geocode";
import * as getTime from "./get_time";
import * as getWeather from "./get_weather";
import * as ipInfo from "./ip_info";
import * as openlibrarySearch from "./openlibrary_search";
import * as prayerTimes from "./prayer_times";
import * as publicHolidays from "./public_holidays";
import * as pubmedSearch from "./pubmed_search";
import * as qrCode from "./qr_code";
import * as quranAyah from "./quran_ayah";
import * as shortenUrl from "./shorten_url";
import * as translateText from "./translate_text";
import * as weatherArchive from "./weather_archive";
import * as wikidataLookup from "./wikidata_lookup";
import * as wikipediaSummary from "./wikipedia_summary";
import type { ToolDeclaration } from "./types";

/** One tool the model can call: its declaration and the code behind it. */
export interface RegisteredTool {
  declaration: ToolDeclaration;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}

const MODULES = [
  goldpriceTool,
  imagesearchTool,
  wiktionaryTool,
  percentageTool,
  bmiTool,
  agecalculatorTool,
  timezoneconvertTool,
  billsplitTool,
  colorconvertTool,
  jsonformatTool,
  regextestTool,
  jwtdecodeTool,
  airqualityTool,
  base64codecTool,
  datediffTool,
  hashtextTool,
  httpstatusTool,
  randomnumberTool,
  textstatsTool,
  uuidgenerateTool,
  sunrisesunsetTool,
  arxivSearch,
  calculateTool,
  convertUnitsTool,
  crossrefSearch,
  cryptoPrice,
  currencyRates,
  dictionary,
  dnsLookup,
  geocode,
  getTime,
  getWeather,
  ipInfo,
  openlibrarySearch,
  prayerTimes,
  publicHolidays,
  pubmedSearch,
  qrCode,
  quranAyah,
  shortenUrl,
  translateText,
  weatherArchive,
  wikidataLookup,
  wikipediaSummary,
];

/** Every tool, in the order the model sees them. */
export const TOOLS: RegisteredTool[] = MODULES.map((module) => ({
  declaration: module.declaration,
  run: module.run as (args: Record<string, unknown>) => Promise<unknown>,
}));

/** The declarations sent to the model. */
export const TOOL_DECLARATIONS: ToolDeclaration[] = TOOLS.map((tool) => tool.declaration);

/** Runs a tool by name, answering with an error object for unknown names. */
export async function runTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  const tool = TOOLS.find((entry) => entry.declaration.name === name);
  if (!tool) return { error: `unknown tool ${name}` };
  return tool.run(args);
}
