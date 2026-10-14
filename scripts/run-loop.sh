#!/bin/bash
# Warteschleife + Koordination fuer den es2button-Listener.
#
# /var/scanlock/pause  -> Listener stoppt (waehrend eines UI-Scans, gesetzt vom
#                         scanimage-Wrapper in scanservjs).
#
# SELBSTHEILUNG (2026-07-22): es2button adressiert den Scanner intern ueber die
# USB-Nummer Bus:Geraet (z.B. 003:015) und akzeptiert bei -d NUR dieses Format,
# NICHT die stabile epsonscan2-Seriennummer (getestet: "invalid bus"). Beim
# Ein-/Ausschalten meldet sich der Scanner am USB neu an, die Nummer springt
# (013->014->015 ...), und der laufende Listener haengt an der alten Nummer fest
# ("device open error") -> Knopf tot bis Neustart. Deshalb erkennt der Wrapper
# jetzt den Nummernwechsel AKTIV (lsusb-Poll alle 2s) und startet es2button neu,
# sobald sich die Nummer aendert -> Listener bindet an die aktuelle Nummer.
echo "[wrapper] Start - warte auf Epson-Scanner (USB 04b8)..."

usb_id() { lsusb 2>/dev/null | grep -i "04b8" | grep -oE "Bus [0-9]+ Device [0-9]+" | head -1; }

while true; do
    if [ -f /var/scanlock/pause ]; then sleep 2; continue; fi

    if lsusb 2>/dev/null | grep -qi "04b8"; then
        DEV_START="$(usb_id)"
        echo "[wrapper] Scanner erkannt ($DEV_START) - starte es2button (Button-Listener)"
        es2button /etc/es2button/entrypoint &
        PID=$!

        while kill -0 "$PID" 2>/dev/null; do
            if [ -f /var/scanlock/pause ]; then
                echo "[wrapper] UI-Scan angefordert - pausiere Button-Listener"
                kill "$PID"; wait "$PID" 2>/dev/null
                break
            fi
            NOW="$(usb_id)"
            if [ -n "$NOW" ] && [ "$NOW" != "$DEV_START" ]; then
                echo "[wrapper] USB-Nummer gewechselt ($DEV_START -> $NOW) - Listener wird neu gebunden"
                kill "$PID"; wait "$PID" 2>/dev/null
                break
            fi
            sleep 2
        done

        # Listener nicht mehr aktiv. Bei Pause: sofort wieder oben pruefen.
        # Sonst kurz warten (Scanner evtl. aus / mitten in Neuanmeldung).
        if [ ! -f /var/scanlock/pause ]; then
            echo "[wrapper] Listener beendet - pruefe in 3s neu"
            sleep 3
        fi
    else
        sleep 5
    fi
done
