# Shop-Tracker

Persönlicher Verkaufs-Coach für den Mobilfunk-Shop: Tagesziel, Soll-Stand, Hochrechnung und Provision auf einen Blick.
PWA (offline-fähig, iPhone-Homescreen), Vite + React + TypeScript.

**Datenschutz by Design:** Alle Zahlen liegen nur in IndexedDB auf dem Gerät. Kein Konto, kein Server, kein Tracking.
Niemand außer der Person selbst sieht die Daten, auch keine Shopleitung. Einzige Ausnahme ist der optionale Google-Sync in das *eigene* Sheet.
Es werden keine Kundendaten gespeichert.

## Funktionen

- **Heute (Startseite):** Jede Kachel hat zwei große Knöpfe für die Einhand-Bedienung: **−1** links, **+1** rechts (breit, mindestens 54 px hoch).
  Jeder Tipp lässt die Kachel grün (bzw. bei −1 rot) aufleuchten, mit Haptik, Zähl-Animation und „±X €“-Anzeige. Vertippt? „Rückgängig“ im Hinweis unten.
  Darüber das **Kennzahlen-Cockpit mit Ampel** (grün = im Plan, gelb = knapp, rot = Rückstand): Provision brutto mit Minimum-Marke und „noch X € bis Minimum/Ziel“,
  der Tagesstand (Tickets heute gegenüber dem Tagesziel, gemessen an der Uhrzeit) und der **Restbedarf bis zu jedem Monatsziel** mit „heute X“.
  Darunter ein Satz des Coachs, was als Nächstes am meisten bringt, und der **Tages-Impuls**.
- **VVL mit Option:** Nach jedem VVL-Tipp bietet der Hinweis unten „+ Option“ an – die Options-Quote (z. B. Ziel 1/3) wird so ohne zweiten Weg mitgezählt.
- **Engpass:** Coach und Monatsansicht zeigen das Ziel, das beim aktuellen Tempo am ehesten verfehlt wird (Prognose unter Ziel = rot).
- **Feierabend-Check & Prämien-Check:** Großer Haken **„Datenbank-Doku“** (sichert die Prämie, gleicher Basics-Haken wie bisher) plus die übrigen Basics als Chips.
  Ab 16 Uhr (bzw. 1 Stunde vor Schichtende) rückt der Feierabend-Check direkt unter das Cockpit und ist markiert, solange etwas offen ist.
  Vergangene Arbeitstage mit offenen Basics oder ganz ohne Eintrag werden auf „Heute“ und unter „Monat → Basics“ gemeldet und lassen sich mit einem Tipp nachtragen.
- **Live-Report-Übertrag:** Ein Tipp im Feierabend-Check zeigt alle heutigen Zahlen in der Reihenfolge der Kategorien (wie unter „Mehr → Kategorien“ sortiert):
  pro Kategorie die Summe groß, darunter die Tarife, „ohne Tarif“ und „davon mit Option“. Leere Zeilen sind ausgeblendet (auf Wunsch alle zeigen).
  Zeile antippen = übertragen ✓. Dazu Tickets gesamt, Provision, Anrufe/Termine, „Kopieren“ als Text und die Umschaltung auf „Monat bis heute“ zum Abgleich.
- **Tages-Impuls:** Ein kurzer Verkaufs-Tipp passend zum aktuellen Engpass (z. B. DSL, KV, Versicherung, Option), wechselt täglich; antippen zeigt den nächsten.
  Wird auf dem Gerät aus den eigenen Zahlen gewählt – keine Verbindung nach außen.
- **Serie & Rekorde:** Die Serie zählt Arbeitstage in Folge mit erreichtem Ticket-Tagesziel. Freie Tage, Sonn- und Feiertage und nicht erfasste Tage unterbrechen sie nicht.
  Unter „Verlauf → Rekorde“ stehen beste Serie, meiste Tickets an einem Tag, beste Tagesprovision und bester Monat.
