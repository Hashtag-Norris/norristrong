# NorriStrong – Einrichtung

## 1. App online stellen (einmalig, am PC)
Die App braucht eine https-Adresse; per Doppelklick auf index.html läuft sie nicht.

1. Bei github.com anmelden, neues Repository anlegen, z. B. `norristrong`.
2. "Add file" → "Upload files": alle Dateien aus diesem Ordner hochladen.
3. Settings → Pages → Source "Deploy from a branch", Branch `main`, Ordner `/ (root)`.
4. Nach kurzer Zeit läuft die App unter `https://DEINNAME.github.io/norristrong/`.

Hinweis: Mit einem kostenlosen GitHub-Konto ist das Repository öffentlich. Plan und Start-1RM-Werte
sind damit sichtbar, deine Trainingseinträge nicht.

## 2. Installieren
- Android: Adresse in Chrome öffnen → Menü ⋮ → "App installieren".
- PC: in Edge oder Chrome öffnen → Installieren-Symbol in der Adressleiste.

Danach läuft sie auch ohne Netz.

## 3. OneDrive-Abgleich einrichten (einmalig, am PC)
Voraussetzung: Die App ist schon online (Schritt 1). Öffne sie und gehe zu Mehr → OneDrive.
Dort steht deine "Umleitungs-URI".

