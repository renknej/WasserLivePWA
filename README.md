# WasserpreisLive – Progressive Web App (PWA)

Das **günstigste Mineralwasser** oder die **Lieblingsmarke** in österreichischen und deutschen Supermärkten – mit der nächsten Filiale und direkter Route in deiner Nähe.

Reine clientseitige Web-App ohne Build-Schritt und ohne npm-Abhängigkeiten. Läuft auf jedem statischen HTTPS-Webspace und ist als App installierbar.

**Live auf GitHub Pages:** **https://renknej.github.io/WasserLivePWA/**

| Hochformat (390 × 844) | Querformat / Desktop (1280 × 720) |
| --- | --- |
| ![Hochformat](docs/screenshots/portrait.png) | ![Querformat](docs/screenshots/wide.png) |

Weitere Screenshots: [Querformat Smartphone](docs/screenshots/landscape-phone.png),
[Marken-Dialog](docs/screenshots/brand-dialog.png),
[Standort-Dialog](docs/screenshots/location-dialog.png),
[Offline-Modus](docs/screenshots/offline.png),
[Leere Wasserart](docs/screenshots/empty-still.png),
[Kleines Smartphone 320 × 568](docs/screenshots/narrow-320.png).

## Funktionen

- **Wasserarten-Filter:** `Alle`, `Prickelnd`, `Medium`, `Still` – sofortiges Umschalten ohne Neuladen. `Alle` ist Standard, damit wirklich das günstigste Mineralwasser oben steht. Sorten wie „Versch. Sorten“ oder „Still od. Prickelnd“ werden keiner einzelnen Art zugerechnet und erscheinen nur unter `Alle`.
- **Standard-Sortierung €/Liter:** Bei Wasser entscheidet der Literpreis, nicht der Flaschenpreis. Über `Preis` lässt sich zusätzlich nach dem tatsächlichen Gebinde-/Kastenpreis sortieren. Fehlt eine belastbare Volumenangabe, wird kein Literpreis geschätzt: Das Angebot zeigt „Literpreis n. a.“ und wird in der €/Liter-Sortierung hinten einsortiert.
- **Lieblingsmarke:** Kuratierte Vorschläge für Österreich (z. B. Vöslauer, Römerquelle, Waldquelle, Gasteiner, Juvina) und Deutschland (z. B. Gerolsteiner, Volvic, Saxonia, Brandenburger Quell, Rheinfels) plus Vorschläge aus den aktuellen Angeboten und freie Suche. Die Marke wird zuerst gesucht und als Hero angezeigt; günstigere Alternativen bleiben mit Badge **„Günstiger“** sichtbar. Einstellung in `wasserpreislive.favoriteBrand.v1`.
- **Live-Angebote Österreich:** `marktguru.at` (Suchbegriffe u. a. Mineralwasser, Wasser, Sprudel, Prickelnd, Still, Quelle) plus regionaler Fallback-Snapshot `data/at-offers.json` mit neun Hubs (Landeshauptstädte).
- **Live-Angebote Deutschland:** `kaufDA / MeinProspekt` (Bonial) über den lokalen Proxy in `serve.mjs` bzw. den regionalen Snapshot `data/de-offers.json` mit 16 Hubs, parallel kombiniert mit `marktguru.de`. Beide Quellen werden zusammengeführt und nach Händler, Produkt und Preis dedupliziert.
- **Nur echtes Mineralwasser:** Flavoured Water, Near-Water, Erfrischungsgetränke, Kokos-/Rosen-/Mizellenwasser, Tafel-/Soda-/Heilwasser, Wasserkocher, Wassermelonen, Möbelstücke mit Wassermarken-Namen und Großhandelsware (METRO, Transgourmet, Handelshof) werden herausgefiltert. Aromatisierte Sorten wie „Lemon“, „Touch“, „Emotion“, „Balance“ oder „Sport“ werden nicht als Mineralwasser gewertet.
- **Pfand transparent:** Explizite Hinweise wie „zzgl. Pfand“, „+ 0,25 Pfand“ werden als `zzgl. Pfand` angezeigt und nicht still in den Vergleichspreis eingerechnet.
- **Echte Filialen in der Nähe:** Standortbestimmung per Geolocation, Reverse-Geocoding über OpenStreetMap Nominatim und Filialsuche über Overpass (mit Nominatim-Fallback). Gesucht wird nach Supermärkten, Getränkemärkten, Convenience-Shops und Drogerien. Standard-Fallback ist Wien; zusätzlich gibt es Test-Standorte in Österreich (Wien, Graz, Linz, Salzburg, Innsbruck) und Deutschland (München, Berlin, Hamburg, Köln, Frankfurt, Passau).
- **1-Tap-Navigation:** Tippen auf Kopfzeile oder Angebotskarte öffnet auf dem iPhone Apple Karten, auf Android/Desktop Google Maps mit Route zur nächsten Filiale. Ohne gefundene Filiale wird eine Standortsuche für Kette und Ort geöffnet.
- **Animierter Wasser-Hintergrund:** Canvas mit tiefblauem Wasserverlauf, Lichtstrahlen, Wasseroberflächen-Schimmer und aufsteigenden CO₂-Blasen. Pausiert bei inaktivem Tab und respektiert `prefers-reduced-motion`.
- **Installierbar & offline:** Web-Manifest (`standalone`, Icons 192/512, maskable Icon, Apple-Touch-Icon, Favicon), Service Worker mit Offline-Shell und Snapshot-Cache, `localStorage`-Cache für zuletzt geladene Angebote.
- **Barrierefreiheit:** `aria-pressed` für Filter und Sortierung, `aria-live`-Statusmeldungen, sichtbare Fokusringe, reduzierte Bewegung, kontrastreiche weiße Karten und dunkle Bedienelemente auf dem blauen Hintergrund.

