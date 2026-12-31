/**
 * Mineralwasser offer search, filtering, parsing and store matching for
 * WasserpreisLive (PWA).
 *
 * Austria: live marktguru.at offers plus the regional static snapshot
 * `data/at-offers.json` as fallback/enrichment.
 * Germany: live marktguru.de plus kaufDA / MeinProspekt (via local proxy in
 * serve.mjs or the regional static snapshot `data/de-offers.json`).
 */

/** Supported countries: "AT" (Österreich, default) and "DE" (Deutschland). */
export const SUPPORTED_COUNTRIES = Object.freeze(["AT", "DE"]);

export function normalizeCountry(country) {
  const upper = String(country ?? "").trim().toUpperCase();
  return SUPPORTED_COUNTRIES.includes(upper) ? upper : "AT";
}

export function countryDisplayName(country) {
  return normalizeCountry(country) === "DE" ? "Deutschland" : "Österreich";
}

export class NoOffersFoundError extends Error {
  constructor(country = "AT") {
    super(
      `Keine aktuellen Mineralwasser-Angebote für Ihre Region in ${countryDisplayName(country)} gefunden.`
    );
    this.name = "NoOffersFoundError";
  }
}

// MARK: - Water types

export const WATER_TYPE_OPTIONS = Object.freeze([
  Object.freeze({ id: "all", label: "Alle", filterLabel: "Alle" }),
  Object.freeze({ id: "sparkling", label: "Prickelnd", filterLabel: "Prickelndes" }),
  Object.freeze({ id: "medium", label: "Medium", filterLabel: "Medium" }),
  Object.freeze({ id: "still", label: "Still", filterLabel: "Stilles" })
]);

export function normalizeWaterType(value) {
  const key = String(value ?? "").trim().toLowerCase();
  return WATER_TYPE_OPTIONS.some((option) => option.id === key) ? key : "all";
}

export function waterTypeLabel(type) {
  const option = WATER_TYPE_OPTIONS.find((entry) => entry.id === normalizeWaterType(type));
  return option && option.id !== "all" ? option.label : "";
}

/** Filters matched deals by water type. "unknown" deals are only shown in "all". */
export function filterByWaterType(deals = [], waterType = "all") {
  const type = normalizeWaterType(waterType);
  if (type === "all") return [...deals];
  return deals.filter((deal) => deal?.waterType === type);
}

// MARK: - Store chains

export const CHAIN_DISPLAY_NAMES = Object.freeze({
  BILLA: "BILLA",
  BILLA_PLUS: "BILLA PLUS",
  SPAR: "SPAR",
  EUROSPAR: "EUROSPAR",
  INTERSPAR: "INTERSPAR",
  SPAR_GOURMET: "SPAR-Gourmet",
  NAH_UND_FRISCH: "Nah & Frisch",
  ADEG: "ADEG",
  HOFER: "HOFER",
  LIDL: "Lidl",
  PENNY: "PENNY",
  UNIMARKT: "Unimarkt",
  DENNLS: "Denns Biomarkt",
  MAXIMARKT: "Maximarkt",
  MPREIS: "MPREIS",
  T_UND_G: "T&G",
  DM: "DM",
  MUELLER: "Müller",
  METRO: "METRO",
  TRANSGOURMET: "Transgourmet",
  // German chains
  ALDI: "ALDI",
  EDEKA: "EDEKA",
  MARKTKAUF: "Marktkauf",
  REWE: "REWE",
  KAUFLAND: "Kaufland",
  NETTO: "Netto",
  NORMA: "NORMA",
  GLOBUS: "Globus",
  HANDELSHOF: "Handelshof",
  TEGUT: "tegut",
  FAMILA: "famila",
  TRINKGUT: "trinkgut",
  GETRAENKE_HOFFMANN: "Getränke Hoffmann",
  HOL_AB: "Hol'ab!",
  FRISTO: "Fristo",
  ROSSMANN: "Rossmann",
  NAHKAUF: "nahkauf",
  COMBI: "Combi",
  ALLDRINK: "alldrink",
  GETRAENKEWELT: "Getränkewelt",
  THOMAS_PHILIPPS: "Thomas Philipps",
  BUDNI: "budni",
  ALNATURA: "Alnatura",
  HIT: "HIT",
  V_MARKT: "V-Markt"
});

/** Wholesale-only chains are not useful for a nearby consumer price search. */
export const WHOLESALE_CHAINS = new Set(["METRO", "TRANSGOURMET", "HANDELSHOF"]);

const WORD_CHARS = "A-Za-z0-9äöüÄÖÜß";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word match, treating hyphens and punctuation as word separators. */
function containsWord(text, phrase) {
  const pattern = new RegExp(`(^|[^${WORD_CHARS}])${escapeRegex(phrase)}(?=$|[^${WORD_CHARS}])`);
  return pattern.test(text);
}

/**
 * Attempts to classify an Austrian or German store name / offer publisher
 * into a canonical chain. Word-boundary based so unrelated names (e.g.
 * "Metzgerei Müller", "Billa Möbel") are not misclassified.
 */
export function classifyChain(rawName) {
  const lower = String(rawName ?? "").toLowerCase().replaceAll("&amp;", "&").trim();
  if (!lower) return null;

  if (lower.includes("möbel") || lower.includes("moebel")) return null;

  // BILLA PLUS / MERKUR before plain BILLA so the more specific name wins.
  if (
    containsWord(lower, "billa plus") ||
    containsWord(lower, "billaplus") ||
    lower.includes("billa-plus") ||
    containsWord(lower, "merkur")
  ) {
    return "BILLA_PLUS";
  }
  if (containsWord(lower, "billa")) return "BILLA";

  // SPAR variants before plain SPAR.
  if (containsWord(lower, "spar-gourmet") || containsWord(lower, "spar gourmet")) return "SPAR_GOURMET";
  if (containsWord(lower, "eurospar") || containsWord(lower, "euro spar")) return "EUROSPAR";
  if (containsWord(lower, "interspar") || containsWord(lower, "inter spar")) return "INTERSPAR";
  if (containsWord(lower, "spar")) return "SPAR";

  if (
    lower.includes("nah & frisch") ||
    lower.includes("nah&frisch") ||
    lower.includes("nah und frisch") ||
    lower.includes("nahfrisch")
  ) {
    return "NAH_UND_FRISCH";
  }
  if (containsWord(lower, "adeg")) return "ADEG";
  if (containsWord(lower, "hofer")) return "HOFER";
  if (containsWord(lower, "lidl")) return "LIDL";
  if (containsWord(lower, "penny")) return "PENNY";
  if (containsWord(lower, "unimarkt")) return "UNIMARKT";
  if (containsWord(lower, "denns") || containsWord(lower, "denn's")) return "DENNLS";
  if (containsWord(lower, "maximarkt")) return "MAXIMARKT";
  if (containsWord(lower, "mpreis")) return "MPREIS";
  if (lower === "t&g" || lower.startsWith("t&g ") || lower.startsWith("t&g-")) return "T_UND_G";
  if (containsWord(lower, "transgourmet")) return "TRANSGOURMET";
  if (containsWord(lower, "metro")) return "METRO";

  // German chains (ALDI NORD / ALDI SÜD share one chain: their regions do not overlap).
  if (containsWord(lower, "aldi")) return "ALDI";
  if (containsWord(lower, "marktkauf")) return "MARKTKAUF";
  if (
    containsWord(lower, "edeka") ||
    containsWord(lower, "e center") ||
    containsWord(lower, "e-center") ||
    lower.includes("nah & gut") ||
    lower.includes("nah und gut")
  ) {
    return "EDEKA";
  }
  if (containsWord(lower, "rewe")) return "REWE";
  if (containsWord(lower, "kaufland")) return "KAUFLAND";
  if (containsWord(lower, "netto")) return "NETTO";
  if (containsWord(lower, "norma")) return "NORMA";
  if (containsWord(lower, "globus")) return "GLOBUS";
  if (containsWord(lower, "handelshof")) return "HANDELSHOF";
  if (containsWord(lower, "tegut")) return "TEGUT";
  if (containsWord(lower, "famila")) return "FAMILA";
  if (containsWord(lower, "trinkgut")) return "TRINKGUT";
  if (lower.includes("getränke hoffmann") || lower.includes("getraenke hoffmann")) return "GETRAENKE_HOFFMANN";
  if (lower.includes("hol'ab") || lower.includes("hol ab") || lower.includes("holab")) return "HOL_AB";
  if (containsWord(lower, "fristo")) return "FRISTO";
  if (containsWord(lower, "rossmann")) return "ROSSMANN";
  if (containsWord(lower, "nahkauf")) return "NAHKAUF";
  if (containsWord(lower, "combi")) return "COMBI";
  if (containsWord(lower, "alldrink")) return "ALLDRINK";
  if (containsWord(lower, "getränkewelt") || containsWord(lower, "getraenkewelt")) return "GETRAENKEWELT";
  if (lower.includes("thomas philipps")) return "THOMAS_PHILIPPS";
  if (containsWord(lower, "budni") || containsWord(lower, "budnikowsky")) return "BUDNI";
  if (containsWord(lower, "alnatura")) return "ALNATURA";
  if (lower.includes("v-markt") || containsWord(lower, "v markt")) return "V_MARKT";
  if (
    lower === "hit" ||
    lower.startsWith("hit ") ||
    lower.startsWith("hit-") ||
    lower.includes("hit markt") ||
    lower.includes("hit-markt") ||
    lower.includes("hit supermarkt")
  ) {
    return "HIT";
  }

  // Drugstores: "Müller" alone is ambiguous (butcher, bakery, …), so only
  // accept exact store names or an explicit drugstore context.
  if (
    lower === "dm" ||
    lower.startsWith("dm ") ||
    lower.includes("dm drogerie") ||
    lower.includes("dm markt")
  ) {
    return "DM";
  }
  if (
    lower === "müller" ||
    lower === "mueller" ||
    lower.includes("müller drogerie") ||
    lower.includes("mueller drogerie")
  ) {
    return "MUELLER";
  }
  return null;
}