1. https://entra.microsoft.com öffnen und mit deinem Microsoft-Konto anmelden.
   Meldet Microsoft, dass kein Verzeichnis vorhanden ist: zuerst ein kostenloses Azure-Konto anlegen
   (https://azure.microsoft.com/free). Dabei kann eine Karte zur Identitätsprüfung abgefragt werden.
   Kein Upgrade auf "Pay-as-you-go" nötig.
2. Entra ID → App-Registrierungen → Neue Registrierung.
3. Name: `NorriStrong`. Kontotypen: **Beliebiger Entra-ID-Mandant + persönliche Microsoft-Konten**
   ("Any Entra ID Tenant + Personal Microsoft accounts").
4. Umleitungs-URI: Plattform **Single-Page-Anwendung (SPA)**, Wert exakt wie in der App angezeigt
   (mit `/` am Ende).
5. API-Berechtigungen → Berechtigung hinzufügen → Microsoft Graph → Delegiert:
   `Files.ReadWrite.AppFolder` und `offline_access`.
6. Auf der Übersicht die **Anwendungs-ID (Client)** kopieren. Ein Geheimnis (Secret) wird nicht gebraucht.
7. In der App: Mehr → OneDrive → Client-ID einfügen → "Mit OneDrive verbinden" → zustimmen.
8. Auf dem Handy genauso: dieselbe Client-ID einfügen und verbinden.

Die App darf nur ihren eigenen Ordner unter `Apps` in deinem OneDrive sehen; dort liegt
`norristrong.json`. Sie gleicht nach jeder Eingabe und beim Öffnen ab.

**Alle 24 Stunden:** Microsoft begrenzt die Anmeldung von Web-Apps. Dann erscheint oben ein Balken;
einmal antippen genügt meist. Einträge gehen nicht verloren, sie liegen bis dahin auf dem Gerät.

## 4. Excel-Export und -Import (Sicherung, Auswertung)
- Mehr → "Als Excel exportieren" erzeugt `NorriStrong_DATUM.xlsx`.
- Mehr → "Excel einlesen" führt zusammen: Neues kommt dazu, bei demselben Training gewinnt der neuere Stand.
- In Excel änderbar: im Blatt "Training" Wdh, kg, Sekunden, Erledigt (ja/nein), im Blatt "Einstellungen"
  die 1RM-Werte. Überschriften sowie `ID` und `Geändert` nicht anfassen.

## Stoppuhr und eigene Übungen
- Übungen mit Zeit (z. B. Dead Hangs) haben im Training eine Stoppuhr. Vorlauf (0 bis 15 s) wählen, **Start**
  drücken, nach dem Vorlauf läuft die Zeit. **Stopp** trägt die Sekunden in den Satz ein und hakt ihn ab.
  Die Nummer eines Satzes antippen, um genau diesen Satz zu messen.
- Eigene Übungen: Mehr → Eigene Übungen → "Neue Übung" (oder im Training unten "+ Übung hinzufügen").
  Tag, Muskelgruppe, Art (Wiederholungen oder Zeit), Sätze und Startwerte festlegen. Sie stehen am Ende des Tages.
- Im Excel-Export gibt es dafür das Blatt "Übungen".
- Nutzt du den OneDrive-Abgleich, aktualisiere die App auf **allen** Geräten, bevor du neue Übungen anlegst.

## Animationen zu den Übungen
Bei jeder Übung gibt es oben rechts den Knopf „ⓘ". Er öffnet ein Fenster mit einer kurzen Animation der Ausführung, dazu Pause, halbes Tempo, die beanspruchten Muskeln und Tipps. Zurück-Taste, ✕ oder ein Tipp neben das Fenster schließen es.
Auch bei den Armwrestling-Techniken (Mehr → Armwrestling) gibt es den Knopf neben der Technik.
Die Animationen liegen als kleine Videos im Ordner `anim/` (Name.mp4 und Name.jpg). Sie funktionieren auch offline. Falls ein Video nicht abgespielt werden kann, zeigt die App stattdessen eine einfache, drehbare Ersatzfigur.
Für eigene Übungen wählst du im Formular unter „Info-Animation" die passende Bewegung. Ohne Auswahl gibt es keinen Knopf. Im Excel steht sie in der Spalte „Bewegung" des Blatts „Übungen".

## Kalender und Planung
Unter „Woche" gibt es oben einen Kalender. Tippe auf ein Datum und wähle Tag 1 bis Tag 5 oder „Frei". Geplante Tage sind orange mit dem Kürzel (T1 bis T5), trainierte Tage tragen ein ✓. Mit „Woche in die nächste Woche kopieren" übernimmst du das Muster der gewählten Woche in die folgende. Bereits belegte Tage bleiben dabei unverändert.
Auf dem Startbildschirm steht bei „Training heute" der für heute geplante Tag, sonst der nächste Termin. Die Planung wird mit OneDrive abgeglichen und steht im Excel-Export auf dem Blatt „Planung".
Neben Trainingstagen kannst du Termine eintragen, zum Beispiel Sparring oder Wettkämpfe: Datum antippen, unten bei „Termine" auf „+ Termin hinzufügen", dann Art (Sparring, Wettkampf, Sonstiges), optional Titel, Uhrzeit und Notiz. Tage mit Termin haben im Kalender einen Punkt (gelb für Wettkampf, blau für Sparring, grau für Sonstiges). Der nächste Termin steht auch auf dem Startbildschirm. Mit „Ändern" bearbeitest oder löschst du einen Termin. Im Excel stehen sie auf dem Blatt „Termine".

## Outlook-Kalender (automatischer Abgleich)
Die App kann deine Termine und auf Wunsch die geplanten Trainingstage in einen eigenen Outlook-Kalender „NorriStrong" eintragen. Das geht nur in diese Richtung, Änderungen in Outlook liest die App nicht zurück. Ein Termin mit Uhrzeit wird zu einem einstündigen Outlook-Termin, ohne Uhrzeit zu einem ganztägigen. Trainingstage sind ganztägig und als „frei" markiert, sie blockieren also nicht deinen Kalender. Änderungen und Löschungen in der App werden nachgezogen. Termine, die älter als zwei Wochen sind, werden nicht mehr angefasst.

Einmalig bei Microsoft vorbereiten (portal.azure.com → Microsoft Entra ID → App-Registrierungen → deine App):
1. Links auf **API-Berechtigungen**, dann **Berechtigung hinzufügen**.
2. **Microsoft Graph**, dann **Delegierte Berechtigungen**.
3. **Calendars.ReadWrite** suchen, ankreuzen und **Berechtigungen hinzufügen**.

In der App: **Mehr → Outlook-Kalender → Outlook-Kalender aktivieren**. Microsoft fragt dann einmal, ob die App auf deinen Kalender zugreifen darf. Danach trägt die App bei jedem Abgleich ein. „Trainingstage mit eintragen" schaltest du bei Bedarf ein. Der Abgleich läuft nur auf Geräten, auf denen du ihn eingeschaltet hast. Schalte ihn am besten nur auf einem Gerät ein, zum Beispiel auf dem Handy.
Der Kalender „NorriStrong" erscheint in Outlook wie jeder andere Kalender und lässt sich dort ein- und ausblenden. Wenn du den Abgleich ausschaltest, bleiben die Einträge in Outlook bestehen. Du kannst dann den Kalender in Outlook löschen.
Wie bei OneDrive verlangt Microsoft nach spätestens 24 Stunden eine neue Anmeldung. Dann erscheint in der App ein Hinweis.

## Alte Daten übernehmen
In der bisherigen App unter Historie → CSV exportieren, dann hier unter Mehr → Daten einlesen.
Armwrestling-Einträge sind in dieser CSV nicht enthalten. 1RM, Zyklus und Woche bitte selbst setzen.

## Aussehen
Mehr → Schriftgröße (Normal, Groß, Sehr groß) und Hintergrund (eigenes Foto).

## Neue Version hochladen
Wenn sich das App-Symbol nicht ändert: App deinstallieren und neu installieren. Vorher als Excel exportieren.
Die Dateien im GitHub-Repository ersetzen, dann die App auf dem Handy einmal schließen und neu öffnen
(bei Bedarf zweimal). Deine Einträge bleiben erhalten.

## Plan ändern
Übungen, Sätze und Wochenprozente stehen in `plan.js`.
