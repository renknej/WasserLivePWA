import test from "node:test";
import assert from "node:assert/strict";

import {
  AUSTRIAN_OFFER_HUBS,
  AT_SEARCH_TERMS,
  buildKaufdaSearchTerms,
  buildSearchTerms,
  classifyChain,
  classifyWaterType,
  collectAvailableBrands,
  dealMatchesBrand,
  deduplicateOffers,
  detectDepositNote,
  estimatePricePerLiter,
  extractWebConfig,
  fallbackPostalCode,
  fetchLiveOffers,
  filterByWaterType,
  formatDistance,
  formatEuro,
  formatPricePerLiter,
  getMarktguruCredentials,
  isCheaperThan,
  isWaterOfferText,
  matchOffers,
  NoOffersFoundError,
  normalizeBrandQuery,
  normalizeWaterType,
  offerDisplayName,
  parseKaufdaSearchJSON,
  parseMarktguruSearchJSON,
  parsePackVolume,
  parsePricePerLiter,
  resetCredentialCache,
  resetKaufdaProxyCache,
  resolvedPostalCode,
  selectStaticAtOffers,
  selectStaticHubOffers,
  selectStaticKaufdaOffers,
  sortDeals,
  suggestedBrandsForCountry,
  waterTypeLabel
} from "../js/water-service.js";

const FUTURE = "2099-12-31T23:59:59.000Z";

function mgItem(overrides = {}) {
  return {
    id: 1001,
    brand: { name: "Vöslauer" },
    product: { name: "Mineralwasser" },
    description: "div. Sorten 1,5 Liter",
    price: 0.49,
    referencePrice: 0.33,
    unit: { shortName: "l" },
    volume: 1.5,
    quantity: 1,
    advertisers: [{ name: "BILLA" }],
    categories: [{ name: "Wasser" }],
    validityDates: [{ to: FUTURE }],
    ...overrides
  };
}

function kaufdaOffer(overrides = {}) {
  return {
    type: "OFFER",
    id: "kd-1",
    brand: "Gerolsteiner",
    title: "Mineralwasser Classic",
    publisherName: "EDEKA",
    categoryPaths: [
      [
        { id: "DE-5820", name: "Wasser" },
        { id: "DE-5829", name: "Mineralwasser" }
      ]
    ],
    prices: { mainPrice: 0.79, priceByBaseUnit: "1l = 0,53" },
    ...overrides
  };
}

function deal(overrides = {}) {
  return {
    id: "d1",
    brand: "Vöslauer",
    waterBrand: "Vöslauer Mineralwasser",
    price: 0.49,
    formattedPrice: "0,49 €",
    pricePerLiter: 0.33,
    waterType: "unknown",
    storeName: "BILLA",
    storeAddress: "Wollzeile 39, 1010 Wien",
    distanceMeters: 500,
    storeLatitude: 48.2,
    storeLongitude: 16.37,
    unitDetails: "1,5 l · 0,33 €/l",
    ...overrides
  };
}

// MARK: - Price / volume helpers

test("parsePricePerLiter handles all common offer formats", () => {
  assert.equal(parsePricePerLiter("1l = 0,53"), 0.53);
  assert.equal(parsePricePerLiter("(1 l = 0.65)"), 0.65);
  assert.equal(parsePricePerLiter("1 Liter = 0.42"), 0.42);
  assert.equal(parsePricePerLiter("(0.27 / l)"), 0.27);
  assert.equal(parsePricePerLiter("(0.42 / 0.39 / l)"), 0.39);
  assert.equal(parsePricePerLiter("0,53 €/l"), 0.53);
  assert.equal(parsePricePerLiter("(Liter = 0.65)"), 0.65);
  assert.equal(parsePricePerLiter("0.50 / Flasche"), null);
  assert.equal(parsePricePerLiter(""), null);
  assert.equal(parsePricePerLiter(null), null);
});

test("parsePackVolume and estimatePricePerLiter handle packs and single bottles", () => {
  assert.deepEqual(parsePackVolume("6 x 1,5 l"), { packSize: 6, bottleVolumeLiters: 1.5, packVolumeLiters: 9 });
  assert.deepEqual(parsePackVolume("12x1l"), { packSize: 12, bottleVolumeLiters: 1, packVolumeLiters: 12 });
  assert.deepEqual(parsePackVolume("0,75-l-Flasche"), { packSize: 1, bottleVolumeLiters: 0.75, packVolumeLiters: 0.75 });
  assert.equal(parsePackVolume("1 l = 0,53"), null);

  assert.ok(Math.abs(estimatePricePerLiter(5.94, "6 x 1,5 l") - 0.66) < 1e-9);
  assert.ok(Math.abs(estimatePricePerLiter(0.49, "1,5-Liter-Flasche") - 0.49 / 1.5) < 1e-9);
  assert.equal(estimatePricePerLiter(0.49, "1 l = 0,53"), null);
});

test("detectDepositNote recognizes explicit surcharge wording only", () => {
  assert.equal(detectDepositNote("versch. Sorten zzgl. Pfand 3.30"), "zzgl. Pfand");
  assert.equal(detectDepositNote("je 1,5 l zzgl. 0,25 € Pfand"), "zzgl. Pfand");
  assert.equal(detectDepositNote("versch. Sorten (+ 0.25 Pfand) je 1,5-l-PET-Fl."), "zzgl. Pfand");
  assert.equal(detectDepositNote("Pfand = 0.25; 1,5-L-Flasche"), "zzgl. Pfand");
  assert.equal(detectDepositNote("Mehrweg-Pfandflasche"), "");
  assert.equal(detectDepositNote("Versch. Sorten 1,5 l"), "");
});

// MARK: - Chains and filters