## App-Icon

Das Icon basiert auf der vom Auftraggeber gelieferten Wasservorlage (`icons/icon-source.jpg`: Wasserflasche mit Gold-Prozentzeichen unter Wasser). Die schwarzen Ränder und abgerundeten Ecken der Vorlage wurden für die App-Icons entfernt bzw. durch einen passenden weichgezeichneten Wasserhintergrund ersetzt.

Erzeugte Dateien:

- `icons/icon-1024.png` – Master
- `icons/icon-512-v1.png`, `icons/icon-192-v1.png` – PWA-Icons (`purpose: any`)
- `icons/icon-maskable-512-v1.png` – maskierbares Icon mit zentraler Kachel und Sicherheitsrand
- `icons/apple-touch-icon-v1.png` (180 px), `icons/favicon-32-v1.png` (32 px)

## Schnellstart

Voraussetzungen: Node.js ≥ 18 (entwickelt und getestet mit Node 26) oder ein beliebiger statischer Webserver.

```bash
cd WasserLivePWA
npm start                # entspricht: node serve.mjs
# → http://127.0.0.1:5173
npm test                 # Unit- und Snapshot-Tests (node --test)
npm run update:offers    # AT- und DE-Snapshots aktualisieren
```

`serve.mjs` ist ein abhängigkeitsfreier Entwicklungsserver mit zwei Aufgaben:

1. Ausliefern der statischen Dateien (inkl. korrekter MIME-Typen, u. a. `application/manifest+json` für `.webmanifest`), `Cache-Control: no-cache`.
2. Same-Origin-Proxys:
   - `GET /api/stores?lat=…&lon=…&radius=…` für Overpass (paralleler Spiegel-Wettlauf, 4,5 s Timeout, kurzes Ausfall-Caching).
   - `GET /api/kaufda?q=…&lat=…&lon=…` für kaufDA/MeinProspekt mit Failover.

Konfiguration über Umgebungsvariablen: `PORT` (Standard `5173`), `HOST` (Standard `127.0.0.1`; z. B. `HOST=0.0.0.0` für Zugriff vom Smartphone im WLAN).

Für reines Ansehen genügt auch ein Static-Host:

```bash
python3 -m http.server 5173
```

Dann fehlen `/api/stores` und `/api/kaufda`; die App nutzt automatisch Overpass-Direktspiegel bzw. den Nominatim-Fallback und den deutschen kaufDA-Snapshot.

## Deployment auf GitHub Pages

Alle Pfade im Projekt sind relativ (`./`), `start_url` und `scope` im Manifest sind `./`. Die App kann daher im Wurzelverzeichnis oder in einem Unterpfad eines statischen HTTPS-Hostings liegen.

- Repository: **`renknej/WasserLivePWA`**, Branch `main`
- Seiten-URL: **https://renknej.github.io/WasserLivePWA/**
- GitHub Pages ist auf **Source: GitHub Actions** eingerichtet.

Workflows:

