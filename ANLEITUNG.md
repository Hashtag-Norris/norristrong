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

## 3. OneDrive verbinden (einmalig)
Voraussetzung: Microsoft verlangt für App-Registrierungen ein "Verzeichnis". Ein reines privates
Konto hat oft keines. Dann muss man sich zuerst bei Azure anmelden (kostenloses Konto);
dabei wird in der Regel eine Kreditkarte zur Identitätsprüfung abgefragt. Bitte vorher die
Bedingungen lesen. Ein vorhandenes Geschäfts- oder Schulkonto geht nur, wenn dessen Admin
App-Registrierungen erlaubt.

1. https://entra.microsoft.com → App-Registrierungen → Neue Registrierung.
2. Name: `NorriStrong`. Kontotypen: Konten in beliebigen Verzeichnissen **und persönliche Microsoft-Konten**.
3. Umleitungs-URI: Plattform **Single-Page-Webanwendung (SPA)**, Wert = genau deine App-Adresse,
   mit `/` am Ende.
4. API-Berechtigungen → Microsoft Graph → Delegiert: `Files.ReadWrite.AppFolder` und `offline_access`.
5. Die "Anwendungs-ID (Client)" kopieren.
6. In der App: Mehr → OneDrive → Client-ID einfügen → "Mit OneDrive verbinden".
   (Oder die ID in `config.js` eintragen, dann entfällt das Eintippen auf jedem Gerät.)

Die App darf nur ihren eigenen Ordner unter `Apps` in deinem OneDrive sehen.
Dort liegt `norristrong.json`.

**Anmeldung:** Microsoft begrenzt die Anmeldung von Web-Apps auf 24 Stunden. Danach erscheint oben
ein Balken "neu verbinden"; einmal antippen genügt meist, ohne Passwort. Einträge gehen dabei
nicht verloren, sie liegen bis zum Abgleich auf dem Gerät.

## Ohne OneDrive-Einrichtung
Mehr → Daten → "Sicherung speichern", die Datei in OneDrive legen und auf dem anderen Gerät
einlesen. Die Stände werden zusammengeführt, nicht überschrieben.

## Alte Daten übernehmen
In der bisherigen App unter Historie → CSV exportieren, dann hier unter Mehr → Daten einlesen.
Armwrestling-Einträge sind in dieser CSV nicht enthalten. 1RM, Zyklus und Woche bitte selbst setzen.

## Plan ändern
Übungen, Sätze und Wochenprozente stehen in `plan.js`.
