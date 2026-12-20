# Eishockey Manager

Ein moderner Eishockey-Manager als Web-App (PWA) für PC, iPad und iPhone.

## Starten (PC)
Doppelklick auf **`Spiel starten.bat`**. Der Browser öffnet sich mit http://localhost:8080. Im schwarzen Fenster steht zusätzlich die Adresse für iPad/iPhone im selben WLAN. Ist Port 8080 belegt, nimmt das Programm den nächsten freien (8081 …) – dort gibt es dann einen eigenen Spielstand.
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
- Finanzen: Kontostand, Einnahmen (Tickets, Gastronomie, Sponsoren, TV) und Ausgaben (Gehälter, Spielbetrieb, Reisen, Abfindungen), Ticketpreis mit Zuschauerprognose, Fan-Stimmung, Hallenkapazität
- Gehaltsbudget vom Vorstand, das sich nach jeder Saison an den Einnahmen orientiert
- Verträge: Verlängern im letzten Vertragsjahr mit Verhandlung (Gehalt und Laufzeit, höchstens 3 Versuche), Entlassen gegen Abfindung, vereinslose Spieler verpflichten
- Saisonwechsel: Spieler ohne neuen Vertrag gehen, Nachwuchs rückt bei Bedarf auf, Neuigkeiten auf der Übersicht
- Transfermarkt: vereinslose Spieler und Spieler anderer Clubs (Ablöse mit dem Club verhandeln, danach Vertrag mit dem Spieler), Transferliste und Angebote anderer Clubs für deine Spieler, Transferfrist nach drei Vierteln der Hauptrunde
- Scouting: Stärke fremder Spieler nur als Schätzung (je mehr du weißt, desto genauer), Scouts beobachten Spieler, Scouting-Reisen nach Nordamerika, Skandinavien, Tschechien/Slowakei oder in DEL2/Nachwuchs finden neue Spieler
- Training: Schwerpunkt (Offensive, Defensive, Skating, Torhüter …) und Intensität; Frische beeinflusst die Leistung am Spieltag; bis zu 3 Förderspieler; Trainingszentrum ausbauen. Junge Spieler entwickeln sich im Lauf der Saison, ältere bauen ab
- Nachwuchs (U20): eigene Talente mit geschätztem Potenzial, ab 17 in den Profikader holen, jedes Jahr ein neuer Jahrgang, Nachwuchsleistungszentrum ausbauen
- Verletzungen: im Spiel (Meldung im Live-Ticker) und bei hartem Training, Ausfall von einem bis rund 24 Spielen; verletzte Spieler werden automatisch durch passende Ersatzleute ersetzt; über den Sommer heilt alles aus
- Import-Limit: höchstens 9 Importspieler (ohne deutschen Pass) pro Spiel; Importspieler sind mit farbigem Länderkürzel markiert
- Eigener Verein: beim Start eigener Name der Organisation, Kurzname, Kürzel, zwei Vereinsfarben und ein Logo aus 6 Formen und 9 Symbolen
- Sponsoren (Finanzen → Sponsoren): fünf Werbeplätze inkl. Hallenname, Angebote einholen (fester Betrag, Erfolgsprämien oder langfristig), Attraktivität nach Tabellenplatz, Fans und Halle, Verlängerungsangebote
- Stadion & Infrastruktur (Finanzen → Stadion): Tribünenausbau, VIP-Logen, Gastronomie & Fanshop, Videowürfel, Event-Technik – mit Baukosten, Bauzeit und Unterhalt

## Dateien
- `js/data.js` – Vereine, Spieler-Generator, Aufstellung, Spielplan
- `js/sim.js` – Spiel-Engine (1 Schritt = 20 Sekunden Spielzeit)
- `js/finance.js` – Finanzen, Verträge, Vereinslose, Saisonwechsel
- `js/transfer.js` – Transfers und Scouting
- `js/training.js` – Training, Entwicklung und Nachwuchs
- `js/club.js` – Stadion, Infrastruktur und Sponsoren
- `js/app.js` – Oberfläche
- `css/style.css` – Aussehen