- `.github/workflows/deploy-pages.yml`: führt bei jedem Push auf `main` (und manuell) zuerst `npm test` aus, baut ein schlankes `_site`-Verzeichnis (nur App-Dateien) und deployt es mit den offiziellen Pages-Actions (`configure-pages`, `upload-pages-artifact`, `deploy-pages`).
- `.github/workflows/update-offers.yml`: läuft täglich um 06:15 und 18:15 UTC sowie manuell. Holt neue AT-/DE-Snapshots, testet, committet geänderte `data/*.json` und deployt anschließend **im selben Workflow**. Das ist wichtig, weil ein Push mit `GITHUB_TOKEN` keinen neuen, push-basierten Workflow auslöst.

Auf GitHub Pages fehlen die lokalen `/api/*`-Proxys. Die App versucht Overpass-Spiegel direkt und fällt auf Nominatim zurück; für kaufDA wird automatisch der Snapshot `data/de-offers.json` verwendet.

## Datenquellen und Verhalten

### Angebote

| Land | Quelle | Verhalten |
| --- | --- | --- |
| **AT** | `api.marktguru.at` (öffentliche Web-API) + `data/at-offers.json` | Live-Angebote werden mit dem regionalen Snapshot zusammengeführt; Live-Daten haben Vorrang. Der Snapshot wird auch genutzt, wenn die Live-API nichts liefert. |
| **DE** | `kaufda.de/api/search` / `meinprospekt.de/api/search` + `api.marktguru.de` + `data/de-offers.json` | Lokal mit Proxy: kaufDA live + marktguru.de live. Auf statischem Hosting: kaufDA-Snapshot + marktguru.de live. Zusammenführung und Deduplizierung nach Händler + Produktname + Preis; fehlende Felder werden angereichert. |

- **Snapshots:** `npm run update:offers` fragt für jeden Hub die Suchbegriffe ab, entfernt abgelaufene und Großhandels-Angebote, dedupliziert, ordnet Hubs zu und schreibt kompakte JSON-Dateien. Jeder Lauf bricht ab, wenn zu wenige Angebote gefunden wurden (AT < 5, DE < 10); ein bestehender Snapshot wird dann nicht überschrieben.
- **Hub-Auswahl:** Die App wählt alle Hubs im Umkreis von 180 km; liegt keiner darin, den nächstgelegenen Hub.
- **Ablauf:** Angebote mit `validUntil` in der Vergangenheit werden clientseitig entfernt. Künftige Angebote erhalten den Zusatz „ab DD.MM.“.
- **Preise:** `pricePerLiter` wird aus `referencePrice` (marktguru.at), `priceByBaseUnit` (kaufDA) oder aus eindeutigen Gebindeangaben berechnet. Bei kaufDA-Formaten wie `(0.42 / 0.39 / l)` wird der tatsächliche Angebotspreis vor `/ l` verwendet. `mainPrice` wird auf Cent gerundet.
- **Gebinde:** Erkannt werden u. a. `6 x 1,5 l`, `12 x 1 l`, `0,75-l-Flasche`, `24-Fl-Tray 0,5-l` sowie die kaufDA-Schreibweise `1,5-I-PET-Fl.`. Zusätzlich werden `volume` und `quantity` aus marktguru genutzt.

### Wasser-Filter

- Positiv: `Mineralwasser`/`Mineral Water`, `Sprudel`, `Sprudelwasser`; bekannte Wassermarken mit Wasser-Kategorie (z. B. „Vöslauer Prickelnd“, „Gerolsteiner Classic“, „Vitrex Naturelle“).
- Negativ: Aroma-/Geschmacksangaben, Frucht-/Zitrus-/Kräuterzusätze, Kokos-, Rosen-, Mizellen-, Tafel-, Soda- und Heilwasser, Near-Water, Erfrischungsgetränke, Wasserkocher, Wasserfilter, Wassermelonen, Möbelstücke, Reinigungsmittel, Großhandel.
- Wasserart: `prickelnd` (u. a. prickelnd, sparkling, classic, spritzig, mit Kohlensäure), `medium` (medium, mild, leise), `still` (still, naturell, naturelle, sanft, ohne Kohlensäure). Mehrere Signale oder „versch. Sorten“ ergeben `unknown`.

### Filialsuche und Matching

