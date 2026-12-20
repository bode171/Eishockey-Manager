# Eishockey Manager

Ein moderner Eishockey-Manager als Web-App (PWA) für PC, iPad und iPhone.

## Starten (PC)
Doppelklick auf **`Spiel starten.bat`**. Der Browser öffnet sich mit http://localhost:8080.
Das schwarze Fenster offen lassen, solange du spielst.

## Was schon geht (Version 0.1)
- Liga mit 14 erfundenen Vereinen (DEL-Format: 3-Punkte-Regel, Verlängerung 3 gegen 3, Penaltyschießen)
- Kader mit Fähigkeiten, Spielertypen, Alter, Nationalität, Gehalt und Vertrag
- Aufstellung: 4 Sturmreihen, 3 Verteidigerpaare, 2 Torhüter (antippen zum Tauschen)
- Live-Spiel mit Ticker, Tempo 1×/3×/10×, Drittel oder ganzes Spiel überspringen
- Live-Coaching: Taktik, Eiszeit-Verteilung, Auszeit, Torhüter raus, Torhüterwechsel, Auto-Coach
- Kraftanzeige der Reihen, Überzahl und Unterzahl, Strafen, Empty-Net-Tore
- Tabelle, Spielplan, Scorer- und Torhüterstatistik, Spielbericht mit den drei Stars
- Playoffs wie in der DEL: Platz 1–6 direkt, Platz 7–10 Pre-Playoffs (Best of 3), danach Viertelfinale, Halbfinale und Finale (Best of 7) mit Neusetzen nach jeder Runde, Playoff-Verlängerung (20 Min., 5 gegen 5) bis zum ersten Tor, eigene Playoff-Statistik, Meister
- Speicherstand automatisch im Browser, zusätzlich Sichern/Laden als Datei

## Dateien
- `js/data.js` – Vereine, Spieler-Generator, Aufstellung, Spielplan
- `js/sim.js` – Spiel-Engine (1 Schritt = 20 Sekunden Spielzeit)
- `js/app.js` – Oberfläche
- `css/style.css` – Aussehen
