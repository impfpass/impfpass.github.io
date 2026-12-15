# Using ImpfPass

ImpfPass consists of two apps: the phone app at https://impfpass.github.io/ and the PC app at https://impfpass.github.io/import/, which you use to import older vaccinations from your paper vaccination card. Both show a short tour on start until you tick "Beim Start nicht mehr zeigen" (don't show on start).

The apps are in German. Below, names of buttons and pages are given in German in quotes, followed by a translation.

## Phone app

### Installing

ImpfPass is a web app. You can use it in the browser or add it to your home screen, where it starts like an app.

On an iPhone, open the address in Safari, tap Share and then "Zum Home-Bildschirm" (Add to Home Screen). Do this before setting up and then start ImpfPass from the home screen: the app there has its own storage, and anything you entered in Safari before does not show up in it. If you already have data in Safari, save a backup there and restore it in the app under settings.

Other browsers usually offer installation in their menu.

### Setup

On first start, ImpfPass asks for your name and date of birth. Then come the "Angaben für Empfehlungen" (details for recommendations): whether you have a chronic illness, whether you spend time outdoors in TBE risk areas, and whether your job or contact with animals matters. These answers decide which recommendations apply to you, and you can change them later in the settings.

Finally you choose how to start: "Einträge selbst eingeben" (enter vaccinations yourself) or "Alte Impfungen vom PC übernehmen" (import older vaccinations from the PC). If you already have an ImpfPass backup, you can restore it right here. If someone sent you profiles from another phone, import them here with "Profile übernehmen" (import profiles, see [Family profiles](#family-profiles)).

### Entering vaccinations

Under "Neue Impfung" (new vaccination) you add a vaccination. For the date you choose how precisely it is known: day, month only or year only. Type the vaccine as it appears in your record, for example Boostrix Polio; ImpfPass suggests matching names and knows what the vaccine protects against. If no vaccine fits, choose the diseases it was against. Batch, doctor or practice and a note are optional.

"Impfungen" (vaccinations) lists all entries. Choose the order at the top: by date, vaccine or disease; tapping again reverses it. You can open, edit and delete each entry.

<img src="images/handy-impfungen.png" alt="List of vaccinations sorted by date, with test data" width="300">

### Overview and recommendations

The "Übersicht" (overview) sorts the STIKO recommendations into four groups: "Jetzt fällig" (due now), "Bald fällig" (due soon), "Geschützt" (protected) and "Später" (later). Each line names the disease and its state, such as "fällig ab …" (due from …) or "geschützt bis …" (protected until …). When a vaccination moves from protected to due soon is set in the settings under "Vorlauf" (lead time).

<img src="images/handy-uebersicht.png" alt="Overview with the groups due now and due soon, with test data" width="300">

Tap a recommendation to see why it applies, its source in the Epidemiologisches Bulletin and the matching vaccinations you entered. Under "Deine Entscheidung" (your decision) you can hide a recommendation with "Möchte ich nicht" (I don't want it) or "Nicht nötig" (not needed), for example after having had the disease. "Wieder anzeigen" (show again) brings it back. Some recommendations depend on your doctor's assessment; you enter their answer there as well.

### Settings

- "Profile" (profiles): all profiles on this phone, plus "Profil hinzufügen" (add profile), "Profile weitergeben" (pass on profiles) and "Profile übernehmen" (import profiles)
- "Profil von …" (profile of …): name, date of birth and, optionally, blood group of the profile shown
- "Angaben von …" (details of …): the same questions as during setup, for the profile shown
- "Erinnerungen" (reminders): where reminders go ("Aus", off, or "Kalender", calendar; see [Calendar reminders](#calendar-reminders)), "Vorlauf" (how many months before the due date a vaccination turns yellow) and "Saison-Tag" (season day, from when yearly vaccinations such as flu turn yellow)
- "Impfungen übernehmen": receive vaccinations from the PC app
- "Datensicherung": save and restore a backup
- "Info": notes, state of the STIKO rules, sources, licences, version, "Tour ansehen" (view tour) and the link to this wiki

### Family profiles

ImpfPass can keep the vaccination records of several adults on one phone, for example yours and your partner's. Each profile has its own vaccinations, details for recommendations and decisions. ImpfPass calculates recommendations from the age of 18.

The name of the profile shown is at the top of every page. Tap it to open "Wessen Impfpass?" (whose record?) with all profiles. Tapping a name shows that person's record, and it stays that way after a restart. From there you also get to "Profil hinzufügen" (add profile) and "Profile verwalten" (manage profiles).

"Profil hinzufügen" asks for name and date of birth and then for the details for recommendations. Under settings, "Profile", you find all profiles. The one shown is marked, the others have "Anzeigen" (show). If there is more than one profile, each has "Löschen" (delete). Before deleting, ImpfPass names the person and the number of vaccinations and asks first. Deleting removes the profile and all its vaccinations from this device; only a backup can bring it back.

With "Profile weitergeben" (pass on profiles) you select one or more profiles and tap "Datei erstellen" (create file). The phone opens the share menu, where you send the file to another phone, for example by AirDrop or message. The file contains the profiles with their vaccinations, details and decisions, but no settings. If you send the file by message, email or a cloud service, the vaccination data passes through that provider.

On the other phone, choose "Profile übernehmen" (import profiles) under settings, "Profile", and then the file. An ImpfPass backup works as well. Before importing, ImpfPass shows each profile in the file, for example "neu, 12 Impfungen" (new, 12 vaccinations), "2 neue Impfungen" (2 new vaccinations) or "nichts Neues" (nothing new), and you choose which ones to import.

A profile that already exists on the phone is merged with the one from the file, not replaced. New vaccinations are added. If the same vaccination was changed on both phones, the newer change wins. Importing never deletes anything: a vaccination you deleted on one phone comes back the next time you import from the other phone. If the same vaccination was entered separately on both phones, the preview shows it as a duplicate. "Zusammenlegen" (merge) is ticked there and turns the two into one entry. If you untick it, both stay.

So a couple can start in two ways: each person creates their own profile on their phone and sends it to the other. Or one person creates both profiles and passes them on to the other's phone.

### Calendar reminders

ImpfPass can remind you of vaccinations through your phone's calendar. Under settings, "Erinnerungen" (reminders), choose "Kalender" (calendar) at "Wohin sollen Erinnerungen gehen?" (where should reminders go?). "Aus" (off) means no reminders. As long as you have chosen nothing, the overview shows the line "An Impfungen erinnern lassen?" (get reminders for vaccinations?), which leads to the settings.

Each reminder is an all-day event with an alert at 9 am. Its title starts with the name of the profile, for example "Anna: Impfung gegen Grippe, Saison 2027/28, Termin beim Arzt ausmachen" (Anna: flu vaccination, season 2027/28, make an appointment with the doctor). The notes say from when the vaccination is due, name the issue of the STIKO recommendations and hold a short checklist. The reminders of all profiles go into one file.

The day of an event depends on the vaccination:

- First vaccinations and boosters: the chosen lead time before the day the vaccination is due.
- Further doses of a series: four weeks before the earliest day for the next dose.
- Yearly vaccinations such as flu: on the chosen season day, for the next three seasons. If the recommendation only starts on a day in the middle of the season, the first event lies four weeks before that day, but not before the season day.
- What is already due: on the next day.

STIKO recommends some vaccinations earlier or additionally for people with certain illnesses. ImpfPass collects such open questions per profile in one event, "Beim nächsten Arztbesuch nach Impfungen fragen" (ask about vaccinations at the next doctor's visit), which also lands on the next day.

When there is something for the calendar, the overview and the entry form show a notice such as "2 Änderungen für deinen Kalender" (2 changes for your calendar). It leads to the page "In den Kalender übernehmen" (add to the calendar), which you also reach from the settings. "Neu für deinen Kalender" (new for your calendar) lists the events with title and day. "Kalenderdatei speichern" (save calendar file) writes them to a file (.ics). On an iPhone the calendar opens with a preview: tap "Alle hinzufügen" (add all) there and pick the calendar. ImpfPass then treats everything in the saved file as added, because the calendar does not report back.

The iPhone calendar does not change an event it already knows. If a reminder gets a new day, for example because you change the lead time, it therefore appears as a new event in the next file. The page lists the old one under "Nicht mehr nötig" (no longer needed), together with events that are done, for example because you entered the vaccination. You delete these events in your calendar yourself and then tap "Im Kalender gelöscht" (deleted in the calendar).

If you later switch from "Kalender" to "Aus", the events from ImpfPass stay in your calendar. The settings then say how many are left. "Termine ansehen" (show events) leads to a list under "Noch in deinem Kalender" (still in your calendar). Once you have deleted the events, tap "Im Kalender gelöscht" there, and the note goes away.

When everything has been added, the page says "Dein Kalender ist auf dem neuesten Stand" (your calendar is up to date). If adding to the calendar did not work, "Alle noch einmal speichern" (save all again) writes all reminders once more. The iPhone recognises events it already has and does not add them twice. Other calendars may create duplicates.

This has been tested with the iPhone calendar. On other devices, open the saved file with your calendar app. If that does not work, import it into your calendar on a PC; the events reach your phone from there.

The file is created on your device, and ImpfPass does not send it anywhere. If your calendar syncs with a service such as iCloud or Google, the events and their titles are stored there afterwards. ImpfPass remembers what is already in the calendar on this device only. It is not part of the backup. After restoring on a new phone, all reminders therefore count as new once.

### Backup

Your data lives only on this device. Under settings, "Datensicherung", "Sicherung speichern" (save backup) saves a file with everything, including all profiles. Keep it somewhere safe, for example in iCloud Drive or on another computer, because it contains your vaccination data. "Sicherung wiederherstellen" (restore backup) brings it back, for example on a new phone. This replaces the data on the device with the backup; ImpfPass asks first.

### Viewing the tour again

The tour is always available under settings, "Info", "Tour ansehen". If you untick "Beim Start nicht mehr zeigen" there, it appears again on the next start.

<img src="images/handy-tour.png" alt="First tour card with skip, next and the checkbox to stop showing it on start" width="300">

## PC app

The PC app helps you import many older vaccinations at once. It has three steps.

### 1. "Anleitung" (instructions)

Photograph the pages of your vaccination card and get the photos onto the PC. Use "Anleitung kopieren" (copy instructions) to copy the instructions for the chatbot and give them to a chatbot together with the photos, for example Claude or ChatGPT. Paste the chatbot's answer and tap "Einlesen" (read in). Without a chatbot, use "Ohne Chatbot weiter" (continue without chatbot) and enter everything in the table yourself.

The photos show health data. If you upload them to a chatbot, they go to the chatbot's provider, not to ImpfPass. Turn off the use of your data for training there wherever possible.

### 2. "Tabelle prüfen" (check the table)

The table shows each vaccination that was read in one row. Fields the chatbot could not read reliably, and errors such as an unreadable date, are marked. If ImpfPass does not recognise a vaccine, you choose the diseases.

<img src="images/pc-tabelle.png" alt="Table in the PC app with vaccinations read in and one hint, with test data" width="720">

### 3. "Übertragen" (transfer)

Open ImpfPass on your phone and tap "Impfungen übernehmen" in the settings. Scan the QR codes on the PC screen there, in any order. Instead of the codes you can also use a file ("Datei speichern" on the PC, "Datei öffnen" on the phone) or text ("Text kopieren" on the PC, "Text einfügen" on the phone). If you send the file or text by email, messenger or a cloud service, the data passes through that provider. Before importing, the phone shows which vaccinations it found and which are already entered.

<img src="images/pc-uebertragen.png" alt="Transfer step with QR code, file and text, with test data" width="600">

### Deleting the draft

The draft stays in the PC's browser until you delete it. Once everything is on your phone, delete it with "Entwurf löschen" (delete draft).

Next: [How ImpfPass works](How-ImpfPass-works) · [Purpose](Purpose) · [Home](Home)
