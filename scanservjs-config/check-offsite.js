// Prueft Syncthing-Offsite-Sync zur Eltern-NAS; Push nur bei Problemen.
//
// Warum dieses Skript so misstrauisch ist: Vom 19.07. bis 05.08.2026 hat es
// 47x "offsite ok" gemeldet, waehrend keine einzige Sicherung ankam. Die
// Verbindung brach im Sekundentakt ab (Ordner-Verschluesselung passte nicht
// zusammen), und beide Pruefungen liefen ins Leere:
//   - connected war eine Momentaufnahme und traf oft genug eine der
//     Sekunden, in denen die Verbindung gerade stand.
//   - completion kam ohne Cluster-Config gar nicht zurueck, und fehlende
//     Werte wurden als 100% gewertet -- im Zweifel "alles gut".
// Beides ist jetzt umgekehrt: fehlende Information ist ein Alarm.
//
// Und selbst als die Meldung ab dem 06.08. kam, wurde sie 2 Tage lang nicht
// als dringend gelesen -- "nicht verbunden" klingt nach Netzwerkhaenger, der
// sich von selbst erledigt. Deshalb nennt die Meldung heute die Dauer und die
// betroffenen Dienste, und steigert die Prioritaet, je laenger es andauert.
const fs = require('fs');

const B = 'http://192.168.2.100:8384';
const KEY = process.env.SYNCTHING_API_KEY;
const DEV = 'TK3UEGD-EAO3IHM-NYJTMNI-JS7EQ2C-5RVTHKP-3WA2ZRP-AXIQ3UG-V2UDNQD';
const H = { 'X-API-Key': KEY };
const STAND = '/etc/scanservjs/.offsite-state.json';

// richtung 'raus' = wir senden zur Eltern-NAS, geprueft wird deren Stand.
// richtung 'rein' = Eltern-NAS sendet zu uns, geprueft wird unser Stand.
const FOLDERS = [
  { id: 'immich-fotos-backup-kinas', name: 'Immich', richtung: 'raus' },
  { id: 'rzlpj-v25s7', name: 'Paperless', richtung: 'raus' },
  { id: 'vaultwarden-backup-kinas', name: 'Vaultwarden', richtung: 'raus' },
  { id: 'nextcloud-backup-kinas', name: 'Nextcloud DB', richtung: 'raus' },
  { id: 'nextcloud-data-kinas', name: 'Nextcloud Dateien', richtung: 'raus' },
  { id: 'gitea-backup-kinas', name: 'Gitea', richtung: 'raus' },
  { id: 'jg56m-vjxto', name: 'Home Assistant', richtung: 'raus' },
  { id: 'wsxkz-hdwqq', name: 'Aile-Fotos', richtung: 'rein' },
];

