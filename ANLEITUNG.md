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

## 3. Daten sichern und übertragen (Excel)
Die Einträge liegen nur auf dem jeweiligen Gerät. Es gibt keinen automatischen Abgleich und keine Konten.

1. Auf dem Gerät, auf dem du trainiert hast: Mehr → "Als Excel exportieren".
   Die Datei `NorriStrong_DATUM.xlsx` landet im Download-Ordner.
2. Auf das andere Gerät bringen (z. B. selbst in OneDrive ablegen, per USB oder E-Mail).
3. Dort: Mehr → "Excel einlesen".

**Regelmäßig exportieren:** Das ist auch deine Sicherung. Werden die Browserdaten gelöscht oder
geht das Handy verloren, sind nicht exportierte Einträge weg.

**Beim Einlesen** wird zusammengeführt: Neues kommt dazu, bei demselben Training gewinnt der
neuere Stand.

**In Excel bearbeiten:** Du kannst im Blatt "Training" Werte ändern (Wdh, kg, Sekunden,
Erledigt = ja/nein) und im Blatt "Einstellungen" die 1RM-Werte. Als .xlsx speichern und wieder
einlesen. Überschriften und die Spalten `ID` und `Geändert` nicht anfassen. Trainings löschst du
in der App; in Excel entfernte Zeilen eines ganzen Trainings bleiben in der App erhalten.
Wurde ein Training nach dem Export auch in der App geändert, gilt der Stand der App.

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