- **Meilenstein-Feiern:** Konfetti und Hinweis, wenn Tagesziel, Monatsziel, Provisions-Minimum/-Ziel, PUSH oder ein neuer Tagesrekord erreicht wird
  (bei „Bewegung reduzieren“ in iOS ohne Animation).
- **Tageseintrag mit einer Hand:** Zähler für jede Verkaufs-Kategorie (Standard: NEU, VVL, DSL, KV, Handy, Sonstige) sowie Anrufe, Termine und VVL mit Option. Dazu Provision laut Live-Report, Basics-Checkliste, Energie und Notiz. Gespeichert wird automatisch.
- **Anpassbar (Mehr):** eigene Kategorien (Name, Reihenfolge, „zählt als Ticket“, Ziel und Provisionssatz pro Monat) mit optionalen Tarifen, eigene Basics,
  Bundesland für die Feiertage (alle 16) und Abrechnungszeitraum (z. B. 26. bis 25. statt Kalendermonat).
- **PUSH:** Höherer Provisionssatz pro Kategorie, sobald alle Kategorie-Ziele des Monats erreicht sind. Die Übersicht zeigt, was noch fehlt,
  und rechnet den PUSH in die Provision ein (wahlweise nur für Abschlüsse über dem Ziel oder für alle Abschlüsse).
- **Arbeitszeit:** Von/Bis/Pause pro Tag (oder Standardschicht mit einem Tipp). Auswertung: Stunden im Monat, Provision und Tickets pro Stunde,
  Stundenkonto gegenüber den Vertragsstunden. Persönlich, nicht Teil der Team-Vorlage.
- **Tarife:** Unter jeder Kategorie lassen sich einzelne Tarife zählen; die Übersicht zeigt, welche Tarife du wie oft verkaufst.
- **Tagesziel:** zeigt live, wie viele Tickets, Abschlüsse pro Kategorie und wie viel € heute nötig sind, damit du im Soll bleibst.
- **Monat:** Provision mit Minimum und Ziel als Ring und Auszahlungsmonat, Kacheln für Tickets, Serie, PUSH und €/h, Balken der letzten 7 Tage, Soll-Marke nach echten Arbeitstagen (Feiertage des Bundeslands, freie Tage), Hochrechnung zum Monatsende, VVL+-Quote, Rückruf-Kette mit 7-Tage-KV-Fenster und Basics-Prämie.
- **Ziele pro Monat:** Mit dem ersten Eintrag in einem Monat werden dessen Ziele und Provisionssätze festgeschrieben. Spätere Änderungen verändern vergangene Monate nicht mehr.
- **Tabelle, Wochentags-Auswertung, Chat-Export** („Tagesstand/Monat für Chat kopieren“, „Für KI-Coach kopieren“).
- **Datensicherung:** JSON-Backup über das Share-Sheet, Import mit Merge nach Zeitstempel und Backup-Erinnerung nach 7 Tagen.

## Für Kolleg:innen: einrichten in 2 Minuten

1. App-Link in **Safari** öffnen → Teilen-Symbol → **„Zum Home-Bildschirm“**.
2. Die App **nur über das Homescreen-Symbol** öffnen. Auf dem iPhone hat die installierte App einen eigenen Speicher,
   Einträge im Safari-Tab landen nicht dort.
3. Beim ersten Start entweder die eigene Zielvereinbarung eintragen oder eine **Team-Vorlage** einfügen.

### Team-Vorlage

Eine Person richtet die App ein und tippt dann auf **Mehr → Team-Vorlage → „Vorlage teilen“**. Es entsteht eine Nachricht mit App-Link,
Kurzanleitung und einem Code (`ST1.…`). Die Nachricht geht z. B. in die WhatsApp-Gruppe. Kolleg:innen kopieren sie und fügen sie bei der Einrichtung ein.

