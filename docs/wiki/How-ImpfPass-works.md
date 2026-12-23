# How ImpfPass works

## Technology

ImpfPass is a web app without a server. GitHub Pages only delivers the app's files; everything else happens in the browser. The data lives in the browser's database (IndexedDB) on the device. On an iPhone, Safari and the app on the home screen have separate storage and therefore each have their own data.

After the first visit, ImpfPass also works without internet. A service worker keeps all of the app's files on the device and fetches new versions by itself.

The phone app and the PC app do not share storage. Vaccinations get from the PC to the phone in one of three ways:

- QR codes: the data is compressed and split across several QR codes. Each code carries its number and a checksum; the phone puts the parts back together in any order and notices if one is missing or was misread. The codes go from the screen straight into the camera, not over the internet.
- File: the same data as a file that you bring to the phone yourself.
- Text: the same data as text to copy and paste.

The backup is a JSON file with everything: all profiles with their vaccinations and decisions about recommendations, plus the settings. When restoring, ImpfPass checks the file before replacing anything.

The profile file that "Profile weitergeben" (pass on profiles) creates is a JSON file too. It contains only the selected profiles with their vaccinations and decisions, no settings. Importing it replaces nothing but merges: each vaccination carries a fixed identifier and the time of its last change, and of two versions of the same vaccination the newer one wins. ImpfPass checks the profile file as well before writing anything.

ImpfPass still reads backups and profile files from older versions. The other way round does not always work: if a file contains details that an older version does not know yet, such as a preterm birth or the practice's answer about a dose, the older version asks you to update the app.

## Rules

The recommendations are based on a rulebook derived from the recommendations of Germany's Standing Committee on Vaccination (STIKO). STIKO publishes its recommendations in the Epidemiologisches Bulletin of the Robert Koch Institute (RKI). The rulebook has one rule per vaccination, each with its source: issue, date, section and, where available, page. Until the 18th birthday the rules for children and teenagers apply, after that the ones for adults. The app shows the source with every recommendation.

A rule takes into account age, the vaccinations entered and the details for recommendations, that is chronic illnesses, TBE risk areas, job and contact with animals, for babies also a preterm birth. From these it follows whether a vaccination is overdue, due now or due soon, whether the protection still lasts or whether it is only due later. Yearly vaccinations such as flu follow the season. If a rule cannot decide for a child whether another dose is missing, the app does not guess but refers you to the practice.

Which state of the STIKO recommendations the app reflects and which version the rulebook has is shown in the app under settings, "Info", together with the sources used. The STIKO recommendations are published under the [Creative Commons Attribution 4.0 International licence (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).

The rules are covered by tests, but they do not replace medical advice. Your doctor decides about your vaccinations.

## Reading the STIKO recommendations

A watcher in the repository checks the RKI pages on the STIKO recommendations, their scientific justifications and announcements, as well as the list of issues of the Epidemiologisches Bulletin, once a month (workflow `.github/workflows/stiko-watch.yml`, script `scripts/stiko-watch/`). If anything changes there, it opens an issue.

A person then adapts the rules by hand: they read the new recommendation, change the affected rules, extend the tests and publish the result as a new release. Only with the release does everyone see the changed rules.

## Releases and versions

The app at https://impfpass.github.io/ only changes through a release. Each release has a version number and notes in German and English, listed under [Releases](https://github.com/impfpass/impfpass.github.io/releases). New features increase the second digit of the version, pure bug fixes the third. Changed STIKO recommendations go out right away as a release of their own. The running version is shown in the app under settings, "Info".

This wiki is updated from the repository with every release and always describes the published version.

## Licence and source code

ImpfPass is free software under the [MIT licence](https://github.com/impfpass/impfpass.github.io/blob/main/LICENSE). The source code is at https://github.com/impfpass/impfpass.github.io. The licence texts of the third-party software it contains are at https://impfpass.github.io/third-party-licenses.txt; the phone app also shows them under settings, "Info", "Verwendete Software" (software used), with a short explanation of each licence.

Next: [Purpose](Purpose) · [Using ImpfPass](Using-ImpfPass) · [Home](Home)
