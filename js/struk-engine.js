/**
 * js/struk-engine.js
 * Mesin Pratinjau & Cetak Struk / Bukti Peminjaman Thermal 58mm / 80mm (gas-struk-resi-printer):
 * - Render 100% di browser klien (0 beban kuota GAS)
 * - Parser direktif: [C], [L], [R], [B], [2], [LR], [-], [=], [BOX], [QR], [BAR], [FEED], [CUT]
 * - Mendukung blok perulangan {{#ITEM}}...{{/ITEM}} dan modifier |kapital, |kecil, |tgl
 * - Output multi-metode: Dialog Cetak Browser (@page 58/80mm), Web Bluetooth ESC/POS, RawBT Android, Ekspor PNG
 */
(function (win) {
  'use strict';

  var DEFAULT_TPL = [
    '[C][B]LABORATORIUM PRODI IPII',
    '[C]UIN ANTASARI BANJARMASIN',
    '[C]{{TOKO_WA}}',
    '[=]',
    '[C][B]BUKTI PEMINJAMAN LAB',
    '[-]',
    '[LR]Kode||{{KODE_BUKTI}}',
    '[LR]Jenis||{{JENIS}}',
    '[LR]Tanggal||{{TANGGAL}}',
    '[LR]Peminjam||{{PEMINJAM}}',
    '[-]',
    '{{#ITEM}}',
    '[B]{{NAMA}}',
    '[LR]  {{DETAIL}}||{{QTY}}',
    '{{/ITEM}}',
    '[-]',
    '[LR]Tenggat||{{TENGGAT}}',
    '[C][BOX]{{STATUS|kapital}}',
    '[-]',
    '[C]Pindai QR untuk cek keabsahan:',
    '[QR]{{URL_VERIFIKASI}}',
    '[BAR]{{KODE_BUKTI}}',
    '[C]Simpan bukti ini saat pengambilan',
    '[C]& pengembalian fasilitas lab.',
    '[FEED]',
    '[CUT]'
  ].join('\n');

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function applyMods(val, mods) {
    var out = val == null ? '' : String(val);
    mods.forEach(function (m) {
      var cmd = m.trim().toLowerCase();
      if (cmd === 'kapital') out = out.toUpperCase();
      else if (cmd === 'kecil') out = out.toLowerCase();
    });
    return out;
  }

  function interpolate(text, ctx) {
    // 1. Blok perulangan {{#ITEM}}...{{/ITEM}}
    var expanded = String(text || '').replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, function (m, key, body) {
      var arr = ctx[key];
      if (!Array.isArray(arr) || !arr.length) return '';
      return arr.map(function (row) {
        return interpolate(body, Object.assign({}, ctx, row));
      }).join('\n');
    });
    // 2. Variabel sederhana {{KEY|mod}}
    return expanded.replace(/\{\{\s*([A-Za-z0-9_]+)((?:\|[A-Za-z0-9_:]+)*)\s*\}\}/g, function (m, k, modStr) {
      var v = ctx[k] !== undefined ? ctx[k] : '';
      var mods = modStr ? modStr.slice(1).split('|') : [];
      return applyMods(v, mods);
    });
  }

  function parseLines(templateText, data, widthMm) {
    var cols = Number(widthMm) === 80 ? 48 : 32;
    var renderedText = interpolate(templateText || DEFAULT_TPL, data || {});
    var rawLines = renderedText.split(/\r?\n/);
    var ops = [];

    rawLines.forEach(function (raw) {
      var line = raw.trimEnd();
      if (!line || line.indexOf('//') === 0) return;

      if (line === '[-]') { ops.push({ type: 'rule', ch: '-', cols: cols }); return; }
      if (line === '[=]') { ops.push({ type: 'rule', ch: '=', cols: cols }); return; }
      if (line === '[FEED]') { ops.push({ type: 'feed' }); return; }
      if (line === '[CUT]') { ops.push({ type: 'cut' }); return; }

      if (line.indexOf('[QR]') === 0) {
        var qrVal = line.slice(4).trim() || (data && data.URL_VERIFIKASI) || '';
        if (qrVal) ops.push({ type: 'qr', text: qrVal });
        return;
      }
      if (line.indexOf('[BAR]') === 0) {
        var barVal = line.slice(5).trim() || (data && data.KODE_BUKTI) || '';
        if (barVal) ops.push({ type: 'bar', text: barVal });
        return;
      }

      var align = 'left', bold = false, dbl = false, box = false;
      var rest = line;
      var tagRe = /^\[(C|L|R|B|2|H|BOX|LR)\]/;
      var isLR = false;
      while (tagRe.test(rest)) {
        var tag = rest.match(tagRe)[1];
        rest = rest.slice(tag.length + 2);
        if (tag === 'C') align = 'center';
        else if (tag === 'R') align = 'right';
        else if (tag === 'L') align = 'left';
        else if (tag === 'B') bold = true;
        else if (tag === '2' || tag === 'H') dbl = true;
        else if (tag === 'BOX') box = true;
        else if (tag === 'LR') isLR = true;
      }

      if (isLR) {
        var parts = rest.split('||');
        ops.push({ type: 'lr', left: (parts[0] || '').trim(), right: (parts[1] || '').trim(), bold: bold, cols: cols });
      } else {
        ops.push({ type: 'text', text: rest, align: align, bold: bold, dbl: dbl, box: box, cols: cols });
      }
    });
    return ops;
  }

  function makeQrSvg(text) {
    if (typeof win.qrcode === 'function') {
      try {
        var qr = win.qrcode(0, 'M');
        qr.addData(String(text));
        qr.make();
        return qr.createSvgTag({ cellSize: 3, margin: 2 });
      } catch (e) {}
    }
    return '<div class="small text-muted border p-2">[QR: ' + escHtml(text) + ']</div>';
  }

  function renderHtml(ops, widthMm) {
    var pxW = Number(widthMm) === 80 ? 302 : 228;
    var html = '<div class="struk-paper" style="width:' + pxW + 'px">';
    ops.forEach(function (op) {
      if (op.type === 'rule') {
        html += '<div class="struk-rule">' + op.ch.repeat(op.cols) + '</div>';
      } else if (op.type === 'feed') {
        html += '<div style="height:12px"></div>';
      } else if (op.type === 'qr') {
        html += '<div class="struk-qr">' + makeQrSvg(op.text) + '</div>';
      } else if (op.type === 'bar') {
        html += '<div class="struk-bar"><span>*' + escHtml(op.text) + '*</span></div>';
      } else if (op.type === 'lr') {
        html += '<div class="struk-lr' + (op.bold ? ' fw-bold' : '') + '"><span>' + escHtml(op.left) + '</span><span>' + escHtml(op.right) + '</span></div>';
      } else if (op.type === 'text') {
        var cls = 'struk-line text-' + (op.align === 'center' ? 'center' : (op.align === 'right' ? 'end' : 'start'));
        if (op.bold) cls += ' fw-bold';
        if (op.dbl) cls += ' struk-dbl';
        if (op.box) cls += ' struk-box';
        html += '<div class="' + cls + '">' + escHtml(op.text) + '</div>';
      }
    });
    html += '</div>';
    return html;
  }

  function buildEscPosBytes(ops) {
    var bytes = [0x1b, 0x40]; // ESC @ Init
    var enc = new TextEncoder();
    var pushStr = function (s) {
      enc.encode(s).forEach(function (b) { bytes.push(b); });
    };
    ops.forEach(function (op) {
      if (op.type === 'rule') {
        bytes.push(0x1b, 0x61, 0x00);
        pushStr(op.ch.repeat(op.cols) + '\n');
      } else if (op.type === 'feed') {
        pushStr('\n\n');
      } else if (op.type === 'cut') {
        bytes.push(0x1d, 0x56, 0x42, 0x00);
      } else if (op.type === 'lr') {
        bytes.push(0x1b, 0x61, 0x00, 0x1b, 0x45, op.bold ? 1 : 0);
        var pad = Math.max(1, op.cols - op.left.length - op.right.length);
        pushStr(op.left + ' '.repeat(pad) + op.right + '\n');
        bytes.push(0x1b, 0x45, 0);
      } else if (op.type === 'text') {
        var aCode = op.align === 'center' ? 1 : (op.align === 'right' ? 2 : 0);
        bytes.push(0x1b, 0x61, aCode, 0x1b, 0x45, op.bold ? 1 : 0);
        pushStr((op.box ? '[ ' + op.text + ' ]' : op.text) + '\n');
        bytes.push(0x1b, 0x45, 0);
      } else if (op.type === 'qr') {
        bytes.push(0x1b, 0x61, 0x01);
        var qrBytes = enc.encode(op.text);
        var len = qrBytes.length + 3;
        bytes.push(0x1d, 0x28, 0x6b, 4, 0, 49, 65, 50, 0);
        bytes.push(0x1d, 0x28, 0x6b, 3, 0, 49, 67, 5);
        bytes.push(0x1d, 0x28, 0x6b, len & 0xff, (len >> 8) & 0xff, 49, 80, 48);
        qrBytes.forEach(function (b) { bytes.push(b); });
        bytes.push(0x1d, 0x28, 0x6b, 3, 0, 49, 81, 48);
        pushStr('\n');
      } else if (op.type === 'bar') {
        bytes.push(0x1b, 0x61, 0x01);
        pushStr(op.text + '\n');
      }
    });
    return new Uint8Array(bytes);
  }

  function printBrowser(htmlPaper, widthMm) {
    var w = Number(widthMm) === 80 ? '80mm' : '58mm';
    var iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    var doc = iframe.contentWindow.document;
    doc.open();
    doc.write(
      '<!doctype html><html><head><meta charset="utf-8"><style>' +
      '@page{size:' + w + ' auto;margin:0}body{margin:0;padding:4mm;font-family:"Courier New",monospace;font-size:11px;color:#000;background:#fff}' +
      '.struk-paper{width:100%!important}.struk-rule{letter-spacing:-0.5px;overflow:hidden;white-space:nowrap}' +
      '.struk-lr{display:flex;justify-content:space-between;gap:6px}.struk-box{background:#000;color:#fff;padding:2px 6px;display:inline-block;margin:2px auto}' +
      '.struk-qr svg{width:110px;height:110px;display:block;margin:4px auto}.struk-bar{text-align:center;font-weight:700;letter-spacing:2px;margin:4px 0}' +
      '.text-center{text-align:center}.text-end{text-align:right}.fw-bold{font-weight:700}.struk-dbl{font-size:14px}' +
      '</style></head><body>' + htmlPaper + '</body></html>'
    );
    doc.close();
    setTimeout(function () {
      try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) {}
      setTimeout(function () { iframe.remove(); }, 1500);
    }, 250);
  }

  function printBluetooth(ops) {
    if (!navigator.bluetooth) {
      return Promise.reject(new Error('Browser ini belum mendukung Web Bluetooth. Gunakan Dialog Cetak Browser atau RawBT Android.'));
    }
    var data = buildEscPosBytes(ops);
    return navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2']
    })
      .then(function (dev) { return dev.gatt.connect(); })
      .then(function (server) { return server.getPrimaryServices(); })
      .then(function (services) {
        var found = null;
        return Promise.all(services.map(function (s) {
          return s.getCharacteristics().then(function (chars) {
            chars.forEach(function (c) {
              if (!found && (c.properties.write || c.properties.writeWithoutResponse)) found = c;
            });
          }).catch(function () {});
        })).then(function () {
          if (!found) throw new Error('Karakteristik tulis printer thermal tidak ditemukan.');
          var chunks = [];
          for (var i = 0; i < data.length; i += 100) chunks.push(data.slice(i, i + 100));
          return chunks.reduce(function (p, ch) {
            return p.then(function () { return found.writeValue(ch); });
          }, Promise.resolve());
        });
      });
  }

  function buildRawBtUri(ops) {
    var bytes = buildEscPosBytes(ops);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'rawbt:base64,' + btoa(bin);
  }

  win.StrukEngine = {
    DEFAULT_TPL: DEFAULT_TPL,
    parseLines: parseLines,
    renderHtml: renderHtml,
    makeQrSvg: makeQrSvg,
    printBrowser: printBrowser,
    printBluetooth: printBluetooth,
    buildRawBtUri: buildRawBtUri
  };
})(window);
