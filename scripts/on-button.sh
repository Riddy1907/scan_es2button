#!/bin/bash
export TZ=Europe/Berlin
# Profil laden (Bind-Mount: Aenderungen ohne Rebuild wirksam)
[ -f /etc/es2button/button-profile.env ] && source /etc/es2button/button-profile.env
RESOLUTION=${RESOLUTION:-300}; MODE=${MODE:-Grayscale}; SOURCE=${SOURCE:-ADF}
DUPLEX=${DUPLEX:-yes}; BLANK_THRESHOLD=${BLANK_THRESHOLD:-0.05}

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
TMP_DIR="/tmp/scan_${TIMESTAMP}"
OUTPUT_FILE="/scan-output/epson_scan_${TIMESTAMP}.pdf"

notify() {  # $1=Titel $2=Text $3=prio
  [ -n "$NTFY_URL" ] && wget -q -T 5 --header="Title: $1" --header="Priority: ${3:-default}" --header="Tags: scanner" --post-data="$2" -O /dev/null "$NTFY_URL" 2>/dev/null
}

touch /var/scanlock/button-busy 2>/dev/null
trap "rm -f /var/scanlock/button-busy" EXIT
echo "[$(date)] Button gedrückt (${MODE}/${RESOLUTION}dpi/${SOURCE} duplex=${DUPLEX})"
sleep 1
export HOME=/root
mkdir -p /root/.epsonscan2 "${TMP_DIR}"

scanimage \
    -d "epsonscan2:DS-530II:583851333031313093:esci2:usb:ES0232:386" \
    --format=png \
    --resolution=${RESOLUTION} \
    --mode=${MODE} \
    --source=${SOURCE} \
    --duplex=${DUPLEX} \
    --deskew=yes \
    --batch="${TMP_DIR}/page_%03d.png" \
    2>/tmp/scan_error.log

if ls "${TMP_DIR}"/page_*.png 1>/dev/null 2>&1; then
    for page in "${TMP_DIR}"/page_*.png; do
        STDDEV=$(identify -format "%[fx:standard_deviation]" "${page}" 2>/dev/null)
        if (( $(echo "${STDDEV} < ${BLANK_THRESHOLD}" | bc -l) )); then
            echo "[$(date)] Leere Seite entfernt: $(basename ${page})"
            rm -f "${page}"
        fi
    done
    if ls "${TMP_DIR}"/page_*.png 1>/dev/null 2>&1; then
        PAGES=$(ls "${TMP_DIR}"/page_*.png | wc -l)
        img2pdf "${TMP_DIR}"/page_*.png -o "${TMP_DIR}/raw.pdf"
        gs -dBATCH -dNOPAUSE -q -sDEVICE=pdfwrite -dPDFSETTINGS=/ebook \
            -sOutputFile="${OUTPUT_FILE}" "${TMP_DIR}/raw.pdf"
        rm -rf "${TMP_DIR}"
        echo "[$(date)] Scan erfolgreich: ${OUTPUT_FILE}"
        notify "Scan fertig 📄" "${PAGES} Seiten -> Paperless (${MODE}, ${RESOLUTION}dpi)"
    else
        echo "[$(date)] Fehler: Alle Seiten waren leer!"
        notify "Scan fehlgeschlagen" "Alle Seiten waren leer" high
        rm -rf "${TMP_DIR}"; exit 1
    fi
else
    echo "[$(date)] Fehler:"; cat /tmp/scan_error.log
    notify "Scan fehlgeschlagen" "$(tail -c 200 /tmp/scan_error.log)" high
    rm -rf "${TMP_DIR}"; exit 1
fi
