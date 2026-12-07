# Familienprofile – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine ImpfPass-App führt mehrere erwachsene Profile, wechselt über den Namen im Kopf, gibt Profile als Datei weiter und führt übernommene Profile mit Vorschau zusammen; in der eigenen Fassung gehen die Erinnerungen aller Profile mit Namen ins GTD.

**Architecture:** Der Kern bekommt drei reine Bausteine: das Format der Profil-Datei (`src/core/formats/profiles.ts`), die Regeln des Zusammenführens (`src/core/profiles/merge.ts`) und den GTD-Vergleich über alle Personen (`src/core/gtd/handover.ts`). `AppData` hält künftig alle Personen mit ihren Impfungen und Entscheidungen, zeigt eine davon (`Settings.activePersonId`) und rechnet die GTD-Erinnerungen über alle. Die Oberfläche bekommt den Wechsel im Kopf (`Shell`), den Abschnitt „Profile“ in den Einstellungen und drei Seiten unter `#/profile/…`.

**Tech Stack:** React 19, TypeScript, Tailwind 4, shadcn/Radix (`radix-ui`), lucide-react, wouter mit Hash-Routing, idb, zod 4, Vitest 4 mit jsdom und fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-07-familienprofile-design.md` (freigegeben 2026-12-07, Commit f085b39)

## Global Constraints

- Alle Regeln aus `CLAUDE.md` gelten: TDD, vor jedem Commit `npm run lint && npm run typecheck && npm test && npm run build` grün, sichtbare Texte nur in `src/texts.ts`, Bezeichner englisch, keine neuen Abhängigkeiten.
- Commits nur mit ausdrücklichen Pfaden: neue Dateien vorher `git add`, dann `git commit -F - -- <pfade>`. Nachricht `feat:`/`fix:`/`docs:` auf Englisch, **ohne** `Co-Authored-By`-Zeile. Autor `github@teitzel.de` steht in der lokalen Repo-Konfiguration.
- Arbeitszweig `familienprofile` im Repo `C:\Dev\ImpfPass`, angelegt von `main` (f085b39 oder neuer). Nach `main` und zu GitHub geht er erst nach dem Ja des Users. Push, Tag und Release nur nach seinem ausdrücklichen Ja.
- Die `ref` einer GTD-Erinnerung ändert sich nie (`refOf` in `src/core/gtd/reminders.ts` bleibt unberührt). Der Name der Person kommt nur in den Titel.
- GTD-Texte nur in `TG`, gelesen nur in `src/app/gtd/` und `src/core/gtd/` (`src/core/boundaries.test.ts`). Kein „GTD“ in `T`, sonst scheitert der öffentliche Build (`vite/editionCheck.ts`).
- Kein neuer IndexedDB-Store und keine neue Datenbankversion. Neu sind nur optionale Felder: `Person.updatedAt?: string`, `Settings.activePersonId?: string`.
- Das Format der Sicherung (`impfpass-backup`, Version 1) bleibt. Ältere App-Versionen müssen neue Sicherungen lesen; die Schemas lassen unbekannte Felder weg, sie dürfen nicht auf `.strict()` umgestellt werden.
- Profil-Datei: `format: "impfpass-profiles"`, `version: 1`, Felder `createdAt`, `persons`, `vaccinations`, `decisions`, nie Einstellungen, Regel- oder GTD-Stand. Dateiname `impfpass-profile-JJJJ-MM-TT.json` mit dem lokalen Datum.
- Dateiauswahl ohne `accept`-Attribut (iOS graut JSON sonst teils aus), Größengrenze `MAX_BACKUP_BYTES`.
- Bestätigungen über shadcn `AlertDialog`, Dialoge über `src/components/ui/dialog.tsx`, Fehlermeldungen über `ErrorAlert`, Knöpfe und Links mindestens 44 px hoch (`min-h-11`).
- Deutsche Texte nach den Schreibregeln des Users (sachlich, keine Werbesprache, sparsame Gedankenstriche). Die Anrede mit „du“ bleibt.

## Review Focus

1. Bestehende Installation mit einer Person und ohne `activePersonId`: Nach dem Update zeigt die App dieselbe Person, alle Daten sind da, und die `ref`s ihrer Erinnerungen sind dieselben wie vorher. Tests in Task 4 und Task 5.
2. Import eines vorhandenen Profils, bei dem eine Impfung auf dem Handy neuer ist als in der Datei: Die Impfung des Handys bleibt. Impfungen, die nur auf dem Handy stehen, bleiben ebenfalls. Test in Task 3.
3. Doppelt eingetragene Impfung, beide Handys importieren in beliebiger Reihenfolge: Am Ende haben beide denselben Eintrag mit derselben Kennung. Test in Task 3.
4. Das angezeigte Profil wird gelöscht: Die App zeigt das zuerst angelegte der übrigen. In der eigenen Fassung stehen die schon übergebenen Erinnerungen des Gelöschten als Rückzug an, und nach der Übergabe verschwindet sein GTD-Stand. Test in Task 5.
5. Wiederherstellen einer Sicherung, in der ein Profil mit GTD-Stand fehlt: Seine Erinnerungen stehen als Rückzug an, die der übrigen Profile gelten nicht als neu. Test in Task 5.

---

### Task 1: Datenmodell und Speicher

**Files:**
- Modify: `src/core/model.ts` (`interface Person`, `interface Settings`)
- Modify: `src/core/formats/schemas.ts` (`personSchema`, `settingsSchema`)
- Modify: `src/core/storage/repository.ts`
- Test: `src/core/storage/repository.test.ts`, `src/core/formats/backup.test.ts`

**Interfaces:**
- Produces:
  - `Person.updatedAt?: string` (Zeitstempel wie `createdAt`), `Settings.activePersonId?: string`
  - `interface ProfileWrites { persons: Person[]; vaccinations: Vaccination[]; deleteVaccinationIds: string[]; decisions: Decision[] }` (exportiert aus `repository.ts`)
  - `Repository.deletePerson(personId: string): Promise<void>`: löscht in einer Transaktion Person, ihre Impfungen (Index `byPerson`), ihre Entscheidungen und ihren Regel-Stand. Der GTD-Stand bleibt.
  - `Repository.applyProfileWrites(w: ProfileWrites): Promise<void>`: alle Schreibvorgänge in einer Transaktion, alle oder keiner (Muster wie `addVaccinations` mit `tx.abort()` bei synchronem Fehler).
  - `Repository.getAllGtdStates(): Promise<GtdState[]>`: unlesbare Einträge fallen weg (wie `getGtdState`).
  - `Repository.updateGtdStates(put: GtdState[], remove: string[]): Promise<void>`: eine Transaktion; `remove` sind `personId`s.
  - `replaceAll` leert `gtdStates` nicht mehr. Alle übrigen Stores leert es wie bisher.

- [ ] **Step 1: Arbeitszweig anlegen**

Run: `git switch -c familienprofile`
Expected: `Switched to a new branch 'familienprofile'`

- [ ] **Step 2: Tests schreiben**

`repository.test.ts`:

```ts
it("deletePerson löscht Person, Impfungen, Entscheidungen und Regel-Stand, nicht den GTD-Stand", …)
// seed: zwei Personen p1, p2 mit je einer Impfung, Entscheidung und Regel-Stand, GTD-Stand für p1
// nach deletePerson("p1"): getPersons() nur p2; getVaccinations("p1") leer, ("p2") eine;
// getDecisions("p1") leer; getRuleState("p1") null; getGtdState("p1") nicht null

