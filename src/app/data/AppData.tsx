/* eslint-disable react-refresh/only-export-components -- Provider und Hook gehören zusammen */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  applyCalendarChanges,
  calendarEvents,
  pendingCalendarChanges,
  remainingInCalendar,
} from "@/core/calendar/events";
import { todayISO } from "@/core/dates";
import type { BackupFile } from "@/core/formats/backup";
import type { ProfileData } from "@/core/formats/profiles";
import type { ConnectionParts } from "@/core/gtd/connection";
import type { GtdChanges } from "@/core/gtd/handover";
import type { GtdReminder } from "@/core/gtd/reminders";
import { gtdFeature } from "@/app/gtd/feature";
import {
  DEFAULT_ANSWERS,
  DEFAULT_SETTINGS,
  type CalendarChanges,
  type CalendarEvent,
  type CalendarExported,
  type CalendarState,
  type Decision,
  type GtdConnection,
  type GtdSent,
  type GtdState,
  type ISODate,
  type Person,
  type PersonAnswers,
  type PracticeAnswer,
  type ReminderTarget,
  type RuleState,
  type Settings,
  type Vaccination,
} from "@/core/model";
import { remindersFor } from "@/core/reminders/reminders";
import { reminderTarget as targetOf } from "@/core/reminders/target";
import { isChild } from "@/core/rules/audience";
import { evaluate } from "@/core/rules/evaluate";
import { withAnswer } from "@/core/practice";
import { activePerson } from "@/core/profiles/active";
import { RULEBOOK } from "@/core/rules/rulebook";
import { nextRuleState } from "@/core/rules/ruleState";
import type { Recommendation, Rulebook } from "@/core/rules/types";
import {
  connectTabs,
  NO_TABS,
  type OtherTabs,
  type TabChange,
} from "@/core/storage/otherTabs";
import {
  openRepository,
  requestPersistence,
  type BackupData,
  type DatabaseEvents,
  type ProfileWrites,
  type Repository,
} from "@/core/storage/repository";
import { T } from "@/texts";
import { urgencyOf, type Urgency } from "../overview/urgency";
import { ReloadFailedError } from "./reloadFailed";