test("Austrian and German chains are classified reliably", () => {
  assert.equal(classifyChain("BILLA"), "BILLA");
  assert.equal(classifyChain("BILLA PLUS"), "BILLA_PLUS");
  assert.equal(classifyChain("SPAR-Gourmet"), "SPAR_GOURMET");
  assert.equal(classifyChain("INTERSPAR"), "INTERSPAR");
  assert.equal(classifyChain("ADEG Aktiv"), "ADEG");
  assert.equal(classifyChain("ADEG Nahversorger"), "ADEG");
  assert.equal(classifyChain("dm drogerie markt"), "DM");
  assert.equal(classifyChain("Müller Drogerie"), "MUELLER");
  assert.equal(classifyChain("ALDI NORD"), "ALDI");
  assert.equal(classifyChain("E center"), "EDEKA");
  assert.equal(classifyChain("Netto Marken-Discount"), "NETTO");
  assert.equal(classifyChain("Netto mit dem Scottie"), "NETTO");
  assert.equal(classifyChain("Lidl"), "LIDL");
  assert.equal(classifyChain("Maximarkt"), "MAXIMARKT");
  assert.equal(classifyChain("MPREIS"), "MPREIS");
  assert.equal(classifyChain("T&G"), "T_UND_G");
  assert.equal(classifyChain("Höffner"), null);
  assert.equal(classifyChain("Billa Möbel"), null);
});

test("plain mineral water is accepted while flavoured water and non-water products are rejected", () => {
  const accepted = [
    { brand: "Vöslauer", title: "Mineralwasser", description: "div. Sorten 1,5 Liter", categoryNames: ["Wasser"] },
    { brand: "Vöslauer", title: "Prickelnd", description: "div. Sorten 1,5 Liter", categoryNames: ["Wasser"] },
    { brand: "Gerolsteiner", title: "Classic", description: "", categoryNames: ["Wasser"] },
    { brand: "Vitrex", title: "Naturelle", description: "", categoryNames: ["Wasser"] },
    { brand: "Aro", title: "Mineralwasser", description: "Still od. Prickelnd 6-Fl-Tray 0,5-l", categoryNames: ["Wasser"] },
    {
      brand: "Vöslauer",
      title: "Mineralwasser",
      description: "div. Sorten 1,5 Liter Angebot in deinem Adeg Aktiv-Markt erhältlich.",
      categoryNames: ["Wasser"]
    }
  ];
  for (const context of accepted) assert.equal(isWaterOfferText(context), true, JSON.stringify(context));

  const rejected = [
    { brand: "Vöslauer", title: "Sport Wasser", description: "0,75 l", categoryNames: ["Wasser"] },
    { brand: "Vöslauer", title: "Balance", description: "div. Sorten 0,75 Liter", categoryNames: ["Wasser"] },
    { brand: "Römerquelle", title: "Emotion", description: "versch. Sorten 1 Liter", categoryNames: ["Wasser"] },
    { brand: "Volvic", title: "Touch Mineralwasser", description: "Je 1,5 l", categoryNames: ["Wasser"] },
    { brand: "Gerolsteiner", title: "Mineralwasser", description: "Medium oder Lemon-Geschmack", categoryNames: ["Wasser"] },
    { brand: "Rheinfels", title: "Mineralwasser Lemon", description: "", categoryNames: ["Wasser"] },
    { brand: "Hella", title: "Near Water Kirsche", description: "Stilles Mineralwasser mit Geschmack", categoryNames: ["Wasser"] },
    { brand: "Vita Coco", title: "Kokosnusswasser", description: "", categoryNames: ["Softdrinks"] },
    { brand: "Rosense", title: "Rosenwasser", description: "300 ml", categoryNames: ["Gesichtspflege"] },
    { brand: "Nivea", title: "Mizellenwasser", description: "400 ml", categoryNames: ["Gesichtspflege"] },
    { brand: "KHG", title: "WASSERKOCHER WK-1722", description: "", categoryNames: ["Küchengeräte"] },
    { brand: "thisisnobrand123", title: "Mini-Wassermelone", description: "je Stück", categoryNames: ["Melonen"] },
    { brand: "Mix it", title: "Sodawasser", description: "6-Fl-Tray 1,5-l", categoryNames: ["Wasser"] },
    { brand: "Clever", title: "Tafelwasser", description: "1,5 l", categoryNames: ["Wasser"] },
    { brand: "Vöslauer", title: "Mineralwasser", description: "NUR FÜR GROSSHÄNDLER 1 Kiste = 9 Fl.", categoryNames: ["Wasser"] },
    { brand: "Kaufland", title: "K-BIO Bio-Saft & Wasser mit Apfel-Saft", description: "", categoryNames: ["Wasser"] },
    { brand: "", title: "Beistelltisch Hella", description: "", categoryNames: ["Wasser", "Wassermarken", "Hella"] },
    { brand: "Vöslauer", title: "Erfrischungsgetränk", description: "", categoryNames: ["Wasser"] },
    { brand: "Vöslauer", title: "Flavour", description: "", categoryNames: ["Wasser"] }
  ];
  for (const context of rejected) assert.equal(isWaterOfferText(context), false, JSON.stringify(context));
});

test("water type classification distinguishes sparkling, medium, still and mixed varieties", () => {
  assert.equal(classifyWaterType("Mineralwasser", "prickelnd 1,5 l"), "sparkling");
  assert.equal(classifyWaterType("Mineralwasser Classic", ""), "sparkling");
  assert.equal(classifyWaterType("Classic", ""), "sparkling");
  assert.equal(classifyWaterType("Mineralwasser", "medium 1,5 l"), "medium");
  assert.equal(classifyWaterType("Mineralwasser medium", ""), "medium");
  assert.equal(classifyWaterType("Naturelle Mineralwasser", ""), "still");
  assert.equal(classifyWaterType("Mineralwasser", "still, ohne Kohlensäure"), "still");
  assert.equal(classifyWaterType("Mineralwasser", "Still od. Prickelnd 6-Fl-Tray"), "unknown");
  assert.equal(classifyWaterType("Mineralwasser", "Spritzig od. Sanft 12-Fl-Kiste"), "unknown");
  assert.equal(classifyWaterType("Mineralwasser", "laut, leise oder still, 1,5 Liter"), "unknown");
  assert.equal(classifyWaterType("Mineralwasser", "div. Sorten 1,5 l"), "unknown");
  assert.equal(classifyWaterType("Gerolsteiner Mineralwasser", "", ["Wasser", "Mineralwasser medium"]), "medium");
  assert.equal(classifyWaterType("Gerolsteiner Mineralwasser", "", ["Mineralwasser medium", "Mineralwasser classic", "Mineralwasser still"]), "unknown");
  assert.equal(classifyWaterType("Gerolsteiner Classic", "", ["Mineralwasser medium", "Mineralwasser classic", "Mineralwasser still"]), "sparkling");
  assert.equal(normalizeWaterType("STILL"), "still");
  assert.equal(normalizeWaterType("unbekannt"), "all");
  assert.equal(waterTypeLabel("sparkling"), "Prickelnd");
  assert.equal(waterTypeLabel("all"), "");
});

