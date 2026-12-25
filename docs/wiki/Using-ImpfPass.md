# Using ImpfPass

ImpfPass consists of two apps: the phone app at https://impfpass.github.io/ and the PC app at https://impfpass.github.io/import/, which you use to import older vaccinations from your paper vaccination card. Both show a short tour on start until you tick "Beim Start nicht mehr zeigen" (don't show on start).

The apps are in German. Below, names of buttons and pages are given in German in quotes, followed by a translation.

## Phone app

### Installing

ImpfPass is a web app. You can use it in the browser or add it to your home screen, where it starts like an app.

On an iPhone, open the address in Safari, tap Share and then "Zum Home-Bildschirm" (Add to Home Screen). Do this before setting up and then start ImpfPass from the home screen: the app there has its own storage, and anything you entered in Safari before does not show up in it. If you already have data in Safari, save a backup there and restore it in the app under settings.

Other browsers usually offer installation in their menu.

### Setup

On first start, ImpfPass asks for your name and date of birth. If you are setting the app up for your child, enter the child's name and date of birth. Then come the "Angaben für Empfehlungen" (details for recommendations): whether you have a chronic illness, whether you spend time outdoors in TBE risk areas, and whether your job or contact with animals matters. For children, the questions depend on their age (see [Children](#children)). These answers decide which recommendations apply, and you can change them later in the settings.

