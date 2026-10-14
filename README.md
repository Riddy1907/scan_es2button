# scan_es2button

Scannen auf Knopfdruck: Papier in den Einzug legen, Knopf am Scanner drücken,
fertiges PDF liegt auf der NAS. Dazu ein Epson DS-530II an einer UGREEN-NAS,
zwei Container und etwas Kleberei um [scanservjs](https://github.com/sbs20/scanservjs).

## Aufbau

| Container | Aufgabe |
|---|---|
| `es2button` | lauscht auf den physischen Knopf und löst den Scan aus |
| `scanservjs` | Weboberfläche zum Scannen, dazu die Nachbearbeitung |

Beide greifen auf denselben Scanner zu, deshalb eine Sperrdatei
(`/var/scanlock/button-busy`): die Oberfläche kann nicht mitten in einen
Knopf-Scan hineingreifen.

## Was beim Knopfdruck passiert

1. Profil aus `scripts/button-profile.env` lesen — Auflösung, Farbe, Einzug,
   Duplex. Als Bind-Mount eingehängt, Änderungen wirken ohne Neubau.
2. Scannen über den Einzug, bei Duplex beide Seiten.
3. **Leerseiten verwerfen.** Bei Duplex ist jede zweite Seite häufig leer; die
   Schwelle steht im Profil.
4. Zu einem PDF zusammenfassen, nach `/volume1/Scans` ablegen.
5. ntfy-Meldung mit Seitenzahl, bei Fehlern mit höherer Priorität.

Fotos (`output/Fotos`) wandern zusätzlich per `immich-upload.js` als natives
Asset nach Immich ins Album „Scans". `immich-retry.sh` reicht nach, was beim
Scannen nicht durchkam — Schleifen gehören in eine Skriptdatei, weil ofelia das
`command =` am Leerzeichen zerlegt.

## Offsite-Prüfung

`check-offsite.js` prüft, ob die Scans per Syncthing bei der Zweit-NAS
ankommen, und meldet **nur bei Problemen**.

Das Skript ist mit Absicht misstrauisch: es hat einmal 47-mal „offsite ok"
gemeldet, während über zwei Wochen keine einzige Sicherung ankam. Die
Verbindung brach im Sekundentakt ab, und beide Prüfungen gingen ins Leere —
`connected` war eine Momentaufnahme, die oft genug eine gute Sekunde traf, und
ein fehlender `completion`-Wert galt als 100 Prozent. Heute ist es umgekehrt:
**fehlende Information ist ein Alarm**, und die Meldung nennt Dauer und
betroffene Dienste, damit sie nicht als vorübergehender Netzhänger durchgeht.

## SANE-Backends

`sane/dll.conf` lässt nur die Backends stehen, die dieser Scanner braucht. Im
Abbild stehen über 80 — SANE probiert bei jeder Gerätesuche jedes durch,
inklusive `net`, das ohne Netzwerkscanner in einen Timeout läuft. Das kostete
rund zehn Sekunden bei jedem Aufruf der Oberfläche, weil scanservjs die Liste
nicht zwischenspeichert. `epsonds` ist bewusst aus: es findet denselben Scanner
ein zweites Mal.

## Betrieb

```bash
cp .env.example .env    # Syncthing- und Immich-Schlüssel eintragen
docker compose up -d --build
```

Adressen und Pfade sind auf dieses Homelab gemünzt und müssen anderswo
angepasst werden.
