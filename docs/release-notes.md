<!-- SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it> -->
<!-- SPDX-License-Identifier: GPL-3.0-or-later -->

# Helgas Katzenspiel 🐱

Ein niedliches, buntes Browserspiel: Ein Mädchen streichelt und versorgt ganz viele Katzen, zaubert,
fliegt, geht zur Schule, verdient Münzen, kauft im Katzenladen ein und schmückt ihr Haus.

## Neu in dieser Version

- Die Abhängigkeiten für Spiel, Tests und Dokumentation wurden aktualisiert. Der npm-Audit
  der neuen Lockdatei meldet keine bekannten Sicherheitslücken.
- Das Docker-Webpaket verwendet die aktuelle stabile nginx-Reihe.
- Gekaufter Nagellack ist jetzt an den Händen der Spielfigur zu sehen.
- Die Tests erfassen jetzt auch die Oberfläche, die 3D-Szene und den Ton. Die CI prüft die
  Zeilen- und Zweigabdeckung des Spiels.
- Die Spielvision steht jetzt in `docs/visions.md`. Die Anleitung verlinkt weiterhin direkt
  darauf und erklärt die Installation der Testbrowser.

## Was drin ist

- Garten mit Schule, Haus und Katzenladen; laufen in alle Richtungen, springen, fliegen, zaubern.
- Katzen streicheln, füttern, Milch geben, hochnehmen und mit ihnen fliegen; Wollknäuel zum Spielen.
- Haus mit Küche (Schüsseln für Milch und Futter), Flur, Bad und Schlafzimmer; Münzen in den Schränken.
- Schule mit Rechenaufgaben in drei Stufen, Zeugnis und Münzen für gute Noten.
- Katzenladen: Kleidung, Haarschmuck, Ohrringe, Nagellack, Katzensachen, Deko und neue Katzen.
- „Meine Figur“ (F) und „Meine Katzen“ (M): Aussehen, Namen, Farben und Größen.
- Katzenbabys, wachsende und rundere Katzen, Speichern mit S, niedliche Geräusche.

## Spielen

- **Direkt im Browser:** <https://marcelpetrick.github.io/HelgasKatzenspiel/>
- **Web-Paket:** `helgas-katzenspiel-<version>-web.zip` entpacken, mit einem beliebigen statischen
  Webserver ausliefern (z. B. `npx serve`) und im Browser öffnen.
- **Docker:** Das Image wird nach dem GitHub-Release in einem eigenen Job veröffentlicht. Falls es
  noch fehlt, den Release-Workflow prüfen und den fehlgeschlagenen Image-Job erneut starten. Das
  Container-Paket bleibt privat, deshalb zuerst mit einem GitHub-Token
  (Recht `read:packages`) anmelden: `docker login ghcr.io -u <github-name>`. Dann
  `docker run --rm -p 8080:80 ghcr.io/marcelpetrick/helgas-katzenspiel:<version>` und
  <http://localhost:8080> öffnen.