export interface AppData {
  /**
   * `stale`: Ein Schreiben hat geklappt, das Neuladen danach nicht. Die
   * Daten im Zustand sind veraltet und dürfen nicht mehr gespeichert werden.
   */
  status: "loading" | "ready" | "unavailable" | "stale";
  /** Alle Profile auf dem Gerät, nach createdAt sortiert. */
  persons: Person[];
  /** Zahl der Impfungen je Profil, nach `personId`; ohne Impfungen fehlt es. */
  vaccinationCounts: ReadonlyMap<string, number>;
  /** Dringlichkeit je Profil, nach `personId`; jedes Profil hat einen Eintrag. */
  urgencies: Record<string, Urgency>;
  /** Das angezeigte Profil; die folgenden Angaben beziehen sich auf es. */
  person: Person | null;
  vaccinations: Vaccination[];
  decisions: Decision[];
  /** Auswertung der Regeln am Tag `today`; ohne Person leer. */
  recommendations: Recommendation[];
  /**
   * Regel-Stand mit den Hinweisen auf neue Empfehlungen. Der Provider hält
   * ihn aktuell und speichert ihn gleich nach jeder Änderung.
   */
  ruleState: RuleState | null;
  settings: Settings;
  today: ISODate;
  /** Das Regelwerk hinter den Empfehlungen, für Stand, Quellen und Angaben zur Regel. */
  rulebook: Rulebook;
  /**
   * Wohin Erinnerungen gehen; `null` heißt nicht gewählt. Gerechnet und
   * verglichen wird nur für dieses Ziel, das andere Gedächtnis ruht.
   */
  reminderTarget: ReminderTarget | null;
  /**
   * Erinnerungen für die GTD-App über alle Profile, was davon noch nicht
   * übergeben ist (Plan 4, Familienprofile), jede Kennung, die das GTD haben
   * kann, und die Verbindung. `changes` bleibt dasselbe Objekt, solange sich
   * nichts ändert. Ist „GTD“ nicht das Ziel, sind `reminders`, `changes` und
   * `allRefs` leer: Ein Vergleich mit einer leeren Liste ergäbe Rückzüge für
   * alles. Die Verbindung steht bei jedem Ziel da.
   */
  gtd: {
    reminders: GtdReminder[];
    changes: GtdChanges;
    allRefs: string[];
    connection: GtdConnection | null;
  };
  /**
   * Kalendertermine über alle Profile. `events` gibt es bei Ziel „Kalender“
   * und ohne Wahl (dann weiß die Oberfläche, ob es etwas anzubieten gibt),
   * `changes` nur bei Ziel „Kalender“. `remaining` nennt bei jedem Ziel die
   * Termine, die von heute an im Kalender stehen.
   */
  calendar: {
    events: CalendarEvent[];
    changes: CalendarChanges;
    remaining: CalendarExported[];
  };
  /**
   * Zählt Wiederherstellungen und übernommene Profile seit dem Start, auch die
   * in anderen Tabs.
   * Formulare mit eigenem Zustand bauen sich damit neu auf, auch wenn die
   * Person dieselbe bleibt.
   */
  restoreCount: number;
  actions: {
    /**
     * Legt ein weiteres Profil an und zeigt es. Ohne `answers` gelten die
     * Voreinstellungen (DEFAULT_ANSWERS).
     */
    createPerson(input: {
      name: string;
      birthDate: ISODate;
      answers?: PersonAnswers;
    }): Promise<void>;
    /**
     * Ändert eine Person und setzt `updatedAt` auf jetzt. `change` bekommt den
     * neuesten Stand: Mehrere Änderungen laufen nacheinander, und eine, die
     * nicht gespeichert werden konnte, fehlt darin.
     */
    updatePerson(id: string, change: (p: Person) => Person): Promise<void>;
    /**
     * Zeigt ein anderes Profil und merkt sich die Wahl. Scheitert das Laden
     * oder Speichern, wirft es, und nichts wechselt.
     */
    selectPerson(id: string): Promise<void>;
    /**
     * Löscht ein Profil mit seinen Daten. War es angezeigt, folgt das zuerst
     * angelegte der übrigen.
     */
    deletePerson(id: string): Promise<void>;
    /**
     * Schreibt übernommene Profile (alle oder keine) und lädt neu. `plan`
     * bekommt dafür, was in diesem Moment gespeichert ist, auch aus anderen
     * Tabs; wirft es, wird nichts geschrieben. Scheitert erst das Neuladen,
     * wirft es ReloadFailedError, und `status` wird `stale`.
     */
    importProfiles(plan: (stored: ProfileData) => ProfileWrites): Promise<void>;
    saveVaccination(v: Vaccination): Promise<void>;
    deleteVaccination(id: string): Promise<void>;
    /** Speichert alle oder keine; die Empfehlungen werden neu berechnet. */
    importVaccinations(vs: Vaccination[]): Promise<void>;
    /**
     * Dieselbe Entscheidung für diese Empfehlungen, für alle oder keine.
     * Person und Zeitpunkt setzt der Provider.
     */
    saveDecisions(
      ids: string[],
      d: { kind: Decision["kind"]; reason?: string },
    ): Promise<void>;
    /** Hebt die Entscheidungen auf, alle oder keine. */
    deleteDecisions(ids: string[]): Promise<void>;
    /**
     * Speichert die Antwort der Praxis zu diesen Dosen, für alle oder keine;
     * `null` nimmt sie zurück. Sie steht danach an jedem Eintrag des Tages, der
     * gegen eine Krankheit der Empfehlung ist.
     */
    answerPractice(
      items: { recommendationId: string; vaccinationId: string }[],
      answer: PracticeAnswer | null,
    ): Promise<void>;
    /** Leert die Hinweise im Regel-Stand. */
    dismissNotices(): Promise<void>;
    /** Ändert die Einstellungen; für `change` gilt dasselbe wie bei Personen. */
    updateSettings(change: (s: Settings) => Settings): Promise<void>;
    /**
     * Scheitert erst das Neuladen nach dem Ersetzen, wirft es
     * ReloadFailedError, und `status` wird `stale`.
     */
    restore(b: BackupFile): Promise<void>;
    /** Alle gespeicherten Daten für eine Sicherung. */
    exportData(): Promise<BackupData>;
    /**
     * Merkt sich genau diese Änderungen als übergeben, in den Ständen und bei
     * den Kennungen. Speichert zuerst; scheitert das, wirft es, und alles
     * bleibt offen.
     *
     * `token` ist das Zugangswort, mit dem gesendet wurde. Hat die
     * gespeicherte Verbindung ein anderes oder gibt es keine mehr, wird nichts
     * geschrieben und nicht geworfen: Briefkasten und Brief von damals können
     * weg sein. Was `markUnconfirmed` gemerkt hat, bleibt so und geht an die
     * neue Verbindung.
     */
    markHandedOver(changes: GtdChanges, token?: string): Promise<void>;
    /**
     * Merkt sich vor dem Senden, dass für diese Kennungen offen ist, was das
     * GTD hat, auch für schon bestätigte. Kehrt erst zurück, wenn das
     * gespeichert ist; wirft es, darf nichts geschickt werden.
     */
    markUnconfirmed(refs: string[]): Promise<void>;
    /** Speichert die Verbindung und stellt das Ziel auf „GTD“. */
    connectGtd(parts: ConnectionParts): Promise<void>;
    /** Entfernt die Verbindung; was geschickt ist, bleibt gemerkt. */
    disconnectGtd(): Promise<void>;
    /**
     * Das GTD lehnt dieses Zugangswort ab. Gilt nur der Verbindung, die es
     * noch hat.
     */
    markGtdRevoked(token: string): Promise<void>;
    /**
     * Merkt sich diese Termine als im Kalender, nachdem ihre Datei gespeichert
     * ist, und räumt verstrichene Einträge weg. Speichert zuerst; scheitert
     * das, wirft es, und alles bleibt neu.
     */
    markCalendarExported(events: CalendarEvent[]): Promise<void>;
    /** Nimmt Termine heraus, die der Nutzer im Kalender gelöscht hat. */
    markCalendarRemoved(uids: string[]): Promise<void>;
  };
}

const AppDataContext = createContext<AppData | null>(null);

interface Loaded {
  /** Nach createdAt sortiert. */
  persons: Person[];
  /** Impfungen und Entscheidungen aller Profile. */
  allVaccinations: Vaccination[];
  allDecisions: Decision[];
  /** Regel-Stand des angezeigten Profils. */
  ruleState: RuleState | null;
  gtdStates: GtdState[];
  gtdSent: GtdSent[];
  gtdConnection: GtdConnection | null;
  calendarStates: CalendarState[];
  settings: Settings;
}