Der Code enthält nur Kategorien, Basics, Ziele, Provisionssätze und Regeln, **keine Verkaufszahlen**. Ältere Codes ohne Kategorien funktionieren weiter. Jede:r passt danach die eigenen Ziele an.

> Provisionssätze und Zielvereinbarungen sind interne Firmeninformationen. Teile die Vorlage nur intern und trage sie nicht in öffentliche Repositories ein.
> Die App enthält deshalb bewusst keine Firmenwerte im Code.

## Lokal starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev        # Entwicklungsserver: http://localhost:5173
npm test           # Unit-Tests (Vitest)
npm run build      # Produktions-Build nach dist/
npm run preview    # Build lokal ansehen (inkl. Service Worker / Offline)
```

Zum Testen auf dem iPhone im WLAN: `npm run dev -- --host` und die angezeigte Netzwerk-Adresse öffnen.
Offline-Betrieb und „Zum Home-Bildschirm“ funktionieren aber nur über HTTPS, also nach dem Deployment.

## Deployment auf GitHub Pages

1. Code in ein GitHub-Repository pushen (Branch `main`).
2. Auf GitHub: **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
3. Der Workflow `.github/workflows/deploy.yml` testet, baut und veröffentlicht bei jedem Push auf `main`.
4. Die App liegt dann unter `https://<github-name>.github.io/<repo-name>/`.

Die App nutzt relative Pfade (`base: './'`) und läuft damit unter jedem Unterpfad. Auf Vercel oder Cloudflare Pages funktioniert sie
ebenfalls (Framework „Vite“).

**Updates:** Nach einem Deployment die App einmal online öffnen, schließen und erneut öffnen.

## Datensicherheit

- Speicherung in IndexedDB; beim Start wird `navigator.storage.persist()` angefordert (Status unter „Mehr“).
- iOS kann Website-Daten trotzdem löschen, etwa wenn Safari-Verlauf und Website-Daten gelöscht werden. Deshalb erinnert ein Banner an ein Backup, wenn das letzte älter als 7 Tage ist.
- **Speicher-Absicherung:** Abgerissene Datenbank-Verbindungen (iOS nach langer Zeit im Hintergrund) werden automatisch neu geöffnet.
  Klappt ein Speichern trotzdem nicht, landet der Eintrag in einem Notfall-Zwischenspeicher (localStorage), ein roter Hinweis erscheint,
  und der Eintrag wird beim nächsten Öffnen automatisch nachgetragen.
- **Datumswechsel:** Kommt die App aus dem Hintergrund zurück, springt „Heute“ sofort auf das aktuelle Datum; Eingaben landen immer im echten heutigen Tag.
- **Mehr → JSON-Backup teilen / speichern** öffnet das Share-Sheet („In Dateien sichern“, AirDrop, Mail).
- **Import:** Datei oder eingefügter Text. Pro Tag gewinnt der neuere Zeitstempel `ts`. Gelöschte Tage bleiben als `{"del":true,"ts":…}`
  erhalten und tauchen beim Import nicht wieder auf. Werte werden geprüft (Zahlen ≥ 0, gültiges Datum), unbekannte Felder ignoriert.
- **Neues Handy:** Auf dem alten Gerät ein Backup machen und es beim ersten Start auf dem neuen Gerät unter „Neues Handy? → Backup wiederherstellen“ einspielen.

### JSON-Format (Version 2)

```json
{"app":"shop-tracker","version":2,"exported":"2026-12-02T20:00:00.000Z",
 "settings":{"cats":[{"id":"neu","label":"NEU","ticket":true},{"id":"c_zubehoer","label":"Zubehör","ticket":false}],
             "basics":[{"id":"doku","label":"Doku"}],
             "state":"NI","periodStart":1,
             "goals":{"tickets":0,"provMin":0,"provMax":0,"neu":0},
             "rates":{"neu":0,"c_zubehoer":0},
             "sat":true,"free":1,"vvlPlus":0,"bonus":0},
 "months":{"2026-12":{"days":{"2026-12-02":{"ts":0,"cnt":{"neu":1,"c_zubehoer":2},
   "anrufe":0,"termine":0,"vvlplus":0,"prov":null,"checks":{"doku":true},
   "energy":0,"note":"","frei":false}},
   "goals":{"tickets":0,"provMin":0,"provMax":0,"neu":0},
   "rates":{"neu":0}}}}
```