const hol = async (pfad) => {
  const r = await fetch(`${B}${pfad}`, { headers: H });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

// Zeitpunkt des letzten fehlerfreien Laufs. Fehlt die Datei (erster Lauf,
// Container neu aufgebaut), wird nicht geraten -- dann fehlt die Dauer im
// Text, statt eine falsche zu behaupten.
const standLesen = () => {
  try {
    const d = JSON.parse(fs.readFileSync(STAND, 'utf8'));
    return d.letzterErfolg ? new Date(d.letzterErfolg) : null;
  } catch (e) { return null; }
};
const standSchreiben = () => {
  try {
    fs.writeFileSync(STAND, JSON.stringify({ letzterErfolg: new Date().toISOString() }));
  } catch (e) { console.error('Zustandsdatei nicht schreibbar:', e.message); }
};

const dauerText = (seit) => {
  if (!seit) return null;
  const std = Math.floor((Date.now() - seit.getTime()) / 3600000);
  if (std < 1) return null;
  if (std < 48) return `seit ${std} Std`;
  return `seit ${Math.floor(std / 24)} Tagen`;
};

(async () => {
  const alerts = [];

  // --- 1. Verbindung -------------------------------------------------
  // Nicht nur "steht sie gerade", sondern "steht sie schon eine Weile".
  // Bei 6h Pruefintervall ist eine Verbindung, die erst Minuten alt ist,
  // ein Zeichen fuer Abbrueche -- genau der Fall, der 3 Wochen durchrutschte.
  let verbunden = false;
  try {
    const conns = await hol('/rest/system/connections');
    const c = (conns.connections || {})[DEV];
    verbunden = !!(c && c.connected);
    if (!verbunden) {
      alerts.push('Eltern-NAS nicht verbunden');
    } else {
      const min = Math.floor((Date.now() - new Date(c.startedAt).getTime()) / 60000);
      if (min < 30) alerts.push(`Verbindung bricht ab (steht erst seit ${min} Min)`);
    }
  } catch (e) {
    alerts.push(`Syncthing nicht erreichbar (${e.message})`);
  }

  // --- 2. Ordner ------------------------------------------------------
  for (const f of FOLDERS) {
    try {
      const pfad = f.richtung === 'raus'
        ? `/rest/db/completion?device=${DEV}&folder=${f.id}`
        : `/rest/db/completion?folder=${f.id}`;
      const r = await hol(pfad);

      // Fehlender Wert heisst NICHT "alles gut" -- er heisst, dass wir es
      // nicht wissen. Frueher stand hier ein stilles 100%.
      if (r.completion === undefined || r.completion === null) {
        alerts.push(`${f.name}: kein Stand abrufbar`);
      } else if (r.completion < 95) {
        alerts.push(`${f.name}: ${Math.floor(r.completion)}% (${r.needItems} offen)`);
      }

      // remoteState verraet Konfigurationsprobleme, die die Prozentzahl
      // nicht zeigt: 'notSharing' = drueben nicht angenommen,
      // 'paused' = pausiert, 'unknown' = kein Index ausgetauscht.
      if (f.richtung === 'raus' && r.remoteState && r.remoteState !== 'valid') {
        alerts.push(`${f.name}: Gegenseite meldet "${r.remoteState}"`);
      }

      // Ordnerfehler (z.B. UTF8-Konflikte). Fehlte bis 2026-07-21 -> das Skript
      // meldete "offsite ok", obwohl im Paperless-Ordner 3 Dateien dauerhaft
      // nicht uebertragen wurden.
      const st = await hol(`/rest/db/status?folder=${f.id}`);
      if (st.errors > 0) {
        let detail = '';
        try {
          const fe = await hol(`/rest/folder/errors?folder=${f.id}`);
          const first = (fe.errors || [])[0];
          if (first) detail = ` (z.B. ${String(first.path).slice(0, 60)}: ${first.error})`;
        } catch (e) { /* Detail ist optional */ }
        alerts.push(`${f.name}: ${st.errors} Dateifehler${detail}`);
      }
    } catch (e) {
      alerts.push(`${f.name}: Abfrage fehlgeschlagen (${e.message})`);
    }
  }

  // --- 3. Melden ------------------------------------------------------
  if (!alerts.length) {
    standSchreiben();
    console.log('offsite ok');
    return;
  }

  const dauer = dauerText(standLesen());
  const tage = dauer && dauer.includes('Tagen') ? parseInt(dauer.match(/\d+/)[0], 10) : 0;

  // Der Titel ist das, was auf dem Sperrbildschirm steht -- die Dauer gehoert
  // dorthin, nicht in den Fliesstext. Ab einem Tag steigt die Prioritaet,
  // damit die Meldung auch im Ruhemodus durchkommt.
  const titel = dauer
    ? `Offsite-Backup ${dauer} ohne Erfolg`
    : 'Offsite-Backup Problem';
  const prio = tage >= 1 ? 'urgent' : 'high';
  const tags = tage >= 1 ? 'rotating_light' : 'warning';

  // Wenn die Verbindung ganz weg ist, sind die Ordnermeldungen nur Folge
  // davon -- dann reicht die Ursache, sonst wird der Push unlesbar lang.
  const text = verbunden ? alerts.join(' | ') : alerts[0];
  const dienste = verbunden ? '' : ' Betroffen: ' +
    FOLDERS.filter(f => f.richtung === 'raus').map(f => f.name).join(', ') + '.';

  try {
    const p = await fetch('http://192.168.2.100:8093/homelab', {
      method: 'POST',
      headers: { Title: titel, Priority: prio, Tags: tags },
      body: 'Syncthing -> Eltern-NAS: ' + text + '.' + dienste,
    });
    // Ein fehlgeschlagener Push blieb frueher unbemerkt: fetch wirft bei
    // HTTP 4xx/5xx nicht. Ohne diese Zeile waere der Wachhund stumm, ohne
    // dass es irgendwo auffiele.
    if (!p.ok) console.error('PUSH FEHLGESCHLAGEN: HTTP', p.status);
  } catch (e) {
    console.error('PUSH FEHLGESCHLAGEN:', e.message);
  }
  console.log('ALERT:', alerts.join(' | '));
})().catch(e => { console.error('check fehler:', e.message); process.exit(1); });
