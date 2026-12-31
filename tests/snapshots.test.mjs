import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { WHOLESALE_CHAINS } from "../js/water-service.js";

const SNAPSHOTS = [
  { file: "data/at-offers.json", country: "AT", minHubs: 9, minOffers: 5 },
  { file: "data/de-offers.json", country: "DE", minHubs: 16, minOffers: 10 }
];

const FORBIDDEN_NAME_WORDS = [
  "wasserkocher", "wassermelone", "kokos", "rosenwasser", "mizellenwasser",
  "heilwasser", "sodawasser", "tafelwasser", "erfrischungsgetränk", "flavour",
  "beistelltisch", "aroma", "geschmack", "lemon", "near water", "touch"
];

for (const config of SNAPSHOTS) {
  test(`${config.country} snapshot has a valid schema and only consumer water offers`, async () => {
    const raw = await readFile(new URL(`../${config.file}`, import.meta.url), "utf8");
    const snapshot = JSON.parse(raw);
    assert.equal(snapshot.version, 1);
    assert.equal(snapshot.country, config.country);
    assert.ok(!Number.isNaN(Date.parse(snapshot.generatedAt)));
    assert.ok(Array.isArray(snapshot.hubs) && snapshot.hubs.length >= config.minHubs);
    assert.ok(Array.isArray(snapshot.offers) && snapshot.offers.length >= config.minOffers);

    for (const hub of snapshot.hubs) {
      assert.equal(typeof hub.name, "string");
      assert.ok(Number.isFinite(hub.lat) && Number.isFinite(hub.lon));
      assert.ok(hub.lat >= 46 && hub.lat <= 56, `hub latitude out of range: ${hub.name}`);
      assert.ok(hub.lon >= 5 && hub.lon <= 18, `hub longitude out of range: ${hub.name}`);
    }

    for (const offer of snapshot.offers) {
      assert.equal(typeof offer.id, "string");
      assert.ok(offer.id.length > 0);
      assert.equal(typeof offer.publisherName, "string");
      assert.ok(offer.publisherName.length > 0);
      assert.ok(Number.isFinite(offer.price) && offer.price > 0.05, `invalid price for ${offer.id}`);
      assert.match(offer.formattedPrice, /^\d+,\d{2} €$/);
      assert.ok(["sparkling", "medium", "still", "unknown"].includes(offer.waterType), `invalid type for ${offer.id}`);
      assert.ok(!offer.chain || !WHOLESALE_CHAINS.has(offer.chain), `wholesale chain leaked: ${offer.chain}`);
      assert.ok(Array.isArray(offer.hubs) && offer.hubs.length > 0, `missing hubs for ${offer.id}`);
      for (const hubIndex of offer.hubs) {
        assert.ok(Number.isInteger(hubIndex) && hubIndex >= 0 && hubIndex < snapshot.hubs.length);
      }
      if (offer.pricePerLiter != null) {
        assert.ok(Number.isFinite(offer.pricePerLiter) && offer.pricePerLiter > 0.02 && offer.pricePerLiter < 100);
      } else {
        assert.match(offer.unitDetails ?? "", /Literpreis n\. a\./);
      }
      if (offer.validUntil) {
        assert.ok(!Number.isNaN(Date.parse(offer.validUntil)));
      }
      const name = `${offer.brand ?? ""} ${offer.title ?? ""}`.toLowerCase();
      for (const word of FORBIDDEN_NAME_WORDS) {
        assert.ok(!name.includes(word), `forbidden word "${word}" in ${config.country} offer: ${name}`);
      }
    }
  });
}
