import { ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { diseaseLabel } from "@/core/catalog/diseases";
import { formatDate } from "@/core/dates";
import type { Vaccination } from "@/core/model";
import { vaccinationName } from "../format";

export function VaccinationRow({
  vaccination: v,
}: {
  vaccination: Vaccination;
}) {
  const name = vaccinationName(v);
  const diseases = diseaseLabel(v.diseases);
  return (
    <Link
      href={`/impfungen/${v.id}`}
      className="flex min-h-14 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"
    >
      {/* Bei großer Schrift steht das Datum über dem Namen. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <span className="w-24 shrink-0 tabular-nums">
          {formatDate(v.date, v.datePrecision)}
        </span>
        <span className="flex min-w-0 flex-1 basis-20 flex-col hyphens-auto">
          <span className="font-medium break-words">{name}</span>
          {/* Ohne Impfstoff ist die Bezeichnung oft schon der Name der Krankheiten. */}
          {diseases !== name && (
            <span className="text-muted-foreground">{diseases}</span>
          )}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
    </Link>
  );
}
