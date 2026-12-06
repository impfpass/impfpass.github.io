import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";
import { gtdFeature } from "@/app/gtd/feature";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { PhoneTour } from "../tour/PhoneTour";
import { versionLine } from "./version";

export function InfoScreen() {
  const { rulebook } = useAppData();
  const [tourOpen, setTourOpen] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/einstellungen"
        className="flex min-h-11 items-center gap-1 self-start text-muted-foreground"
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
        {T.settings.title}
      </Link>
      <h1 className="text-2xl font-semibold">{T.info.title}</h1>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setTourOpen(true)}
          className="inline-flex min-h-11 items-center self-start underline"
        >
          {T.tour.open}
        </button>
        <a
          href={T.common.wikiUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center self-start underline"
        >
          {T.common.wikiLink}
        </a>
      </div>
      <PhoneTour open={tourOpen} onClose={() => setTourOpen(false)} />
      <p>{T.info.notMedicalAdvice}</p>
      <p>{gtdFeature.privacyText}</p>
      <p>{T.info.backup}</p>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{T.info.rules}</h2>
        <p>{T.info.edition(rulebook.edition)}</p>
        <p>{T.info.rulebook(rulebook.version)}</p>
        <h3 className="font-semibold">{T.info.sources}</h3>
        <ul className="flex flex-col gap-1">
          {rulebook.sources.map((s) => (
            <li key={s.url}>
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center underline"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <p>{T.info.derived}</p>
        <p>{T.info.rulesLicense}</p>
        <a
          href={T.info.rulesLicenseUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center self-start underline"
        >
          {T.info.rulesLicenseLink}
        </a>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{T.licenseScreen.title}</h2>
        <p>{T.licenseScreen.ownLicense}</p>
        <a
          href={T.licenseScreen.ownLicenseUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center self-start underline"
        >
          {T.licenseScreen.ownLicenseLink}
        </a>
        <a
          href={T.licenseScreen.sourceCodeUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center self-start underline"
        >
          {T.licenseScreen.sourceCodeLink}
        </a>
        <p>{T.licenseScreen.infoText}</p>
        {/* Innerhalb der App: In der App vom Home-Bildschirm gibt es keinen
            Zurück-Knopf, aus einer geöffneten Datei käme man nicht heraus. */}
        <Link
          href="/einstellungen/info/lizenzen"
          className="inline-flex min-h-11 items-center self-start underline"
        >
          {T.licenseScreen.infoLink}
        </Link>
      </section>
      <p className="text-muted-foreground">{versionLine()}</p>
    </div>
  );
}
