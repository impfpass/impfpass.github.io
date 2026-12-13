# Erinnerungen im Kalender – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Beide Fassungen berechnen Erinnerungen und geben sie als Kalenderdatei (.ics) aus; ImpfPass merkt sich, was im Kalender steht, und die Einstellungen wählen das Ziel Aus, Kalender oder GTD.

**Architecture:** Die Berechnung der Erinnerungen zieht nach `src/core/reminders/` und bekommt ihre Texte übergeben; `src/core/gtd/reminders.ts` bleibt als dünne Hülle mit den GTD-Texten, damit sich an der GTD-Übergabe nichts ändert. `src/core/calendar/` macht aus Erinnerungen Termine, vergleicht sie mit einem eigenen Gedächtnis (Store `calendarStates`) und erzeugt die .ics-Datei. `AppData` kennt das geltende Ziel, rechnet nur dafür und lässt das andere Gedächtnis ruhen. Die Oberfläche bekommt die Seite `#/kalender`, einen Hinweis je Ziel und den neuen Abschnitt „Erinnerungen“ in den Einstellungen.

**Tech Stack:** React 19, TypeScript, Tailwind 4, shadcn/Radix, wouter mit Hash-Routing, idb, zod 4, Vitest 4 mit jsdom und fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-13-kalender-export-design.md` (freigegeben 2026-12-13, Commit 961fa3d)

## Global Constraints

- Alle Regeln aus `CLAUDE.md` gelten: TDD, vor jedem Commit `npm run lint && npm run typecheck && npm test && npm run build` grün, sichtbare Texte nur in `src/texts.ts`, Bezeichner englisch, keine neuen Abhängigkeiten.
- Commits nur mit ausdrücklichen Pfaden: neue Dateien vorher `git add`, dann `git commit -F - -- <pfade>`. Nachricht `feat:`/`fix:`/`docs:` auf Englisch, **ohne** `Co-Authored-By`-Zeile. Autor `github@teitzel.de` steht in der lokalen Repo-Konfiguration.
- Arbeitszweig `kalender-export` im Repo `C:\Dev\ImpfPass`, angelegt von `main` (961fa3d oder neuer). Nach `main` und zu GitHub geht er erst nach dem Ja des Users. Push, Tag und Release nur nach seinem ausdrücklichen Ja.
- Die `ref` einer Erinnerung ändert sich nie: `refOf` zieht unverändert um. Mit den GTD-Texten liefert die Berechnung Zeichen für Zeichen dasselbe wie heute. `src/core/gtd/reminders.test.ts` und `src/core/gtd/handover.test.ts` bleiben inhaltlich unverändert und grün.
- Die `UID` eines Kalendertermins ist `sha256Hex(JSON.stringify([ref, day])).slice(0, 24)`, mit `day` vor dem Verschieben auf morgen. Titel, Beschreibung und Checkliste gehen nicht ein.
- Die öffentliche Fassung enthält weder `GTD` als Wort noch `, Stand ` (`vite/editionCheck.ts`). GTD-Texte nur in `TG`, gelesen nur in `src/app/gtd/` und `src/core/gtd/` (`src/core/boundaries.test.ts`). Außerhalb der Grenze kommt GTD nur über `@/app/gtd/feature`.
- Das Format der Sicherung (`impfpass-backup`, Version 1) bleibt. Neu ist nur das optionale Feld `Settings.reminderTarget`. Die Kalender-Stände kommen nicht in die Sicherung.
- Datenbank Version 2 in beiden Fassungen; das Upgrade legt nur den Store `calendarStates` an.
- Die Datei heißt `impfpass-erinnerungen.ics`, Typ `text/calendar;charset=utf-8`, und wird als Download ausgegeben (`preferShare: false`), nie über das Teilen-Menü.
- Fehlermeldungen über `ErrorAlert`, Knöpfe und Links mindestens 44 px hoch (`min-h-11`), Auswahl über `ChoiceGroup`.
- Deutsche Texte nach den Schreibregeln des Users (sachlich, keine Werbesprache, sparsame Gedankenstriche), Anrede „du“. Die Texte unten sind festgelegt; wer baut, übernimmt sie wörtlich.

## Festlegungen dieses Plans (nicht im Entwurf)

- Wiederherstellen: Kennt die Sicherung kein `reminderTarget`, bleibt der Wert des Geräts, wie bei `tourDismissed`. Sonst gilt der aus der Sicherung.
- Ein unbekannter Wert in `reminderTarget` zählt als nicht gewählt und lässt die Sicherung nicht scheitern.
- Hinweis auf die Quelle im Kalender: `… laut STIKO (Epid Bull 4/2026).`
- „Alle noch einmal speichern“ schreibt die Termine mit ihrem neuen Tag ins Gedächtnis.
- Der Satz „Die Erinnerungen dieses Profils zieht die nächste GTD-Übergabe zurück.“ im Dialog „Profil löschen“ erscheint nur noch, wenn „GTD“ das Ziel ist.

## Review Focus

1. Bestehende eigene Fassung mit GTD-Adresse und ohne `reminderTarget`: Nach dem Update gilt „GTD“, dieselben Erinnerungen stehen an wie vorher, und es entsteht kein einziger Rückzug. Tests in Task 2 und Task 6.
2. Wechsel von „GTD“ auf „Kalender“ und zurück: In der Zwischenzeit steht für das GTD nichts an, auch kein Rückzug, und danach nur, was sich wirklich geändert hat. Test in Task 6.
3. Erinnerung, die schon fällig ist und deren Kalendertermin verstrichen ist: Sie gilt nicht wieder als neu und steht nicht unter „Nicht mehr nötig“. Test in Task 3.
4. Titel mit Umlauten, Komma, Semikolon und über 75 Oktetten: Die Datei bleibt gültig, kein UTF-8-Zeichen wird zerteilt, und ein Termin am 31.12. endet am 1.1. Test in Task 4.
5. Sicherung der eigenen Fassung mit `reminderTarget: "gtd"` in der öffentlichen Fassung wiederhergestellt: Die App zeigt kein GTD, das Ziel gilt als nicht gewählt, und die Zeile „An Impfungen erinnern lassen?“ erscheint. Tests in Task 2 und Task 8.

---

### Task 1: Erinnerungen neutral berechnen

**Files:**
- Create: `src/core/reminders/reminders.ts`
- Modify: `src/core/gtd/reminders.ts` (wird zur Hülle), `src/core/gtd/handover.ts` (nur der Typ-Import), `src/texts.ts`
- Test: `src/core/reminders/reminders.test.ts`, `src/core/boundaries.test.ts`

**Interfaces:**
- Produces:
  - `interface Reminder` mit den Feldern des heutigen `GtdReminder` (`ref`, `personId`, `day`, `title`, `description`, `checklist`).
  - `interface ReminderTexts { items: {…}; questions: {…} }`: genau die Schlüssel, die `single`, `seasons` und `questions` heute aus `TG.gtd.items` und `TG.gtd.questions` lesen (`checklist` als `readonly string[]`).
  - `remindersFor(input: RemindersInput, texts: ReminderTexts): Reminder[]` in `src/core/reminders/reminders.ts`; `RemindersInput` ist der heutige Parameter.
  - `src/core/gtd/reminders.ts` exportiert weiter `remindersFor(input)` (ruft die neutrale Fassung mit `TG.gtd` auf) und `type GtdReminder = Reminder`.
  - `T.calendar.reminders: ReminderTexts` in `src/texts.ts`.

- [ ] **Step 1: Arbeitszweig anlegen**

Run: `git switch -c kalender-export`
Expected: `Switched to a new branch 'kalender-export'`

- [ ] **Step 2: Tests schreiben**

`src/core/reminders/reminders.test.ts` (Hilfen `rec` aus `@/test/gtd`, `person` aus `@/test/rules`, `RULEBOOK` wie im GTD-Test):

```ts
it("nutzt die übergebenen Texte für Titel, Beschreibung und Checkliste", …)
// remindersFor(input, T.calendar.reminders) für eine fällige Impfung:
// checklist toEqual ["Termin beim Arzt ausmachen", "Impfpass zum Termin mitnehmen",
//                    "Nach der Impfung in ImpfPass eintragen"]
// description endet auf " laut STIKO (Epid Bull 4/2026)." (Ausgabe der Regel aus dem Regelwerk)

