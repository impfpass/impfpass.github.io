import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { DISEASES } from "@/core/catalog/diseases";
import { formatDate } from "@/core/dates";
import type { Decision } from "@/core/model";
import { isChild } from "@/core/rules/audience";
import {
  isUnclear,
  leading,
  partsOf,
  toCards,
  type Card,
} from "@/core/rules/combine";
import { needsTbeQuestion } from "@/core/rules/questions";
import { T } from "@/texts";
import { useAppData } from "../data/AppData";
import { ReminderBanner } from "../calendar/ReminderBanner";
import { InstallHint } from "../InstallHint";
import { usePersonTexts } from "../usePersonTexts";
import { CardRow } from "./CardRow";
import { cardKey } from "./cardText";
import { DiscussCard } from "./DiscussCard";
import { ExpiredSection } from "./ExpiredSection";
import { groupForOverview, type Light } from "./lights";
import { NoticeBanner } from "./NoticeBanner";
import { otherHint } from "./otherHint";
import { RecommendationRow } from "./RecommendationRow";
import { TbeQuestion } from "./TbeQuestion";
import { UnclearCard } from "./UnclearCard";

const LIGHTS: Light[] = ["red", "orange", "yellow", "green", "grey"];

/** Der Grund für „Nicht nötig“, wenn alle Bestandteile der Karte denselben haben. */
function commonReason(card: Card, decisions: Decision[]): string | undefined {
  const [first, ...others] = partsOf(card).map(
    (part) => decisions.find((d) => d.recommendationId === part.id)?.reason,
  );
  return others.every((reason) => reason === first) ? first : undefined;
}

export function OverviewScreen() {
  const {
    person,
    vaccinations,
    decisions,
    recommendations,
    ruleState,
    rulebook,
    today,
  } = useAppData();
  const P = usePersonTexts();
  const cards = person ? toCards(recommendations, person.birthDate, today) : [];
  const groups = groupForOverview(cards, vaccinations);
  const notices = ruleState?.notices ?? [];
  const showTbe = person
    ? needsTbeQuestion(person, vaccinations, decisions, today)
    : false;

  return (
    // Je Profil neu: Fehlermeldungen und Aufgeklapptes gehören zum Profil.
    <div key={person?.id} className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">{T.overview.title}</h1>
      <InstallHint />
      <NoticeBanner notices={notices} />
      <ReminderBanner offer />
      {showTbe && <TbeQuestion />}
      {vaccinations.length === 0 && (
        <div className="flex flex-col items-start gap-4">
          <p>{P.overview.noVaccinations}</p>
          <Button asChild>
            <Link href="/impfungen/neu">{T.overview.addFirst}</Link>
          </Button>
        </div>
      )}
      {groups.discuss.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{P.overview.discuss.title}</h2>
          <ul className="flex flex-col gap-3">
            {groups.discuss.map((card) =>
              isUnclear(card) ? (
                <UnclearCard key={cardKey(card)} card={card} />
              ) : (
                <DiscussCard key={cardKey(card)} rec={leading(card)} />
              ),
            )}
          </ul>
        </section>
      )}
      {LIGHTS.map(
        (light) =>
          groups[light].length > 0 && (
            <section key={light} className="flex flex-col gap-2">
              <h2 className="text-xl font-semibold">
                {T.overview.groups[light]}
              </h2>
              <ul className="flex flex-col gap-2">
                {groups[light].map((card) => (
                  <RecommendationRow
                    key={cardKey(card)}
                    card={card}
                    light={light}
                  />
                ))}
              </ul>
            </section>
          ),
      )}
      {groups.others.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{T.overview.others}</h2>
          <ul className="flex flex-col divide-y">
            {groups.others.map(({ disease, last }) => {
              const hint = otherHint(disease, vaccinations);
              return (
                <li key={disease}>
                  <Link
                    href={`/impfungen/${last.id}`}
                    className="flex min-h-14 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">
                        {DISEASES[disease].name}
                      </span>
                      <span className="text-muted-foreground">
                        {T.overview.lastVaccinated(
                          formatDate(last.date, last.datePrecision),
                          last.datePrecision,
                        )}
                      </span>
                      {hint && (
                        <span className="text-muted-foreground">{hint}</span>
                      )}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {groups.hidden.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{T.overview.hidden}</h2>
          <ul className="flex flex-col divide-y">
            {groups.hidden.map((card) => (
              <CardRow
                key={cardKey(card)}
                card={card}
                text={
                  leading(card).status === "declined"
                    ? P.overview.declined
                    : P.overview.notNeeded(commonReason(card, decisions))
                }
              />
            ))}
          </ul>
        </section>
      )}
      {groups.expired.length > 0 && <ExpiredSection cards={groups.expired} />}
      <footer className="flex flex-col gap-1 text-muted-foreground">
        <p>
          {T.overview.footerEdition(
            rulebook.edition,
            formatDate(rulebook.version.slice(0, 10), "day"),
          )}
        </p>
        <p>{T.overview.footerAdvice}</p>
        {person && isChild(person.birthDate, today) && (
          <p>{P.overview.footerPractice}</p>
        )}
      </footer>
    </div>
  );
}