- `cats[].tariffs` (optional): Tarife `{id,label}`; ihre Anzahl steht in `cnt` unter der Tarif-id und zählt zur Kategorie.
- `days[…].start`/`end` (`"HH:MM"`, leer = nicht erfasst) und `pause` (Minuten); `settings.hours` = `{week, start, end, pause}`
  (Vertragsstunden pro Woche und Standardschicht).
- `rates["push.<id>"]`: PUSH-Satz einer Kategorie; `settings.pushMode`: `above` (nur über dem Ziel) oder `all` (alle Abschlüsse).
- `cats`: Kategorien mit fester `id` (Kleinbuchstaben, Ziffern, `_`) und frei änderbarem Namen. Die ids `vvl` und `kv` haben Sonderrollen
  (VVL+-Quote, Rückruf-Kette). `days[…].cnt` speichert die Anzahl pro Kategorie-id, `checks` die erledigten Basics.
- `state`: Bundesland-Kürzel (BW, BY, BE, BB, HB, HH, HE, MV, NI, NW, RP, SL, SN, ST, SH, TH).
- `periodStart`: 1 = Kalendermonat; z. B. 26 = Zeitraum vom 26. des Vormonats bis zum 25. Der Zeitraum heißt nach dem Monat, in dem er endet.
- `settings.goals`/`rates` sind die Vorgabe für neue Monate, `months[…].goals`/`rates` die im Monat geltenden Werte.
- `vvlPlus` ist das VVL+-Ziel in Prozent und `bonus` die Basics-Prämie in €; 0 bedeutet jeweils kein Ziel bzw. keine Prämie.

Ältere Dateien (Version 1 mit festen Feldern `neu`, `vvl`, … und `kvTicket`) werden weiterhin gelesen und automatisch umgewandelt.
Beim ersten Start nach dem Update wandelt die App auch die gespeicherten Daten um; Zeitstempel bleiben dabei unverändert.

## Rechenregeln

- **Tickets** = Summe aller Kategorien, die „zählt als Ticket“ haben.
- **Provision pro Tag** = Wert laut Live-Report, sonst Anzahl × Provisionssatz.
- **Stunden** = Bis − Von − Pause. **Stundenkonto** = erfasste Stunden − Tage mit Arbeitszeit × (Wochenstunden ÷ Arbeitstage pro Woche).
  **€ pro Stunde** = Provision der Tage mit Arbeitszeit ÷ deren Stunden.
- **PUSH** (Monat) = erst wenn alle Kategorien mit Ziel ihr Ziel erreicht haben: (PUSH-Satz − Satz) × Abschlüsse über dem Ziel
  (bzw. × alle Abschlüsse der Kategorie); wird zur Monats-Provision addiert.
- **Arbeitstage** = Mo–Sa (oder Mo–Fr) im Abrechnungszeitraum, ohne landesweite Feiertage des gewählten Bundeslands (Ostern wird berechnet), minus freie Tage.
  Nur regional geltende Feiertage (z. B. Mariä Himmelfahrt in Teilen Bayerns) bitte als freien Tag markieren.
  Pro Kalenderwoche wird das Kontingent abgezogen; angebrochene Wochen am Rand des Zeitraums bekommen es anteilig, gerundet:
  `round(frei × Mo–Sa-Tage der Teilwoche ÷ 6)`. Als „frei“ markierte Tage verbrauchen das Kontingent, zusätzliche freie Tage ziehen weitere Tage ab.
  Beispiel Dezember 2026: 25 Arbeitstage Mo–Sa, minus 5 freie Tage = 20.