it("applyProfileWrites schreibt alles in einer Transaktion", …)
// persons + vaccinations + deleteVaccinationIds + decisions; danach genau dieser Stand

it("applyProfileWrites schreibt nichts, wenn ein Eintrag scheitert", …)
// eine Impfung ohne id in `vaccinations` → wirft; vorher gespeicherte Person unverändert,
// keine der übrigen Impfungen gespeichert

it("getAllGtdStates liefert alle lesbaren Stände", …)
it("updateGtdStates speichert und entfernt in einem Zug", …)

it("replaceAll behält die GTD-Stände", …)
// GTD-Stand für p1 und p9 speichern, replaceAll mit nur p1 → getAllGtdStates() enthält beide
```

`backup.test.ts`:

```ts
it("eine Sicherung behält updatedAt der Person und activePersonId", …)
// createBackup → serializeBackup → parseBackup; beide Felder sind wieder da
```

- [ ] **Step 3: Tests laufen lassen**

Run: `npx vitest run src/core/storage/repository.test.ts src/core/formats/backup.test.ts`
Expected: FAIL (Methoden fehlen, Felder werden vom Schema entfernt, GTD-Stand fehlt nach `replaceAll`)

- [ ] **Step 4: Felder, Schemas und Repository umsetzen**

`personSchema` bekommt `updatedAt: timestampSchema.optional()`, `settingsSchema` bekommt `activePersonId: z.string().min(1).optional()`. Den Kommentar über `replaceAll` anpassen: Der GTD-Stand beschreibt, was im GTD steht, und bleibt deshalb (Spec, „GTD-Übergabe“).

- [ ] **Step 5: Tests laufen lassen**

Run: `npx vitest run src/core/storage/repository.test.ts src/core/formats/backup.test.ts`
Expected: PASS

- [ ] **Step 6: Gate und Commit**

```bash
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/core/model.ts src/core/formats/schemas.ts src/core/storage/repository.ts src/core/storage/repository.test.ts src/core/formats/backup.test.ts <<'EOF'
feat: store data for several profiles and keep the GTD state on restore
EOF
```

---

### Task 2: Format der Profil-Datei

**Files:**
- Create: `src/core/formats/profiles.ts`
- Modify: `src/core/formats/backup.ts` (neuer Fehlercode, `hasUnknownDisease` exportieren)
- Modify: `src/texts.ts` (`T.backup.errors.profileFile`, neuer Block `T.profiles.errors`)
- Test: `src/core/formats/profiles.test.ts`, `src/core/formats/backup.test.ts`

**Interfaces:**
- Consumes: `BackupData` aus `repository.ts`, `parseBackup`, `MAX_BACKUP_BYTES` aus `backup.ts`
- Produces (alle aus `profiles.ts`):
  - `PROFILES_FORMAT = "impfpass-profiles"`, `PROFILES_VERSION = 1`
  - `interface ProfileData { persons: Person[]; vaccinations: Vaccination[]; decisions: Decision[] }`
  - `interface ProfileFile extends ProfileData { format; version; createdAt: string }`
  - `createProfileFile(data: BackupData, personIds: string[], now: Date): ProfileFile`: nur die gewählten Personen und deren Impfungen und Entscheidungen, Reihenfolge der Personen wie in `data`.
  - `serializeProfileFile(f: ProfileFile): string` (JSON mit Einrückung 2)
  - `profileFileName(now: Date): string` → `impfpass-profile-${todayISO(now)}.json`
  - `parseProfileSource(text: string): ProfileData`: liest eine Profil-Datei oder eine Sicherung. Bei einer Sicherung kommen nur `persons`, `vaccinations`, `decisions` zurück. Impfungen und Entscheidungen ohne Person in der Datei fallen weg.
  - `class ProfileFileError extends Error { code: "notProfiles" | "tooNew" | "corrupt" }`, Meldung aus `T.profiles.errors[code]`
  - `BackupErrorCode` bekommt `"profileFile"`: `parseBackup` wirft ihn, wenn `format === PROFILES_FORMAT`.

- [ ] **Step 1: Tests schreiben**

`profiles.test.ts`:

```ts
it("die Datei enthält nur die gewählten Profile mit ihren Impfungen und Entscheidungen", …)
it("die Datei enthält keine Einstellungen", () => {
  const f = createProfileFile(dataWith({ gtdUrl: "https://gtd.example/x", activePersonId: "p1" }), ["p1"], NOW);
  const text = serializeProfileFile(f);
  expect(text).not.toContain("gtd.example");
  expect(text).not.toContain("activePersonId");
  expect(f).not.toHaveProperty("settings");
});
it("liest eine Profil-Datei wieder ein", …)            // Rundreise
it("liest auch eine Sicherung, ohne deren Einstellungen", …)
it("lässt Impfungen und Entscheidungen ohne Person weg", …)
it("meldet notProfiles für fremdes JSON und für Text, der kein JSON ist", …)
it("meldet tooNew für eine höhere Version und für unbekannte Krankheiten", …)
it("meldet corrupt, wenn ein Pflichtfeld fehlt", …)
it("der Dateiname nennt das lokale Datum", () =>
  expect(profileFileName(new Date("2026-12-07T23:30:00Z"))).toBe("impfpass-profile-2026-12-08.json"));
