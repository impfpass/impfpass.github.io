import { childCovid19Rule } from "./child/covid19";
import { childHepatitisBRule } from "./child/hepatitisB";
import { childHibRule } from "./child/hib";
import { childInfluenzaRule } from "./child/influenza";
import { childMeningococcalBRule } from "./child/meningococcalB";
import { childMmrRule } from "./child/mmr";
import { childPertussisRule } from "./child/pertussis";
import { childPneumococcalRule } from "./child/pneumococcal";
import { childPolioRule } from "./child/polio";
import { childRotavirusRule } from "./child/rotavirus";
import { childRsvAntibodyRule } from "./child/rsvAntibody";
import { childTbeRule } from "./child/tbe";
import { childTdRule } from "./child/td";
import { childVaricellaRule } from "./child/varicella";
import { covid19Rule } from "./recommendations/covid19";
import { EB27_URL } from "./recommendations/eb27";
import { EB37_URL } from "./recommendations/eb37";
import {
  FI_ENCEPUR,
  FI_ENCEPUR_KINDER,
  FI_FSME_IMMUN,
  FI_FSME_IMMUN_JUNIOR,
  FI_GARDASIL_9,
} from "./recommendations/fachinfo";
import { hepatitisARule } from "./recommendations/hepatitisA";
import { hepatitisBRule } from "./recommendations/hepatitisB";
import { hpvRule } from "./recommendations/hpv";
import { influenzaRule } from "./recommendations/influenza";
import { meningococcalAcwyRule } from "./recommendations/meningococcalAcwy";
import { mmrRule } from "./recommendations/mmr";
import { pertussisRule } from "./recommendations/pertussis";
import { pneumococcalRule } from "./recommendations/pneumococcal";
import { polioRule } from "./recommendations/polio";
import { rsvRule } from "./recommendations/rsv";
import { tbeRule } from "./recommendations/tbe";
import { tdRule } from "./recommendations/td";
import { varicellaRule } from "./recommendations/varicella";
import { zosterRule } from "./recommendations/zoster";
import type { Rulebook } from "./types";

export const RULEBOOK: Rulebook = {
  version: "2026-12-22.1",
  edition: "Epid. Bull. 4/2026, geprüft bis Epid. Bull. 50/2026",
  sources: [
    {
      label: "STIKO-Empfehlungen 2026, Epid. Bull. 4/2026",
      url: "https://www.rki.de/DE/Aktuelles/Publikationen/Epidemiologisches-Bulletin/2026/04_26.pdf?__blob=publicationFile",
    },
    {
      label: "COVID-19-Beschluss, Epid. Bull. 28/2026",
      url: "https://www.rki.de/DE/Aktuelles/Publikationen/Epidemiologisches-Bulletin/2026/28_26.pdf?__blob=publicationFile",
    },
    {
      label: "Herpes-zoster-Beschluss, Epid. Bull. 45/2025",
      url: "https://www.rki.de/DE/Aktuelles/Publikationen/Epidemiologisches-Bulletin/2025/45_25.pdf?__blob=publicationFile",
    },
    { label: FI_FSME_IMMUN.edition, url: FI_FSME_IMMUN.url },
    { label: FI_ENCEPUR.edition, url: FI_ENCEPUR.url },
    {
      label: "Reiseimpfempfehlungen STIKO/DTG 2026, Epid. Bull. 27/2026",
      url: EB27_URL,
    },
    { label: "RSV-Beschluss, Epid. Bull. 37/2026", url: EB37_URL },
    { label: FI_GARDASIL_9.edition, url: FI_GARDASIL_9.url },
    { label: FI_FSME_IMMUN_JUNIOR.edition, url: FI_FSME_IMMUN_JUNIOR.url },
    { label: FI_ENCEPUR_KINDER.edition, url: FI_ENCEPUR_KINDER.url },
  ],
  changes: [
    {
      version: "2026-11-27.2",
      ids: ["hepatitis_a"],
      validSince: "2026-07-02",
      audience: "adult",
      text: "ImpfPass erinnert an fehlende Dosen einer angefangenen Hepatitis-A-Serie und zeigt, wann sie vollständig ist.",
    },
    {
      version: "2026-11-27.2",
      ids: ["hepatitis_b"],
      validSince: "2026-01-22",
      audience: "adult",
      text: "ImpfPass führt eine angefangene Hepatitis-B-Serie auch ohne beruflichen Grund zu Ende.",
    },
    {
      version: "2026-12-22.1",
      ids: ["meningococcal_acwy"],
      validSince: "2026-01-22",
      audience: "adult",
      text: "Die STIKO empfiehlt die Impfung gegen Meningokokken ACWY bis zum 25. Geburtstag, wenn sie in der Jugend versäumt wurde.",
    },
    {
      version: "2026-12-22.1",
      ids: ["hpv"],
      validSince: "2026-01-22",
      audience: "adult",
      text: "ImpfPass erinnert an fehlende Dosen einer HPV-Serie, die vor dem 18. Geburtstag begonnen wurde.",
    },
    {
      version: "2026-12-22.1",
      ids: ["polio"],
      validSince: "2026-01-22",
      audience: "adult",
      text: "ImpfPass erkennt jetzt, wenn nach der Grundimmunisierung gegen Kinderlähmung die Auffrischung fehlt.",
    },
  ],
  rules: [
    tdRule,
    pertussisRule,
    polioRule,
    mmrRule,
    varicellaRule,
    hepatitisBRule,
    hepatitisARule,
    influenzaRule,
    covid19Rule,
    pneumococcalRule,
    zosterRule,
    rsvRule,
    tbeRule,
    meningococcalAcwyRule,
    hpvRule,
  ],
  childRules: [
    childTdRule,
    childPertussisRule,
    childPolioRule,
    childHibRule,
    childHepatitisBRule,
    childPneumococcalRule,
    childMeningococcalBRule,
    childRotavirusRule,
    childRsvAntibodyRule,
    childMmrRule,
    childVaricellaRule,
    meningococcalAcwyRule,
    hpvRule,
    childInfluenzaRule,
    childCovid19Rule,
    hepatitisARule,
    childTbeRule,
  ],
};
