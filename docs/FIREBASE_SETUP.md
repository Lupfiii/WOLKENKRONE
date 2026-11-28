# Firebase einrichten (Projekt `nexus-8bddd`)

Stand der Prüfung am 27.11.2026 (dritte Prüfung, nur lesend): **Authentication** eingerichtet (Anonym ✅, E-Mail/Passwort ✅), **Realtime Database** in europe-west1 angelegt ✅, **Sicherheitsregeln veröffentlicht** ✅, allerdings eine ältere Fassung ohne den Knoten `/ping` – bitte die aktuelle `database.rules.json` erneut veröffentlichen (Abschnitt 3). `lupfiii.github.io` fehlt in den autorisierten Domains (empfohlen, nicht blockierend). Solange etwas fehlt, zeigt die veröffentlichte Seite eine passende Einrichtungsanleitung; lokal läuft die Show jederzeit mit den Emulatoren (README, „Lokal ohne Cloud“).

Alle Schritte erfolgen in der [Firebase-Konsole](https://console.firebase.google.com/project/nexus-8bddd). Es entstehen **keine Kosten**: Der kostenlose Spark-Tarif genügt (Realtime Database: 100 gleichzeitige Verbindungen, 1 GB Speicher, 10 GB/Monat Download). Cloud Functions werden nicht benötigt.

## 1. Authentication aktivieren

1. **Build → Authentication → Get started.**
2. Reiter **Sign-in method**:
   - **Anonymous** aktivieren (Spieler und TV).
   - **Email/Password** aktivieren (Spielleitung).
3. Reiter **Settings → Authorized domains**: `lupfiii.github.io` hinzufügen (empfohlen; nötig für spätere OAuth-Anbieter).

## 2. Realtime Database anlegen

1. **Build → Realtime Database → Create Database.**
2. Standort **Belgium (europe-west1)** wählen (kurze Wege, EU-Datenstandort). Die App findet die Datenbank beim Start
   automatisch in jeder Firebase-Region (europe-west1, us-central1, asia-southeast1) und zeigt eine Einrichtungsanleitung,
   solange noch keine Datenbank existiert. Eine fest vorgegebene URL ist nur für eigene, nicht standardmäßige Instanzen nötig:
   GitHub-Repository-Variable `VITE_FIREBASE_DATABASE_URL` (Settings → Secrets and variables → Actions → Variables), danach neu bauen.
3. **Start in locked mode** wählen.

## 3. Sicherheitsregeln veröffentlichen

Die Regeln liegen in `database.rules.json` (erzeugt aus `tools/rules/build-rules.mjs`, getestet in `tests/rules`).

**Variante A – Konsole:** Realtime Database → **Rules** → Inhalt von `database.rules.json` vollständig einfügen → **Publish**.

**Variante B – Firebase CLI** (lokal, einmalige Anmeldung):

```bash
npx firebase login
```

```bash
npx firebase deploy --only database --project nexus-8bddd
```

**Variante C – automatisch per GitHub Actions:** Ein Service-Account-Schlüssel (Projekteinstellungen → Dienstkonten → Neuen privaten Schlüssel generieren) als Repository-**Secret** `FIREBASE_SERVICE_ACCOUNT` (gesamter JSON-Inhalt) hinterlegen. Der Workflow veröffentlicht die Regeln dann bei jedem Push auf `main`. Der Schlüssel gehört **niemals** ins Repository.

## 4. Spielleitung freischalten

Ein Konto allein verleiht keine Regierechte. Die Freischaltung ist nur in der Konsole möglich (Regel `admins` ist für Clients schreibgeschützt):

1. `https://lupfiii.github.io/WOLKENKRONE/admin/` öffnen → **Neues Konto anlegen** (E-Mail + Passwort).
2. Die Regie zeigt „Noch keine Regierechte“ und die **UID** (Button „UID kopieren“).
3. Konsole → Realtime Database → **Data** → am Wurzelknoten **+** → Schlüssel `admins` → darunter Schlüssel `<UID>` mit Wert `true` (Typ boolean).
4. Regie neu laden – die Raumübersicht erscheint.

Weitere Spielleitungen werden genauso ergänzt; Entfernen = Eintrag löschen.

## 5. Funktionsprüfung

1. Regie: Show anlegen (z. B. „WOLKENKRONE · Kurzshow“).
2. „TV öffnen“ → auf dem TV **Show starten**.
3. Smartphone: QR-Code scannen, Namen und Team wählen, „Ich bin bereit“.
4. In der Regie zeigt „Geräte“ TV und Smartphone als verbunden.

## Fehlerbilder

| Meldung | Ursache | Lösung |
|---|---|---|
| „Firebase Authentication ist im Projekt noch nicht aktiviert“ | Schritt 1 fehlt | Authentication → Get started |
| „Anonyme Anmeldung ist deaktiviert“ | Anbieter „Anonymous“ aus | Schritt 1 |
| „Diese Anmeldeart ist deaktiviert“ beim Regie-Login | Anbieter „Email/Password“ aus | Schritt 1 |
| „Firebase noch nicht eingerichtet“ | Realtime Database existiert noch nicht | Schritt 2 (Datenbank erstellen), danach Seite neu laden |
| Regie: „Keine Verbindung zur Datenbank“ / Ladeanzeige bleibt stehen | Regeln nicht veröffentlicht oder nicht standardmäßige Instanz | Schritt 3, ggf. `VITE_FIREBASE_DATABASE_URL` |
| „Noch keine Regierechte“ | UID nicht in `/admins` | Schritt 4 |
| „Aktion abgelehnt: Die Sicherheitsregeln …“ | Aktion passt nicht zur Phase/Rolle (gewollt) oder veraltete Regeln | Regeln erneut veröffentlichen |

## Datenschutz

Gespeichert werden nur selbst gewählte Spielernamen, Teamzuordnung, Antworten und der Spielstand je Raum. Keine Analytics, kein Tracking (das in der Web-Konfiguration enthaltene `measurementId` wird nicht genutzt). Räume löscht die Spielleitung über „Raum schließen“ bzw. in der Raumübersicht.
