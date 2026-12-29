// Alle Texte der Oberfläche an einer Stelle, damit Begriffe einheitlich bleiben.
import type { DiseaseId } from "./core/catalog/diseases";
import type { Audience } from "./core/rules/audience";
import type { ExpiredCause, UnclearCause } from "./core/rules/types";

/** „Hans“, „Hans und Christa“, „Hans, Christa und Paul“ */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
}

/** „zu dieser Dosis“, „zu diesen Dosen“ */
const toDoses = (n: number) =>
  n === 1 ? "zu dieser Dosis" : "zu diesen Dosen";

/** „Letzte Impfung am 01.02.2032.“, ohne Tag „Letzte Impfung 2032.“ */
const lastVaccination = (date: string, exact: boolean) =>
  `Letzte Impfung ${exact ? "am " : ""}${date}.`;

/** „1 Impfung“, „2 Impfungen“ */
function vaccinationCount(n: number): string {
  return `${n} ${n === 1 ? "Impfung" : "Impfungen"}`;
}

/** „Eingetragen ist 1 von 3 Impfungen“, „Eingetragen sind 2 von 3 Impfungen“ */
function enteredOf(given: number, total: number): string {
  return `Eingetragen ${given === 1 ? "ist" : "sind"} ${given} von ${vaccinationCount(total)}`;
}

/** „Eingetragen ist 1 Dosis.“, „Eingetragen sind 2 Dosen.“, ohne Dosis leer. */
function enteredDoses(n: number): string {
  if (n === 0) return "";
  return `Eingetragen ${n === 1 ? "ist 1 Dosis" : `sind ${n} Dosen`}.`;
}

/** Hängt die Zahl der eingetragenen Dosen an, wenn es welche gibt. */
function withDoses(text: string, n: number): string {
  return [text, enteredDoses(n)].filter(Boolean).join(" ");
}

/** „Eine eingetragene Dosis zählt nicht mit“, „2 eingetragene Dosen zählen nicht mit“ */
function uncountedDoses(n: number): string {
  return n === 1
    ? "Eine eingetragene Dosis zählt nicht mit"
    : `${n} eingetragene Dosen zählen nicht mit`;
}

