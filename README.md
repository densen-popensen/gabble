# Gabble 2
Einfacher Messenger für Senioren. Web-App auf Basis von Telegram, für iPad, Android-Tablet und Handy.

## Einrichten (einmal pro Gerät)
1. Auf https://my.telegram.org anmelden, „API development tools“ öffnen, App anlegen, `api_id` und `api_hash` notieren.
2. Gabble-Adresse auf dem iPad in Safari öffnen, Teilen > Zum Home-Bildschirm. Danach nur noch über das Symbol öffnen.
3. `api_id` und `api_hash` eintragen.
4. QR-Code mit einem Handy scannen, auf dem das Konto angemeldet ist: Telegram > richtiges Konto wählen > Einstellungen > Geräte > Desktop-Gerät verknüpfen.
5. Unterhaltungen in der gewünschten Reihenfolge anhaken, dann „Mitteilungen einschalten“.

Zurück in die Einrichtung: in der Übersicht sechsmal schnell auf „Übersicht“ tippen.
Üben ohne Telegram: `?demo` an die Adresse anhängen.

## Aufbau
- `src/types.ts`: Schnittstelle `Backend`. Ein anderer Dienst (z. B. RCS) braucht nur eine neue Umsetzung davon.
- `src/telegram.ts`: Telegram über mtcute. `src/demo.ts`: Übungsmodus.
- `src/main.ts`: Bildschirme. `src/audio.ts`: Aufnahme und Wiedergabe. `src/push.ts`, `public/sw.js`: Mitteilungen.
- `test/`: automatische Prüfungen (benötigen Playwright; Pfad oben in den Dateien anpassen).

Wartung: `npm update @mtcute/web && npm run check && npm run build`. Die App lädt neue Versionen selbst.
Zugangsdaten gehören nicht ins Repository, sie bleiben auf dem Gerät.

## Mitteilungen (Firebase)
Telegram stellt Mitteilungen an eigene Apps nur über ein eigenes Firebase-Projekt zu.
- Öffentlich, gehört in `public/config.json` unter `firebase`: `apiKey`, `projectId`, `messagingSenderId`, `appId`, `vapidKey`.
- **Geheim**, nur auf my.telegram.org unter „Push credentials > FCM“ hochladen: die JSON-Datei des Dienstkontos. Niemals ins Repository.

## Tablet auf Gabble sperren
- Android: Einstellungen > Sicherheit > Bildschirmfixierung / App anheften einschalten, dazu „PIN zum Lösen“. Gabble öffnen, letzte Apps, auf das Gabble-Symbol tippen, anheften.
- iPad: Einstellungen > Bedienungshilfen > Geführter Zugriff. Gabble öffnen, obere Taste (bzw. Home-Taste) dreimal drücken.

## Dauerbetrieb
In der Einrichtung einschalten, wenn das Tablet am Ladekabel steht und nur Gabble zeigt: Der Bildschirm bleibt an, nach drei Minuten ohne Berührung erscheint eine Uhr, neue Nachrichten werden groß angezeigt. Erinnerungston alle zwei Minuten, höchstens fünfmal. Von 21 bis 8 Uhr dunkel und stumm.

## Fotos
„Alle Fotos ansehen“ in der Übersicht zeigt die Fotos aller freigegebenen Unterhaltungen, neueste zuerst. Im Dauerbetrieb zeigt das Ruhebild die zehn neuesten Fotos im Wechsel.

Lenovo: Die drei Punkte am oberen Rand gehören zu Lenovos Fenstersteuerung und lassen sich in den Einstellungen abschalten (nach „Fenster“ suchen).