test("filterByWaterType includes unknown varieties only in the all view", () => {
  const deals = [
    deal({ id: "a", waterType: "sparkling" }),
    deal({ id: "b", waterType: "medium" }),
    deal({ id: "c", waterType: "still" }),
    deal({ id: "d", waterType: "unknown" })
  ];
  assert.deepEqual(filterByWaterType(deals, "all").map((d) => d.id), ["a", "b", "c", "d"]);
  assert.deepEqual(filterByWaterType(deals, "sparkling").map((d) => d.id), ["a"]);
  assert.deepEqual(filterByWaterType(deals, "still").map((d) => d.id), ["c"]);
  assert.deepEqual(filterByWaterType(deals, "medium").map((d) => d.id), ["b"]);
});

// MARK: - marktguru parsing

test("marktguru parser keeps real mineral water deals and drops wholesale or flavoured items", () => {
  const raw = [
    mgItem(),
    mgItem({
      id: 1002,
      brand: { name: "Waldquelle" },
      description: "Versch. Sorten Je 1,5 l",
      price: 0.37,
      referencePrice: 0.25,
      advertisers: [{ name: "Lidl" }]
    }),
    mgItem({
      id: 1003,
      brand: { name: "Vöslauer" },
      product: { name: "Prickelnd" },
      description: "div. Sorten 1,5 Liter",
      advertisers: [{ name: "BILLA" }]
    }),
    mgItem({
      id: 1004,
      brand: { name: "Aro" },
      description: "Still od. Prickelnd 0,5-l-EW-Fl. Bei den abgebildeten Preisen handelt es sich um Nettopreise.",
      price: 0.22,
      referencePrice: 0.44,
      unit: { shortName: "l" },
      volume: 0.5,
      advertisers: [{ name: "METRO" }]
    }),
    mgItem({
      id: 1005,
      brand: { name: "Waldquelle" },
      product: { name: "Mineralwasser Plus" },
      description: "Versch. Sorten 0,5 l",
      price: 0.89,
      referencePrice: 1.78,
      volume: 0.5
    }),
    mgItem({
      id: 1006,
      brand: { name: "Vöslauer" },
      description: "div. Sorten 1,5 Liter Angebot in deinem Adeg Aktiv-Markt erhältlich.",
      advertisers: [{ name: "ADEG Aktiv" }]
    })
  ];

  const offers = parseMarktguruSearchJSON({ results: raw, totalResults: raw.length }).offers;
  assert.equal(offers.length, 4);
  assert.ok(offers.every((offer) => !["Aro", "Waldquelle Mineralwasser Plus"].includes(offer.brand)));

  const lidl = offers.find((offer) => offer.publisherName === "Lidl");
  assert.equal(lidl.id, "mg-1002");
  assert.equal(lidl.chain, "LIDL");
  assert.equal(lidl.price, 0.37);
  assert.equal(lidl.pricePerLiter, 0.25);
  assert.equal(lidl.waterType, "unknown");
  assert.equal(lidl.packSize, 1);
  assert.equal(lidl.packVolumeLiters, 1.5);
  assert.equal(lidl.unitDetails, "Versch. Sorten Je 1,5 l · 0,25 €/l");
  assert.equal(lidl.validUntil, FUTURE);

  const sparkling = offers.find((offer) => offer.id === "mg-1003");
  assert.equal(sparkling.waterType, "sparkling");
  assert.equal(sparkling.waterBrand, undefined);
  assert.equal(offerDisplayName(sparkling), "Vöslauer Prickelnd");

  const adeg = offers.find((offer) => offer.publisherName === "ADEG Aktiv");
  assert.equal(adeg.chain, "ADEG");
  assert.ok(adeg.unitDetails.startsWith("div. Sorten 1,5 Liter · 0,33 €/l"));
  assert.ok(!adeg.unitDetails.includes("Angebot in deinem"));
});

test("marktguru parser handles future offers, invalid payloads and deposit notes", () => {
  const withDeposit = mgItem({
    id: 2001,
    brand: { name: "Volvic" },
    product: { name: "Mineralwasser" },
    description: "6 x 0,5-l Flasche zzgl. Pfand",
    price: 2.88,
    referencePrice: 0.96,
    unit: { shortName: "l" },
    volume: 0.5,
    quantity: 6,
    advertisers: [{ name: "REWE" }]
  });
  const offers = parseMarktguruSearchJSON(JSON.stringify({ results: [withDeposit, { foo: "bar" }], totalResults: 2 })).offers;
  assert.equal(offers.length, 1);
  assert.equal(offers[0].depositNote, "zzgl. Pfand");
  assert.equal(offers[0].packSize, 6);
  assert.equal(offers[0].packVolumeLiters, 3);
  assert.ok(offers[0].unitDetails.endsWith("zzgl. Pfand"));
  assert.deepEqual(parseMarktguruSearchJSON("kein json"), { offers: [], totalResults: 0 });
});

// MARK: - kaufDA parsing