1. Geolocation → falls außerhalb AT/DE oder abgelehnt: Wien (48.2082 / 16.3738).
2. Reverse-Geocoding über Nominatim (`accept-language=de`).
3. Overpass (`shop=supermarket|beverages|convenience|chemist|drugstore`, 6 km) mit bekanntem Ketten-Mapping (BILLA, SPAR-Varianten, HOFER, Lidl, PENNY, ADEG, Unimarkt, Denns, DM, Müller, Maximarkt, MPREIS, T&G sowie deutsche Ketten wie ALDI, EDEKA, REWE, Kaufland, Netto, NORMA, Globus, Getränkemärkte u. v. m.).
4. Ohne Proxy (GitHub Pages) werden Overpass-Spiegel direkt versucht; falls das scheitert, sucht Nominatim im Radius 6 km, danach 15 km, inklusive gezielter Ketten-Suchen (max. 1 Anfrage/Sekunde).
5. Jedes Angebot wird der nächstgelegenen Filiale derselben Kette zugeordnet; ohne passende Filiale erscheint ein Fallback („Filialangebot – KETTE nicht in Ihrer Nähe (Ort)“).

## PWA / Offline-Verhalten

- **`manifest.webmanifest`**: Name/Kurzname „WasserpreisLive“, `lang: de-AT`, `display: standalone`, `start_url`/`scope` `./`, Theme/Background `#052f55`.
- **`sw.js`** (`wasserpreislive-v1`): precacht App-Shell, Icons und beide Snapshots; same-origin GETs network-first mit Cache-Update, Navigationen offline mit gecachtem `index.html`; `/api/*` wird nie gecacht.
- **`localStorage`**: `wasserpreislive.cache.v1` (letzte Angebote + Standort), `wasserpreislive.favoriteBrand.v1`, `wasserpreislive.waterType.v1`, `wasserpreislive.sortMode.v1`.
- **Offline-Start:** Bei `navigator.onLine === false` wird sofort der Cache mit Hinweis „Offline – zuletzt geladene Angebote von HH:MM“ angezeigt. Nach Wiederverbindung aktualisiert die App automatisch bzw. über den Aktualisieren-Button.

## Tests und Verifikation

```bash
npm test
```

**54 Tests (alle grün):**

- `tests/water-service.test.mjs` (28 Tests): Literpreis- und Gebindeparser, Pfanderkennung, Kettenklassifizierung, Wasser-Filter inkl. Fallen wie „Beistelltisch Hella“, „Kokosnusswasser“ oder „Vöslauer Flavour“, Wasserart-Klassifizierung, marktguru- und kaufDA-Parsing, Marken-Matching, Sortierung (€/Liter, Preis, Favorit, Gleichstände), Filial-Matching, Snapshot-Auswahl, Deduplizierung, Suchbegriffe, Credential-Refresh, AT- und DE-Liveabruf mit Static-Hosting-Fallback.
- `tests/location-service.test.mjs` (24 Tests): Haversine, Ländererkennung, Overpass-/Nominatim-Parsing inkl. Drogerien, Standortauflösung und Test-Presets, Proxy-/Spiegel-Verhalten, Navigations-URLs für iOS/Android.
- `tests/snapshots.test.mjs` (2 Tests): Schema, Hubs, Preise, Wasserarten, keine Großhandels- oder Fehltreffer in den echten Snapshot-Dateien.

**Browserprüfung (Chrome headless via Playwright-core, 29/29 Prüfungen grün, 31.12.2026):**

Ergebnisse und Screenshots liegen unter `docs/verify-report.json` (lokaler `serve.mjs`) und `docs/verify-report-live.json` (Produktionslauf gegen GitHub Pages). Beide Durchläufe: **29/29 Prüfungen grün**.

Geprüfte Szenarien:

