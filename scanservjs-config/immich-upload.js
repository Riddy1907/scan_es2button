// Laedt EIN Foto als natives Asset zu Immich hoch und haengt es ans Album "Scans".
// Aufruf: node immich-upload.js /pfad/zur/datei.jpg   (Exit 0 = Erfolg, Datei darf lokal weg)
const fs = require('fs');
const path = require('path');

const API = 'http://192.168.2.100:2283';
const KEY = process.env.IMMICH_API_KEY;
const H = { 'x-api-key': KEY };
const JH = { ...H, 'Content-Type': 'application/json' };

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error('Datei fehlt:', file); process.exit(1); }

(async () => {
  const st = fs.statSync(file);
  const fd = new FormData();
  fd.append('assetData', new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }), path.basename(file));
  fd.append('deviceAssetId', `${path.basename(file)}-${st.size}`);
  fd.append('deviceId', 'kinas-scanner');
  fd.append('fileCreatedAt', st.mtime.toISOString());
  fd.append('fileModifiedAt', st.mtime.toISOString());

  const r = await fetch(`${API}/api/assets`, { method: 'POST', headers: H, body: fd });
  if (!r.ok) throw new Error(`upload http ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const asset = await r.json();

  let albums = await (await fetch(`${API}/api/albums`, { headers: H })).json();
  let album = albums.find(a => a.albumName === 'Scans');
  if (!album) {
    album = await (await fetch(`${API}/api/albums`, {
      method: 'POST', headers: JH,
      body: JSON.stringify({ albumName: 'Scans', description: 'Automatisch: alle Scanner-Fotos' }),
    })).json();
  }
  await fetch(`${API}/api/albums/${album.id}/assets`, {
    method: 'PUT', headers: JH, body: JSON.stringify({ ids: [asset.id] }),
  });
  console.log(`upload ok (${asset.status}): ${path.basename(file)} -> Album Scans`);
})().catch(e => { console.error('upload Fehler:', e.message); process.exit(1); });