test("kaufDA parser classifies water offers, parses priceByBaseUnit and joins brochure dates", () => {
  const now = Date.now();
  const validFrom = new Date(now + 2 * 86400000).toISOString();
  const validUntil = new Date(now + 8 * 86400000).toISOString();
  const root = {
    searchResults: {
      contents: {
        brochures: [
          {
            content: { id: "brochure-1", legacyId: 777, validFrom, validUntil }
          }
        ],
        offers: [
          kaufdaOffer(),
          kaufdaOffer({
            id: "kd-2",
            brand: "Brandenburger Quell",
            title: "Mineralwasser",
            publisherName: "Netto Marken-Discount",
            prices: { mainPrice: 3.49, priceByBaseUnit: "(0.42 / 0.39 / l)" },
            categoryPaths: [
              [{ id: "DE-5820", name: "Wasser" }, { id: "DE-5829", name: "Mineralwasser" }]
            ]
          }),
          kaufdaOffer({
            id: "kd-3",
            brand: "Gerolsteiner",
            title: "Mineralwasser",
            description: "versch. Sorten (+ 0.25 Pfand) je 1,5-I-PET-Fl.",
            publisherName: "Kaufland",
            parentContent: { id: "brochure-1" },
            prices: { mainPrice: 0.66, priceByBaseUnit: "(1 l = 0.44)" },
            categoryPaths: [
              [{ id: "DE-5820", name: "Wasser" }, { id: "DE-5829", name: "Mineralwasser" }, { id: "x", name: "Mineralwasser medium" }]
            ]
          }),
          kaufdaOffer({
            id: "kd-4",
            brand: "Gerolsteiner",
            title: "Mineralwasser Classic",
            price: undefined,
            prices: { mainPrice: 99, priceByBaseUnit: "1 l = 0.84" },
            publisherName: "Kaufland",
            parentContent: { legacyId: 777 }
          }),
          kaufdaOffer({
            id: "kd-5",
            brand: "Volvic",
            title: "Mineralwasser",
            publisherName: "METRO",
            prices: { mainPrice: 3.43, priceByBaseUnit: "je Flasche = 0,57" }
          }),
          kaufdaOffer({
            id: "kd-6",
            brand: "Rheinfels",
            title: "Mineralwasser Lemon",
            publisherName: "ALDI Nord",
            prices: { mainPrice: 0.49, priceByBaseUnit: "(Liter = 0.65)" }
          }),
          kaufdaOffer({
            id: "kd-7",
            brand: "Hella",
            title: "Near Water Kirsche",
            publisherName: "ALDI Nord",
            prices: { mainPrice: 0.59, priceByBaseUnit: "(Liter = 0.79)" }
          }),
          kaufdaOffer({
            id: "kd-8",
            brand: "thisisnobrand123",
            title: "Mini-Wassermelone",
            publisherName: "Kaufland",
            categoryPaths: [[{ id: "x", name: "Melonen" }]],
            prices: { mainPrice: 2.99, priceByBaseUnit: "2.99 / Stk" }
          }),
          kaufdaOffer({
            id: "kd-9",
            brand: "Vöslauer",
            title: "Prickelnd",
            publisherName: "BILLA",
            prices: { mainPrice: 0.49, priceByBaseUnit: "1 l = 0,33" },
            categoryPaths: [[{ id: "DE-5820", name: "Wasser" }]]
          }),
          kaufdaOffer({
            id: "kd-10",
            brand: "Kaufland",
            title: "K-BIO Bio-Saft & Wasser mit Apfel-Saft",
            publisherName: "Kaufland",
            prices: { mainPrice: 0.75, priceByBaseUnit: "1 l = 2.27" }
          }),
          kaufdaOffer({
            id: "kd-11",
            brand: "Adelholzener",
            title: "Wasser mit Geschmack Active O2",
            publisherName: "REWE",
            prices: { mainPrice: 0.99, priceByBaseUnit: "1,32 €/l" }
          })
        ]
      }
    }
  };

  const { offers } = parseKaufdaSearchJSON(root);
  assert.equal(offers.length, 5);
  assert.deepEqual(offers.map((offer) => offer.id), [
    "kaufda-kd-1", "kaufda-kd-2", "kaufda-kd-3", "kaufda-kd-4", "kaufda-kd-9"
  ]);

  const gerolsteiner = offers[0];
  assert.equal(gerolsteiner.brand, "Gerolsteiner");
  assert.equal(gerolsteiner.chain, "EDEKA");
  assert.equal(gerolsteiner.price, 0.79);
  assert.ok(Math.abs(gerolsteiner.pricePerLiter - 0.53) < 1e-9);
  assert.equal(gerolsteiner.waterType, "sparkling");
  assert.equal(gerolsteiner.unitDetails, "0,53 €/l");
  assert.equal(gerolsteiner.source, "kaufda");

  const brandenburger = offers[1];
  assert.ok(Math.abs(brandenburger.pricePerLiter - 0.39) < 1e-9);
  assert.equal(brandenburger.waterType, "unknown");

  const kaufland = offers[2];
  assert.equal(kaufland.chain, "KAUFLAND");
  assert.equal(kaufland.waterType, "medium");
  assert.ok(Math.abs(kaufland.pricePerLiter - 0.44) < 1e-9);
  assert.equal(kaufland.depositNote, "zzgl. Pfand");
  assert.equal(kaufland.packSize, 1);
  assert.equal(kaufland.packVolumeLiters, 1.5);
  assert.ok(kaufland.unitDetails.includes("versch. Sorten je 1,5-I-PET-Fl · 0,44 €/l · zzgl. Pfand"));
  assert.ok(!kaufland.unitDetails.includes("  "));
  assert.equal(kaufland.validFrom, validFrom);
  assert.equal(kaufland.validUntil, validUntil);

  const classic = offers[3];
  assert.equal(classic.validFrom, validFrom);
  assert.ok(Math.abs(classic.pricePerLiter - 0.84) < 1e-9);

  const voeslauer = offers[4];
  assert.equal(voeslauer.waterType, "sparkling");
  assert.equal(voeslauer.chain, "BILLA");
  assert.deepEqual(parseKaufdaSearchJSON("kaputt"), { offers: [], totalResults: 0 });

  const withoutLiterPrice = parseKaufdaSearchJSON({
    searchResults: {
      contents: {
        offers: [
          kaufdaOffer({
            id: "kd-12",
            brand: "Gerolsteiner",
            title: "Mineralwasser",
            prices: { mainPrice: 4.69, priceByBaseUnit: "" }
          })
        ]
      }
    }
  }).offers[0];
  assert.equal(withoutLiterPrice.pricePerLiter, null);
  assert.equal(withoutLiterPrice.price, 4.69);
  assert.equal(withoutLiterPrice.unitDetails, "Literpreis n. a.");
});