// Feste leere Werte für ein Ziel, das nicht gilt: dieselben Objekte, damit
// niemand deswegen neu rendert.
const NO_REMINDERS: GtdReminder[] = [];
const NO_EVENTS: CalendarEvent[] = [];
const NO_GTD_CHANGES: GtdChanges = { upserts: [], cancels: [] };
const NO_REFS: string[] = [];
const NO_CALENDAR_CHANGES: CalendarChanges = {
  add: [],
  remove: [],
  expired: [],
};

const byCreatedAt = (a: Person, b: Person) =>
  a.createdAt.localeCompare(b.createdAt);

/** Sofort zuerst, dann nach Tag und ref, wie in remindersFor. */
const byDay = (a: GtdReminder, b: GtdReminder) => {
  if (a.day !== b.day) {
    if (a.day === null) return -1;
    if (b.day === null) return 1;
    return a.day < b.day ? -1 : 1;
  }
  return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0;
};

/** Die Person; fehlt sie, etwa weil ihr Profil gelöscht ist, wirft es. */
function findPerson({ persons }: State, id: string): Person {
  const person = persons.find((p) => p.id === id);
  if (!person) throw new Error("Dieses Profil gibt es nicht mehr");
  return person;
}

/** Einstellungen mit diesem angezeigten Profil; ohne Kennung fehlt das Feld. */
function withActive(settings: Settings, id: string | undefined): Settings {
  const next = { ...settings };
  if (id === undefined) delete next.activePersonId;
  else next.activePersonId = id;
  return next;
}

/** Mit diesen Kennungen; eine vorhandene bekommt den neuen Stand. */
function withSent(all: GtdSent[], changed: GtdSent[]): GtdSent[] {
  const byRef = new Map([...all, ...changed].map((s) => [s.ref, s]));
  return [...byRef.values()];
}

/** Ohne die Entscheidungen der Person zu diesen Empfehlungen. */
const withoutDecisions = (all: Decision[], personId: string, ids: string[]) =>
  all.filter(
    (d) => d.personId !== personId || !ids.includes(d.recommendationId),
  );

/**
 * Mit diesen Impfungen. Eine mit vorhandener ID ersetzt die alte an ihrer
 * Stelle, die übrigen kommen hinten dazu.
 */
function withVaccinations(all: Vaccination[], vs: Vaccination[]) {
  const byId = new Map(vs.map((v) => [v.id, v]));
  const known = new Set(all.map((x) => x.id));
  return [
    ...all.map((x) => byId.get(x.id) ?? x),
    ...vs.filter((v) => !known.has(v.id)),
  ];
}

/**
 * Lädt alle Profile; angezeigt wird `keep`, wenn es das Profil gibt, sonst
 * `activePersonId` oder das erste.
 */
async function loadAll(repo: Repository, keep?: string): Promise<Loaded> {
  const [data, stored, gtdStates, gtdSent, gtdConnection, calendarStates] =
    await Promise.all([
      repo.exportAll(),
      repo.getSettings(),
      repo.getAllGtdStates(),
      repo.getGtdSent(),
      repo.getGtdConnection(),
      repo.getAllCalendarStates(),
    ]);
  const persons = [...data.persons].sort(byCreatedAt);
  const settings = persons.some((p) => p.id === keep)
    ? withActive(stored, keep)
    : stored;
  const shown = activePerson(persons, settings.activePersonId);
  const ruleState = shown ? await repo.getRuleState(shown.id) : null;
  return {
    persons,
    allVaccinations: data.vaccinations,
    allDecisions: data.decisions,
    ruleState,
    gtdStates,
    gtdSent,
    gtdConnection,
    calendarStates,
    settings,
  };
}

interface State extends Loaded {
  status: AppData["status"];
  repo: Repository | null;
  restoreCount: number;
}

const INITIAL: State = {
  status: "loading",
  repo: null,
  persons: [],
  allVaccinations: [],
  allDecisions: [],
  ruleState: null,
  gtdStates: [],
  gtdSent: [],
  gtdConnection: null,
  calendarStates: [],
  settings: DEFAULT_SETTINGS,
  restoreCount: 0,
};

