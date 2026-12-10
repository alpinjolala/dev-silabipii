/**
 * js/app-modules.js
 * Modul Lanjutan SILabIPII v2.0.0:
 * 1. Studio E-Sertifikat (CRUD Kegiatan, Pemindai Template Slides/Docs gas-doc-engine,
 *    Upload Aset Gambar Kompresi Canvas <= 2MB, Manajemen Peserta & Impor Massal,
 *    Micro-Batch Generator + Progress Bar, Cabut/Regenerate, & E-Sertifikat Saya)
 * 2. Landing Page Verifikasi Publik (E-Sertifikat & Bukti Peminjaman ber-QR/Token HMAC)
 * 3. Analitik Chart.js + Laporan Periodik (Mingguan/Bulanan/Tahunan) + Ekspor Excel/CSV/PDF
 * 4. Cetak Struk Bukti Peminjaman Thermal 58/80mm + Editor Direktif (gas-struk-resi-printer)
 * 5. Pengingat Pengembalian H-3/H-0 + Antrean Notifikasi Email & CRM (gas-notifikasi-wa-crm + gas-tagihan-pembayaran)
 * 6. Keamanan OAuth 2.0 Script Properties, AuditLog & Wizard Migrasi v1->v2 (gas-migrasi-database)
 */
(function (win) {
  'use strict';

  var T = win.Turbo;
  var Q = T.Q, M = T.T;
  var esc = function (s) { return win.escHtml ? win.escHtml(s) : String(s || ''); };
  var toast = function (m, i) { if (win.silabToast) win.silabToast(m, i); };

  var ModState = {
    certEvents: [],
    activeEvent: null,
    activeParticipants: [],
    batchRunning: false,
    batchPaused: false,
    detectedCustomFields: [],
    legacyBulkRows: [],
    userImportRows: [],
    invImportRows: [],
    klasifikasiList: [],
    barcodeItems: [],
    analyticsData: null,
    reminderRows: [],
    notifQueueRows: [],
    crmRows: [],
    auditRows: [],
    chartTrend: null,
    chartCert: null,
    currentBuktiPayload: null,
    currentStrukData: null,
    currentStrukOps: null,
    currentBuktiUrl: '',
    strukTemplateActive: null,
    presensiData: null,
    presensiAdminLocs: [],
    presCameraStream: null,
    presPhotoBase64: '',
    presGpsCoords: null,
    presDistanceM: null,
    presInRange: false,
    presClockTimer: null
  };

  // =========================================================================
  // 1. MODUL E-SERTIFIKAT (ADMIN STUDIO + DOC ENGINE + MICRO-BATCH + VAULT)
  // =========================================================================

  win.loadCertEvents = function (force) {
    Q('cert.events', {}, { paksa: !!force }).then(function (rows) {
      ModState.certEvents = rows || [];
      win.renderCertEventsTable();
    }).catch(function (err) { toast(err.message, 'error'); });
  };

  win.renderCertEventsTable = function (resetPage) {
    var q = String((document.getElementById('searchCertEvent') || {}).value || '').toLowerCase().trim();
    var st = String((document.getElementById('filterCertStatus') || {}).value || '');
    var rows = (ModState.certEvents || []).filter(function (ev) {
      return (!q || String(ev.nama_kegiatan).toLowerCase().indexOf(q) !== -1 || String(ev.tema_kegiatan).toLowerCase().indexOf(q) !== -1) &&
        (!st || ev.status === st);
    });
    var pg = win.SilabPager ? win.SilabPager.slice('mod_certevents', rows, {
      defaultSize: 10, containerId: 'pagerCertEvents', unit: 'kegiatan',
      resetPage: !!resetPage, renderFn: function () { win.renderCertEventsTable(false); }
    }) : { items: rows };

    var tbody = document.getElementById('tblCertEvents');
    if (!tbody) return;
    tbody.innerHTML = pg.items.length ? pg.items.map(function (ev) {
      var s = ev.stats || { total: 0, terbit: 0, pending: 0 };
      var pct = s.total > 0 ? Math.round((s.terbit / s.total) * 100) : 0;
      var tplBadge = ev.jenis_template === 'ARSIP'
        ? '<span class="badge rounded-pill pill-valid">Arsip Prodi</span>'
        : (ev.jenis_template === 'DOCS'
          ? '<span class="badge rounded-pill pill-inuse">Google Docs</span>'
          : '<span class="badge rounded-pill pill-pending">Google Slides</span>');
      var klsTag = ev.kode_klasifikasi ? ' · <code class="small">' + esc(ev.kode_klasifikasi) + '</code>' : '';
      var asetDots =
        '<span class="badge ' + (ev.aset_logo_id ? 'bg-success' : 'bg-secondary-subtle text-muted') + ' me-1">Logo</span>' +
        '<span class="badge ' + (ev.aset_ttd_id ? 'bg-success' : 'bg-secondary-subtle text-muted') + ' me-1">TTD</span>' +
        '<span class="badge ' + (ev.aset_bg_id ? 'bg-success' : 'bg-secondary-subtle text-muted') + '">BG</span>';
      return '<tr>' +
        '<td><b>' + esc(ev.nama_kegiatan) + '</b><div class="small text-muted">' + esc(ev.tema_kegiatan) + klsTag + '</div></td>' +
        '<td>' + esc(ev.tanggal) + '</td>' +
        '<td>' + tplBadge + '</td>' +
        '<td>' + asetDots + '</td>' +
        '<td style="min-width:130px;"><div class="small fw-semibold mb-1">' + s.terbit + ' / ' + s.total + ' Terbit</div><div class="progress" style="height:6px;"><div class="progress-bar bg-primary" style="width:' + pct + '%"></div></div></td>' +
        '<td>' + win.statusBadge(ev.status) + '</td>' +
        '<td>' +
          '<button class="btn btn-sm btn-uin me-1 mb-1" onclick="openCertParticipants(\'' + esc(ev.id) + '\')"><i class="fas fa-users me-1"></i>Peserta &amp; Generate</button>' +
          '<button class="btn btn-sm btn-outline-primary me-1 mb-1" onclick="openModalCertEvent(\'' + esc(ev.id) + '\')"><i class="fas fa-pen"></i></button>' +
          '<button class="btn btn-sm btn-outline-danger mb-1" onclick="deleteCertEventUI(\'' + esc(ev.id) + '\')"><i class="fas fa-trash"></i></button>' +
        '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-4">Belum ada kegiatan E-Sertifikat. Klik <b>+ Buat Kegiatan E-Sertifikat</b> untuk memulai.</td></tr>';
  };

  win.openModalCertEvent = function (id) {
    document.getElementById('formCertEvent').reset();
    document.getElementById('ceScanResult').innerHTML = '';
    document.getElementById('ceCustomFieldsDetected').innerHTML = '';
    ModState.detectedCustomFields = [];
    ['prevLogo', 'prevTtd', 'prevBg'].forEach(function (pid) {
      var img = document.getElementById(pid);
      if (img) { img.src = ''; img.classList.add('d-none'); }
    });
    ['ceId', 'ceLogoId', 'ceTtdId', 'ceBgId'].forEach(function (fid) { document.getElementById(fid).value = ''; });
    if (win.fillKlasifikasiSelect) win.fillKlasifikasiSelect('ceKlasifikasiId', 'SERTIFIKAT');

    if (id) {
      var ev = ModState.certEvents.find(function (x) { return x.id === id; });
      if (ev) {
        document.getElementById('modalCertEventTitle').innerHTML = '<i class="fas fa-award text-primary me-2"></i>Edit Kegiatan E-Sertifikat';
        document.getElementById('ceId').value = ev.id;
        document.getElementById('ceNama').value = ev.nama_kegiatan || '';
        document.getElementById('ceTema').value = ev.tema_kegiatan || '';
        document.getElementById('ceTanggal').value = ev.tanggal || '';
        document.getElementById('ceLokasi').value = ev.lokasi_penyelenggara || '';
        var elKlsSel = document.getElementById('ceKlasifikasiId');
        if (elKlsSel) elKlsSel.value = ev.klasifikasi_id || '';
        var elKlsKode = document.getElementById('ceKodeKlasifikasi');
        if (elKlsKode) elKlsKode.value = ev.kode_klasifikasi || 'PP.00.9';
        document.getElementById('ceFormatNomor').value = ev.format_nomor || '{{urut}}/Un.14/III.5/{{klasifikasi}}/{{bulan_romawi}}/{{tahun}}';
        document.getElementById('ceJenisTemplate').value = ev.jenis_template === 'DOCS' ? 'DOCS' : 'SLIDES';
        document.getElementById('ceTemplateId').value = ev.template_file_id || '';
        document.getElementById('ceStatus').value = ev.status || 'Aktif';
        document.getElementById('ceIzinUnduh').checked = String(ev.izin_unduh_publik || 'TRUE').toUpperCase() !== 'FALSE';
        document.getElementById('ceLogoId').value = ev.aset_logo_id || '';
        document.getElementById('ceTtdId').value = ev.aset_ttd_id || '';
        document.getElementById('ceBgId').value = ev.aset_bg_id || '';
        if (ev.logo_thumb) { var i1 = document.getElementById('prevLogo'); i1.src = ev.logo_thumb; i1.classList.remove('d-none'); }
        if (ev.ttd_thumb) { var i2 = document.getElementById('prevTtd'); i2.src = ev.ttd_thumb; i2.classList.remove('d-none'); }
        if (ev.bg_thumb) { var i3 = document.getElementById('prevBg'); i3.src = ev.bg_thumb; i3.classList.remove('d-none'); }
        try { ModState.detectedCustomFields = JSON.parse(ev.bidang_json || '[]'); } catch (e) {}
      }
    } else {
      document.getElementById('modalCertEventTitle').innerHTML = '<i class="fas fa-award text-primary me-2"></i>Buat Kegiatan E-Sertifikat Baru';
      var elKlsDef = document.getElementById('ceKodeKlasifikasi');
      if (elKlsDef) elKlsDef.value = 'PP.00.9';
      document.getElementById('ceFormatNomor').value = '{{urut}}/Un.14/III.5/{{klasifikasi}}/{{bulan_romawi}}/{{tahun}}';
    }
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertEvent')).show();
  };

  win.onSelectCertKlasifikasi = function (klsId) {
    if (!klsId) return;
    var src = (ModState.klasifikasiList && ModState.klasifikasiList.length)
      ? ModState.klasifikasiList
      : ((win.SilabState && win.SilabState.bootData && win.SilabState.bootData.klasifikasi) || []);
    var found = src.find(function (k) { return String(k.id) === String(klsId); });
    if (found) {
      var elKode = document.getElementById('ceKodeKlasifikasi');
      var elFmt = document.getElementById('ceFormatNomor');
      if (elKode) elKode.value = found.kode_klasifikasi || 'PP.00.9';
      if (elFmt && found.format_pola) elFmt.value = found.format_pola;
    }
  };

  // Pemindai Template Google Slides / Docs (gas-doc-engine: Template = Skema)
  win.scanCertTemplateUI = function () {
    var raw = document.getElementById('ceTemplateId').value.trim();
    if (!raw) { toast('Tempelkan URL atau ID Google Slides / Docs terlebih dahulu.', 'warning'); return; }
    var box = document.getElementById('ceScanResult');
    box.innerHTML = '<span class="text-primary"><i class="fas fa-spinner fa-spin me-1"></i>Memindai placeholder {{...}} di template...</span>';
    M('cert.scanTemplate', { templateUrlOrId: raw }).then(function (res) {
      document.getElementById('ceJenisTemplate').value = res.engine || 'SLIDES';
      ModState.detectedCustomFields = res.customFields || [];
      box.innerHTML = '<span class="text-success fw-semibold"><i class="fas fa-check-circle me-1"></i>Terhubung: "' + esc(res.fileName) + '" (' + esc(res.engine) + ') — ' + res.fields.length + ' placeholder terdeteksi.</span>';
      var custBox = document.getElementById('ceCustomFieldsDetected');
      if (ModState.detectedCustomFields.length > 0) {
        custBox.innerHTML = '<div class="alert alert-info py-2 px-2 mb-0"><b>Auto-Form Field Kustom terdeteksi:</b> ' + ModState.detectedCustomFields.map(function (f) { return '<code>{{' + esc(f.key) + '}}</code>'; }).join(', ') + ' — otomatis muncul saat input peserta!</div>';
      } else {
        custBox.innerHTML = '<div class="text-success">Semua placeholder cocok dengan kolom standar SILabIPII.</div>';
      }
    }).catch(function (err) {
      box.innerHTML = '<span class="text-danger"><i class="fas fa-circle-xmark me-1"></i>' + esc(err.message) + '</span>';
    });
  };

  // Kompresi gambar ringan di sisi klien (Canvas API) sebelum unggah ke Google Drive
  function compressImageFile(file, maxW, quality) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        if (file.type === 'image/png' && file.size <= 1.8 * 1024 * 1024) {
          resolve(ev.target.result); // Pertahankan transparansi PNG untuk Logo & TTD!
          return;
        }
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, maxW / img.width);
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          var outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(outMime, quality));
        };
        img.onerror = function () { resolve(ev.target.result); };
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  win.uploadCertAssetUI = function (inputEl, jenis) {
    var file = inputEl.files && inputEl.files[0];
    if (!file) return;
    toast('Mengunggah aset ' + jenis.toUpperCase() + ' ke Google Drive...', 'info');
    compressImageFile(file, jenis === 'bg' ? 1600 : 800, 0.85).then(function (dataUrl) {
      return M('cert.uploadAsset', { jenis: jenis, fileName: file.name, dataUrl: dataUrl });
    }).then(function (res) {
      var idMap = { logo: 'ceLogoId', ttd: 'ceTtdId', bg: 'ceBgId' };
      var prevMap = { logo: 'prevLogo', ttd: 'prevTtd', bg: 'prevBg' };
      document.getElementById(idMap[jenis]).value = res.fileId;
      var img = document.getElementById(prevMap[jenis]);
      if (img) { img.src = res.thumbnailUrl; img.classList.remove('d-none'); }
      toast('Aset ' + jenis.toUpperCase() + ' berhasil diunggah ke Drive!');
    }).catch(function (err) {
      Swal.fire('Gagal Unggah Aset', err.message, 'error');
    }).finally(function () {
      inputEl.value = '';
    });
  };

  win.saveCertEventUI = function () {
    var val = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    var payload = {
      id: val('ceId'),
      nama_kegiatan: val('ceNama'),
      tema_kegiatan: val('ceTema'),
      tanggal: val('ceTanggal'),
      lokasi_penyelenggara: val('ceLokasi'),
      klasifikasi_id: val('ceKlasifikasiId'),
      kode_klasifikasi: val('ceKodeKlasifikasi') || 'PP.00.9',
      format_nomor: val('ceFormatNomor'),
      jenis_template: val('ceJenisTemplate'),
      template_file_id: val('ceTemplateId'),
      bidang_json: ModState.detectedCustomFields || [],
      aset_logo_id: val('ceLogoId'),
      aset_ttd_id: val('ceTtdId'),
      aset_bg_id: val('ceBgId'),
      izin_unduh_publik: document.getElementById('ceIzinUnduh').checked ? 'TRUE' : 'FALSE',
      status: val('ceStatus')
    };
    M('cert.saveEvent', payload, { sesudah: [['cert.events', {}]] }).then(function (res) {
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertEvent')).hide();
      toast(res.message);
      win.loadCertEvents(false);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.deleteCertEventUI = function (id) {
    Swal.fire({ title: 'Hapus Kegiatan?', text: 'Kegiatan yang sudah menerbitkan sertifikat tidak bisa dihapus.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Hapus' })
      .then(function (r) {
        if (!r.isConfirmed) return;
        M('cert.deleteEvent', { id: id }, { sesudah: [['cert.events', {}]] }).then(function (res) {
          toast(res.message);
          win.loadCertEvents(false);
        }).catch(function (err) { Swal.fire('Tidak Dapat Dihapus', err.message, 'error'); });
      });
  };

  // === MANAJEMEN PESERTA & MICRO-BATCH PDF GENERATOR ===
  win.openCertParticipants = function (kegiatanId) {
    ModState.batchRunning = false;
    ModState.batchPaused = false;
    document.getElementById('batchGenProgressBox').classList.add('d-none');
    win.toggleParticipantAddPanel('none');
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertParticipants')).show();
    refreshCertParticipants(kegiatanId, true);
  };

  function refreshCertParticipants(kegiatanId, force) {
    Q('cert.participants', { kegiatan_id: kegiatanId }, { paksa: !!force }).then(function (res) {
      ModState.activeEvent = res.event;
      ModState.activeParticipants = res.participants || [];
      document.getElementById('cpEventTitle').textContent = (res.event && res.event.nama_kegiatan) || 'Peserta Kegiatan';
      document.getElementById('cpEventSub').textContent = ((res.event && res.event.tema_kegiatan) || '') + ' · ' + ((res.event && res.event.tanggal) || '');

      // Bangun auto-form field kustom dari hasil scan template (gas-doc-engine)
      var dynBox = document.getElementById('spDynamicCustomInputs');
      var customFields = [];
      try { customFields = JSON.parse((res.event && res.event.bidang_json) || '[]'); } catch (e) {}
      if (dynBox) {
        dynBox.innerHTML = customFields.length ? ('<div class="row g-2 mt-1">' + customFields.map(function (f) {
          return '<div class="col-md-4"><input type="' + esc(f.tipeInput || 'text') + '" class="form-control form-control-sm custom-cert-field" data-key="' + esc(f.key) + '" placeholder="' + esc(f.label) + ' (Field Template)" /></div>';
        }).join('') + '</div>') : '';
      }
      renderCertParticipantsTable();
    });
  }

  win.filterCertParticipantsUI = function (resetPage) {
    renderCertParticipantsTable(!!resetPage);
  };

  function renderCertParticipantsTable(resetPage) {
    var tbody = document.getElementById('tblCertParticipants');
    var q = String((document.getElementById('searchCertParticipants') || {}).value || '').toLowerCase().trim();
    var list = (ModState.activeParticipants || []).filter(function (p) {
      return !q || (String(p.nama_peserta) + ' ' + String(p.identitas_nim_nip || '') + ' ' + String(p.email || '') + ' ' + String(p.nomor_sertifikat || '') + ' ' + String(p.token_validasi || '')).toLowerCase().indexOf(q) !== -1;
    });
    var pg = win.SilabPager ? win.SilabPager.slice('mod_certparticipants', list, {
      defaultSize: 10, containerId: 'pagerCertParticipants', unit: 'peserta',
      resetPage: !!resetPage, renderFn: function () { renderCertParticipantsTable(false); }
    }) : { items: list };
    tbody.innerHTML = pg.items.length ? pg.items.map(function (p) {
      var st = String(p.status_terbit || 'Pending');
      var isTerbit = st.toUpperCase() === 'TERBIT';
      var isRevoked = st.toUpperCase() === 'DICABUT';
      var acts = '';
      if (!isTerbit) {
        acts += '<button class="btn btn-sm btn-uin me-1" title="Generate PDF" onclick="generateOneCertUI(\'' + esc(p.id) + '\', false)"><i class="fas fa-bolt"></i></button>';
      } else {
        acts += '<a class="btn btn-sm btn-outline-success me-1" title="Buka PDF" href="' + esc(p.pdf_url) + '" target="_blank" rel="noopener"><i class="fas fa-file-pdf"></i></a>';
        acts += '<button class="btn btn-sm btn-outline-primary me-1" title="Salin Tautan Verifikasi QR" onclick="copyTextClip(\'' + esc(p.verify_url || buildLocalVerifyUrl(p.token_validasi)) + '\')"><i class="fas fa-link"></i></button>';
        acts += '<button class="btn btn-sm btn-outline-warning me-1" title="Regenerate PDF" onclick="generateOneCertUI(\'' + esc(p.id) + '\', true)"><i class="fas fa-rotate"></i></button>';
        acts += '<button class="btn btn-sm btn-outline-danger" title="Cabut (Revoke) Sertifikat" onclick="revokeCertUI(\'' + esc(p.id) + '\')"><i class="fas fa-ban"></i></button>';
      }
      if (!isTerbit && !isRevoked) {
        acts += '<button class="btn btn-sm btn-outline-danger" title="Hapus" onclick="deleteParticipantUI(\'' + esc(p.id) + '\')"><i class="fas fa-trash"></i></button>';
      }
      return '<tr><td><b>' + esc(p.nama_peserta) + '</b><div class="small text-muted">' + esc(p.identitas_nim_nip || '') + (p.email ? ' · ' + esc(p.email) : '') + '</div></td><td>' + esc(p.peran_peserta) + '</td><td class="small font-monospace">' + esc(p.nomor_sertifikat || '-') + '</td><td class="small font-monospace">' + esc(p.token_validasi || '-') + '</td><td>' + win.statusBadge(st) + '</td><td>' + acts + '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">Belum ada peserta. Tambahkan satuan atau impor massal di atas.</td></tr>';
  }

  win.toggleParticipantAddPanel = function (mode) {
    document.getElementById('panelAddSingle').classList.toggle('d-none', mode !== 'single');
    document.getElementById('panelAddBulk').classList.toggle('d-none', mode !== 'bulk');
  };

  win.saveSingleParticipantUI = function () {
    if (!ModState.activeEvent) return;
    var ekstra = {};
    document.querySelectorAll('.custom-cert-field').forEach(function (inp) {
      ekstra[inp.getAttribute('data-key')] = inp.value.trim();
    });
    var item = {
      nama_peserta: document.getElementById('spNama').value.trim(),
      identitas_nim_nip: document.getElementById('spNim').value.trim(),
      peran_peserta: document.getElementById('spPeran').value.trim() || 'Peserta',
      email: document.getElementById('spEmail').value.trim(),
      data_ekstra_json: ekstra
    };
    M('cert.saveParticipants', { kegiatan_id: ModState.activeEvent.id, participants: [item] }).then(function (res) {
      toast(res.message);
      document.getElementById('spNama').value = '';
      document.getElementById('spNim').value = '';
      document.getElementById('spEmail').value = '';
      refreshCertParticipants(ModState.activeEvent.id, true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.saveBulkParticipantsUI = function () {
    if (!ModState.activeEvent) return;
    var lines = document.getElementById('bulkParticipantsText').value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) { toast('Daftar peserta kosong.', 'warning'); return; }
    var list = lines.map(function (l) {
      var parts = l.split(/[,;\t]/).map(function (x) { return x.trim(); });
      return { nama_peserta: parts[0] || '', identitas_nim_nip: parts[1] || '', peran_peserta: parts[2] || 'Peserta', email: parts[3] || '' };
    }).filter(function (x) { return x.nama_peserta; });
    M('cert.saveParticipants', { kegiatan_id: ModState.activeEvent.id, participants: list }).then(function (res) {
      toast(res.message);
      document.getElementById('bulkParticipantsText').value = '';
      win.toggleParticipantAddPanel('none');
      refreshCertParticipants(ModState.activeEvent.id, true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.deleteParticipantUI = function (pid) {
    M('cert.deleteParticipant', { id: pid }).then(function () {
      toast('Peserta dihapus.');
      refreshCertParticipants(ModState.activeEvent.id, true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.generateOneCertUI = function (pid, isRegen) {
    if (!ModState.activeEvent) return;
    toast('Menerbitkan PDF & QR E-Sertifikat...', 'info');
    M('cert.generateBatch', { kegiatan_id: ModState.activeEvent.id, participantIds: [pid], regenerate: !!isRegen, batchSize: 1 })
      .then(function (res) {
        if (res.processed > 0) toast('E-Sertifikat berhasil diterbitkan!');
        else Swal.fire('Gagal Terbit', (res.results && res.results[0] && res.results[0].error) || 'Periksa template/izin Drive.', 'error');
        refreshCertParticipants(ModState.activeEvent.id, true);
        win.loadCertEvents(true);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.startMicroBatchGenerate = function () {
    if (!ModState.activeEvent || ModState.batchRunning) return;
    var totalPending = ModState.activeParticipants.filter(function (p) { return String(p.status_terbit || 'Pending').toUpperCase() === 'PENDING'; }).length;
    if (totalPending === 0) { toast('Seluruh peserta sudah memiliki E-Sertifikat.', 'info'); return; }

    ModState.batchRunning = true;
    ModState.batchPaused = false;
    var doneSoFar = 0;
    var box = document.getElementById('batchGenProgressBox');
    var bar = document.getElementById('batchGenBar');
    var txt = document.getElementById('batchGenStatusText');
    box.classList.remove('d-none');

    function runNextSlice() {
      if (ModState.batchPaused) {
        ModState.batchRunning = false;
        txt.textContent = 'Dijeda (' + doneSoFar + '/' + totalPending + ' selesai). Klik Generate untuk melanjutkan.';
        return;
      }
      txt.textContent = 'Memproses micro-batch PDF & QR (' + doneSoFar + ' / ' + totalPending + ' selesai)...';
      M('cert.generateBatch', { kegiatan_id: ModState.activeEvent.id, batchSize: 3 }).then(function (res) {
        doneSoFar += (res.processed || 0) + (res.failed || 0);
        var pct = Math.min(100, Math.round((doneSoFar / Math.max(1, totalPending)) * 100));
        bar.style.width = pct + '%';
        refreshCertParticipants(ModState.activeEvent.id, true);
        if (res.remaining > 0 && (res.processed > 0 || res.failed > 0)) {
          setTimeout(runNextSlice, 400);
        } else {
          ModState.batchRunning = false;
          bar.style.width = '100%';
          txt.textContent = 'Selesai! ' + doneSoFar + ' sertifikat diproses.';
          toast('Generate batch E-Sertifikat selesai!');
          win.loadCertEvents(true);
        }
      }).catch(function (err) {
        ModState.batchRunning = false;
        txt.textContent = 'Terhenti: ' + err.message;
        Swal.fire('Batch Terhenti', err.message, 'error');
      });
    }
    runNextSlice();
  };

  win.pauseMicroBatchGenerate = function () { ModState.batchPaused = true; };

  win.revokeCertUI = function (pid) {
    Swal.fire({
      title: 'Cabut (Revoke) E-Sertifikat?',
      input: 'text',
      inputLabel: 'Alasan pencabutan (ditampilkan di halaman verifikasi publik)',
      inputValue: 'Dicabut oleh Kepala Laboratorium',
      showCancelButton: true,
      confirmButtonText: 'Ya, Cabut'
    }).then(function (r) {
      if (!r.isConfirmed) return;
      M('cert.revoke', { id: pid, alasan: r.value }).then(function (res) {
        toast(res.message, 'warning');
        refreshCertParticipants(ModState.activeEvent.id, true);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    });
  };

  // === E-SERTIFIKAT SAYA (DOSEN & MAHASISWA) ===
  win.loadMyCertificates = function (force) {
    Q('cert.mine', {}, { paksa: !!force }).then(function (rows) {
      var grid = document.getElementById('gridMyCertificates');
      if (!grid) return;
      grid.innerHTML = (rows && rows.length) ? rows.map(function (c) {
        var vUrl = c.verify_url || buildLocalVerifyUrl(c.token_validasi);
        return '<div class="col-md-6 col-lg-4"><div class="cert-vault-card">' +
          '<div class="cert-ribbon-banner"><div class="d-flex justify-content-between align-items-center mb-1"><span class="badge bg-white text-primary rounded-pill">' + esc(c.peran_peserta) + '</span><small class="opacity-75">' + esc(c.tanggal_indo) + '</small></div><h6 class="fw-bold mb-1">' + esc(c.nama_kegiatan) + '</h6><div class="small opacity-75">' + esc(c.tema_kegiatan) + '</div></div>' +
          '<div class="small text-muted mb-2">No: <code class="text-primary">' + esc(c.nomor_sertifikat) + '</code><br>Token: <code>' + esc(c.token_validasi) + '</code></div>' +
          '<div class="mt-auto d-flex gap-2">' +
            (c.pdf_url ? '<a class="btn btn-uin btn-sm flex-grow-1" href="' + esc(c.pdf_url) + '" target="_blank" rel="noopener"><i class="fas fa-file-pdf me-1"></i>Unduh PDF</a>' : '') +
            '<button class="btn btn-outline-primary btn-sm" onclick="openVerifyLanding(\'' + esc(c.token_validasi) + '\')"><i class="fas fa-qrcode"></i></button>' +
            '<button class="btn btn-outline-secondary btn-sm" onclick="copyTextClip(\'' + esc(vUrl) + '\')"><i class="fas fa-link"></i></button>' +
          '</div></div></div>';
      }).join('') : '<div class="col-12"><div class="card p-5 text-center text-muted"><i class="fas fa-award fa-3x text-primary opacity-25 mb-3"></i><h6>Belum Ada E-Sertifikat</h6><p class="small mb-0">E-Sertifikat kegiatan yang diikuti akan otomatis muncul di sini setelah diterbitkan oleh Kepala Laboratorium.</p></div></div>';
    });
  };

  // =========================================================================
  // 2. LANDING PAGE VERIFIKASI PUBLIK (1 Tautan Resmi QR / Token)
  // =========================================================================

  function buildLocalVerifyUrl(token) {
    var base = window.location.origin + window.location.pathname;
    return base + '#verifikasi=' + encodeURIComponent(token || '');
  }

  win.copyVerifyPortalLink = function () {
    var base = ((win.SilabState && win.SilabState.settings && win.SilabState.settings.app_url) || (window.location.origin + window.location.pathname)).replace(/\/+$/, '');
    copyTextClip(base + '/#verifikasi');
  };

  win.openVerifyLanding = function (prefillToken, navOpts) {
    navOpts = navOpts || {};
    document.getElementById('loginPage').classList.add('d-none');
    document.getElementById('mainApp').classList.add('d-none');
    document.getElementById('verifyLandingPage').classList.remove('d-none');
    if (win.scrollToTopAll) win.scrollToTopAll();

    // Catat ke riwayat browser agar tombol Back mengembalikan ke menu sebelumnya
    if (!navOpts.fromHistory) {
      var hashStr = prefillToken ? ('#verifikasi=' + encodeURIComponent(prefillToken)) : '#verifikasi';
      try {
        if (window.location.hash !== hashStr) {
          history.pushState({ silabView: 'verify', token: prefillToken || '' }, '', hashStr);
        }
      } catch (e) {}
    }

    var inp = document.getElementById('verifyTokenInput');
    if (inp) inp.value = prefillToken || '';
    if (prefillToken) {
      win.runPublicVerify(prefillToken, 'verifyLandingResult');
    } else {
      document.getElementById('verifyLandingResult').innerHTML = '';
    }
  };

  win.closeVerifyLanding = function () {
    // Tetap aman di dalam iframe tanpa reload URL!
    document.getElementById('verifyLandingPage').classList.add('d-none');
    if (win.scrollToTopAll) win.scrollToTopAll();
    if (win.SilabState && win.SilabState.token) {
      document.getElementById('mainApp').classList.remove('d-none');
      var curPg = win.SilabState.currentPage || 'dashboard';
      try { history.pushState({ silabPage: curPg }, '', '#page=' + curPg); } catch (e) {}
    } else {
      try { history.replaceState({ silabView: 'login' }, '', window.location.pathname); } catch (e) {}
      win.showLoginPortal();
    }
  };

  win.runPublicVerify = function (rawCode, targetElId) {
    var code = String(rawCode || '').trim();
    var target = document.getElementById(targetElId);
    if (!code || !target) return;

    var isBukti = /^BP-/i.test(code);
    // Item #3: Validasi E-Sertifikat wajib memakai Kode Token unik, bukan Nomor Sertifikat
    if (!isBukti && code.indexOf('/') !== -1) {
      target.innerHTML = '<div class="verify-status-banner notfound"><i class="fas fa-circle-info fa-2x"></i><div><b>Gunakan Kode Token Sertifikat (Bukan Nomor Sertifikat)</b><div class="small">Pengecekan keabsahan E-Sertifikat dilakukan berdasarkan <b>Kode Token unik</b> (contoh: <code>SLB-2026-XXXXXXXX</code> atau <code>SLB-ARSIP-...</code>) atau dengan memindai QR Code pada sertifikat.</div></div></div>';
      return;
    }

    target.innerHTML = '<div class="silab-skeleton" style="height:120px;"></div>';

    var action = isBukti ? 'bukti.verify' : 'cert.verify';
    var payload = isBukti ? { kode: code } : { token: code };

    Q(action, payload, { paksa: true }).then(function (res) {
      if (isBukti) {
        if (!res || res.status === 'TIDAK_DITEMUKAN') {
          target.innerHTML = '<div class="verify-status-banner notfound"><i class="fas fa-circle-question fa-2x"></i><div><b>Bukti Peminjaman Tidak Ditemukan</b><div class="small">' + esc((res && res.message) || 'Periksa kembali kode bukti.') + '</div></div></div>';
          return;
        }
        var clsB = res.valid ? 'valid' : 'revoked';
        target.innerHTML = '<div class="verify-status-banner ' + clsB + ' mb-3"><i class="fas ' + (res.valid ? 'fa-circle-check' : 'fa-triangle-exclamation') + ' fa-2x"></i><div><b>' + (res.valid ? 'BUKTI PEMINJAMAN RESMI TERVERIFIKASI' : 'TANDA TANGAN QR TIDAK VALID') + '</b><div class="small">' + esc(res.message) + '</div></div></div>' +
          '<div class="card p-3 bg-body-tertiary"><div class="row g-2 small">' +
          '<div class="col-6"><span class="text-muted">Kode Bukti</span><div class="fw-bold font-monospace">' + esc(res.kode_bukti) + '</div></div>' +
          '<div class="col-6"><span class="text-muted">Status</span><div>' + win.statusBadge(res.status) + '</div></div>' +
          (res.nomor_surat ? '<div class="col-12"><span class="text-muted">Nomor Surat / Resi</span><div class="fw-bold font-monospace">' + esc(res.nomor_surat) + '</div></div>' : '') +
          '<div class="col-6"><span class="text-muted">Jenis</span><div class="fw-semibold">' + esc(res.jenis) + '</div></div>' +
          '<div class="col-6"><span class="text-muted">Peminjam</span><div class="fw-semibold">' + esc(res.peminjam) + '</div></div>' +
          '<div class="col-12"><span class="text-muted">Item / Ruang &amp; Jadwal</span><div class="fw-bold">' + esc(res.item) + ' (' + esc(res.jadwal) + ')</div></div></div></div>';
        return;
      }

      if (res.status === 'VALID') {
        var qrSvg = win.StrukEngine ? win.StrukEngine.makeQrSvg(buildLocalVerifyUrl(res.token)) : '';
        target.innerHTML =
          '<div class="verify-status-banner valid mb-3"><i class="fas fa-circle-check fa-2x"></i><div><b>E-SERTIFIKAT TERVERIFIKASI RESMI</b><div class="small">Tercatat sah pada database Laboratorium Prodi IPII UIN Antasari · Integritas Token &amp; HMAC Valid.</div></div></div>' +
          '<div class="card p-3 bg-body-tertiary">' +
            '<div class="row g-3 align-items-center">' +
              '<div class="col-md-8">' +
                '<div class="small text-muted">Nama Peserta</div><h5 class="fw-bold mb-2">' + esc(res.nama_peserta) + ' <span class="badge rounded-pill pill-inuse ms-1">' + esc(res.peran_peserta) + '</span></h5>' +
                '<div class="small text-muted">Nama Kegiatan</div><div class="fw-semibold mb-2">' + esc(res.nama_kegiatan) + '</div>' +
                '<div class="small text-muted">Tema Kegiatan</div><div class="small mb-2">' + esc(res.tema_kegiatan) + '</div>' +
                '<div class="row g-2 small"><div class="col-6"><span class="text-muted">Tanggal:</span><br><b>' + esc(res.tanggal) + '</b></div><div class="col-6"><span class="text-muted">Nomor Sertifikat:</span><br><code>' + esc(res.nomor_sertifikat) + '</code></div></div>' +
              '</div>' +
              '<div class="col-md-4 text-center"><div class="struk-qr">' + qrSvg + '</div><div class="small font-monospace fw-bold text-primary mt-1">' + esc(res.token) + '</div></div>' +
            '</div>' +
            (res.izin_unduh_publik && res.pdf_url ? '<div class="mt-3 pt-3 border-top d-flex gap-2 flex-wrap"><a href="' + esc(res.pdf_url) + '" target="_blank" rel="noopener" class="btn btn-uin flex-grow-1"><i class="fas fa-file-pdf me-2"></i>Lihat / Unduh E-Sertifikat (PDF)</a></div>' : '') +
          '</div>';
      } else if (res.status === 'DICABUT') {
        target.innerHTML = '<div class="verify-status-banner revoked"><i class="fas fa-ban fa-2x"></i><div><b>E-SERTIFIKAT TELAH DICABUT</b><div class="small">Token: <code>' + esc(res.token) + '</code> · Nomor: <code>' + esc(res.nomor_sertifikat) + '</code> · Peserta: <b>' + esc(res.nama_peserta) + '</b><br>Catatan: ' + esc(res.catatan_cabut) + '</div></div></div>';
      } else {
        target.innerHTML = '<div class="verify-status-banner notfound"><i class="fas fa-triangle-exclamation fa-2x"></i><div><b>TOKEN TIDAK DITEMUKAN</b><div class="small">' + esc(res.message || 'Pastikan Kode Token unik sesuai dengan yang tertera pada E-Sertifikat resmi SILabIPII.') + '</div></div></div>';
      }
    }).catch(function (err) {
      target.innerHTML = '<div class="alert alert-danger small">' + esc(err.message) + '</div>';
    });
  };

  // =========================================================================
  // 3. GRAFIK ANALITIK (CHART.JS) & EKSPOR PERIODIK EXCEL / CSV / PDF
  // =========================================================================

  win.toggleCustomDate = function () {
    var isCust = (document.getElementById('filterType') || {}).value === 'custom';
    document.querySelectorAll('.custom-date-group').forEach(function (el) { el.classList.toggle('d-none', !isCust); });
  };

  win.loadAnalyticsReport = function (force) {
    var period = (document.getElementById('filterType') || {}).value || 'bulan';
    var sDate = (document.getElementById('filterStartDate') || {}).value || '';
    var eDate = (document.getElementById('filterEndDate') || {}).value || '';

    Q('analytics.report', { period: period, startDate: sDate, endDate: eDate }, { paksa: !!force }).then(function (data) {
      if (!data) return;
      ModState.analyticsData = data;
      var rl = document.getElementById('reportRangeLabel');
      if (rl && data.range) rl.textContent = 'Periode: ' + data.range.start + ' s/d ' + data.range.end;
      renderAnalyticsCharts(data);
      win.renderReportPreviewTable();
    }).catch(function (err) { toast(err.message, 'error'); });
  };

  function renderAnalyticsCharts(data) {
    if (!win.Chart) return;
    // Chart 1: Tren Penggunaan Lab & Sertifikat
    var ctx1 = document.getElementById('chartUsageTrend');
    if (ctx1) {
      if (ModState.chartTrend) ModState.chartTrend.destroy();
      var ts = data.trendSeries || [];
      ModState.chartTrend = new win.Chart(ctx1, {
        type: 'line',
        data: {
          labels: ts.map(function (x) { return x.label; }),
          datasets: [
            { label: 'Pinjam Lab', data: ts.map(function (x) { return x.lab; }), borderColor: '#6c5ce7', backgroundColor: 'rgba(108,92,231,0.14)', fill: true, tension: 0.35 },
            { label: 'Pinjam Alat & Koleksi', data: ts.map(function (x) { return x.alat + x.koleksi; }), borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.08)', fill: false, tension: 0.35 },
            { label: 'E-Sertifikat Terbit', data: ts.map(function (x) { return x.sertifikat; }), borderColor: '#ec4899', backgroundColor: 'rgba(236,72,153,0.08)', fill: false, tension: 0.35 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
      });
    }
    // Chart 2: E-Sertifikat Terbit per Kegiatan
    var ctx2 = document.getElementById('chartCertByEvent');
    if (ctx2) {
      if (ModState.chartCert) ModState.chartCert.destroy();
      var ce = (data.certByEvent || []).slice(0, 8);
      ModState.chartCert = new win.Chart(ctx2, {
        type: 'bar',
        data: {
          labels: ce.map(function (x) { return String(x.nama || '').slice(0, 22); }),
          datasets: [{ label: 'Sertifikat Terbit', data: ce.map(function (x) { return x.terbit; }), backgroundColor: '#6c5ce7', borderRadius: 8 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
      });
    }
  }

  function getFilteredReportRows() {
    if (!ModState.analyticsData || !ModState.analyticsData.tables) return { cols: [], rows: [] };
    var ds = (document.getElementById('reportDatasetSelect') || {}).value || 'PeminjamanLab';
    var q = String((document.getElementById('reportSearchInput') || {}).value || '').toLowerCase();
    var raw = ModState.analyticsData.tables[ds] || [];
    var filtered = raw.filter(function (r) {
      return !q || JSON.stringify(r).toLowerCase().indexOf(q) !== -1;
    });
    var colMap = {
      PeminjamanLab: ['tanggal', 'jam_mulai', 'jam_selesai', 'lab_id', 'mata_kuliah', 'nama_peminjam', 'status'],
      PeminjamanAlat: ['tanggal_pinjam', 'tanggal_kembali', 'barang_id', 'jumlah', 'nama_peminjam', 'status'],
      PeminjamanKoleksi: ['tanggal_pinjam', 'tanggal_kembali', 'koleksi_id', 'jumlah', 'nama_peminjam', 'status'],
      Inventaris: ['kode_barang', 'nama_barang', 'kategori', 'jumlah_total', 'dipinjam', 'stok_tersedia', 'satuan', 'kondisi', 'lokasi_simpan'],
      InventarisKoleksi: ['kode_koleksi', 'judul', 'kategori', 'pengarang', 'tahun', 'jumlah_total', 'dipinjam', 'stok_tersedia', 'kondisi', 'lokasi_simpan'],
      PresensiLab: ['tanggal', 'waktu', 'username', 'nama', 'role', 'nama_lab', 'tipe', 'jarak_m', 'catatan'],
      PesertaSertifikat: ['nama_peserta', 'peran_peserta', 'nomor_sertifikat', 'token_validasi', 'status_terbit', 'published_at'],
      KegiatanLab: ['tanggal', 'mata_kuliah', 'dosen_asisten', 'topik_praktikum']
    };
    return { ds: ds, cols: colMap[ds] || [], rows: filtered };
  }

  function renderReportSummaryBox(d) {
    var box = document.getElementById('reportSummaryStrip');
    if (!box) return;
    var rows = d.rows || [];
    if (d.ds === 'Inventaris' || d.ds === 'InventarisKoleksi') {
      var isKol = d.ds === 'InventarisKoleksi';
      var totItem = rows.length;
      var totUnit = rows.reduce(function (s, r) { return s + (parseInt(r.jumlah_total != null ? r.jumlah_total : (r.jumlah || 0), 10) || 0); }, 0);
      var totPinj = rows.reduce(function (s, r) { return s + (parseInt(r.dipinjam || 0, 10) || 0); }, 0);
      var totTers = rows.reduce(function (s, r) { return s + (parseInt(r.stok_tersedia != null ? r.stok_tersedia : (r.jumlah || 0), 10) || 0); }, 0);
      var totBaik = rows.filter(function (r) { return String(r.kondisi || 'Baik').toLowerCase() === 'baik'; }).length;
      box.classList.remove('d-none');
      box.innerHTML =
        '<div class="row g-2">' +
          '<div class="col-6 col-md-3"><div class="p-2 px-3 rounded-3 bg-primary-subtle"><div class="small text-muted">' + (isKol ? 'Total Judul Koleksi' : 'Total Jenis Alat') + '</div><div class="fs-5 fw-bold text-primary">' + totItem + '</div></div></div>' +
          '<div class="col-6 col-md-3"><div class="p-2 px-3 rounded-3 bg-info-subtle"><div class="small text-muted">' + (isKol ? 'Total Eksemplar' : 'Total Unit Dimiliki') + '</div><div class="fs-5 fw-bold text-info-emphasis">' + totUnit + '</div></div></div>' +
          '<div class="col-6 col-md-3"><div class="p-2 px-3 rounded-3 bg-success-subtle"><div class="small text-muted">Stok Tersedia</div><div class="fs-5 fw-bold text-success">' + totTers + ' <small class="fw-normal text-muted">(Dipinjam: ' + totPinj + ')</small></div></div></div>' +
          '<div class="col-6 col-md-3"><div class="p-2 px-3 rounded-3 bg-warning-subtle"><div class="small text-muted">Kondisi Baik</div><div class="fs-5 fw-bold text-warning-emphasis">' + totBaik + ' / ' + totItem + '</div></div></div>' +
        '</div>';
    } else if (d.ds === 'PresensiLab') {
      var datang = rows.filter(function (r) { return String(r.tipe || '').toLowerCase() !== 'pulang'; }).length;
      var pulang = rows.filter(function (r) { return String(r.tipe || '').toLowerCase() === 'pulang'; }).length;
      var perLab = {};
      rows.forEach(function (r) {
        var ln = String(r.nama_lab || 'Laboratorium').trim();
        var vk = String(r.tanggal || '').slice(0, 10) + '|' + String(r.username || '').toLowerCase();
        if (!perLab[ln]) perLab[ln] = {};
        perLab[ln][vk] = 1;
      });
      var labBadges = Object.keys(perLab).map(function (ln) {
        return '<span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-2">' + esc(ln) + ': <b>' + Object.keys(perLab[ln]).length + ' kunjungan</b></span>';
      }).join(' ');
      box.classList.remove('d-none');
      box.innerHTML =
        '<div class="d-flex flex-wrap align-items-center gap-2 p-2 px-3 rounded-3 bg-light border">' +
          '<span class="badge bg-success-subtle text-success rounded-pill px-3 py-2">Datang: <b>' + datang + '</b></span>' +
          '<span class="badge bg-info-subtle text-info-emphasis rounded-pill px-3 py-2">Pulang: <b>' + pulang + '</b></span>' +
          (labBadges || '<span class="small text-muted">Belum ada catatan kunjungan pada periode ini.</span>') +
        '</div>';
    } else {
      box.classList.add('d-none');
      box.innerHTML = '';
    }
  }

  win.renderReportPreviewTable = function (resetPage) {
    var d = getFilteredReportRows();
    var meta = REPORT_META[d.ds] || { labels: {} };
    document.getElementById('reportRowCount').textContent = d.rows.length;
    renderReportSummaryBox(d);
    document.getElementById('reportTableHead').innerHTML = '<tr>' + d.cols.map(function (c) { return '<th>' + esc((meta.labels && meta.labels[c]) || c.replace(/_/g, ' ').toUpperCase()) + '</th>'; }).join('') + '</tr>';
    var pg = win.SilabPager ? win.SilabPager.slice('mod_report', d.rows, {
      defaultSize: 10, containerId: 'pagerReport', unit: 'baris',
      resetPage: !!resetPage, renderFn: function () { win.renderReportPreviewTable(false); }
    }) : { items: d.rows };
    document.getElementById('reportTableBody').innerHTML = pg.items.length ? pg.items.map(function (r) {
      return '<tr>' + d.cols.map(function (c) {
        var val = r[c];
        if (val === 0) val = '0';
        return '<td class="small">' + esc(val != null && val !== '' ? val : '-') + '</td>';
      }).join('') + '</tr>';
    }).join('') : '<tr><td colspan="' + Math.max(1, d.cols.length) + '" class="text-center text-muted py-4">Tidak ada data pada periode filter ini.</td></tr>';
  };

  var REPORT_META = {
    PeminjamanLab: {
      judul: 'LAPORAN PENGGUNAAN & PEMINJAMAN RUANG LABORATORIUM',
      deskripsi: 'rekapitulasi penggunaan serta peminjaman ruang laboratorium',
      orient: 'landscape',
      labels: {
        nomor_surat: 'Nomor Surat',
        tanggal: 'Tanggal',
        jam_mulai: 'Mulai',
        jam_selesai: 'Selesai',
        lab_id: 'Ruang Lab',
        mata_kuliah: 'Mata Kuliah / Acara',
        nama_peminjam: 'Peminjam',
        status: 'Status'
      }
    },
    PeminjamanAlat: {
      judul: 'LAPORAN PEMINJAMAN ALAT INVENTARIS LABORATORIUM',
      deskripsi: 'rekapitulasi sirkulasi peminjaman dan pengembalian alat laboratorium',
      orient: 'portrait',
      labels: {
        nomor_surat: 'No. Resi',
        tanggal_pinjam: 'Tgl Pinjam',
        tanggal_kembali: 'Tenggat',
        barang_id: 'Nama Alat',
        jumlah: 'Jml',
        nama_peminjam: 'Peminjam',
        status: 'Status'
      }
    },
    PeminjamanKoleksi: {
      judul: 'LAPORAN PEMINJAMAN BAHAN KOLEKSI LABORATORIUM',
      deskripsi: 'rekapitulasi sirkulasi peminjaman dan pengembalian koleksi pustaka laboratorium',
      orient: 'portrait',
      labels: {
        nomor_surat: 'No. Resi',
        tanggal_pinjam: 'Tgl Pinjam',
        tanggal_kembali: 'Tenggat',
        koleksi_id: 'Judul Koleksi',
        jumlah: 'Jml',
        nama_peminjam: 'Peminjam',
        status: 'Status'
      }
    },
    PesertaSertifikat: {
      judul: 'LAPORAN PENERBITAN E-SERTIFIKAT KEGIATAN LABORATORIUM',
      deskripsi: 'daftar penerbitan serta pengarsipan e-sertifikat resmi terverifikasi',
      orient: 'landscape',
      labels: {
        nama_peserta: 'Nama Peserta',
        peran_peserta: 'Peran',
        nomor_sertifikat: 'Nomor Sertifikat',
        token_validasi: 'Kode Token QR',
        status_terbit: 'Status',
        published_at: 'Waktu Terbit'
      }
    },
    KegiatanLab: {
      judul: 'LAPORAN KEGIATAN PRAKTIKUM LABORATORIUM',
      deskripsi: 'dokumentasi penyelenggaraan kegiatan praktikum mahasiswa',
      orient: 'portrait',
      labels: {
        tanggal: 'Tanggal',
        mata_kuliah: 'Mata Kuliah',
        dosen_asisten: 'Dosen / Asisten',
        topik_praktikum: 'Topik Praktikum'
      }
    },
    Inventaris: {
      judul: 'LAPORAN REKAPITULASI TOTAL INVENTARIS ALAT LABORATORIUM',
      deskripsi: 'rekapitulasi keseluruhan aset dan stok alat laboratorium yang dimiliki',
      orient: 'landscape',
      labels: {
        kode_barang: 'Kode Alat',
        nama_barang: 'Nama Alat',
        kategori: 'Kategori',
        jumlah_total: 'Total Unit',
        dipinjam: 'Dipinjam',
        stok_tersedia: 'Tersedia',
        satuan: 'Satuan',
        kondisi: 'Kondisi',
        lokasi_simpan: 'Lokasi Simpan'
      }
    },
    InventarisKoleksi: {
      judul: 'LAPORAN REKAPITULASI TOTAL INVENTARIS KOLEKSI LABORATORIUM',
      deskripsi: 'rekapitulasi keseluruhan bahan pustaka dan koleksi laboratorium yang dimiliki',
      orient: 'landscape',
      labels: {
        kode_koleksi: 'Kode Koleksi',
        judul: 'Judul Koleksi',
        kategori: 'Kategori',
        pengarang: 'Pengarang',
        tahun: 'Tahun',
        jumlah_total: 'Total Eks.',
        dipinjam: 'Dipinjam',
        stok_tersedia: 'Tersedia',
        kondisi: 'Kondisi',
        lokasi_simpan: 'Lokasi / Rak'
      }
    },
    PresensiLab: {
      judul: 'LAPORAN PRESENSI & KUNJUNGAN MAHASISWA LABORATORIUM',
      deskripsi: 'rekapitulasi kehadiran dan kunjungan mahasiswa pada ruang laboratorium terverifikasi GPS dan kamera',
      orient: 'landscape',
      labels: {
        tanggal: 'Tanggal',
        waktu: 'Waktu',
        username: 'NIM / Username',
        nama: 'Nama Pengunjung',
        role: 'Peran',
        nama_lab: 'Laboratorium',
        tipe: 'Tipe',
        jarak_m: 'Jarak (m)',
        catatan: 'Catatan'
      }
    }
  };

  function formatTglIndoClient(dObj) {
    var bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var d = dObj || new Date();
    return d.getDate() + ' ' + bln[d.getMonth()] + ' ' + d.getFullYear();
  }

  function hexToRgbTuple(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '').trim());
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [51, 65, 85];
  }

  win.previewKopLaporan = function () {
    var box = document.getElementById('kopPreviewRender');
    if (!box) return;
    var s = (win.SilabState && win.SilabState.settings) || {};
    var getV = function (id, fb) { var el = document.getElementById(id); return (el && el.value.trim()) || fb || ''; };
    var logo = getV('kopLogoUrl', s.kop_logo_url || '');
    var b1 = getV('kopBaris1', s.kop_baris1 || 'KEMENTERIAN AGAMA REPUBLIK INDONESIA');
    var b2 = getV('kopBaris2', s.kop_baris2 || 'UNIVERSITAS ISLAM NEGERI ANTASARI BANJARMASIN');
    var b3 = getV('kopBaris3', s.kop_baris3 || 'LABORATORIUM PRODI ILMU PERPUSTAKAAN DAN INFORMASI ISLAM');
    var alm = getV('kopAlamat', s.kop_alamat || 'Jl. A. Yani Km. 4,5 Banjarmasin 70235 · Email: lab.ipii@uin-antasari.ac.id');

    box.innerHTML =
      '<div class="d-flex align-items-center gap-3">' +
        (logo ? '<img src="' + esc(logo) + '" style="width:62px;height:62px;object-fit:contain;flex-shrink:0;" alt="Logo Kop" />' : '<div style="width:56px;height:56px;border-radius:10px;border:1px dashed #94a3b8;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:0.7rem;flex-shrink:0;">LOGO</div>') +
        '<div class="text-center flex-grow-1" style="line-height:1.3;">' +
          '<div style="font-size:0.76rem;font-weight:700;letter-spacing:0.03em;">' + esc(b1) + '</div>' +
          '<div style="font-size:0.9rem;font-weight:800;">' + esc(b2) + '</div>' +
          '<div style="font-size:0.82rem;font-weight:800;color:#1e293b;">' + esc(b3) + '</div>' +
          '<div style="font-size:0.7rem;color:#475569;margin-top:3px;">' + esc(alm) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="kop-preview-line"></div>';
  };

  function loadNormalizedLogoForPdf(dataUrl) {
    return new Promise(function (resolve) {
      if (!dataUrl || dataUrl.indexOf('data:image/') !== 0) { resolve(null); return; }
      var img = new Image();
      img.onload = function () {
        var nw = img.naturalWidth || img.width || 1;
        var nh = img.naturalHeight || img.height || 1;
        // Normalisasi ke PNG proporsional (mencegah distorsi / format WEBP ditolak jsPDF)
        try {
          var canvas = document.createElement('canvas');
          canvas.width = nw;
          canvas.height = nh;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, nw, nh);
          resolve({ dataUrl: canvas.toDataURL('image/png'), fmt: 'PNG', w: nw, h: nh });
        } catch (e) {
          var fmt = dataUrl.indexOf('image/jpeg') !== -1 ? 'JPEG' : 'PNG';
          resolve({ dataUrl: dataUrl, fmt: fmt, w: nw, h: nh });
        }
      };
      img.onerror = function () { resolve(null); };
      img.src = dataUrl;
    });
  }

  function generateFormalKopPdf(opts) {
    if (!(win.jspdf && win.jspdf.jsPDF)) {
      toast('Library jsPDF belum siap.', 'warning');
      return;
    }
    var s = (win.SilabState && win.SilabState.settings) || {};
    var kopLogoUrl = s.kop_logo_url || '';
    var logoPromise = kopLogoUrl
      ? Q('web.imageDataUrl', { urlOrId: kopLogoUrl })
          .then(function (r) { return loadNormalizedLogoForPdf((r && r.dataUrl) || ''); })
          .catch(function () { return null; })
      : Promise.resolve(null);

    toast('Menyusun dokumen laporan PDF resmi ber-Kop Surat...', 'info');
    logoPromise.then(function (logoInfo) {
      var doc = new win.jspdf.jsPDF({ orientation: opts.orient || 'landscape', unit: 'mm', format: 'a4' });
      var pageW = doc.internal.pageSize.getWidth();
      var pageH = doc.internal.pageSize.getHeight();
      var mX = 16;

      var kop1 = s.kop_baris1 || 'KEMENTERIAN AGAMA REPUBLIK INDONESIA';
      var kop2 = s.kop_baris2 || 'UNIVERSITAS ISLAM NEGERI ANTASARI BANJARMASIN';
      var kop3 = s.kop_baris3 || 'LABORATORIUM PRODI ILMU PERPUSTAKAAN DAN INFORMASI ISLAM';
      var kopAlm = s.kop_alamat || 'Jl. A. Yani Km. 4,5 Banjarmasin 70235 · Email: lab.ipii@uin-antasari.ac.id';

      // 1. KOP SURAT RESMI (Logo proporsional contain — anti ketarik/stretch!)
      var hasLogo = false;
      var maxBoxW = 24;
      var maxBoxH = 20;
      if (logoInfo && logoInfo.dataUrl) {
        try {
          var scale = Math.min(maxBoxW / Math.max(1, logoInfo.w), maxBoxH / Math.max(1, logoInfo.h));
          var drawW = logoInfo.w * scale;
          var drawH = logoInfo.h * scale;
          var drawX = mX + (maxBoxW - drawW) / 2;
          var drawY = 11 + (maxBoxH - drawH) / 2;
          doc.addImage(logoInfo.dataUrl, logoInfo.fmt || 'PNG', drawX, drawY, drawW, drawH);
          hasLogo = true;
        } catch (e) {}
      }
      var logoSlotW = hasLogo ? (maxBoxW + 4) : 0;
      var centerX = hasLogo ? (mX + logoSlotW + (pageW - mX * 2 - logoSlotW) / 2) : (pageW / 2);
      var maxHeaderW = hasLogo ? (pageW - mX * 2 - logoSlotW - 2) : (pageW - mX * 2);

      doc.setTextColor(15, 23, 42);
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text(kop1, centerX, 15.5, { align: 'center', maxWidth: maxHeaderW });
      doc.setFontSize(12.5);
      doc.text(kop2, centerX, 21, { align: 'center', maxWidth: maxHeaderW });
      doc.setFontSize(11.5);
      doc.text(kop3, centerX, 26.2, { align: 'center', maxWidth: maxHeaderW });
      doc.setFont('times', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(kopAlm, centerX, 30.8, { align: 'center', maxWidth: maxHeaderW });

      // Garis ganda Kop Surat (tebal + tipis)
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.9);
      doc.line(mX, 34, pageW - mX, 34);
      doc.setLineWidth(0.3);
      doc.line(mX, 35.3, pageW - mX, 35.3);

      // 2. JUDUL DOKUMEN & METADATA FORMAL
      doc.setTextColor(15, 23, 42);
      doc.setFont('times', 'bold');
      doc.setFontSize(12);
      doc.text(opts.judul || 'LAPORAN RESMI LABORATORIUM', pageW / 2, 43, { align: 'center' });
      var titleW = Math.min(pageW - mX * 2, doc.getTextWidth(opts.judul || 'LAPORAN RESMI LABORATORIUM'));
      doc.setLineWidth(0.35);
      doc.line((pageW - titleW) / 2, 44.3, (pageW + titleW) / 2, 44.3);

      doc.setFont('times', 'normal');
      doc.setFontSize(10);
      var curY = 51;
      (opts.metaLines || []).forEach(function (line) {
        var wrapped = doc.splitTextToSize(String(line), pageW - mX * 2);
        doc.text(wrapped, mX, curY);
        curY += wrapped.length * 4.8;
      });
      curY += 1.5;

      if (opts.intro) {
        var introLines = doc.splitTextToSize(opts.intro, pageW - mX * 2);
        doc.text(introLines, mX, curY);
        curY += introLines.length * 4.8 + 2;
      }

      // 3. TABEL DOKUMEN FORMAL
      var headColor = hexToRgbTuple(s.primary_color || '#334155');
      var tblCfg = {
        head: [opts.headers],
        body: opts.bodyRows,
        startY: curY,
        margin: { left: mX, right: mX, bottom: 20 },
        theme: 'grid',
        styles: {
          font: 'times',
          fontSize: 9,
          cellPadding: { top: 2.6, right: 3, bottom: 2.6, left: 3 },
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          overflow: 'linebreak',
          valign: 'middle'
        },
        headStyles: {
          fillColor: headColor,
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          cellPadding: { top: 3.2, right: 3, bottom: 3.2, left: 3 }
        },
        footStyles: {
          fillColor: [226, 232, 240],
          textColor: [15, 23, 42],
          fontStyle: 'bold'
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: { 0: { halign: 'center', cellWidth: 10 } },
        didDrawPage: function () {
          doc.setFont('times', 'italic');
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text('Dokumen Resmi — Dicetak melalui ' + (s.judul || 'SILabIPII'), mX, pageH - 9);
        }
      };
      if (opts.footRows && opts.footRows.length) tblCfg.foot = opts.footRows;
      doc.autoTable(tblCfg);

      // 4. BLOK TANDA TANGAN PEJABAT (KANAN BAWAH)
      var finalY = (doc.lastAutoTable && doc.lastAutoTable.finalY) ? doc.lastAutoTable.finalY + 12 : curY + 20;
      if (finalY + 42 > pageH - 12) {
        doc.addPage();
        finalY = 24;
      }
      var sigX = pageW - mX - 72;
      doc.setFont('times', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text('Banjarmasin, ' + formatTglIndoClient(new Date()), sigX, finalY);
      doc.text(s.kop_ttd_jabatan || 'Kepala Laboratorium Prodi IPII', sigX, finalY + 5.5);

      doc.setFont('times', 'bold');
      var ttdNama = s.kop_ttd_nama || 'Kepala Laboratorium';
      doc.text(ttdNama, sigX, finalY + 27);
      var nmW = doc.getTextWidth(ttdNama);
      doc.setLineWidth(0.3);
      doc.line(sigX, finalY + 28, sigX + nmW, finalY + 28);

      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      doc.text(s.kop_ttd_nip || 'NIP. -', sigX, finalY + 33);

      // Penomoran halaman seluruh lembar
      var totalPages = doc.internal.getNumberOfPages();
      for (var p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('times', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Halaman ' + p + ' dari ' + totalPages, pageW - mX, pageH - 9, { align: 'right' });
      }

      doc.save((opts.fileBase || 'Laporan_SILabIPII') + '.pdf');
      toast('Laporan PDF resmi ber-Kop Surat berhasil diunduh!');
    });
  }

  win.exportAnalyticsData = function (format) {
    var d = getFilteredReportRows();
    if (!d.rows.length) { toast('Tidak ada data untuk diunduh pada periode ini.', 'warning'); return; }
    var period = (document.getElementById('filterType') || {}).value || 'bulan';
    var fileBase = 'SILabIPII_' + d.ds + '_' + period + '_' + new Date().toISOString().slice(0, 10);
    var meta = REPORT_META[d.ds] || { judul: 'LAPORAN ' + d.ds.toUpperCase(), deskripsi: 'rekapitulasi data laboratorium', orient: 'landscape', labels: {} };

    // Tambah kolom nomor_surat secara otomatis bila tersedia di peminjaman
    var cols = d.cols.slice();
    if (d.ds.indexOf('Peminjaman') === 0 && cols.indexOf('nomor_surat') === -1) {
      cols.unshift('nomor_surat');
    }
    var headers = ['No.'].concat(cols.map(function (c) { return meta.labels[c] || c.replace(/_/g, ' ').toUpperCase(); }));
    var bodyRows = d.rows.map(function (r, idx) {
      return [String(idx + 1)].concat(cols.map(function (c) {
        if (c === 'nomor_surat') return String(r.nomor_surat || r.kode_bukti || '-');
        if (r[c] === 0) return '0';
        return r[c] == null || r[c] === '' ? '-' : String(r[c]);
      }));
    });

    // Hitung baris total rekap untuk Inventaris Alat / Koleksi
    var footRows = [];
    var extraMetaLines = [];
    if (d.ds === 'Inventaris' || d.ds === 'InventarisKoleksi') {
      var totU = d.rows.reduce(function (s, r) { return s + (parseInt(r.jumlah_total != null ? r.jumlah_total : (r.jumlah || 0), 10) || 0); }, 0);
      var totP = d.rows.reduce(function (s, r) { return s + (parseInt(r.dipinjam || 0, 10) || 0); }, 0);
      var totT = d.rows.reduce(function (s, r) { return s + (parseInt(r.stok_tersedia != null ? r.stok_tersedia : (r.jumlah || 0), 10) || 0); }, 0);
      var totalRow = headers.map(function () { return ''; });
      totalRow[0] = '';
      totalRow[1] = 'TOTAL REKAP';
      totalRow[2] = d.rows.length + (d.ds === 'InventarisKoleksi' ? ' Judul' : ' Jenis');
      cols.forEach(function (c, ci) {
        if (c === 'jumlah_total') totalRow[ci + 1] = String(totU);
        if (c === 'dipinjam') totalRow[ci + 1] = String(totP);
        if (c === 'stok_tersedia') totalRow[ci + 1] = String(totT);
      });
      footRows.push(totalRow);
      extraMetaLines.push('Rekap Total         : ' + d.rows.length + (d.ds === 'InventarisKoleksi' ? ' judul koleksi' : ' jenis alat') + ' | Total Dimiliki: ' + totU + ' | Sedang Dipinjam: ' + totP + ' | Tersedia: ' + totT);
    } else if (d.ds === 'PresensiLab') {
      var perLabSum = {};
      d.rows.forEach(function (r) {
        var ln = String(r.nama_lab || 'Laboratorium').trim();
        var vk = String(r.tanggal || '').slice(0, 10) + '|' + String(r.username || '').toLowerCase();
        if (!perLabSum[ln]) perLabSum[ln] = {};
        perLabSum[ln][vk] = 1;
      });
      var labText = Object.keys(perLabSum).map(function (ln) { return ln + ' (' + Object.keys(perLabSum[ln]).length + ' kunjungan)'; }).join(', ');
      if (labText) extraMetaLines.push('Rekap per Lab       : ' + labText);
    }

    var matrix = [headers].concat(bodyRows).concat(footRows);

    if (format === 'xlsx' && win.XLSX) {
      var ws = win.XLSX.utils.aoa_to_sheet(matrix);
      var wb = win.XLSX.utils.book_new();
      win.XLSX.utils.book_append_sheet(wb, ws, d.ds.slice(0, 30));
      win.XLSX.writeFile(wb, fileBase + '.xlsx');
      toast('Laporan Excel (.xlsx) berhasil diunduh!');
    } else if (format === 'csv') {
      var csv = matrix.map(function (row) { return row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileBase + '.csv'; a.click();
      toast('Laporan CSV berhasil diunduh!');
    } else if (format === 'pdf') {
      var s = (win.SilabState && win.SilabState.settings) || {};
      var rangeText = (d.ds === 'Inventaris' || d.ds === 'InventarisKoleksi')
        ? ('Posisi Aset per ' + formatTglIndoClient(new Date()))
        : ((ModState.analyticsData && ModState.analyticsData.range)
            ? (ModState.analyticsData.range.start + ' s/d ' + ModState.analyticsData.range.end)
            : period);
      var metaLines = [
        'Periode Pelaporan  : ' + rangeText,
        'Tanggal Cetak       : ' + formatTglIndoClient(new Date()),
        'Jumlah Catatan      : ' + d.rows.length + ' entri resmi'
      ].concat(extraMetaLines);
      generateFormalKopPdf({
        judul: meta.judul,
        orient: meta.orient || 'landscape',
        metaLines: metaLines,
        intro: 'Berikut disampaikan dokumen ' + meta.deskripsi + ' pada ' + (s.judul || 'Laboratorium Prodi IPII UIN Antasari') + ' (' + rangeText + ') sebagaimana tercatat dalam sistem informasi laboratorium:',
        headers: headers,
        bodyRows: bodyRows,
        footRows: footRows,
        fileBase: fileBase
      });
    }
  };

  // =========================================================================
  // 4. BUKTI PENGAJUAN & PEMINJAMAN MODERN + PDF + STRUK THERMAL 58/80mm
  // =========================================================================

  function renderModernVoucherHtml(res) {
    var ds = res.dataStruk || {};
    var meta = res.meta || {};
    var item0 = (ds.ITEM && ds.ITEM[0]) || { NAMA: meta.item || '-', DETAIL: '-', QTY: '-' };
    var qrSvg = win.StrukEngine ? win.StrukEngine.makeQrSvg(res.url_verifikasi || '') : '';
    var st = String(ds.STATUS || 'Pending');
    var stBg = (st === 'Approved' || st === 'Dipinjam' || st === 'Kembali')
      ? 'background:rgba(16,185,129,0.22);color:#ecfdf5;border:1px solid rgba(255,255,255,0.4);'
      : (st === 'Rejected'
        ? 'background:rgba(239,68,68,0.25);color:#fef2f2;border:1px solid rgba(255,255,255,0.4);'
        : 'background:rgba(245,158,11,0.25);color:#fffbeb;border:1px solid rgba(255,255,255,0.4);');

    return '<div class="voucher-card">' +
      '<div class="voucher-header">' +
        '<div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">' +
          '<div>' +
            '<div class="voucher-org">' + esc(meta.institusi || ds.TOKO_NAMA || 'LABORATORIUM PRODI IPII UIN ANTASARI') + '</div>' +
            '<h5 class="fw-bold mb-1 mt-1"><i class="fas fa-ticket-alt me-2"></i>Bukti Resmi ' + esc(ds.JENIS || 'Peminjaman') + '</h5>' +
            '<div class="small font-monospace opacity-90">No. Surat/Resi: <b>' + esc(res.nomor_surat || ds.NOMOR_SURAT || res.kode_bukti) + '</b></div>' +
          '</div>' +
          '<span class="badge rounded-pill px-3 py-2 fw-bold" style="' + stBg + '">' + esc(st.toUpperCase()) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="p-3 p-sm-4">' +
        '<div class="row g-2 mb-3">' +
          '<div class="col-sm-6"><div class="voucher-meta-tile"><div class="voucher-meta-label">Nama Peminjam</div><div class="voucher-meta-val">' + esc(ds.PEMINJAM || '-') + '</div></div></div>' +
          '<div class="col-sm-6"><div class="voucher-meta-tile"><div class="voucher-meta-label">Kode Bukti Unik</div><div class="voucher-meta-val font-monospace text-primary">' + esc(res.kode_bukti || '-') + '</div></div></div>' +
          '<div class="col-sm-8"><div class="voucher-meta-tile"><div class="voucher-meta-label">Fasilitas / Item Dipinjam</div><div class="voucher-meta-val">' + esc(item0.NAMA) + '</div><div class="small text-muted">' + esc(item0.DETAIL) + '</div></div></div>' +
          '<div class="col-sm-4"><div class="voucher-meta-tile"><div class="voucher-meta-label">Volume / Kuantitas</div><div class="voucher-meta-val">' + esc(item0.QTY) + '</div></div></div>' +
          '<div class="col-sm-6"><div class="voucher-meta-tile"><div class="voucher-meta-label">Tanggal Penggunaan / Pinjam</div><div class="voucher-meta-val">' + esc(ds.TANGGAL || '-') + '</div></div></div>' +
          '<div class="col-sm-6"><div class="voucher-meta-tile"><div class="voucher-meta-label">Batas / Tenggat Kembali</div><div class="voucher-meta-val text-danger">' + esc(ds.TENGGAT || '-') + '</div></div></div>' +
          (meta.dosen_asisten && meta.dosen_asisten !== '-' ? '<div class="col-sm-6"><div class="voucher-meta-tile"><div class="voucher-meta-label">Dosen / Pengampu</div><div class="voucher-meta-val">' + esc(meta.dosen_asisten) + '</div></div></div>' : '') +
          (meta.tujuan && meta.tujuan !== '-' ? '<div class="col-sm-6"><div class="voucher-meta-tile"><div class="voucher-meta-label">Keperluan / Tujuan</div><div class="voucher-meta-val">' + esc(meta.tujuan) + '</div></div></div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="voucher-divider"></div>' +
      '<div class="p-3 p-sm-4 d-flex align-items-center justify-content-between gap-3 flex-wrap">' +
        '<div class="flex-grow-1" style="min-width:180px;">' +
          '<div class="fw-bold small mb-1"><i class="fas fa-shield-check text-success me-1"></i>Terverifikasi Digital (HMAC-SHA256)</div>' +
          '<div class="small text-muted">Tunjukkan kartu bukti ini kepada petugas/pengelola laboratorium saat serah terima kunci, alat, atau koleksi. Pindai QR di samping untuk cek keaslian dokumen.</div>' +
        '</div>' +
        '<div class="text-center p-2 bg-white rounded-3 border" style="min-width:116px;">' +
          '<div style="width:96px;height:96px;margin:0 auto;">' + qrSvg + '</div>' +
          '<div class="font-monospace mt-1" style="font-size:0.65rem;color:#334155;">' + esc(res.kode_bukti || '') + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function makeQrPngDataUrl(text, sizePx) {
    if (!win.qrcode || !text) return '';
    try {
      var qr = win.qrcode(0, 'M');
      qr.addData(String(text));
      qr.make();
      var n = qr.getModuleCount();
      var px = sizePx || 240;
      var cell = Math.max(2, Math.floor(px / (n + 4)));
      var dim = cell * (n + 4);
      var canvas = document.createElement('canvas');
      canvas.width = dim;
      canvas.height = dim;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dim, dim);
      ctx.fillStyle = '#0f172a';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.isDark(r, c)) ctx.fillRect((c + 2) * cell, (r + 2) * cell, cell, cell);
        }
      }
      return canvas.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  win.openBuktiStruk = function (sheet, id) {
    M('bukti.payload', { sheet: sheet, id: id }).then(function (res) {
      var tpls = (win.SilabState.bootData && win.SilabState.bootData.strukTemplates) || [];
      var activeTpl = tpls[0] || { lebar_mm: 58, isi: win.StrukEngine.DEFAULT_TPL };
      ModState.strukTemplateActive = activeTpl;
      ModState.currentBuktiPayload = res;
      ModState.currentStrukData = res.dataStruk;
      ModState.currentBuktiUrl = res.url_verifikasi;
      ModState.currentStrukOps = win.StrukEngine.parseLines(activeTpl.isi, res.dataStruk, activeTpl.lebar_mm);

      var modStage = document.getElementById('voucherModernStage');
      if (modStage) modStage.innerHTML = renderModernVoucherHtml(res);
      var thStage = document.getElementById('strukModalStage');
      if (thStage) thStage.innerHTML = win.StrukEngine.renderHtml(ModState.currentStrukOps, activeTpl.lebar_mm);

      // Pastikan tab Kartu Bukti Modern aktif saat dibuka
      var firstTab = document.querySelector('#modalStrukPreview [data-bs-target="#tabBuktiModern"]');
      if (firstTab && win.bootstrap && win.bootstrap.Tab) {
        win.bootstrap.Tab.getOrCreateInstance(firstTab).show();
      }
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalStrukPreview')).show();
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.downloadBuktiPdfUI = function () {
    var res = ModState.currentBuktiPayload;
    if (!res || !win.jspdf || !win.jspdf.jsPDF) {
      toast('Data bukti belum siap untuk diunduh.', 'warning');
      return;
    }
    var ds = res.dataStruk || {};
    var meta = res.meta || {};
    var item0 = (ds.ITEM && ds.ITEM[0]) || { NAMA: meta.item || '-', DETAIL: '-', QTY: '-' };
    var doc = new win.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
    var w = doc.internal.pageSize.getWidth();
    var h = doc.internal.pageSize.getHeight();
    var rgb = hexToRgbTuple(meta.primaryColor || ((win.SilabState.settings && win.SilabState.settings.primary_color) || '#6c5ce7'));

    // Header Banner Berwarna
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.roundedRect(10, 10, w - 20, 28, 4, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(String(meta.institusi || 'LABORATORIUM PRODI IPII UIN ANTASARI').toUpperCase(), 16, 17);
    doc.setFontSize(14);
    doc.text('BUKTI RESMI ' + String(ds.JENIS || 'PEMINJAMAN').toUpperCase(), 16, 25);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Nomor Surat / Resi: ' + String(res.nomor_surat || res.kode_bukti), 16, 32);

    // Status Pill di Kanan Header
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(w - 50, 17, 34, 10, 3, 3, 'F');
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(String(ds.STATUS || 'PENDING').toUpperCase(), w - 33, 23.5, { align: 'center' });

    // Tabel Informasi Utama (Kiri) + QR Code (Kanan)
    var rows = [
      ['Kode Bukti Unik', String(res.kode_bukti || '-')],
      ['Nama Peminjam', String(ds.PEMINJAM || '-')],
      ['Fasilitas / Item', String(item0.NAMA || '-')],
      ['Rincian / Kuantitas', String(item0.DETAIL || '-') + ' (' + String(item0.QTY || '-') + ')'],
      ['Tanggal Penggunaan', String(ds.TANGGAL || '-')],
      ['Batas / Tenggat', String(ds.TENGGAT || '-')]
    ];
    if (meta.dosen_asisten && meta.dosen_asisten !== '-') rows.push(['Dosen / Pengampu', String(meta.dosen_asisten)]);
    if (meta.tujuan && meta.tujuan !== '-') rows.push(['Tujuan / Catatan', String(meta.tujuan)]);

    doc.autoTable({
      body: rows,
      startY: 44,
      margin: { left: 10, right: 56 },
      theme: 'striped',
      styles: { fontSize: 9, cellPadding: 2.5, textColor: [15, 23, 42] },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40, textColor: [71, 85, 105] } }
    });

    // Kotak QR Verifikasi (Kanan)
    var qrPng = makeQrPngDataUrl(res.url_verifikasi, 260);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(w - 49, 44, 39, 52, 3, 3, 'S');
    if (qrPng) {
      doc.addImage(qrPng, 'PNG', w - 45.5, 47, 32, 32);
    }
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('PINDAI VERIFIKASI QR', w - 29.5, 84, { align: 'center' });
    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.text(String(res.kode_bukti || ''), w - 29.5, 90, { align: 'center' });

    // Footer
    doc.setDrawColor(226, 232, 240);
    doc.line(10, h - 16, w - 10, h - 16);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Dokumen elektronik sah ber-tanda tangan digital HMAC-SHA256 · Dicetak ' + formatTglIndoClient(new Date()), 10, h - 10);
    doc.text('Verifikasi: ' + String(res.url_verifikasi || '').slice(0, 62), w - 10, h - 10, { align: 'right' });

    doc.save('Bukti_' + String(res.kode_bukti || 'SILabIPII') + '.pdf');
    toast('Kartu Bukti Resmi (PDF) berhasil diunduh!');
  };

  win.printStrukBrowserUI = function () {
    if (!ModState.currentStrukOps) return;
    var w = (ModState.strukTemplateActive && ModState.strukTemplateActive.lebar_mm) || 58;
    win.StrukEngine.printBrowser(win.StrukEngine.renderHtml(ModState.currentStrukOps, w), w);
  };
  win.printStrukBluetoothUI = function () {
    if (!ModState.currentStrukOps) return;
    win.StrukEngine.printBluetooth(ModState.currentStrukOps).then(function () { toast('Struk berhasil dikirim ke printer Bluetooth!'); })
      .catch(function (err) { Swal.fire('Info Web Bluetooth', err.message, 'info'); });
  };
  win.printStrukRawBtUI = function () {
    if (!ModState.currentStrukOps) return;
    window.open(win.StrukEngine.buildRawBtUri(ModState.currentStrukOps), '_blank');
  };
  win.copyCurrentBuktiVerifyUrl = function () { copyTextClip(ModState.currentBuktiUrl || ''); };

  win.previewStrukEditor = function () {
    var txt = (document.getElementById('strukEditText') || {}).value || win.StrukEngine.DEFAULT_TPL;
    var w = parseInt((document.getElementById('strukEditWidth') || {}).value || '58', 10);
    var sample = {
      TOKO_WA: 'WA: 6281234567890', KODE_BUKTI: 'BP-2026-CONTOH', JENIS: 'Alat Lab',
      TANGGAL: '2026-12-07', PEMINJAM: 'Ahmad Fauzi', TENGGAT: '2026-12-10', STATUS: 'DIPINJAM',
      URL_VERIFIKASI: 'https://silabipii.vercel.app/#bukti=BP-2026-CONTOH.demo',
      ITEM: [{ NAMA: 'Scanner Buku Overhead', DETAIL: 'Pinjam: 2026-12-07', QTY: '1 Unit' }]
    };
    var ops = win.StrukEngine.parseLines(txt, sample, w);
    document.getElementById('strukEditorPreview').innerHTML = win.StrukEngine.renderHtml(ops, w);
  };

  win.saveStrukTemplateUI = function () {
    M('struk.simpan', {
      id: 'ST-DEFAULT-58',
      lebar_mm: parseInt(document.getElementById('strukEditWidth').value, 10),
      isi: document.getElementById('strukEditText').value
    }).then(function (res) { toast(res.message); }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.resetStrukTemplateUI = function () {
    M('struk.reset', {}).then(function (res) {
      document.getElementById('strukEditText').value = res.template.isi;
      win.previewStrukEditor();
      toast(res.message);
    });
  };

  // =========================================================================
  // 5. PENGINGAT PENGEMBALIAN H-3 / H-0 + NOTIFIKASI EMAIL & CRM
  // =========================================================================

  function renderReminderTable() {
    var rows = ModState.reminderRows || [];
    var pg = win.SilabPager ? win.SilabPager.slice('mod_reminder', rows, {
      defaultSize: 10, containerId: 'pagerReminder', unit: 'kandidat', renderFn: renderReminderTable
    }) : { items: rows };
    document.getElementById('tblReminderKandidat').innerHTML = pg.items.length ? pg.items.map(function (k) {
      var bCls = k.kategori === 'TERLAMBAT' ? 'pill-revoked' : (k.kategori === 'H-0' ? 'pill-pending' : 'pill-inuse');
      return '<tr><td><span class="badge rounded-pill ' + bCls + '">' + esc(k.labelTempo) + '</span></td><td><b>' + esc(k.nama_peminjam) + '</b><div class="small text-muted">' + esc(k.email || 'Tanpa email') + '</div></td><td>' + esc(k.jenis) + ': <b>' + esc(k.item) + '</b></td><td>' + esc(k.jatuh_tempo) + '</td><td>' + (k.sudahDikirim ? '<span class="badge pill-valid">Sudah Diingatkan</span>' : '<span class="badge pill-pending">Siap Kirim</span>') + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-4">Tidak ada pinjaman yang jatuh tempo dalam 3 hari ke depan.</td></tr>';
  }

  function renderNotifQueueTable() {
    var rows = ModState.notifQueueRows || [];
    var pg = win.SilabPager ? win.SilabPager.slice('mod_notifq', rows, {
      defaultSize: 10, containerId: 'pagerNotifQueue', unit: 'antrean', renderFn: renderNotifQueueTable
    }) : { items: rows };
    document.getElementById('tblNotifQueue').innerHTML = pg.items.length ? pg.items.map(function (n) {
      return '<tr><td class="small">' + esc(n.dibuat_pada) + '</td><td><span class="badge bg-secondary">' + esc(n.kanal) + '</span></td><td class="small"><b>' + esc(n.nama_penerima) + '</b><br>' + esc(n.tujuan) + '</td><td class="small">' + esc(n.subjek || n.event) + '</td><td>' + win.statusBadge(n.status === 'Terkirim' ? 'Aktif' : n.status) + '</td><td class="small text-muted">' + esc(n.respon || '-') + '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">Antrean notifikasi masih kosong.</td></tr>';
  }

  win.filterCrmTable = function (resetPage) {
    var q = String((document.getElementById('searchCrm') || {}).value || '').toLowerCase().trim();
    var rows = (ModState.crmRows || []).filter(function (c) {
      return !q || (String(c.nama) + ' ' + String(c.email || '') + ' ' + String(c.no_wa || '') + ' ' + String(c.segmen || '')).toLowerCase().indexOf(q) !== -1;
    });
    var pg = win.SilabPager ? win.SilabPager.slice('mod_crm', rows, {
      defaultSize: 10, containerId: 'pagerCrm', unit: 'kontak',
      resetPage: !!resetPage, renderFn: function () { win.filterCrmTable(false); }
    }) : { items: rows };
    document.getElementById('tblCrmKontak').innerHTML = pg.items.length ? pg.items.map(function (c) {
      return '<tr><td><b>' + esc(c.nama) + '</b></td><td class="small">' + esc(c.email || '-') + '</td><td class="small">' + esc(c.no_wa || '-') + '</td><td>' + win.statusBadge(c.segmen) + '</td><td class="small text-muted">' + esc(c.sumber) + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-4">Belum ada kontak CRM. Klik <b>Sinkronkan Kontak</b>.</td></tr>';
  };

  win.loadNotifReminderPage = function (force) {
    var opts = { paksa: !!force };
    Promise.all([Q('reminder.preview', {}, opts), Q('notif.queue', {}, opts), Q('crm.list', {}, opts)]).then(function (res) {
      var rem = res[0] || { kandidat: [] };
      ModState.reminderRows = rem.kandidat || [];
      ModState.notifQueueRows = res[1] || [];
      ModState.crmRows = res[2] || [];

      var br = document.getElementById('badgeReminder'); if (br) br.textContent = ModState.reminderRows.length;
      renderReminderTable();
      renderNotifQueueTable();
      win.filterCrmTable(false);
    });
  };

  win.runReminderNowUI = function () {
    M('reminder.run', {}).then(function (res) {
      toast(res.message);
      win.loadNotifReminderPage(true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.drainNotifQueueUI = function () {
    M('notif.kuras', {}).then(function (res) {
      toast('Antrean diproses: ' + (res.sent || 0) + ' terkirim, ' + (res.failed || 0) + ' gagal.');
      win.loadNotifReminderPage(true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.syncCrmUI = function () {
    M('crm.sync', {}).then(function (res) {
      toast(res.message);
      win.loadNotifReminderPage(true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  // =========================================================================
  // 6. KEAMANAN SCRIPT PROPERTIES, MIGRASI v1->v2 & AUDIT LOG
  // =========================================================================

  win.loadSecurityAndStrukSettings = function (force) {
    Promise.all([Q('security.get', {}, { paksa: !!force }), Q('struk.list', {}, { paksa: !!force })]).then(function (res) {
      var sec = res[0] || {};
      var setV = function (id, v) { var el = document.getElementById(id); if (el) el.value = v || ''; };
      setV('secOAuthClientId', sec.GOOGLE_OAUTH_CLIENT_ID);
      setV('secAdminEmails', sec.SUPERADMIN_EMAIL_ALLOWLIST);
      setV('secKeepWarm', sec.KEEP_WARM || 'on');
      setV('secEmergUser', sec.EMERGENCY_USER || 'darurat');
      var fs = document.getElementById('secFonnteStatus');
      if (fs) fs.textContent = sec.FONNTE_TOKEN_SET ? ('Aktif: ' + sec.FONNTE_TOKEN_MASKED) : 'Belum diset';

      var tpl = (res[1] && res[1][0]) || { lebar_mm: 58, isi: win.StrukEngine.DEFAULT_TPL };
      setV('strukEditWidth', tpl.lebar_mm || 58);
      setV('strukEditText', tpl.isi || win.StrukEngine.DEFAULT_TPL);
      win.previewStrukEditor();
    });
  };

  win.saveSecurityUI = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value.trim(); };
    M('security.save', {
      GOOGLE_OAUTH_CLIENT_ID: val('secOAuthClientId'),
      SUPERADMIN_EMAIL_ALLOWLIST: val('secAdminEmails'),
      FONNTE_TOKEN: val('secFonnteToken'),
      KEEP_WARM: val('secKeepWarm'),
      newEmergencyUser: val('secEmergUser'),
      newEmergencyPass: val('secEmergPass')
    }).then(function (res) {
      document.getElementById('secFonnteToken').value = '';
      document.getElementById('secEmergPass').value = '';
      toast(res.message);
      win.loadSecurityAndStrukSettings(true);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.runMigrasiUI = function (dryRun) {
    var src = document.getElementById('migrasiSourceInput').value.trim();
    if (!src) { toast('Tempel URL atau ID Google Spreadsheet lama terlebih dahulu.', 'warning'); return; }
    var box = document.getElementById('migrasiResultBox');
    box.innerHTML = '<div class="silab-skeleton" style="height:80px;"></div>';

    var execCall = function () {
      var act = dryRun ? 'migrasi.scan' : 'migrasi.run';
      M(act, { sourceUrlOrId: src }).then(function (res) {
        var rowsHtml = (res.tables || []).map(function (t) {
          return '<tr><td><b>' + esc(t.table) + '</b></td><td>' + (t.found ? '<span class="badge pill-valid">Ada (' + t.sourceCount + ')</span>' : '<span class="badge pill-draft">Tidak Ada</span>') + '</td><td class="text-success fw-bold">+' + t.inserted + '</td><td class="text-primary">' + t.updated + '</td><td class="text-muted">' + t.skipped + '</td></tr>';
        }).join('');
        box.innerHTML = '<div class="alert ' + (dryRun ? 'alert-info' : 'alert-success') + ' small mb-2">' + esc(res.message) + '</div><div class="table-responsive"><table class="table table-sm mb-0"><thead><tr><th>Sheet</th><th>Sumber</th><th>Baru</th><th>Diperbarui</th><th>Dilewati</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
      }).catch(function (err) {
        box.innerHTML = '<div class="alert alert-danger small">' + esc(err.message) + '</div>';
      });
    };

    if (!dryRun) {
      Swal.fire({ title: 'Jalankan Migrasi Nyata?', text: 'Spreadsheet lama TIDAK disentuh. Data akan di-upsert idempoten ke spreadsheet baru.', icon: 'question', showCancelButton: true, confirmButtonText: 'Ya, Migrasi Sekarang' })
        .then(function (r) { if (r.isConfirmed) execCall(); else box.innerHTML = ''; });
    } else {
      execCall();
    }
  };

  win.filterAuditTable = function (resetPage) {
    var q = String((document.getElementById('searchAudit') || {}).value || '').toLowerCase().trim();
    var rows = (ModState.auditRows || []).filter(function (r) {
      return !q || (String(r.timestamp) + ' ' + String(r.username) + ' ' + String(r.action) + ' ' + String(r.detail)).toLowerCase().indexOf(q) !== -1;
    });
    var pg = win.SilabPager ? win.SilabPager.slice('mod_audit', rows, {
      defaultSize: 10, containerId: 'pagerAudit', unit: 'log',
      resetPage: !!resetPage, renderFn: function () { win.filterAuditTable(false); }
    }) : { items: rows };
    document.getElementById('tblAuditLog').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var isAlert = /EMERGENCY|FAILED|REVOKE|DENIED/.test(String(r.action || ''));
      return '<tr><td class="small">' + esc(r.timestamp) + '</td><td class="small fw-semibold">' + esc(r.username) + '</td><td><span class="badge rounded-pill ' + (isAlert ? 'pill-revoked' : 'pill-inuse') + '">' + esc(r.action) + '</span></td><td class="small text-muted">' + esc(r.detail) + '</td></tr>';
    }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada catatan audit.</td></tr>';
  };

  win.loadAuditLogUI = function (force) {
    Q('audit.list', { limit: 150 }, { paksa: !!force }).then(function (rows) {
      ModState.auditRows = rows || [];
      win.filterAuditTable(false);
    });
  };

  // =========================================================================
  // 7. ARSIP E-SERTIFIKAT LAMPAU PRODI IPII (ITEM #5)
  // =========================================================================

  function parseSpreadsheetFile(file) {
    return new Promise(function (resolve, reject) {
      if (!win.XLSX) { reject(new Error('Library SheetJS (XLSX) belum dimuat.')); return; }
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var wb = win.XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
          var firstSheet = wb.SheetNames[0];
          var json = win.XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
          resolve(json || []);
        } catch (err) { reject(err); }
      };
      reader.onerror = function () { reject(new Error('Gagal membaca file berkas.')); };
      reader.readAsArrayBuffer(file);
    });
  }

  function normRowKeys(obj) {
    var out = {};
    Object.keys(obj || {}).forEach(function (k) {
      var nk = String(k || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      out[nk] = String(obj[k] == null ? '' : obj[k]).trim();
    });
    return out;
  }

  win.openModalCertLegacy = function () {
    var f = document.getElementById('formCertLegacy');
    if (f) f.reset();
    var bf = document.getElementById('legBulkFile'); if (bf) bf.value = '';
    var bp = document.getElementById('legBulkPreview'); if (bp) bp.innerHTML = '';
    var btn = document.getElementById('btnLegacyBulkSave'); if (btn) btn.disabled = true;
    ModState.legacyBulkRows = [];
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertLegacy')).show();
  };

  win.saveCertLegacySingleUI = function () {
    var val = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    var payload = {
      nama_kegiatan: val('legKegiatan'),
      tanggal: val('legTanggal'),
      tema_kegiatan: val('legTema') || '-',
      nama_peserta: val('legPeserta'),
      identitas_nim_nip: val('legNim'),
      peran_peserta: val('legPeran') || 'Peserta',
      nomor_sertifikat: val('legNomor'),
      email: val('legEmail'),
      pdf_url: val('legPdfUrl')
    };
    var fileInp = document.getElementById('legPdfFile');
    var pdfFile = fileInp && fileInp.files && fileInp.files[0];

    var submitNow = function (pdfDataUrl) {
      if (pdfDataUrl) payload.pdfDataUrl = pdfDataUrl;
      toast('Mendaftarkan arsip E-Sertifikat Prodi IPII...', 'info');
      M('cert.registerLegacy', payload, { sesudah: [['cert.events', {}]] }).then(function (res) {
        win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertLegacy')).hide();
        var tk = (res.tokens && res.tokens[0]) || {};
        Swal.fire({
          icon: 'success',
          title: 'Arsip E-Sertifikat Terdaftar!',
          html: '<div class="text-start small">' + esc(res.message) +
            (tk.token ? '<div class="mt-2 p-2 rounded bg-light border"><b>Kode Token Verifikasi QR:</b><br><code class="fs-6">' + esc(tk.token) + '</code></div>' : '') + '</div>',
          confirmButtonText: 'Tutup'
        });
        win.loadCertEvents(false);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    };

    if (pdfFile) {
      if (pdfFile.size > 4.5 * 1024 * 1024) {
        toast('Ukuran PDF maksimal 4,5 MB.', 'warning');
        return;
      }
      var r = new FileReader();
      r.onload = function (ev) { submitNow(ev.target.result); };
      r.onerror = function () { toast('Gagal membaca berkas PDF.', 'error'); };
      r.readAsDataURL(pdfFile);
    } else {
      submitNow('');
    }
  };

  win.previewLegacyBulkFile = function (input) {
    var file = input.files && input.files[0];
    var box = document.getElementById('legBulkPreview');
    var btn = document.getElementById('btnLegacyBulkSave');
    ModState.legacyBulkRows = [];
    if (btn) btn.disabled = true;
    if (!file) { if (box) box.innerHTML = ''; return; }

    parseSpreadsheetFile(file).then(function (rows) {
      var mapped = rows.map(function (raw) {
        var r = normRowKeys(raw);
        return {
          nama_kegiatan: r.nama_kegiatan || r.kegiatan || '',
          tanggal: r.tanggal || r.tgl || '',
          tema_kegiatan: r.tema_kegiatan || r.tema || '-',
          nama_peserta: r.nama_peserta || r.nama || r.peserta || '',
          identitas_nim_nip: r.nim || r.identitas_nim_nip || r.nip || '',
          peran_peserta: r.peran || r.peran_peserta || 'Peserta',
          nomor_sertifikat: r.nomor_sertifikat || r.nomor || '-',
          email: r.email || '',
          pdf_url: r.pdf_url || r.link_pdf || r.url || '',
          token_validasi: r.token_validasi || r.token || ''
        };
      }).filter(function (x) { return x.nama_peserta && x.nama_kegiatan; });

      ModState.legacyBulkRows = mapped;
      if (!mapped.length) {
        box.innerHTML = '<div class="alert alert-warning py-2 mb-0">Tidak ditemukan baris valid. Pastikan terdapat kolom <code>nama_kegiatan</code> dan <code>nama_peserta</code>.</div>';
        return;
      }
      var sample = mapped.slice(0, 8).map(function (x) {
        return '<tr><td>' + esc(x.nama_kegiatan) + '</td><td>' + esc(x.nama_peserta) + '</td><td><code>' + esc(x.nomor_sertifikat) + '</code></td><td>' + esc(x.tanggal) + '</td></tr>';
      }).join('');
      box.innerHTML = '<div class="alert alert-success py-2 mb-2">Terdeteksi <b>' + mapped.length + ' arsip sertifikat</b> siap didaftarkan (menampilkan maks. 8 baris pertama):</div>' +
        '<div class="table-responsive"><table class="table table-sm table-bordered mb-0"><thead><tr><th>Kegiatan</th><th>Peserta</th><th>Nomor Sertifikat</th><th>Tanggal</th></tr></thead><tbody>' + sample + '</tbody></table></div>';
      if (btn) btn.disabled = false;
    }).catch(function (err) {
      box.innerHTML = '<div class="alert alert-danger py-2 mb-0">' + esc(err.message) + '</div>';
    });
  };

  win.submitLegacyBulkUI = function () {
    if (!ModState.legacyBulkRows.length) return;
    toast('Menyimpan ' + ModState.legacyBulkRows.length + ' arsip E-Sertifikat...', 'info');
    M('cert.registerLegacy', { records: ModState.legacyBulkRows }, { sesudah: [['cert.events', {}]] }).then(function (res) {
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertLegacy')).hide();
      Swal.fire('Impor Arsip Selesai', res.message, 'success');
      win.loadCertEvents(false);
    }).catch(function (err) { Swal.fire('Gagal Impor Arsip', err.message, 'error'); });
  };

  // =========================================================================
  // 8. KLASIFIKASI PENOMORAN BAKU (ITEM #3)
  // =========================================================================

  function renderKlasifikasiTable() {
    var tb = document.getElementById('tblKlasifikasi');
    if (!tb) return;
    var rows = ModState.klasifikasiList || [];
    var pg = win.SilabPager ? win.SilabPager.slice('mod_klasifikasi', rows, {
      defaultSize: 10, containerId: 'pagerKlasifikasi', unit: 'klasifikasi', renderFn: renderKlasifikasiTable
    }) : { items: rows };
    tb.innerHTML = pg.items.length ? pg.items.map(function (k) {
      return '<tr>' +
        '<td><code class="fw-bold">' + esc(k.kode_klasifikasi) + '</code></td>' +
        '<td><b>' + esc(k.nama_klasifikasi) + '</b></td>' +
        '<td><span class="badge rounded-pill pill-inuse">' + esc(k.jenis_dokumen) + '</span></td>' +
        '<td class="small font-monospace">' + esc(k.format_pola) + '</td>' +
        '<td>' + esc(k.urut_terakhir || 0) + '</td>' +
        '<td><button class="btn btn-sm btn-outline-primary me-1" onclick="openModalKlasifikasi(\'' + esc(k.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteKlasifikasiUI(\'' + esc(k.id) + '\')"><i class="fas fa-trash"></i></button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada klasifikasi penomoran.</td></tr>';
  }

  win.loadKlasifikasiUI = function (force) {
    Q('klasifikasi.list', {}, { paksa: !!force }).then(function (rows) {
      ModState.klasifikasiList = rows || [];
      if (win.SilabState) {
        win.SilabState.cacheLists.KlasifikasiNomor = ModState.klasifikasiList;
        if (win.SilabState.bootData) win.SilabState.bootData.klasifikasi = ModState.klasifikasiList.filter(function (k) { return String(k.aktif || 'YA') !== 'TIDAK'; });
      }
      renderKlasifikasiTable();
    }).catch(function (err) { toast(err.message, 'error'); });
  };

  win.openModalKlasifikasi = function (id) {
    var f = document.getElementById('formKlasifikasi');
    if (f) f.reset();
    document.getElementById('klsId').value = '';
    if (id) {
      var found = (ModState.klasifikasiList || []).find(function (k) { return String(k.id) === String(id); });
      if (found) {
        document.getElementById('klsId').value = found.id;
        document.getElementById('klsKode').value = found.kode_klasifikasi || '';
        document.getElementById('klsNama').value = found.nama_klasifikasi || '';
        document.getElementById('klsJenis').value = found.jenis_dokumen || 'SERTIFIKAT';
        document.getElementById('klsPola').value = found.format_pola || '';
        document.getElementById('klsUrut').value = found.urut_terakhir || 0;
      }
    }
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalKlasifikasi')).show();
  };

  win.saveKlasifikasiUI = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value.trim(); };
    M('klasifikasi.save', {
      id: val('klsId'),
      kode_klasifikasi: val('klsKode'),
      nama_klasifikasi: val('klsNama'),
      jenis_dokumen: val('klsJenis'),
      format_pola: val('klsPola'),
      urut_terakhir: val('klsUrut')
    }, { sesudah: [['klasifikasi.list', {}]] }).then(function (res) {
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalKlasifikasi')).hide();
      toast(res.message);
      win.loadKlasifikasiUI(false);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.deleteKlasifikasiUI = function (id) {
    Swal.fire({ title: 'Hapus Klasifikasi?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Hapus' })
      .then(function (r) {
        if (!r.isConfirmed) return;
        M('klasifikasi.delete', { id: id }, { sesudah: [['klasifikasi.list', {}]] }).then(function (res) {
          toast(res.message);
          win.loadKlasifikasiUI(false);
        }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
      });
  };

  // =========================================================================
  // 9. IMPOR PENGGUNA MASSAL CSV/EXCEL & TEMPLATE EXCEL (ITEM #8)
  // =========================================================================

  win.downloadTemplateExcel = function (kind) {
    if (!win.XLSX) { toast('Library Excel belum siap.', 'warning'); return; }
    var aoa = [];
    var fname = 'Template_SILabIPII.xlsx';
    if (kind === 'users') {
      fname = 'Template_Impor_Pengguna_SILabIPII.xlsx';
      aoa = [
        ['username', 'fullname', 'role', 'email', 'no_wa', 'password'],
        ['220104010001', 'Ahmad Fauzi', 'Mahasiswa', 'ahmad.fauzi@mhs.uin-antasari.ac.id', '081234567890', ''],
        ['198501012015031001', 'Dr. Siti Rahmah, M.IP', 'Dosen', 'siti.rahmah@uin-antasari.ac.id', '081345678901', '']
      ];
    } else if (kind === 'legacy_cert') {
      fname = 'Template_Arsip_ESertifikat_Prodi_IPII.xlsx';
      aoa = [
        ['nama_kegiatan', 'tanggal', 'tema_kegiatan', 'nama_peserta', 'nim', 'peran', 'nomor_sertifikat', 'email', 'pdf_url'],
        ['Workshop Otomasi Perpustakaan SLiMS', '2025-10-15', 'Penguatan Kompetensi Pustakawan Digital', 'Ahmad Fauzi', '220104010001', 'Peserta', '001/Un.14/III.5/PP.00.9/X/2025', 'ahmad@mhs.uin-antasari.ac.id', '']
      ];
    } else if (kind === 'inv_alat') {
      fname = 'Template_Impor_Inventaris_Alat_SILabIPII.xlsx';
      aoa = [
        ['kode_barang', 'nama_barang', 'kategori', 'jumlah', 'satuan', 'kondisi', 'lokasi_simpan'],
        ['ALT-001', 'Scanner Barcode Wireless 2D', 'Elektronik', 5, 'Unit', 'Baik', 'Lemari A - Lab Komputer IPII'],
        ['ALT-002', 'Kamera Dokumentasi Mirrorless', 'Multimedia', 2, 'Unit', 'Baik', 'Lemari B - Lab Preservasi']
      ];
    } else if (kind === 'inv_koleksi') {
      fname = 'Template_Impor_Inventaris_Koleksi_SILabIPII.xlsx';
      aoa = [
        ['kode_koleksi', 'judul', 'kategori', 'pengarang', 'tahun', 'jumlah', 'kondisi', 'lokasi_simpan'],
        ['KOL-001', 'Pengantar Ilmu Perpustakaan dan Informasi', 'Buku', 'Sulistyo-Basuki', '2022', 4, 'Baik', 'Rak A1 - Lab Pengolahan'],
        ['KOL-002', 'Klasifikasi Desimal Dewey (DDC) Edisi 23', 'Buku', 'OCLC', '2021', 3, 'Baik', 'Rak Referensi Utama']
      ];
    }
    var ws = win.XLSX.utils.aoa_to_sheet(aoa);
    var wb = win.XLSX.utils.book_new();
    win.XLSX.utils.book_append_sheet(wb, ws, 'Template');
    win.XLSX.writeFile(wb, fname);
    toast('Template Excel berhasil diunduh!');
  };

  win.openModalUserImport = function () {
    var f = document.getElementById('userImportFile'); if (f) f.value = '';
    var p = document.getElementById('userImportPreview'); if (p) p.innerHTML = '';
    var btn = document.getElementById('btnRunUserImport'); if (btn) btn.disabled = true;
    ModState.userImportRows = [];
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalUserImport')).show();
  };

  win.previewUserImportFile = function (input) {
    var file = input.files && input.files[0];
    var box = document.getElementById('userImportPreview');
    var btn = document.getElementById('btnRunUserImport');
    ModState.userImportRows = [];
    if (btn) btn.disabled = true;
    if (!file) { if (box) box.innerHTML = ''; return; }

    parseSpreadsheetFile(file).then(function (rows) {
      var mapped = rows.map(function (raw) {
        var r = normRowKeys(raw);
        return {
          username: r.username || r.nim || r.nip || r.nim_nip || '',
          fullname: r.fullname || r.nama_lengkap || r.nama || '',
          role: r.role || r.peran || 'Mahasiswa',
          email: r.email || '',
          no_wa: r.no_wa || r.wa || r.hp || r.telepon || '',
          password: r.password || r.sandi || ''
        };
      }).filter(function (x) { return x.username; });

      ModState.userImportRows = mapped;
      if (!mapped.length) {
        box.innerHTML = '<div class="alert alert-warning py-2 mb-0">Tidak ditemukan baris user valid. Pastikan ada kolom <code>username</code> atau <code>nim</code>.</div>';
        return;
      }
      var previewHtml = mapped.slice(0, 10).map(function (u) {
        return '<tr><td><code>' + esc(u.username) + '</code></td><td>' + esc(u.fullname || u.username) + '</td><td>' + esc(u.role) + '</td><td>' + esc(u.email || '-') + '</td></tr>';
      }).join('');
      box.innerHTML = '<div class="alert alert-success py-2 mb-2">Ditemukan <b>' + mapped.length + ' pengguna</b> siap diimpor (menampilkan maks. 10 baris pertama):</div>' +
        '<div class="table-responsive"><table class="table table-sm table-bordered mb-0"><thead><tr><th>Username</th><th>Nama Lengkap</th><th>Role</th><th>Email</th></tr></thead><tbody>' + previewHtml + '</tbody></table></div>';
      if (btn) btn.disabled = false;
    }).catch(function (err) {
      box.innerHTML = '<div class="alert alert-danger py-2 mb-0">' + esc(err.message) + '</div>';
    });
  };

  win.submitUserBulkImportUI = function () {
    if (!ModState.userImportRows.length) return;
    var defPass = (document.getElementById('userImportDefaultPass') || {}).value.trim() || 'MhsIPII2026!';
    var overwrite = !!(document.getElementById('userImportOverwrite') || {}).checked;
    toast('Mengimpor ' + ModState.userImportRows.length + ' pengguna ke database...', 'info');
    M('users.bulkImport', {
      users: ModState.userImportRows,
      defaultPassword: defPass,
      updateExisting: overwrite
    }, { sesudah: [['data.list', { sheet: 'Users' }]] }).then(function (res) {
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalUserImport')).hide();
      Swal.fire('Impor Pengguna Selesai', res.message, 'success');
      if (win.showPage) win.showPage('users', null, false);
    }).catch(function (err) { Swal.fire('Gagal Impor', err.message, 'error'); });
  };

  // === IMPOR MASSAL INVENTARIS ALAT & KOLEKSI (v2.3.0) ===

  win.updateInvImportHelp = function () {
    var kind = (document.getElementById('invImportKind') || {}).value || 'alat';
    var hint = document.getElementById('invImportColHint');
    if (hint) {
      hint.innerHTML = kind === 'koleksi'
        ? 'Kolom didukung (Koleksi): <code>kode_koleksi</code>, <code>judul</code> (wajib), <code>kategori</code>, <code>pengarang</code>, <code>tahun</code>, <code>jumlah</code>, <code>kondisi</code>, <code>lokasi_simpan</code>.'
        : 'Kolom didukung (Alat): <code>kode_barang</code>, <code>nama_barang</code> (wajib), <code>kategori</code>, <code>jumlah</code>, <code>satuan</code>, <code>kondisi</code>, <code>lokasi_simpan</code>.';
    }
    var fileEl = document.getElementById('invImportFile');
    if (fileEl && fileEl.files && fileEl.files[0]) {
      win.previewInvImportFile(fileEl);
    }
  };

  win.openModalInvImport = function () {
    var f = document.getElementById('invImportFile'); if (f) f.value = '';
    var p = document.getElementById('invImportPreview'); if (p) p.innerHTML = '';
    var btn = document.getElementById('btnRunInvImport'); if (btn) btn.disabled = true;
    var tabKol = document.getElementById('tab-inv-koleksi');
    var kindSel = document.getElementById('invImportKind');
    if (kindSel) kindSel.value = (tabKol && tabKol.classList.contains('active')) ? 'koleksi' : 'alat';
    ModState.invImportRows = [];
    win.updateInvImportHelp();
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalInvImport')).show();
  };

  win.previewInvImportFile = function (input) {
    var file = input.files && input.files[0];
    var box = document.getElementById('invImportPreview');
    var btn = document.getElementById('btnRunInvImport');
    var kind = (document.getElementById('invImportKind') || {}).value || 'alat';
    ModState.invImportRows = [];
    if (btn) btn.disabled = true;
    if (!file) { if (box) box.innerHTML = ''; return; }

    parseSpreadsheetFile(file).then(function (rows) {
      var mapped = [];
      if (kind === 'koleksi') {
        mapped = rows.map(function (raw) {
          var r = normRowKeys(raw);
          return {
            kode_koleksi: r.kode_koleksi || r.kode || r.isbn || '',
            judul: r.judul || r.judul_koleksi || r.nama || '',
            kategori: r.kategori || 'Buku',
            pengarang: r.pengarang || r.penulis || '-',
            tahun: r.tahun || '',
            jumlah: parseInt(r.jumlah || r.eksemplar || r.qty || 1, 10) || 1,
            kondisi: r.kondisi || 'Baik',
            lokasi_simpan: r.lokasi_simpan || r.lokasi || r.rak || 'Rak Koleksi Lab'
          };
        }).filter(function (x) { return x.judul; });
      } else {
        mapped = rows.map(function (raw) {
          var r = normRowKeys(raw);
          return {
            kode_barang: r.kode_barang || r.kode || '',
            nama_barang: r.nama_barang || r.nama || r.barang || '',
            kategori: r.kategori || 'Umum',
            jumlah: parseInt(r.jumlah || r.stok || r.qty || 1, 10) || 1,
            satuan: r.satuan || 'Unit',
            kondisi: r.kondisi || 'Baik',
            lokasi_simpan: r.lokasi_simpan || r.lokasi || 'Ruang Lab IPII'
          };
        }).filter(function (x) { return x.nama_barang; });
      }

      ModState.invImportRows = mapped;
      if (!mapped.length) {
        box.innerHTML = '<div class="alert alert-warning py-2 mb-0">Tidak ditemukan baris ' + esc(kind) + ' yang valid. Pastikan nama kolom sesuai template.</div>';
        return;
      }
      var previewHtml = mapped.slice(0, 10).map(function (x) {
        if (kind === 'koleksi') {
          return '<tr><td><code>' + esc(x.kode_koleksi || 'AUTO') + '</code></td><td>' + esc(x.judul) + '</td><td>' + esc(x.pengarang) + '</td><td>' + esc(x.jumlah) + '</td><td>' + esc(x.kondisi) + '</td></tr>';
        }
        return '<tr><td><code>' + esc(x.kode_barang || 'AUTO') + '</code></td><td>' + esc(x.nama_barang) + '</td><td>' + esc(x.kategori) + '</td><td>' + esc(x.jumlah) + ' ' + esc(x.satuan) + '</td><td>' + esc(x.kondisi) + '</td></tr>';
      }).join('');
      var headHtml = kind === 'koleksi'
        ? '<tr><th>Kode</th><th>Judul Koleksi</th><th>Pengarang</th><th>Jml</th><th>Kondisi</th></tr>'
        : '<tr><th>Kode</th><th>Nama Alat</th><th>Kategori</th><th>Jumlah</th><th>Kondisi</th></tr>';
      box.innerHTML = '<div class="alert alert-success py-2 mb-2">Ditemukan <b>' + mapped.length + ' baris ' + (kind === 'koleksi' ? 'koleksi' : 'alat') + '</b> siap diimpor (menampilkan maks. 10 baris pertama):</div>' +
        '<div class="table-responsive"><table class="table table-sm table-bordered mb-0"><thead>' + headHtml + '</thead><tbody>' + previewHtml + '</tbody></table></div>';
      if (btn) btn.disabled = false;
    }).catch(function (err) {
      box.innerHTML = '<div class="alert alert-danger py-2 mb-0">' + esc(err.message) + '</div>';
    });
  };

  win.submitInvBulkImportUI = function () {
    if (!ModState.invImportRows.length) return;
    var kind = (document.getElementById('invImportKind') || {}).value || 'alat';
    var overwrite = !!(document.getElementById('invImportOverwrite') || {}).checked;
    var targetSheet = kind === 'koleksi' ? 'InventarisKoleksi' : 'Inventaris';
    toast('Mengimpor ' + ModState.invImportRows.length + ' data ' + kind + '...', 'info');
    M('inventaris.bulkImport', {
      kind: kind,
      rows: ModState.invImportRows,
      updateExisting: overwrite
    }, { sesudah: [['data.list', { sheet: targetSheet }]] }).then(function (res) {
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalInvImport')).hide();
      Swal.fire('Impor Inventaris Selesai', res.message, 'success');
      if (win.showPage) win.showPage('inventaris', null, false);
    }).catch(function (err) { Swal.fire('Gagal Impor', err.message, 'error'); });
  };

  // =========================================================================
  // 10. UNGGAH MEDIA UMUM, COVER, FOTO KERUSAKAN, BARCODE & PREVIEW (ITEMS #7, #10-#15)
  // =========================================================================

  win.triggerMediaUpload = function (kategori, targetInputId, previewImgId, switchLogoType, afterCb) {
    var inp = document.getElementById('universalMediaFileInput');
    if (!inp) return;
    inp.value = '';
    inp.onchange = function () {
      var file = inp.files && inp.files[0];
      if (!file) return;
      toast('Mengunggah gambar ke Google Drive...', 'info');
      var isRawIcon = (file.type === 'image/x-icon' || file.type === 'image/vnd.microsoft.icon' || file.type === 'image/svg+xml');
      var prep = isRawIcon
        ? new Promise(function (resolve, reject) {
            var rd = new FileReader();
            rd.onload = function (ev) { resolve(ev.target.result); };
            rd.onerror = reject;
            rd.readAsDataURL(file);
          })
        : compressImageFile(file, (kategori === 'portal_banner' || kategori === 'portal_bg' || kategori === 'lab_foto') ? 1400 : 900, 0.85);

      prep.then(function (dataUrl) {
        return M('web.uploadAsset', { kategori: kategori, fileName: file.name, dataUrl: dataUrl });
      }).then(function (res) {
        if (targetInputId) {
          var tEl = document.getElementById(targetInputId);
          if (tEl) tEl.value = res.thumbnailUrl;
        }
        if (previewImgId) {
          var pEl = document.getElementById(previewImgId);
          if (pEl) { pEl.src = res.thumbnailUrl; pEl.classList.remove('d-none'); }
        }
        if (switchLogoType) {
          var lt = document.getElementById('settingLogoType');
          if (lt) lt.value = 'image';
        }
        if (typeof afterCb === 'function') afterCb(res);
        toast('Gambar berhasil diunggah!');
      }).catch(function (err) {
        Swal.fire('Gagal Unggah Gambar', err.message, 'error');
      }).finally(function () {
        inp.value = '';
      });
    };
    inp.click();
  };

  win.toggleDamageFields = function (kind) {
    var sel = document.getElementById(kind === 'koleksi' ? 'koleksiKondisi' : 'alatKondisi');
    var box = document.getElementById(kind === 'koleksi' ? 'koleksiDamageBox' : 'alatDamageBox');
    if (!sel || !box) return;
    var isDamaged = String(sel.value || 'Baik') !== 'Baik';
    box.classList.toggle('d-none', !isDamaged);
  };

  // --- Cetak Label & Barcode Batang Inventaris (Code128 — Item #10) ---
  win.toggleSelectAllInv = function (kind, checked) {
    var cls = kind === 'koleksi' ? '.inv-chk-koleksi' : '.inv-chk-alat';
    document.querySelectorAll(cls).forEach(function (c) { c.checked = !!checked; });
  };

  function normalizeBarcodeItem(kind, raw) {
    if (!raw) return null;
    if (kind === 'koleksi') {
      return {
        kode: String(raw.kode_koleksi || raw.id || 'KOL'),
        nama: String(raw.judul || '-'),
        lokasi: 'Rak: ' + String(raw.lokasi_simpan || '-') + ' · ' + String(raw.kategori || 'Koleksi')
      };
    }
    return {
      kode: String(raw.kode_barang || raw.id || 'ALT'),
      nama: String(raw.nama_barang || '-'),
      lokasi: 'Lokasi: ' + String(raw.lokasi_simpan || '-') + ' · ' + String(raw.kategori || 'Alat')
    };
  }

  win.openBarcodePrintSingle = function (kind, id) {
    var src = kind === 'koleksi'
      ? ((win.SilabState && win.SilabState.cacheLists.InventarisKoleksi) || [])
      : ((win.SilabState && win.SilabState.cacheLists.Inventaris) || []);
    var found = src.find(function (x) { return String(x.id) === String(id); });
    if (!found) { toast('Data inventaris tidak ditemukan.', 'warning'); return; }
    ModState.barcodeItems = [normalizeBarcodeItem(kind, found)];
    win.renderBarcodePreviewGrid();
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalBarcodePrint')).show();
  };

  win.openBarcodePrintSelected = function () {
    var items = [];
    var alatList = (win.SilabState && win.SilabState.cacheLists.Inventaris) || [];
    var kolList = (win.SilabState && win.SilabState.cacheLists.InventarisKoleksi) || [];
    document.querySelectorAll('.inv-chk-alat:checked').forEach(function (c) {
      var f = alatList.find(function (x) { return String(x.id) === String(c.value); });
      if (f) items.push(normalizeBarcodeItem('alat', f));
    });
    document.querySelectorAll('.inv-chk-koleksi:checked').forEach(function (c) {
      var f = kolList.find(function (x) { return String(x.id) === String(c.value); });
      if (f) items.push(normalizeBarcodeItem('koleksi', f));
    });
    if (!items.length) {
      toast('Centang minimal 1 alat atau koleksi terlebih dahulu untuk mencetak label barcode.', 'warning');
      return;
    }
    ModState.barcodeItems = items;
    win.renderBarcodePreviewGrid();
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalBarcodePrint')).show();
  };

  win.renderBarcodePreviewGrid = function () {
    var stage = document.getElementById('barcodePreviewStage');
    var badge = document.getElementById('barcodeCountBadge');
    var size = (document.getElementById('barcodeLabelSize') || {}).value || '50x30';
    var items = ModState.barcodeItems || [];
    if (badge) badge.textContent = items.length + ' label';
    if (!stage) return;

    var orgLabel = ((win.SilabState && win.SilabState.settings && win.SilabState.settings.judul) || 'LAB PRODI IPII UIN ANTASARI').slice(0, 32);
    var szCls = size === '70x35' ? 'sz-70x35' : 'sz-50x30';

    stage.innerHTML = items.map(function (it, i) {
      return '<div class="barcode-sticker ' + szCls + '">' +
        '<div class="barcode-sticker-hdr">' + esc(orgLabel) + '</div>' +
        '<div class="barcode-sticker-name" title="' + esc(it.nama) + '">' + esc(it.nama) + '</div>' +
        '<svg id="bcSvg_' + i + '" style="max-width:100%;height:auto;"></svg>' +
        '<div class="barcode-sticker-loc">' + esc(it.lokasi) + '</div>' +
      '</div>';
    }).join('');

    if (win.JsBarcode) {
      items.forEach(function (it, i) {
        try {
          win.JsBarcode('#bcSvg_' + i, it.kode, {
            format: 'CODE128',
            width: size === '70x35' ? 1.55 : 1.25,
            height: size === '70x35' ? 42 : 34,
            displayValue: true,
            fontSize: size === '70x35' ? 11 : 10,
            margin: 2,
            background: '#ffffff',
            lineColor: '#111827'
          });
        } catch (e) {}
      });
    }
  };

  win.printBarcodeLabelsUI = function () {
    var stage = document.getElementById('barcodePreviewStage');
    if (!stage || !ModState.barcodeItems.length) return;
    var size = (document.getElementById('barcodeLabelSize') || {}).value || '50x30';
    var wMm = size === '70x35' ? 70 : 50;
    var hMm = size === '70x35' ? 35 : 30;
    var html = '<!doctype html><html><head><meta charset="utf-8"><title>Cetak Label Barcode Inventaris</title><style>' +
      '@page{size:A4;margin:8mm;}' +
      'body{font-family:Arial,sans-serif;margin:0;padding:4mm;display:flex;flex-wrap:wrap;gap:4mm;align-content:flex-start;}' +
      '.barcode-sticker{box-sizing:border-box;width:' + wMm + 'mm;height:' + hMm + 'mm;border:0.4mm solid #111;border-radius:1.5mm;padding:1.5mm 2mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;page-break-inside:avoid;break-inside:avoid;}' +
      '.barcode-sticker-hdr{font-size:6.5pt;font-weight:700;border-bottom:0.2mm solid #94a3b8;width:100%;padding-bottom:0.5mm;text-transform:uppercase;}' +
      '.barcode-sticker-name{font-size:7.5pt;font-weight:700;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.barcode-sticker-loc{font-size:6pt;color:#334155;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      'svg{max-width:100%;max-height:' + (hMm - 13) + 'mm;height:auto;}' +
      '</style></head><body>' + stage.innerHTML + '</body></html>';

    // Gunakan hidden iframe agar 100% aman di dalam iframe Blogger/Google Sites
    var f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(f);
    var doc = f.contentWindow.document;
    doc.open(); doc.write(html); doc.close();
    setTimeout(function () {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {}
      setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1500);
    }, 300);
  };

  // --- Preview Gambar & Kondisi Inventaris (Laman Depan & Backoffice — Item #10) ---
  win.openInvPreviewModal = function (kind, id) {
    var st = win.SilabState || {};
    var pool = kind === 'koleksi'
      ? ((st.cacheLists && st.cacheLists.InventarisKoleksi) || []).concat((st.publicData && st.publicData.koleksi) || [])
      : ((st.cacheLists && st.cacheLists.Inventaris) || []).concat((st.publicData && st.publicData.alat) || []);
    var item = pool.find(function (x) { return String(x.id) === String(id); });
    if (!item) return;

    var isKol = kind === 'koleksi';
    var title = isKol ? item.judul : item.nama_barang;
    var kode = isKol ? item.kode_koleksi : item.kode_barang;
    var kondisi = item.kondisi || 'Baik';
    var stok = win.getStokInfo ? win.getStokInfo(item) : { total: parseInt(item.jumlah || 0, 10) || 0, dipinjam: 0, tersedia: parseInt(item.jumlah || 0, 10) || 0 };
    var satuanLbl = isKol ? 'Eksemplar' : (item.satuan || 'Unit');
    document.getElementById('invPrevTitle').innerHTML = '<i class="fas ' + (isKol ? 'fa-book' : 'fa-tools') + ' text-primary me-2"></i>' + esc(title);

    var coverHtml = item.gambar_url
      ? '<img src="' + esc(item.gambar_url) + '" class="w-100 rounded-4 border" style="max-height:300px;object-fit:contain;background:var(--bg-muted);" alt="' + esc(title) + '" />'
      : '<div class="rounded-4 border d-flex flex-column align-items-center justify-content-center text-muted" style="height:220px;background:var(--bg-muted);"><i class="fas ' + (isKol ? 'fa-book-open' : 'fa-toolbox') + ' fa-3x opacity-25 mb-2"></i><small>Belum ada foto cover inventaris</small></div>';

    var damageHtml = '';
    if (kondisi !== 'Baik' || item.foto_rusak_url || item.catatan_kerusakan) {
      damageHtml = '<div class="mt-3 p-3 rounded-4 bg-danger-subtle border border-danger-subtle">' +
        '<div class="fw-bold text-danger small mb-2"><i class="fas fa-triangle-exclamation me-1"></i>Laporan Kondisi / Kerusakan (' + esc(kondisi) + ')</div>' +
        (item.catatan_kerusakan ? '<p class="small mb-2">' + esc(item.catatan_kerusakan) + '</p>' : '') +
        (item.foto_rusak_url ? '<img src="' + esc(item.foto_rusak_url) + '" class="w-100 rounded-3 border" style="max-height:220px;object-fit:contain;background:#fff;" alt="Foto Kerusakan" />' : '') +
      '</div>';
    }

    var stokBadgeHtml = '<span class="badge rounded-pill ' + (stok.tersedia > 0 ? 'pill-valid' : 'pill-revoked') + '">' +
      (stok.tersedia > 0 ? ('Tersedia: ' + stok.tersedia + ' / ' + stok.total) : ('Habis (0 / ' + stok.total + ')')) + ' ' + esc(satuanLbl) + '</span>' +
      (stok.dipinjam > 0 ? '<div class="small text-muted mt-1">Sedang dipinjam: ' + stok.dipinjam + '</div>' : '');

    document.getElementById('invPrevBody').innerHTML =
      '<div class="row g-3 align-items-start">' +
        '<div class="col-md-6">' + coverHtml + '</div>' +
        '<div class="col-md-6">' +
          '<div class="mb-2"><span class="badge rounded-pill pill-inuse me-1">' + (isKol ? 'Koleksi Pustaka' : 'Alat Laboratorium') + '</span>' + win.statusBadge(kondisi) + '</div>' +
          '<div class="small text-muted">Kode Inventaris</div><div class="fw-bold font-monospace mb-2">' + esc(kode) + '</div>' +
          '<div class="small text-muted">Kategori</div><div class="fw-semibold mb-2">' + esc(item.kategori || '-') + '</div>' +
          (isKol ? '<div class="small text-muted">Pengarang / Tahun</div><div class="fw-semibold mb-2">' + esc(item.pengarang || '-') + ' (' + esc(item.tahun || '-') + ')</div>' : '') +
          '<div class="row g-2 mb-2"><div class="col-6"><div class="small text-muted">Ketersediaan Stok</div><div>' + stokBadgeHtml + '</div></div><div class="col-6"><div class="small text-muted">Lokasi Simpan</div><div class="fw-semibold">' + esc(item.lokasi_simpan || '-') + '</div></div></div>' +
          '<div class="p-2 bg-white rounded-3 border text-center mt-2"><svg id="invPrevBarcodeSvg" style="max-width:100%;height:auto;"></svg></div>' +
        '</div>' +
      '</div>' + damageHtml;

    if (win.JsBarcode) {
      try {
        win.JsBarcode('#invPrevBarcodeSvg', String(kode || 'INV'), { format: 'CODE128', width: 1.4, height: 38, displayValue: true, fontSize: 11, margin: 2 });
      } catch (e) {}
    }
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalInvPreview')).show();
  };

  // =========================================================================
  // 11. DOCUMENT READER SOP & MODUL (ITEMS #11 & #12) + GALERI LAB 5 FOTO (ITEM #15)
  // =========================================================================

  function toEmbedDocUrl(rawUrl) {
    var u = String(rawUrl || '').trim();
    if (!u) return '';
    // Google Drive file link -> /preview
    var mDrive = u.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (mDrive) return 'https://drive.google.com/file/d/' + mDrive[1] + '/preview';
    var mId = u.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
    if (mId) return 'https://drive.google.com/file/d/' + mId[1] + '/preview';
    // Google Docs / Slides / Sheets -> /preview
    var mDocs = u.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/);
    if (mDocs) return 'https://docs.google.com/' + mDocs[1] + '/d/' + mDocs[2] + '/preview';
    // PDF eksternal lainnya -> Google Docs Viewer agar dapat dibaca inline di semua browser/HP
    if (/\.pdf(\?|$)/i.test(u)) {
      return 'https://docs.google.com/gview?embedded=true&url=' + encodeURIComponent(u);
    }
    return u;
  }

  var docReaderBound = false;
  win.openDocReaderModal = function (title, sub, fileUrl) {
    var modalEl = document.getElementById('modalDocReader');
    var frame = document.getElementById('docReaderFrame');
    var dlBtn = document.getElementById('docReaderDownloadBtn');
    document.getElementById('docReaderTitle').textContent = title || 'Pratinjau Dokumen';
    document.getElementById('docReaderSub').textContent = sub || '';
    if (dlBtn) dlBtn.href = fileUrl || '#';
    if (frame) frame.src = toEmbedDocUrl(fileUrl);

    if (modalEl && !docReaderBound) {
      docReaderBound = true;
      modalEl.addEventListener('hidden.bs.modal', function () {
        if (frame) frame.src = 'about:blank';
      });
    }
    win.bootstrap.Modal.getOrCreateInstance(modalEl).show();
  };

  // --- Admin Editor Galeri Maks. 5 Foto Laboratorium (Item #15) ---
  function getLabGalleryArray() {
    try {
      var arr = JSON.parse((document.getElementById('labGambarJson') || {}).value || '[]');
      return Array.isArray(arr) ? arr.filter(Boolean).slice(0, 5) : [];
    } catch (e) { return []; }
  }

  win.renderLabGalleryEdit = function () {
    var box = document.getElementById('labGalleryEditList');
    if (!box) return;
    var arr = getLabGalleryArray();
    if (!arr.length) {
      box.innerHTML = '<div class="small text-muted fst-italic">Belum ada foto ruangan (maks. 5 foto untuk galeri slider halaman depan).</div>';
      return;
    }
    box.innerHTML = arr.map(function (url, idx) {
      return '<div class="lab-thumb-item">' +
        '<img src="' + esc(url) + '" alt="Foto Lab ' + (idx + 1) + '" />' +
        '<button type="button" class="lab-thumb-del" title="Hapus Foto" onclick="removeLabGalleryPhoto(' + idx + ')"><i class="fas fa-times"></i></button>' +
      '</div>';
    }).join('') + '<div class="w-100 small text-muted">' + arr.length + ' / 5 foto terpasang.</div>';
  };

  win.triggerLabGalleryUpload = function () {
    var arr = getLabGalleryArray();
    if (arr.length >= 5) {
      toast('Maksimal 5 foto per ruang laboratorium. Hapus salah satu foto untuk mengganti.', 'warning');
      return;
    }
    win.triggerMediaUpload('lab_foto', '', '', false, function (res) {
      var cur = getLabGalleryArray();
      if (cur.length < 5 && res && res.thumbnailUrl) {
        cur.push(res.thumbnailUrl);
        document.getElementById('labGambarJson').value = JSON.stringify(cur);
        win.renderLabGalleryEdit();
      }
    });
  };

  win.removeLabGalleryPhoto = function (idx) {
    var arr = getLabGalleryArray();
    arr.splice(idx, 1);
    document.getElementById('labGambarJson').value = JSON.stringify(arr);
    win.renderLabGalleryEdit();
  };

  // --- Preview Galeri Carousel Geser Ruang Laboratorium (Laman Depan & Backoffice — Item #15) ---
  win.openLabGalleryPreview = function (labId) {
    var st = win.SilabState || {};
    var pool = ((st.cacheLists && st.cacheLists.Laboratorium) || [])
      .concat((st.publicData && st.publicData.lab) || [])
      .concat((st.publicData && st.publicData.allLab) || []);
    var lab = pool.find(function (x) { return String(x.id) === String(labId); });
    if (!lab) return;

    var imgs = win.parseLabImages ? win.parseLabImages(lab) : [];
    document.getElementById('labGalTitle').innerHTML = '<i class="fas fa-door-open text-primary me-2"></i>' + esc(lab.nama);
    document.getElementById('labGalSub').textContent = (lab.lokasi || '-') + ' · Kapasitas ' + (lab.kapasitas || '-') + ' orang · PIC: ' + (lab.pic || '-');

    var body = document.getElementById('labGalBody');
    var descHtml = lab.deskripsi ? '<div class="alert alert-light border small mt-3 mb-0"><b>Deskripsi Fasilitas:</b> ' + esc(lab.deskripsi) + '</div>' : '';

    if (!imgs.length) {
      body.innerHTML = '<div class="text-center py-5 rounded-4 bg-body-tertiary border"><i class="fas fa-images fa-3x text-primary opacity-25 mb-2"></i><h6 class="fw-bold mb-1">Belum Ada Foto Ruang Laboratorium</h6><p class="small text-muted mb-0">Admin dapat menambahkan hingga 5 foto ruang laboratorium melalui menu Data Laboratorium.</p></div>' + descHtml;
    } else {
      var indicators = imgs.length > 1
        ? '<div class="carousel-indicators">' + imgs.map(function (_, i) {
            return '<button type="button" data-bs-target="#labPhotoCarousel" data-bs-slide-to="' + i + '"' + (i === 0 ? ' class="active"' : '') + '></button>';
          }).join('') + '</div>'
        : '';
      var slides = imgs.map(function (u, i) {
        return '<div class="carousel-item' + (i === 0 ? ' active' : '') + '">' +
          '<img src="' + esc(u) + '" class="lab-carousel-img d-block w-100" alt="Foto ' + (i + 1) + ' ' + esc(lab.nama) + '" />' +
          '<div class="text-center small text-muted mt-2">Foto ' + (i + 1) + ' dari ' + imgs.length + ' · Geser atau klik panah untuk melihat foto lainnya</div>' +
        '</div>';
      }).join('');
      var controls = imgs.length > 1
        ? '<button class="carousel-control-prev" type="button" data-bs-target="#labPhotoCarousel" data-bs-slide="prev"><span class="carousel-control-prev-icon bg-dark bg-opacity-50 rounded-circle p-3"></span></button>' +
          '<button class="carousel-control-next" type="button" data-bs-target="#labPhotoCarousel" data-bs-slide="next"><span class="carousel-control-next-icon bg-dark bg-opacity-50 rounded-circle p-3"></span></button>'
        : '';
      var thumbs = imgs.length > 1
        ? '<div class="d-flex justify-content-center gap-2 mt-3 flex-wrap">' + imgs.map(function (u, i) {
            return '<img src="' + esc(u) + '" style="width:68px;height:48px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid var(--border-subtle);" data-bs-target="#labPhotoCarousel" data-bs-slide-to="' + i + '" alt="Thumb ' + (i + 1) + '" />';
          }).join('') + '</div>'
        : '';

      body.innerHTML = '<div id="labPhotoCarousel" class="carousel slide" data-bs-touch="true">' + indicators + '<div class="carousel-inner">' + slides + '</div>' + controls + '</div>' + thumbs + descHtml;
    }

    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalLabGallery')).show();
  };

  // =========================================================================
  // 11. MODUL PRESENSI KUNJUNGAN LABORATORIUM (GPS + KAMERA LANGSUNG — v2.3.0)
  // =========================================================================

  function haversineMeters(lat1, lon1, lat2, lon2) {
    var R = 6371e3;
    var p1 = Number(lat1) * Math.PI / 180;
    var p2 = Number(lat2) * Math.PI / 180;
    var dp = (Number(lat2) - Number(lat1)) * Math.PI / 180;
    var dl = (Number(lon2) - Number(lon1)) * Math.PI / 180;
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) +
      Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function startPresensiClock() {
    var tick = function () {
      var now = new Date();
      var pad = function (n) { return String(n).padStart(2, '0'); };
      var hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      var bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      var clk = document.getElementById('presLiveClock');
      var dt = document.getElementById('presLiveDate');
      if (clk) clk.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
      if (dt) dt.textContent = hari[now.getDay()] + ', ' + now.getDate() + ' ' + bln[now.getMonth()] + ' ' + now.getFullYear();
    };
    tick();
    if (ModState.presClockTimer) clearInterval(ModState.presClockTimer);
    ModState.presClockTimer = setInterval(tick, 1000);
  }

  win.stopPresensiClock = function () {
    if (ModState.presClockTimer) {
      clearInterval(ModState.presClockTimer);
      ModState.presClockTimer = null;
    }
  };

  win.stopPresensiCamera = function () {
    if (ModState.presCameraStream) {
      try {
        ModState.presCameraStream.getTracks().forEach(function (t) { t.stop(); });
      } catch (e) {}
      ModState.presCameraStream = null;
    }
    var video = document.getElementById('presVideo');
    if (video) {
      try { video.srcObject = null; } catch (e) {}
      video.classList.add('d-none');
    }
    var btnSnap = document.getElementById('btnPresSnap');
    var btnStart = document.getElementById('btnPresStartCam');
    var ph = document.getElementById('presCamPlaceholder');
    if (btnSnap) btnSnap.classList.add('d-none');
    if (!ModState.presPhotoBase64) {
      if (btnStart) btnStart.classList.remove('d-none');
      if (ph) ph.classList.remove('d-none');
    }
  };

  win.switchPresensiTab = function (tabKey) {
    var map = { dash: 'btnTabPresDash', mulai: 'btnTabPresMulai', riwayat: 'btnTabPresRiwayat' };
    var btn = document.getElementById(map[tabKey] || 'btnTabPresDash');
    if (btn && win.bootstrap && win.bootstrap.Tab) {
      win.bootstrap.Tab.getOrCreateInstance(btn).show();
      if (tabKey === 'mulai') win.onOpenPresensiMulaiTab();
      else {
        win.stopPresensiCamera();
        if (tabKey === 'riwayat') win.renderPresensiHistoryTable(false);
      }
    }
  };

  win.openLokasiPresensiFromPresensi = function () {
    if (win.showPage) win.showPage('pengaturan');
    setTimeout(function () {
      var tabBtn = document.querySelector('#page-pengaturan [data-bs-target="#tab-set-lokasi-presensi"]');
      if (tabBtn && win.bootstrap && win.bootstrap.Tab) {
        win.bootstrap.Tab.getOrCreateInstance(tabBtn).show();
      }
      win.loadLokasiPresensiAdmin(true);
    }, 120);
  };

  win.loadPresensiPage = function (force) {
    startPresensiClock();
    Q('presensi.list', {}, { paksa: !!force }).then(function (data) {
      if (!data) return;
      ModState.presensiData = data;
      var dateInp = document.getElementById('presFilterDate');
      var monthInp = document.getElementById('presFilterMonth');
      if (dateInp && !dateInp.value) dateInp.value = data.today || new Date().toISOString().slice(0, 10);
      if (monthInp && !monthInp.value) monthInp.value = data.currentMonth || new Date().toISOString().slice(0, 7);

      var sub = document.getElementById('presPageSubtitle');
      var rTabLbl = document.getElementById('presRiwayatTabLabel');
      var perLabSub = document.getElementById('presPerLabSub');
      if (data.isAdminScope) {
        if (sub) sub.textContent = 'Pantau kehadiran & laporan kunjungan seluruh mahasiswa di laboratorium serta kelola titik GPS.';
        if (rTabLbl) rTabLbl.textContent = 'Laporan & Riwayat Semua Mahasiswa';
        if (perLabSub) perLabSub.textContent = 'Rekapitulasi total kunjungan seluruh mahasiswa ke masing-masing ruang laboratorium.';
      } else {
        if (sub) sub.textContent = 'Catat kehadiran kunjungan laboratorium berbasis verifikasi GPS dan foto kamera langsung.';
        if (rTabLbl) rTabLbl.textContent = 'Riwayat & Cetak Presensi';
        if (perLabSub) perLabSub.textContent = 'Total kunjungan Anda ke masing-masing ruang laboratorium terdaftar.';
      }

      renderPresensiDashboard(data);
      populatePresensiLocationSelectors(data);
      win.renderPresensiHistoryTable(false);
      win.onChangePresensiLokasi();
    }).catch(function (err) { toast(err.message, 'error'); });
  };

  function renderPresensiDashboard(data) {
    var st = (data && data.stats) || {};
    var setT = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
    setT('presStatBulan', st.bulanIni || 0);
    setT('presStatDatang', st.totalDatang || 0);
    setT('presStatPulang', st.totalPulang || 0);
    setT('presStatTotal', st.totalKunjungan || 0);

    var hintEl = document.getElementById('presTodayQuickHint');
    if (hintEl) {
      var todayKeys = Object.keys(data.todayStatusByLab || {});
      if (todayKeys.length) {
        var doneCount = todayKeys.filter(function (k) { return data.todayStatusByLab[k].datang; }).length;
        hintEl.textContent = 'Hari ini Anda telah melakukan presensi di ' + doneCount + ' lokasi laboratorium.';
      } else {
        hintEl.textContent = 'Anda belum melakukan presensi kunjungan lab hari ini.';
      }
    }

    var grid = document.getElementById('presLabSummaryGrid');
    if (!grid) return;
    var list = data.perLab || [];
    if (!list.length) {
      grid.innerHTML = '<div class="col-12"><div class="alert alert-light border small text-center mb-0">Belum ada titik lokasi laboratorium yang diatur Admin.</div></div>';
      return;
    }
    grid.innerHTML = list.map(function (lab) {
      var todayLab = (data.todayStatusByLab && lab.lokasi_id) ? data.todayStatusByLab[lab.lokasi_id] : null;
      var todayBadge = '';
      if (todayLab && todayLab.datang && todayLab.pulang) {
        todayBadge = '<span class="badge bg-success-subtle text-success rounded-pill">Hari ini: Datang &amp; Pulang</span>';
      } else if (todayLab && todayLab.datang) {
        todayBadge = '<span class="badge bg-warning-subtle text-warning-emphasis rounded-pill">Hari ini: Datang (' + esc(String(todayLab.datang).slice(0, 5)) + ')</span>';
      } else {
        todayBadge = '<span class="badge bg-secondary-subtle text-secondary rounded-pill">Belum presensi hari ini</span>';
      }
      return '<div class="col-md-6 col-xl-4">' +
        '<div class="pres-lab-card h-100 d-flex flex-column justify-content-between">' +
          '<div>' +
            '<div class="d-flex align-items-start justify-content-between gap-2 mb-2">' +
              '<div class="fw-bold"><i class="fas fa-flask text-primary me-2"></i>' + esc(lab.nama_lab) + '</div>' +
              '<span class="badge bg-primary rounded-pill">' + (lab.totalKunjungan || 0) + 'x</span>' +
            '</div>' +
            '<div class="small text-muted mb-2">Bulan ini: <b>' + (lab.bulanIni || 0) + ' kunjungan</b> · Datang: <b>' + (lab.datang || 0) + '</b> · Pulang: <b>' + (lab.pulang || 0) + '</b></div>' +
          '</div>' +
          '<div class="d-flex align-items-center justify-content-between gap-2 pt-2 border-top">' +
            todayBadge +
            '<button type="button" class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2" onclick="quickStartPresensiForLab(\'' + esc(lab.lokasi_id || '') + '\')">Presensi</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  win.quickStartPresensiForLab = function (locId) {
    win.switchPresensiTab('mulai');
    var sel = document.getElementById('presLokasiSelect');
    if (sel && locId) {
      sel.value = locId;
      win.onChangePresensiLokasi();
    }
  };

  function populatePresensiLocationSelectors(data) {
    var locs = (data && data.activeLocations) || [];
    var sel = document.getElementById('presLokasiSelect');
    if (sel) {
      var prev = sel.value;
      if (!locs.length) {
        sel.innerHTML = '<option value="">-- Belum ada titik lokasi GPS aktif --</option>';
      } else {
        sel.innerHTML = locs.map(function (l) {
          return '<option value="' + esc(l.id) + '">' + esc(l.nama_lab) + ' (Radius ' + esc(l.radius_m || 100) + ' m)</option>';
        }).join('');
        if (prev && locs.some(function (l) { return String(l.id) === String(prev); })) sel.value = prev;
      }
    }
    var filterLab = document.getElementById('presFilterLab');
    if (filterLab) {
      var prevF = filterLab.value;
      var namesMap = {};
      ((data && data.locations) || []).forEach(function (l) { if (l.nama_lab) namesMap[l.nama_lab] = 1; });
      ((data && data.records) || []).forEach(function (r) { if (r.nama_lab) namesMap[r.nama_lab] = 1; });
      var names = Object.keys(namesMap).sort();
      filterLab.innerHTML = '<option value="">Semua Laboratorium</option>' + names.map(function (nm) {
        return '<option value="' + esc(nm) + '">' + esc(nm) + '</option>';
      }).join('');
      if (prevF && namesMap[prevF]) filterLab.value = prevF;
    }
  }

  function getSelectedPresensiLocation() {
    var sel = document.getElementById('presLokasiSelect');
    var id = sel ? sel.value : '';
    var locs = (ModState.presensiData && ModState.presensiData.activeLocations) || [];
    return locs.find(function (l) { return String(l.id) === String(id); }) || null;
  }

  win.onOpenPresensiMulaiTab = function () {
    win.onChangePresensiLokasi();
    win.startPresensiGPS();
  };

  win.onChangePresensiLokasi = function () {
    var loc = getSelectedPresensiLocation();
    var coordsEl = document.getElementById('presTargetCoords');
    var radEl = document.getElementById('presGpsRadius');
    var tipeSel = document.getElementById('presTipeSelect');
    var tipeInfo = document.getElementById('presTipeInfo');
    var lockEl = document.getElementById('presLockNotice');

    if (!loc) {
      if (coordsEl) coordsEl.textContent = 'Belum ada titik lokasi presensi aktif. Hubungi Super Admin untuk menambahkan koordinat GPS lab.';
      if (radEl) radEl.textContent = '-';
      ModState.presInRange = false;
      win.checkPresensiEligibility();
      return;
    }

    var rad = parseInt(loc.radius_m || 100, 10) || 100;
    if (coordsEl) {
      coordsEl.innerHTML = 'Koordinat target: <code>' + Number(loc.latitude).toFixed(6) + ', ' + Number(loc.longitude).toFixed(6) + '</code>' +
        (loc.keterangan ? ' · ' + esc(loc.keterangan) : '');
    }
    if (radEl) radEl.textContent = rad + ' meter';

    // Sinkronisasi status Datang / Pulang hari ini pada lokasi yang dipilih
    var todayMap = (ModState.presensiData && ModState.presensiData.todayStatusByLab) || {};
    var st = todayMap[loc.id] || { datang: null, pulang: null };
    if (tipeSel) {
      var optDatang = tipeSel.querySelector('option[value="Datang"]');
      var optPulang = tipeSel.querySelector('option[value="Pulang"]');
      if (optDatang) {
        optDatang.disabled = !!st.datang;
        optDatang.textContent = st.datang ? ('Presensi Datang (Sudah tercatat ' + String(st.datang).slice(0, 5) + ')') : 'Presensi Datang (Masuk Lab)';
      }
      if (optPulang) {
        optPulang.disabled = !!st.pulang;
        optPulang.textContent = st.pulang ? ('Presensi Pulang (Sudah tercatat ' + String(st.pulang).slice(0, 5) + ')') : 'Presensi Pulang (Keluar Lab)';
      }
      if (st.datang && !st.pulang) tipeSel.value = 'Pulang';
      else if (!st.datang) tipeSel.value = 'Datang';
    }

    if (lockEl) {
      if (st.datang && st.pulang) {
        lockEl.classList.remove('d-none');
        lockEl.innerHTML = '<i class="fas fa-circle-check me-2"></i>Presensi <b>Datang (' + esc(st.datang) + ')</b> dan <b>Pulang (' + esc(st.pulang) + ')</b> Anda di <b>' + esc(loc.nama_lab) + '</b> hari ini sudah lengkap. Pilih lokasi lab lain jika berpindah ruang.';
      } else {
        lockEl.classList.add('d-none');
      }
    }
    if (tipeInfo) {
      if (st.datang && !st.pulang) tipeInfo.textContent = 'Presensi Datang sudah tercatat (' + st.datang + '). Silakan lakukan Presensi Pulang saat selesai.';
      else if (!st.datang && !st.pulang) tipeInfo.textContent = 'Pilih Datang saat tiba di laboratorium, lalu Pulang sebelum meninggalkan lab.';
      else tipeInfo.textContent = 'Presensi Datang & Pulang pada lokasi ini hari ini sudah lengkap.';
    }

    updateGpsDistanceUI();
    win.checkPresensiEligibility();
  };

  function updateGpsDistanceUI() {
    var loc = getSelectedPresensiLocation();
    var statusEl = document.getElementById('presGpsStatus');
    var distEl = document.getElementById('presGpsDistance');

    if (!ModState.presGpsCoords) {
      ModState.presDistanceM = null;
      ModState.presInRange = false;
      if (distEl) distEl.textContent = '-';
      return;
    }
    if (!loc) {
      ModState.presInRange = false;
      if (distEl) distEl.textContent = '-';
      return;
    }

    var rad = parseInt(loc.radius_m || 100, 10) || 100;
    var dist = Math.round(haversineMeters(
      ModState.presGpsCoords.lat, ModState.presGpsCoords.lng,
      parseFloat(loc.latitude), parseFloat(loc.longitude)
    ));
    ModState.presDistanceM = dist;
    ModState.presInRange = (dist <= rad);

    if (statusEl) {
      statusEl.innerHTML = ModState.presInRange
        ? '<span class="pres-badge-ok"><i class="fas fa-check-circle me-1"></i>GPS Aktif · Dalam Jangkauan</span>'
        : '<span class="pres-badge-warn"><i class="fas fa-triangle-exclamation me-1"></i>GPS Aktif · Di Luar Radius</span>';
    }
    if (distEl) {
      distEl.innerHTML = '<span class="' + (ModState.presInRange ? 'text-success' : 'text-danger') + '">' + dist + ' meter</span>';
    }
  }

  win.startPresensiGPS = function () {
    var statusEl = document.getElementById('presGpsStatus');
    var distEl = document.getElementById('presGpsDistance');
    if (!navigator.geolocation) {
      ModState.presGpsCoords = null;
      ModState.presInRange = false;
      if (statusEl) statusEl.innerHTML = '<span class="pres-badge-warn">Browser tidak mendukung GPS</span>';
      if (distEl) distEl.textContent = '-';
      win.checkPresensiEligibility();
      return;
    }
    if (statusEl) statusEl.innerHTML = '<span class="text-primary"><i class="fas fa-spinner fa-spin me-1"></i>Mencari sinyal GPS...</span>';
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        ModState.presGpsCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: Math.round(pos.coords.accuracy || 0)
        };
        updateGpsDistanceUI();
        win.checkPresensiEligibility();
      },
      function (err) {
        ModState.presGpsCoords = null;
        ModState.presInRange = false;
        var msg = 'Gagal mendapatkan lokasi GPS';
        if (err && err.code === 1) msg = 'Izin lokasi ditolak — aktifkan izin GPS browser';
        else if (err && err.code === 2) msg = 'Sinyal GPS tidak tersedia';
        else if (err && err.code === 3) msg = 'Waktu pencarian GPS habis — coba lagi';
        if (statusEl) statusEl.innerHTML = '<span class="pres-badge-warn">' + esc(msg) + '</span>';
        if (distEl) distEl.textContent = '-';
        win.checkPresensiEligibility();
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  win.startPresensiCamera = function () {
    var errEl = document.getElementById('presCamError');
    var video = document.getElementById('presVideo');
    var ph = document.getElementById('presCamPlaceholder');
    var prev = document.getElementById('presPhotoPreview');
    var btnStart = document.getElementById('btnPresStartCam');
    var btnSnap = document.getElementById('btnPresSnap');
    var btnRetake = document.getElementById('btnPresRetake');
    if (errEl) errEl.classList.add('d-none');

    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
      if (errEl) {
        errEl.textContent = 'Kamera tidak didukung oleh browser ini atau halaman belum menggunakan HTTPS.';
        errEl.classList.remove('d-none');
      }
      return;
    }

    win.stopPresensiCamera();
    ModState.presPhotoBase64 = '';
    if (prev) prev.classList.add('d-none');
    if (btnRetake) btnRetake.classList.add('d-none');

    navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
      audio: false
    }).catch(function () {
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }).then(function (stream) {
      ModState.presCameraStream = stream;
      if (video) {
        video.srcObject = stream;
        video.classList.remove('d-none');
        video.play().catch(function () {});
      }
      if (ph) ph.classList.add('d-none');
      if (btnStart) btnStart.classList.add('d-none');
      if (btnSnap) btnSnap.classList.remove('d-none');
      win.checkPresensiEligibility();
    }).catch(function (err) {
      if (errEl) {
        errEl.textContent = 'Tidak dapat mengakses kamera: ' + (err && err.message ? err.message : 'Pastikan izin kamera diaktifkan di browser.');
        errEl.classList.remove('d-none');
      }
    });
  };

  win.capturePresensiPhoto = function () {
    var video = document.getElementById('presVideo');
    var canvas = document.getElementById('presCanvas');
    var prev = document.getElementById('presPhotoPreview');
    var badge = document.getElementById('presPhotoBadge');
    var btnSnap = document.getElementById('btnPresSnap');
    var btnRetake = document.getElementById('btnPresRetake');
    var btnStart = document.getElementById('btnPresStartCam');

    if (!video || !canvas || !video.videoWidth) {
      toast('Kamera belum siap, tunggu sebentar lalu coba ambil foto lagi.', 'warning');
      return;
    }
    var maxW = 800;
    var scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    var ctx = canvas.getContext('2d');
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    ModState.presPhotoBase64 = canvas.toDataURL('image/jpeg', 0.72);
    win.stopPresensiCamera();
    if (prev) {
      prev.src = ModState.presPhotoBase64;
      prev.classList.remove('d-none');
    }
    if (btnSnap) btnSnap.classList.add('d-none');
    if (btnStart) btnStart.classList.add('d-none');
    if (btnRetake) btnRetake.classList.remove('d-none');
    if (badge) {
      badge.className = 'badge bg-success-subtle text-success rounded-pill';
      badge.innerHTML = '<i class="fas fa-check me-1"></i>Foto Siap';
    }
    win.checkPresensiEligibility();
  };

  win.retakePresensiPhoto = function () {
    ModState.presPhotoBase64 = '';
    var badge = document.getElementById('presPhotoBadge');
    if (badge) {
      badge.className = 'badge bg-primary-subtle text-primary rounded-pill';
      badge.textContent = 'Belum Diambil';
    }
    win.startPresensiCamera();
  };

  win.checkPresensiEligibility = function () {
    var btn = document.getElementById('btnPresSubmit');
    var warn = document.getElementById('presSubmitWarn');
    var loc = getSelectedPresensiLocation();
    var tipeSel = document.getElementById('presTipeSelect');
    var tipe = tipeSel ? tipeSel.value : 'Datang';
    var todayMap = (ModState.presensiData && ModState.presensiData.todayStatusByLab) || {};
    var st = loc ? (todayMap[loc.id] || { datang: null, pulang: null }) : { datang: null, pulang: null };
    var alreadyDone = (tipe === 'Pulang') ? !!st.pulang : !!st.datang;

    var reasons = [];
    if (!loc) reasons.push('Belum ada titik lokasi laboratorium yang dipilih.');
    if (alreadyDone) reasons.push('Presensi ' + tipe + ' untuk lokasi ini hari ini sudah tercatat.');
    if (!ModState.presPhotoBase64) reasons.push('Foto kamera langsung belum diambil.');
    if (!ModState.presGpsCoords) reasons.push('Lokasi GPS perangkat belum terdeteksi.');
    else if (!ModState.presInRange && loc) {
      reasons.push('Jarak Anda (' + ModState.presDistanceM + ' m) melebihi batas izin (' + (loc.radius_m || 100) + ' m).');
    }

    var canSubmit = reasons.length === 0;
    if (btn) btn.disabled = !canSubmit;
    if (warn) {
      if (canSubmit) {
        warn.className = 'alert alert-success small py-2 mb-3';
        warn.innerHTML = '<i class="fas fa-circle-check me-1"></i>Verifikasi foto kamera dan radius GPS valid. Anda siap mengirim presensi <b>' + esc(tipe) + '</b>.';
      } else {
        warn.className = 'alert alert-warning small py-2 mb-3';
        warn.innerHTML = '<i class="fas fa-circle-info me-1"></i>' + esc(reasons.join(' '));
      }
    }
  };

  win.submitPresensiUI = function () {
    var loc = getSelectedPresensiLocation();
    var tipe = (document.getElementById('presTipeSelect') || {}).value || 'Datang';
    var catatan = ((document.getElementById('presCatatan') || {}).value || '').trim();
    if (!loc || !ModState.presPhotoBase64 || !ModState.presGpsCoords || !ModState.presInRange) {
      win.checkPresensiEligibility();
      return;
    }
    var btn = document.getElementById('btnPresSubmit');
    var oldHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Mengunggah foto &amp; mencatat presensi...';
    }

    M('presensi.submit', {
      lokasi_id: loc.id,
      tipe: tipe,
      latitude: ModState.presGpsCoords.lat,
      longitude: ModState.presGpsCoords.lng,
      catatan: catatan,
      fotoBase64: ModState.presPhotoBase64
    }, { sesudah: [['presensi.list', {}]] }).then(function (res) {
      ModState.presPhotoBase64 = '';
      var prev = document.getElementById('presPhotoPreview');
      var ph = document.getElementById('presCamPlaceholder');
      var btnStart = document.getElementById('btnPresStartCam');
      var btnRetake = document.getElementById('btnPresRetake');
      var badge = document.getElementById('presPhotoBadge');
      var catEl = document.getElementById('presCatatan');
      if (prev) { prev.src = ''; prev.classList.add('d-none'); }
      if (ph) ph.classList.remove('d-none');
      if (btnStart) btnStart.classList.remove('d-none');
      if (btnRetake) btnRetake.classList.add('d-none');
      if (badge) { badge.className = 'badge bg-primary-subtle text-primary rounded-pill'; badge.textContent = 'Belum Diambil'; }
      if (catEl) catEl.value = '';

      Swal.fire('Presensi Berhasil!', res.message || 'Kehadiran kunjungan laboratorium telah dicatat.', 'success');
      win.loadPresensiPage(true);
      win.switchPresensiTab('dash');
    }).catch(function (err) {
      Swal.fire('Presensi Gagal', err.message || 'Gagal mencatat presensi.', 'error');
    }).finally(function () {
      if (btn) btn.innerHTML = oldHtml;
      win.checkPresensiEligibility();
    });
  };

  // --- RIWAYAT PRESENSI, FILTER PERIODE & CETAK LAPORAN PDF ---

  win.togglePresensiFilterPeriode = function () {
    var mode = (document.getElementById('presFilterPeriode') || {}).value || 'bulanan';
    var dw = document.getElementById('presFilterDateWrap');
    var mw = document.getElementById('presFilterMonthWrap');
    if (dw) dw.classList.toggle('d-none', mode !== 'harian');
    if (mw) mw.classList.toggle('d-none', mode !== 'bulanan');
  };

  win.resetPresensiFilters = function () {
    var data = ModState.presensiData || {};
    var pSel = document.getElementById('presFilterPeriode');
    var dInp = document.getElementById('presFilterDate');
    var mInp = document.getElementById('presFilterMonth');
    var lSel = document.getElementById('presFilterLab');
    var sInp = document.getElementById('presSearchRiwayat');
    if (pSel) pSel.value = 'bulanan';
    if (dInp) dInp.value = data.today || new Date().toISOString().slice(0, 10);
    if (mInp) mInp.value = data.currentMonth || new Date().toISOString().slice(0, 7);
    if (lSel) lSel.value = '';
    if (sInp) sInp.value = '';
    win.togglePresensiFilterPeriode();
    win.renderPresensiHistoryTable(true);
  };

  function getFilteredGroupedPresensi() {
    var rows = (ModState.presensiData && ModState.presensiData.records) || [];
    var mode = (document.getElementById('presFilterPeriode') || {}).value || 'bulanan';
    var fDate = (document.getElementById('presFilterDate') || {}).value || '';
    var fMonth = (document.getElementById('presFilterMonth') || {}).value || '';
    var fLab = (document.getElementById('presFilterLab') || {}).value || '';
    var q = String((document.getElementById('presSearchRiwayat') || {}).value || '').toLowerCase().trim();

    var filteredRaw = rows.filter(function (r) {
      var tgl = String(r.tanggal || '').slice(0, 10);
      if (mode === 'harian' && fDate && tgl !== fDate) return false;
      if (mode === 'bulanan' && fMonth && tgl.slice(0, 7) !== fMonth) return false;
      if (fLab && String(r.nama_lab || '') !== fLab) return false;
      if (q) {
        var hay = [r.tanggal, r.username, r.nama, r.role, r.nama_lab, r.tipe, r.catatan].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    // Kelompokkan per Tanggal × Username × Laboratorium agar Jam Datang & Jam Pulang tampil rapi sejajar
    var map = {};
    var order = [];
    filteredRaw.forEach(function (r) {
      var key = String(r.tanggal || '').slice(0, 10) + '|' + String(r.username || '').toLowerCase() + '|' + String(r.nama_lab || '');
      if (!map[key]) {
        map[key] = {
          tanggal: String(r.tanggal || '').slice(0, 10),
          username: r.username || '-',
          nama: r.nama || r.username || '-',
          role: r.role || 'Mahasiswa',
          nama_lab: r.nama_lab || '-',
          datang: null,
          pulang: null,
          catatanList: []
        };
        order.push(key);
      }
      if (String(r.tipe || '').toLowerCase() === 'pulang') map[key].pulang = r;
      else map[key].datang = r;
      if (r.catatan && map[key].catatanList.indexOf(r.catatan) === -1) {
        map[key].catatanList.push(r.catatan);
      }
    });

    var grouped = order.map(function (k) { return map[k]; }).sort(function (a, b) {
      return String(b.tanggal).localeCompare(String(a.tanggal));
    });

    var perLab = {};
    grouped.forEach(function (g) {
      perLab[g.nama_lab] = (perLab[g.nama_lab] || 0) + 1;
    });

    var periodLabel = mode === 'harian' ? ('Harian (' + (fDate || '-') + ')')
      : (mode === 'bulanan' ? ('Bulanan (' + (fMonth || '-') + ')') : 'Semua Waktu');

    return {
      grouped: grouped,
      raw: filteredRaw,
      perLab: perLab,
      periodLabel: periodLabel,
      filterLab: fLab
    };
  }

  function renderPresensiSlotCell(rec, colorClass) {
    if (!rec) return '<span class="text-muted small">-</span>';
    var links = [];
    if (rec.foto_url) links.push('<a href="' + esc(rec.foto_url) + '" target="_blank" rel="noopener" class="badge bg-primary-subtle text-primary text-decoration-none"><i class="fas fa-image me-1"></i>Foto</a>');
    if (rec.maps_url) links.push('<a href="' + esc(rec.maps_url) + '" target="_blank" rel="noopener" class="badge bg-secondary-subtle text-secondary text-decoration-none"><i class="fas fa-map-pin me-1"></i>' + esc(rec.jarak_m != null ? rec.jarak_m + 'm' : 'Maps') + '</a>');
    return '<div class="fw-bold ' + colorClass + '">' + esc(String(rec.waktu || '-').slice(0, 8)) + '</div>' +
      (links.length ? '<div class="d-flex flex-wrap gap-1 mt-1">' + links.join('') + '</div>' : '');
  }

  win.renderPresensiHistoryTable = function (resetPage) {
    var tbody = document.getElementById('tblPresensiRiwayat');
    if (!tbody) return;
    var res = getFilteredGroupedPresensi();

    var strip = document.getElementById('presHistorySummaryStrip');
    if (strip) {
      var labPills = Object.keys(res.perLab).map(function (ln) {
        return '<span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-2">' + esc(ln) + ': <b>' + res.perLab[ln] + ' kunjungan</b></span>';
      }).join(' ');
      strip.innerHTML =
        '<div class="d-flex flex-wrap align-items-center gap-2 p-2 px-3 rounded-4 border bg-body-tertiary">' +
          '<span class="badge bg-dark-subtle text-body rounded-pill px-3 py-2"><i class="fas fa-calendar me-1"></i>' + esc(res.periodLabel) + '</span>' +
          '<span class="badge bg-success-subtle text-success rounded-pill px-3 py-2">Total Kunjungan: <b>' + res.grouped.length + '</b></span>' +
          labPills +
        '</div>';
    }

    var pg = win.SilabPager ? win.SilabPager.slice('mod_presensi', res.grouped, {
      defaultSize: 10, containerId: 'pagerPresensi', unit: 'kunjungan',
      resetPage: !!resetPage, renderFn: function () { win.renderPresensiHistoryTable(false); }
    }) : { items: res.grouped };

    tbody.innerHTML = pg.items.length ? pg.items.map(function (g) {
      return '<tr>' +
        '<td class="fw-semibold small text-nowrap">' + esc(g.tanggal) + '</td>' +
        '<td><div class="fw-bold small">' + esc(g.nama) + '</div><div class="small text-muted"><code>' + esc(g.username) + '</code> · ' + esc(g.role) + '</div></td>' +
        '<td class="small fw-semibold">' + esc(g.nama_lab) + '</td>' +
        '<td>' + renderPresensiSlotCell(g.datang, 'text-success') + '</td>' +
        '<td>' + renderPresensiSlotCell(g.pulang, 'text-primary') + '</td>' +
        '<td class="small text-muted">' + esc(g.catatanList.join('; ') || '-') + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">Belum ada data presensi kunjungan pada filter periode ini.</td></tr>';
  };

  win.exportPresensiPdfUI = function () {
    var res = getFilteredGroupedPresensi();
    if (!res.grouped.length) {
      toast('Tidak ada data presensi untuk dicetak pada filter ini.', 'warning');
      return;
    }
    var st = win.SilabState || {};
    var usr = st.user || {};
    var isAdminScope = !!(ModState.presensiData && ModState.presensiData.isAdminScope);

    var labSummaryTxt = Object.keys(res.perLab).map(function (ln) {
      return ln + ' (' + res.perLab[ln] + ' kunjungan)';
    }).join(', ');

    var headers = ['No.', 'Tanggal', 'NIM / Username', 'Nama Pengunjung', 'Laboratorium', 'Datang', 'Pulang', 'Catatan'];
    var bodyRows = res.grouped.map(function (g, i) {
      var dStr = g.datang ? (String(g.datang.waktu || '-').slice(0, 8) + (g.datang.jarak_m != null ? ' (' + g.datang.jarak_m + 'm)' : '')) : '-';
      var pStr = g.pulang ? (String(g.pulang.waktu || '-').slice(0, 8) + (g.pulang.jarak_m != null ? ' (' + g.pulang.jarak_m + 'm)' : '')) : '-';
      return [
        String(i + 1), g.tanggal, g.username, g.nama, g.nama_lab, dStr, pStr, g.catatanList.join('; ') || '-'
      ];
    });

    var metaLines = [
      'Periode Laporan    : ' + res.periodLabel + (res.filterLab ? (' — Filter Lab: ' + res.filterLab) : ''),
      isAdminScope
        ? 'Cakupan Data       : Seluruh Kunjungan Mahasiswa & Sivitas Laboratorium'
        : ('Nama / Identitas   : ' + (usr.fullname || usr.username || '-') + ' (' + (usr.username || '-') + ' · ' + (usr.role || 'Mahasiswa') + ')'),
      'Total Kunjungan    : ' + res.grouped.length + ' sesi kunjungan' + (labSummaryTxt ? (' | Rincian: ' + labSummaryTxt) : ''),
      'Tanggal Cetak      : ' + formatTglIndoClient(new Date())
    ];

    generateFormalKopPdf({
      judul: isAdminScope
        ? 'LAPORAN PRESENSI & KUNJUNGAN MAHASISWA LABORATORIUM'
        : 'LAPORAN RIWAYAT PRESENSI KUNJUNGAN LABORATORIUM',
      orient: 'landscape',
      metaLines: metaLines,
      intro: 'Berikut disampaikan rekapitulasi presensi kehadiran kunjungan laboratorium terverifikasi koordinat GPS dan foto kamera langsung pada ' + ((st.settings && st.settings.judul) || 'Laboratorium Prodi IPII UIN Antasari') + ':',
      headers: headers,
      bodyRows: bodyRows,
      fileBase: 'SILabIPII_Presensi_Lab_' + new Date().toISOString().slice(0, 10)
    });
  };

  // --- ADMIN PENGATURAN TITIK LOKASI GPS PRESENSI (v2.3.0) ---

  win.loadLokasiPresensiAdmin = function (force) {
    Q('presensi.locations', {}, { paksa: !!force }).then(function (rows) {
      ModState.presensiAdminLocs = rows || [];
      renderLokasiPresensiAdminTable(false);
    }).catch(function (err) { toast(err.message, 'error'); });

    // Isi datalist saran nama laboratorium dari tabel Laboratorium
    var dl = document.getElementById('labNameSuggestions');
    if (dl) {
      Q('data.list', { sheet: 'Laboratorium' }, { paksa: false }).then(function (labs) {
        dl.innerHTML = (labs || []).map(function (l) {
          return '<option value="' + esc(l.nama) + '"></option>';
        }).join('');
      }).catch(function () {});
    }
  };

  function renderLokasiPresensiAdminTable(resetPage) {
    var tbody = document.getElementById('tblLokasiPresensi');
    if (!tbody) return;
    var rows = ModState.presensiAdminLocs || [];
    var pg = win.SilabPager ? win.SilabPager.slice('mod_loc_pres', rows, {
      defaultSize: 10, containerId: 'pagerLokasiPresensi', unit: 'titik',
      resetPage: !!resetPage, renderFn: function () { renderLokasiPresensiAdminTable(false); }
    }) : { items: rows };

    tbody.innerHTML = pg.items.length ? pg.items.map(function (l) {
      var aktif = String(l.aktif || 'YA').toUpperCase() !== 'TIDAK';
      var mapUrl = 'https://www.google.com/maps?q=' + encodeURIComponent(l.latitude + ',' + l.longitude);
      return '<tr>' +
        '<td><div class="fw-bold small">' + esc(l.nama_lab) + '</div><div class="small text-muted">' + esc(l.keterangan || '-') + '</div></td>' +
        '<td class="small font-monospace"><a href="' + mapUrl + '" target="_blank" rel="noopener" class="text-decoration-none">' + Number(l.latitude).toFixed(6) + ', ' + Number(l.longitude).toFixed(6) + ' <i class="fas fa-arrow-up-right-from-square ms-1"></i></a></td>' +
        '<td class="small fw-semibold">' + esc(l.radius_m || 100) + ' m</td>' +
        '<td><span class="badge ' + (aktif ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary') + ' rounded-pill">' + (aktif ? 'Aktif' : 'Nonaktif') + '</span></td>' +
        '<td class="text-nowrap">' +
          '<button type="button" class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2 me-1" onclick="editLokasiPresensiUI(\'' + esc(l.id) + '\')"><i class="fas fa-pen"></i></button>' +
          '<button type="button" class="btn btn-sm btn-outline-danger rounded-pill py-0 px-2" onclick="deleteLokasiPresensiUI(\'' + esc(l.id) + '\')"><i class="fas fa-trash"></i></button>' +
        '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-4">Belum ada titik koordinat GPS laboratorium. Tambahkan melalui form di samping.</td></tr>';
  }

  win.editLokasiPresensiUI = function (id) {
    var l = (ModState.presensiAdminLocs || []).find(function (x) { return String(x.id) === String(id); });
    if (!l) return;
    document.getElementById('locPresId').value = l.id || '';
    document.getElementById('locPresNama').value = l.nama_lab || '';
    document.getElementById('locPresLat').value = l.latitude || '';
    document.getElementById('locPresLng').value = l.longitude || '';
    document.getElementById('locPresRadius').value = l.radius_m || 100;
    document.getElementById('locPresAktif').value = String(l.aktif || 'YA').toUpperCase() === 'TIDAK' ? 'TIDAK' : 'YA';
    document.getElementById('locPresKet').value = l.keterangan || '';
    toast('Mode edit titik GPS: ' + l.nama_lab, 'info');
  };

  win.resetLokasiPresensiForm = function () {
    var f = document.getElementById('formLokasiPresensi');
    if (f) f.reset();
    var idEl = document.getElementById('locPresId'); if (idEl) idEl.value = '';
    var rEl = document.getElementById('locPresRadius'); if (rEl) rEl.value = '100';
    var aEl = document.getElementById('locPresAktif'); if (aEl) aEl.value = 'YA';
  };

  win.getCurrentGpsForAdmin = function () {
    if (!navigator.geolocation) {
      toast('Perangkat/browser ini tidak mendukung Geolocation GPS.', 'warning');
      return;
    }
    toast('Mengambil koordinat GPS perangkat saat ini...', 'info');
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        var latEl = document.getElementById('locPresLat');
        var lngEl = document.getElementById('locPresLng');
        if (latEl) latEl.value = pos.coords.latitude.toFixed(6);
        if (lngEl) lngEl.value = pos.coords.longitude.toFixed(6);
        toast('Koordinat GPS terisi otomatis (akurasi ±' + Math.round(pos.coords.accuracy || 0) + ' m)!', 'success');
      },
      function (err) {
        Swal.fire('Gagal Ambil GPS', (err && err.message) || 'Pastikan izin lokasi browser aktif.', 'error');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  win.saveLokasiPresensiUI = function () {
    var payload = {
      id: (document.getElementById('locPresId') || {}).value || '',
      nama_lab: ((document.getElementById('locPresNama') || {}).value || '').trim(),
      latitude: (document.getElementById('locPresLat') || {}).value,
      longitude: (document.getElementById('locPresLng') || {}).value,
      radius_m: (document.getElementById('locPresRadius') || {}).value || 100,
      aktif: (document.getElementById('locPresAktif') || {}).value || 'YA',
      keterangan: ((document.getElementById('locPresKet') || {}).value || '').trim()
    };
    M('presensi.saveLocation', payload, { sesudah: [['presensi.locations', {}]] }).then(function (res) {
      toast(res.message || 'Titik lokasi presensi disimpan!');
      win.resetLokasiPresensiForm();
      win.loadLokasiPresensiAdmin(true);
    }).catch(function (err) { Swal.fire('Gagal Menyimpan', err.message, 'error'); });
  };

  win.deleteLokasiPresensiUI = function (id) {
    Swal.fire({
      title: 'Hapus Titik Lokasi GPS?',
      text: 'Riwayat presensi lama tetap tersimpan aman di database.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal'
    }).then(function (r) {
      if (!r.isConfirmed) return;
      M('presensi.deleteLocation', { id: id }).then(function (res) {
        toast(res.message || 'Titik lokasi dihapus.');
        win.loadLokasiPresensiAdmin(true);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    });
  };
})(window);