// MARK: - Brands

test("brand matching is umlaut-, case- and word-boundary-safe", () => {
  assert.equal(normalizeBrandQuery("Vöslauer  Prickelnd"), "voeslauer prickelnd");
  assert.equal(dealMatchesBrand({ brand: "Vöslauer" }, "Voeslauer"), true);
  assert.equal(dealMatchesBrand({ brand: "Vöslauer" }, "vöslauer"), true);
  assert.equal(dealMatchesBrand({ brand: "Römerquelle", waterBrand: "Römerquelle Mineralwasser" }, "Roemerquelle"), true);
  assert.equal(dealMatchesBrand({ waterBrand: "Vöslauer Prickelnd" }, "Vöslauer"), true);
  assert.equal(dealMatchesBrand({ brand: "Waldquelle" }, "Vöslauer"), false);
  assert.equal(dealMatchesBrand({ brand: "Vöslauer" }, ""), false);
});

test("collectAvailableBrands merges curated brands with live counts", () => {
  const deals = [
    deal({ brand: "Vöslauer", waterBrand: "Vöslauer Mineralwasser" }),
    deal({ brand: "Vöslauer", waterBrand: "Vöslauer Prickelnd" }),
    deal({ brand: "Waldquelle", waterBrand: "Waldquelle Mineralwasser" }),
    deal({ brand: "Neue Quelle", waterBrand: "Neue Quelle Mineralwasser" })
  ];
  const brands = collectAvailableBrands(deals, ["Vöslauer", "Römerquelle"]);
  const byKey = Object.fromEntries(brands.map((entry) => [entry.key, entry]));
  assert.equal(byKey.voeslauer.count, 2);
  assert.equal(byKey.roemerquelle.count, 0);
  assert.equal(byKey.waldquelle.count, 1);
  assert.equal(byKey["neue quelle"].count, 1);
  assert.equal(byKey["neue quelle"].name, "Neue Quelle");
});

test("suggested brands differ between Austria and Germany", () => {
  assert.ok(suggestedBrandsForCountry("AT").includes("Vöslauer"));
  assert.ok(!suggestedBrandsForCountry("AT").includes("Gerolsteiner"));
  assert.ok(suggestedBrandsForCountry("DE").includes("Gerolsteiner"));
  assert.ok(!suggestedBrandsForCountry("DE").includes("Vöslauer"));
});

// MARK: - Sorting

test("sortDeals defaults to price per liter and switches to pack price", () => {
  const deals = [
    deal({ id: "v", brand: "Vöslauer", waterBrand: "Vöslauer", price: 0.49, pricePerLiter: 0.33, distanceMeters: 200 }),
    deal({ id: "w", brand: "Waldquelle", waterBrand: "Waldquelle", price: 0.37, pricePerLiter: 0.25, distanceMeters: 900 }),
    deal({ id: "k", brand: "Kasten", waterBrand: "Kasten", price: 5.99, pricePerLiter: 0.19, distanceMeters: 3000 }),
    deal({ id: "x", brand: "Ohne Literpreis", waterBrand: "Ohne Literpreis", price: 0.2, pricePerLiter: null, distanceMeters: 100 })
  ];

  assert.deepEqual(sortDeals(deals).map((d) => d.id), ["k", "w", "v", "x"]);
  assert.deepEqual(sortDeals(deals, "liter").map((d) => d.id), ["k", "w", "v", "x"]);
  assert.deepEqual(sortDeals(deals, "unit").map((d) => d.id), ["x", "w", "v", "k"]);
  assert.notEqual(sortDeals(deals, "liter")[0].id, sortDeals(deals, "unit")[0].id);
});

test("sortDeals breaks ties by distance and keeps toggling deterministic", () => {
  const deals = [
    deal({ id: "b", waterBrand: "Beta", price: 0.5, pricePerLiter: 0.25, distanceMeters: 800 }),
    deal({ id: "a", waterBrand: "Alpha", price: 0.5, pricePerLiter: 0.25, distanceMeters: 300 }),
    deal({ id: "c", waterBrand: "Gamma", price: 0.5, pricePerLiter: 0.25, distanceMeters: 800 })
  ];
  const byLiter = sortDeals(deals, "liter").map((d) => d.id);
  const byUnit = sortDeals(deals, "unit").map((d) => d.id);
  assert.deepEqual(byLiter, ["a", "b", "c"]);
  assert.deepEqual(byUnit, ["a", "b", "c"]);
  assert.deepEqual(sortDeals(deals, "liter").map((d) => d.id), byLiter);
  assert.deepEqual(sortDeals(deals, "unit").map((d) => d.id), byUnit);
});

test("favorite brand is promoted to hero while cheaper alternatives remain visible", () => {
  const fav = deal({ id: "fav", brand: "Vöslauer", waterBrand: "Vöslauer Mineralwasser", price: 0.49, pricePerLiter: 0.33 });
  const cheap = deal({ id: "cheap", brand: "Waldquelle", waterBrand: "Waldquelle Mineralwasser", price: 0.37, pricePerLiter: 0.25 });
  const mid = deal({ id: "mid", brand: "Römerquelle", waterBrand: "Römerquelle Mineralwasser", price: 0.59, pricePerLiter: 0.39 });

  const sorted = sortDeals([fav, cheap, mid], "liter", "Voeslauer");
  assert.deepEqual(sorted.map((d) => d.id), ["fav", "cheap", "mid"]);
  assert.equal(isCheaperThan(cheap, sorted[0], "liter"), true);
  assert.equal(isCheaperThan(mid, sorted[0], "liter"), false);
  assert.equal(dealMatchesBrand(sorted[0], "Vöslauer"), true);

  // Without a favorite the cheapest liter price leads.
  assert.deepEqual(sortDeals([fav, cheap, mid], "liter").map((d) => d.id), ["cheap", "fav", "mid"]);
  // Unknown favorite leaves the order untouched.
  assert.deepEqual(sortDeals([fav, cheap, mid], "liter", "Gerolsteiner").map((d) => d.id), ["cheap", "fav", "mid"]);
});