/** Hängt einen Punkt an, wenn der Text nicht schon mit einem Satzzeichen endet. */
function sentence(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

function backupSummary(
  date: string,
  names: readonly string[],
  count: number,
): string {
  const forWhom = names.length > 0 ? ` für ${joinNames(names)}` : "";
  return `Die Sicherung vom ${date}${forWhom} enthält ${count} ${count === 1 ? "Impfung" : "Impfungen"}.`;
}

/**
 * Texte der Erinnerungen, die für jedes Ziel gleich sind. Sie landen in der
 * GTD-App und im Kalender; wer sie ändert, ändert die Übergabe ans GTD.
 */
const REMINDER_ITEMS = {
  title: (person: string, name: string, detail: string) =>
    `${person}: Impfung gegen ${name}${detail}, Termin beim Arzt ausmachen`,
  dose: (n: number) => `, ${n}. Dosis`,
  booster: ", Auffrischung",
  season: (label: string) => `, Saison ${label}`,
  dueFrom: (date: string) => `Fällig ab ${date}`,
  dueFromAge: (date: string, age: number) =>
    `Fällig ab ${date} (${age}. Geburtstag)`,
  dueNow: "Jetzt fällig",
  earliest: (date: string) => `Frühestens ab ${date}`,
  latest: (date: string) => `, spätestens bis ${date}`,
  seasonYearly: (label: string) => `Jährliche Impfung für die Saison ${label}`,
  seasonEarliest: (date: string) => `, frühestens ab ${date}`,
  // Kinder: alles, was bei einem Arzttermin zusammen fällig ist
  // Mit dem Termin im Titel, sonst wären zwei Einträge eines Tages nicht zu
  // unterscheiden.
  appointmentTitle: (person: string, doctor: boolean, date: string) =>
    `${person}: Impftermin beim ${doctor ? "Arzt" : "Kinderarzt"} ausmachen (ab ${date})`,
  appointmentDue: (date: string) => `Fällig ab ${date} laut STIKO:`,
  appointmentLine: (name: string, dose: number | null, latest: string | null) =>
    `- ${name}${dose === null ? "" : `, ${dose}. Dosis`}${latest === null ? "" : ` (spätestens ${latest})`}`,
  // Sechsfach- oder Kombinationsimpfung ab dem 2. Geburtstag
  combinationTitle: (person: string, name: string, detail: string) =>
    `${person}: ${name}${detail}, Termin beim Arzt ausmachen`,
};

const REMINDER_QUESTIONS = {
  title: (person: string) =>
    `${person}: Beim nächsten Arztbesuch nach Impfungen fragen`,
  // Die Aktion kann zu jedem Profil gehören, deshalb ohne Ich- und Du-Form.
  description: (person: string) =>
    `Die STIKO empfiehlt diese Impfungen bei manchen Erkrankungen früher oder zusätzlich. Ob das für ${person} gilt, entscheidet die Ärztin oder der Arzt.`,
  earlier: (name: string) => `${name} schon jetzt?`,
  illness: (name: string) => `${name} wegen einer Erkrankung?`,
  serology: (name: string) => `${name}: Bluttest, ob Schutz besteht?`,
  unclear: (name: string) => `${name}: Ist noch eine Dosis nötig?`,
  // Rotaviren, wenn 12 Wochen ohne 1. Dosis vorbei sind
  lateStart: (name: string) => `${name}: Ist die Impfung noch möglich?`,
  unclearDescription:
    "Aus dem Impfpass lässt sich hier nicht ablesen, wie es weitergeht. Das entscheidet die Praxis.",
  answer: "Antworten in ImpfPass eintragen",
};

/** Erklärung unter dem Namen in den Auswahllisten, wo der Name allein nicht reicht. */
const DISEASE_HINTS: Partial<Record<DiseaseId, string>> = {
  rsv: "Impfung für Erwachsene",
  rsv_antibody: "für Babys, zum Beispiel Beyfortus",
};

/**
 * Wo Angaben liegen, als ganzer Satz. `sentNote` sagt bei einer Verbindung,
 * was davon hinausgeht (siehe `useSentNote`), sonst bleibt alles hier.
 */
const onDevice = (subject: string, sentNote: string | null, rest = "") =>
  sentNote
    ? `${subject} liegen auf diesem Gerät${rest}. ${sentNote}`
    : `${subject} bleiben auf diesem Gerät${rest}.`;

export const T = {
  app: {
    name: "ImpfPass",
    loading: "Wird geladen …",
  },
  // Steht als statischer Text in index.html, bis React startet (vite/bootFallback.ts)
  boot: {
    loading: "ImpfPass wird geladen …",
    tooOld:
      "Bleibt diese Meldung stehen, ist der Browser zu alt für ImpfPass. Nötig ist auf dem iPhone mindestens iOS 16.4, sonst ein aktueller Chrome, Edge, Firefox oder Safari.",
  },
  common: {
    cancel: "Abbrechen",
    close: "Schließen",
    saveFailed: "Speichern hat nicht geklappt. Bitte versuche es noch einmal.",
    diseaseHints: DISEASE_HINTS,
    // Adresse der Seite ohne https://, so wie sie in den Texten steht.
    siteHost: "impfpass.github.io",
    // Startseite des Wikis, für Handy-App, PC-App und README dieselbe.
    wikiLink: "Ausführliche Anleitung im Wiki",
    wikiUrl: "https://github.com/impfpass/impfpass.github.io/wiki",
  },
  nav: {
    label: "Hauptnavigation",
    overview: "Übersicht",
    list: "Impfungen",
    add: "Neue Impfung",
    settings: "Einstellungen",
  },
  installHint: {
    text: "Tipp: Tippe auf Teilen und dann auf ‚Zum Home-Bildschirm‘. Dann startet ImpfPass wie eine App und deine Daten sind besser geschützt. Die App auf dem Home-Bildschirm hat einen eigenen Speicher: Speichere hier vorher eine Sicherung und stelle sie dort in den Einstellungen wieder her.",
    dismiss: "Hinweis ausblenden",
  },
  // Tour beim Start, in Handy-App und PC-App (src/components/Tour.tsx)
  tour: {
    progress: (n: number, total: number) => `${n} von ${total}`,
    skip: "Überspringen",
    back: "Zurück",
    next: "Weiter",
    done: "Los geht’s",
    dontShow: "Beim Start nicht mehr zeigen",
    open: "Tour ansehen",
    privacy: "Deine Daten bleiben auf diesem Gerät, es gibt keinen Server.",
    // `pcAddress`: Adresse der PC-App der laufenden Fassung (importPageAddress),
    // `privacy`: wo die Daten bleiben, je Fassung (gtdFeature.tourPrivacy)
    phone: (pcAddress: string, privacy: string) => [
      {
        title: "Dein Impfpass auf dem Handy",
        text: `ImpfPass zeigt deine Impfungen und sagt dir, welche Impfungen die STIKO für dich und deine Kinder empfiehlt. ${privacy}`,
      },
      {
        title: "Impfungen eintragen",
        text: "Trag neue Impfungen mit Datum und Impfstoff ein. Unter Impfungen siehst du alle, sortiert nach Datum, Impfstoff oder Krankheit.",
      },
      {
        title: "Die Übersicht",
        text: "Die Übersicht ordnet die Empfehlungen: überfällig, jetzt fällig, bald fällig, geschützt, später. Jede Empfehlung nennt ihre Quelle im Epidemiologischen Bulletin.",
      },
      {
        title: "Alte Impfungen vom PC",
        text: `Am PC unter ${pcAddress} liest ein Chatbot die Fotos deines Papier-Impfpasses. Per QR-Code kommen die Impfungen dann aufs Handy.`,
      },
      {
        title: "Sicherung speichern",
        text: "Dein Impfpass liegt nur auf diesem Gerät. Speichere ab und zu eine Sicherung, unter Einstellungen. Dann ist er auch bei einem neuen Handy noch da.",
      },
    ],
    pc: [
      {
        title: "Alte Impfungen übernehmen",
        text: "Mit ImpfPass am PC überträgst du die Einträge aus deinem Papier-Impfpass aufs Handy. Alles bleibt in diesem Browser.",
      },
      {
        title: "Fotos und Chatbot",
        text: "Fotografiere die Seiten und gib sie mit der Anleitung einem Chatbot. Die Fotos landen dabei beim Anbieter des Chatbots.",
      },
      {
        title: "Tabelle prüfen",
        text: "Füge die Antwort des Chatbots ein. ImpfPass zeigt sie als Tabelle, du korrigierst unsichere Felder.",
      },
      {
        title: "Aufs Handy übertragen",
        text: "Öffne auf dem Handy ImpfPass und scanne die QR-Codes. Eine Datei oder Text gehen auch.",
      },
      {
        title: "Entwurf löschen",
        text: "Ist alles auf dem Handy, lösch den Entwurf auf diesem PC. Sonst bleibt er in diesem Browser gespeichert.",
      },
    ],
  },
  storageError: {
    title: "Speichern nicht möglich",
    text: "ImpfPass kann auf diesem Gerät keine Daten speichern. Das passiert zum Beispiel im privaten Modus des Browsers. Öffne ImpfPass in einem normalen Fenster.",
    /** Gespeichert, aber das Neuladen danach ist gescheitert. */
    staleTitle: "ImpfPass neu öffnen",
    staleText:
      "Die Daten sind gespeichert, ImpfPass zeigt aber noch den alten Stand. Schließe ImpfPass ganz und öffne es wieder.",
  },
  setup: {
    title: "Willkommen",
    intro: (sentNote: string | null) =>
      `Trag deinen Namen und dein Geburtsdatum ein. ${onDevice("Die Angaben", sentNote)} Richtest du ImpfPass für dein Kind ein, trag Name und Geburtsdatum des Kindes ein.`,
    iosHint:
      "Auf dem iPhone: Füge ImpfPass zuerst zum Home-Bildschirm hinzu (Teilen, dann ‚Zum Home-Bildschirm‘) und starte es von dort. Was du hier in Safari einträgst, erscheint in der App auf dem Home-Bildschirm nicht.",
    name: "Name",
    birthDate: "Geburtsdatum",
    submit: "Weiter",
    startTitle: "Wie möchtest du anfangen?",
    startImport: "Alte Impfungen vom PC übernehmen",
    startImportHelp: (address: string) =>
      `Am PC kann ein Chatbot die Fotos deines Impfpasses lesen, und du prüfst alles in einer großen Tabelle. Öffne dazu am PC ${address}. Danach überträgst du die Impfungen mit QR-Codes hierher.`,
    startManual: "Einträge selbst eingeben",
    restoreHint: "Du hast schon eine Sicherung von ImpfPass?",
    profilesHint: "Du hast Profile von einem anderen Handy?",
    errors: {
      nameMissing: "Bitte gib einen Namen ein.",
      birthDateMissing: "Bitte gib das Geburtsdatum ein.",
      birthDateInvalid: "Bitte gib ein gültiges Geburtsdatum ein.",
      birthDateFuture: "Das Geburtsdatum liegt in der Zukunft.",
    },
  },
  answers: {
    title: "Angaben für Empfehlungen",
    intro: (sentNote: string | null) =>
      `Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. ${onDevice("Diese Angaben", sentNote, ", du kannst sie später in den Einstellungen ändern")}`,
    preterm: "Vor der vollendeten 37. Schwangerschaftswoche geboren",
    pretermHelp:
      "Für Empfehlungen ab 18 Jahren spielt das keine Rolle. Du kannst die Angabe ausschalten.",
    chronic: "Ich habe eine chronische Erkrankung",
    chronicHelp:
      "Bei manchen Impfungen empfiehlt die STIKO Menschen mit bestimmten Grunderkrankungen, früher zu impfen. Ob das für dich gilt, entscheidet deine Ärztin oder dein Arzt. ImpfPass zeigt dir dafür Karten „Mit dem Arzt besprechen“.",
    fsmeQuestion:
      "Hältst du dich in FSME-Risikogebieten im Freien auf, zu Hause oder im Urlaub (Garten, Wald, Wandern)?",
    fsmeYes: "Ja",
    fsmeNo: "Nein",
    fsmeOpen: "Weiß ich nicht",
    fsmeHelp:
      "FSME wird durch Zecken übertragen. Welche Landkreise als Risikogebiet gelten, zeigt die Karte des Robert Koch-Instituts.",
    fsmeLink: "Karte der FSME-Risikogebiete (RKI)",
    fsmeLinkUrl:
      "https://www.rki.de/DE/Themen/Infektionskrankheiten/Infektionskrankheiten-A-Z/F/FSME/Karte.html",
    jobTitle: "Beruf und Tierkontakt",
    jobPatients: "Ich arbeite mit Patienten oder Pflegebedürftigen.",
    jobCommunity:
      "Ich arbeite in einer Kita, Schule oder anderen Gemeinschaftseinrichtung.",
    jobBlood:
      "Ich habe Kontakt mit Blut oder anderen Körperflüssigkeiten, auch im Rettungsdienst oder bei der Polizei.",
    jobAnimals:
      "Ich habe regelmäßig direkten Kontakt zu Geflügel, Schweinen, Wildvögeln oder ähnlichen Tieren, beruflich oder privat.",
    jobHint:
      "Für Impfungen wegen des Berufs ist meist die Betriebsärztin oder der Betriebsarzt zuständig, die Kosten trägt der Arbeitgeber.",
    back: "Zurück",
  },
  overview: {
    title: "Übersicht",
    lastVaccinated: (date: string, precision: "day" | "month" | "year") =>
      precision === "day"
        ? `zuletzt geimpft am ${date}`
        : `zuletzt geimpft ${date}`,
    noVaccinations:
      "Du hast noch keine Impfungen eingetragen. Bis dahin steht hier fast alles unter „Jetzt fällig“.",
    addFirst: "Impfung eintragen",
    groups: {
      red: "Überfällig",
      orange: "Jetzt fällig",
      yellow: "Bald fällig",
      green: "Geschützt",
      grey: "Später",
    },
    makeAppointment: "Termin ausmachen",
    others: "Weitere Impfungen",
    otherHints: {
      rabiesComplete:
        "Grundimmunisierung vollständig. Für Reisen ist bei gesundem Immunsystem keine Auffrischung nötig. Nach einem Biss, Kratzer oder Kontakt mit einer Fledermaus trotzdem sofort zum Arzt.",
      rabiesTwo:
        "2 Dosen, bei gesundem Immunsystem ein anerkanntes Schema. Besteht weiter ein Risiko, empfiehlt die STIKO spätestens ein Jahr nach der 2. Dosis eine 3. Nach einem Biss, Kratzer oder Kontakt mit einer Fledermaus sofort zum Arzt.",
      rabiesOne:
        "Eine Dosis zählt noch nicht als Schutz. Nach einem Biss, Kratzer oder Kontakt mit einer Fledermaus sofort zum Arzt.",
      tuberculosis:
        "Die STIKO empfiehlt die BCG-Impfung nicht mehr. Eine Auffrischung gibt es nicht.",
      smallpox:
        "Keine Auffrischung vorgesehen. Bei einer Mpox-Impfung zählt die frühere Pockenimpfung mit, dann reicht meist 1 Dosis.",
    },
    hidden: "Ausgeblendet",
    declined: "Möchte ich nicht",
    notNeeded: (reason: string | undefined) =>
      reason ? `Nicht nötig: ${reason}` : "Nicht nötig",
    footerEdition: (edition: string, date: string) =>
      `STIKO-Stand: ${edition}, Regeln vom ${date}`,
    footerAdvice: "ImpfPass ersetzt keine ärztliche Beratung.",
    notice: {
      new: (text: string) => `Neu: ${sentence(text)} Betrifft dich.`,
      changed: (text: string) => `Geändert: ${text}`,
      dropped: (text: string) => `Entfällt: ${text}`,
      view: "Ansehen",
      dismiss: "Verstanden",
    },
    tbe: {
      question:
        "Du hast FSME-Impfungen eingetragen. Soll ImpfPass an die Auffrischungen erinnern?",
      yes: "Ja, erinnern",
      no: "Nein",
    },
    discuss: {
      title: "Mit dem Arzt besprechen",
      normalAge: (age: number) => `Für alle empfohlen ab ${age} Jahren.`,
      noNormal: "Ohne besonderen Grund nicht empfohlen.",
      serology: "Ob du geschützt bist, kann ein Bluttest klären.",
      targetGroup: (group: string) =>
        `Die STIKO empfiehlt sie früher oder zusätzlich für: ${group}`,
      doctorRecommends: "Arzt empfiehlt sie mir",
      notApplicable: "Trifft nicht zu",
      /** Steht nach der Antwort an der Stelle der Frage. */
      saved: {
        doctor_recommends: "Gemerkt: Arzt empfiehlt sie mir.",
        doctor_not_applicable: "Gemerkt: Trifft nicht zu.",
      },
    },
    /** Nimmt eine gerade gegebene Antwort zurück. */
    undo: "Rückgängig",
  },
  rec: {
    names: {
      td: "Tetanus und Diphtherie",
      pertussis: "Keuchhusten",
      polio: "Kinderlähmung (Polio)",
      mmr: "Masern, Mumps, Röteln",
      varicella: "Windpocken",
      hepatitis_b: "Hepatitis B",
      hepatitis_a: "Hepatitis A",
      influenza: "Grippe",
      covid19: "COVID-19",
      pneumococcal: "Pneumokokken",
      zoster: "Gürtelrose",
      rsv: "RSV",
      tbe: "FSME",
      hib: "Hib",
      rotavirus: "Rotaviren",
      meningococcal_b: "Meningokokken B",
      meningococcal_acwy: "Meningokokken ACWY",
      hpv: "HPV",
      rsv_antibody: "RSV-Schutz (Antikörper)",
    } as Record<string, string>,
    /** Zusammengefasste Karten; `parts` steht in der Zeile darunter. */
    combined: {
      six: "Sechsfach-Impfung",
      combination: "Kombinationsimpfung",
      parts: {
        td: "Tetanus, Diphtherie",
        pertussis: "Keuchhusten",
        polio: "Polio",
        hib: "Hib",
        hepatitis_b: "Hepatitis B",
      },
    },
    status: {
      overdueSince: (d: string) => `überfällig seit ${d}`,
      dueNow: "jetzt fällig",
      doseDue: (n: number | string) => `${n}. Dosis fällig`,
      doseOverdue: (n: number | string) => `${n}. Dosis überfällig`,
      doseOverdueSince: (n: number | string, d: string) =>
        `${n}. Dosis überfällig seit ${d}`,
      recommendedUntil: (age: number) =>
        `, empfohlen bis zum ${age}. Geburtstag`,
      given: "gegeben, keine weitere Dosis vorgesehen",
      practiceOpen: "geimpft, weitere Dosen klärt die Praxis",
      latest: (d: string) => `, spätestens ${d}`,
      seasonOpen: (label: string) => `für die Saison ${label} noch offen`,
      dueFrom: (d: string) => `fällig ab ${d}`,
      doseFrom: (n: number | string, d: string) => `${n}. Dosis ab ${d}`,
      seasonFrom: (label: string, d: string) =>
        `für die Saison ${label} ab ${d}`,
      seasonDone: (label: string) => `für die Saison ${label} geimpft`,
      protectedUntil: (d: string) => `geschützt bis ${d}`,
      protectedNoBooster: "geschützt, keine Auffrischung nötig",
      protectedOpen: "geschützt, Auffrischung derzeit nicht vorgesehen",
      nextSeason: (d: string) => `nächste Saison ab ${d}`,
      fromAge: (age: number, d: string) => `ab ${age} Jahren, also ab ${d}`,
      from: (d: string) => `ab ${d}`,
    },
    detail: {
      notFound: "Diese Empfehlung gibt es nicht.",
      why: "Warum",
      source: "Fundstelle",
      sourceLine: (
        edition: string,
        date: string,
        section: string,
        page: number | null,
      ) => `${edition} vom ${date}, ${section}${page ? `, S. ${page}` : ""}`,
      validSince: (d: string) => `Gilt seit ${d}`,
      earlierWithIllness:
        "Bei bestimmten Erkrankungen empfiehlt die STIKO diese Impfung früher.",
      acwyEarlierWithIllness:
        "Bei manchen Erkrankungen, etwa einem geschwächten Immunsystem oder fehlender Milz, empfiehlt die STIKO die Impfung schon früher.",
      doctorAnswer: "Antwort deiner Ärztin oder deines Arztes",
      doseAnswer: (doses: number) =>
        `Antwort deiner Ärztin oder deines Arztes ${toDoses(doses)}`,
      stillOpen: "Noch offen",
      answeredOn: (d: string) => `Geantwortet am ${d}`,
      entered: "Eingetragene Impfungen",
      noneEntered: "Noch keine passende Impfung eingetragen.",
      decisions: "Deine Entscheidung",
      wantNot: "Möchte ich nicht",
      notNeeded: "Nicht nötig",
      showAgain: "Wieder anzeigen",
      declinedText: "Du möchtest diese Impfung nicht. Sie ist ausgeblendet.",
      notNeededHint:
        "Die Impfung erscheint dann nicht mehr unter den Empfehlungen, auch nicht für spätere Auffrischungen. Mit „Wieder anzeigen“ holst du sie zurück.",
      notNeededReasons: {
        legend: "Warum ist die Impfung nicht nötig?",
        illness: "Erkrankung durchgemacht",
        serology: "Immunität per Bluttest belegt",
        otherCard: "In einem anderen Impfpass belegt",
        other: "Anderer Grund",
      },
      reasonLabel: "Grund",
      reasonMissing: "Bitte gib einen Grund ein.",
      save: "Speichern",
      cancel: "Abbrechen",
      reason: {
        booster: (lastDate: string, years: number, exact = true) =>
          `${lastVaccination(lastDate, exact)} Die nächste Auffrischung ist ${years} Jahre danach vorgesehen.`,
        // Nicht immer bestimmt die letzte Impfung den Termin (Pneumokokken).
        afterDose: (date: string, years: number, exact = true) =>
          `Eingetragen ist eine Impfung ${exact ? "vom" : "von"} ${date}. Die STIKO empfiehlt die nächste frühestens ${years} ${years === 1 ? "Jahr" : "Jahre"} danach.`,
        age: (age: number) =>
          `Die STIKO empfiehlt diese Impfung allen ab ${age} Jahren.`,
        withTd:
          "Die STIKO empfiehlt Erwachsenen, die nächste fällige Impfung gegen Tetanus und Diphtherie einmal mit Keuchhusten-Schutz zu bekommen.",
        series: (given: number, total: number) => `${enteredOf(given, total)}.`,
        catchUp: (given: number, total: number) =>
          `${enteredOf(given, total)} der Grundimmunisierung. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist. Dann rechnet ImpfPass mit den Auffrischungen weiter.`,
        started: (given: number, total: number) =>
          `${enteredOf(given, total)}. Eine angefangene Serie wird zu Ende geführt, fehlende Impfungen werden nachgeholt, ohne neu anzufangen.`,
        season: (label: string) => `Jährliche Impfung, Saison ${label}.`,
        job: "Empfohlen wegen deiner Tätigkeit.",
        tbe: "Empfohlen, weil du dich in FSME-Risikogebieten aufhältst.",
        doctor: "Deine Ärztin oder dein Arzt empfiehlt sie dir.",
        complete:
          "Die Impfungen sind vollständig, eine Auffrischung ist nicht vorgesehen.",
        rapid:
          "Die ersten drei Impfungen lagen nah beieinander, das war ein Schnellschema. Für einen langen Schutz folgt eine 4. Impfung 12 Monate nach der ersten.",
        longProtection:
          "Die Impfungen sind vollständig. Die STIKO rechnet mit einem Schutz für mindestens 10 bis 20 Jahre. Ob später eine Auffrischung nötig wird, ist derzeit offen.",
        none: "Die STIKO empfiehlt diese Impfung für dich derzeit nicht.",
        polioBooster:
          "Die Grundimmunisierung ist eingetragen, die einmalige Auffrischung fehlt. Sie zählt ab dem 4. Geburtstag und frühestens 2 Jahre nach der Grundimmunisierung.",
        polioLateClosing:
          "Zwischen der zweiten und der dritten Impfung lagen weniger als 6 Monate, deshalb hat erst eine spätere die Grundimmunisierung abgeschlossen. Die einmalige Auffrischung fehlt noch. Sie zählt ab dem 4. Geburtstag und frühestens 2 Jahre nach der Grundimmunisierung.",
        acwy: "Die STIKO empfiehlt die Impfung allen im Alter von 12 bis 14 Jahren. Wer sie verpasst hat, holt sie bis zum 25. Geburtstag nach.",
        hpv: "Die STIKO empfiehlt die Impfung allen im Alter von 9 bis 14 Jahren. Beginnt sie vor dem 15. Geburtstag, reichen 2 Dosen im Abstand von mindestens 5 Monaten, danach sind es 3. Versäumte Impfungen werden bis zum 18. Geburtstag nachgeholt.",
        hpvAdult:
          "Eine begonnene HPV-Serie soll auch nach dem 18. Geburtstag vervollständigt werden. Klär vorher mit deiner Krankenkasse, ob sie die Kosten übernimmt.",
      },
      /** Hinweise unter der Begründung. */
      notes: {
        notCounted: (count: number) =>
          `${uncountedDoses(count)}, weil der Abstand zur vorigen zu kurz war.`,
        imprecise:
          "Ein Datum ist nur ungefähr eingetragen. Deshalb ist auch der nächste Termin ungefähr.",
        acwyEarlier:
          "Eine Meningokokken-Impfung vor dem 12. Geburtstag ersetzt diese nicht.",
        pneumococcalProduct:
          "Bei einer Pneumokokken-Impfung ist kein Impfstoff eingetragen. ImpfPass nimmt den längsten Abstand an. Trag den Impfstoff nach, wenn er im Impfpass steht.",
      },
    },
  },
  list: {
    title: "Impfungen",
    empty: "Noch keine Impfungen eingetragen.",
    addFirst: "Impfung eintragen",
    sort: {
      label: "Sortierung",
      date: "Datum",
      product: "Impfstoff",
      disease: "Krankheit",
      newestFirst: "Neueste zuerst",
      oldestFirst: "Älteste zuerst",
      aToZ: "A bis Z",
      zToA: "Z bis A",
      flipHint: "Zum Umdrehen nochmals tippen.",
    },
  },
  entry: {
    addTitle: "Neue Impfung",
    editTitle: "Impfung bearbeiten",
    detailTitle: "Impfung",
    precision: {
      label: "Wie genau ist das Datum bekannt?",
      day: "Tag bekannt",
      month: "nur Monat",
      year: "nur Jahr",
    },
    date: "Datum",
    month: "Monat",
    year: "Jahr",
    product: "Impfstoff",
    productHint: "Name wie im Impfpass, zum Beispiel Boostrix Polio",
    suggestions: "Vorschläge",
    protectsAgainst: "Schützt vor",
    diseases: "Krankheiten",
    diseasesHint:
      "Kein passender Impfstoff in der Liste? Dann wähle die Krankheiten aus, gegen die geimpft wurde.",
    batch: "Charge",
    doctor: "Arzt oder Praxis",
    doctorSuggestions: "Bisher eingetragen",
    note: "Notiz",
    save: "Speichern",
    cancel: "Abbrechen",
    saved: "Die Impfung ist gespeichert.",
    toList: "Zur Liste",
    toEntry: "Zur Impfung",
    addAnother: "Weitere Impfung eintragen",
    edit: "Bearbeiten",
    delete: "Löschen",
    deleteTitle: "Diese Impfung löschen?",
    deleteText: "Der Eintrag wird von diesem Gerät gelöscht.",
    notFound: "Diese Impfung gibt es nicht.",
    labelInPass: "Im Pass",
    source: {
      label: "Herkunft",
      manual: "selbst eingetragen",
      import: "vom PC übernommen",
    },
    errors: {
      dateMissing: "Bitte ein Datum angeben.",
      dateFuture: "Das Datum liegt in der Zukunft.",
      dateBeforeBirth: "Das Datum liegt vor dem Geburtsdatum.",
      productMissing:
        "Bitte einen Impfstoff wählen oder mindestens eine Krankheit angeben.",
    },
  },
  backupHint: {
    question: "Sicherung speichern?",
    text: "Dein Impfpass liegt nur auf diesem Gerät. Speichere die Sicherung in iCloud Drive oder auf einem anderen Gerät, dann ist er auch geschützt, wenn das Handy verloren geht.",
    now: "Jetzt sichern",
    later: "Später",
    done: "Die Sicherung ist gespeichert.",
  },
  settings: {
    title: "Einstellungen",
    profileOf: (name: string) => `Profil von ${name}`,
    answersOf: (name: string) => `Angaben von ${name}`,
    saveProfile: "Profil speichern",
    /** Unter dem Geburtsdatum; `date` ist das Datum der frühesten Impfung. */
    vaccinatedBeforeBirth: (
      count: number,
      date: string,
      precision: "day" | "month" | "year",
    ) =>
      count === 1
        ? `Eine eingetragene Impfung (${date}) liegt vor diesem Geburtsdatum. Prüfe bitte beide Angaben.`
        : `${count} eingetragene Impfungen liegen vor diesem Geburtsdatum, die früheste ist ${precision === "day" ? "vom" : "von"} ${date}. Prüfe bitte alle Angaben.`,
    saved: "Gespeichert.",
    answersIntro: (sentNote: string | null) =>
      `Manche Impfungen empfiehlt die STIKO nur bestimmten Menschen. ${onDevice("Diese Angaben", sentNote)}`,
    reminders: "Erinnerungen",
    target: "Wohin sollen Erinnerungen gehen?",
    targetOff: "Aus",
    targetCalendar: "Kalender",
    calendarHelp:
      "Die Erinnerungen kommen als Kalenderdatei (.ics) in den Kalender deines Handys. ImpfPass merkt sich, was schon drin ist.",
    calendarRemaining: (n: number) =>
      n === 1
        ? "In deinem Kalender steht noch 1 Termin von ImpfPass. Er bleibt dort, bis du ihn löschst."
        : `In deinem Kalender stehen noch ${n} Termine von ImpfPass. Sie bleiben dort, bis du sie löschst.`,
    calendarRemainingShow: "Termine ansehen",
    leadTime: "Vorlauf",
    leadTimeOption: (n: number) => (n === 1 ? "1 Monat" : `${n} Monate`),
    leadTimeHelp:
      "So viele Monate vor der Fälligkeit wird eine Impfung in der Übersicht gelb. Dann ist Zeit, einen Termin auszumachen.",
    /** Steht dahinter, sobald es ein Profil unter 18 gibt. */
    leadTimeChildren:
      "Für alles, was vor dem 2. Geburtstag fällig wird, sind es immer 4 Wochen.",
    seasonDay: "Saison-Tag",
    seasonDayOptions: {
      "08-01": "1. August",
      "08-15": "15. August",
      "09-01": "1. September",
      "09-15": "15. September",
      "10-01": "1. Oktober",
    },
    seasonDayHelp:
      "Ab diesem Tag werden die jährlichen Impfungen im Herbst gelb, etwa gegen Grippe.",
    transfer: "Impfungen übernehmen",
    transferText: "Alte Impfungen vom PC holen, per QR-Code, Datei oder Text.",
    backup: "Datensicherung",
    lastBackup: (date: string) => `Letzte Sicherung: ${date}`,
    noBackup: "Noch keine Sicherung gespeichert.",
    blood: {
      group: "Blutgruppe",
      groups: { "0": "0", A: "A", B: "B", AB: "AB" },
      rhesus: "Rhesusfaktor",
      positive: "positiv",
      negative: "negativ",
      formula: "Rhesusformel",
      formulaHelp: "So wie im Impfpass, zum Beispiel CcD.ee.",
      clearHint: "Noch einmal tippen hebt die Auswahl auf.",
      hint: "Vor einer Bluttransfusion bestimmt die Klinik die Blutgruppe immer selbst. Die Angaben zur Blutgruppe sind zum Nachschauen, etwa beim Blutspenden oder in der Schwangerschaft.",
    },
  },
  info: {
    title: "Info",
    notMedicalAdvice:
      "ImpfPass ersetzt keine ärztliche Beratung. Sprich vor einer Impfung mit deiner Ärztin oder deinem Arzt.",
    privacy:
      "Deine Daten bleiben auf diesem Gerät. ImpfPass schickt nichts ins Internet. Daten verlassen das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung oder einer Kalenderdatei.",
    backup: "Die Sicherung enthält deine Impfdaten. Bewahre sie sicher auf.",
    version: (v: string) => `Version ${v}`,
    rules: "Empfehlungen",
    edition: (e: string) => `STIKO-Stand: ${e}`,
    rulebook: (v: string) => `Regelwerk-Version: ${v}`,
    sources: "Quellen",
    derived:
      "Die Regeln sind selbst aus den Empfehlungen der STIKO abgeleitet. Bei Fragen zu deiner Impfung entscheidet deine Ärztin oder dein Arzt.",
    rulesLicense:
      "Die STIKO-Empfehlungen erscheinen im Epidemiologischen Bulletin des Robert Koch-Instituts unter der Lizenz Creative Commons Namensnennung 4.0 International (CC BY 4.0).",
    rulesLicenseLink: "Lizenz CC BY 4.0 ansehen",
    rulesLicenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.de",
  },
  // Fuß der PC-App
  licenses: {
    text: "ImpfPass nutzt freie Bibliotheken. Deren Lizenztexte stehen in einer eigenen Datei.",
    link: "Lizenztexte ansehen",
  },
  // Info-Seite und Lizenzseiten der Handy-App
  licenseScreen: {
    title: "Verwendete Software",
    ownLicense:
      "ImpfPass © 2026 Dr. Christian Teitzel ist freie Software unter der MIT-Lizenz. Der Quellcode ist öffentlich.",
    ownLicenseLink: "Lizenz ansehen",
    ownLicenseUrl:
      "https://github.com/impfpass/impfpass.github.io/blob/main/LICENSE",
    sourceCodeLink: "Quellcode auf GitHub ansehen",
    sourceCodeUrl: "https://github.com/impfpass/impfpass.github.io",
    infoText:
      "ImpfPass nutzt freie Bibliotheken. Eine Übersicht zeigt, welche das sind und unter welchen Lizenzen sie stehen.",
    infoLink: "Software und Lizenzen ansehen",
    intro: (packages: number, projects: number) =>
      `ImpfPass enthält freie Software von Dritten: ${packages} Pakete aus ${projects} Projekten.`,
    textsLink: "Lizenztexte aller Pakete ansehen",
    textsTitle: "Lizenztexte",
    loadFailed:
      "Die Lizenzangaben konnten nicht geladen werden. Bitte versuche es später noch einmal.",
    explainedLink: "Alle Lizenzen kurz erklärt",
    explainedTitle: "Lizenzen kurz erklärt",
    explainedIntro:
      "Alle Lizenzen hier sind freie Lizenzen. Sie erlauben, die Software zu nutzen, zu ändern und weiterzugeben, auch kommerziell. Alle schließen Gewährleistung und Haftung der Urheber aus. Sie unterscheiden sich darin, was man bei der Weitergabe mitliefern muss.",
    explainedOutro:
      "ImpfPass liefert die Urheberhinweise und Lizenztexte aller Pakete mit. Verbindlich ist jeweils der Lizenztext selbst.",
    usedBy: (projects: readonly string[]) =>
      `Kommt vor bei: ${projects.join(", ")}`,
    unexplained:
      "Für diese Lizenz gibt es hier keine Erklärung. Ihr Text steht bei den Lizenztexten aller Pakete.",
    // Schlüssel wie in package.json der Pakete. Der Build bricht ab, wenn eine
    // Lizenz ohne Erklärung vorkommt (vite/licenses.ts).
    explanations: {
      MIT: "Die MIT-Lizenz erlaubt jede Nutzung. Bedingung: Urheberhinweis und Lizenztext müssen bei jeder Weitergabe dabei sein.",
      ISC: "Die ISC-Lizenz entspricht inhaltlich der MIT-Lizenz, sie ist nur kürzer formuliert. Auch hier müssen Urheberhinweis und Lizenztext mitgeliefert werden.",
      "Apache-2.0":
        "Die Apache-Lizenz 2.0 erlaubt jede Nutzung. Lizenztext und Urheberhinweise müssen mitgeliefert werden, ebenso eine NOTICE-Datei, falls das Paket eine hat. Geänderte Dateien müssen als geändert gekennzeichnet sein. Außerdem erlauben die Urheber die Nutzung ihrer Patente, soweit sie die Software betreffen. Wer vor Gericht behauptet, die Software verletze ein Patent, verliert diese Erlaubnis.",
      "0BSD":
        "Die Zero-Clause-BSD-Lizenz erlaubt jede Nutzung ohne Bedingung. Nicht einmal ein Urheberhinweis ist nötig.",
      Unlicense:
        "Mit der Unlicense gibt der Urheber die Software für die Allgemeinheit frei. Jede Nutzung ist erlaubt, ohne Bedingung.",
    },
  },
  backup: {
    save: "Sicherung speichern",
    saveFailed:
      "Die Sicherung konnte nicht erstellt werden. Bitte versuche es noch einmal.",
    restore: "Sicherung wiederherstellen",
    confirmTitle: "Alle Daten auf diesem Gerät durch die Sicherung ersetzen?",
    confirmText: (date: string, names: readonly string[], count: number) =>
      `${backupSummary(date, names, count)} Was jetzt auf diesem Gerät gespeichert ist, wird dabei gelöscht.`,
    confirmAction: "Ersetzen",
    confirmTitleEmpty: "Diese Sicherung übernehmen?",
    confirmTextEmpty: (date: string, names: readonly string[], count: number) =>
      backupSummary(date, names, count),
    confirmActionEmpty: "Übernehmen",
    restored: "Die Sicherung wurde wiederhergestellt.",
    restoreFailed:
      "Die Wiederherstellung hat nicht geklappt. Die bisherigen Daten sind unverändert.",
    errors: {
      notBackup: "Diese Datei ist keine ImpfPass-Sicherung.",
      tooNew:
        "Diese Sicherung stammt aus einer neueren Version von ImpfPass. Bitte aktualisiere die App.",
      corrupt: "Die Sicherung ist beschädigt und kann nicht gelesen werden.",
      tooLarge: "Diese Datei ist zu groß für eine ImpfPass-Sicherung.",
      profileFile:
        "Diese Datei enthält Profile, keine Sicherung. Übernimm sie mit „Profile übernehmen“.",
    },
  },
  // Familienprofile (Spec 2026-12-07)
  profiles: {
    switchLabel: (name: string) => `Profil wechseln, angezeigt: ${name}`,
    sheetTitle: "Wessen Impfpass?",
    shown: "angezeigt",
    add: "Profil hinzufügen",
    manage: "Profile verwalten",
    nothingDue: "nichts fällig",
    soonCount: (n: number) => `${n} bald fällig`,
    dueCount: (n: number) => `${n} jetzt fällig`,
    overdueCount: (n: number) => `${n} überfällig`,
    /** Zum Vorlesen, wenn der Punkt neben dem Namen für alle Profile gilt. */
    allProfiles: (status: string) => `Alle Profile: ${status}`,
    dot: "Punkt neben dem Namen",
    dotAll: "Alle Profile",
    dotShown: "Nur dieses Profil",
    dotHelp: {
      all: "Der Punkt zeigt das Dringendste aus allen Profilen. Bei wem es ansteht, siehst du nach einem Tipp auf den Namen.",
      shown:
        "Der Punkt zeigt nur, was beim angezeigten Profil ansteht. Wie es bei den anderen aussieht, siehst du nach einem Tipp auf den Namen.",
    },
    switchFailed:
      "Das Wechseln hat nicht geklappt. Bitte versuche es noch einmal.",
    addTitle: "Profil hinzufügen",
    addIntro: (sentNote: string | null) =>
      `Trag Name und Geburtsdatum der Person ein. ${onDevice("Die Angaben", sentNote)}`,
    create: "Profil anlegen",
    sectionTitle: "Profile",
    show: "Anzeigen",
    export: "Profile weitergeben",
    import: "Profile übernehmen",
    delete: "Löschen",
    deleteTitle: (name: string) => `Profil von ${name} löschen?`,
    deleteText: (name: string, count: number) =>
      `${count === 0 ? `Das Profil von ${name} wird` : `${name} und ${count === 1 ? "1 Impfung" : `${count} Impfungen`} werden`} von diesem Gerät gelöscht. Zurückholen lässt sich das nur mit einer Sicherung.`,
    deleteFailed: "Das Löschen hat nicht geklappt. Das Profil ist unverändert.",
    exportTitle: "Profile weitergeben",
    exportIntro:
      "Wähl die Profile aus. ImpfPass erstellt daraus eine Datei, die du zum Beispiel per AirDrop oder Nachricht an ein anderes Handy schickst. Einstellungen kommen nicht mit.",
    exportButton: "Datei erstellen",
    exportNone: "Wähl mindestens ein Profil aus.",
    exportDone: "Die Datei ist erstellt.",
    exportFailed:
      "Die Datei konnte nicht erstellt werden. Bitte versuche es noch einmal.",
    importTitle: "Profile übernehmen",
    importIntro:
      "Wähl eine Datei mit Profilen oder eine Sicherung von ImpfPass. Vorhandene Profile werden zusammengeführt, gelöscht wird nichts.",
    chooseFile: "Datei auswählen",
    importButton: "Übernehmen",
    previewTitle: "Profile in der Datei",
    previewOutdated:
      "Die Daten haben sich inzwischen geändert. Sieh dir die Vorschau bitte noch einmal an.",
    importNone: "Wähl mindestens ein Profil aus.",
    summaryNew: (count: number) =>
      count === 1 ? "neu, 1 Impfung" : `neu, ${count} Impfungen`,
    summaryAdded: (n: number) =>
      n === 1 ? "1 neue Impfung" : `${n} neue Impfungen`,
    summaryChanged: (n: number) =>
      n === 1 ? "1 geänderte Impfung" : `${n} geänderte Impfungen`,
    summaryDuplicates: (n: number) =>
      n === 1 ? "1 doppelte Impfung" : `${n} doppelte Impfungen`,
    summaryNewDecisions: (n: number) =>
      n === 1 ? "1 neue Entscheidung" : `${n} neue Entscheidungen`,
    summaryChangedDecisions: (n: number) =>
      n === 1 ? "1 geänderte Entscheidung" : `${n} geänderte Entscheidungen`,
    summaryDetails: "Angaben geändert",
    summaryNothing: "nichts Neues",
    duplicates: (n: number) =>
      n === 1
        ? "1 Impfung doppelt eingetragen:"
        : `${n} Impfungen doppelt eingetragen:`,
    mergeDuplicate: "zusammenlegen",
    ambiguous: (n: number) =>
      n === 1
        ? "1 Impfung passt zu mehreren vorhandenen und kommt einzeln dazu."
        : `${n} Impfungen passen zu mehreren vorhandenen und kommen einzeln dazu.`,
    sameName: (name: string) =>
      `Es gibt schon ein anderes Profil „${name}“ mit demselben Geburtsdatum. Das gelieferte kommt als eigenes Profil dazu.`,
    imported: (n: number) =>
      n === 1 ? "1 Profil übernommen." : `${n} Profile übernommen.`,
    upToDate: (n: number) =>
      n === 1
        ? "Das Profil auf diesem Gerät war schon auf dem neuesten Stand."
        : "Die Profile auf diesem Gerät waren schon auf dem neuesten Stand.",
    importFailed:
      "Die Übernahme hat nicht geklappt. Die bisherigen Daten sind unverändert.",
    toOverview: "Zur Übersicht",
    backToSetup: "Zurück zur Einrichtung",
    errors: {
      notProfiles:
        "Diese Datei enthält weder Profile noch eine Sicherung von ImpfPass.",
      tooNew:
        "Diese Datei stammt aus einer neueren Version von ImpfPass. Bitte aktualisiere die App.",
      corrupt: "Die Datei ist beschädigt und kann nicht gelesen werden.",
    },
  },
  pc: {
    title: "ImpfPass am PC",
    notSaved:
      "Dieser Browser erlaubt kein Speichern. Der Entwurf geht verloren, wenn du die Seite schließt.",
    steps: {
      label: "Schritte",
      guide: "Anleitung",
      table: "Tabelle prüfen",
      transfer: "Übertragen",
    },
    footer: {
      medical: "ImpfPass ersetzt keine ärztliche Beratung.",
      local: "Der Entwurf bleibt in diesem Browser auf diesem PC.",
    },
    prompt: `Auf den Fotos sind Seiten aus einem oder mehreren deutschen Impfpässen derselben Person. Lies alle Impfungen ab und gib sie als JSON in genau diesem Format zurück, in einem einzigen Codeblock:

{"impfpass":"import","vaccinations":[{"date":"05.12.2016","name":"Boostrix Polio","batch":"AC52B123AB","doctor":"Praxis Dr. Muster, Hamburg","diseases":[],"unsure":[]}]}

So füllst du die Felder:
- Ein Eintrag je Impfung. Steht dieselbe Impfung mit demselben Datum mehrmals auf den Fotos, etwa in mehreren Abschnitten eines Passes oder aus einem älteren Pass übertragen, trag sie nur einmal ein, mit allen lesbaren Angaben.
- date: das Datum wie im Pass als TT.MM.JJJJ. Ist nur Monat und Jahr lesbar, schreib MM.JJJJ, ist nur das Jahr lesbar, JJJJ.
- name: der Handelsname des Impfstoffs, so wie er auf dem Aufkleber oder im Stempel steht.
- batch: die Chargennummer, sonst "".
- doctor: Arzt, Praxis oder Ort aus dem Stempel, sonst "".
- diseases: nur wenn kein Handelsname lesbar ist, die Krankheiten auf Deutsch, etwa ["Tetanus","Diphtherie"]. Sonst [].
- unsure: die Felder, die du nicht sicher lesen konntest, etwa ["date","batch"]. Rate nicht. Schreib, was du lesen kannst, und nenn das Feld hier.
- Lass alles weg, was keine Impfung ist, etwa Tuberkulintests, Blutgruppe oder Antikörperbefunde. RSV-Antikörper für Babys (Beyfortus, Enflonsia) gehören dazu.`,
    guide: {
      heading: "Alte Impfungen übernehmen",
      steps: [
        "1. Fotografiere die Seiten deines Impfpasses und bring die Fotos auf diesen PC. Hast du mehrere Impfpässe, nimm alle.",
        "2. Kopiere die Anleitung unten und gib sie zusammen mit den Fotos einem Chatbot, etwa Claude oder ChatGPT.",
        "3. Füge die Antwort des Chatbots unten ein und prüfe die Tabelle.",
      ],
      privacy:
        "Die Fotos zeigen Gesundheitsdaten. Lädst du sie bei einem Chatbot hoch, landen sie beim Anbieter des Chatbots, nicht bei ImpfPass. Schalte dort die Verwendung deiner Daten für das Training ab, wo das geht.",
      promptLabel: "Anleitung für den Chatbot",
      copy: "Anleitung kopieren",
      copied: "Kopiert.",
      copyFailed:
        "Kopieren hat nicht geklappt. Der Text ist markiert, kopiere ihn mit Strg+C.",
      birthDate: "Geburtsdatum (freiwillig)",
      birthDateHelp:
        "Nur zur Prüfung der Daten. Es bleibt auf diesem PC und wird nicht übertragen.",
      birthDatePlaceholder: "TT.MM.JJJJ",
      answerLabel: "Antwort des Chatbots",
      read: "Einlesen",
      skip: "Ohne Chatbot weiter",
      imported: (n: number) =>
        `${n} ${n === 1 ? "Impfung" : "Impfungen"} eingelesen. Prüfe sie in der Tabelle.`,
      draftHas: (n: number) =>
        `Der Entwurf enthält schon ${vaccinationCount(n)}.`,
      appendQuestion: (n: number) =>
        `Der Entwurf enthält schon ${vaccinationCount(n)}. Sollen die neuen angehängt werden, oder willst du vorher alles löschen?`,
      append: "Anhängen",
      replace: "Vorher löschen",
      cancel: "Abbrechen",
    },
    chatbotErrors: {
      noJson:
        "In der Antwort steht keine Liste von Impfungen. Kopiere die ganze Antwort des Chatbots, auch den Codeblock.",
      noEntries: "Die Antwort enthält keine Impfungen.",
      tooLong: "Die Antwort ist zu lang. Füge höchstens 1 MB Text ein.",
    },
    issues: {
      dateMissing: "Datum fehlt.",
      dateInvalid: "Datum nicht lesbar. Schreib TT.MM.JJJJ, MM.JJJJ oder JJJJ.",
      dateFuture: "Das Datum liegt in der Zukunft.",
      dateBeforeBirth: "Das Datum liegt vor dem Geburtsdatum.",
      noDisease: "Impfstoff nicht erkannt. Wähle die Krankheiten.",
      textTooLong: "Text zu lang, höchstens 500 Zeichen je Feld.",
      productFuzzy: (read: string, name: string) =>
        `Gelesen „${read}“, erkannt als ${name}.`,
      productAmbiguous: "Mehrere Impfstoffe passen:",
      productUnknown:
        "Impfstoff nicht in der Liste. Die Krankheiten sind von Hand gewählt.",
      fields: {
        date: "Datum",
        label: "Impfstoff",
        batch: "Charge",
        doctor: "Arzt oder Praxis",
        diseases: "Krankheiten",
      },
      unsure: (fields: string[]) => `Unsicher gelesen: ${fields.join(", ")}.`,
      duplicate: (n: number) => `Vielleicht doppelt, siehe Zeile ${n}.`,
    },
    hints: {
      diseaseUnknown: (name: string) => `Krankheit „${name}“ nicht erkannt.`,
    },
    table: {
      label: "Impfungen zum Prüfen",
      columns: {
        number: "Nr.",
        date: "Datum",
        label: "Impfstoff",
        diseases: "Krankheiten",
        batch: "Charge",
        doctor: "Arzt oder Praxis",
        note: "Notiz",
        issues: "Hinweise",
        remove: "Löschen",
      },
      /** Name eines Felds für Screenreader, etwa „Datum, Zeile 3“. */
      field: (name: string, row: number) => `${name}, Zeile ${row}`,
      datePlaceholder: "TT.MM.JJJJ",
      error: "Fehler:",
      hint: "Hinweis:",
      reviewed: "Hinweise geprüft",
      add: "Zeile hinzufügen",
      removed: (n: number) => `Zeile ${n} gelöscht.`,
      undo: "Rückgängig",
      empty: "Die Tabelle ist leer. Füge eine Zeile hinzu.",
      summary: (n: number, errors: number, hints: number) =>
        `${n} ${n === 1 ? "Impfung" : "Impfungen"}, ${errors} mit Fehlern, ${hints} mit Hinweisen.`,
      birthInvalid:
        "Das Geburtsdatum ist nicht lesbar. Schreib es als TT.MM.JJJJ. Ändere es in Schritt 1.",
      birthFuture:
        "Das Geburtsdatum liegt in der Zukunft. Ändere es in Schritt 1.",
      next: "Weiter zum Übertragen",
      blocked: "Behebe zuerst die rot markierten Zeilen.",
      confirmHints: (h: number) =>
        `${h} ${h === 1 ? "Zeile hat" : "Zeilen haben"} noch Hinweise. Trotzdem übertragen?`,
      back: "Zurück zur Tabelle",
      transfer: "Übertragen",
    },
    send: {
      codesHeading: "QR-Codes",
      codeOf: (n: number, total: number) => `Code ${n} von ${total}`,
      codeLabel: (n: number, total: number) => `QR-Code ${n} von ${total}`,
      previous: "Vorheriger Code",
      next: "Nächster Code",
      codesHelp:
        "Öffne ImpfPass auf dem Handy, tippe in den Einstellungen auf „Impfungen übernehmen“ und scanne die Codes. Die Reihenfolge ist egal.",
      codesPrivacy:
        "Die Codes enthalten deine Impfdaten. Sie gehen vom Bildschirm direkt in die Kamera deines Handys, nicht ins Internet.",
      fileHeading: "Datei",
      saveFile: "Datei speichern",
      fileHelp:
        "Schick die Datei aufs Handy und öffne sie in ImpfPass unter „Impfungen übernehmen“ mit „Datei öffnen“. Per E-Mail oder über eine Cloud gehen die Daten dabei über deren Anbieter.",
      textHeading: "Text",
      copyText: "Text kopieren",
      textLabel: "Übertragungstext",
      textHelp:
        "Füge den Text auf dem Handy in ImpfPass unter „Impfungen übernehmen“ mit „Text einfügen“ ein. Schickst du ihn per E-Mail, Messenger oder über eine Cloud, gehen die Daten dabei über deren Anbieter.",
      saveFailed:
        "Die Datei konnte nicht gespeichert werden. Bitte versuche es noch einmal.",
      deleteDraft: "Entwurf löschen",
      deleteTitle:
        "Entwurf löschen? Die Tabelle mit allen Einträgen wird auf diesem PC gelöscht.",
      deleteConfirm: "Löschen",
      cancel: "Abbrechen",
      deleted: "Der Entwurf ist gelöscht.",
      tooManyRows:
        "Der Entwurf hat zu viele Zeilen für eine Übertragung (höchstens 2000).",
      tooManyCodes:
        "Zu viele Einträge für QR-Codes. Nimm die Datei oder den Text.",
    },
    diseasePicker: {
      open: (n: number) => `Krankheiten wählen (${n})`,
      title: (row: number) => `Krankheiten für Zeile ${row}`,
      description: "Wähle alle Krankheiten, gegen die diese Impfung schützt.",
      confirm: "Übernehmen",
    },
  },
  transfer: {
    title: "Impfungen übernehmen",
    forProfile: (name: string) =>
      `Die Impfungen kommen zum Profil von ${name}.`,
    intro: (address: string) =>
      `Öffne am PC ${address}, prüf dort deine Impfungen und übertrag sie dann hierher.`,
    waysLabel: "So übernimmst du die Impfungen",
    scanCodes: "QR-Code scannen",
    openFile: "Datei öffnen",
    fileTooLarge: "Die Datei ist zu groß für eine Übertragung.",
    pasteText: "Text einfügen",
    read: "Einlesen",
    /** „2 von 3 Teilen gelesen. Es fehlt noch Teil 3.“ */
    progress: (read: number, total: number, missing: readonly number[]) =>
      `${read} von ${total} Teilen gelesen. ${missing.length === 1 ? "Es fehlt" : "Es fehlen"} noch Teil ${joinNames(missing.map(String))}.`,
    restart: "Neu beginnen",
    startOver: "Von vorn beginnen",
    scanner: {
      videoLabel: "Kamerabild",
      help: "Halte die Kamera auf den Code am PC-Bildschirm.",
      denied:
        "ImpfPass darf die Kamera nicht benutzen. Erlaube den Zugriff in den Einstellungen des Handys, oder übertrag die Impfungen als Datei oder Text.",
      missing:
        "Keine Kamera gefunden. Übertrag die Impfungen als Datei oder Text.",
      failed: "Die Kamera lässt sich nicht starten.",
      retry: "Noch einmal versuchen",
    },
    preview: {
      label: "Gefundene Impfungen",
      summary: (n: number, duplicates: number) =>
        `${vaccinationCount(n)} gefunden, davon ${duplicates} schon eingetragen.`,
      newestOf: (createdAt: string) =>
        `Im Text standen mehrere Übertragungen. Gezeigt wird die neueste vollständige vom ${createdAt}.`,
      duplicate: (label: string, date: string) =>
        `Schon eingetragen: ${label}, ${date}.`,
      replaceHint:
        "Hakst du eine schon eingetragene Impfung an, ersetzen die Angaben vom PC den vorhandenen Eintrag.",
      replaces: (label: string, date: string) =>
        `Ersetzt den vorhandenen Eintrag: ${label}, ${date}.`,
      addedAgain: (label: string, date: string) =>
        `Kommt neu dazu, weil ein anderer Eintrag ${label}, ${date} schon ersetzt.`,
      dateBeforeBirth: "Das Datum liegt vor dem Geburtsdatum.",
      dateFuture: "Das Datum liegt in der Zukunft.",
      import: (k: number) => `${vaccinationCount(k)} übernehmen`,
    },
    done: (k: number, replaced: number) =>
      replaced === 0
        ? `${vaccinationCount(k)} übernommen.`
        : `${vaccinationCount(k)} übernommen, davon ${replaced} ersetzt.`,
    toList: "Zu den Impfungen",
    errors: {
      notTransfer: "Das ist kein Code von ImpfPass.",
      otherTransfer: "Dieser Code gehört zu einer anderen Übertragung.",
      tooNew:
        "Die Übertragung stammt aus einer neueren Version von ImpfPass. Schließe ImpfPass ganz, öffne es wieder und warte einen Moment. Kommt die Meldung dann noch einmal, schließe und öffne es ein zweites Mal.",
      corrupt: "Die Übertragung ist beschädigt. Erzeuge sie am PC neu.",
    },
  },
  // Erinnerungen im Kalender (Entwurf vom 13.12.2026).
  calendar: {
    pending: (n: number) =>
      n === 1
        ? "1 Änderung für deinen Kalender"
        : `${n} Änderungen für deinen Kalender`,
    open: "In den Kalender übernehmen",
    /** Zusatz beim Löschen eines Profils, wenn Erinnerungen in den Kalender gehen. */
    profileDeleteNote:
      "Die Kalender-Termine dieses Profils nennt ImpfPass danach zum Löschen.",
    offer: "An Impfungen erinnern lassen?",
    screen: {
      title: "In den Kalender übernehmen",
      add: "Neu für deinen Kalender",
      save: "Kalenderdatei speichern",
      help: "Auf dem iPhone öffnet sich der Kalender: Tippe dort auf „Alle hinzufügen“. Auf anderen Geräten öffnest du die gespeicherte Datei mit deiner Kalender-App. Klappt das nicht, importiere sie am PC in deinen Kalender.",
      saved:
        "Die Datei ist gespeichert. Die Termine gelten jetzt als übernommen.",
      rememberFailed:
        "Die Datei ist gespeichert, aber ImpfPass konnte sich das nicht merken. Die Termine gelten deshalb weiter als neu. Speichere sie später noch einmal; das iPhone legt vorhandene Termine nicht doppelt an.",
      remove: "Nicht mehr nötig",
      removeIntro:
        "Diese Termine sind erledigt oder haben einen neuen Tag. Lösche sie in deinem Kalender.",
      removed: "Im Kalender gelöscht",
      removedDone: "Gemerkt. Diese Termine nennt ImpfPass nicht mehr.",
      // Nicht „auf dem neuesten Stand“: Zu einem Eintrag kann etwas dazugekommen
      // sein, das der Kalender nicht erfährt.
      upToDate: "Für deinen Kalender gibt es keine neuen Termine.",
      resend:
        "Hat die Übernahme im Kalender nicht geklappt? Dann speichere alle Erinnerungen noch einmal. Das iPhone erkennt vorhandene Termine, andere Kalender legen sie vielleicht doppelt an.",
      resendSave: "Alle noch einmal speichern",
      tomorrow: "morgen",
      notTarget:
        "Erinnerungen gehen im Moment nicht in den Kalender. Das stellst du in den Einstellungen um.",
      toSettings: "Zu den Einstellungen",
      left: "Noch in deinem Kalender",
      leftIntro:
        "Diese Termine von ImpfPass stehen noch in deinem Kalender. Lösche sie dort, wenn du sie nicht mehr brauchst.",
    },
    // Texte der Termine. Kein „, Stand “: Daran erkennt die Prüfung der
    // öffentlichen Fassung die eigene.
    reminders: {
      items: {
        ...REMINDER_ITEMS,
        source: (edition: string) => ` laut STIKO (${edition}).`,
        // Kommt später eine Impfung zum selben Arzttermin dazu, bleibt der Eintrag
        // im Kalender, wie er ist. Das GTD bekommt dann die neue Liste.
        appointmentNote:
          "Bis zum Termin können weitere Impfungen dazukommen. Was aktuell ansteht, zeigt ImpfPass.",
        checklist: [
          "Termin beim Arzt ausmachen",
          "Impfpass zum Termin mitnehmen",
          "Nach der Impfung in ImpfPass eintragen",
        ],
      },
      questions: REMINDER_QUESTIONS,
    },
  },
} as const;

/**
 * Texte für Profile unter 18, sie sprechen die Eltern an. Ab 15 heißt die
 * Kinderarztpraxis „Arztpraxis“. Alles andere kommt unverändert aus `T`.
 */
function childTexts(audience: Exclude<Audience, "adult">) {
  const pediatric = audience === "pediatric";
  const practice = pediatric ? "Kinderarztpraxis" : "Arztpraxis";
  const { answers, overview, rec } = T;

  const expiredCauses: Record<ExpiredCause, string> = {
    rotavirus:
      "Die Impfung muss bis zum Alter von 32 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
    rotarix:
      "Die Impfung muss bis zum Alter von 24 Wochen abgeschlossen sein. Das ist jetzt nicht mehr möglich.",
    rsv_antibody: `Der Schutz ist nur für die erste RSV-Saison eines Babys vorgesehen. Ist dein Kind kurz vor deren Ende geboren, frag in der ${practice} nach.`,
    pneumococcal:
      "Allen Kindern empfiehlt die STIKO die Impfung nur bis zum 2. Geburtstag.",
    hib: "Die Impfung wird nur bis zum 5. Geburtstag nachgeholt.",
    meningococcal_b: "Die Impfung wird nur bis zum 5. Geburtstag nachgeholt.",
  };
  const unclearCauses: Record<
    Exclude<UnclearCause["kind"], "last_gap">,
    string
  > = {
    birth_dose: `Eine Dosis kurz nach der Geburt gehört meist zu einem eigenen Impfplan. Den kennt die ${practice}.`,
    rotavirus_start: `Die 1. Dosis soll bis zum Alter von 12 Wochen gegeben werden. Frag bald in der ${practice} nach, ob sie noch möglich ist.`,
    rotavirus_product:
      "Bei Rotarix reichen 2 Dosen, bei RotaTeq sind es 3. Trag bei den Impfungen den Impfstoff ein, dann rechnet ImpfPass weiter.",
    rotavirus_mixed: `Eingetragen sind verschiedene Impfstoffe. Ob noch eine Dosis nötig ist, entscheidet die ${practice}.`,
  };

  return {
    answers: {
      ...answers,
      pretermHelp:
        "Frühgeborene bekommen im 1. Lebensjahr eine zusätzliche Dosis mit 3 Monaten.",
      chronic: "Mein Kind hat eine chronische Erkrankung",
      chronicHelp: `Bei bestimmten Grunderkrankungen empfiehlt die STIKO Kindern weitere Impfungen, zum Beispiel jedes Jahr gegen Grippe. Ob das für dein Kind gilt, entscheidet die ${practice}. ImpfPass zeigt dir dafür Karten „In der ${practice} besprechen“.`,
      fsmeQuestion:
        "Hält sich dein Kind in FSME-Risikogebieten im Freien auf, zu Hause oder im Urlaub (Garten, Wald, Wandern)?",
      // Unter 15 fehlen die Berufsfragen.
      jobTitle: pediatric ? "Tierkontakt" : answers.jobTitle,
      jobPatients:
        "Mein Kind arbeitet mit Patienten oder Pflegebedürftigen, auch in Ausbildung oder Praktikum.",
      jobCommunity:
        "Mein Kind arbeitet in einer Kita, Schule oder anderen Gemeinschaftseinrichtung, auch in Ausbildung oder Praktikum.",
      jobBlood:
        "Mein Kind hat bei der Arbeit Kontakt mit Blut oder anderen Körperflüssigkeiten.",
      jobAnimals:
        "Mein Kind hat regelmäßig direkten Kontakt zu Geflügel, Schweinen, Wildvögeln oder ähnlichen Tieren.",
    },
    overview: {
      ...overview,
      noVaccinations:
        "Für dein Kind sind noch keine Impfungen eingetragen. Bis dahin steht hier vieles unter „Überfällig“ oder „Jetzt fällig“.",
      declined: "Möchte ich für mein Kind nicht",
      expiredTitle: (count: number) => `Nicht mehr vorgesehen (${count})`,
      footerPractice: `Über den Impfplan deines Kindes entscheidet die ${practice}.`,
      notice: {
        ...overview.notice,
        new: (text: string) => `Neu: ${sentence(text)} Betrifft dein Kind.`,
      },
      tbe: {
        ...overview.tbe,
        question:
          "Für dein Kind sind FSME-Impfungen eingetragen. Soll ImpfPass an die Auffrischungen erinnern?",
      },
      /** Ab dem 1. Geburtstag, solange die FSME-Frage offen und nichts eingetragen ist. */
      tbeRisk: {
        question:
          "Hält sich dein Kind in FSME-Risikogebieten im Freien auf? Dann empfiehlt die STIKO eine Impfung.",
        yes: "Ja",
        no: "Nein",
      },
      discuss: {
        ...overview.discuss,
        title: `In der ${practice} besprechen`,
        doctorRecommends: "Praxis empfiehlt sie",
        saved: {
          ...overview.discuss.saved,
          doctor_recommends: "Gemerkt: Praxis empfiehlt sie.",
        },
      },
      /** Karte zu einem Fall, den die App nicht beurteilen kann. */
      unclear: {
        title: `Mit der ${practice} klären`,
        /**
         * Die Dosis, zu der die Frage gehört. `parts` nennt die Bestandteile
         * („Hib: “), wenn sie nicht für alle der Karte gilt, sonst ist es leer.
         */
        about: (parts: string, dose: string) =>
          `Es geht um${parts === "" ? ": " : ` ${parts}`}${dose}`,
        complete: "Keine weitere Dosis nötig",
        another: "Noch eine Dosis nötig",
        /** Steht nach der Antwort an der Stelle der Frage. */
        saved: {
          complete: "Gemerkt: Keine weitere Dosis nötig.",
          another: "Gemerkt: Noch eine Dosis nötig.",
        },
      },
    },
    rec: {
      ...rec,
      detail: {
        ...rec.detail,
        doctorAnswer: `Antwort der ${practice}`,
        doseAnswer: (doses: number) =>
          `Antwort der ${practice} ${toDoses(doses)}`,
        declinedText:
          "Du möchtest diese Impfung für dein Kind nicht. Sie ist ausgeblendet.",
        /** Nur beim RSV-Schutz, statt `notNeededHint`. */
        notNeededHintRsvAntibody:
          "Der RSV-Schutz erscheint dann nicht mehr unter den Empfehlungen. Mit „Wieder anzeigen“ holst du ihn zurück.",
        /** Seite der Sechsfach-Impfung: Überschrift, und der Satz, wenn die Karte zerfallen ist. */
        parts: "Bestandteile",
        partsSeparate: "Diese Impfungen stehen in der Übersicht jetzt einzeln.",
        notNeededReasons: {
          ...rec.detail.notNeededReasons,
          /** Nur beim RSV-Schutz, statt `illness`. */
          motherVaccinated: "Mutter in der Schwangerschaft geimpft",
        },
        reason: {
          ...rec.detail.reason,
          schedule: (ages: readonly number[], given: number) =>
            withDoses(
              `Die STIKO empfiehlt die Impfung im Alter von ${joinNames(ages.map(String))} Monaten.`,
              given,
            ),
          schedulePreterm: (ages: readonly number[], given: number) =>
            withDoses(
              `Die STIKO empfiehlt die Impfung nach einer Frühgeburt im Alter von ${joinNames(ages.map(String))} Monaten.`,
              given,
            ),
          catchUp: (given: number, total: number) =>
            // Hib ab dem 1. Geburtstag, Keuchhusten ab dem 11.
            given === 0 && total === 1
              ? "Noch keine Dosis eingetragen. In diesem Alter reicht eine Dosis."
              : `${enteredOf(given, total)} der Grundimmunisierung. Fehlende werden nachgeholt, ohne neu anzufangen. Stehen frühere Impfungen in einem anderen Impfpass, trag sie hier ein, auch wenn nur das Jahr bekannt ist.`,
          boosterAge: (from: number, to: number) =>
            `Die STIKO empfiehlt diese Auffrischung im Alter von ${from} bis ${to} Jahren.`,
          boosterRange: (lastDate: string, exact = true) =>
            `${lastVaccination(lastDate, exact)} Die STIKO empfiehlt die nächste Auffrischung 5 bis 10 Jahre danach.`,
          /** Statt `complete`, wenn der RSV-Schutz eingetragen ist. */
          rsvAntibodyGiven:
            "Dein Kind hat den RSV-Schutz bekommen. Er wird nur einmal gegeben.",
          rotavirus:
            "Die 1. Dosis ist ab 6 Wochen möglich und soll bis zum Alter von 12 Wochen gegeben werden.",
          rsvAntibody:
            "Das Baby bekommt einmal fertige Antikörper gespritzt. Sie schützen es in seiner ersten RSV-Saison, meist von Oktober bis März.",
          expired: (cause: ExpiredCause, given: number) =>
            [enteredDoses(given), expiredCauses[cause]]
              .filter(Boolean)
              .join(" "),
          unclear: (cause: UnclearCause) =>
            cause.kind === "last_gap"
              ? `Zwischen den letzten beiden Dosen lagen weniger als ${cause.months} Monate. Damit der Schutz lange hält, sollen es mindestens ${cause.months} sein. Ob noch eine Dosis nötig ist, entscheidet die ${practice}.`
              : unclearCauses[cause.kind],
          job: "Empfohlen wegen der Tätigkeit deines Kindes.",
          animals: "Empfohlen wegen des Kontakts zu Tieren.",
          tbe: "Empfohlen, weil sich dein Kind in FSME-Risikogebieten aufhält.",
          doctor: `Die ${practice} empfiehlt sie für dein Kind.`,
          none: "Die STIKO empfiehlt diese Impfung für dein Kind derzeit nicht.",
        },
        notes: {
          ...rec.detail.notes,
          tooYoung: (count: number) =>
            `${uncountedDoses(count)}, weil dein Kind dafür noch zu jung war.`,
          maybePreterm:
            "Kam dein Kind vor der vollendeten 37. Schwangerschaftswoche zur Welt? Dann trag das bei den Angaben ein, ImpfPass rechnet dann anders.",
          earlyBooster:
            "Die letzte Impfung zählt nicht als Auffrischung, weil sie zu früh war. Die nächste braucht trotzdem Abstand zu ihr und ist deshalb später dran.",
          catchUpUntil: (age: number) =>
            `Fehlende Dosen werden nur bis zum ${age}. Geburtstag nachgeholt.`,
          menbContinued: `Die Impfung wurde im 1. Lebensjahr begonnen. Ab 2 Jahren können weniger Dosen reichen, das entscheidet die ${practice}.`,
          hepbJob: `Wegen der Tätigkeit deines Kindes kann eine weitere Dosis mit Blutkontrolle nötig sein. Frag beim Betriebsarzt oder in der ${practice} nach.`,
          practiceOpen: `Ob weitere Dosen nötig sind, entscheidet die ${practice}.`,
          /** Steht nach `acwyEarlier`: „bis dahin“ ist der 12. Geburtstag. */
          practiceOpenBefore: `Ob bis dahin weitere Dosen nötig sind, entscheidet die ${practice}.`,
          mmrVaricellaGap:
            "Impfungen gegen Masern, Mumps, Röteln und gegen Windpocken werden am selben Tag gegeben oder mit mindestens 4 Wochen Abstand.",
          /** `other`: die Impfung, zu der der Abstand zu kurz war. */
          tooClose: (other: "measles" | "varicella") =>
            `Zwischen dieser Impfung und der gegen ${other === "measles" ? "Masern" : "Windpocken"} lagen weniger als 4 Wochen. Frag in der ${practice} nach, ob eine davon wiederholt werden soll.`,
          measlesProof:
            "Für Kita, Tagespflege und Schule verlangt das Masernschutzgesetz einen Nachweis: ab dem 1. Geburtstag über eine Masernimpfung, ab dem 2. Geburtstag über zwei. Ein ärztliches Zeugnis über die Immunität gilt auch.",
          measlesProofLink: "Mehr auf masernschutz.de",
          measlesProofUrl: "https://www.masernschutz.de",
          earlyDaycare: `Kommt dein Kind schon früher in eine Kita, kann die 1. Impfung ab 9 Monaten sinnvoll sein. Besprich das mit der ${practice}.`,
          motherVaccinated: `Wurde die Mutter in dieser Schwangerschaft gegen RSV geimpft, und zwar mindestens 2 Wochen vor der Geburt, brauchen gesunde Babys den Schutz meist nicht. Wähle dann „Nicht nötig“. Frag bei Vorerkrankungen oder nach einer Frühgeburt in der ${practice} nach.`,
          rsvInfection: `Hatte dein Kind schon eine nachgewiesene RSV-Infektion, entscheidet die ${practice}, ob es den Schutz noch braucht.`,
          influenzaTwoDoses:
            "Kinder bis 9 Jahre, die zum ersten Mal gegen Grippe geimpft werden, bekommen 2 Dosen im Abstand von 4 Wochen.",
          pneumococcalProduct:
            "Bei einer Pneumokokken-Impfung ist kein Impfstoff eingetragen. ImpfPass nimmt den längsten Abstand an. Trag den Impfstoff nach, wenn er im Impfpass deines Kindes steht.",
          spleen: `Fehlt die Milz oder arbeitet sie nicht richtig, empfiehlt die STIKO eine Dosis auch später. Frag dann in der ${practice} nach.`,
        },
      },
    },
  };
}

/** Aus festem Wortlaut wird `string`, Funktionen behalten ihre Parameter. */
type Wording<X> = X extends string
  ? string
  : X extends (...args: infer A) => string
    ? (...args: A) => string
    : { readonly [K in keyof X]: Wording<X[K]> };

export type PersonTexts = Wording<ReturnType<typeof childTexts>>;

const doctorTexts = childTexts("doctor");

const PERSON_TEXTS: Record<Audience, PersonTexts> = {
  // Erwachsene lesen `T`. Was es nur bei Kindern gibt, steht hier nur, damit
  // alle Fassungen dieselbe Form haben.
  adult: {
    answers: { ...doctorTexts.answers, ...T.answers },
    overview: { ...doctorTexts.overview, ...T.overview },
    rec: {
      ...T.rec,
      detail: {
        ...doctorTexts.rec.detail,
        ...T.rec.detail,
        notNeededReasons: {
          ...doctorTexts.rec.detail.notNeededReasons,
          ...T.rec.detail.notNeededReasons,
        },
        reason: { ...doctorTexts.rec.detail.reason, ...T.rec.detail.reason },
        notes: { ...doctorTexts.rec.detail.notes, ...T.rec.detail.notes },
      },
    },
  },
  pediatric: childTexts("pediatric"),
  doctor: doctorTexts,
};

/**
 * `T.answers`, `T.overview` und `T.rec` in der Fassung für das Profil:
 * Erwachsene spricht sie selbst an, bei Kindern die Eltern.
 */
export function personTexts(audience: Audience): PersonTexts {
  return PERSON_TEXTS[audience];
}

/**
 * Texte, die nur die eigene Fassung zeigt. Ein eigener Export wie TG: Liest
 * ihn nur ein Zweig, den der öffentliche Build als tot erkennt, fehlen sie
 * dort ganz.
 */
export const TP = {
  versionWithCommit: (v: string, commit: string) =>
    `Version ${v}, Stand ${commit}`,
};

/**
 * Texte der Übergabe an die GTD-App. Ein eigener Export, damit sie im
 * öffentlichen Build fehlen: Nur Module hinter der GTD-Grenze
 * (src/app/gtd, src/core/gtd) lesen TG.
 */
export const TG = {
  privacy:
    "Deine Daten liegen auf diesem Gerät. ImpfPass schickt nichts ins Internet, solange du es nicht mit deinem GTD verbindest. Danach gehen neue und geänderte Erinnerungen von selbst dorthin, verschlüsselt, sodass nur deine GTD-App sie lesen kann. Alles andere verlässt das Gerät nur, wenn du es selbst auslöst, zum Beispiel beim Speichern einer Sicherung oder einer Kalenderdatei.",
  /** Erste Karte der Tour. */
  tourPrivacy:
    "Deine Daten liegen auf diesem Gerät. Verbindest du dein GTD, gehen Erinnerungen verschlüsselt dorthin.",
  /** Zusatz zu „liegen auf diesem Gerät“, solange eine Verbindung besteht. */
  sentNote:
    "An dein GTD gehen nur die Erinnerungen, verschlüsselt, mit Name und Grund.",
  /** Zusatz beim Löschen eines Profils. */
  profileDeleteNote:
    "Die Erinnerungen dieses Profils zieht die nächste GTD-Übergabe zurück.",
  settings: {
    /** Name des Ziels in der Wahl „Wohin sollen Erinnerungen gehen?“. */
    targetLabel: "GTD",
    address: "Adresse der Übernahmeseite",
    help: "Die Adresse der Seite in deiner GTD-App, die Erinnerungen von ImpfPass übernimmt. Ohne Adresse ist die Übergabe ausgeschaltet.",
    invalid:
      "Bitte gib eine vollständige Adresse ein, die mit https:// beginnt.",
    save: "Adresse speichern",
    open: "Ins GTD übernehmen",
  },
  // Die Verbindung, über die Erinnerungen von selbst ans GTD gehen.
  link: {
    title: "Mit dem GTD verbinden",
    label: "Verbindungscode",
    connect: "Verbinden",
    checking: (host: string) => `Prüfe die Verbindung mit ${host}…`,
    help: "Den Code bekommst du in deiner GTD-App auf der Seite „ImpfPass-Übergabe“ unter „Automatisch verbinden“. Danach schickt ImpfPass Erinnerungen von selbst, solange es offen ist.",
    connected: (host: string, date: string) =>
      `Verbunden mit ${host} seit ${date}.`,
    // Ob das GTD alles hat, weiß ImpfPass nicht: Als übergeben gilt auch, was
    // von Hand oder an ein früheres GTD ging.
    nothingToSend: "Gerade ist nichts zu schicken.",
    missing: "Fehlt im GTD etwas? Dann nimm „Alles noch einmal schicken“.",
    sending: "Schicke Erinnerungen…",
    resend: "Alles noch einmal schicken",
    resendConfirm:
      "ImpfPass schickt alle aktuellen Erinnerungen und alle Rückzüge noch einmal. Aktionen, die du im GTD endgültig gelöscht hast, kommen dadurch wieder.",
    disconnect: "Trennen",
    disconnectConfirm:
      "ImpfPass schickt dann nichts mehr von selbst. Trenne auch in der GTD-App, damit der Code nicht mehr gilt.",
    invalid:
      "Das ist kein Verbindungscode. Kopiere ihn in der GTD-App noch einmal ganz.",
    newer: "Dieser Code stammt aus einer neueren GTD-App. Lade ImpfPass neu.",
  },
  problems: {
    offline: "Dein GTD war nicht erreichbar.",
    busy: "Dein GTD nimmt gerade nichts an. Öffne es einmal, damit es die wartenden Erinnerungen übernimmt.",
    refused: "Dein GTD hat die Erinnerungen abgelehnt. Lade beide Apps neu.",
    server: "In deiner GTD-App ist etwas schiefgegangen.",
    revoked:
      "Der Verbindungscode gilt nicht mehr. Hol in der GTD-App einen neuen und verbinde neu.",
  },
  retry: "Noch einmal versuchen",
  reconnect: "Zu den Einstellungen",
  // Erinnerungen für die GTD-App (Spec 9). Die Texte der Aktionen landen im GTD.
  gtd: {
    pending: (n: number) =>
      n === 1
        ? "1 Erinnerung noch nicht im GTD"
        : `${n} Erinnerungen noch nicht im GTD`,
    open: "Ins GTD übernehmen",
    items: {
      ...REMINDER_ITEMS,
      source: (edition: string) => ` laut STIKO, Stand ${edition}.`,
      checklist: [
        "Termin beim Arzt ausmachen",
        "Termin als Kalender-Aktion eintragen, Impfpass mitnehmen",
        "Nach der Impfung in ImpfPass eintragen",
      ],
    },
    questions: REMINDER_QUESTIONS,
    screen: {
      title: "Ins GTD übernehmen",
      intro: (host: string) =>
        `Die Erinnerungen enthalten, welche Impfung wann fällig ist. Mit dem Link gehen sie an deine GTD-App unter ${host}, beim Kopieren in die Zwischenablage.`,
      changes: "Neu oder geändert",
      when: (date: string | null) =>
        date ? `Erinnerung am ${date}` : "Erinnerung heute",
      cancels: (n: number) =>
        n === 1
          ? "1 Erinnerung entfällt und wird im GTD zurückgezogen."
          : `${n} Erinnerungen entfallen und werden im GTD zurückgezogen.`,
      openLink: "Link öffnen",
      copy: "Text kopieren",
      opened:
        "Der Link ist geöffnet. Bestätige die Übernahme in deiner GTD-App.",
      copied: "Kopiert. Füge den Text jetzt in deiner GTD-App ein.",
      copyFailed:
        "Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn selbst.",
      textLabel: "Text für die GTD-App",
      copiedManually: "Ich habe den Text kopiert",
      iphone:
        "Auf dem iPhone kopierst du den Text und fügst ihn in der GTD-App vom Home-Bildschirm ein. Ein Link öffnet sich dort in Safari.",
      upToDate: "Gerade ist nichts zu übergeben.",
      resend:
        "Hat die Übernahme in der GTD-App nicht geklappt? Dann übergib alle Erinnerungen noch einmal. Doppelte Einträge entstehen dabei nicht.",
      noAddress:
        "Trag in den Einstellungen die Adresse deiner GTD-App ein, dann kannst du Erinnerungen übergeben.",
      toSettings: "Zu den Einstellungen",
      notTarget:
        "Erinnerungen gehen im Moment nicht ans GTD. Das stellst du in den Einstellungen um.",
    },
  },
} as const;