export function chainDisplayName(chain) {
  return chain ? CHAIN_DISPLAY_NAMES[chain] ?? chain : "";
}

// MARK: - Formatting helpers

export function formatEuro(value) {
  return `${Number(value).toFixed(2).replace(".", ",")} €`;
}

export function formatPricePerLiter(value) {
  if (value == null) return null;
  return `${Number(value).toFixed(2).replace(".", ",")} €/l`;
}

export function formatDistance(meters) {
  if (meters == null) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

// MARK: - Offer model

/** Computes the display title from brand, product title and description. */
export function offerDisplayName({ brand = "", title = "" }) {
  const trimmedBrand = String(brand).trim();
  const trimmedTitle = String(title).trim();
  if (!trimmedBrand) return trimmedTitle;
  if (!trimmedTitle || trimmedTitle.toLowerCase() === trimmedBrand.toLowerCase()) return trimmedBrand;
  if (trimmedTitle.toLowerCase().startsWith(trimmedBrand.toLowerCase())) return trimmedTitle;
  return `${trimmedBrand} ${trimmedTitle}`;
}

// MARK: - marktguru credentials

export const MARKTGURU_FALLBACK = Object.freeze({
  host: "api.marktguru.at",
  apiKey: "pCcm1AVCYa6Gx0ir8zmMbj755T0JDRLjrL4AXZ4n2HQ=",
  clientKey: "WlYazKkEjqWV/8TUtUXp19Ngc535PE/EI8mVGF40gKk="
});

/** Public web credentials of marktguru.de (German offers). */
export const MARKTGURU_FALLBACK_DE = Object.freeze({
  host: "api.marktguru.de",
  apiKey: "8Kk+pmbf7TgJ9nVj2cXeA7P5zBGv8iuutVVMRfOfvNE=",
  clientKey: "WU/RH+PMGDi+gkZer3WbMelt6zcYHSTytNB7VpTia90="
});

const MARKTGURU_FALLBACKS = Object.freeze({ AT: MARKTGURU_FALLBACK, DE: MARKTGURU_FALLBACK_DE });
const ACCEPT_LANGUAGE = Object.freeze({ AT: "de-AT,de;q=0.9", DE: "de-DE,de;q=0.9" });

const REQUEST_TIMEOUT_MS = 12_000;

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const cachedCredentials = new Map();

/** Clears the in-memory credential cache (used by tests). */
export function resetCredentialCache() {
  cachedCredentials.clear();
}

/**
 * Extracts the embedded web configuration object from the marktguru home page.
 * Kept for parity with the native apps; the browser cannot read the home page
 * cross-origin, so the public values + configurations/web endpoint are used.
 */
export function extractWebConfig(html) {
  const openTag = '<script type="application/json">';
  let searchFrom = 0;
  while (true) {
    const open = html.indexOf(openTag, searchFrom);
    if (open < 0) break;
    const contentStart = open + openTag.length;
    const close = html.indexOf("</script>", contentStart);
    if (close < 0) break;
    searchFrom = close + "</script>".length;
    const jsonText = html.slice(contentStart, close);
    if (!jsonText.includes('"apiHostAddress"')) continue;
    try {
      const root = JSON.parse(jsonText);
      const config = root && root.config;
      if (!config) continue;
      const result = {};
      for (const key of ["apiHostAddress", "apiKey", "clientKey"]) {
        if (typeof config[key] === "string" && config[key]) result[key] = config[key];
      }
      if (Object.keys(result).length > 0) return result;
    } catch {
      // Try the next JSON script block.
    }
  }
  return {};
}

/**
 * Returns the public web credentials marktguru uses. The API key is public;
 * the short-lived client key is refreshed from the configurations/web
 * endpoint, falling back to the current public values on any error.
 */
export async function getMarktguruCredentials(fetchImpl = fetch, country = "AT") {
  const countryCode = normalizeCountry(country);
  if (cachedCredentials.has(countryCode)) return cachedCredentials.get(countryCode);
  const credentials = { ...MARKTGURU_FALLBACKS[countryCode] };

  try {
    const response = await fetchWithTimeout(fetchImpl, `https://${credentials.host}/api/v1/configurations/web`, {
      headers: { "x-apikey": credentials.apiKey },
      cache: "no-store"
    }, 8000);
    if (response && response.ok) {
      const freshClientKey = response.headers?.get?.("x-clientkey");
      if (freshClientKey) credentials.clientKey = freshClientKey;
    }
  } catch {
    // Use fallback credentials.
  }

  cachedCredentials.set(countryCode, credentials);
  return credentials;
}

// MARK: - Price / volume parsing

function parseIsoInstant(text) {
  if (!text) return null;
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? null : ms;
}

/** Parses a price value that may be a number or a string like "1,99 €". */
export function parseNumericPrice(raw) {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string") {
    const normalized = raw.replaceAll("€", "").replaceAll(" ", "").replaceAll(",", ".").trim();
    if (!normalized) return null;
    const value = Number(normalized);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

function plausibleLiterPrice(value) {
  return value != null && Number.isFinite(value) && value >= 0.02 && value <= 100;
}

/**
 * Parses per-liter prices such as "1l = 0,53", "(1 l = 0.65)",
 * "(0.27 / l)", "(0.42 / 0.39 / l)" (the actual offer price is the last
 * value before "/ l"), "0,53 €/l" or "0.50 / Liter".
 */
export function parsePricePerLiter(raw) {
  let text = String(raw ?? "").trim();
  if (!text) return null;
  text = text.replaceAll(".-", ".00").replaceAll(",", ".").replace(/\u00a0/g, " ");

  // "1 l = 0,53" / "1 Liter = 0.42"
  let match = /(?:^|[\s(])(?:1\s*)?(?:l|lt|liter)\s*=\s*(\d+(?:\.\d+)?)/i.exec(text);
  if (match) {
    const value = Number.parseFloat(match[1]);
    if (plausibleLiterPrice(value)) return value;
  }

  // "(0.27 / l)", "(0.42 / 0.39 / l)", "0.53 / Liter"
  const slash = /\/\s*(?:1\s*)?(?:l|lt|liter)(?=$|[^a-zäöüß])/i.exec(text);
  if (slash) {
    const before = text.slice(0, slash.index);
    const numbers = before.match(/\d+(?:\.\d+)?/g);
    if (numbers && numbers.length > 0) {
      const value = Number.parseFloat(numbers[numbers.length - 1]);
      if (plausibleLiterPrice(value)) return value;
    }
  }

  // "0.53 €/l", "0.53 EUR / l", "0.53 pro Liter" (without slash)
  match = /(\d+(?:\.\d+)?)\s*(?:€|eur)?\s*(?:pro\s+)(?:1\s*)?(?:l|lt|liter)(?=$|[^a-zäöüß])/i.exec(text);
  if (match) {
    const value = Number.parseFloat(match[1]);
    if (plausibleLiterPrice(value)) return value;
  }

  return null;
}

function normalizeDecimalText(text) {
  return String(text ?? "").toLowerCase().replaceAll(",", ".");
}

/**
 * Extracts pack size / bottle volume / total liters from descriptions like
 * "6 x 1,5 l", "12 x 1 l", "0,75-l-Flasche" or "1,5 Liter".
 */
export function parsePackVolume(text) {
  // Flyer OCR occasionally writes "1,5-I-PET-Fl." (capital i instead of lowercase l).
  const normalized = normalizeDecimalText(text).replace(
    /(\d)\s*-\s*i\s*-\s*(pet|mw|ew|glas)/g,
    "$1-l-$2"
  );
  if (!normalized.trim()) return null;

  // Multiple bottles: "6 x 1,5 l", "12x1l", "6 × 1,5 Liter"
  let match = /(\d+)\s*(?:x|×)\s*(\d+(?:\.\d+)?)\s*(?:-?\s*(?:l|lt|liter))(?![a-zäöüß])/i.exec(normalized);
  if (match) {
    const count = Number.parseInt(match[1], 10);
    const bottle = Number.parseFloat(match[2]);
    if (Number.isFinite(count) && Number.isFinite(bottle) && count >= 1 && count <= 60 && bottle >= 0.1 && bottle <= 10) {
      return { packSize: count, bottleVolumeLiters: bottle, packVolumeLiters: count * bottle };
    }
  }

  // Single bottle: "0,75-l-Flasche", "1,5 Liter", "1 l" (but never "1 l = 0,53")
  match = /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:-?\s*(?:l|lt|liter))(?![a-zäöüß])(?!\s*=)/i.exec(normalized);
  if (match) {
    const bottle = Number.parseFloat(match[1]);
    if (Number.isFinite(bottle) && bottle >= 0.1 && bottle <= 10) {
      return { packSize: 1, bottleVolumeLiters: bottle, packVolumeLiters: bottle };
    }
  }
  return null;
}

/** Estimates price per liter from a description like "6 x 1,5 l" or "1,5-l-Flasche". */
export function estimatePricePerLiter(price, description) {
  const pack = parsePackVolume(description);
  if (!pack || !(price > 0)) return null;
  return price / pack.packVolumeLiters;
}

/**
 * Detects an explicit deposit notice ("zzgl. Pfand", "+ 0,25 Pfand", …).
 * Only unambiguous surcharge notices are returned so no deposit is invented.
 */
export function detectDepositNote(text) {
  const lower = String(text ?? "").toLowerCase().replace(/\s+/g, " ");
  if (!lower) return "";
  if (
    /(zzgl\.?|zuzgl\.?|plus)\s*(?:ca\.?\s*)?(?:\d+(?:[.,]\d+)?\s*)?(?:€\s*)?pfand\b/.test(lower) ||
    /(?:\+|\()\s*\+?\s*\d+(?:[.,]\d+)?\s*(?:€\s*)?pfand/.test(lower) ||
    /pfand\s*[=:]\s*\d+/.test(lower)
  ) {
    return "zzgl. Pfand";
  }
  return "";
}

function cleanUnitDescription(description, pricePerLiter, depositNote = "") {
  let compact = String(description ?? "").replace(/\s+/g, " ").trim();
  const lower = compact.toLowerCase();
  for (const marker of ["zzgl.", "zzgl ", "zuzgl.", "pfand =", "pfand=", "angebot in deinem"]) {
    const index = lower.indexOf(marker);
    if (index > 0) {
      compact = compact.slice(0, index).trim();
      break;
    }
  }
  compact = compact
    .replace(/\(\s*\+?\s*\d+(?:[.,]\d+)?\s*(?:€\s*)?pfand\s*\)/gi, "")
    .replace(/\+\s*\d+(?:[.,]\d+)?\s*(?:€\s*)?pfand/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[\s,;.]+$/g, "")
    .replace(/^[\s,;]+/g, "")
    .trim();

  const parts = [];
  if (compact) parts.push(compact);
  parts.push(pricePerLiter != null ? formatPricePerLiter(pricePerLiter) : "Literpreis n. a.");
  if (depositNote) parts.push(depositNote);
  return parts.join(" · ");
}

// MARK: - Water classification

/** Words that clearly indicate a non-water product or a flavoured water. */
const EXCLUDED_WATER_SUBSTRINGS = [
  "aroma", "geschmack", "frucht", "zitrone", "zitronen", "pfirsich", "kirsche", "kirsch",
  "apfel", "apfelsaft", "orange", "limette", "limone", "lemon", "ingwer", "minze", "holunder", "himbeere",
  "erdbeere", "mango", "litschi", "lychee", "kokos", "melone", "wassermelone",
  "rosenwasser", "mizellenwasser", "gesicht", "mundwasser", "destilliert", "tafelwasser",
  "sodawasser", "soda", "wasserwaage", "wasserkocher", "wasserfilter", "wassersystem",
  "entkalker", "wasserglas", "wassergläser", "wasserkaraffe", "rudergerät", "rudergeraet",
  "wasserbett", "wasserpistole", "wassereis", "wasserfarben", "farbwasser", "scheibenwasch",
  "kühlerfrostschutz", "kuehlerfrostschutz", "heizungswasser", "aquarium", "dampfreiniger",
  "heilwasser", "nettopreise", "grosshändler", "großhändler", "grosshaendler",
  "smoothie", "sirup", "near-water", "near water", "energy", "vitamin",
  "erfrischungsgetränk", "erfrischungsgetraenk", "flavour", "flavor", "limonade",
  "beistelltisch", "tisch", "stuhl", "regal", "schrank", "lampe", "leuchte", "sofa",
  "bett", "kissen", "vase", "teppich", "geschirr", "besteck", "topf", "pfanne",
  "maschine", "möbel", "moebel"
];

const EXCLUDED_WATER_WORDS = ["plus", "sport", "active", "balance", "emotion", "touch", "tee"];

const PLAIN_WATER_TITLE = /^(classic|naturelle|natural|prickelnd|still|medium|spritzig|sanft|bio|classic bio|medium bio)$/i;

export const SUGGESTED_WATER_BRANDS = Object.freeze([
  "Vöslauer",
  "Römerquelle",
  "Waldquelle",
  "Gasteiner",
  "Juvina",
  "Peterquelle",
  "Sicheldorfer",
  "Gleichenberger",
  "Radenska",
  "Clever",
  "S-Budget",
  "Aro"
]);

export const SUGGESTED_WATER_BRANDS_DE = Object.freeze([
  "Gerolsteiner",
  "Volvic",
  "Saxonia",
  "Brandenburger Quell",
  "Rheinfels",
  "Spreequell",
  "Lichtenauer",
  "Vitrex",
  "Adelholzener",
  "Hella",
  "Staatl. Fachingen",
  "Teinacher",
  "Überkinger",
  "Ensinger",
  "Gut & Günstig",
  "Ja!"
]);

const KNOWN_WATER_BRAND_KEYS = [...new Set(
  [...SUGGESTED_WATER_BRANDS, ...SUGGESTED_WATER_BRANDS_DE].map((brand) => normalizeBrandQuery(brand))
)];

export function suggestedBrandsForCountry(country = "AT") {
  return normalizeCountry(country) === "DE" ? SUGGESTED_WATER_BRANDS_DE : SUGGESTED_WATER_BRANDS;
}

/** Normalizes a brand name or query for umlaut- and case-insensitive matching. */
export function normalizeBrandQuery(value) {
  return String(value ?? "")
    .toLowerCase()
    .trim()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .replace(/\s+/g, " ");
}

function categoryHasWater(categoryNames = []) {
  return categoryNames.some((rawName) => {
    const name = String(rawName ?? "").toLowerCase().trim();
    return (
      name === "wasser" ||
      name === "water" ||
      name === "mineralwasser" ||
      name === "mineral water" ||
      name.startsWith("mineralwasser ") ||
      name === "wassermarken"
    );
  });
}

/**
 * Decides whether an offer text is plain mineral water (including still,
 * medium and sparkling) and not lemonade, flavoured water, cosmetics, a
 * household appliance or wholesale-only merchandise.
 */
export function isWaterOfferText({ brand = "", title = "", description = "", categoryNames = [] } = {}) {
  const combined = `${brand} ${title} ${description}`.toLowerCase().replace(/\s+/g, " ").trim();
  if (!combined) return false;

  if (EXCLUDED_WATER_SUBSTRINGS.some((word) => combined.includes(word))) return false;
  if (EXCLUDED_WATER_WORDS.some((word) => containsWord(combined, word))) return false;

  const hasExplicitWater =
    combined.includes("mineralwasser") ||
    combined.includes("mineral water") ||
    containsWord(combined, "sprudelwasser") ||
    containsWord(combined, "sprudel");

  if (hasExplicitWater) return true;

  // Products such as "Vöslauer Prickelnd", "Gerolsteiner Classic" or
  // "Vitrex Naturelle" do not always repeat "Mineralwasser" in the title.
  if (!categoryHasWater(categoryNames)) return false;

  const normalizedCombined = normalizeBrandQuery(combined);
  if (KNOWN_WATER_BRAND_KEYS.some((key) => key && normalizedCombined.includes(key))) return true;

  return PLAIN_WATER_TITLE.test(String(title ?? "").trim());
}

/**
 * Classifies the water type from title/description first and only falls back
 * to category names (kaufDA) when the visible text has no clear signal.
 * Mixed varieties ("Still od. Prickelnd") intentionally become "unknown".
 */
export function classifyWaterType(title = "", description = "", categoryNames = []) {
  const signalsFor = (text) => {
    const lower = String(text ?? "").toLowerCase();
    const found = new Set();
    if (/\b(prickelnd|sparkling|classic|spritzig|sprudelnd|kohlensäurehaltig)\b/.test(lower) || lower.includes("mit kohlensäure")) {
      found.add("sparkling");
    }
    if (/\b(still|sanft|naturell|naturelle|natural)\b/.test(lower) || lower.includes("ohne kohlensäure")) {
      found.add("still");
    }
    if (/\b(medium|mild|leise)\b/.test(lower)) {
      found.add("medium");
    }
    // "laut" is Austrian mineral-water marketing for sparkling; only treat it
    // as a signal together with "leise" so generic uses of the word don't count.
    if (/\blaut\b/.test(lower) && /\bleise\b/.test(lower)) {
      found.add("sparkling");
    }
    return found;
  };

  const primary = signalsFor(`${title} ${description}`);
  if (primary.size === 1) return [...primary][0];
  if (primary.size > 1) return "unknown";

  const fromCategories = signalsFor(categoryNames.join(" "));
  if (fromCategories.size === 1) return [...fromCategories][0];
  return "unknown";
}

// MARK: - marktguru parsing

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `offer-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function collectCategoryNamesFromMarktguru(item) {
  const names = [];
  if (Array.isArray(item?.categories)) {
    for (const category of item.categories) {
      const name = String(category?.name ?? "").trim();
      if (name) names.push(name);
    }
  }
  return names;
}

function parseMarktguruItem(item) {
  if (!item || typeof item !== "object") return null;

  let publisher = "";
  if (Array.isArray(item.advertisers)) {
    for (const advertiser of item.advertisers) {
      const name = String(advertiser?.name ?? "").trim();
      if (name) {
        publisher = name;
        break;
      }
    }
  }
  if (!publisher) return null;

  const brand = String(item.brand?.name ?? "").trim();
  const productName = String(item.product?.name ?? "").trim();
  const description = String(item.description ?? "").replace(/\s+/g, " ").trim();
  const title = productName || description;
  const categoryNames = collectCategoryNamesFromMarktguru(item);

  if (!isWaterOfferText({ brand, title, description, categoryNames })) return null;

  const chain = classifyChain(publisher);
  if (chain && WHOLESALE_CHAINS.has(chain)) return null;

  const rawPrice = parseNumericPrice(item.price);
  if (rawPrice == null || rawPrice <= 0.05) return null;
  const mainPrice = Math.round(rawPrice * 100) / 100;

  const unitShort = String(item.unit?.shortName ?? "").toLowerCase();
  const referencePrice = parseNumericPrice(item.referencePrice);
  const itemVolume = parseNumericPrice(item.volume);
  const itemQuantity = parseNumericPrice(item.quantity);

  let pricePerLiter = null;
  if (["l", "liter", "lt"].includes(unitShort) && referencePrice != null && referencePrice > 0) {
    pricePerLiter = referencePrice;
  } else if (referencePrice != null && referencePrice > 0 && unitShort === "") {
    pricePerLiter = referencePrice;
  } else {
    pricePerLiter = estimatePricePerLiter(mainPrice, description);
    if (pricePerLiter == null && itemVolume != null && itemVolume > 0) {
      const quantity = itemQuantity != null && itemQuantity > 0 ? itemQuantity : 1;
      pricePerLiter = mainPrice / (itemVolume * quantity);
    }
  }

  let pack = parsePackVolume(description);
  if (!pack && itemVolume != null && itemVolume > 0) {
    const quantity = itemQuantity != null && itemQuantity >= 1 ? Math.round(itemQuantity) : 1;
    pack = {
      packSize: quantity,
      bottleVolumeLiters: itemVolume,
      packVolumeLiters: quantity * itemVolume
    };
  }
  if (pack && pricePerLiter == null) {
    pricePerLiter = mainPrice / pack.packVolumeLiters;
  }

  const depositNote = detectDepositNote(`${title} ${description}`);
  const unitDetails = cleanUnitDescription(description, pricePerLiter, depositNote);

  let validUntilMs = null;
  if (Array.isArray(item.validityDates)) {
    const parsed = [];
    for (const validity of item.validityDates) {
      const ms = parseIsoInstant(validity?.to);
      if (ms != null) parsed.push(ms);
    }
    if (parsed.length > 0) validUntilMs = Math.max(...parsed);
  }

  return {
    id: item.id != null ? `mg-${item.id}` : randomId(),
    brand,
    title,
    publisherName: publisher,
    chain,
    price: mainPrice,
    formattedPrice: formatEuro(mainPrice),
    pricePerLiter,
    unitDetails,
    waterType: classifyWaterType(title, description, categoryNames),
    depositNote,
    packSize: pack?.packSize ?? null,
    bottleVolumeLiters: pack?.bottleVolumeLiters ?? null,
    packVolumeLiters: pack?.packVolumeLiters ?? null,
    validUntil: validUntilMs != null ? new Date(validUntilMs).toISOString() : null,
    source: "marktguru"
  };
}

/** Converts raw marktguru offer objects into normalized water offers. */
export function parseMarktguruItems(rawItems) {
  const result = [];
  if (!Array.isArray(rawItems)) return result;
  for (const item of rawItems) {
    const offer = parseMarktguruItem(item);
    if (offer) result.push(offer);
  }
  return result;
}

/** Parses the JSON payload of the marktguru offer search endpoint. */
export function parseMarktguruSearchJSON(data) {
  try {
    const root = typeof data === "string" ? JSON.parse(data) : data;
    if (!root || typeof root !== "object") return { offers: [], totalResults: 0 };
    const totalResults = Number.isFinite(Number(root.totalResults)) ? Number(root.totalResults) : 0;
    if (!Array.isArray(root.results)) return { offers: [], totalResults };
    return { offers: parseMarktguruItems(root.results), totalResults };
  } catch {
    return { offers: [], totalResults: 0 };
  }
}

// MARK: - kaufDA / Bonial parsing (Germany)

const KAUFDA_WATER_CATEGORY_IDS = new Set(["DE-5820", "DE-5829"]);

const KAUFDA_WATER_CATEGORY_NAMES = new Set([
  "wasser", "wassermarken", "mineralwasser", "mineralwasser medium", "mineralwasser classic",
  "mineralwasser still", "mineralwasser ohne kohlensäure", "mineralwasser mit kohlensäure"
]);

const EXCLUDED_CATEGORY_WORDS = [
  "fleisch", "geflügel", "wurst", "backwaren", "brot", "möbel", "gartenmöbel",
  "spielzeug", "bekleidung", "mode", "baumarkt", "küchengeräte", "haushaltsgeräte",
  "fitness", "gesichtspflege", "heilwasser", "glasartikel", "reinigen", "filter",
  "küchenzubehör", "grill", "gartenbedarf", "sanitär"
];

function extractKaufdaBrochureMap(root) {
  const map = new Map();
  const sources = [];
  if (Array.isArray(root?.searchResults?.contents?.brochures)) {
    sources.push(...root.searchResults.contents.brochures);
  }
  if (Array.isArray(root?.brochures?.keyword)) {
    sources.push(...root.brochures.keyword);
  }
  for (const entry of sources) {
    const content = entry?.content ?? entry;
    if (!content || typeof content !== "object") continue;
    const dates = {
      validFrom: content.validFrom || content.publishedFrom || null,
      validUntil: content.validUntil || content.publishedUntil || null
    };
    if (!dates.validFrom && !dates.validUntil) continue;
    if (content.id != null) map.set(String(content.id), dates);
    if (content.contentId != null) map.set(String(content.contentId), dates);
    if (content.legacyId != null) map.set(String(content.legacyId), dates);
  }
  return map;
}

function extractKaufdaCategories(item) {
  const catIds = new Set();
  const catNames = [];
  if (Array.isArray(item.categoryPaths)) {
    for (const path of item.categoryPaths) {
      if (!Array.isArray(path)) continue;
      for (const node of path) {
        if (node?.id) catIds.add(String(node.id));
        if (node?.name) catNames.push(String(node.name).toLowerCase().trim());
      }
    }
  }
  if (Array.isArray(item.categories)) {
    for (const category of item.categories) {
      if (typeof category === "string" && category.trim()) catNames.push(category.toLowerCase().trim());
      else if (category?.name) catNames.push(String(category.name).toLowerCase().trim());
      else if (category?.id) catIds.add(String(category.id));
    }
  }
  return { catIds, catNames };
}

function parseKaufdaItem(rawEntry, brochureMap) {
  const item = rawEntry?.content && rawEntry?.type !== "OFFER" ? rawEntry.content : rawEntry;
  if (!item || typeof item !== "object") return null;

  const publisher = String(item.publisherName ?? item.publisher?.name ?? "").trim();
  if (!publisher) return null;

  const rawBrand = item.brand == null ? "" : String(item.brand).trim();
  const brand = rawBrand.toLowerCase() === "null" ? "" : rawBrand;
  const title = String(item.title ?? "").trim();
  const description = String(item.description ?? item.prices?.description ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const { catIds, catNames } = extractKaufdaCategories(item);
  if (catNames.some((name) => EXCLUDED_CATEGORY_WORDS.some((word) => name.includes(word)))) return null;

  const chain = classifyChain(publisher);
  if (chain && WHOLESALE_CHAINS.has(chain)) return null;

  const hasWaterCategory =
    [...catIds].some((id) => KAUFDA_WATER_CATEGORY_IDS.has(id)) ||
    catNames.some((name) => KAUFDA_WATER_CATEGORY_NAMES.has(name));

  const textContext = { brand, title, description, categoryNames: catNames };
  const looksLikeWater = isWaterOfferText(textContext);
  if (!looksLikeWater) return null;
  if (!hasWaterCategory) {
    const explicit = `${brand} ${title} ${description}`.toLowerCase().includes("mineralwasser");
    if (!explicit) return null;
  }

  const rawPrice = parseNumericPrice(item.prices?.mainPrice ?? item.price);
  if (rawPrice == null || rawPrice <= 0.05) return null;
  const mainPrice = Math.round(rawPrice * 100) / 100;

  const pricePerLiter =
    parsePricePerLiter(item.prices?.priceByBaseUnit) ??
    estimatePricePerLiter(mainPrice, `${title} ${description}`) ??
    estimatePricePerLiter(mainPrice, catNames.join(" "));

  let pack = parsePackVolume(`${title} ${description}`);
  if (!pack) {
    // kaufDA categories sometimes carry the pack size, e.g. "6 x 1,5 l".
    pack = parsePackVolume(catNames.join(" "));
  }

  const depositNote = detectDepositNote(`${title} ${description}`);
  const unitDetails = cleanUnitDescription(description, pricePerLiter, depositNote);

  const parent = item.parentContent ?? item.parent ?? {};
  const parentId = parent?.id != null ? String(parent.id) : "";
  const parentLegacyId = parent?.legacyId != null ? String(parent.legacyId) : "";
  const brochureDates =
    (parentId ? brochureMap.get(parentId) : null) ??
    (parentLegacyId ? brochureMap.get(parentLegacyId) : null) ??
    null;

  const validFromMs = parseIsoInstant(item.validFrom ?? brochureDates?.validFrom);
  const validUntilMs = parseIsoInstant(item.validUntil ?? brochureDates?.validUntil);

  return {
    id: item.id != null ? `kaufda-${item.id}` : randomId(),
    brand,
    title: title || description,
    publisherName: publisher,
    chain,
    price: mainPrice,
    formattedPrice: formatEuro(mainPrice),
    pricePerLiter,
    unitDetails,
    waterType: classifyWaterType(title, description, catNames),
    depositNote,
    packSize: pack?.packSize ?? null,
    bottleVolumeLiters: pack?.bottleVolumeLiters ?? null,
    packVolumeLiters: pack?.packVolumeLiters ?? null,
    validFrom: validFromMs != null ? new Date(validFromMs).toISOString() : null,
    validUntil: validUntilMs != null ? new Date(validUntilMs).toISOString() : null,
    source: "kaufda"
  };
}

/** Converts raw kaufDA / Bonial offer objects into normalized water offers. */
export function parseKaufdaItems(rawItems, brochureMap = new Map()) {
  const result = [];
  if (!Array.isArray(rawItems)) return result;
  for (const item of rawItems) {
    const offer = parseKaufdaItem(item, brochureMap);
    if (offer) result.push(offer);
  }
  return result;
}

/** Parses the JSON payload of the kaufDA / MeinProspekt search endpoint. */
export function parseKaufdaSearchJSON(data) {
  try {
    const root = typeof data === "string" ? JSON.parse(data) : data;
    if (!root || typeof root !== "object") return { offers: [], totalResults: 0 };
    const offersRaw =
      root?.searchResults?.contents?.offers ??
      root?.offers?.main?.items ??
      (Array.isArray(root?.offers) ? root.offers : []);
    if (!Array.isArray(offersRaw)) return { offers: [], totalResults: 0 };
    const totalRaw =
      root?.searchResults?.metadata?.contentCount?.offer ??
      root?.offers?.main?.totalItems ??
      offersRaw.length;
    const totalResults = Number.isFinite(Number(totalRaw)) ? Number(totalRaw) : offersRaw.length;
    const brochureMap = extractKaufdaBrochureMap(root);
    return { offers: parseKaufdaItems(offersRaw, brochureMap), totalResults };
  } catch {
    return { offers: [], totalResults: 0 };
  }
}

// MARK: - Brand matching

/**
 * Returns true if a deal or offer matches the chosen favorite brand.
 * Matches whole words so "Vöslauer" also matches "Vöslauer Prickelnd".
 */
export function dealMatchesBrand(deal, favoriteBrand) {
  const needle = normalizeBrandQuery(favoriteBrand);
  if (!needle) return false;
  const brandField = normalizeBrandQuery(deal?.brand ?? "");
  const displayField = normalizeBrandQuery(deal?.waterBrand ?? "");
  if (!brandField && !displayField) return false;
  if (brandField && containsWord(brandField, needle)) return true;
  return Boolean(displayField) && containsWord(displayField, needle);
}

/** Returns true when `deal` is strictly cheaper than `reference` under `sortMode`. */
export function isCheaperThan(deal, reference, sortMode = "liter") {
  if (!deal || !reference) return false;
  if (sortMode === "unit") {
    return comparePrice(deal.price, reference.price) < 0;
  }
  if (deal.pricePerLiter == null || reference.pricePerLiter == null) return false;
  return comparePrice(deal.pricePerLiter, reference.pricePerLiter) < 0;
}

/**
 * Builds the list of brand suggestions merged with brands found in live deals,
 * along with offer counts for each brand.
 */
export function collectAvailableBrands(deals = [], suggested = SUGGESTED_WATER_BRANDS) {
  const counts = new Map();
  const displayNames = new Map();

  for (const name of suggested) {
    const trimmed = String(name ?? "").trim();
    const key = normalizeBrandQuery(trimmed);
    if (!key || displayNames.has(key)) continue;
    displayNames.set(key, trimmed);
    counts.set(key, 0);
  }

  for (const deal of deals) {
    const rawBrand = String(deal?.brand ?? "").trim();
    const key = normalizeBrandQuery(rawBrand);
    if (rawBrand && key) {
      let matchedAny = false;
      for (const suggestedKey of displayNames.keys()) {
        if (containsWord(key, suggestedKey) || (suggestedKey.length > 4 && key.includes(suggestedKey))) {
          counts.set(suggestedKey, (counts.get(suggestedKey) ?? 0) + 1);
          matchedAny = true;
        }
      }
      if (!matchedAny) {
        displayNames.set(key, rawBrand);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    } else if (deal?.waterBrand) {
      const displayKey = normalizeBrandQuery(deal.waterBrand);
      for (const suggestedKey of displayNames.keys()) {
        if (containsWord(displayKey, suggestedKey)) {
          counts.set(suggestedKey, (counts.get(suggestedKey) ?? 0) + 1);
        }
      }
    }
  }

  return [...displayNames.entries()].map(([key, name]) => ({
    name,
    key,
    count: counts.get(key) ?? 0
  }));
}

// MARK: - Search terms, hubs and static snapshots

export const AT_SEARCH_TERMS = Object.freeze([
  "Mineralwasser",
  "Wasser",
  "Sprudel",
  "Prickelnd",
  "Still",
  "Quelle"
]);

export const DE_SEARCH_TERMS = Object.freeze([
  "Mineralwasser",
  "Wasser",
  "Sprudel",
  "Still",
  "Quelle"
]);

export const KAUFDA_DE_SEARCH_TERMS = Object.freeze([
  "Mineralwasser",
  "Wasser",
  "Sprudel",
  "Quelle",
  "Still"
]);

/** Austrian state capitals used for the fallback snapshot and live hub queries. */
export const AUSTRIAN_OFFER_HUBS = Object.freeze([
  Object.freeze({ name: "Wien", lat: 48.2082, lon: 16.3738, postalCode: "1010" }),
  Object.freeze({ name: "Graz", lat: 47.0707, lon: 15.4395, postalCode: "8010" }),
  Object.freeze({ name: "Linz", lat: 48.3069, lon: 14.2858, postalCode: "4020" }),
  Object.freeze({ name: "Salzburg", lat: 47.8095, lon: 13.055, postalCode: "5020" }),
  Object.freeze({ name: "Innsbruck", lat: 47.2692, lon: 11.4041, postalCode: "6020" }),
  Object.freeze({ name: "Klagenfurt", lat: 46.6247, lon: 14.3055, postalCode: "9020" }),
  Object.freeze({ name: "Bregenz", lat: 47.5031, lon: 9.7471, postalCode: "6900" }),
  Object.freeze({ name: "St. Pölten", lat: 48.2047, lon: 15.6256, postalCode: "3100" }),
  Object.freeze({ name: "Eisenstadt", lat: 47.8458, lon: 16.5239, postalCode: "7000" })
]);

/** Representative German regional hubs used for the static kaufDA snapshot. */
export const GERMAN_OFFER_HUBS = Object.freeze([
  Object.freeze({ name: "Berlin", lat: 52.52, lon: 13.405, zipPrefix: "1", postalCode: "10115" }),
  Object.freeze({ name: "Hamburg", lat: 53.5511, lon: 9.9937, zipPrefix: "2", postalCode: "20095" }),
  Object.freeze({ name: "München", lat: 48.1374, lon: 11.5755, zipPrefix: "8", postalCode: "80331" }),
  Object.freeze({ name: "Köln", lat: 50.9375, lon: 6.9603, zipPrefix: "5", postalCode: "50667" }),
  Object.freeze({ name: "Frankfurt am Main", lat: 50.1109, lon: 8.6821, zipPrefix: "6", postalCode: "60311" }),
  Object.freeze({ name: "Stuttgart", lat: 48.7758, lon: 9.1829, zipPrefix: "7", postalCode: "70173" }),
  Object.freeze({ name: "Düsseldorf", lat: 51.2277, lon: 6.7735, zipPrefix: "4", postalCode: "40213" }),
  Object.freeze({ name: "Leipzig", lat: 51.3397, lon: 12.3731, zipPrefix: "0", postalCode: "04109" }),
  Object.freeze({ name: "Hannover", lat: 52.3759, lon: 9.732, zipPrefix: "3", postalCode: "30159" }),
  Object.freeze({ name: "Nürnberg", lat: 49.4521, lon: 11.0767, zipPrefix: "9", postalCode: "90402" }),
  Object.freeze({ name: "Bremen", lat: 53.0793, lon: 8.8017, zipPrefix: "28", postalCode: "28195" }),
  Object.freeze({ name: "Dresden", lat: 51.0504, lon: 13.7373, zipPrefix: "01", postalCode: "01067" }),
  Object.freeze({ name: "Dortmund", lat: 51.5136, lon: 7.4653, zipPrefix: "44", postalCode: "44135" }),
  Object.freeze({ name: "Kiel", lat: 54.3233, lon: 10.1228, zipPrefix: "24", postalCode: "24103" }),
  Object.freeze({ name: "Rostock", lat: 54.0924, lon: 12.0991, zipPrefix: "18", postalCode: "18055" }),
  Object.freeze({ name: "Freiburg im Breisgau", lat: 47.999, lon: 7.8421, zipPrefix: "79", postalCode: "79098" })
]);

const KAUFDA_DIRECT_ENDPOINTS = [
  "https://www.kaufda.de/api/search",
  "https://www.meinprospekt.de/api/search"
];

let kaufdaProxyStatus = null; // null | "available" | "unavailable"

/** Resets the cached same-origin kaufDA proxy detection state (used by tests). */
export function resetKaufdaProxyCache() {
  kaufdaProxyStatus = null;
}

function haversineMetersLocal(lat1, lon1, lat2, lon2) {
  const earthRadius = 6_371_000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return earthRadius * 2 * Math.asin(Math.sqrt(a));
}

function resolveGermanCoordinates({ latitude, longitude, city = "", postalCode = "" } = {}) {
  if (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= 47.2 &&
    latitude <= 55.2 &&
    longitude >= 5.5 &&
    longitude <= 15.5
  ) {
    return { lat: latitude, lon: longitude };
  }
  const normCity = normalizeBrandQuery(city);
  if (normCity) {
    const byCity = GERMAN_OFFER_HUBS.find((hub) => {
      const hubNorm = normalizeBrandQuery(hub.name);
      return normCity === hubNorm || normCity.includes(hubNorm) || hubNorm.includes(normCity);
    });
    if (byCity) return { lat: byCity.lat, lon: byCity.lon };
  }
  const zip = resolvedPostalCode(postalCode, city, "DE");
  const byTwoDigit = GERMAN_OFFER_HUBS.find((hub) => hub.zipPrefix.length === 2 && zip.startsWith(hub.zipPrefix));
  if (byTwoDigit) return { lat: byTwoDigit.lat, lon: byTwoDigit.lon };
  const byOneDigit = GERMAN_OFFER_HUBS.find((hub) => hub.zipPrefix.length === 1 && zip.startsWith(hub.zipPrefix));
  if (byOneDigit) return { lat: byOneDigit.lat, lon: byOneDigit.lon };
  return { lat: 52.52, lon: 13.405 };
}

/** Selects non-expired offers from a regional hub snapshot near the given coordinates. */
export function selectStaticHubOffers(snapshot, latitude, longitude, now = Date.now()) {
  if (!snapshot || !Array.isArray(snapshot.hubs) || !Array.isArray(snapshot.offers)) return [];
  if (snapshot.hubs.length === 0) return [];

  const distances = snapshot.hubs.map((hub, index) => ({
    index,
    distance: haversineMetersLocal(latitude, longitude, Number(hub.lat), Number(hub.lon))
  }));
  distances.sort((a, b) => a.distance - b.distance);

  const selectedHubs = new Set(
    distances.filter((entry) => entry.distance <= 180_000).map((entry) => entry.index)
  );
  if (selectedHubs.size === 0 && distances.length > 0) {
    selectedHubs.add(distances[0].index);
  }

  const result = [];
  for (const raw of snapshot.offers) {
    if (!raw || typeof raw !== "object") continue;
    if (Array.isArray(raw.hubs) && !raw.hubs.some((idx) => selectedHubs.has(idx))) continue;
    if (raw.validUntil) {
      const ms = Date.parse(raw.validUntil);
      if (!Number.isNaN(ms) && ms < now) continue;
    }
    const { hubs: _hubs, ...offer } = raw;
    result.push(offer);
  }
  return result;
}

export function selectStaticKaufdaOffers(snapshot, latitude, longitude, now = Date.now()) {
  return selectStaticHubOffers(snapshot, latitude, longitude, now);
}

export function selectStaticAtOffers(snapshot, latitude, longitude, now = Date.now()) {
  return selectStaticHubOffers(snapshot, latitude, longitude, now);
}

/**
 * Returns the marktguru search terms for a country with an optional favorite
 * brand placed first (deduplicated case-/umlaut-insensitively).
 */
export function buildSearchTerms(favoriteBrand = "", country = "AT") {
  const countryCode = normalizeCountry(country);
  const baseTerms = countryCode === "DE" ? DE_SEARCH_TERMS : AT_SEARCH_TERMS;
  const trimmed = String(favoriteBrand ?? "").trim();
  if (!trimmed) return [...baseTerms];
  const favKey = normalizeBrandQuery(trimmed);
  const terms = [trimmed];
  for (const term of baseTerms) {
    if (normalizeBrandQuery(term) !== favKey) terms.push(term);
  }
  return terms;
}

/** Returns the kaufDA German search terms with an optional favorite brand placed first. */
export function buildKaufdaSearchTerms(favoriteBrand = "") {
  const trimmed = String(favoriteBrand ?? "").trim();
  if (!trimmed) return [...KAUFDA_DE_SEARCH_TERMS];
  const favKey = normalizeBrandQuery(trimmed);
  const terms = [trimmed];
  for (const term of KAUFDA_DE_SEARCH_TERMS) {
    if (normalizeBrandQuery(term) !== favKey) terms.push(term);
  }
  return terms;
}

async function fetchKaufdaProxyTerm(fetchImpl, term, lat, lon) {
  const url = new URL("api/kaufda", document.baseURI);
  url.searchParams.set("q", term);
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lon));
  url.searchParams.set("limit", "100");
  url.searchParams.set("offset", "0");
  const response = await fetchImpl(url.toString(), {
    cache: "no-store",
    headers: { Accept: "application/json" }
  });
  return response;
}

async function fetchStaticSnapshotOffers(fetchImpl, relativePath, lat, lon) {
  try {
    const url = new URL(relativePath, document.baseURI);
    const response = await fetchImpl(url.toString(), {
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response || !response.ok) return [];
    const snapshot = await response.json();
    return selectStaticHubOffers(snapshot, lat, lon);
  } catch {
    return [];
  }
}

async function fetchStaticKaufdaSnapshot(fetchImpl, lat, lon) {
  return fetchStaticSnapshotOffers(fetchImpl, "data/de-offers.json", lat, lon);
}

async function fetchStaticAtSnapshot(fetchImpl, lat, lon) {
  return fetchStaticSnapshotOffers(fetchImpl, "data/at-offers.json", lat, lon);
}

async function fetchKaufdaDirectTerm(fetchImpl, term, lat, lon) {
  const params = new URLSearchParams({
    query: term,
    lat: String(lat),
    lng: String(lon),
    offset: "0",
    limit: "100"
  });
  const endpoints = fetchImpl === fetch ? KAUFDA_DIRECT_ENDPOINTS : [KAUFDA_DIRECT_ENDPOINTS[0]];
  for (const base of endpoints) {
    try {
      const response = await fetchWithTimeout(fetchImpl, `${base}?${params.toString()}`, {
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "WasserpreisLive/1.0 (Web)"
        }
      });
      if (!response || !response.ok) continue;
      const body = await response.json();
      return parseKaufdaSearchJSON(body).offers;
    } catch {
      // Try mirror if available.
    }
  }
  return [];
}

/**
 * Fetches German water offers from kaufDA / Bonial:
 *  - In the browser: uses the same-origin `serve.mjs` proxy (`api/kaufda`)
 *    when available, and falls back to the pre-built regional snapshot
 *    (`data/de-offers.json`) on static hosting (e.g. GitHub Pages).
 *  - In Node.js: queries `kaufda.de/api/search` (with `meinprospekt.de`
 *    mirror failover) directly.
 */
export async function fetchKaufdaOffers({
  latitude = null,
  longitude = null,
  city = "",
  postalCode = "",
  favoriteBrand = "",
  fetchImpl = fetch
} = {}) {
  const { lat, lon } = resolveGermanCoordinates({ latitude, longitude, city, postalCode });
  const terms = buildKaufdaSearchTerms(favoriteBrand);

  if (typeof document !== "undefined") {
    if (kaufdaProxyStatus !== "unavailable") {
      try {
        const first = await fetchKaufdaProxyTerm(fetchImpl, terms[0], lat, lon);
        if (first && first.ok) {
          kaufdaProxyStatus = "available";
          const firstOffers = parseKaufdaSearchJSON(await first.json()).offers;
          const rest = await Promise.all(
            terms.slice(1).map(async (term) => {
              try {
                const res = await fetchKaufdaProxyTerm(fetchImpl, term, lat, lon);
                if (!res || !res.ok) return [];
                return parseKaufdaSearchJSON(await res.json()).offers;
              } catch {
                return [];
              }
            })
          );
          return [...firstOffers, ...rest.flat()];
        }
        if (first && [403, 404, 405, 501].includes(first.status)) {
          kaufdaProxyStatus = "unavailable";
        }
      } catch {
        // Fall back to static snapshot.
      }
    }
    return fetchStaticKaufdaSnapshot(fetchImpl, lat, lon);
  }

  const results = await Promise.all(terms.map((term) => fetchKaufdaDirectTerm(fetchImpl, term, lat, lon)));
  return results.flat();
}

async function fetchMarktguruTerm(fetchImpl, term, zipCode, credentials, acceptLanguage) {
  const collected = [];
  const pageSize = 100;
  let offset = 0;

  while (offset < 300) {
    const params = new URLSearchParams({
      as: "web",
      q: term,
      zipCode,
      limit: String(pageSize),
      offset: String(offset)
    });
    const url = `https://${credentials.host}/api/v1/offers/search?${params.toString()}`;
    let body;
    try {
      const response = await fetchWithTimeout(fetchImpl, url, {
        cache: "no-store",
        headers: {
          "X-ApiKey": credentials.apiKey,
          "X-ClientKey": credentials.clientKey,
          Accept: "application/json",
          "Accept-Language": acceptLanguage
        }
      });
      if (!response || !response.ok) break;
      body = await response.json();
    } catch {
      break;
    }

    const parsed = parseMarktguruSearchJSON(body);
    collected.push(...parsed.offers);
    offset += pageSize;
    if (parsed.offers.length === 0 || offset >= parsed.totalResults) break;
  }
  return collected;
}

/**
 * Deduplicates offers by retailer + display name + price. Existing entries win
 * (live offers are passed first), but missing/richer fields are merged in.
 */
export function deduplicateOffers(allOffers) {
  const seenIds = new Set();
  const byKey = new Map();
  const deduplicated = [];
  for (const offer of allOffers) {
    if (!offer || seenIds.has(offer.id)) continue;
    seenIds.add(offer.id);
    const retailerKey = offer.chain ?? String(offer.publisherName ?? "").toLowerCase().trim();
    const nameKey = normalizeBrandQuery(offerDisplayName(offer)).replace(/[’‘`']/g, "");
    const key = [retailerKey, nameKey, Number(offer.price).toFixed(2)].join("|");
    const existing = byKey.get(key);
    if (!existing) {
      const entry = { ...offer };
      byKey.set(key, entry);
      deduplicated.push(entry);
    } else {
      if (existing.pricePerLiter == null && offer.pricePerLiter != null) {
        existing.pricePerLiter = offer.pricePerLiter;
      }
      if (offer.unitDetails && (!existing.unitDetails || offer.unitDetails.length > existing.unitDetails.length)) {
        existing.unitDetails = offer.unitDetails;
      }
      if (!existing.validUntil && offer.validUntil) existing.validUntil = offer.validUntil;
      if (!existing.validFrom && offer.validFrom) existing.validFrom = offer.validFrom;
      if (!existing.brand && offer.brand) existing.brand = offer.brand;
      if (!existing.depositNote && offer.depositNote) existing.depositNote = offer.depositNote;
      if (existing.waterType === "unknown" && offer.waterType && offer.waterType !== "unknown") {
        existing.waterType = offer.waterType;
      }
      if (existing.packVolumeLiters == null && offer.packVolumeLiters != null) {
        existing.packVolumeLiters = offer.packVolumeLiters;
        existing.bottleVolumeLiters = offer.bottleVolumeLiters ?? existing.bottleVolumeLiters;
        existing.packSize = offer.packSize ?? existing.packSize;
      }
    }
  }
  return deduplicated;
}

/**
 * Concurrently fetches mineral water offers for the given country:
 *  - "AT": marktguru.at (+ regional static snapshot in the browser)
 *  - "DE": kaufDA / Bonial (live proxy or regional snapshot) +
 *          marktguru.de in parallel, merged and deduplicated.
 */
export async function fetchLiveOffers({
  city = "",
  postalCode = "",
  country = "AT",
  favoriteBrand = "",
  latitude = null,
  longitude = null,
  fetchImpl = fetch
} = {}) {
  const countryCode = normalizeCountry(country);
  const zip = resolvedPostalCode(postalCode, city, countryCode);
  const terms = buildSearchTerms(favoriteBrand, countryCode);

  const fetchMarktguru = async () => {
    const credentials = await getMarktguruCredentials(fetchImpl, countryCode);
    const results = await Promise.all(
      terms.map((term) => fetchMarktguruTerm(fetchImpl, term, zip, credentials, ACCEPT_LANGUAGE[countryCode]))
    );
    return results.flat();
  };

  if (countryCode === "DE") {
    const [kaufdaOffers, marktguruOffers] = await Promise.all([
      fetchKaufdaOffers({ latitude, longitude, city, postalCode, favoriteBrand, fetchImpl }).catch(() => []),
      fetchMarktguru().catch(() => [])
    ]);
    return deduplicateOffers([...kaufdaOffers, ...marktguruOffers]);
  }

  const liveOffers = await fetchMarktguru().catch(() => []);
  if (typeof document !== "undefined" && typeof latitude === "number" && typeof longitude === "number") {
    const snapshotOffers = await fetchStaticAtSnapshot(fetchImpl, latitude, longitude);
    return deduplicateOffers([...liveOffers, ...snapshotOffers]);
  }
  return deduplicateOffers(liveOffers);
}

// MARK: - Matching

function formatValidFromPrefix(validFrom, now) {
  if (!validFrom) return "";
  const fromMs = parseIsoInstant(validFrom);
  if (fromMs == null || fromMs <= now) return "";
  try {
    const formatted = new Intl.DateTimeFormat("de-DE", {
      day: "2-digit",
      month: "2-digit",
      timeZone: "Europe/Berlin"
    }).format(new Date(fromMs));
    const datePart = formatted.endsWith(".") ? formatted : `${formatted}.`;
    return `ab ${datePart}`;
  } catch {
    return "";
  }
}

function effectiveUnitDetails(offer, now) {
  const prefix = formatValidFromPrefix(offer.validFrom, now);
  if (!prefix) return offer.unitDetails;
  return offer.unitDetails ? `${prefix} · ${offer.unitDetails}` : prefix;
}

/** Matches water offers to the nearest real physical store for each retailer chain. */
export function matchOffers(offers, nearbyStores, sortMode = "liter", cityName = "", favoriteBrand = "") {
  const now = Date.now();
  const liveOffers = offers.filter((offer) => {
    if (!offer.validUntil) return true;
    const ms = Date.parse(offer.validUntil);
    return Number.isNaN(ms) || ms >= now;
  });

  const matched = [];
  for (const offer of liveOffers) {
    const chain = offer.chain;
    const unitDetails = effectiveUnitDetails(offer, now);
    const base = {
      brand: offer.brand,
      waterBrand: offerDisplayName(offer),
      price: offer.price,
      formattedPrice: offer.formattedPrice,
      pricePerLiter: offer.pricePerLiter,
      waterType: offer.waterType ?? "unknown",
      depositNote: offer.depositNote ?? "",
      packSize: offer.packSize ?? null,
      bottleVolumeLiters: offer.bottleVolumeLiters ?? null,
      packVolumeLiters: offer.packVolumeLiters ?? null,
      unitDetails,
      validUntil: offer.validUntil
    };
    if (chain) {
      const matchingStores = nearbyStores.filter((store) => store.chain != null && store.chain === chain);
      if (matchingStores.length > 0) {
        const nearestStore = matchingStores.reduce((best, store) =>
          store.distanceMeters < best.distanceMeters ? store : best
        );
        matched.push({
          ...base,
          id: `${offer.id}-${nearestStore.id}`,
          storeName: nearestStore.name,
          storeAddress: nearestStore.address,
          distanceMeters: nearestStore.distanceMeters,
          storeLatitude: nearestStore.latitude,
          storeLongitude: nearestStore.longitude
        });
      } else {
        matched.push({
          ...base,
          id: offer.id,
          storeName: chainDisplayName(chain),
          storeAddress: fallbackAddress(chain, cityName),
          distanceMeters: null,
          storeLatitude: null,
          storeLongitude: null
        });
      }
    } else {
      matched.push({
        ...base,
        id: offer.id,
        storeName: offer.publisherName,
        storeAddress: fallbackAddress(null, cityName),
        distanceMeters: null,
        storeLatitude: null,
        storeLongitude: null
      });
    }
  }
  return sortDeals(matched, sortMode, favoriteBrand);
}

function comparePrice(lhs, rhs) {
  if (lhs === rhs) return 0;
  // Sub-cent differences count as equal, matching the display precision.
  if (Number.isFinite(lhs) && Number.isFinite(rhs) && Math.abs(lhs - rhs) <= 0.001) return 0;
  return lhs < rhs ? -1 : 1;
}

function compareText(lhs, rhs) {
  return (
    String(lhs.waterBrand ?? "").localeCompare(String(rhs.waterBrand ?? ""), "de") ||
    String(lhs.storeName ?? "").localeCompare(String(rhs.storeName ?? ""), "de") ||
    String(lhs.id ?? "").localeCompare(String(rhs.id ?? ""))
  );
}

function dealComparator(sortMode) {
  return (lhs, rhs) => {
    const price = comparePrice(lhs.price, rhs.price);
    const perLiter = comparePrice(
      lhs.pricePerLiter ?? Number.POSITIVE_INFINITY,
      rhs.pricePerLiter ?? Number.POSITIVE_INFINITY
    );
    const distance = comparePrice(
      lhs.distanceMeters ?? Number.POSITIVE_INFINITY,
      rhs.distanceMeters ?? Number.POSITIVE_INFINITY
    );
    // Final tie-breakers keep the order deterministic, so toggling between
    // "€/Liter" and "Preis" always restores the same order for equal deals.
    if (sortMode === "unit") return price || distance || perLiter || compareText(lhs, rhs);
    return perLiter || price || distance || compareText(lhs, rhs);
  };
}

/**
 * Sorts deals by "liter" (€/Liter, default) or "unit" (pack price). When a
 * favorite brand is set and matches at least one deal, the cheapest matching
 * deal is promoted to the top (Hero) while all remaining deals stay sorted
 * by the active criterion so cheaper alternatives remain visible.
 */
export function sortDeals(deals, sortMode = "liter", favoriteBrand = "") {
  const sorted = [...deals].sort(dealComparator(sortMode));
  const trimmedFavorite = String(favoriteBrand ?? "").trim();
  if (!trimmedFavorite) return sorted;
  const favIndex = sorted.findIndex((deal) => dealMatchesBrand(deal, trimmedFavorite));
  if (favIndex <= 0) return sorted;
  const [favoriteHero] = sorted.splice(favIndex, 1);
  return [favoriteHero, ...sorted];
}

export function fallbackAddress(chain, cityName = "") {
  const trimmedCity = String(cityName ?? "").trim();
  if (chain) {
    const name = chainDisplayName(chain);
    return trimmedCity
      ? `Filialangebot – ${name} nicht in Ihrer Nähe (${trimmedCity})`
      : `Filialangebot – ${name} nicht in Ihrer Nähe`;
  }
  return "Aktuelles Prospekt-Angebot";
}

// MARK: - Postal codes

const CITY_TO_POSTAL_CODE = {
  "wien": "1010", "vienna": "1010", "graz": "8010", "linz": "4020",
  "salzburg": "5020", "innsbruck": "6020", "klagenfurt": "9020",
  "klagenfurt am woerthersee": "9020", "villach": "9500", "wels": "4600",
  "st. poelten": "3100", "st poelten": "3100", "sankt poelten": "3100",
  "dornbirn": "6850", "wiener neustadt": "2700", "steyr": "4400",
  "feldkirch": "6800", "bregenz": "6900", "leoben": "8700",
  "krems": "3500", "krems an der donau": "3500", "baden": "2500",
  "eisenstadt": "7000", "klosterneuburg": "3400", "traun": "4050",
  "amstetten": "3300", "kapfenberg": "8605", "hallein": "5400",
  "kufstein": "6330", "schwechat": "2320", "moedling": "2340",
  "voesendorf": "2331", "stockerau": "2000", "tulln": "3430",
  "hollabrunn": "2020", "mistelbach": "2130", "gmuend": "3950",
  "gmuend in niederoesterreich": "3950", "ried im innkreis": "4910",
  "braunau am inn": "5280", "saalfelden": "5760", "zell am see": "5700",
  "kitzbuehel": "6370", "lienz": "9900", "spittal an der drau": "9800",
  "wolfsberg": "9400", "voelkermarkt": "9100", "hartberg": "8230",
  "leibnitz": "8430", "deutschlandsberg": "8530", "judenburg": "8750",
  "knittelfeld": "8720", "bruck an der mur": "8600"
};

const DE_CITY_TO_POSTAL_CODE = {
  "berlin": "10115", "hamburg": "20095", "muenchen": "80331", "munich": "80331",
  "koeln": "50667", "cologne": "50667", "frankfurt am main": "60311", "frankfurt": "60311",
  "stuttgart": "70173", "duesseldorf": "40213", "leipzig": "04109", "dortmund": "44135",
  "essen": "45127", "bremen": "28195", "dresden": "01067", "hannover": "30159",
  "nuernberg": "90402", "duisburg": "47051", "bochum": "44787", "wuppertal": "42103",
  "bielefeld": "33602", "bonn": "53111", "muenster": "48143", "mannheim": "68159",
  "karlsruhe": "76133", "augsburg": "86150", "wiesbaden": "65183", "mainz": "55116",
  "aachen": "52062", "kiel": "24103", "freiburg im breisgau": "79098", "freiburg": "79098",
  "regensburg": "93047", "passau": "94032", "rosenheim": "83022", "ingolstadt": "85049",
  "wuerzburg": "97070", "bamberg": "96047", "erfurt": "99084", "rostock": "18055",
  "magdeburg": "39104", "potsdam": "14467", "saarbruecken": "66111", "luebeck": "23552",
  "heidelberg": "69117", "ulm": "89073", "kassel": "34117", "halle": "06108",
  "chemnitz": "09111", "braunschweig": "38100", "oldenburg": "26122", "osnabrueck": "49074",
  "kempten": "87435", "lindau": "88131", "konstanz": "78462", "garmisch-partenkirchen": "82467",
  "berchtesgaden": "83471", "freilassing": "83395", "traunstein": "83278"
};

const SORTED_CITY_KEYS = Object.keys(CITY_TO_POSTAL_CODE).sort((a, b) => b.length - a.length);
const SORTED_DE_CITY_KEYS = Object.keys(DE_CITY_TO_POSTAL_CODE).sort((a, b) => b.length - a.length);

export const DEFAULT_POSTAL_CODES = Object.freeze({ AT: "1010", DE: "10115" });

/** Resolves a usable postal code for marktguru (4 digits in AT, 5 digits in DE). */
export function resolvedPostalCode(postalCode, city, country = "AT") {
  const countryCode = normalizeCountry(country);
  const trimmedZip = String(postalCode ?? "").trim();
  const pattern = countryCode === "DE" ? /^\d{5}$/ : /^\d{4}$/;
  if (pattern.test(trimmedZip)) return trimmedZip;
  return fallbackPostalCode(city, countryCode);
}

export function fallbackPostalCode(city, country = "AT") {
  const countryCode = normalizeCountry(country);
  const table = countryCode === "DE" ? DE_CITY_TO_POSTAL_CODE : CITY_TO_POSTAL_CODE;
  const keys = countryCode === "DE" ? SORTED_DE_CITY_KEYS : SORTED_CITY_KEYS;
  const normalized = String(city ?? "")
    .toLowerCase()
    .trim()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss");
  if (table[normalized]) return table[normalized];
  for (const key of keys) {
    if (normalized.startsWith(key) || normalized.includes(key)) return table[key];
  }
  return DEFAULT_POSTAL_CODES[countryCode];
}

export function citySlug(city) {
  const trimmed = String(city ?? "").trim();
  if (!trimmed) return null;
  return trimmed
    .replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue")
    .replaceAll("Ä", "Ae").replaceAll("Ö", "Oe").replaceAll("Ü", "Ue")
    .replaceAll("ß", "ss").replaceAll(" ", "-");
}