// MARK: - Matching and snapshots

test("matchOffers picks the nearest store per chain, drops expired offers and keeps unknown chains", () => {
  const now = Date.now();
  const offers = [
    deal({
      id: "o1",
      brand: "Waldquelle",
      title: "Mineralwasser",
      waterBrand: "Waldquelle Mineralwasser",
      price: 0.37,
      pricePerLiter: 0.25,
      waterType: "unknown",
      chain: "LIDL",
      publisherName: "Lidl",
      validUntil: new Date(now + 86400000).toISOString()
    }),
    deal({
      id: "o2",
      brand: "Vöslauer",
      title: "Prickelnd",
      waterBrand: "Vöslauer Prickelnd",
      price: 0.49,
      pricePerLiter: 0.33,
      waterType: "sparkling",
      chain: "BILLA",
      publisherName: "BILLA",
      validUntil: new Date(now + 86400000).toISOString()
    }),
    deal({
      id: "o3",
      brand: "Alt",
      waterBrand: "Alt Mineralwasser",
      price: 0.1,
      pricePerLiter: 0.1,
      chain: "LIDL",
      publisherName: "Lidl",
      validUntil: new Date(now - 86400000).toISOString()
    }),
    deal({
      id: "o4",
      brand: "Lokal",
      title: "Mineralwasser",
      waterBrand: "Lokal Mineralwasser",
      price: 0.55,
      pricePerLiter: 0.55,
      chain: null,
      publisherName: "Dorfladen",
      validUntil: null
    })
  ];
  const stores = [
    { id: "l1", name: "Lidl", address: "Lidlstraße 1", latitude: 48.21, longitude: 16.38, distanceMeters: 350, chain: "LIDL" },
    { id: "l2", name: "Lidl", address: "Lidlstraße 2", latitude: 48.25, longitude: 16.42, distanceMeters: 6000, chain: "LIDL" },
    { id: "b1", name: "BILLA", address: "Wollzeile 39", latitude: 48.209, longitude: 16.374, distanceMeters: 120, chain: "BILLA" },
    { id: "b2", name: "BILLA", address: "Weit draußen", latitude: 48.3, longitude: 16.5, distanceMeters: 2000, chain: "BILLA" }
  ];

  const matched = matchOffers(offers, stores, "liter", "Wien", "");
  assert.equal(matched.length, 3);
  assert.deepEqual(matched.map((d) => d.waterBrand), ["Waldquelle Mineralwasser", "Vöslauer Prickelnd", "Lokal Mineralwasser"]);
  assert.equal(matched[0].storeName, "Lidl");
  assert.equal(matched[0].distanceMeters, 350);
  assert.equal(matched[0].storeAddress, "Lidlstraße 1");
  assert.equal(matched[1].storeAddress, "Wollzeile 39");
  assert.equal(matched[1].distanceMeters, 120);
  assert.equal(matched[2].storeName, "Dorfladen");
  assert.equal(matched[2].distanceMeters, null);
  assert.match(matched[2].storeAddress, /Prospekt-Angebot/);

  const withFavorite = matchOffers(offers, stores, "liter", "Wien", "Vöslauer");
  assert.equal(withFavorite[0].waterBrand, "Vöslauer Prickelnd");

  const noStores = matchOffers(offers, [], "liter", "Wien", "");
  const fallback = noStores.find((d) => d.waterBrand === "Waldquelle Mineralwasser");
  assert.equal(fallback.storeName, "Lidl");
  assert.equal(fallback.distanceMeters, null);
  assert.equal(fallback.storeAddress, "Filialangebot – Lidl nicht in Ihrer Nähe (Wien)");
});

test("future offers are labelled with their start date until they become active", () => {
  const futureFrom = new Date(Date.now() + 3 * 86400000).toISOString();
  const offer = deal({
    id: "future",
    brand: "Gerolsteiner",
    title: "Mineralwasser",
    waterBrand: "Gerolsteiner Mineralwasser",
    chain: "EDEKA",
    publisherName: "EDEKA",
    price: 3.49,
    pricePerLiter: 0.39,
    unitDetails: "0,39 €/l",
    validFrom: futureFrom,
    validUntil: null
  });
  const [matched] = matchOffers([offer], [], "liter", "Berlin", "");
  assert.match(matched.unitDetails, /^ab \d{2}\.\d{2}\. · 0,39 €\/l$/);
  const past = matchOffers([{ ...offer, validFrom: "2020-01-01T00:00:00.000Z" }], [], "liter", "Berlin", "");
  assert.equal(past[0].unitDetails, "0,39 €/l");
});

test("static snapshots select nearby hubs and drop expired offers", () => {
  const now = Date.now();
  const snapshot = {
    hubs: AUSTRIAN_OFFER_HUBS.map(({ name, lat, lon }) => ({ name, lat, lon })),
    offers: [
      { id: "vienna", price: 0.49, pricePerLiter: 0.33, waterType: "sparkling", hubs: [0], validUntil: new Date(now + 86400000).toISOString() },
      { id: "graz", price: 0.37, pricePerLiter: 0.25, waterType: "unknown", hubs: [1], validUntil: new Date(now + 86400000).toISOString() },
      { id: "innsbruck", price: 0.59, pricePerLiter: 0.39, waterType: "still", hubs: [4], validUntil: new Date(now + 86400000).toISOString() },
      { id: "expired", price: 0.1, pricePerLiter: 0.1, hubs: [0], validUntil: new Date(now - 86400000).toISOString() }
    ]
  };
  assert.deepEqual(selectStaticAtOffers(snapshot, 48.2082, 16.3738, now).map((o) => o.id), ["vienna", "graz"]);
  assert.deepEqual(selectStaticKaufdaOffers(snapshot, 47.2692, 11.4041, now).map((o) => o.id), ["innsbruck"]);
  // Far away -> nearest hub fallback (Bregenz is closest to 0,0 among the AT hubs).
  assert.deepEqual(selectStaticHubOffers(snapshot, 0, 0, now).map((o) => o.id), []);
  assert.deepEqual(selectStaticHubOffers(null, 48, 16, now), []);
});

