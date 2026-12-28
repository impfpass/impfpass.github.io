import type { ReactNode } from "react";
import { render, waitFor } from "@testing-library/react";
import { Router } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { AppDataProvider, useAppData, type AppData } from "@/app/data/AppData";
import {
  DEFAULT_ANSWERS,
  DEFAULT_SETTINGS,
  type CalendarState,
  type Decision,
  type GtdConnection,
  type GtdSent,
  type GtdState,
  type ISODate,
  type Person,
  type RuleState,
  type Settings,
  type Vaccination,
} from "@/core/model";
import type { Rulebook } from "@/core/rules/types";
import {
  openRepository,
  type DatabaseEvents,
  type Repository,
} from "@/core/storage/repository";
import { shot } from "./rules";

export function testPerson(overrides: Partial<Person> = {}): Person {
  return {
    id: "p1",
    name: "Christa",
    birthDate: "1967-03-15",
    answers: DEFAULT_ANSWERS,
    createdAt: "2026-11-26T10:00:00.000Z",
    ...overrides,
  };
}

export function testVaccination(
  overrides: Partial<Vaccination> = {},
): Vaccination {
  return {
    id: "v1",
    personId: "p1",
    date: "2020-05-04",
    datePrecision: "day",
    productId: "boostrix-polio",
    label: "Boostrix Polio",
    diseases: ["tetanus", "diphtheria", "pertussis", "polio"],
    source: "manual",
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    ...overrides,
  };
}

/** Schreibt Testdaten in die (frische) fake-IndexedDB. */
export async function seed(data: {
  persons?: Person[];
  vaccinations?: Vaccination[];
  settings?: Settings;
  decisions?: Decision[];
  ruleStates?: RuleState[];
  gtdStates?: GtdState[];
  gtdSent?: GtdSent[];
  gtdConnection?: GtdConnection;
  calendarStates?: CalendarState[];
}) {
  const repo = await openRepository();
  for (const p of data.persons ?? [testPerson()]) await repo.savePerson(p);
  for (const v of data.vaccinations ?? []) await repo.saveVaccination(v);
  await repo.saveDecisions(data.decisions ?? []);
  for (const s of data.ruleStates ?? []) await repo.saveRuleState(s);
  for (const s of data.gtdStates ?? []) await repo.saveGtdState(s);
  await repo.saveGtdSent(data.gtdSent ?? []);
  await repo.saveGtdConnection(data.gtdConnection ?? null);
  await repo.updateCalendarStates(data.calendarStates ?? [], []);
  await repo.saveSettings(data.settings ?? DEFAULT_SETTINGS);
  return repo;
}

/**
 * Schreibt ein Kind, geboren am 14.01.2027. `shots` sind Tag, Impfstoff und
 * Genauigkeit; die Kennung der Impfung ist `v1`, `v2` …
 */
export function seedChild(
  input: {
    person?: Partial<Person>;
    shots?: Parameters<typeof shot>[];
    /** Weitere Angaben zu den Impfungen, je Kennung. */
    details?: Record<string, Partial<Vaccination>>;
    decisions?: (Omit<Decision, "personId" | "at"> & { at?: string })[];
  } = {},
) {
  return seed({
    persons: [testPerson({ birthDate: "2027-01-14", ...input.person })],
    vaccinations: (input.shots ?? []).map((args, i) => ({
      ...shot(...args),
      id: `v${i + 1}`,
      ...input.details?.[`v${i + 1}`],
    })),
    decisions: (input.decisions ?? []).map((d) => ({
      at: "2027-03-15T10:00:00.000Z",
      ...d,
      personId: "p1",
    })),
  });
}

/**
 * Rendert einen Bildschirm mit echter Datenanbindung und Hash-Routing.
 * `data()` liefert den jeweils aktuellen Stand von useAppData.
 * `options` geht an den Provider (Test-Regelwerk, fester Tag, eigener
 * Speicher).
 */
export async function renderWithData(
  ui: ReactNode,
  route = "/",
  options: {
    rulebook?: Rulebook;
    today?: ISODate;
    open?: (events?: DatabaseEvents) => Promise<Repository>;
  } = {},
) {
  window.location.hash = route;
  let latest: AppData | null = null;
  function Probe() {
    latest = useAppData();
    return null;
  }
  const result = render(
    <AppDataProvider
      rulebook={options.rulebook}
      today={options.today}
      open={options.open}
    >
      <Router hook={useHashLocation}>
        {ui}
        <Probe />
      </Router>
    </AppDataProvider>,
  );
  const data = () => {
    if (!latest) throw new Error("AppData noch nicht gerendert");
    return latest;
  };
  await waitFor(() => expect(data().status).toBe("ready"));
  return { ...result, data };
}