Finally you choose how to start: "Einträge selbst eingeben" (enter vaccinations yourself) or "Alte Impfungen vom PC übernehmen" (import older vaccinations from the PC). If you already have an ImpfPass backup, you can restore it right here. If someone sent you profiles from another phone, import them here with "Profile übernehmen" (import profiles, see [Family profiles](#family-profiles)).

### Entering vaccinations

Under "Neue Impfung" (new vaccination) you add a vaccination. For the date you choose how precisely it is known: day, month only or year only. Type the vaccine as it appears in your record, for example Boostrix Polio; ImpfPass suggests matching names and knows what the vaccine protects against. If no vaccine fits, choose the diseases it was against. Batch, doctor or practice and a note are optional.

"Impfungen" (vaccinations) lists all entries. Choose the order at the top: by date, vaccine or disease; tapping again reverses it. You can open, edit and delete each entry.

<img src="images/handy-impfungen.png" alt="List of vaccinations sorted by date, with test data" width="300">

### Overview and recommendations

The "Übersicht" (overview) sorts the STIKO recommendations into five groups: "Überfällig" (overdue), "Jetzt fällig" (due now), "Bald fällig" (due soon), "Geschützt" (protected) and "Später" (later). Each line names the disease and its state, such as "2. Dosis überfällig seit 06/2026" (2nd dose overdue since 06/2026), "fällig ab …" (due from …) or "geschützt bis …" (protected until …). What the groups mean is explained under [Colours of the overview](#colours-of-the-overview).

<img src="images/handy-uebersicht.png" alt="Overview of a baby with the groups overdue, due now, due soon and protected, with test data" width="300">

Tap a recommendation to see why it applies, its source in the Epidemiologisches Bulletin and the matching vaccinations you entered. Under "Deine Entscheidung" (your decision) you can hide a recommendation with "Möchte ich nicht" (I don't want it) or "Nicht nötig" (not needed), for example after having had the disease. "Wieder anzeigen" (show again) brings it back. Some recommendations depend on your doctor's assessment; you enter their answer there as well.

### Colours of the overview

Each group has a colour and a symbol of its own:

- "Überfällig" (overdue), red with a triangle: the recommended period has passed and the vaccination is still missing. Make an appointment soon.
- "Jetzt fällig" (due now), orange with an exclamation mark in a circle: it is time for the vaccination.
- "Bald fällig" (due soon), yellow with a clock: time to make an appointment.
- "Geschützt" (protected), green with a tick: nothing to do at the moment.
- "Später" (later), grey with a dashed circle: the vaccination or the next dose only comes later.

For children, a vaccination turns orange when the recommended period begins and red when it has passed.

For adults, a vaccination that was never entered does not turn red. If it is recommended for your age, it is listed under "Jetzt fällig". Only the one against whooping cough usually waits for the next tetanus appointment. For adults, red marks a booster whose date has passed, and a further dose when more time has gone by since the previous one than recommended.

Yearly vaccinations such as flu turn neither orange nor red. They turn yellow on the season day and stay yellow until you enter the vaccination or the season is over.

How early a vaccination turns yellow is set in the settings under "Vorlauf" (lead time). For everything due before the 2nd birthday it is always 4 weeks, because a baby's appointments follow each other closely.

### Settings

- "Profile" (profiles): all profiles on this phone, plus "Profil hinzufügen" (add profile), "Profile weitergeben" (pass on profiles) and "Profile übernehmen" (import profiles)
- "Profil von …" (profile of …): name, date of birth and, optionally, blood group of the profile shown
- "Angaben von …" (details of …): the same questions as during setup, for the profile shown
- "Erinnerungen" (reminders): where reminders go ("Aus", off, or "Kalender", calendar; see [Calendar reminders](#calendar-reminders)), "Vorlauf" (how many months before the due date a vaccination turns yellow; before the 2nd birthday it is always 4 weeks) and "Saison-Tag" (season day, from when yearly vaccinations such as flu turn yellow)
- "Impfungen übernehmen": receive vaccinations from the PC app
- "Datensicherung": save and restore a backup
- "Info": notes, state of the STIKO rules, sources, licences, version, "Tour ansehen" (view tour) and the link to this wiki

### Family profiles

ImpfPass can keep the vaccination records of the whole family on one phone, for example yours, your partner's and your children's. Each profile has its own vaccinations, details for recommendations and decisions. What is different for a profile under 18 is explained under [Children](#children).

The name of the profile shown is at the top of every page. Tap it to open "Wessen Impfpass?" (whose record?) with all profiles and what is due for each (see [Profile list](#profile-list)). Tapping a name shows that person's record, and it stays that way after a restart. From there you also get to "Profil hinzufügen" (add profile) and "Profile verwalten" (manage profiles).

"Profil hinzufügen" asks for name and date of birth and then for the details for recommendations. Under settings, "Profile", you find all profiles. The one shown is marked, the others have "Anzeigen" (show). If there is more than one profile, each has "Löschen" (delete). Before deleting, ImpfPass names the person and the number of vaccinations and asks first. Deleting removes the profile and all its vaccinations from this device; only a backup can bring it back.

With "Profile weitergeben" (pass on profiles) you select one or more profiles and tap "Datei erstellen" (create file). The phone opens the share menu, where you send the file to another phone, for example by AirDrop or message. The file contains the profiles with their vaccinations, details and decisions, but no settings. If you send the file by message, email or a cloud service, the vaccination data passes through that provider.

On the other phone, choose "Profile übernehmen" (import profiles) under settings, "Profile", and then the file. An ImpfPass backup works as well. Before importing, ImpfPass shows each profile in the file, for example "neu, 12 Impfungen" (new, 12 vaccinations), "2 neue Impfungen" (2 new vaccinations) or "nichts Neues" (nothing new), and you choose which ones to import.

A profile that already exists on the phone is merged with the one from the file, not replaced. New vaccinations are added. If the same vaccination was changed on both phones, the newer change wins. An answer from the paediatric practice is kept, unless it was changed or taken back on the other phone. Importing never deletes anything: a vaccination you deleted on one phone comes back the next time you import from the other phone. If the same vaccination was entered separately on both phones, the preview shows it as a duplicate. "Zusammenlegen" (merge) is ticked there and turns the two into one entry. If you untick it, both stay.

So a couple can start in two ways: each person creates their own profile on their phone and sends it to the other. Or one person creates both profiles and passes them on to the other's phone. The children's profiles work the same way: both parents see the same state once they have imported the file. The phones do not sync by themselves.

### Profile list

The list "Wessen Impfpass?" (whose record?) shows for each name what is due: "2 überfällig" (2 overdue) with the red symbol, "1 jetzt fällig" (1 due now) with the orange one, "1 bald fällig" (1 due soon) with the yellow one, or "nichts fällig" (nothing due). It only ever names the most urgent. This way you see who needs an appointment without opening each profile.

It counts the lines listed under "Überfällig", "Jetzt fällig" and "Bald fällig" in the overview. The six-in-one vaccination counts as one. It does not count what you still need to discuss with the practice. So even with "nichts fällig" it is worth looking at the overview now and then.

The coloured dot next to the name at the top of the page shows the most urgent thing across all profiles: red, orange or yellow. So it can be red although nothing is overdue in the profile you are looking at. Tap the name to see who it is about. If there is no dot, nothing is due for anyone, not even soon.

If you want the dot to stand only for the profile shown, go to the settings, "Profile", and under "Punkt neben dem Namen" (dot next to the name) choose "Nur dieses Profil" (this profile only) instead of "Alle Profile" (all profiles). The choice appears once there are at least two profiles.

### Children

For a child, create a separate profile with "Profil hinzufügen" (add profile), or set ImpfPass up for the child right away on first start. The app then shows the STIKO recommendations for children and teenagers, from birth to the 18th birthday. The texts address the parents. Teenagers who keep their own profile still read "dein Kind" (your child) there.

Which details ImpfPass asks for depends on age. In the first year of life, the app asks whether your child was born before 37 completed weeks of pregnancy, because preterm babies get an additional dose. It asks about chronic illnesses and contact with animals at any age, about TBE risk areas from the 1st birthday, and about work, for example in care or in a daycare centre, from the age of 15. If you have not answered the TBE question yet or chose "Weiß ich nicht" (I don't know), it also appears on the overview from the 1st birthday.

Babies are usually vaccinated against tetanus, diphtheria, whooping cough, polio, Hib and hepatitis B with a single injection. As long as your child is equally far with all of them, the overview shows them together as "Sechsfach-Impfung" (six-in-one vaccination) until the 5th birthday. If one of them drops out, for example because your child is already fully vaccinated against hepatitis B, the line is called "Kombinationsimpfung" (combination vaccination). If more drop out, all are listed separately. Tap the line to see each vaccination under "Bestandteile" (components). "Möchte ich nicht" (I don't want it) and "Nicht nötig" (not needed) on this page apply to all components.

Some vaccinations are only given up to a certain age. If a line says "spätestens" (at the latest) with a date, for example for rotavirus, the vaccination should be given by then. What is no longer caught up at this age is collected at the very bottom under "Nicht mehr vorgesehen" (no longer planned). Tap it to see the vaccinations with the reason.

"In der Kinderarztpraxis besprechen" (discuss with the paediatric practice) lists questions that only the practice can answer. There are two kinds:

- If your child has a chronic illness, ImpfPass names vaccinations that STIKO recommends earlier or additionally for certain illnesses. After talking to the practice, tap "Praxis empfiehlt sie" (practice recommends it) or "Trifft nicht zu" (does not apply).
- "Mit der Kinderarztpraxis klären" (clarify with the paediatric practice) appears on a vaccination when ImpfPass cannot tell from the entries how to continue, for example because two doses were too close together. The card names the dose in question. Enter the answer with "Keine weitere Dosis nötig" (no further dose needed) or "Noch eine Dosis nötig" (one more dose needed). If the two buttons are missing, the card says what to do.

If you tapped the wrong answer, use "Rückgängig" (undo). Later you can change it on the page of the vaccination.

From the age of 15, these texts say "Arztpraxis" (doctor's practice) instead of "Kinderarztpraxis".

"RSV-Schutz (Antikörper)" (RSV protection, antibodies) is not a vaccination in the usual sense: the baby gets ready-made antibodies once for its first RSV season. If the mother was vaccinated against RSV at least 2 weeks before the birth, healthy babies usually do not need it. In that case choose "Nicht nötig" and the reason "Mutter in der Schwangerschaft geimpft" (mother vaccinated during pregnancy). The page for "Masern, Mumps, Röteln" (measles, mumps, rubella) says which proof daycare centres and schools require.

On the 18th birthday, the recommendations for adults take over. Vaccinations, details and decisions are kept. An HPV series that was started is still completed after that, and the vaccination against meningococci ACWY can be caught up until the 25th birthday.

### What ImpfPass cannot judge

ImpfPass works with age, the vaccinations entered and your details. Some things the app does not know or does not take into account:

- vaccinations for travel and during pregnancy
- the check-ups for children in Germany (U1 to U9, J1)
- the separate schedule for newborns whose mother has hepatitis B
- whether a vaccine you entered was licensed for that age
- whether someone lives in your household for whom flu or COVID-19 is particularly dangerous
- the vaccination against hepatitis A because of a job, training or internship in care or a daycare centre

If you only know the month or year of one of your child's vaccinations, ImpfPass assumes when in doubt that the interval to the previous one was right. The next date is then approximate as well. Several entries with the same year count one by one, for children and for adults. So enter each vaccination only once, and with at least the month if you know it.

The paediatric practice decides about your child's vaccination plan, your doctor about yours. If ImpfPass shows something other than what the practice tells you, the practice is right. If you set the app up for a baby and something is due or overdue, call soon: time is short for rotavirus and for RSV protection.

### Calendar reminders

ImpfPass can remind you of vaccinations through your phone's calendar. Under settings, "Erinnerungen" (reminders), choose "Kalender" (calendar) at "Wohin sollen Erinnerungen gehen?" (where should reminders go?). "Aus" (off) means no reminders. As long as you have chosen nothing, the overview shows the line "An Impfungen erinnern lassen?" (get reminders for vaccinations?), which leads to the settings.

Each reminder is an all-day event with an alert at 9 am. Its title starts with the name of the profile, for example "Anna: Impfung gegen Grippe, Saison 2027/28, Termin beim Arzt ausmachen" (Anna: flu vaccination, season 2027/28, make an appointment with the doctor). The notes say from when the vaccination is due and hold a short checklist. The reminders of all profiles go into one file.

The day of an event depends on the vaccination:

- First vaccinations and boosters: the chosen lead time before the day the vaccination is due.
- Further doses of a series: four weeks before the earliest day for the next dose.
- Everything due for a child before the 2nd birthday, except yearly vaccinations: four weeks before.
- Yearly vaccinations such as flu: on the chosen season day, for the next three seasons. If the recommendation only starts on a day in the middle of the season, the first event lies four weeks before that day, but not before the season day.
- What is already due: on the next day.

Babies are often due for several vaccinations at once. If these are no more than four weeks apart, ImpfPass creates just one reminder for them, for example "Anna: Impftermin beim Kinderarzt ausmachen (ab 14.03.2027)" (Anna: make a vaccination appointment with the paediatrician, from 14.03.2027). On that day all of them are possible together. If a vaccination cannot wait until then, for example the one against rotavirus, it gets its own reminder. The notes list the individual vaccinations, for series with the number of the dose, and the latest day if there is one. If another vaccination is added to the same appointment later, the event in your calendar does not change. So look at the overview before the appointment. If something that was already possible on a vaccination day is still missing afterwards, ImpfPass creates a new reminder for it. What is only due after the 2nd birthday gets a separate reminder for each vaccination; only the six-in-one or combination vaccination stays one.

STIKO recommends some vaccinations earlier or additionally for people with certain illnesses, and for children ImpfPass cannot always tell whether another dose is missing. ImpfPass collects such open questions per profile in one event, "Beim nächsten Arztbesuch nach Impfungen fragen" (ask about vaccinations at the next doctor's visit), which also lands on the next day.

When there is something for the calendar, the overview and the entry form show a notice such as "2 Änderungen für deinen Kalender" (2 changes for your calendar). It leads to the page "In den Kalender übernehmen" (add to the calendar), which you also reach from the settings. "Neu für deinen Kalender" (new for your calendar) lists the events with title and day. "Kalenderdatei speichern" (save calendar file) writes them to a file (.ics). On an iPhone the calendar opens with a preview: tap "Alle hinzufügen" (add all) there and pick the calendar. ImpfPass then treats everything in the saved file as added, because the calendar does not report back.

The iPhone calendar does not change an event it already knows. If a reminder gets a new day, for example because you change the lead time, it therefore appears as a new event in the next file. The page lists the old one under "Nicht mehr nötig" (no longer needed), together with events that are done, for example because you entered the vaccination. You delete these events in your calendar yourself and then tap "Im Kalender gelöscht" (deleted in the calendar).

If you later switch from "Kalender" to "Aus", the events from ImpfPass stay in your calendar. The settings then say how many are left. "Termine ansehen" (show events) leads to a list under "Noch in deinem Kalender" (still in your calendar). Once you have deleted the events, tap "Im Kalender gelöscht" there, and the note goes away.

When everything has been added, the page says "Für deinen Kalender gibt es keine neuen Termine" (there are no new events for your calendar). If adding to the calendar did not work, "Alle noch einmal speichern" (save all again) writes all reminders once more. The iPhone recognises events it already has and does not add them twice. Other calendars may create duplicates.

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