test("deduplicateOffers merges cross-source enrichment while keeping live data first", () => {
  const live = deal({
    id: "live-1",
    brand: "Vöslauer",
    title: "Mineralwasser",
    waterBrand: "Vöslauer Mineralwasser",
    price: 0.49,
    pricePerLiter: null,
    waterType: "unknown",
    unitDetails: "",
    chain: "BILLA",
    publisherName: "BILLA",
    source: "marktguru"
  });
  const snapshot = deal({
    id: "snap-1",
    brand: "Vöslauer",
    title: "Mineralwasser",
    waterBrand: "Vöslauer Mineralwasser",
    price: 0.49,
    pricePerLiter: 0.33,
    waterType: "sparkling",
    unitDetails: "div. Sorten 1,5 Liter · 0,33 €/l",
    packSize: 1,
    packVolumeLiters: 1.5,
    depositNote: "",
    chain: "BILLA",
    publisherName: "BILLA",
    source: "snapshot"
  });
  const merged = deduplicateOffers([live, snapshot]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "live-1");
  assert.equal(merged[0].source, "marktguru");
  assert.equal(merged[0].brand, "Vöslauer");
  assert.equal(merged[0].pricePerLiter, 0.33);
  assert.equal(merged[0].waterType, "sparkling");
  assert.equal(merged[0].packVolumeLiters, 1.5);
  assert.match(merged[0].unitDetails, /0,33 €\/l/);
});

// MARK: - Search terms, fetching and helpers

test("search terms put the favorite brand first and are deduplicated", () => {
  assert.deepEqual(buildSearchTerms("", "AT"), [...AT_SEARCH_TERMS]);
  const atTerms = buildSearchTerms("Mineralwasser", "AT");
  assert.equal(atTerms[0], "Mineralwasser");
  assert.equal(atTerms.filter((term) => term === "Mineralwasser").length, 1);
  assert.ok(atTerms.includes("Wasser"));
  const deTerms = buildSearchTerms("Gerolsteiner", "DE");
  assert.equal(deTerms[0], "Gerolsteiner");
  assert.ok(deTerms.includes("Sprudel"));
  const kaufda = buildKaufdaSearchTerms("Volvic");
  assert.equal(kaufda[0], "Volvic");
  assert.equal(kaufda.filter((term) => term === "Volvic").length, 1);
});

test("credentials are refreshed from configurations/web and fall back on errors", async () => {
  resetCredentialCache();
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.includes("api.marktguru.at")) {
      return { ok: true, headers: { get: (name) => (name.toLowerCase() === "x-clientkey" ? "fresh-at" : null) } };
    }
    throw new Error("offline");
  };
  const at = await getMarktguruCredentials(fetchImpl, "AT");
  assert.equal(at.host, "api.marktguru.at");
  assert.equal(at.clientKey, "fresh-at");
  const de = await getMarktguruCredentials(fetchImpl, "DE");
  assert.equal(de.host, "api.marktguru.de");
  assert.ok(calls.some((call) => call.url.includes("api.marktguru.de")));
  resetCredentialCache();
});

test("extractWebConfig reads embedded public marktguru config", () => {
  const html = '<script type="application/json">{"config":{"apiHostAddress":"api.marktguru.at","apiKey":"abc","clientKey":"def"}}</script>';
  assert.deepEqual(extractWebConfig(html), {
    apiHostAddress: "api.marktguru.at",
    apiKey: "abc",
    clientKey: "def"
  });
  assert.deepEqual(extractWebConfig("<html></html>"), {});
});

test("Austrian and German postal codes are resolved and normalised", () => {
  assert.equal(resolvedPostalCode("1010", "Wien", "AT"), "1010");
  assert.equal(resolvedPostalCode("", "Graz", "AT"), "8010");
  assert.equal(resolvedPostalCode("", "München", "DE"), "80331");
  assert.equal(resolvedPostalCode("10115", "Berlin", "DE"), "10115");
  assert.equal(resolvedPostalCode("1010", "Berlin", "DE"), "10115");
  assert.equal(fallbackPostalCode("Linz", "AT"), "4020");
  assert.equal(fallbackPostalCode("Unbekannt", "AT"), "1010");
  assert.equal(fallbackPostalCode("Unbekannt", "DE"), "10115");
});

test("helpers format prices, distances and display names", () => {
  assert.equal(formatEuro(0.49), "0,49 €");
  assert.equal(formatPricePerLiter(0.3333), "0,33 €/l");
  assert.equal(formatPricePerLiter(null), null);
  assert.equal(formatDistance(350), "350 m");
  assert.equal(formatDistance(1240), "1,2 km");
  assert.equal(formatDistance(null), "");
  assert.equal(offerDisplayName({ brand: "Vöslauer", title: "Mineralwasser" }), "Vöslauer Mineralwasser");
  assert.equal(offerDisplayName({ brand: "Vöslauer", title: "Vöslauer Mineralwasser" }), "Vöslauer Mineralwasser");
  assert.equal(offerDisplayName({ brand: "", title: "Mineralwasser" }), "Mineralwasser");
  assert.match(new NoOffersFoundError("DE").message, /Deutschland/);
  assert.match(new NoOffersFoundError().message, /Österreich/);
});

