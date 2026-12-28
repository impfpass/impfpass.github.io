import { useState } from "react";
import { Route, Router, Switch, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import type { Repository } from "@/core/storage/repository";
import { CalendarScreen } from "./calendar/CalendarScreen";
import { AppDataProvider, useAppData } from "./data/AppData";
import { EntryDetail } from "./entry/EntryDetail";
import { EntryForm } from "./entry/EntryForm";
import { gtdFeature } from "@/app/gtd/feature";
import { ListScreen } from "./list/ListScreen";
import { OverviewScreen } from "./overview/OverviewScreen";
import { AddProfileScreen } from "./profiles/AddProfileScreen";
import { ExportProfilesScreen } from "./profiles/ExportProfilesScreen";
import { ImportProfilesScreen } from "./profiles/ImportProfilesScreen";
import { CombinedDetail } from "./recommendation/CombinedDetail";
import { RecommendationDetail } from "./recommendation/RecommendationDetail";
import { InfoScreen } from "./settings/InfoScreen";
import { LicenseExplanationsScreen } from "./settings/LicenseExplanationsScreen";
import { LicensesScreen } from "./settings/LicensesScreen";
import { LicenseTextsScreen } from "./settings/LicenseTextsScreen";
import { SettingsScreen } from "./settings/SettingsScreen";
import { SetupScreen } from "./setup/SetupScreen";
import { useStepStart } from "./setup/useStepStart";
import { ScrollPosition } from "./ScrollPosition";
import { Shell } from "./Shell";
import { StorageError } from "./StorageError";
import { StartTour } from "./tour/PhoneTour";
import { TransferScreen } from "./transfer/TransferScreen";
import { T } from "@/texts";

/**
 * Formular für eine neue Impfung. `reselect` zählt, wie oft der Tab
 * „Neue Impfung“ erneut angetippt wurde: Nach dem Speichern öffnet das ein
 * leeres Formular, während der Eingabe bleibt alles stehen.
 */
function NewEntry({ reselect }: { reselect: number }) {
  // Neuer Schlüssel = leeres Formular für die nächste Impfung
  const [round, setRound] = useState(0);
  const [saved, setSaved] = useState(false);
  const [seenReselect, setSeenReselect] = useState(reselect);
  const heading = useStepStart(round);
  const next = () => {
    setRound((n) => n + 1);
    setSaved(false);
  };
  if (reselect !== seenReselect) {
    setSeenReselect(reselect);
    if (saved) next();
  }
  return (
    <EntryForm
      key={round}
      headingRef={heading}
      onAddAnother={next}
      onSaved={() => setSaved(true)}
    />
  );
}

function EditEntry({ id }: { id: string }) {
  const { vaccinations } = useAppData();
  const existing = vaccinations.find((v) => v.id === id);
  if (!existing) return <EntryDetail id={id} />;
  return <EntryForm key={id} existing={existing} />;
}

/**
 * `tourOnStart`: Tour beim Start zeigen, solange sie nicht abgeschaltet ist.
 * Tests, die nicht die Tour prüfen, schalten sie damit ab.
 */
function Screens({ tourOnStart }: { tourOnStart: boolean }) {
  const { status, person } = useAppData();
  const [location] = useLocation();
  const [reselectNew, setReselectNew] = useState(0);
  // Nur die eigene Fassung hat die Seite; sonst führt #/gtd zur Übersicht.
  const GtdScreen = gtdFeature.Screen;

  if (status === "loading") {
    return (
      <p className="p-6 text-muted-foreground" role="status">
        {T.app.loading}
      </p>
    );
  }
  if (status === "unavailable") return <StorageError />;
  if (status === "stale") return <StorageError stale />;
  const tour = <StartTour enabled={tourOnStart} />;
  if (!person) {
    // Bei der Einrichtung lassen sich Profile von einem anderen Handy übernehmen.
    // Die Tour steht an derselben Stelle wie in den übrigen Zweigen, damit
    // React sie nicht neu anlegt und sie nach der Übernahme nicht noch einmal
    // erscheint.
    if (location === "/profile/uebernehmen") {
      return (
        <>
          <main className="mx-auto flex min-h-dvh max-w-xl flex-col p-6">
            <ImportProfilesScreen />
          </main>
          {tour}
        </>
      );
    }
    return (
      <>
        <SetupScreen />
        {tour}
      </>
    );
  }

  // Seiten, auf denen man etwas eingibt, gehören zum Profil. Löscht ein anderer
  // Tab es, ginge das Angefangene sonst an das Profil, das danach erscheint.
  const { id: profile } = person;
  return (
    <>
      <Shell
        onReselect={(href) => {
          if (href === "/impfungen/neu") setReselectNew((n) => n + 1);
        }}
      >
        <Switch>
          <Route path="/">
            <OverviewScreen />
          </Route>
          <Route path="/impfungen">
            <ListScreen />
          </Route>
          <Route path="/impfungen/neu">
            <NewEntry key={profile} reselect={reselectNew} />
          </Route>
          <Route path="/impfungen/:id/bearbeiten">
            {(params) => <EditEntry id={params.id} />}
          </Route>
          <Route path="/impfungen/:id">
            {(params) => <EntryDetail key={params.id} id={params.id} />}
          </Route>
          <Route path="/empfehlungen/sechsfach">
            <CombinedDetail key={profile} />
          </Route>
          <Route path="/empfehlungen/:id">
            {(params) => (
              <RecommendationDetail
                key={`${profile}-${params.id}`}
                id={params.id}
              />
            )}
          </Route>
          <Route path="/einstellungen">
            <SettingsScreen />
          </Route>
          <Route path="/einstellungen/info">
            <InfoScreen />
          </Route>
          <Route path="/einstellungen/info/lizenzen">
            <LicensesScreen />
          </Route>
          <Route path="/einstellungen/info/lizenzen/texte">
            <LicenseTextsScreen />
          </Route>
          <Route path="/einstellungen/info/lizenzen/erklaert">
            <LicenseExplanationsScreen />
          </Route>
          <Route path="/uebernehmen">
            <TransferScreen key={profile} />
          </Route>
          <Route path="/profile/neu">
            <AddProfileScreen />
          </Route>
          <Route path="/profile/weitergeben">
            <ExportProfilesScreen />
          </Route>
          <Route path="/profile/uebernehmen">
            <ImportProfilesScreen />
          </Route>
          <Route path="/kalender">
            <CalendarScreen />
          </Route>
          {GtdScreen && (
            <Route path="/gtd">
              <GtdScreen />
            </Route>
          )}
          <Route>
            <OverviewScreen />
          </Route>
        </Switch>
      </Shell>
      {tour}
    </>
  );
}

export function App({
  open,
  tourOnStart = true,
}: {
  open?: () => Promise<Repository>;
  tourOnStart?: boolean;
}) {
  return (
    <AppDataProvider open={open}>
      <Router hook={useHashLocation}>
        <ScrollPosition />
        <gtdFeature.Provider>
          <Screens tourOnStart={tourOnStart} />
        </gtdFeature.Provider>
      </Router>
    </AppDataProvider>
  );
}