- **Soll-Marke** = vergangene Arbeitstage (vor heute) ÷ geplante Arbeitstage.
- **Tagesziel** = (Monatsziel − Stand vor diesem Tag) ÷ (heute + verbleibende geplante Arbeitstage), aufgerundet.
- **Hochrechnung** (ab dem 3. Arbeitstag) = aktueller Stand + Ø pro vergangenem Arbeitstag × noch kommende Arbeitstage.
- **Options-Quote** = VVL mit Option ÷ VVL, mit einstellbarer Zielquote (z. B. 33 % für „1/3 mit Option“).
- **Anrufe pro Tag nötig** = Anrufe pro KV × fehlende KV ÷ verbleibende Arbeitstage.
- **7-Tage-KV-Fenster** = Termine der letzten 7 Tage × bisherige Erscheinungsquote (KV ÷ Termine, ab 5 Terminen).
- **Ampel Monatsziele** = Stand gegenüber der Soll-Marke: grün = im Soll oder Ziel erreicht, gelb = höchstens 1 Stück bzw. 15 % des Solls dahinter, rot = weiter dahinter.
- **Ampel Provision** = grün auf Kurs zum Ziel (Provision ≥ Ziel × Soll-Anteil), gelb auf Kurs zum Minimum, rot darunter.
- **Ampel Tagesstand** = Tickets heute gegenüber Tagesziel × vergangener Schichtanteil (erfasste Schicht, sonst 10–19 Uhr); gelb bis 2 Tickets bzw. 40 % dahinter.

Die Logik liegt in `src/lib/` (`dates.ts`, `calc.ts`, `status.ts` für die Ampel, `report.ts` für den Live-Report-Übertrag, `tips.ts` für den Tages-Impuls,
`importExport.ts`, `template.ts`, `share.ts`), die Tests in `src/test/`.

## Google-Sheet-Sync (optional)

Schickt nach jeder Änderung den Tag als Zeile in ein **eigenes** Google Sheet. Upsert per Datum, ältere Stände werden ignoriert,
gelöschte Tage werden aus dem Sheet entfernt. Für eigene Kategorien und Basics legt das Script automatisch neue Spalten an
(Spaltenname = id, z. B. `c_zubehoer`). Wer das Script schon nutzt, ersetzt es durch die neue Fassung aus `apps-script/Code.gs`.

1. Neues Google Sheet anlegen → **Erweiterungen → Apps Script**.
2. Den Inhalt von `apps-script/Code.gs` einfügen und speichern.
3. **Bereitstellen → Neue Bereitstellung → Typ: Web-App**
   - Ausführen als: **Ich**
   - Zugriff: **Jeder** (nötig, weil die App ohne Google-Login sendet; die URL wirkt wie ein Passwort, also nicht weitergeben)
4. Berechtigungen bestätigen und die **Web-App-URL** (`https://script.google.com/macros/s/…/exec`) kopieren.
5. In der App: **Mehr → Google-Sheet-Sync** → URL einfügen → Speichern → **Alles senden**.

Die App sendet als `text/plain` mit `no-cors` und kann die Antwort daher nicht lesen. Offline gemachte Änderungen werden vorgemerkt
und gesendet, sobald das Gerät wieder online ist. Nach Änderungen am Script: **Bereitstellungen verwalten → Bearbeiten → Neue Version**.

## Hinweis für den Einsatz im Team

Die App ist ein persönliches Werkzeug: Die Daten bleiben bei der Person, der Arbeitgeber bekommt keinen Zugriff.
Soll daraus später eine gemeinsame Auswertung werden (Team-Ranking, Shop-Dashboard), werden Leistungsdaten von Beschäftigten
zentral verarbeitet. Dann sind Datenschutz (DSGVO/BDSG) und, falls vorhanden, der Betriebsrat (§ 87 Abs. 1 Nr. 6 BetrVG) einzubeziehen.