test("fetchLiveOffers queries all AT terms with four-digit ZIP and deduplicates", async () => {
  resetCredentialCache();
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith("/api/v1/configurations/web")) {
      return { ok: true, headers: { get: () => null } };
    }
    const parsed = new URL(url);
    if (parsed.hostname !== "api.marktguru.at") throw new Error(`unexpected host ${parsed.hostname}`);
    assert.equal(parsed.searchParams.get("zipCode"), "1010");
    const q = parsed.searchParams.get("q");
    assert.equal(parsed.searchParams.get("offset"), "0");
    const results = q === "Mineralwasser"
      ? [mgItem({ id: 1 }), mgItem({ id: 2, price: 0.37, referencePrice: 0.25, brand: { name: "Waldquelle" } })]
      : [];
    return { ok: true, json: async () => ({ results, totalResults: results.length }) };
  };
  const offers = await fetchLiveOffers({ country: "AT", city: "Wien", postalCode: "1010", fetchImpl });
  assert.equal(offers.length, 2);
  const offerCalls = calls.filter((call) => call.url.includes("/offers/search"));
  assert.equal(offerCalls.length, AT_SEARCH_TERMS.length);
  assert.ok(offerCalls.some((call) => call.options.headers["Accept-Language"] === "de-AT,de;q=0.9"));
  resetCredentialCache();
});

test("browser AT search merges live offers with the regional snapshot as fallback", async () => {
  resetCredentialCache();
  const previousDocument = globalThis.document;
  globalThis.document = { baseURI: "https://example.test/WasserLivePWA/" };
  try {
    const snapshot = {
      version: 1,
      country: "AT",
      hubs: AUSTRIAN_OFFER_HUBS.map(({ name, lat, lon }) => ({ name, lat, lon })),
      offers: [
        {
          id: "snap-vienna",
          brand: "Römerquelle",
          title: "Mineralwasser",
          publisherName: "SPAR",
          chain: "SPAR",
          price: 0.59,
          formattedPrice: "0,59 €",
          pricePerLiter: 0.39,
          unitDetails: "1,5 l · 0,39 €/l",
          waterType: "sparkling",
          hubs: [0],
          validUntil: FUTURE
        },
        {
          id: "snap-innsbruck",
          brand: "Gasteiner",
          title: "Mineralwasser",
          publisherName: "SPAR",
          chain: "SPAR",
          price: 0.45,
          formattedPrice: "0,45 €",
          pricePerLiter: 0.3,
          unitDetails: "1,5 l · 0,30 €/l",
          waterType: "still",
          hubs: [4],
          validUntil: FUTURE
        }
      ]
    };
    const fetchImpl = async (url) => {
      if (url.includes("configurations/web")) return { ok: true, headers: { get: () => null } };
      if (url.includes("api.marktguru.at")) {
        return { ok: true, json: async () => ({ results: [], totalResults: 0 }) };
      }
      if (url.endsWith("data/at-offers.json")) return { ok: true, json: async () => snapshot };
      throw new Error(`unexpected ${url}`);
    };
    const offers = await fetchLiveOffers({
      country: "AT",
      city: "Wien",
      postalCode: "1010",
      latitude: 48.2082,
      longitude: 16.3738,
      fetchImpl
    });
    assert.deepEqual(offers.map((offer) => offer.id), ["snap-vienna"]);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    resetCredentialCache();
  }
});

test("browser DE search falls back from /api/kaufda 404 to the snapshot and merges marktguru.de", async () => {
  resetCredentialCache();
  resetKaufdaProxyCache();
  const previousDocument = globalThis.document;
  globalThis.document = { baseURI: "https://example.static/WasserLivePWA/" };
  try {
    const snapshot = {
      version: 1,
      country: "DE",
      hubs: [{ name: "Berlin", lat: 52.52, lon: 13.405 }],
      offers: [
        {
          id: "snap-berlin",
          brand: "Saxonia",
          title: "Mineralwasser",
          publisherName: "Netto Marken-Discount",
          chain: "NETTO",
          price: 3.29,
          formattedPrice: "3,29 €",
          pricePerLiter: 0.27,
          unitDetails: "0,27 €/l",
          waterType: "medium",
          hubs: [0],
          validUntil: FUTURE
        }
      ]
    };
    const requests = [];
    const fetchImpl = async (url) => {
      requests.push(url);
      if (url.includes("configurations/web")) return { ok: true, headers: { get: () => null } };
      if (url.includes("/api/kaufda")) return { ok: false, status: 404 };
      if (url.endsWith("data/de-offers.json")) return { ok: true, json: async () => snapshot };
      if (url.includes("api.marktguru.de")) {
        const parsed = new URL(url);
        assert.equal(parsed.searchParams.get("zipCode"), "10115");
        const results = parsed.searchParams.get("q") === "Mineralwasser"
          ? [{
              id: 9001,
              brand: { name: "Gerolsteiner" },
              product: { name: "Mineralwasser" },
              description: "versch. Sorten je 1,5 l",
              price: 0.79,
              referencePrice: 0.53,
              unit: { shortName: "l" },
              volume: 1.5,
              quantity: 1,
              advertisers: [{ name: "Kaufland" }],
              categories: [{ name: "Wasser" }],
              validityDates: [{ to: FUTURE }]
            }]
          : [];
        return { ok: true, json: async () => ({ results, totalResults: results.length }) };
      }
      throw new Error(`unexpected URL ${url}`);
    };

    const offers = await fetchLiveOffers({
      country: "DE",
      city: "Berlin",
      postalCode: "10115",
      latitude: 52.52,
      longitude: 13.405,
      fetchImpl
    });
    assert.equal(offers.length, 2);
    assert.deepEqual(offers.map((offer) => offer.brand).sort(), ["Gerolsteiner", "Saxonia"]);
    assert.ok(requests.some((url) => url.includes("/api/kaufda")));
    assert.ok(requests.some((url) => url.endsWith("data/de-offers.json")));
    assert.ok(requests.some((url) => url.includes("api.marktguru.de")));
    // Only one snapshot download even though the proxy is tried per search term.
    assert.equal(requests.filter((url) => url.endsWith("data/de-offers.json")).length, 1);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    resetKaufdaProxyCache();
    resetCredentialCache();
  }
});
