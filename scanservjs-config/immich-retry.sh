#!/bin/sh
# Reicht Foto-Scans nach, die beim Scannen nicht zu Immich hochgeladen wurden.
#
# Aufruf durch ofelia:  command = sh /etc/scanservjs/immich-retry.sh
#
# WICHTIG: ofelia entfernt Anfuehrungszeichen im "command =" und zerlegt dann
# am Leerzeichen - ein 'sh -c "for f in ...; do ...; done"' kommt dort als
# Skript "for" mit $0="f" an ("Bad for loop variable"). Schleifen gehoeren
# deshalb in eine Skriptdatei wie diese.
set -u
DIR=/var/lib/scanservjs/output/Fotos

n=0
fehler=0
for f in "${DIR}"/*.jpg; do
  [ -f "${f}" ] || continue
  if node /etc/scanservjs/immich-upload.js "${f}"; then
    rm -f "${f}"
    n=$((n + 1))
  else
    echo "immich-retry: Upload fehlgeschlagen: ${f}"
    fehler=$((fehler + 1))
  fi
done

if [ "${n}" -gt 0 ] || [ "${fehler}" -gt 0 ]; then
  echo "immich-retry: ${n} nachgereicht, ${fehler} fehlgeschlagen"
fi
exit 0