```

`backup.test.ts`:

```ts
it("eine Profil-Datei ist keine Sicherung und sagt, wo sie hingehört", () => {
  expect(() => parseBackup(serializeProfileFile(file))).toThrow(T.backup.errors.profileFile);
});
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/formats/profiles.test.ts src/core/formats/backup.test.ts`
Expected: FAIL (Modul fehlt)

- [ ] **Step 3: Format und Texte umsetzen**

Schema der Datei aus den vorhandenen `personSchema`, `vaccinationSchema`, `decisionSchema`. Texte:

```ts
// T.backup.errors
profileFile: "Diese Datei enthält Profile, keine Sicherung. Übernimm sie unter Einstellungen, Profile, mit „Profile übernehmen“.",
// T.profiles.errors
notProfiles: "Diese Datei enthält weder Profile noch eine Sicherung von ImpfPass.",
tooNew: "Diese Datei stammt aus einer neueren Version von ImpfPass. Bitte aktualisiere die App.",
corrupt: "Die Datei ist beschädigt und kann nicht gelesen werden.",
```

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core/formats/profiles.test.ts src/core/formats/backup.test.ts`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/core/formats/profiles.ts src/core/formats/profiles.test.ts
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/core/formats/profiles.ts src/core/formats/profiles.test.ts src/core/formats/backup.ts src/core/formats/backup.test.ts src/texts.ts <<'EOF'
feat: add a file format for passing profiles to another phone
EOF
```

---

### Task 3: Regeln des Zusammenführens

**Files:**
- Create: `src/core/profiles/merge.ts`
- Test: `src/core/profiles/merge.test.ts`

**Interfaces:**
- Consumes: `ProfileData` (Task 2), `ProfileWrites` (Task 1), `isPossibleDuplicate` aus `src/core/import/duplicates.ts`
- Produces:

```ts
export interface DuplicatePair { incoming: Vaccination; local: Vaccination }
export interface ProfilePlan {
  person: Person;              // aus der Datei
  isNew: boolean;
  personNewer: boolean;        // nur bei !isNew: Datei-Person ist neuer
  sameNameAs: Person | null;   // nur bei isNew: vorhandenes Profil mit gleichem Namen (getrimmt) und Geburtsdatum
  added: Vaccination[];        // ohne Treffer und nicht doppelt; enthält `ambiguous`
  changed: Vaccination[];      // Treffer über id, Datei neuer
  duplicates: DuplicatePair[]; // eindeutige Paare
  ambiguous: Vaccination[];    // passt zu mehreren vorhandenen oder teilt den Kandidaten mit anderen
  decisions: Decision[];       // neu oder neuer
}
export interface ImportChoice { personIds: string[]; keepBoth: string[] } // keepBoth: ids aus der Datei
export function planProfileImport(local: ProfileData, incoming: ProfileData): ProfilePlan[]
export function hasChanges(plan: ProfilePlan): boolean
export function profileWrites(plans: ProfilePlan[], choice: ImportChoice): ProfileWrites
```

Regeln (Spec, „Regeln des Zusammenführens“): Zeitpunkt der Person ist `updatedAt ?? createdAt`. Impfung: Treffer über `id`, neueres `updatedAt` gewinnt, Gleichstand die vorhandene. Entscheidung: Treffer über `personId` und `recommendationId`, neueres `at` gewinnt. Doppelt: Impfung der Datei ohne Treffer, die nach `isPossibleDuplicate` zu genau einer Impfung derselben Person auf dem Handy ohne Treffer in der Datei passt, und diese passt zu keiner zweiten aus der Datei. Zusammengelegt: Inhalt des Eintrags mit dem neueren `updatedAt` (Gleichstand: der vorhandene), `id` die kleinere der beiden (Stringvergleich), `createdAt` das frühere, `personId` die der Datei. Ist die kleinere `id` nicht die vorhandene, kommt die vorhandene in `deleteVaccinationIds`. Ist das Ergebnis gleich dem vorhandenen Eintrag, wird nichts geschrieben.

- [ ] **Step 1: Tests schreiben**

```ts
it("ein unbekanntes Profil kommt mit allen Impfungen und Entscheidungen neu dazu", …)
it("ein Profil mit gleichem Namen und Geburtsdatum, aber anderer Kennung, kommt neu dazu und nennt das vorhandene", …)
it("eine neuere Impfung aus der Datei ersetzt die vorhandene", …)
it("eine neuere Impfung auf dem Handy bleibt", …)             // Review Focus 2
it("bei gleichem Zeitpunkt bleibt die vorhandene Impfung", …)
it("Impfungen, die nur auf dem Handy stehen, bleiben", …)     // profileWrites löscht sie nicht
it("die neuere Person gewinnt, ohne updatedAt zählt createdAt", …)
it("die neuere Entscheidung gewinnt, vorhandene ohne Gegenstück bleiben", …)
it("eine doppelt eingetragene Impfung wird zusammengelegt", …)
// Handy: a (id "b-…", updatedAt t1); Datei: b (id "a-…", updatedAt t2 > t1), gleiches Datum, Grippe
// writes.vaccinations = [{ ...b-Inhalt, id: "a-…", createdAt: frühere }], deleteVaccinationIds = ["b-…"]
it("zwei Handys landen in beliebiger Reihenfolge bei derselben Kennung", () => {
  // Review Focus 3: Handy A hat a1, Handy B hat b1 (dieselbe Impfung).
  // Ergebnis von A ← Datei(B) und von B ← Datei(A) ist derselbe Eintrag (id, Inhalt).
});
it("„beide behalten“ übernimmt die Impfung der Datei einzeln", …)  // keepBoth
it("passt eine Impfung zu mehreren, kommt sie einzeln dazu und steht in ambiguous", …)
it("nicht gewählte Profile ergeben keine Schreibvorgänge", …)
it("hasChanges ist false, wenn nichts neu oder neuer ist", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/profiles/merge.test.ts`
Expected: FAIL (Modul fehlt)

- [ ] **Step 3: `planProfileImport`, `hasChanges` und `profileWrites` in `src/core/profiles/merge.ts` umsetzen**

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core/profiles/merge.test.ts`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/core/profiles/merge.ts src/core/profiles/merge.test.ts
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/core/profiles/merge.ts src/core/profiles/merge.test.ts <<'EOF'
feat: merge imported profiles without losing local entries
EOF
```

---

### Task 4: GTD-Erinnerungen für alle Profile

**Files:**
- Modify: `src/core/gtd/reminders.ts`, `src/core/gtd/handover.ts`
- Modify: `src/app/gtd/featureTypes.ts`, `src/app/gtd/feature.ts`, `src/app/gtd/feature.public.ts`
- Modify: `src/texts.ts` (`TG.gtd.items.title`, `TG.gtd.questions.title`, neu `TG.profileDeleteNote`)
- Test: `src/core/gtd/reminders.test.ts`, `src/core/gtd/handover.test.ts`, `src/app/publicEdition.test.tsx`

**Interfaces:**
- Consumes: `GtdState`, `Repository.updateGtdStates` (Task 1, nur als Abnehmer des Ergebnisses)
- Produces:
  - `GtdReminder.personId: string` (geht nicht in `contentHash` ein)
  - `remindersFor(input: { personId; personName: string; recommendations; leadMonths; seasonDay; rulebook }): GtdReminder[]`
  - `pendingChangesAll(reminders: GtdReminder[], states: GtdState[]): GtdChanges`: bekannt ist alles aus allen Ständen; `upserts` = Erinnerungen mit anderem oder fehlendem Hash; `cancels` = bekannte `ref`s ohne aktuelle Erinnerung, sortiert.
  - `applyHandoverAll(states: GtdState[], changes: GtdChanges, at: string): { put: GtdState[]; remove: string[] }`: `upserts` landen im Stand ihrer `personId` (neu angelegt, falls keiner da ist), `cancels` werden aus dem Stand entfernt, der sie enthält. `put` enthält nur geänderte Stände mit Einträgen, `remove` die `personId`s von Ständen, die dabei leer geworden sind.
  - `pendingChanges` und `applyHandover` (für eine Person) entfallen; ihre Tests gehen in die neuen über.
  - `GtdFeature`: `pendingChanges` → `pendingChangesAll`, `applyHandover` → `applyHandoverAll`, neu `profileDeleteNote: string | null`. Stummel: `pendingChangesAll: () => ({ upserts: [], cancels: [] })`, `applyHandoverAll` wirft wie bisher, `profileDeleteNote: null`.
- Texte (Spec: Titel beginnt mit dem Namen; der User sieht den Wortlaut mit diesem Plan):

```ts
// TG.gtd.items
title: (person: string, name: string, detail: string) =>
  `${person}: Impfung gegen ${name}${detail}, Termin beim Arzt ausmachen`,
// TG.gtd.questions
title: (person: string) => `${person}: Beim nächsten Arztbesuch nach Impfungen fragen`,
// TG
profileDeleteNote: "Die Erinnerungen dieses Profils zieht die nächste GTD-Übergabe zurück.",
```

Beispiele: „Anna: Impfung gegen Tetanus, Auffrischung, Termin beim Arzt ausmachen“, „Anna: Impfung gegen Influenza, Saison 2026/27, Termin beim Arzt ausmachen“, „Anna: Impfung gegen Masern, Termin beim Arzt ausmachen“.

- [ ] **Step 1: Tests schreiben**

`reminders.test.ts`:

```ts
it("die ref hängt nicht am Namen", () => {
  // Review Focus 1: gleiche Eingabe, personName "Anna" und "Ben" → gleiche refs.
  // Außerdem: eine fest eingetragene ref aus dem bisherigen Test bleibt unverändert,
  // etwa expect(refs).toContain("ip-…") mit dem Wert, den der Test vor der Änderung liefert.
});
it("der Titel beginnt mit dem Namen der Person", () =>
  expect(r.title).toBe("Anna: Impfung gegen Tetanus, Auffrischung, Termin beim Arzt ausmachen"));
it("die Sammelaktion nennt die Person", …)
it("jede Erinnerung trägt die personId", …)
```

Bestehende Erwartungen an Titel auf den neuen Wortlaut umstellen, auch in anderen Testdateien (etwa `GtdScreen.test.tsx`, `AppData.test.tsx`), und diese Dateien in den Commit aufnehmen. Keine Erwartung an eine `ref` ändern.

`handover.test.ts`:

```ts
it("pendingChangesAll vergleicht über alle Personen", …)
it("Stände einer Person ohne Erinnerungen ergeben Rückzüge", …)   // gelöschtes Profil
it("ein geänderter Titel ergibt ein upsert mit derselben ref", …)
it("applyHandoverAll schreibt upserts in den Stand ihrer Person und legt fehlende an", …)
it("applyHandoverAll entfernt Rückzüge und meldet leere Stände in remove", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/gtd src/app/publicEdition.test.tsx`
Expected: FAIL

- [ ] **Step 3: Umsetzen.** `AppData.tsx` bleibt in diesem Task lauffähig, indem es vorübergehend `personName: person.name` übergibt und `pendingChangesAll(reminders, gtdState ? [gtdState] : [])` sowie für `markHandedOver` `applyHandoverAll` mit `repo.updateGtdStates` nutzt. Task 5 baut das ganz um.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/core/gtd src/app`
Expected: PASS (auch `GtdScreen.test.tsx` nach angepassten Titeln)

- [ ] **Step 5: Gate und Commit**

```bash
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/core/gtd/reminders.ts src/core/gtd/reminders.test.ts src/core/gtd/handover.ts src/core/gtd/handover.test.ts src/app/gtd/featureTypes.ts src/app/gtd/feature.ts src/app/gtd/feature.public.ts src/app/publicEdition.test.tsx src/app/gtd/GtdScreen.test.tsx src/app/data/AppData.tsx src/texts.ts <<'EOF'
feat: name the person in GTD reminders and compare handovers across profiles
EOF
```

---

### Task 5: Gemeinsamer Zustand für mehrere Profile

**Files:**
- Create: `src/core/profiles/active.ts`
- Modify: `src/app/data/AppData.tsx`
- Modify: `src/test/helpers.tsx` (falls `seed` oder `renderWithData` mehr brauchen)
- Test: `src/core/profiles/active.test.ts`, `src/app/data/AppData.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`deletePerson`, `applyProfileWrites`, `getAllGtdStates`, `updateGtdStates`, `exportAll`), Task 4 (`remindersFor` mit `personName`, `pendingChangesAll`, `applyHandoverAll`)
- Produces:
  - `activePerson(persons: Person[], activeId: string | undefined): Person | null` in `active.ts`: die Person mit `activeId`, sonst die mit dem frühesten `createdAt`, ohne Personen `null`.
  - `AppData.persons: Person[]` (nach `createdAt` sortiert). `person`, `vaccinations`, `decisions`, `recommendations`, `ruleState` beziehen sich auf das angezeigte Profil.
  - `AppData.gtd` über alle Profile: Erinnerungen je Person mit deren Auswertung, zusammen nach Tag sortiert wie in `remindersFor`; `changes = pendingChangesAll(reminders, gtdStates)`.
  - `actions.selectPerson(id: string): Promise<void>`: lädt den Regel-Stand der Person, zeigt sie und speichert `activePersonId`. Scheitert das Laden, wirft es, und nichts wechselt.
  - `actions.createPerson(...)`: legt zusätzlich an (statt zu ersetzen), setzt `updatedAt = createdAt` und zeigt die neue Person.
  - `actions.updatePerson(p)`: setzt `updatedAt` auf jetzt.
  - `actions.deletePerson(id: string): Promise<void>`: `repo.deletePerson`; war sie angezeigt, wird `activePerson(übrige, undefined)` angezeigt und gespeichert.
  - `actions.importProfiles(w: ProfileWrites): Promise<void>`: `repo.applyProfileWrites`, danach neu laden; zählt `restoreCount` hoch, damit Formulare der Einstellungen die neuen Angaben zeigen. Gibt es vorher keine Person, wird danach die zuerst angelegte angezeigt.
  - `actions.markHandedOver(changes)`: `applyHandoverAll(gtdStates, changes, now)`, dann `repo.updateGtdStates(put, remove)`.
  - `restore` lädt danach alle GTD-Stände neu (`replaceAll` behält sie, Task 1). `activePersonId` kommt wie die übrigen Einstellungen aus der Sicherung.

- [ ] **Step 1: Tests schreiben**

`active.test.ts`: gewählte Person; unbekannte Kennung → früheste; ohne Kennung → früheste; leer → `null`.

`AppData.test.tsx`, neuer Block `describe("mehrere Profile", …)`:

```ts
it("eine bestehende Installation zeigt nach dem Update dieselbe Person", …)   // Review Focus 1
// seed: eine Person, Settings ohne activePersonId → person.id === "p1", Impfungen da
it("zeigt die gespeicherte Person, auch wenn sie nicht die erste ist", …)
it("selectPerson wechselt Impfungen, Entscheidungen und Empfehlungen und merkt sich die Wahl", …)
// nach selectPerson("p2") und neuem Provider ist p2 angezeigt
it("selectPerson behält die Hinweise auf neue Empfehlungen der Person", …)
// Regel-Stand von p2 mit notices seeden, wechseln → ruleState.notices unverändert
it("createPerson legt ein weiteres Profil an und zeigt es", …)
it("updatePerson setzt updatedAt", …)
it("deletePerson des angezeigten Profils zeigt das zuerst angelegte der übrigen", …)   // Review Focus 4
it("nach deletePerson stehen die übergebenen Erinnerungen als Rückzug an, nach der Übergabe ist der Stand weg", …)
it("importProfiles schreibt die Profile und zeigt sie in persons", …)
it("importProfiles ohne vorhandene Person zeigt danach die zuerst angelegte", …)
it("die GTD-Erinnerungen umfassen alle Profile", …)
it("nach dem Wiederherstellen ohne ein Profil stehen dessen Erinnerungen als Rückzug an", …)   // Review Focus 5
// zwei Profile, alles übergeben (markHandedOver), restore einer Sicherung nur mit p1
// → changes.cancels = refs von p2, changes.upserts leer
it("importVaccinations landet beim angezeigten Profil", …)  // nach selectPerson("p2")
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/core/profiles/active.test.ts src/app/data/AppData.test.tsx`
Expected: FAIL

- [ ] **Step 3: Zustand umbauen.** `loadAll` liest `exportAll()`, alle GTD-Stände und den Regel-Stand der angezeigten Person. Im Zustand liegen alle Personen, Impfungen und Entscheidungen; die Listen des angezeigten Profils entstehen per `useMemo`. Den Doc-Kommentar „Phase 1 zeigt genau eine Person“ ersetzen. Der Abgleich des Regel-Stands bleibt an die angezeigte Person gebunden.

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/app src/core/profiles`
Expected: PASS, auch alle bisherigen Tests der Seiten

- [ ] **Step 5: Gate und Commit**

```bash
git add src/core/profiles/active.ts src/core/profiles/active.test.ts
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/core/profiles/active.ts src/core/profiles/active.test.ts src/app/data/AppData.tsx src/app/data/AppData.test.tsx src/test/helpers.tsx <<'EOF'
feat: keep several profiles in the app state and show one at a time
EOF
```

---

### Task 6: Wechsel im Kopf und Profil anlegen

**Files:**
- Create: `src/app/profiles/ProfileSwitcher.tsx`, `src/app/profiles/AddProfileScreen.tsx`
- Modify: `src/app/Shell.tsx`, `src/app/App.tsx` (Route `/profile/neu`), `src/texts.ts` (Block `T.profiles`)
- Test: `src/app/profiles/ProfileSwitcher.test.tsx`, `src/app/profiles/AddProfileScreen.test.tsx`

**Interfaces:**
- Consumes: `persons`, `person`, `actions.selectPerson`, `actions.createPerson` (Task 5); `PersonFields`, `validatePerson`, `focusFirstError`, `AnswersFields`
- Produces: `ProfileSwitcher` (Knopf im Kopf samt Dialog), `AddProfileScreen` unter `#/profile/neu`
- Texte (`T.profiles`):

```ts
switchLabel: (name: string) => `Profil wechseln, angezeigt: ${name}`,
sheetTitle: "Wessen Impfpass?",
shown: "angezeigt",
add: "Profil hinzufügen",
manage: "Profile verwalten",
switchFailed: "Das Wechseln hat nicht geklappt. Bitte versuche es noch einmal.",
addTitle: "Profil hinzufügen",
addIntro: "Trag Name und Geburtsdatum der Person ein. Die Angaben bleiben auf diesem Gerät.",
create: "Profil anlegen",
```

Verhalten: Der Kopf zeigt „ImpfPass“ und daneben den Knopf mit dem Namen und `ChevronDown`, auch bei nur einem Profil. Der Dialog listet die Profile in der Reihenfolge von `persons`, das angezeigte mit Haken und unsichtbarem Text „angezeigt“. Ein anderes Profil antippen: `selectPerson`, Dialog zu, `navigate("/")`. „Profil hinzufügen“ führt zu `/profile/neu`, „Profile verwalten“ zu `/einstellungen`. Das Anlegen fragt erst Name und Geburtsdatum (Prüfung wie in der Einrichtung, Präfix `new-profile`), dann die Angaben, „Profil anlegen“ ruft `createPerson` und führt zur Übersicht; scheitert es, `ErrorAlert` mit `T.common.saveFailed`.

- [ ] **Step 1: Tests schreiben**

```ts
it("der Kopf nennt das angezeigte Profil, auch wenn es nur eins gibt", …)
// getByRole("button", { name: "Profil wechseln, angezeigt: Christa" })
it("Antippen eines anderen Profils wechselt und zeigt die Übersicht", …)
it("der Dialog markiert das angezeigte Profil", …)
it("der Dialog heißt „Wessen Impfpass?“, und nach dem Schließen steht der Fokus wieder auf dem Knopf", …)
it("„Profil hinzufügen“ öffnet das Anlegen, „Profile verwalten“ die Einstellungen", …)
it("scheitert das Wechseln, bleibt das Profil und der Dialog zeigt die Meldung", …)
it("das Anlegen prüft Name und Geburtsdatum", …)
it("nach dem Anlegen zeigt die Übersicht das neue Profil", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app/profiles`
Expected: FAIL

- [ ] **Step 3: Umsetzen**

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/app`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/app/profiles/ProfileSwitcher.tsx src/app/profiles/ProfileSwitcher.test.tsx src/app/profiles/AddProfileScreen.tsx src/app/profiles/AddProfileScreen.test.tsx
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/app/profiles/ProfileSwitcher.tsx src/app/profiles/ProfileSwitcher.test.tsx src/app/profiles/AddProfileScreen.tsx src/app/profiles/AddProfileScreen.test.tsx src/app/Shell.tsx src/app/App.tsx src/texts.ts <<'EOF'
feat: switch profiles from the header and add new ones
EOF
```

---

### Task 7: Profile in den Einstellungen, Löschen und Weitergeben

**Files:**
- Create: `src/app/profiles/ProfilesSection.tsx`, `src/app/profiles/ExportProfilesScreen.tsx`, `src/app/profiles/saveProfileFile.ts`
- Modify: `src/app/settings/SettingsScreen.tsx`, `src/app/transfer/TransferScreen.tsx`, `src/app/App.tsx` (Route `/profile/weitergeben`), `src/texts.ts`
- Test: `src/app/profiles/ProfilesSection.test.tsx`, `src/app/profiles/ExportProfilesScreen.test.tsx`, `src/app/settings/SettingsScreen.test.tsx`, `src/app/transfer/TransferScreen.test.tsx`

**Interfaces:**
- Consumes: `persons`, `vaccinations` je Profil (Anzahl über `actions.exportData()` oder den Zustand), `actions.selectPerson`, `actions.deletePerson`, `actions.exportData` (Task 5); `createProfileFile`, `serializeProfileFile`, `profileFileName` (Task 2); `saveFile` aus `src/lib/saveFile.ts`; `gtdFeature.profileDeleteNote` (Task 4)
- Produces: `saveProfileFile(f: ProfileFile, now: Date): Promise<SaveResult>` (wie `saveBackupFile`), Seite `#/profile/weitergeben`
- Texte (`T.profiles`, `T.settings`, `T.transfer`):

```ts
// T.profiles
sectionTitle: "Profile",
show: "Anzeigen",
export: "Profile weitergeben",
import: "Profile übernehmen",
delete: "Löschen",
deleteTitle: (name: string) => `Profil von ${name} löschen?`,
deleteText: (name: string, count: number) =>
  `${name} und ${count === 1 ? "1 Impfung" : `${count} Impfungen`} werden von diesem Gerät gelöscht. Zurückholen lässt sich das nur mit einer Sicherung.`,
deleteFailed: "Das Löschen hat nicht geklappt. Das Profil ist unverändert.",
exportTitle: "Profile weitergeben",
exportIntro: "Wähl die Profile aus. ImpfPass erstellt daraus eine Datei, die du zum Beispiel per AirDrop oder Nachricht an ein anderes Handy schickst. Einstellungen kommen nicht mit.",
exportButton: "Datei erstellen",
exportNone: "Wähl mindestens ein Profil aus.",
exportDone: "Die Datei ist erstellt.",
exportFailed: "Die Datei konnte nicht erstellt werden. Bitte versuche es noch einmal.",
// T.settings
profileOf: (name: string) => `Profil von ${name}`,
answersOf: (name: string) => `Angaben von ${name}`,
// T.transfer
forProfile: (name: string) => `Die Impfungen kommen zum Profil von ${name}.`,
```

Verhalten: Der Abschnitt „Profile“ steht in den Einstellungen ganz oben. Jedes Profil mit Namen; das angezeigte mit „angezeigt“, die übrigen mit „Anzeigen“ (wechselt, bleibt in den Einstellungen). „Löschen“ nur, solange es mehr als ein Profil gibt; Rückfrage mit `deleteTitle`, `deleteText` und, falls nicht `null`, `gtdFeature.profileDeleteNote` als zweitem Absatz; Aktion „Löschen“. Darunter Links „Profil hinzufügen“ (`/profile/neu`), „Profile weitergeben“ (`/profile/weitergeben`), „Profile übernehmen“ (`/profile/uebernehmen`, Seite aus Task 8). Die Abschnitte für Profil und Angaben tragen `profileOf`/`answersOf`. Die Übertragung vom PC nennt in den Einstellungen und auf ihrer Seite `forProfile`. Die Seite „Profile weitergeben“ zeigt Kästchen (`src/components/ui/checkbox.tsx`), das angezeigte Profil vorausgewählt; ohne Auswahl `exportNone`; sonst Datei über `saveProfileFile`, danach `exportDone` (bei „cancelled“ keine Meldung), bei Fehler `exportFailed`.

- [ ] **Step 1: Tests schreiben**

```ts
it("der Abschnitt Profile listet alle Profile und markiert das angezeigte", …)
it("„Anzeigen“ wechselt das Profil, und die Formulare zeigen dessen Angaben", …)
it("bei nur einem Profil gibt es kein „Löschen“", …)
it("Löschen fragt nach, nennt Name und Zahl der Impfungen und löscht erst nach Bestätigung", …)
it("in der eigenen Fassung nennt die Rückfrage den Rückzug der Erinnerungen", …)
// und in publicEdition.test.tsx: in der öffentlichen Fassung fehlt der Satz
it("die Abschnitte nennen den Namen des angezeigten Profils", …)
it("die Übertragung vom PC nennt das Profil", …)
it("Weitergeben ohne Auswahl meldet exportNone", …)
it("Weitergeben erzeugt eine Datei nur mit den gewählten Profilen", …)
// saveFile per vi.mock abfangen, den Text der Datei mit parseProfileSource lesen
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app/profiles src/app/settings src/app/transfer src/app/publicEdition.test.tsx`
Expected: FAIL

- [ ] **Step 3: Umsetzen**

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/app`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/app/profiles/ProfilesSection.tsx src/app/profiles/ProfilesSection.test.tsx src/app/profiles/ExportProfilesScreen.tsx src/app/profiles/ExportProfilesScreen.test.tsx src/app/profiles/saveProfileFile.ts
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/app/profiles src/app/settings/SettingsScreen.tsx src/app/settings/SettingsScreen.test.tsx src/app/transfer/TransferScreen.tsx src/app/transfer/TransferScreen.test.tsx src/app/publicEdition.test.tsx src/app/App.tsx src/texts.ts <<'EOF'
feat: manage, delete and pass on profiles in the settings
EOF
```

---

### Task 8: Profile übernehmen, auch bei der Einrichtung

**Files:**
- Create: `src/app/profiles/ImportProfilesScreen.tsx`
- Modify: `src/app/App.tsx` (Route `/profile/uebernehmen`, auch ohne Person), `src/app/setup/SetupScreen.tsx`, `src/texts.ts`
- Test: `src/app/profiles/ImportProfilesScreen.test.tsx`, `src/app/setup/SetupScreen.test.tsx`, `src/app/backup/RestoreButton.test.tsx`

**Interfaces:**
- Consumes: `parseProfileSource`, `ProfileFileError` (Task 2); `planProfileImport`, `hasChanges`, `profileWrites` (Task 3); `actions.exportData`, `actions.importProfiles` (Task 5); `MAX_BACKUP_BYTES`
- Produces: Seite `#/profile/uebernehmen`
- Texte (`T.profiles`, `T.setup`):

```ts
// T.profiles
importTitle: "Profile übernehmen",
importIntro: "Wähl eine Datei mit Profilen oder eine Sicherung von ImpfPass. Vorhandene Profile werden zusammengeführt, gelöscht wird nichts.",
chooseFile: "Datei auswählen",
importButton: "Übernehmen",
importNone: "Wähl mindestens ein Profil aus.",
summaryNew: (count: number) => (count === 1 ? "neu, 1 Impfung" : `neu, ${count} Impfungen`),
summaryAdded: (n: number) => (n === 1 ? "1 neue Impfung" : `${n} neue Impfungen`),
summaryChanged: (n: number) => (n === 1 ? "1 geänderte Impfung" : `${n} geänderte Impfungen`),
summaryDetails: "Angaben geändert",
summaryNothing: "nichts Neues",
duplicates: (n: number) => (n === 1 ? "1 Impfung doppelt eingetragen:" : `${n} Impfungen doppelt eingetragen:`),
mergeDuplicate: "zusammenlegen",
ambiguous: (n: number) =>
  n === 1 ? "1 Impfung passt zu mehreren vorhandenen und kommt einzeln dazu." : `${n} Impfungen passen zu mehreren vorhandenen und kommen einzeln dazu.`,
sameName: (name: string) =>
  `Es gibt schon ein anderes Profil „${name}“ mit demselben Geburtsdatum. Das gelieferte kommt als eigenes Profil dazu.`,
imported: (n: number) => (n === 1 ? "1 Profil übernommen." : `${n} Profile übernommen.`),
importFailed: "Die Übernahme hat nicht geklappt. Die bisherigen Daten sind unverändert.",
toOverview: "Zur Übersicht",
// T.setup
profilesHint: "Du hast Profile von einem anderen Handy?",
```

Verhalten: „Datei auswählen“ öffnet die Dateiauswahl. Zu groß → `T.backup.errors.tooLarge`; Lesefehler → Meldung des `ProfileFileError`. Danach Vorschau: je Profil ein Kästchen (vorausgewählt) mit Name und Zusammenfassung aus den Texten oben, Teile mit „, “ verbunden, `summaryNothing`, wenn `hasChanges` falsch ist. Unter einem Profil die doppelten Paare mit Datum (`formatDate` wie in der Impfliste), Bezeichnung und einem vorausgewählten Kästchen `mergeDuplicate`; abgewählt landet die `id` der Datei in `keepBoth`. Hinweise `ambiguous` und `sameName`, wo zutreffend. „Übernehmen“ ohne Auswahl → `importNone`; sonst `profileWrites` → `importProfiles` → `imported(n)` und Link `toOverview`; Fehler → `importFailed`. Ohne Person (Einrichtung) rendert `App` diese Seite unter `/profile/uebernehmen` ohne `Shell`; nach dem Übernehmen zeigt die App die Übersicht. In der Einrichtung steht unter dem Hinweis auf die Sicherung `profilesHint` mit dem Link „Profile übernehmen“.

- [ ] **Step 1: Tests schreiben**

```ts
it("zeigt für jedes Profil der Datei, was neu oder geändert ist", …)
// eine Datei mit einem vorhandenen Profil (2 neue, 1 geänderte Impfung, neuere Person)
// und einem neuen mit 23 Impfungen → Texte „2 neue Impfungen, 1 geänderte Impfung, Angaben geändert“ und „neu, 23 Impfungen“
it("ein Profil ohne Änderungen heißt „nichts Neues“", …)
it("doppelt eingetragene Impfungen sind zum Zusammenlegen vorausgewählt", …)
it("abgewählt bleiben beide Impfungen erhalten", …)
it("nicht angekreuzte Profile werden nicht übernommen", …)
it("eine Sicherung als Quelle übernimmt keine Einstellungen", …)
// seed mit gtdUrl A, Sicherung mit gtdUrl B → nach der Übernahme gtdUrl A
it("meldet eine zu große Datei und eine unlesbare", …)
it("bei der Einrichtung führt „Profile übernehmen“ zur Seite, danach zeigt die App die Übersicht", …)
// RestoreButton.test.tsx:
it("eine Profil-Datei unter „Sicherung wiederherstellen“ ergibt den Hinweis auf „Profile übernehmen“", …)
```

- [ ] **Step 2: Tests laufen lassen**

Run: `npx vitest run src/app/profiles src/app/setup src/app/backup`
Expected: FAIL

- [ ] **Step 3: Umsetzen**

- [ ] **Step 4: Tests laufen lassen**

Run: `npx vitest run src/app`
Expected: PASS

- [ ] **Step 5: Gate und Commit**

```bash
git add src/app/profiles/ImportProfilesScreen.tsx src/app/profiles/ImportProfilesScreen.test.tsx
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- src/app/profiles/ImportProfilesScreen.tsx src/app/profiles/ImportProfilesScreen.test.tsx src/app/App.tsx src/app/setup/SetupScreen.tsx src/app/setup/SetupScreen.test.tsx src/app/backup/RestoreButton.test.tsx src/texts.ts <<'EOF'
feat: import profiles from a file with a preview, also during setup
EOF
```

---

### Task 9: Wiki, README, CLAUDE.md und Dev-Log

**Files:**
- Modify: `docs/wiki/Bedienung.md`, `docs/wiki/Using-ImpfPass.md`, `docs/wiki/So-funktioniert-ImpfPass.md`, `docs/wiki/How-ImpfPass-works.md`, `README.md`, `CLAUDE.md`
- Create: `docs/dev-log/2026-12-07-familienprofile.md`

- [ ] **Step 1: Wiki.** In „Bedienung“ nach „### Einstellungen“ ein Abschnitt „### Profile“, in „Using ImpfPass“ an derselben Stelle „### Profiles“: wechseln über den Namen oben, anlegen, löschen (nur mit Sicherung rückgängig), weitergeben als Datei über das Teilen-Menü, übernehmen mit Vorschau, was beim Zusammenführen passiert (neuere Änderung gilt, nichts wird gelöscht, gelöschte Einträge kommen beim nächsten Import zurück, doppelt eingetragene Impfungen lassen sich zusammenlegen), Profile übernehmen schon bei der Einrichtung. Empfehlungen ab 18 Jahren erwähnen. „So funktioniert ImpfPass“ und „How ImpfPass works“ nennen im Abschnitt Technik die Profil-Datei neben der Sicherung (keine Einstellungen darin). Kein GTD, kein `/mein/`.

Run: `npx vitest run scripts/wiki`
Expected: PASS

- [ ] **Step 2: README.** Im deutschen Teil ein Satz, dass eine App mehrere Personen führt und Profile als Datei an ein anderes Handy gehen; im englischen Teil derselbe Inhalt.

- [ ] **Step 3: CLAUDE.md.** Unter „Ordner“ `src/core/profiles/` (Zusammenführen, angezeigtes Profil) und `src/app/profiles/` (Wechsel, Anlegen, Weitergeben, Übernehmen); Spec und Plan in der Liste oben. Unter „Regeln“: `Settings.activePersonId` gehört in die Sicherung, nicht in die Profil-Datei; `Person.updatedAt` setzt jedes Speichern des Profils; die Bedeutung von Version 1 der Profil-Datei ändert sich nie; der GTD-Stand bleibt beim Wiederherstellen und beim Löschen eines Profils, bis die Rückzüge übergeben sind.

- [ ] **Step 4: Dev-Log** nach dem Muster von `docs/dev-log/2026-12-06-first-tour-und-wiki.md`: Anlass, Entscheidungen des Users, Aufbau mit Commits, Entscheidungen beim Bauen, Offen (Release 1.2.0 nach Freigabe der Notizen und Wiki-Texte).

- [ ] **Step 5: Gate und Commit**

```bash
git add docs/dev-log/2026-12-07-familienprofile.md
npm run lint && npm run typecheck && npm test && npm run build
git commit -F - -- docs/wiki/Bedienung.md docs/wiki/Using-ImpfPass.md docs/wiki/So-funktioniert-ImpfPass.md docs/wiki/How-ImpfPass-works.md README.md CLAUDE.md docs/dev-log/2026-12-07-familienprofile.md <<'EOF'
docs: describe family profiles in the wiki, README and dev log
EOF
```