it("die ref hängt nicht an den Texten", …)
// dieselbe Eingabe mit T.calendar.reminders und mit den GTD-Texten über
// "@/core/gtd/reminders": gleiche refs in gleicher Reihenfolge, gleiche day-Werte

it("kein Kalender-Text enthält GTD oder die Versionszeile", …)
// JSON.stringify aller Ausgaben für Einzel-, Saison- und Sammel-Erinnerung:
// not.toMatch(/\bGTD\b/), not.toMatch(/, Stand /), not.toMatch(/Kalender-Aktion/)
```

`src/core/boundaries.test.ts`: Der Test „nur die Handy-App übergibt ans GTD“ bekommt eine zweite Prüfung: `src/import` importiert auch nichts aus `../core/reminders` und `../core/calendar` (mit Gegenprobe wie beim bestehenden Test).

- [ ] **Step 3: Tests laufen lassen**

Run: `npx vitest run src/core/reminders src/core/boundaries.test.ts`
Expected: FAIL, Modul `./reminders` fehlt

- [ ] **Step 4: Umziehen**

- `src/texts.ts`: Zwei Konstanten oberhalb von `T`, `REMINDER_ITEMS` (alle Einträge von `TG.gtd.items` außer `source` und `checklist`) und `REMINDER_QUESTIONS` (alle von `TG.gtd.questions`), wörtlich übernommen. `TG.gtd.items` wird `{ ...REMINDER_ITEMS, source: <wie heute>, checklist: <wie heute> }`, `TG.gtd.questions` wird `REMINDER_QUESTIONS`.
- `T.calendar.reminders = { items: { ...REMINDER_ITEMS, source: (edition: string) => ` laut STIKO (${edition}).`, checklist: ["Termin beim Arzt ausmachen", "Impfpass zum Termin mitnehmen", "Nach der Impfung in ImpfPass eintragen"] }, questions: REMINDER_QUESTIONS }`.
- Der Inhalt von `src/core/gtd/reminders.ts` zieht nach `src/core/reminders/reminders.ts`; `single`, `seasons` und `questions` lesen `texts.items` und `texts.questions` statt `TG`. `refOf`, `firstSeason`, `ACTIVE`, `SEASONS`, `EARLY_DAYS` und die Sortierung bleiben Zeile für Zeile gleich. Das neue Modul importiert nur `T` (für `T.rec.names`), nicht `TG`.
- `src/core/gtd/handover.ts` importiert den Typ weiter aus `./reminders`.

- [ ] **Step 5: Tests laufen lassen**

Run: `npx vitest run src/core`
Expected: PASS, darunter `src/core/gtd/reminders.test.ts` und `handover.test.ts` ohne Änderung

- [ ] **Step 6: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün, beide Builds fertig

```bash
git add src/core/reminders
git commit -F - -- src/core/reminders src/core/gtd/reminders.ts src/core/gtd/handover.ts src/core/boundaries.test.ts src/texts.ts <<'EOF'
feat: compute reminders with the texts passed in
EOF
```

### Task 2: Ziel der Erinnerungen

**Files:**
- Create: `src/core/reminders/target.ts`
- Modify: `src/core/model.ts` (`interface Settings`), `src/core/formats/schemas.ts` (`settingsSchema`)
- Test: `src/core/reminders/target.test.ts`, `src/core/formats/schemas.test.ts`, `src/core/formats/backup.test.ts`

**Interfaces:**
- Produces:
  - `type ReminderTarget = "off" | "calendar" | "gtd"` (exportiert aus `src/core/model.ts`), `Settings.reminderTarget?: ReminderTarget`.
  - `reminderTarget(settings: Settings, gtdAvailable: boolean): ReminderTarget | null` in `src/core/reminders/target.ts`; `null` heißt nicht gewählt.

- [ ] **Step 1: Tests schreiben**

`target.test.ts`, eine Tabelle über `it.each`:

| `reminderTarget` | `gtdUrl` | `gtdAvailable` | Ergebnis |
|---|---|---|---|
| fehlt | fehlt | true | `null` |
| fehlt | `"https://x.example/a"` | true | `"gtd"` |
| fehlt | `"https://x.example/a"` | false | `null` |
| `"off"` | `"https://x.example/a"` | true | `"off"` |
| `"calendar"` | `"https://x.example/a"` | true | `"calendar"` |
| `"calendar"` | fehlt | false | `"calendar"` |
| `"off"` | fehlt | false | `"off"` |
| `"gtd"` | fehlt | true | `"gtd"` |
| `"gtd"` | `"https://x.example/a"` | false | `null` |

`schemas.test.ts`:

```ts
it("Einstellungen nehmen reminderTarget off, calendar und gtd an", …)
it("ein unbekanntes reminderTarget fällt weg, statt zu scheitern", …)
// settingsSchema.parse({ ...DEFAULT_SETTINGS, reminderTarget: "sms" }).reminderTarget toBeUndefined()
```

`backup.test.ts`:

```ts
it("reminderTarget kommt mit in die Sicherung und wieder heraus", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/reminders/target.test.ts src/core/formats`
Expected: FAIL, `reminderTarget` fehlt

- [ ] **Step 3: Umsetzen**

`reminderTarget` ist eine reine Funktion nach der Tabelle. Im Schema steht das Feld optional; ein unbekannter Wert ergibt `undefined` (zod `.catch(undefined)` oder ein `transform` wie bei `listSort`).

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/core/reminders/target.ts src/core/reminders/target.test.ts
git commit -F - -- src/core/reminders/target.ts src/core/reminders/target.test.ts src/core/model.ts src/core/formats/schemas.ts src/core/formats/schemas.test.ts src/core/formats/backup.test.ts <<'EOF'
feat: add the reminder target setting
EOF
```

### Task 3: Kalendertermine und Vergleich mit dem Gedächtnis

**Files:**
- Create: `src/core/calendar/events.ts`
- Modify: `src/core/model.ts`
- Test: `src/core/calendar/events.test.ts`

**Interfaces:**
- Consumes: `Reminder` aus Task 1.
- Produces (Typen in `src/core/model.ts`, Funktionen in `events.ts`):
  - `interface CalendarExported { uid: string; title: string; date: ISODate; at: string }`
  - `interface CalendarState { personId: string; exported: CalendarExported[] }`
  - `interface CalendarEvent { uid: string; personId: string; title: string; date: ISODate; notes: string }`
  - `interface CalendarChanges { add: CalendarEvent[]; remove: CalendarExported[]; expired: string[] }`
  - `calendarUid(r: Reminder): string`
  - `calendarEvents(reminders: Reminder[], today: ISODate): CalendarEvent[]`, sortiert nach `date`, dann `uid`.
  - `pendingCalendarChanges(events: CalendarEvent[], states: CalendarState[], today: ISODate): CalendarChanges`
  - `applyCalendarChanges(states: CalendarState[], change: { add: CalendarEvent[]; drop: string[] }, at: string): { put: CalendarState[]; remove: string[] }` (`remove` sind `personId`s, deren Stand leer geworden ist; Muster wie `applyHandoverAll`).
  - `remainingInCalendar(states: CalendarState[], today: ISODate): number`: Einträge mit `date >= today`.

- [ ] **Step 1: Tests schreiben**

Mit `today = "2026-12-13"` und Erinnerungen als einfache Objekte:

```ts
it("calendarUid hat 24 Hex-Zeichen und bleibt für dieselbe ref und denselben Tag gleich", …)
it("calendarUid ändert sich mit dem Tag, nicht mit Titel, Beschreibung oder Checkliste", …)
it("calendarUid ist für die feste Eingabe ref ip-0123456789abcdef, Tag 2027-09-01 genau <Wert>", …)
// Wert einmal ausrechnen und fest eintragen: Die Bildung darf sich nie ändern.

it("ein Termin liegt auf dem Erinnerungstag", …)            // day 2027-09-01 → date 2027-09-01
it("Fälliges, Verstrichenes und heute landen auf morgen", …) // day null, 2026-11-01, 2026-12-13 → 2026-12-14
it("die Notizen sind Beschreibung, Leerzeile, Checkliste mit Spiegelstrichen", …)
// description "Jetzt fällig laut STIKO (Epid Bull 4/2026).", checklist ["a", "b"]
// → notes "Jetzt fällig laut STIKO (Epid Bull 4/2026).\n\n- a\n- b"

it("neu ist, was in keinem Stand steht", …)
it("nicht mehr nötig ist ein Eintrag ohne aktuelle Erinnerung, dessen Tag heute oder später liegt", …)
it("ein weggefallener Eintrag mit verstrichenem Tag steht unter expired, nicht unter remove", …)
it("eine fällige Erinnerung, deren Termin verstrichen ist, ist weder neu noch weggefallen", …)
// Stand: uid der Erinnerung mit date 2026-11-02; Erinnerung day 2026-11-01 noch aktuell
// → add [], remove [], expired []
it("ein geänderter Tag bringt den alten Termin unter remove und den neuen unter add", …)
it("der Stand eines gelöschten Profils ergibt remove für alle seine künftigen Termine", …)
it("remove ist nach Tag sortiert", …)

it("applyCalendarChanges trägt add beim Stand der Person ein und entfernt drop", …)
it("applyCalendarChanges überschreibt einen vorhandenen Eintrag mit neuem Tag", …)
it("applyCalendarChanges meldet einen leer gewordenen Stand unter remove", …)
it("remainingInCalendar zählt nur Einträge von heute an", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/calendar/events.test.ts`
Expected: FAIL, Modul fehlt

- [ ] **Step 3: Umsetzen**

Reine Funktionen, `sha256Hex` aus `../formats/sha256`, `addDays` aus `../dates`.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core/calendar`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/core/calendar/events.ts src/core/calendar/events.test.ts
git commit -F - -- src/core/calendar/events.ts src/core/calendar/events.test.ts src/core/model.ts <<'EOF'
feat: turn reminders into calendar events and compare them with what was exported
EOF
```

### Task 4: Kalenderdatei

**Files:**
- Create: `src/core/calendar/ics.ts`
- Test: `src/core/calendar/ics.test.ts`

**Interfaces:**
- Consumes: `CalendarEvent` aus Task 3.
- Produces:
  - `buildIcs(events: CalendarEvent[], now: Date): string`
  - `ICS_FILE_NAME = "impfpass-erinnerungen.ics"`, `ICS_MIME = "text/calendar;charset=utf-8"`

- [ ] **Step 1: Tests schreiben**

```ts
it("erzeugt für einen Termin genau diese Datei", …)
// Termin { uid: "0123456789abcdef01234567", title: "Anna: Impfung gegen Grippe, Saison 2027/28, Termin beim Arzt ausmachen",
//          date: "2027-09-01", notes: "Zeile 1\n\n- a" }, now 2026-12-13T19:00:00Z
// Erwartet, Zeilen mit \r\n verbunden und mit \r\n am Ende:
// BEGIN:VCALENDAR / VERSION:2.0 / PRODID:-//ImpfPass//Erinnerungen//DE / CALSCALE:GREGORIAN /
// METHOD:PUBLISH / BEGIN:VEVENT / UID:0123456789abcdef01234567@impfpass.github.io /
// DTSTAMP:20261213T190000Z / DTSTART;VALUE=DATE:20270901 / DTEND;VALUE=DATE:20270902 /
// SUMMARY:Anna: Impfung gegen Grippe\, Saison 2027/28\, Termin beim Arzt ausm (umbrochen) /
// DESCRIPTION:Zeile 1\n\n- a / TRANSP:TRANSPARENT / BEGIN:VALARM / ACTION:DISPLAY /
// DESCRIPTION:<Titel wie SUMMARY> / TRIGGER:PT9H / END:VALARM / END:VEVENT / END:VCALENDAR

it("maskiert Backslash, Semikolon, Komma und Zeilenumbruch", …)   // "a\\b;c,d\ne" → "a\\\\b\\;c\\,d\\ne"
it("keine Zeile ist länger als 75 Oktette, Fortsetzungen beginnen mit einem Leerzeichen", …)
it("der Umbruch zerteilt kein UTF-8-Zeichen", …)
// Titel aus 60 × "ä": entfalten (CRLF + Leerzeichen entfernen) ergibt wieder den Titel;
// jede Zeile lässt sich einzeln als UTF-8 dekodieren (TextDecoder mit fatal: true)
it("DTEND ist der Folgetag, auch am 31.12. und am 28.2.", …)       // 20261231 → 20270101, 20270228 → 20270301
it("mehrere Termine stehen in der übergebenen Reihenfolge", …)
it("die Datei enthält nur ASCII-Steuerzeichen CR und LF", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/calendar/ics.test.ts`
Expected: FAIL, Modul fehlt

- [ ] **Step 3: Umsetzen**

Ohne Bibliothek. Umbruch nach RFC 5545: nach höchstens 75 Oktetten `\r\n` und ein Leerzeichen, Fortsetzungszeilen zählen ihr Leerzeichen mit. Der Folgetag über `addDays` aus `../dates`.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core/calendar`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/core/calendar/ics.ts src/core/calendar/ics.test.ts
git commit -F - -- src/core/calendar/ics.ts src/core/calendar/ics.test.ts <<'EOF'
feat: build the calendar file
EOF
```

### Task 5: Speicher für das Kalender-Gedächtnis

**Files:**
- Modify: `src/core/storage/db.ts`, `src/core/storage/repository.ts`, `src/core/formats/schemas.ts`
- Test: `src/core/storage/db.test.ts`, `src/core/storage/repository.test.ts`, `src/core/formats/schemas.test.ts`

**Interfaces:**
- Consumes: `CalendarState` aus Task 3.
- Produces:
  - `DB_VERSION = 2`, Store `calendarStates` mit `keyPath: "personId"`, in `ImpfPassDB` und `STORE_NAMES`.
  - `calendarStateSchema: z.ZodType<CalendarState>` (`uid` 24 Hex-Zeichen, `title` nicht leer, `date` ISO-Datum, `at` Zeitstempel).
  - `Repository.getAllCalendarStates(): Promise<CalendarState[]>`: unlesbare Einträge fallen weg.
  - `Repository.updateCalendarStates(put: CalendarState[], remove: string[]): Promise<void>`: eine Transaktion.
  - `replaceAll` lässt `calendarStates` stehen, wie `gtdStates`. `deletePerson` fasst den Store nicht an.

- [ ] **Step 1: Tests schreiben**

```ts
// db.test.ts
it("das Upgrade von Version 1 legt calendarStates an und behält alle Daten", …)
// Datenbank mit Version 1 und den sechs alten Stores von Hand anlegen, je einen Eintrag
// in persons und gtdStates; openDatabase(); danach objectStoreNames enthält "calendarStates",
// beide Einträge sind noch da

// repository.test.ts
it("getAllCalendarStates liefert alle lesbaren Stände", …)        // ein unlesbarer Eintrag fällt weg
it("updateCalendarStates speichert und entfernt in einem Zug", …)
it("replaceAll behält die Kalender-Stände", …)
it("deletePerson behält den Kalender-Stand der Person", …)
it("exportAll enthält die Kalender-Stände nicht", …)

// schemas.test.ts
it("calendarStateSchema nimmt einen gültigen Stand an und lehnt eine uid mit falscher Länge ab", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/storage src/core/formats/schemas.test.ts`
Expected: FAIL, Store und Methoden fehlen

- [ ] **Step 3: Umsetzen**

Im `upgrade` ein zweiter Block `if (oldVersion < 2)`, der nur `calendarStates` anlegt. Die Repository-Methoden nach dem Muster von `getAllGtdStates` und `updateGtdStates`.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core src/app/data`
Expected: PASS (auch die Tests, die `DB_VERSION + 1` nutzen)

- [ ] **Step 5: Gate und Commit**

```bash
git commit -F - -- src/core/storage/db.ts src/core/storage/db.test.ts src/core/storage/repository.ts src/core/storage/repository.test.ts src/core/formats/schemas.ts src/core/formats/schemas.test.ts <<'EOF'
feat: store what was exported to the calendar
EOF
```

### Task 6: AppData kennt Ziel und Kalender

**Files:**
- Modify: `src/app/data/AppData.tsx`, `src/app/gtd/featureTypes.ts`, `src/app/gtd/feature.ts`, `src/app/gtd/feature.public.ts`, `src/lib/saveFile.ts`
- Test: `src/app/data/AppData.test.tsx`, `src/app/publicEdition.test.tsx`, `src/lib/saveFile.test.ts` (anlegen, falls es fehlt)

**Interfaces:**
- Consumes: Task 1 bis 5.
- Produces:
  - `GtdFeature.available: boolean` (`true` in `feature.ts`, `false` im Stummel).
  - `AppData.reminderTarget: ReminderTarget | null`
  - `AppData.calendar: { events: CalendarEvent[]; changes: CalendarChanges; remaining: number }`
  - `AppData.actions.markCalendarExported(events: CalendarEvent[]): Promise<void>`: schreibt `events` ins Gedächtnis und entfernt `changes.expired`. Speichert zuerst; scheitert das, wirft es.
  - `AppData.actions.markCalendarRemoved(uids: string[]): Promise<void>`: entfernt `uids` und `changes.expired`.
  - `saveFile(file, { preferShare?: boolean; revokeAfterMs?: number })`, Voreinstellung `revokeAfterMs = 10_000`.

Regeln:

- Ziel `"gtd"`: `gtd.reminders` und `gtd.changes` wie heute. `calendar.events` ist leer, `calendar.changes` ist leer.
- Ziel `"calendar"`: `calendar.events = calendarEvents(<Erinnerungen aller Profile mit T.calendar.reminders>, today)`, `calendar.changes = pendingCalendarChanges(…)`. `gtd.reminders` ist leer, und `gtd.changes` ist ein festes leeres Objekt. `pendingChangesAll` wird dann nicht aufgerufen.
- Nicht gewählt (`null`): `calendar.events` wie bei `"calendar"`, damit die Oberfläche weiß, ob es etwas anzubieten gibt; beide `changes` leer.
- `"off"`: alles leer, keine Auswertung der übrigen Profile.
- `calendar.remaining = remainingInCalendar(calendarStates, today)`, bei jedem Ziel.
- Leere `changes` sind je Ziel dasselbe Objekt, solange sich nichts ändert (wie heute bei `gtd.changes`).
- Die Auswertung der Empfehlungen aller Profile geschieht einmal und speist beide Wege. Die Sonderregel „die öffentliche Fassung wertet nur das angezeigte Profil aus“ entfällt; sie gilt jetzt für Ziel `"off"` in beiden Fassungen.
- `loadAll` lädt die Kalender-Stände mit; `restore` lässt sie stehen und behält `reminderTarget` des Geräts, wenn die Sicherung keins hat.

- [ ] **Step 1: Tests schreiben**

`AppData.test.tsx` (mit `renderWithData` und `seed` aus `@/test/helpers`):

```ts
it("ohne reminderTarget und mit Adresse gilt GTD, und es steht dasselbe an wie vor dem Update", …)
// seed: Person, Einstellungen mit gtdUrl, GTD-Stand mit allen aktuellen refs und Hashes
// → reminderTarget "gtd", gtd.changes.upserts [] und cancels []

it("bei Ziel Kalender ruht das GTD: keine Erinnerungen, keine Rückzüge", …)
// derselbe Stand, reminderTarget "calendar" → gtd.changes { upserts: [], cancels: [] },
// calendar.changes.add enthält die Termine

it("zurück auf GTD steht nur an, was sich geändert hat", …)

it("bei Ziel Kalender sind Termine aller Profile neu, sortiert nach Tag", …)
it("markCalendarExported merkt sich die Termine, danach ist nichts mehr neu", …)
it("markCalendarExported wirft, wenn das Speichern scheitert, und alles bleibt neu", …)
it("nach einer eingetragenen Impfung steht der Termin unter remove; markCalendarRemoved nimmt ihn heraus", …)
it("ohne Wahl gibt es Termine, aber keine Änderungen", …)
it("bei Aus gibt es weder Termine noch Änderungen", …)
it("remaining zählt die Termine im Kalender auch bei anderem Ziel", …)
it("Wiederherstellen behält die Kalender-Stände", …)
it("Wiederherstellen behält das Ziel des Geräts, wenn die Sicherung keins kennt", …)
it("Wiederherstellen übernimmt das Ziel aus der Sicherung", …)
```

`publicEdition.test.tsx`: Der Test „die öffentliche Fassung wertet nur das angezeigte Profil aus“ wird ersetzt durch:

```ts
it("in der öffentlichen Fassung zählt reminderTarget gtd als nicht gewählt", …)
it("die öffentliche Fassung berechnet bei Ziel Kalender Termine für alle Profile", …)
it("bei Ziel Aus wertet die App nur das angezeigte Profil aus", …)
```

Der Test „der Stummel liefert keine Erinnerungen und übergibt nichts“ prüft zusätzlich `gtdFeature.available === false`.

`saveFile.test.ts`:

```ts
it("gibt die Adresse nach revokeAfterMs frei", …)   // vi.useFakeTimers, revokeObjectURL erst nach 60_000
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app/data src/app/publicEdition.test.tsx src/lib`
Expected: FAIL, Felder und Aktionen fehlen

- [ ] **Step 3: Umsetzen**

`AppData.tsx` importiert `remindersFor` aus `@/core/reminders/reminders` für den Kalender und nutzt für das GTD weiter `gtdFeature.remindersFor`. Die Aktionen folgen dem Muster von `markHandedOver`.

- [ ] **Step 4: Tests laufen lassen**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/lib/saveFile.test.ts
git commit -F - -- src/app/data src/app/gtd/featureTypes.ts src/app/gtd/feature.ts src/app/gtd/feature.public.ts src/app/publicEdition.test.tsx src/lib/saveFile.ts src/lib/saveFile.test.ts <<'EOF'
feat: compute reminders for the chosen target in both editions
EOF
```

### Task 7: Seite, Hinweis und Angebot

**Files:**
- Create: `src/app/calendar/CalendarScreen.tsx`, `src/app/calendar/CalendarBanner.tsx`, `src/app/calendar/ReminderBanner.tsx`
- Modify: `src/app/App.tsx` (Route `/kalender`), `src/app/overview/OverviewScreen.tsx`, `src/app/entry/EntryForm.tsx`, `src/app/gtd/GtdScreen.tsx`, `src/texts.ts`
- Test: `src/app/calendar/CalendarScreen.test.tsx`, `src/app/calendar/ReminderBanner.test.tsx`, `src/app/gtd/GtdScreen.test.tsx`, `src/app/overview/OverviewScreen.test.tsx`

**Interfaces:**
- Consumes: `AppData.reminderTarget`, `AppData.calendar`, die beiden Aktionen, `buildIcs`, `ICS_FILE_NAME`, `ICS_MIME`, `saveFile`.
- Produces:
  - `CalendarScreen` unter `#/kalender`, in beiden Fassungen.
  - `ReminderBanner({ offer }: { offer?: boolean })`: Ziel `"gtd"` → `<gtdFeature.Banner />`; `"calendar"` → `<CalendarBanner />`; nicht gewählt, `offer` gesetzt und `calendar.events.length > 0` → die Angebotszeile; sonst nichts. Übersicht mit `offer`, Eingabeformular ohne. Beide ersetzen damit `<gtdFeature.Banner />`.

Texte (`T.calendar`):

```ts
pending: (n: number) =>
  n === 1 ? "1 Änderung für deinen Kalender" : `${n} Änderungen für deinen Kalender`,
open: "In den Kalender übernehmen",
offer: "An Impfungen erinnern lassen?",
screen: {
  title: "In den Kalender übernehmen",
  add: "Neu für deinen Kalender",
  save: "Kalenderdatei speichern",
  help: "Auf dem iPhone öffnet sich der Kalender: Tippe dort auf „Alle hinzufügen“. Auf anderen Geräten öffnest du die gespeicherte Datei mit deiner Kalender-App. Klappt das nicht, importiere sie am PC in deinen Kalender.",
  saved: "Die Datei ist gespeichert. Die Termine gelten jetzt als übernommen.",
  remove: "Nicht mehr nötig",
  removeIntro: "Diese Termine sind erledigt oder haben einen neuen Tag. Lösche sie in deinem Kalender.",
  removed: "Im Kalender gelöscht",
  removedDone: "Gemerkt. Diese Termine nennt ImpfPass nicht mehr.",
  upToDate: "Dein Kalender ist auf dem neuesten Stand.",
  resend: "Hat die Übernahme im Kalender nicht geklappt? Dann speichere alle Erinnerungen noch einmal. Das iPhone erkennt vorhandene Termine, andere Kalender legen sie vielleicht doppelt an.",
  resendSave: "Alle noch einmal speichern",
  tomorrow: "morgen",
  notTarget: "Erinnerungen gehen im Moment nicht in den Kalender. Das stellst du in den Einstellungen um.",
  toSettings: "Zu den Einstellungen",
},
```

`TG.gtd.screen.notTarget`: „Erinnerungen gehen im Moment nicht ans GTD. Das stellst du in den Einstellungen um.“

Verhalten der Seite:

- Ziel nicht `"calendar"`: Überschrift, `notTarget`, Link `toSettings` auf `/einstellungen`.
- Abschnitt „Neu“ nur bei `changes.add.length > 0`: Liste mit Titel und Tag (`formatDate(date, "day")`, für `addDays(today, 1)` das Wort „morgen“), Knopf `save`, darunter `help`.
- `save`: `buildIcs(changes.add, new Date())` als `File` mit `ICS_FILE_NAME` und `ICS_MIME`, `saveFile(file, { preferShare: false, revokeAfterMs: 60_000 })`, dann `markCalendarExported(changes.add)`, dann Meldung `saved` (`role="status"`). Scheitert das Merken: `ErrorAlert` mit `T.common.saveFailed`.
- Abschnitt „Nicht mehr nötig“ nur bei `changes.remove.length > 0`: `removeIntro`, Liste mit Titel und Tag, Knopf `removed` → `markCalendarRemoved(uids)`, Meldung `removedDone`.
- Nichts offen und `events.length > 0`: `upToDate`, `resend`, Knopf `resendSave` (Datei mit allen `events`, danach `markCalendarExported(events)`), darunter `help`.
- Nichts offen und keine Termine: nur `upToDate`.
- `GtdScreen`: Ist `reminderTarget !== "gtd"`, zeigt die Seite nur `TG.gtd.screen.notTarget` und den Link zu den Einstellungen.

- [ ] **Step 1: Tests schreiben**

`CalendarScreen.test.tsx` (`saveFile` über `vi.mock("@/lib/saveFile")`):

```ts
it("listet neue Termine mit Titel und Tag", …)
it("ein Termin von morgen heißt morgen", …)
it("Speichern gibt eine Datei mit genau den neuen Terminen als Download aus", …)
// saveFile mit File name "impfpass-erinnerungen.ics", type "text/calendar;charset=utf-8",
// Optionen { preferShare: false, revokeAfterMs: 60000 }; der Text der Datei enthält je neuem
// Termin eine UID-Zeile und keine weitere
it("nach dem Speichern steht die Bestätigung da, und die Liste ist leer", …)
it("scheitert das Merken, erscheint die Fehlermeldung, und die Termine bleiben neu", …)
it("listet Termine, die nicht mehr nötig sind, und nimmt sie nach der Bestätigung heraus", …)
it("gibt es nur Wegfallendes, fehlt der Knopf zum Speichern", …)
it("ist alles übernommen, lässt sich alles noch einmal speichern", …)
it("ohne Erinnerungen steht nur da, dass der Kalender aktuell ist", …)
it("bei anderem Ziel führt die Seite zu den Einstellungen", …)
```

`ReminderBanner.test.tsx`:

```ts
it("Ziel Kalender mit 2 neuen und 1 wegfallenden Termin: 3 Änderungen für deinen Kalender", …)
it("Ziel Kalender ohne Änderungen: nichts", …)
it("Ziel GTD: der GTD-Hinweis wie bisher", …)
it("Aus: nichts", …)
it("ohne Wahl und mit offer: die Zeile An Impfungen erinnern lassen? führt zu den Einstellungen", …)
it("ohne Wahl und ohne offer: nichts", …)
it("ohne Wahl und ohne Erinnerungen (Profil unter 18): nichts", …)
```

`GtdScreen.test.tsx`: `it("bei anderem Ziel führt die Seite zu den Einstellungen", …)`. Die vorhandenen Tests setzen eine Adresse und gelten damit weiter als Ziel GTD.

`OverviewScreen.test.tsx`: `it("zeigt bei Ziel Kalender den Kalender-Hinweis", …)`.

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app/calendar src/app/gtd src/app/overview`
Expected: FAIL, Module fehlen

- [ ] **Step 3: Umsetzen**

Aufbau und Klassen wie `GtdScreen` und `GtdBanner`. Die Angebotszeile ist ein einfacher unterstrichener Link ohne Rahmen, mindestens 44 px hoch, Ziel `/einstellungen`. Die Route `/kalender` steht in `App.tsx` ohne Bedingung.

- [ ] **Step 4: Tests laufen lassen**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/app/calendar
git commit -F - -- src/app/calendar src/app/App.tsx src/app/overview/OverviewScreen.tsx src/app/overview/OverviewScreen.test.tsx src/app/entry/EntryForm.tsx src/app/gtd/GtdScreen.tsx src/app/gtd/GtdScreen.test.tsx src/texts.ts <<'EOF'
feat: add the calendar page and the hints for each target
EOF
```

### Task 8: Einstellungen und übrige Oberfläche

**Files:**
- Create: `src/app/settings/RemindersSection.tsx`
- Modify: `src/app/settings/SettingsScreen.tsx`, `src/app/gtd/GtdSettingsSection.tsx`, `src/app/gtd/featureTypes.ts`, `src/app/gtd/feature.ts`, `src/app/gtd/feature.public.ts`, `src/app/profiles/ProfilesSection.tsx`, `src/texts.ts`
- Test: `src/app/settings/SettingsScreen.test.tsx`, `src/app/settings/InfoScreen.test.tsx`, `src/app/publicEdition.test.tsx`, Test der Profile (dort, wo der Dialog „Profil löschen“ heute geprüft wird)

**Interfaces:**
- Consumes: `AppData.reminderTarget`, `AppData.calendar.remaining`, `actions.saveSettings`.
- Produces:
  - `GtdFeature.targetLabel: string | null` (`TG.settings.targetLabel` = „GTD“, im Stummel `null`).
  - `GtdFeature.SettingsSection` rendert nur noch Adressformular und Link, ohne `Section` und Überschrift. `TG.settings.title` entfällt.

Texte:

```ts
// T.settings
target: "Wohin sollen Erinnerungen gehen?",
targetOff: "Aus",
targetCalendar: "Kalender",
calendarHelp: "Die Erinnerungen kommen als Kalenderdatei (.ics) in den Kalender deines Handys. ImpfPass merkt sich, was schon drin ist.",
calendarRemaining: (n: number) =>
  n === 1
    ? "In deinem Kalender steht noch 1 Termin von ImpfPass. Er bleibt dort, bis du ihn löschst."
    : `In deinem Kalender stehen noch ${n} Termine von ImpfPass. Sie bleiben dort, bis du sie löschst.`,
// T.calendar
profileDeleteNote: "Die Kalender-Termine dieses Profils nennt ImpfPass danach zum Löschen.",
// T.info.privacy
"Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung oder einer Kalenderdatei.",
// TG.privacy
"Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung, einer Kalenderdatei oder bei der Übergabe ans GTD.",
```

Verhalten des Abschnitts „Erinnerungen“ (Reihenfolge wie in der Skizze der Spec):

- Frage `target` als Beschriftung, darunter `ChoiceGroup` mit „Aus“, „Kalender“ und, wenn `gtdFeature.targetLabel` da ist, dessen Text. Wert ist `reminderTarget`; ohne Wahl ist nichts markiert. Ein Tipp speichert sofort `settings.reminderTarget`. Die Auswahl ist nicht `clearable`.
- Darunter Vorlauf und Saison-Tag, bei jeder Wahl, unverändert.
- Ziel `"calendar"`: `calendarHelp` und eine Zeile mit `LINK_CLASS` „In den Kalender übernehmen“ nach `/kalender`.
- Ziel `"gtd"`: `gtdFeature.SettingsSection` mit `ready` und `resetKey` wie heute.
- Ziel nicht `"calendar"` und `calendar.remaining > 0`: `calendarRemaining(n)` unter der Wahl.
- `SettingsScreen` zeigt den früheren eigenen Abschnitt „GTD-Übergabe“ nicht mehr.
- Dialog „Profil löschen“: bei Ziel `"gtd"` `gtdFeature.profileDeleteNote`, bei `"calendar"` `T.calendar.profileDeleteNote`, sonst kein Zusatz.

- [ ] **Step 1: Tests schreiben**

`SettingsScreen.test.tsx`:

```ts
it("ohne Wahl ist keine Möglichkeit markiert, Vorlauf und Saison-Tag sind da", …)
it("ein Tipp auf Kalender speichert das Ziel und zeigt Erklärung und Link", …)
it("bei GTD stehen Adressfeld und Link unter der Wahl, ohne eigene Überschrift", …)
it("mit gespeicherter Adresse und ohne Wahl ist GTD markiert", …)
it("bei Aus steht nur die Wahl mit Vorlauf und Saison-Tag da", …)
it("nach dem Wechsel weg vom Kalender nennt der Abschnitt die Termine, die dort bleiben", …)  // Singular und Plural
it("scheitert das Speichern der Wahl, erscheint die Fehlermeldung", …)
```

`publicEdition.test.tsx`:

```ts
it("die öffentliche Fassung bietet nur Aus und Kalender an", …)
it("eine wiederhergestellte Sicherung mit Ziel gtd zeigt kein GTD und bietet Erinnerungen wieder an", …)
it("#/kalender gibt es auch in der öffentlichen Fassung", …)
```

`InfoScreen.test.tsx`: Der Datenschutz-Satz nennt die Kalenderdatei.

Profile: Der Zusatz im Dialog „Profil löschen“ für Ziel GTD, Ziel Kalender und ohne Ziel.

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app`
Expected: FAIL

- [ ] **Step 3: Umsetzen**

`RemindersSection` zieht aus `SettingsScreen.tsx` in die eigene Datei um und wächst um die Wahl.

- [ ] **Step 4: Tests laufen lassen**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün; der öffentliche Build bricht nicht mit „enthält Teile der eigenen Fassung“ ab.

```bash
git add src/app/settings/RemindersSection.tsx
git commit -F - -- src/app/settings src/app/gtd src/app/profiles src/app/publicEdition.test.tsx src/texts.ts <<'EOF'
feat: choose where reminders go in the settings
EOF
```

### Task 9: Wiki, README, Regeln, Entwicklungsnotiz

**Files:**
- Modify: `docs/wiki/Bedienung.md`, `docs/wiki/Using-ImpfPass.md`, `docs/wiki/Home.md`, `docs/wiki/Zweck.md`, `docs/wiki/Purpose.md`, `README.md`, `CLAUDE.md`
- Create: `docs/dev-log/2026-12-13-kalender-export.md`

- [ ] **Step 1: Wiki und README schreiben**

- `Bedienung.md`: Abschnitt `### Erinnerungen im Kalender`; `Using-ImpfPass.md`: `### Calendar reminders`. Inhalt: Ziel in den Einstellungen wählen; Seite „In den Kalender übernehmen“; auf dem iPhone „Alle hinzufügen“; was „Nicht mehr nötig“ bedeutet; der Kalender ändert vorhandene Termine nicht, deshalb löscht man selbst; geprüft mit dem iPhone-Kalender, auf anderen Geräten Datei mit der Kalender-App öffnen oder am PC importieren; die Datei bleibt auf dem Gerät.
- `Home.md`: je ein Satz auf Deutsch und Englisch mit Link auf den Abschnitt. `Zweck.md` und `Purpose.md`: ein Listenpunkt.
- `README.md`: ein Absatz auf Deutsch und einer auf Englisch.
- Kein Bild nötig.

- [ ] **Step 2: `CLAUDE.md` ergänzen**

- Ordner: `src/core/reminders/`, `src/core/calendar/`, `src/app/calendar/`.
- Regel zur `ref`: steht jetzt in `src/core/reminders/reminders.ts`.
- Neue Regel: Die `UID` eines Kalendertermins entsteht aus `ref` und Erinnerungstag (`calendarUid` in `src/core/calendar/events.ts`) und ändert sich nie, sonst gelten alle Termine im Kalender als weggefallen. Der iPhone-Kalender ändert einen Termin mit bekannter `UID` nicht.
- Neue Regel: Die Kalender-Stände (`calendarStates`) kommen wie die GTD-Stände nicht in die Sicherung und bleiben beim Wiederherstellen stehen. `Settings.reminderTarget` kommt in die Sicherung; fehlt es dort, bleibt der Wert des Geräts.
- Datenbank Version 2.

- [ ] **Step 3: Entwicklungsnotiz schreiben**

Abschnitte wie in `docs/dev-log/2026-12-07-familienprofile.md`: Anlass, Test auf dem iPhone (Tabelle aus der Spec), Aufbau, Festlegungen dieses Plans. Unter `## Offen`:

- Test am echten iPhone, sobald `/mein/` den Stand hat: Datei aus der App vom Home-Bildschirm übernehmen, Vorschau länger als eine Minute offen lassen, danach eine Impfung eintragen und „Nicht mehr nötig“ prüfen.
- Release 1.3.0 mit Notizen auf Deutsch und Englisch.

- [ ] **Step 4: Gate und Commit**

Run: `npm run lint && npm run typecheck && npm test && npm run build`
Expected: alles grün, auch die Prüfung der Wiki-Links

```bash
git add docs/dev-log/2026-12-13-kalender-export.md
git commit -F - -- docs/wiki README.md CLAUDE.md docs/dev-log/2026-12-13-kalender-export.md <<'EOF'
docs: describe calendar reminders
EOF
```

- [ ] **Step 5: Im Browser ansehen**

Dev-Server starten (`npm run dev`, läuft als eigene Fassung) und prüfen: Einstellungen mit jeder Wahl, Seite `#/kalender` mit neuen und wegfallenden Terminen, Hinweis in der Übersicht, schmale Ansicht 375 px, dunkles Design. Die heruntergeladene Datei öffnen und mit dem erwarteten Aufbau vergleichen.

Nach Task 9 geht der Zweig erst nach dem Ja des Users nach `main` und zu GitHub. Der Test am iPhone und die Release folgen danach, jeweils nach seinem Ja.