- Start in Wien mit echten Live-Angeboten: Top-Deal „Waldquelle Mineralwasser, 0,37 €“ (0,25 €/l) bei einer echten nahen SPAR-Filiale („Wollzeile 39, 1010 Wien“, 375 m).
- Standard-Sortierung €/Liter, Umschalten auf Preis, Wasserart-Filter Prickelnd/Still, ehrlicher Leerzustand für Still in Wien mit Rückkehr zu Alle.
- Lieblingsmarke Vöslauer: Hero-Promotion, Badge „Günstiger“ an günstigeren Alternativen, Persistenz nach Neuladen, Entfernen über „Alle Marken“.
- Standortwechsel München: deutsche Angebote mit Filiale (z. B. Vitrex Naturelle bei Netto), Medium-Filter, Rückkehr zum automatischen Standort.
- Layouts 390 × 844, 1280 × 720, 844 × 390 und 320 × 568 ohne horizontale Überläufe; im Querformat scrollen die Angebotskarten in der rechten Spalte.
- Manifest, Icons, Service Worker (`wasserpreislive-v1`), Offline-Neuladen mit gecachten Angeboten und Zeitstempel-Hinweis.
- Keine unbehandelten Seitenfehler.
- **Produktionslauf auf GitHub Pages:** identische 29/29 Prüfungen; in München greift dort automatisch der kaufDA-Snapshot (ohne lokalen `/api/kaufda`-Proxy), während marktguru.de live bleibt.

## Projektstruktur

```text
WasserLivePWA/
├── index.html                     App-Shell
├── manifest.webmanifest           Web-App-Manifest
├── sw.js                          Service Worker (Offline-Shell + Snapshots)
├── serve.mjs                      Statischer Server + /api/stores- und /api/kaufda-Proxy
├── package.json                   Scripts start/test/update:offers
├── css/styles.css                 Wasser-Theme, Kompakt-/Wide-Breakpoints, Safe Areas
├── js/
│   ├── app.js                     Zustand, Filter, Favorit, Rendering, Events, SW-Registrierung
│   ├── water-service.js           Angebote, Filter, Gebinde/Preis, Marken, Sortierung, Matching
│   ├── location-service.js        GPS, Nominatim, Overpass, Ketten, Navigation
│   └── background.js              Animierter Wasser-/CO₂-Blasen-Canvas
├── data/
│   ├── at-offers.json             Regionaler Fallback-Snapshot Österreich (9 Hubs)
│   └── de-offers.json             Regionaler Fallback-Snapshot Deutschland (16 Hubs)
├── scripts/update-offers.mjs      Snapshot-Updater für AT und DE
├── icons/                         App-Icons + Quellvorlage icon-source.jpg
├── tests/                         Node-Tests
├── docs/                          Screenshots + verify-report.json, verify-report-live.json
└── .github/workflows/             deploy-pages.yml, update-offers.yml
```

## Hinweise und Grenzen

- **marktguru-API:** inoffizielle Nutzung des öffentlichen Web-Endpunkts; Änderungen an API oder Zugangsdaten können die Live-Suche beeinträchtigen. Snapshots und `localStorage` federn das ab.
- **kaufDA / MeinProspekt:** ebenfalls inoffizielle öffentliche Web-Endpunkte; auf GitHub Pages wird der Snapshot verwendet, lokal mit `serve.mjs` der Live-Proxy.
- **Keine Bestandsgarantie:** Die App zeigt Prospekt-/Aktionsangebote und die nächstgelegene Filiale der Kette. Ob ein Artikel in einer konkreten Filiale vorrätig ist, wird nicht geprüft.
- **Fehlende Literpreise:** Manche kaufDA-Angebote enthalten weder Volumen noch Literpreis. Sie werden nicht geschätzt, sondern mit „Literpreis n. a.“ geführt.
- **Gemischt Sorten:** „Versch. Sorten“ oder „Still od. Prickelnd“ erscheinen nur unter „Alle“, nicht unter einer einzelnen Wasserart. In Wien kann „Still“ daher aktuell leer sein.
- **Pfand:** Wird nur angezeigt, wenn der Hinweis im Angebotstext steht. Bei kaufDA fehlen solche Angaben teilweise.
- **Ausbau:** Frankreich und Italien sind nicht Teil dieser Version; die Architektur (Hubs, Snapshots, Länder-Normalisierung) ist dafür vorbereitet.
- **Datenschutz:** Kein Backend, kein Tracking, keine Konten. Der Standort wird nur lokal verarbeitet und an Nominatim/Overpass bzw. Google/Apple Karten übergeben.

## Verwandte Projekte

- [`renknej/BierpreisLivePWA`](https://github.com/renknej/BierpreisLivePWA) – Bier-Angebote in AT und DE (Vorbild für Aufbau, Filiallogik und kaufDA-Proxy).
- [`renknej/WeinpreisLivePWA`](https://github.com/renknej/WeinpreisLivePWA) – Wein-Angebote in AT, DE, FR und IT (Vorbild für Snapshots und Mehr-Länder-Struktur).
- `BierpreisLive` – native iOS-App.
