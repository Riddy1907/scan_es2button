module.exports = {
  afterConfig(config) {
    config.scanimage = '/usr/local/bin/scanimage-coordinated';
    config.timeout = 600000;

    config.pipelines.unshift(
      {
        extension: 'pdf',
        description: '📄 PDF → Paperless (S/W)',
        commands: [
          'while read f; do keep=$(identify -format "%[fx:standard_deviation<0.05?0:1]" "$f" 2>/dev/null); [ "$keep" = "1" ] && echo "$f"; done',
          'convert @- -colorspace Gray -quality 92 doc_raw.pdf',
          'gs -dBATCH -dNOPAUSE -q -sDEVICE=pdfwrite -dPDFSETTINGS=/ebook -sOutputFile=doc_tmp.pdf doc_raw.pdf',
          'cp doc_tmp.pdf /paperless-consume/ui_scan_$(date +%Y%m%d_%H%M%S).pdf',
          'mv doc_tmp.pdf ui_scan_$(date +%Y%m%d_%H%M%S).pdf',
          'ls ui_scan_*.pdf'
        ]
      },
      {
        extension: 'pdf',
        description: '📄 PDF → Paperless (Farbe)',
        commands: [
          'while read f; do keep=$(identify -format "%[fx:standard_deviation<0.05?0:1]" "$f" 2>/dev/null); [ "$keep" = "1" ] && echo "$f"; done',
          'convert @- -quality 92 doc_raw.pdf',
          'gs -dBATCH -dNOPAUSE -q -sDEVICE=pdfwrite -dPDFSETTINGS=/ebook -sOutputFile=doc_tmp.pdf doc_raw.pdf',
          'cp doc_tmp.pdf /paperless-consume/ui_scan_farbe_$(date +%Y%m%d_%H%M%S).pdf',
          'mv doc_tmp.pdf ui_scan_farbe_$(date +%Y%m%d_%H%M%S).pdf',
          'ls ui_scan_farbe_*.pdf'
        ]
      },
      {
        extension: 'jpg',
        description: '📸 Foto (JPG max. Qualität)',
        commands: [
          'n=0 ; p=0 ; while read filename ; do out=/tmp/foto-$(date +%s.%N).jpg ; convert -quality 98 $filename $out ; if node /etc/scanservjs/immich-upload.js $out ; then rm -f $out ; n=$((n+1)) ; else mv $out /var/lib/scanservjs/output/Fotos/ ; p=$((p+1)) ; fi ; done ; msg="$n Foto(s) in Immich hochgeladen" ; [ $p -gt 0 ] && msg="$msg, $p geparkt (wird nachgeladen)" ; wget -q -O /dev/null -T 5 --header="Title: Fotoscan" --header="Tags: camera_flash" --post-data="$msg" http://192.168.2.100:8093/homelab || true',
          'convert -size 480x240 xc:gray25 -fill white -pointsize 26 -gravity center -annotate 0 "Foto gespeichert\\n-> Scans/Fotos" SCANNED-siehe-Fotos-Ordner.jpg',
          'ls SCANNED-siehe-Fotos-Ordner.jpg'
        ]
      }
    );
  },
  afterDevices(devices) {
    for (let i = devices.length - 1; i >= 0; i--) {
      if (devices[i].id.startsWith('epsonds:')) devices.splice(i, 1);
    }
    devices.forEach(d => {
      if (d.features && d.features['--mode']) { d.features['--mode'].default = 'Grayscale'; }
      if (d.features && d.features['--resolution']) { d.features['--resolution'].default = 300; }
      if (d.settings && d.settings.pipeline) { d.settings.pipeline.default = '📄 PDF → Paperless (S/W)'; }
      if (d.features && d.features['--duplex']) { d.features['--duplex'].default = 'yes'; }
      if (d.settings && d.settings.batchMode) { d.settings.batchMode.default = 'auto'; }
      if (d.features && d.features['-x']) { d.features['-x'].default = 210; }
      if (d.features && d.features['-y']) { d.features['-y'].default = 297; }
      if (d.features && d.features['--deskew']) { d.features['--deskew'].default = 'yes'; }
    });
    const real = devices.find(d => d.id.startsWith('epsonscan2:'));
    if (real) { real.name = 'Epson DS-530II · 📄 Dokumente (S/W · 300dpi → Paperless)'; }
    // Reihenfolge: 1. Dokumente S/W (real), 2. Dokumente Farbig, 3. Foto
    if (real && !devices.some(d => d.id === 'DOKU-Farbe-300dpi')) {
      const dokuF = JSON.parse(JSON.stringify(real));
      dokuF.id = 'DOKU-Farbe-300dpi';
      dokuF.name = 'Epson DS-530II · 📄 Dokumente Farbig (Farbe · 300dpi → Paperless)';
      dokuF.features['--mode'].default = 'Color';
      dokuF.settings.pipeline.default = '📄 PDF → Paperless (Farbe)';
      if (dokuF.settings.batchMode) { dokuF.settings.batchMode.default = 'auto'; }
      devices.push(dokuF);
    }
    if (real && !devices.some(d => d.id === 'FOTO-Farbe-600dpi')) {
      const foto = JSON.parse(JSON.stringify(real));
      foto.id = 'FOTO-Farbe-600dpi';
      foto.name = 'Epson DS-530II · 📸 Foto (Farbe · 600dpi)';
      foto.features['--mode'].default = 'Color';
      foto.features['--resolution'].default = 600;
      if (foto.features['--duplex']) { foto.features['--duplex'].default = 'no'; }
      if (foto.features['--source']) { foto.features['--source'].default = 'ADF'; }
      foto.settings.pipeline.default = '📸 Foto (JPG max. Qualität)';
      if (foto.settings.batchMode) { foto.settings.batchMode.default = 'auto'; }
      devices.push(foto);
    }
  }
};
