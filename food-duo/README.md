# FOOD DUO 🍝🤝

Euer gemeinsames, privates Food-Tagebuch als installierbare iPhone-App (PWA): virale Food-Trends ausprobieren, mit Fotos und Rezept festhalten, **blind bewerten**, enthüllen, vergleichen – mit Rankings, Bucketlist, Roulette, Einkaufsliste, Erfolgen und einem persönlichen „Food Wrapped“.

> Eigenständiges Projekt im Ordner `food-duo/`. Das WOLKENKRONE-Projekt im selben Repository wird nicht verändert.

---

## Inhalt
1. [Funktionsübersicht](#1-funktionsübersicht)
2. [Technik & Architektur](#2-technik--architektur)
3. [Lokale Entwicklung](#3-lokale-entwicklung)
4. [Firebase einrichten (einmalig)](#4-firebase-einrichten-einmalig)
5. [Deployment](#5-deployment)
6. [Installation auf beiden iPhones](#6-installation-auf-beiden-iphones)
7. [Tests & Ergebnisse](#7-tests--ergebnisse)
8. [Sicherheit & Datenschutz](#8-sicherheit--datenschutz)
9. [Kosten](#9-kosten)
10. [Offene manuelle Schritte](#10-offene-manuelle-schritte)
11. [Ideen für später](#11-ideen-für-später)
12. [Lizenzen](#12-lizenzen)

---

## 1. Funktionsübersicht

| Bereich | Umgesetzt |
|---|---|
| **Onboarding & Paar-System** | Animierte Startsequenz, Intro-Slides, Konto per E-Mail/Passwort (inkl. „Passwort vergessen“), Profil mit Name, Profilbild (Kamera/Mediathek, automatisch quadratisch zugeschnitten) und Akzentfarbe, Duo erstellen + Namen festlegen, Partner per **Einladungscode** (12 Zeichen, ~59 Bit, 7 Tage gültig, einmalig) oder **Einladungslink** (`#/join/CODE`) |
| **Startseite** | Persönliche Begrüßung, Anzahl getesteter Trends, animierter Ø-Ring, Kosten & Geschmacks-Match, „Euer Champion“, Enthüllungen bereit, offene Bewertungen, zuletzt getestet, geplante Trends, Wochen-/Monats-Challenge, Zufallsvorschlag aus der Bucketlist (neu würfeln), Schnellzugriff „+“ |
| **Einträge** | 4-stufiger Assistent mit Entwurfs-Autosave: mehrere Fotos (Kamera oder Mediathek), Titelbild, Datum, Kategorie, Länderküche, Trend-Herkunft, bis zu 5 Links (Plattform-Erkennung, Tracking-Parameter werden entfernt), Beschreibung, Zutaten mit Mengen (inkl. „Liste einfügen“-Parser), Portionen, Schritte, Zeit, Schwierigkeit, Gesamtkosten → **Kosten pro Portion automatisch**, Erwartung, gemeinsame Erinnerungen, persönliche Notizen, Verbesserungen. Bearbeiten, Duplizieren, Archivieren, Löschen |
| **Bilder** | Clientseitige Kompression (max. 1600 px, JPEG ~0,8, ≤ 560 kB) + Vorschaubild 480 px. Durch Neukodierung werden EXIF-/GPS-Daten entfernt |
| **Duo-Bewertung** | 6 Standardkategorien (Geschmack 35 %, Preis-Leistung 20 %, Sättigung 15 %, Aufwand 10 % – *10 = sehr geringer Aufwand*, Optik 10 %, Wiederholung 10 %), 0–10 in 0,5er-Schritten. Gewichtungen + eigene Kategorien gemeinsam anpassbar (Vorschlag → Bestätigung des Partners) |
| **Blind Rating** | Fremde Bewertung serverseitig verborgen (Firestore Rules), Enthüllung erst wenn beide abgegeben haben, danach sind Punkte eingefroren. Animierte Enthüllung: Tippen → Zahlen zählen hoch, Fortschrittsring, Stufenname, Vergleichsbalken je Kategorie, **größte Übereinstimmung hervorgehoben**, Konfetti ab 8,0 (stärker ab 9,0 / 10), persönliches Fazit beider |
| **Gesamtbewertung** | Je Person gewichteter Durchschnitt → Mittelwert beider → eine Nachkommastelle. Stufen: Food-Fail · Kein zweites Mal · Ganz okay · Richtig lecker · Food-Highlight · Absoluter Favorit · Legendary Food |
| **Bibliothek** | Raster, Liste, Kalender (Fotos im Tag), Timeline; Suche (auch Zutaten), Filter nach Kategorie, Bewertung, Kosten/Portion, Zeit, Favoriten, offene Bewertungen, Archiv; Sortierung nach Datum/Bewertung; persönliche + gemeinsame Werte; Detailseite mit Wisch-Galerie, Rezept mit Portionsrechner |
| **Ranking** | Beste Gerichte, Geschmack, Preis-Leistung, Günstigste, Schnellste, Sättigung, Größte Überraschung (Ergebnis vs. Erwartung), Größte Unterschiede, Favoriten je Partner, Food-Fails – mit animiertem Siegerpodest (abschaltbar) |
| **Bucketlist** | Name, Foto, Rezept- & Social-Link, geschätzte Kosten, Zeit, Zutaten, Priorität, Kategorie, Küche, **Vorfreude je Partner**, Plandatum, Status (Entdeckt → Geplant → Zutaten gekauft → Ausprobiert → Bewertet), **Ein-Klick-Umwandlung** in einen Food-Eintrag. Link-Übernahme: „Link einfügen“ aus der Zwischenablage, Android-Teilen-Menü (Share Target), iOS-Kurzbefehl (siehe §6) |
| **Food Roulette** | Budget, Zeit, Kategorie, Modus (ungetestet / Favoriten / alle), animiertes Glücksrad mit langsamer werdenden Ticks, Haptik, optionalen (synthetisierten) Sounds, Konfetti; Ergebnis direkt planen, kochen oder einkaufen |
| **Einkaufsliste** | Zutaten aus Rezepten übernehmen (Portionen skalierbar), **kompatible Mengen zusammenführen** (g/kg, ml/l, EL, TL, Stück …), abhaken, „schon zu Hause“, eigene Produkte (mit Mengen-Erkennung), Warengruppen, geschätzte Kosten, teilen (iOS-Teilen-Menü), Wischen zum Löschen, Echtzeit-Sync |
| **Erfolge & Challenges** | 12 Erfolge mit eigenen Medaillen-Grafiken (First Bite, Food Explorer, Perfect Match, Budget Masters, Legendary Taste, Around the World, Sweet Tooth, Food Roulette u. a.) + Freischalt-Animation; freiwillige Wochen- und Monats-Challenges ohne Strafen/Streaks (abschaltbar) |
| **Statistik** | Anzahl, Gesamtausgaben, Ø pro Gericht/Portion, Ø Bewertung, Ø Zeit, Lieblingskategorien, häufigste Zutaten, Bewertungsübereinstimmung, monatliche/jährliche Entwicklung (Diagramm), persönliche Tendenzen je Kategorie, Erfolge |
| **Food Wrapped** | Monats- und Jahresrückblick als Story-Karten (Tippen, Halten zum Pausieren), jede Karte als PNG exportierbar |
| **Teilen & Export** | Bewertungskarte im **Instagram-Story-Format 9:16** (Foto, Name, Gesamt- & Einzelbewertung, Kosten, Zeit – einzeln abwählbar, FOOD-DUO-Branding); vollständiger JSON-Export inkl. Fotos + Wiederherstellung (ergänzt nur Fehlendes) |
| **Navigation** | Bottom-Navigation: Home · Entdecken (Bucketlist/Roulette/Einkauf) · **+** · Bibliothek (inkl. Ranking) · Profil (Statistik, Erfolge, Wrapped, Einstellungen); Wischen vom linken Rand = zurück |
| **Update-System** | Versionsnummer + Changelog (`src/core/changelog.ts`); Update-Fenster mit Highlights **einmal pro Benutzer und Version** (gespeichert im Benutzerdokument, gilt geräteübergreifend); alle Versionen in Einstellungen → Neuigkeiten; Service Worker im Prompt-Modus mit „Neue Version verfügbar → Aktualisieren“ und Update-Prüfung beim Zurückkehren in die App |
| **Design** | Eigene Identität: Creme/Beige, Terrakotta, Orange, Oliv; Fraunces + Manrope; Light/Dark/Automatisch; abgerundete Karten, weiche Schatten, Seitenübergänge (View Transitions), animierte Ringe/Balken/Zahlen, iOS-Safe-Areas, haptisches Feedback (wo vom Gerät unterstützt) |
| **Demo-Modus** | Optional, in den Einstellungen; Beispieldaten sind sichtbar als **„Demo“** markiert, zählen nicht für Erfolge und lassen sich mit einem Klick entfernen |
| **Datenlöschung** | Duo verlassen, alle Duo-Daten löschen (mit Namensbestätigung), Konto vollständig löschen (mit Passwort) |

## 2. Technik & Architektur

- **React 19 + TypeScript (strict) + Vite 8**, PWA über `vite-plugin-pwa` (Workbox, Prompt-Updates)
- **Firebase Auth** (E-Mail/Passwort) + **Cloud Firestore** mit Offline-Cache (IndexedDB) → Echtzeit-Sync und Offline-Schreiben mit späterer Synchronisierung
- **Bilder in Firestore** (unveränderliche Dokumente, Base64, Original + Vorschau). Grund: *Cloud Storage for Firebase* erfordert für neue Projekte den kostenpflichtigen Blaze-Tarif – FOOD DUO bleibt so komplett im kostenlosen Spark-Tarif.
- **Zod**-Schemas für alle Daten (Formulare, Netzwerk, Backups); Security Rules prüfen Rechte und Struktur serverseitig.

```
src/
  core/        reine, getestete Logik (keine UI/Firebase): Modell, Bewertung, Einkauf, Statistik,
               Erfolge/Challenges, Roulette/Einladungen/Links, Wrapped, Backup, Changelog
  data/        Firebase-Init, Echtzeit-Store, Schreiboperationen, Bilder, Export/Import/Demo
  ui/          Designsystem (styles.css), Komponenten, Medaillen, Canvas-Karten, Haptik/Sound, Toasts
  screens/     Onboarding, Home, Assistent, Detail, Bewertung/Enthüllung, Bibliothek/Ranking,
               Entdecken/Roulette/Einkauf, Profil/Statistik/Erfolge/Wrapped, Einstellungen
  app/         App-Rahmen, Hash-Router, abgeleitete Daten, PWA-Updates
firestore.rules   Sicherheitsregeln (Blind Rating, Privatsphäre, Validierung)
tests/unit        Vitest (Kernlogik)          tests/rules   Regeltests (Emulator)
tests/e2e         Playwright: 2 Benutzer/2 Geräte gegen Emulatoren
tools/            Emulator-Start, E2E-Runner, Icon-/Splash-Generator
```

**Datenmodell (Firestore):** `users/{uid}` (Zeiger aufs Duo, gesehene Version) · `invites/{code}` · `duos/{duoId}` (Name, Mitglieder, Kategorien/Gewichte, Vorschlag) mit Unterkollektionen `members`, `entries`, `ratings` (`{entryId}_{uid}`), `bucket`, `shopping`, `images`. Erfolge, Rankings und Statistiken werden aus den Daten abgeleitet – kein Client kann Punkte oder Erfolge „setzen“.

## 3. Lokale Entwicklung

Voraussetzungen: Node ≥ 22, Java 21 (nur für die Firebase-Emulatoren), keine globalen Installationen nötig.

```bash
cd food-duo
npm install
npm run dev:emu        # App + Firebase-Emulatoren (Auth, Firestore) – komplett offline, ohne Konto
# → http://localhost:5180  (im WLAN auch vom iPhone über die Rechner-IP erreichbar)
```

Weitere Befehle: `npm run check` (Typen) · `npm test` (Unit) · `npm run test:rules` · `npm run test:e2e` · `npm run test:all` · `npm run build` · `npm run icons` (Icons/Splash neu erzeugen).

## 4. Firebase einrichten (einmalig)

1. <https://console.firebase.google.com> → **Projekt hinzufügen** (Google Analytics nicht nötig). Tarif **Spark (kostenlos)** belassen.
2. **Authentication** → Jetzt starten → Anbieter **E-Mail/Passwort** aktivieren. Unter *Einstellungen → Autorisierte Domains* die spätere App-Domain eintragen (z. B. `<projekt>.web.app` oder `<user>.github.io`).
3. **Firestore Database** → Datenbank erstellen → Produktionsmodus → Standort z. B. `europe-west3 (Frankfurt)`.
4. **Projekteinstellungen → Allgemein → Deine Apps → Web-App (</>)** hinzufügen. Die angezeigten Werte in `food-duo/.env.local` eintragen (Vorlage: `.env.example`):
   ```
   VITE_FIREBASE_API_KEY=…
   VITE_FIREBASE_AUTH_DOMAIN=…
   VITE_FIREBASE_PROJECT_ID=…
   VITE_FIREBASE_APP_ID=…
   VITE_FIREBASE_MESSAGING_SENDER_ID=…
   ```
   (Diese Web-Konfiguration ist kein Geheimnis – Schutz bieten Auth + Rules. Trotzdem nicht committen; `.env.local` ist ignoriert.)
5. Sicherheitsregeln veröffentlichen: `.firebaserc` → `"default": "<projekt-id>"` setzen, dann
   ```bash
   npx firebase login
   npm run deploy:rules
   ```
   (Alternativ den Inhalt von `firestore.rules` in der Konsole unter *Firestore → Regeln* einfügen.)
6. Empfohlen: In der Google-Cloud-Konsole unter *APIs & Dienste → Anmeldedaten* den Browser-API-Schlüssel auf eure Domain beschränken.

## 5. Deployment

**Variante A – Firebase Hosting (empfohlen, gleiches Projekt, kostenlos):**
```bash
npm run deploy:hosting     # baut und veröffentlicht nach https://<projekt>.web.app
```
Automatisch per GitHub Actions: Workflow `.github/workflows/food-duo.yml` testet bei jedem Push und deployt auf `main`, sobald das Secret `FIREBASE_SERVICE_ACCOUNT_FOOD_DUO` (Service-Account-JSON, erzeugbar mit `npx firebase init hosting:github`) sowie die Repository-Variablen `FOOD_DUO_FIREBASE_*` gesetzt sind.

**Variante B – GitHub Pages:** Das Pages-Ziel dieses Repositorys gehört WOLKENKRONE. Für Pages FOOD DUO in ein eigenes Repository verschieben und `deploy/github-pages.yml` als `.github/workflows/pages.yml` verwenden (relative Pfade + Hash-Routing funktionieren in jedem Unterpfad).

**Neue Version veröffentlichen:** `version` in `package.json` erhöhen, oben in `src/core/changelog.ts` einen Eintrag mit gleicher Nummer ergänzen, deployen. Installierte Apps zeigen „Neue Version verfügbar“, nach dem Aktualisieren erscheint einmalig das Update-Fenster.

## 6. Installation auf beiden iPhones

1. App-URL in **Safari** öffnen (nicht in Chrome/Instagram-In-App-Browser).
2. **Teilen-Symbol** (Quadrat mit Pfeil) → **„Zum Home-Bildschirm“** → Hinzufügen.
3. FOOD DUO vom Home-Bildschirm starten → Konto erstellen → Profil → **Neues Duo erstellen** → „Einladungscode erzeugen“ → **Link teilen** (z. B. per iMessage).
4. Auf dem zweiten iPhone den Link in Safari öffnen, ggf. erst zum Home-Bildschirm hinzufügen, dann registrieren → der Code ist vorausgefüllt → beitreten. (Alternativ in der App „Mit Code beitreten“ und den Code eintippen.)
5. Bei Fotoauswahl/Kamera einmal den Zugriff erlauben.

**Rezeptlinks aus TikTok/Instagram übernehmen:** Link im jeweiligen „Teilen“-Menü kopieren → in FOOD DUO *Entdecken → „Link von TikTok, Instagram & Co.“* → Plattform, Link (ohne Tracking) und – falls im Link enthalten – ein Titelvorschlag werden übernommen. Automatisches Auslesen von Videotiteln ist ohne externe Dienste nicht zuverlässig/rechtlich sauber möglich; daher diese manuelle, aber schnelle Variante.
Optional per **iOS-Kurzbefehl** direkt aus dem Teilen-Menü: Kurzbefehl mit „Im Share-Sheet anzeigen (URLs)“ → Aktion „URL öffnen“ mit `https://<eure-app>/?url=[Kurzbefehleingabe]`. (Öffnet Safari; ist die App installiert, dort einmal „Zum Home-Bildschirm“-Version nutzen.) Auf Android erscheint FOOD DUO nach der Installation automatisch im Teilen-Menü.

## 7. Tests & Ergebnisse

Stand 02.12.2026, ausgeführt in einer Linux-Sandbox (Node 22, Chromium 1243 via Playwright 1.63, Firebase-Emulatoren 15.37):

| Prüfung | Ergebnis |
|---|---|
| `npm run check` (TypeScript strict) | ✅ fehlerfrei |
| `npm test` – Unit (Vitest) | ✅ 25 Tests: Gewichtung, Rundung (7,85→7,9), Stufen-Grenzen, Blind-Rating-Zustände, Übereinstimmung, Einheiten-Zusammenführung, Portionsskalierung, Zutaten-Parser, Warengruppen, Statistik, alle Ranking-Kategorien, Erfolge (Demo zählt nicht), Challenges/ISO-Wochen, Wrapped, Einladungscodes, Link-Erkennung, Roulette-Filter, Validierung, Backup/Restore-Plan, Changelog-Logik |
| `npm run test:rules` – Security Rules (Emulator) | ✅ 15 Tests: Fremde/Abgemeldete ohne Zugriff, Urheberschaft, persönliche Felder, **fremde Bewertung vor Abgabe weder per Get noch per Query lesbar**, keine vorzeitige Enthüllung, Punkte nach Enthüllung eingefroren, Wertebereiche, Einladungen (Format, Ablauf, Einmaligkeit, max. 2 Mitglieder), Austritt, Gewichtungs-Zustimmung, Bild-Validierung, Bucket/Einkauf |
| `npm run test:e2e` – Playwright, 2 Benutzer auf 2 emulierten iPhones (13 & SE) | ✅ 16 Szenarien: Registrierung, Einladung per Link, Beitritt, Eintrag mit 2 Fotos (Kompression), Sync, unabhängige Bewertungen, Verbergen (UI + direkter DB-Zugriff → `permission-denied`), Enthüllung bei beiden, **Gesamtbewertung 7,7 = (8,0 + 7,4)/2**, Ranking-Update, Einkaufsliste inkl. Zusammenführen und Abhaken-Sync, Seitenneuladen, **Offline-Änderung → Sync nach Wiederverbindung**, 6 unberechtigte Zugriffe einer dritten Person + eingelöster Code abgelehnt, Demo-Modus, Bucket→Eintrag, Roulette, Wrapped-Export, JSON-Export, **Wiederherstellung**, Manifest + aktiver Service Worker |
| Visuelle Prüfung | ✅ Screenshots 375×667, 393×852, 430×932, 820×1180 (hell) und Dark Mode, automatisch auf horizontalen Überlauf geprüft (`.e2e-artifacts/`, in CI als Artefakt) |
| `npm run build` | ✅ Produktionsbuild + Service Worker (≈ 1,6 MB precache) |

**Nur simuliert / noch auf echten Geräten zu prüfen:**
- Alles lief in **Chromium mit iPhone-Emulation**, nicht in echtem iOS-Safari/WebKit: Home-Bildschirm-Installation, Splash-Bilder, Safe Areas mit Notch/Dynamic Island, Kamera-Aufnahme, HEIC-Fotos aus der Mediathek, Haptik (iOS ≥ 18 über Switch-Trick), Teilen-Menü/„In Fotos sichern“, Zwischenablage-Abfrage.
- **PWA-Update-Ablauf** (neue Version → Hinweis → Aktualisieren → Update-Fenster) ist implementiert und die Logik unit-getestet, aber nicht end-to-end mit zwei Deployments durchgespielt.
- Echter Firebase-Betrieb (nur Emulatoren getestet): Passwort-Reset-Mail, Kontolöschung mit echter Re-Authentifizierung, Kontingente.
- Echte Mobilfunk-Abbrüche (simuliert über `setOffline`).

## 8. Sicherheit & Datenschutz

- Alle Daten liegen unter `duos/{duoId}`; Lesen/Schreiben nur für Mitglieder (serverseitig geprüft). Keine öffentlichen Daten, keine Werbung, keine Analytics, keine externen Dienste außer Firebase.
- **Blind Rating serverseitig:** Lesen fremder Bewertungen nur bei `revealed == true`; `revealed` darf nur gesetzt werden, wenn beide Bewertungsdokumente existieren; danach sind Punkte unveränderlich.
- Persönliche Felder (Notizen, Erwartung, Favorit, Vorfreude) sind nur durch die Person selbst änderbar.
- Einladungscodes: kryptografisch zufällig (Rejection-Sampling), nicht auflistbar, 7 Tage gültig, einmal verwendbar, nur solange das Duo ein Mitglied hat.
- Bild-Uploads: Neukodierung im Browser (entfernt Metadaten/GPS), Rules erzwingen Bild-MIME-Typ, Base64-Zeichensatz und Größenlimit; Bilder sind unveränderlich.
- Eingaben: Zod-Validierung im Client, Typ-/Längen-/Schlüsselprüfungen in den Rules. Links nur `http(s)`.
- Gleichzeitige Änderungen: Felder werden einzeln aktualisiert (keine Komplett-Überschreibung), Einkaufslisten-Zusammenführung per Transaktion, Enthüllung idempotent.
- Keine Geheimnisse im Repository (`.env*` ignoriert).

## 9. Kosten

Firebase **Spark (kostenlos)**: Firestore 1 GiB Speicher, 50 000 Lesezugriffe und 20 000 Schreibzugriffe pro Tag; Auth kostenlos; Hosting 10 GB Speicher / 360 MB pro Tag. Ein Foto belegt ~0,4–0,8 MB → Platz für weit über tausend Fotos. Für zwei Personen bleibt der Betrieb voraussichtlich dauerhaft kostenlos. Es wird **kein** kostenpflichtiger Dienst verwendet.

## 10. Offene manuelle Schritte

1. Firebase-Projekt anlegen und Auth/Firestore aktivieren (§4) – benötigt euren Google-Account.
2. Web-Konfiguration als `.env.local` bzw. Repository-Variablen hinterlegen.
3. Regeln deployen (`npm run deploy:rules`).
4. Hosting wählen und deployen (§5), App-Domain in Firebase Auth autorisieren.
5. Auf beiden iPhones installieren und einmal den kompletten Ablauf durchspielen (§6, „Nur simuliert“ in §7).

## 11. Ideen für später

- Firebase Storage (Blaze) oder eigener Bild-Speicher für Originalauflösung; Bild-Zoom per Pinch
- Push-Benachrichtigungen („Tom hat bewertet – du bist dran“), iOS 16.4+ Web Push
- Gemeinsames Roulette in Echtzeit (beide drehen mit), Abstimmung über Bucketlist-Favoriten
- Nährwerte, Allergene, Tags (vegetarisch/vegan) und passende Filter
- Kalender-Export (ICS) für geplante Trends; Erinnerungen an geplante Termine
- Mehrere Duos/„Food-Gruppen“ mit Freunden; öffentliche Teil-Links einzelner Rezepte
- Sprachnotizen als Erinnerung, Video-Clips
- KI-gestützte Rezeptübernahme aus Links (nur mit eurer Freigabe externer Dienste)

## 12. Lizenzen

- Code: privat (euer Projekt).
- Schriften: **Fraunces** und **Manrope** (SIL Open Font License 1.1) über `@fontsource-variable`, lokal gebündelt.
- Icons: **Lucide** (ISC-Lizenz).
- Logo, App-Icon, Splash-Bilder, Achievement-Medaillen, Konfetti und Soundeffekte (Web Audio, synthetisiert): selbst erstellt für FOOD DUO. Emojis werden von der Systemschrift des Geräts dargestellt.
