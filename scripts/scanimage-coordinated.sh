#!/bin/bash
REAL_DEVICE="epsonscan2:DS-530II:583851333031313093:esci2:usb:ES0232:386"
# Auf laufenden Button-Scan warten
WAITED=0
while [ -f /var/scanlock/button-busy ] && [ $WAITED -lt 120 ]; do
    sleep 2; WAITED=$((WAITED+2))
done
# Virtuelle Geraete-IDs auf das echte Geraet mappen.
# Geometrie-Parameter (-l/-t/-x/-y) werden VERWORFEN: ohne sie macht der
# Epson-Treiber automatische Formaterkennung (randlos, wie der Button-Scan).
ARGS=()
SKIP=0
for a in "$@"; do
    if [ $SKIP -eq 1 ]; then SKIP=0; continue; fi
    case "$a" in
        FOTO-Farbe-600dpi|DOKU-Farbe-300dpi) ARGS+=("$REAL_DEVICE") ;;
        -l|-t|-x|-y) SKIP=1 ;;
        -l=*|-t=*|-x=*|-y=*) ;;
        *) ARGS+=("$a") ;;
    esac
done
touch /var/scanlock/pause
sleep 3
/usr/bin/scanimage "${ARGS[@]}"
RC=$?
rm -f /var/scanlock/pause
exit $RC