export function AppDataProvider(props: {
  open?: (events?: DatabaseEvents) => Promise<Repository>;
  /** Für Tests; sonst lädt die Seite neu. */
  reload?: () => void;
  /** Für Tests; sonst RULEBOOK. */
  rulebook?: Rulebook;
  /** Für Tests; sonst der heutige Tag. */
  today?: ISODate;
  children: ReactNode;
}) {
  // Nur beim ersten Rendern übernehmen, damit eine neue Funktion pro Rendern
  // die Datenbank nicht erneut öffnet.
  const [open] = useState(() => props.open ?? openRepository);
  const [reload] = useState(
    () => props.reload ?? (() => window.location.reload()),
  );
  const rulebook = props.rulebook ?? RULEBOOK;
  // Die installierte App bleibt oft tagelang geöffnet: Bei der Rückkehr in die
  // App das Datum neu lesen. Gleiches Datum rendert nicht neu.
  const [systemToday, setSystemToday] = useState(() => todayISO());
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setSystemToday(todayISO());
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const today = props.today ?? systemToday;
  const [state, setState] = useState<State>(INITIAL);

  // Der neueste Stand, auch bevor React ihn gezeichnet hat. Geändert wird er
  // nur über `apply`.
  const latest = useRef<State>(INITIAL);
  const apply = useCallback((change: (s: State) => State) => {
    latest.current = change(latest.current);
    setState(latest.current);
  }, []);

  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // Zählt nur Wiederherstellungen. Übernommene Profile ergänzen die Daten, eine
  // wartende Änderung gilt danach dem übernommenen Stand.
  const replaced = useRef(0);
  /**
   * Alles, was der User ändert, läuft nacheinander und baut auf `latest` auf.
   * Sonst überschriebe die zweite von zwei schnellen Änderungen die erste mit
   * dem Stand, den die Seite noch zeigte, und das Neuladen nach einer Übernahme
   * alles, was währenddessen gespeichert wurde.
   */
  const inTurn = useCallback(
    <T,>(run: (r: Repository) => Promise<T>): Promise<T> => {
      const before = replaced.current;
      const result = queue.current.then(() => {
        const now = latest.current;
        // Was vor dem Ersetzen aller Daten eingegeben wurde, gilt den alten.
        // Danach gespeichert, holte es sie zurück.
        if (now.status === "stale" || replaced.current !== before) {
          throw new Error("Die Daten wurden inzwischen ersetzt");
        }
        if (!now.repo) throw new Error("Speicher ist noch nicht bereit");
        return run(now.repo);
      });
      queue.current = result.catch(() => undefined);
      return result;
    },
    [],
  );

  const tabs = useRef<OtherTabs>(NO_TABS);
  /**
   * Schreibt, was der User geändert hat: wie `inTurn`, danach laden die anderen
   * Tabs neu. Was beim Laden entsteht, der Regel-Stand, geht nicht darüber,
   * sonst meldeten sich die Tabs im Kreis.
   */
  const write = useCallback(
    <T,>(
      run: (r: Repository) => Promise<T>,
      change: TabChange = "edited",
    ): Promise<T> => {
      const result = inTurn(run);
      const tell = () => tabs.current.tell(change);
      result.then(tell, (error: unknown) => {
        // Hier scheiterte nur das Neuladen, gespeichert ist alles.
        if (error instanceof ReloadFailedError) tell();
      });
      return result;
    },
    [inTurn],
  );

  // Derselbe Stand wie `state.ruleState`, aber ohne neu zu rendern lesbar:
  // Der Abgleich unten baut auf ihm auf, ohne von `state.ruleState`
  // abzuhängen. Jede Zuweisung an `state.ruleState` setzt auch ihn.
  const ruleLatest = useRef<RuleState | null>(null);
  // JSON des Stands, den die Datenbank hat oder gerade bekommt; undefined,
  // wenn das letzte Speichern fehlgeschlagen ist.
  const ruleStored = useRef<string | undefined>(undefined);

  /** Übernimmt einen Stand, wie er in der Datenbank steht (null: keiner). */
  const adoptStoredRuleState = useCallback((stored: RuleState | null) => {
    ruleLatest.current = stored;
    ruleStored.current = JSON.stringify(stored);
  }, []);

  // Zeigt einen Regel-Stand sofort und speichert ihn, wenn die Datenbank ihn
  // noch nicht hat. Ist ein Speichern fehlgeschlagen, holt der nächste Aufruf
  // es nach, auch wenn sich der Stand nicht geändert hat. Das Speichern ändert
  // den angezeigten Zustand nicht, ein älteres kann also keinen neueren Stand
  // überschreiben. In der Datenbank landet ebenfalls der neueste: IndexedDB
  // führt Schreibvorgänge auf denselben Store in der Reihenfolge aus, in der
  // sie beginnen, und saveRuleState beginnt sofort.
  const commitRuleState = useCallback(
    async (r: Repository, next: RuleState) => {
      const json = JSON.stringify(next);
      if (json !== JSON.stringify(ruleLatest.current)) {
        ruleLatest.current = next;
        apply((s) => ({ ...s, ruleState: next }));
      }
      if (json === ruleStored.current) return;
      ruleStored.current = json;
      try {
        await r.saveRuleState(next);
      } catch (error) {
        if (ruleStored.current === json) ruleStored.current = undefined;
        throw error;
      }
    },
    [apply],
  );

  // Jeder Tab behält beim Neuladen sein Profil; beim Start gibt es noch keins.
  const shownId = useCallback(() => {
    const { persons, settings } = latest.current;
    return activePerson(persons, settings.activePersonId)?.id;
  }, []);

  /** Alles neu lesen, nachdem es sich in der Datenbank geändert hat. */
  const reloadAll = useCallback(
    async (r: Repository, change: TabChange, keep?: string) => {
      let loaded: Loaded;
      try {
        loaded = await loadAll(r, keep);
      } catch (err) {
        apply((s) => ({ ...s, status: "stale" }));
        throw new ReloadFailedError(err);
      }
      adoptStoredRuleState(loaded.ruleState);
      apply((s) => ({
        ...s,
        ...loaded,
        restoreCount: s.restoreCount + (change === "edited" ? 0 : 1),
      }));
    },
    [apply, adoptStoredRuleState],
  );

  useEffect(() => {
    let cancelled = false;
    let connected: Promise<void>;
    // Vor dem ersten Lesen: Was ein anderer Tab ab jetzt ändert, kommt an.
    const channel = connectTabs((change) => {
      if (change === "restored") replaced.current += 1;
      void connected
        .then(() => inTurn((r) => reloadAll(r, change, shownId())))
        // Ohne Speicher gibt es nichts zu laden, und scheitert es, bittet die
        // App ums Neuöffnen.
        .catch(() => undefined);
    });
    tabs.current = channel;
    async function connect() {
      try {
        const repo = await open({
          // Eine neuere Version in einem anderen Tab braucht die Datenbank;
          // neu laden holt die neue Version auch hierher.
          onVersionChange: reload,
          onTerminated: () => {
            if (!cancelled) connected = connect();
          },
        });
        const loaded = await loadAll(repo, shownId());
        if (!cancelled) {
          adoptStoredRuleState(loaded.ruleState);
          apply((s) => ({ ...s, status: "ready", repo, ...loaded }));
        }
      } catch {
        if (!cancelled) {
          adoptStoredRuleState(null);
          apply(() => ({ ...INITIAL, status: "unavailable" }));
        }
      }
    }
    connected = connect();
    return () => {
      cancelled = true;
      tabs.current = NO_TABS;
      channel.close();
    };
  }, [open, reload, adoptStoredRuleState, apply, inTurn, reloadAll, shownId]);

  const { status, repo, persons, allVaccinations, allDecisions, settings } =
    state;
  const { leadMonths, seasonDay } = settings;

  const person = useMemo(
    () => activePerson(persons, settings.activePersonId),
    [persons, settings.activePersonId],
  );
  const vaccinations = useMemo(
    () =>
      person ? allVaccinations.filter((v) => v.personId === person.id) : [],
    [person, allVaccinations],
  );
  const vaccinationCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of allVaccinations) {
      counts.set(v.personId, (counts.get(v.personId) ?? 0) + 1);
    }
    return counts;
  }, [allVaccinations]);
  const decisions = useMemo(
    () => (person ? allDecisions.filter((d) => d.personId === person.id) : []),
    [person, allDecisions],
  );

  const recommendations = useMemo(
    () =>
      person
        ? evaluate(person, vaccinations, decisions, today, rulebook, {
            leadMonths,
            seasonDay,
          })
        : [],
    [person, vaccinations, decisions, leadMonths, seasonDay, today, rulebook],
  );

  const { gtdStates, gtdSent, gtdConnection, calendarStates } = state;
  const target = targetOf(settings, gtdFeature.available);

  // Die Empfehlungen aller Profile, einmal ausgewertet für die Dringlichkeit
  // und beide Ziele, deshalb auch bei „Aus“. In der Reihenfolge von `persons`.
  const evaluated = useMemo(
    () =>
      persons.map((p) => {
        const own = allVaccinations.filter((v) => v.personId === p.id);
        return {
          personId: p.id,
          personName: p.name,
          recommendations:
            p.id === person?.id
              ? recommendations
              : evaluate(
                  p,
                  own,
                  allDecisions.filter((d) => d.personId === p.id),
                  today,
                  rulebook,
                  { leadMonths, seasonDay },
                ),
          leadMonths,
          seasonDay,
          rulebook,
          ...(isChild(p.birthDate, today) && {
            child: { birthDate: p.birthDate, today, vaccinations: own },
          }),
        };
      }),
    [
      persons,
      person,
      recommendations,
      allVaccinations,
      allDecisions,
      today,
      leadMonths,
      seasonDay,
      rulebook,
    ],
  );
  const urgencies = useMemo(
    () =>
      Object.fromEntries(
        persons.map((p, i) => [
          p.id,
          urgencyOf(evaluated[i].recommendations, p.birthDate, today),
        ]),
      ),
    [persons, evaluated, today],
  );
  // Ohne die Verbindung gerechnet: Ändert nur sie sich, bleibt `changes`
  // dasselbe Objekt.
  const handover = useMemo(() => {
    if (target !== "gtd") {
      return {
        reminders: NO_REMINDERS,
        changes: NO_GTD_CHANGES,
        allRefs: NO_REFS,
      };
    }
    const reminders = evaluated
      .flatMap((input) => gtdFeature.remindersFor(input))
      .sort(byDay);
    return {
      reminders,
      changes: gtdFeature.pendingChangesAll(reminders, gtdStates, gtdSent),
      allRefs: gtdFeature.allRefs(reminders, gtdStates, gtdSent),
    };
  }, [target, evaluated, gtdStates, gtdSent]);
  const gtd = useMemo(
    () => ({ ...handover, connection: gtdConnection }),
    [handover, gtdConnection],
  );
  // Ohne Wahl nur die Termine: Daran sieht die Übersicht, ob es etwas
  // anzubieten gibt.
  const events = useMemo(
    () =>
      target === "calendar" || target === null
        ? calendarEvents(
            evaluated.flatMap((input) =>
              remindersFor(input, T.calendar.reminders),
            ),
            today,
          )
        : NO_EVENTS,
    [target, evaluated, today],
  );
  const calendarChanges = useMemo(
    () =>
      target === "calendar"
        ? pendingCalendarChanges(events, calendarStates, today)
        : NO_CALENDAR_CHANGES,
    [target, events, calendarStates, today],
  );
  const calendar = useMemo(
    () => ({
      events,
      changes: calendarChanges,
      remaining: remainingInCalendar(calendarStates, today),
    }),
    [events, calendarChanges, calendarStates, today],
  );

  // Hält den Schnappschuss aktuell und erzeugt nach einem neueren Regelwerk
  // die Hinweise. Läuft nach dem Laden und nach jeder Änderung, die die
  // Empfehlungen ändert. commitRuleState ändert nur `state.ruleState`, von
  // dem der Effekt nicht abhängt; er löst sich also nicht selbst erneut aus.
  useEffect(() => {
    if (status !== "ready" || !repo || !person) return;
    const latest = ruleLatest.current;
    const prev = latest?.personId === person.id ? latest : null;
    const next = nextRuleState(
      prev,
      person.id,
      recommendations,
      rulebook,
      isChild(person.birthDate, today),
    );
    commitRuleState(repo, next).catch(() => {
      // Nicht gespeichert: Der nächste Abgleich versucht es erneut.
    });
  }, [status, repo, person, recommendations, rulebook, today, commitRuleState]);

  const requirePerson = useCallback((): Person => {
    if (!person) throw new Error("Es ist noch keine Person angelegt");
    return person;
  }, [person]);

  const createPerson = useCallback<AppData["actions"]["createPerson"]>(
    ({ name, birthDate, answers = DEFAULT_ANSWERS }) =>
      write(async (r) => {
        const now = new Date().toISOString();
        const person: Person = {
          id: crypto.randomUUID(),
          name: name.trim(),
          birthDate,
          answers,
          createdAt: now,
          updatedAt: now,
        };
        await r.savePerson(person);
        const settings = withActive(latest.current.settings, person.id);
        adoptStoredRuleState(null);
        apply((s) => ({
          ...s,
          persons: [...s.persons, person].sort(byCreatedAt),
          settings,
          ruleState: null,
        }));
        void requestPersistence();
        // Die Wahl merken. Scheitert das, ist das Profil trotzdem angelegt;
        // nach einem Neustart zeigt die App dann das zuerst angelegte.
        await r.saveSettings(settings).catch(() => undefined);
      }),
    [write, apply, adoptStoredRuleState],
  );

  const updatePerson = useCallback<AppData["actions"]["updatePerson"]>(
    (id, change) =>
      write(async (r) => {
        const current = findPerson(latest.current, id);
        const next: Person = {
          ...change(current),
          updatedAt: new Date().toISOString(),
        };
        await r.savePerson(next);
        apply((s) => ({
          ...s,
          persons: s.persons.map((x) => (x.id === id ? next : x)),
        }));
      }),
    [write, apply],
  );

  const updateSettings = useCallback<AppData["actions"]["updateSettings"]>(
    (change) =>
      write(async (r) => {
        const settings = change(latest.current.settings);
        await r.saveSettings(settings);
        apply((s) => ({ ...s, settings }));
      }),
    [write, apply],
  );

  const selectPerson = useCallback(
    (id: string) =>
      write(async (r) => {
        findPerson(latest.current, id);
        const ruleState = await r.getRuleState(id);
        const settings = withActive(latest.current.settings, id);
        await r.saveSettings(settings);
        adoptStoredRuleState(ruleState);
        apply((s) => ({ ...s, settings, ruleState }));
      }),
    [write, apply, adoptStoredRuleState],
  );

  const deletePerson = useCallback(
    (id: string) =>
      write(async (r) => {
        await r.deletePerson(id);
        const { persons, settings } = latest.current;
        const drop = (s: State): State => ({
          ...s,
          persons: s.persons.filter((p) => p.id !== id),
          allVaccinations: s.allVaccinations.filter((v) => v.personId !== id),
          allDecisions: s.allDecisions.filter((d) => d.personId !== id),
        });
        if (activePerson(persons, settings.activePersonId)?.id !== id) {
          apply(drop);
          return;
        }
        const next = activePerson(
          persons.filter((p) => p.id !== id),
          undefined,
        );
        // Ohne lesbaren Regel-Stand entsteht er ohne Hinweise neu.
        const ruleState = next
          ? await r.getRuleState(next.id).catch(() => null)
          : null;
        const nextSettings = withActive(settings, next?.id);
        adoptStoredRuleState(ruleState);
        apply((s) => ({ ...drop(s), settings: nextSettings, ruleState }));
        // Scheitert das Speichern, zeigt ein Neustart ohnehin das zuerst
        // angelegte Profil.
        await r.saveSettings(nextSettings).catch(() => undefined);
      }),
    [write, apply, adoptStoredRuleState],
  );

  const importProfiles = useCallback<AppData["actions"]["importProfiles"]>(
    (plan) =>
      write(async (r) => {
        await r.applyProfileWrites(plan);
        await reloadAll(r, "imported", shownId());
      }, "imported"),
    [write, reloadAll, shownId],
  );

  const saveVaccination = useCallback(
    (v: Vaccination) =>
      write(async (r) => {
        findPerson(latest.current, v.personId);
        await r.saveVaccination(v);
        apply((s) => ({
          ...s,
          allVaccinations: [
            ...s.allVaccinations.filter((x) => x.id !== v.id),
            v,
          ],
        }));
      }),
    [write, apply],
  );

  const deleteVaccination = useCallback(
    (id: string) =>
      write(async (r) => {
        await r.deleteVaccination(id);
        apply((s) => ({
          ...s,
          allVaccinations: s.allVaccinations.filter((x) => x.id !== id),
        }));
      }),
    [write, apply],
  );

  const importVaccinations = useCallback(
    async (vs: Vaccination[]) => {
      if (vs.length === 0) return;
      await write(async (r) => {
        for (const v of vs) findPerson(latest.current, v.personId);
        await r.addVaccinations(vs);
        apply((s) => ({
          ...s,
          allVaccinations: withVaccinations(s.allVaccinations, vs),
        }));
      });
    },
    [write, apply],
  );

  // Entscheidungen und Antworten gelten der Person, die beim Tippen dasteht.
  const saveDecisions = useCallback<AppData["actions"]["saveDecisions"]>(
    async (ids, { kind, reason }) => {
      const personId = requirePerson().id;
      await write(async (r) => {
        findPerson(latest.current, personId);
        const at = new Date().toISOString();
        const added = ids.map((recommendationId): Decision => ({
          personId,
          recommendationId,
          kind,
          at,
          ...(reason !== undefined && { reason }),
        }));
        await r.saveDecisions(added);
        apply((s) => ({
          ...s,
          allDecisions: [
            ...withoutDecisions(s.allDecisions, personId, ids),
            ...added,
          ],
        }));
      });
    },
    [write, requirePerson, apply],
  );

  const deleteDecisions = useCallback(
    async (ids: string[]) => {
      const personId = requirePerson().id;
      await write(async (r) => {
        await r.deleteDecisions(personId, ids);
        apply((s) => ({
          ...s,
          allDecisions: withoutDecisions(s.allDecisions, personId, ids),
        }));
      });
    },
    [write, requirePerson, apply],
  );

  const answerPractice = useCallback<AppData["actions"]["answerPractice"]>(
    async (items, answer) => {
      const personId = requirePerson().id;
      const targets = items.map((item) => ({
        ...item,
        diseases:
          recommendations.find((r) => r.id === item.recommendationId)
            ?.diseases ?? [],
      }));
      await write(async (r) => {
        // Aus der Datenbank, nicht vom letzten Rendern: Zwei schnelle Antworten
        // können zu derselben Impfung gehören.
        const changed = await r.updateVaccinations(personId, (vs) =>
          withAnswer(vs, targets, answer, new Date().toISOString()),
        );
        if (changed.length === 0) return;
        apply((s) => ({
          ...s,
          allVaccinations: withVaccinations(s.allVaccinations, changed),
        }));
      });
    },
    [write, requirePerson, recommendations, apply],
  );

  const dismissNotices = useCallback(
    () =>
      write(async (r) => {
        const current = ruleLatest.current;
        if (!current || current.notices.length === 0) return;
        await commitRuleState(r, { ...current, notices: [] });
      }),
    [write, commitRuleState],
  );

  const restore = useCallback(
    (b: BackupFile) =>
      write(async (r) => {
        // Der Installationshinweis gehört zum Gerät, nicht in die Sicherung.
        // Die Daten auf dem Gerät entsprechen danach genau dieser Sicherung.
        const device = await r.getSettings();
        const settings: Settings = { ...b.settings, lastBackupAt: b.createdAt };
        delete settings.installHintDismissed;
        if (device.installHintDismissed !== undefined) {
          settings.installHintDismissed = device.installHintDismissed;
        }
        // Die Tour-Einstellung kommt aus der Sicherung. Sicherungen vor 1.1.0
        // kennen sie nicht, dann bleibt die des Geräts.
        if (
          settings.tourDismissed === undefined &&
          device.tourDismissed !== undefined
        ) {
          settings.tourDismissed = device.tourDismissed;
        }
        // Ebenso das Ziel der Erinnerungen: Sicherungen vor 1.3 kennen es nicht.
        if (
          settings.reminderTarget === undefined &&
          device.reminderTarget !== undefined
        ) {
          settings.reminderTarget = device.reminderTarget;
        }
        // Und die Wahl für den Punkt neben dem Namen, neu in 1.4.
        if (settings.dotScope === undefined && device.dotScope !== undefined) {
          settings.dotScope = device.dotScope;
        }
        await r.replaceAll({
          persons: b.persons,
          vaccinations: b.vaccinations,
          decisions: b.decisions,
          settings,
        });
        replaced.current += 1;
        // replaceAll hat den Regel-Stand geleert (er gehört nicht in die
        // Sicherung); er entsteht danach ohne Hinweise neu. Die GTD- und die
        // Kalender-Stände bleiben; für Profile, die die Sicherung nicht kennt,
        // ergeben sie Rückzüge und Termine zum Löschen.
        await reloadAll(r, "restored");
      }, "restored"),
    [write, reloadAll],
  );

  /**
   * Liest erst, wenn alles fertig ist, was beim Aufruf schon wartet. Sonst
   * fehlte in der Sicherung, was die Seite schon zeigt. `queue` meldet nie
   * einen Fehler: Scheitert etwas davor, sagt es das selbst.
   */
  const exportData = useCallback(async () => {
    await queue.current;
    const { repo } = latest.current;
    if (!repo) throw new Error("Speicher ist noch nicht bereit");
    return repo.exportAll();
  }, []);

  const markHandedOver = useCallback(
    (changes: GtdChanges, token?: string) =>
      write(async (r) => {
        // Aus der Datenbank wie bei den Kennungen: Aus einem veralteten Stand
        // käme zurück, was ein anderer Tab gerade herausgenommen hat.
        const written = await r.updateGtdStates(
          (states) =>
            gtdFeature.applyHandoverAll(
              states,
              changes,
              new Date().toISOString(),
            ),
          token,
        );
        if (!written) return;
        const { put, remove, sent } = written;
        apply((s) => {
          const byPerson = new Map(s.gtdStates.map((g) => [g.personId, g]));
          for (const id of remove) byPerson.delete(id);
          for (const g of put) byPerson.set(g.personId, g);
          return {
            ...s,
            gtdStates: [...byPerson.values()],
            gtdSent: withSent(s.gtdSent, sent),
          };
        });
      }),
    [write, apply],
  );

  // Was gilt, lesen `markHandedOver`, `markUnconfirmed` und `markGtdRevoked`
  // aus der Datenbank und schreiben in derselben Transaktion: Was ein anderer
  // Tab gespeichert hat, ist hier vielleicht noch nicht angekommen. Eine
  // Bestätigung von dort ließe sonst einen Brief ohne Vermerk hinausgehen.
  const markUnconfirmed = useCallback(
    (refs: string[]) =>
      write(async (r) => {
        const changed = await r.updateGtdSent((stored) => {
          const known = new Map(stored.map((s) => [s.ref, s.state]));
          return [...new Set(refs)]
            .filter((ref) => known.get(ref) !== "unconfirmed")
            .map((ref): GtdSent => ({ ref, state: "unconfirmed" }));
        });
        if (changed.length === 0) return;
        apply((s) => ({ ...s, gtdSent: withSent(s.gtdSent, changed) }));
      }),
    [write, apply],
  );

  const connectGtd = useCallback(
    ({ url, token, key }: ConnectionParts) =>
      write(async (r) => {
        const settings: Settings = {
          ...latest.current.settings,
          reminderTarget: "gtd",
        };
        const gtdConnection: GtdConnection = {
          url,
          token,
          key,
          connectedAt: new Date().toISOString(),
          revoked: false,
        };
        await r.saveGtdConnection(gtdConnection, settings);
        apply((s) => ({ ...s, settings, gtdConnection }));
      }),
    [write, apply],
  );

  const disconnectGtd = useCallback(
    () =>
      write(async (r) => {
        await r.saveGtdConnection(null);
        apply((s) => ({ ...s, gtdConnection: null }));
      }),
    [write, apply],
  );

  const markGtdRevoked = useCallback(
    (token: string) =>
      write(async (r) => {
        const gtdConnection = await r.updateGtdConnection((stored) =>
          stored?.token === token ? { ...stored, revoked: true } : null,
        );
        if (!gtdConnection) return;
        apply((s) => ({ ...s, gtdConnection }));
      }),
    [write, apply],
  );

  /** Schreibt geänderte Kalender-Stände, erst in die Datenbank, dann hierher. */
  const updateCalendar = useCallback(
    (change: { add: CalendarEvent[]; drop: string[] }) =>
      write(async (r) => {
        const { put, remove } = applyCalendarChanges(
          latest.current.calendarStates,
          // Verstrichene Einträge ohne Erinnerung braucht niemand mehr.
          {
            add: change.add,
            drop: [...change.drop, ...calendarChanges.expired],
          },
          new Date().toISOString(),
        );
        await r.updateCalendarStates(put, remove);
        apply((s) => {
          const byPerson = new Map(
            s.calendarStates.map((c) => [c.personId, c]),
          );
          for (const id of remove) byPerson.delete(id);
          for (const c of put) byPerson.set(c.personId, c);
          return { ...s, calendarStates: [...byPerson.values()] };
        });
      }),
    [write, calendarChanges, apply],
  );
  const markCalendarExported = useCallback(
    (events: CalendarEvent[]) => updateCalendar({ add: events, drop: [] }),
    [updateCalendar],
  );
  const markCalendarRemoved = useCallback(
    (uids: string[]) => updateCalendar({ add: [], drop: uids }),
    [updateCalendar],
  );

  const value = useMemo<AppData>(
    () => ({
      status,
      persons,
      vaccinationCounts,
      urgencies,
      person,
      vaccinations,
      decisions,
      recommendations,
      ruleState: state.ruleState,
      settings,
      today,
      rulebook,
      reminderTarget: target,
      gtd,
      calendar,
      restoreCount: state.restoreCount,
      actions: {
        createPerson,
        updatePerson,
        selectPerson,
        deletePerson,
        importProfiles,
        saveVaccination,
        deleteVaccination,
        importVaccinations,
        saveDecisions,
        deleteDecisions,
        answerPractice,
        dismissNotices,
        updateSettings,
        restore,
        exportData,
        markHandedOver,
        markUnconfirmed,
        connectGtd,
        disconnectGtd,
        markGtdRevoked,
        markCalendarExported,
        markCalendarRemoved,
      },
    }),
    [
      status,
      persons,
      vaccinationCounts,
      urgencies,
      person,
      vaccinations,
      decisions,
      recommendations,
      state.ruleState,
      settings,
      today,
      rulebook,
      target,
      gtd,
      calendar,
      state.restoreCount,
      createPerson,
      updatePerson,
      selectPerson,
      deletePerson,
      importProfiles,
      saveVaccination,
      deleteVaccination,
      importVaccinations,
      saveDecisions,
      deleteDecisions,
      answerPractice,
      dismissNotices,
      updateSettings,
      restore,
      exportData,
      markHandedOver,
      markUnconfirmed,
      connectGtd,
      disconnectGtd,
      markGtdRevoked,
      markCalendarExported,
      markCalendarRemoved,
    ],
  );

  return (
    <AppDataContext.Provider value={value}>
      {props.children}
    </AppDataContext.Provider>
  );
}

export function useAppData(): AppData {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData braucht einen AppDataProvider");
  return value;
}
