import { Fragment } from "react";
import type { Recommendation } from "@/core/rules/types";
import { usePersonTexts } from "../usePersonTexts";
import { perPart } from "./perPart";
import { noteText, shownNotes } from "./reasonTexts";

/** Hinweise unter der Begründung. */
export function Notes({ recs }: { recs: Recommendation[] }) {
  const P = usePersonTexts();
  const N = P.rec.detail.notes;
  return perPart(recs, shownNotes, (note) => noteText(note, P)).map(
    ({ key, item, prefix }) => (
      <Fragment key={key}>
        <p>
          {prefix}
          {noteText(item, P)}
        </p>
        {item.kind === "measles_proof" && (
          <a
            href={N.measlesProofUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-11 self-start py-2 underline"
          >
            {N.measlesProofLink}
          </a>
        )}
      </Fragment>
    ),
  );
}
