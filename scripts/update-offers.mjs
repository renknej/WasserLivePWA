#!/usr/bin/env node
/**
 * Fetches current mineral water offers for Austria (marktguru.at) and Germany
 * (kaufDA / MeinProspekt + marktguru.de) across regional hubs and writes
 * compact snapshots to `data/at-offers.json` and `data/de-offers.json`.
 *
 * Usage:
 *   node scripts/update-offers.mjs            # both countries
 *   node scripts/update-offers.mjs AT         # only Austria
 *   node scripts/update-offers.mjs DE         # only Germany
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  AUSTRIAN_OFFER_HUBS,
  GERMAN_OFFER_HUBS,
  WHOLESALE_CHAINS,
  fetchLiveOffers,
  normalizeBrandQuery,
  offerDisplayName
} from "../js/water-service.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const HUB_CONCURRENCY = 2;

const COUNTRY_CONFIG = {
  AT: {
    hubs: AUSTRIAN_OFFER_HUBS,
    output: resolve(ROOT, "data/at-offers.json"),
    minOffers: 5
  },
  DE: {
    hubs: GERMAN_OFFER_HUBS,
    output: resolve(ROOT, "data/de-offers.json"),
    minOffers: 10
  }
};

async function runPool(tasks, concurrency) {
  const results = new Array(tasks.length);
  let cursor = 0;
  async function worker() {
    while (cursor < tasks.length) {
      const index = cursor++;
      results[index] = await tasks[index]();
    }
  }
  const workerCount = Math.max(1, Math.min(concurrency, tasks.length));
  await Promise.all(Array.from({ length: workerCount }, worker));
  return results;
}

function offerKey(offer) {
  const retailerKey = offer.chain ?? String(offer.publisherName ?? "").toLowerCase().trim();
  const nameKey = normalizeBrandQuery(offerDisplayName(offer)).replace(/[’‘`']/g, "");
  return [retailerKey, nameKey, Number(offer.price).toFixed(2)].join("|");
}

function enrichOffer(existing, offer) {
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

async function updateCountry(country) {
  const config = COUNTRY_CONFIG[country];
  if (!config) throw new Error(`Unbekanntes Land: ${country}`);
  const startedAt = Date.now();

  const tasks = config.hubs.map((hub, hubIndex) => async () => {
    try {
      const offers = await fetchLiveOffers({
        country,
        city: hub.name,
        postalCode: hub.postalCode,
        latitude: hub.lat,
        longitude: hub.lon
      });
      console.log(`  ${country} · ${hub.name}: ${offers.length} Angebote`);
      return { hubIndex, offers };
    } catch (error) {
      console.warn(
        `  ${country} · ${hub.name}: Abruf fehlgeschlagen (${error instanceof Error ? error.message : String(error)})`
      );
      return { hubIndex, offers: [] };
    }
  });

  const batches = await runPool(tasks, HUB_CONCURRENCY);
  const now = Date.now();
  const byKey = new Map();
  const offers = [];

  for (const { hubIndex, offers: hubOffers } of batches) {
    for (const offer of hubOffers) {
      if (!offer || typeof offer !== "object") continue;
      if (offer.chain && WHOLESALE_CHAINS.has(offer.chain)) continue;
      if (offer.validUntil) {
        const ms = Date.parse(offer.validUntil);
        if (!Number.isNaN(ms) && ms < now) continue;
      }
      const key = offerKey(offer);
      const existing = byKey.get(key);
      if (!existing) {
        const entry = { ...offer, hubs: [hubIndex] };
        byKey.set(key, entry);
        offers.push(entry);
      } else {
        if (!existing.hubs.includes(hubIndex)) existing.hubs.push(hubIndex);
        enrichOffer(existing, offer);
      }
    }
  }

  for (const entry of offers) entry.hubs.sort((a, b) => a - b);
  offers.sort(
    (a, b) =>
      (a.pricePerLiter ?? Number.POSITIVE_INFINITY) - (b.pricePerLiter ?? Number.POSITIVE_INFINITY) ||
      a.price - b.price ||
      String(a.id).localeCompare(String(b.id))
  );

  if (offers.length < config.minOffers) {
    throw new Error(
      `Zu wenige ${country}-Angebote gefunden (${offers.length}, benötigt ${config.minOffers}); bestehender Snapshot bleibt unverändert.`
    );
  }

  const payload = {
    version: 1,
    country,
    generatedAt: new Date().toISOString(),
    hubs: config.hubs.map(({ name, lat, lon }) => ({ name, lat, lon })),
    offers
  };
  const json = `${JSON.stringify(payload)}\n`;
  await mkdir(dirname(config.output), { recursive: true });
  await writeFile(config.output, json, "utf8");

  const chains = new Set(offers.map((entry) => entry.chain || entry.publisherName));
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `data/${country.toLowerCase()}-offers.json aktualisiert: ${offers.length} Angebote, ${chains.size} Händler, ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB (${seconds}s)`
  );
}

async function main() {
  const args = process.argv.slice(2);
  const requested = args
    .flatMap((arg) => arg.replace(/^--country=/, "").split(","))
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  const countries = requested.length > 0 ? requested : ["AT", "DE"];
  for (const country of countries) {
    if (!COUNTRY_CONFIG[country]) {
      console.error(`Unbekanntes Land „${country}“ – erlaubt: AT, DE.`);
      process.exitCode = 1;
      continue;
    }
    try {
      await updateCountry(country);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exitCode = 1;
});
