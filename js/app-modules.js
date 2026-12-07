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
    analyticsData: null,
    chartTrend: null,
    chartCert: null,
    currentStrukData: null,
    currentStrukOps: null,
    currentBuktiUrl: '',
    strukTemplateActive: null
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

  win.renderCertEventsTable = function () {
    var q = String((document.getElementById('searchCertEvent') || {}).value || '').toLowerCase();
    var st = String((document.getElementById('filterCertStatus') || {}).value || '');
    var rows = (ModState.certEvents || []).filter(function (ev) {
      return (!q || String(ev.nama_kegiatan).toLowerCase().indexOf(q) !== -1 || String(ev.tema_kegiatan).toLowerCase().indexOf(q) !== -1) &&
        (!st || ev.status === st);
    });

    var tbody = document.getElementById('tblCertEvents');
    if (!tbody) return;
    tbody.innerHTML = rows.length ? rows.map(function (ev) {
      var s = ev.stats || { total: 0, terbit: 0, pending: 0 };
      var pct = s.total > 0 ? Math.round((s.terbit / s.total) * 100) : 0;
      var tplBadge = ev.jenis_template === 'DOCS'
        ? '<span class="badge rounded-pill pill-inuse">Google Docs</span>'
        : '<span class="badge rounded-pill pill-pending">Google Slides</span>';
      var asetDots =
        '<span class="badge ' + (ev.aset_logo_id ? 'bg-success' : 'bg-secondary-subtle text-muted') + ' me-1">Logo</span>' +
        '<span class="badge ' + (ev.aset_ttd_id ? 'bg-success' : 'bg-secondary-subtle text-muted') + ' me-1">TTD</span>' +
        '<span class="badge ' + (ev.aset_bg_id ? 'bg-success' : 'bg-secondary-subtle text-muted') + '">BG</span>';
      return '<tr>' +
        '<td><b>' + esc(ev.nama_kegiatan) + '</b><div class="small text-muted">' + esc(ev.tema_kegiatan) + '</div></td>' +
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

    if (id) {
      var ev = ModState.certEvents.find(function (x) { return x.id === id; });
      if (ev) {
        document.getElementById('modalCertEventTitle').innerHTML = '<i class="fas fa-award text-primary me-2"></i>Edit Kegiatan E-Sertifikat';
        document.getElementById('ceId').value = ev.id;
        document.getElementById('ceNama').value = ev.nama_kegiatan || '';
        document.getElementById('ceTema').value = ev.tema_kegiatan || '';
        document.getElementById('ceTanggal').value = ev.tanggal || '';
        document.getElementById('ceLokasi').value = ev.lokasi_penyelenggara || '';
        document.getElementById('ceFormatNomor').value = ev.format_nomor || '{{urut}}/SILAB-IPII/{{bulan_romawi}}/{{tahun}}';
        document.getElementById('ceJenisTemplate').value = ev.jenis_template || 'SLIDES';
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
    }
    win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalCertEvent')).show();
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
    var val = function (id) { return document.getElementById(id).value.trim(); };
    var payload = {
      id: val('ceId'),
      nama_kegiatan: val('ceNama'),
      tema_kegiatan: val('ceTema'),
      tanggal: val('ceTanggal'),
      lokasi_penyelenggara: val('ceLokasi'),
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

  function renderCertParticipantsTable() {
    var tbody = document.getElementById('tblCertParticipants');
    var list = ModState.activeParticipants || [];
    tbody.innerHTML = list.length ? list.map(function (p) {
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

  win.openVerifyLanding = function (prefillToken) {
    document.getElementById('loginPage').classList.add('d-none');
    document.getElementById('mainApp').classList.add('d-none');
    document.getElementById('verifyLandingPage').classList.remove('d-none');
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
    try { history.replaceState(null, '', window.location.pathname); } catch (e) {}
    document.getElementById('verifyLandingPage').classList.add('d-none');
    if (win.SilabState && win.SilabState.token) {
      document.getElementById('mainApp').classList.remove('d-none');
    } else {
      win.showLoginPortal();
    }
  };

  win.runPublicVerify = function (rawCode, targetElId) {
    var code = String(rawCode || '').trim();
    var target = document.getElementById(targetElId);
    if (!code || !target) return;
    target.innerHTML = '<div class="silab-skeleton" style="height:120px;"></div>';

    var isBukti = /^BP-/i.test(code);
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
          '<div class="card p-3 bg-body-tertiary"><div class="row g-2 small"><div class="col-6"><span class="text-muted">Kode Bukti</span><div class="fw-bold font-monospace">' + esc(res.kode_bukti) + '</div></div><div class="col-6"><span class="text-muted">Status</span><div>' + win.statusBadge(res.status) + '</div></div><div class="col-6"><span class="text-muted">Jenis</span><div class="fw-semibold">' + esc(res.jenis) + '</div></div><div class="col-6"><span class="text-muted">Peminjam</span><div class="fw-semibold">' + esc(res.peminjam) + '</div></div><div class="col-12"><span class="text-muted">Item / Ruang &amp; Jadwal</span><div class="fw-bold">' + esc(res.item) + ' (' + esc(res.jadwal) + ')</div></div></div></div>';
        return;
      }

      if (res.status === 'VALID') {
        var qrSvg = win.StrukEngine ? win.StrukEngine.makeQrSvg(buildLocalVerifyUrl(res.token)) : '';
        target.innerHTML =
          '<div class="verify-status-banner valid mb-3"><i class="fas fa-circle-check fa-2x"></i><div><b>E-SERTIFIKAT TERVERIFIKASI RESMI</b><div class="small">Tercatat sah pada database Laboratorium Prodi IPII UIN Antasari · Integritas HMAC Valid.</div></div></div>' +
          '<div class="card p-3 bg-body-tertiary">' +
            '<div class="row g-3 align-items-center">' +
              '<div class="col-md-8">' +
                '<div class="small text-muted">Nama Peserta</div><h5 class="fw-bold mb-2">' + esc(res.nama_peserta) + ' <span class="badge rounded-pill pill-inuse ms-1">' + esc(res.peran_peserta) + '</span></h5>' +
                '<div class="small text-muted">Nama Kegiatan</div><div class="fw-semibold mb-2">' + esc(res.nama_kegiatan) + '</div>' +
                '<div class="small text-muted">Tema Kegiatan</div><div class="small mb-2">' + esc(res.tema_kegiatan) + '</div>' +
                '<div class="row g-2 small"><div class="col-6"><span class="text-muted">Tanggal:</span><br><b>' + esc(res.tanggal) + '</b></div><div class="col-6"><span class="text-muted">Nomor Sertifikat:</span><br><code>' + esc(res.nomor_sertifikat) + '</code></div></div>' +
              '</div>' +
              '<div class="col-md-4 text-center"><div class="struk-qr">' + qrSvg + '</div><div class="small font-monospace text-muted">' + esc(res.token) + '</div></div>' +
            '</div>' +
            (res.izin_unduh_publik && res.pdf_url ? '<div class="mt-3 pt-3 border-top d-flex gap-2 flex-wrap"><a href="' + esc(res.pdf_url) + '" target="_blank" rel="noopener" class="btn btn-uin flex-grow-1"><i class="fas fa-file-pdf me-2"></i>Lihat / Unduh E-Sertifikat (PDF)</a></div>' : '') +
          '</div>';
      } else if (res.status === 'DICABUT') {
        target.innerHTML = '<div class="verify-status-banner revoked"><i class="fas fa-ban fa-2x"></i><div><b>E-SERTIFIKAT TELAH DICABUT</b><div class="small">Nomor: <code>' + esc(res.nomor_sertifikat) + '</code> · Peserta: <b>' + esc(res.nama_peserta) + '</b><br>Catatan: ' + esc(res.catatan_cabut) + '</div></div></div>';
      } else {
        target.innerHTML = '<div class="verify-status-banner notfound"><i class="fas fa-triangle-exclamation fa-2x"></i><div><b>TOKEN TIDAK DITEMUKAN</b><div class="small">' + esc(res.message || 'Pastikan kode token atau QR sesuai dengan sertifikat resmi SILabIPII.') + '</div></div></div>';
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
      PesertaSertifikat: ['nama_peserta', 'peran_peserta', 'nomor_sertifikat', 'token_validasi', 'status_terbit', 'published_at'],
      KegiatanLab: ['tanggal', 'mata_kuliah', 'dosen_asisten', 'topik_praktikum']
    };
    return { ds: ds, cols: colMap[ds] || [], rows: filtered };
  }

  win.renderReportPreviewTable = function () {
    var d = getFilteredReportRows();
    document.getElementById('reportRowCount').textContent = d.rows.length;
    document.getElementById('reportTableHead').innerHTML = '<tr>' + d.cols.map(function (c) { return '<th>' + esc(c.replace(/_/g, ' ').toUpperCase()) + '</th>'; }).join('') + '</tr>';
    document.getElementById('reportTableBody').innerHTML = d.rows.length ? d.rows.slice(0, 100).map(function (r) {
      return '<tr>' + d.cols.map(function (c) { return '<td class="small">' + esc(r[c] || '-') + '</td>'; }).join('') + '</tr>';
    }).join('') : '<tr><td colspan="' + Math.max(1, d.cols.length) + '" class="text-center text-muted py-4">Tidak ada data pada periode filter ini.</td></tr>';
  };

  win.exportAnalyticsData = function (format) {
    var d = getFilteredReportRows();
    if (!d.rows.length) { toast('Tidak ada data untuk diunduh pada periode ini.', 'warning'); return; }
    var period = (document.getElementById('filterType') || {}).value || 'bulan';
    var fileBase = 'SILabIPII_' + d.ds + '_' + period + '_' + new Date().toISOString().slice(0, 10);
    var matrix = [d.cols.map(function (c) { return c.toUpperCase(); })].concat(d.rows.map(function (r) {
      return d.cols.map(function (c) { return r[c] == null ? '' : String(r[c]); });
    }));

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
    } else if (format === 'pdf' && win.jspdf && win.jspdf.jsPDF) {
      var doc = new win.jspdf.jsPDF({ orientation: 'landscape' });
      doc.setFontSize(14); doc.text('Laporan ' + d.ds + ' — SILabIPII Prodi IPII UIN Antasari', 14, 15);
      doc.setFontSize(9); doc.text('Periode: ' + ((ModState.analyticsData && ModState.analyticsData.range) ? (ModState.analyticsData.range.start + ' s/d ' + ModState.analyticsData.range.end) : period), 14, 21);
      doc.autoTable({ head: [matrix[0]], body: matrix.slice(1), startY: 26, styles: { fontSize: 8 } });
      doc.save(fileBase + '.pdf');
      toast('Laporan PDF berhasil diunduh!');
    }
  };

  // =========================================================================
  // 4. CETAK STRUK BUKTI PEMINJAMAN THERMAL 58/80mm (gas-struk-resi-printer)
  // =========================================================================

  win.openBuktiStruk = function (sheet, id) {
    M('bukti.payload', { sheet: sheet, id: id }).then(function (res) {
      var tpls = (win.SilabState.bootData && win.SilabState.bootData.strukTemplates) || [];
      var activeTpl = tpls[0] || { lebar_mm: 58, isi: win.StrukEngine.DEFAULT_TPL };
      ModState.strukTemplateActive = activeTpl;
      ModState.currentStrukData = res.dataStruk;
      ModState.currentBuktiUrl = res.url_verifikasi;
      ModState.currentStrukOps = win.StrukEngine.parseLines(activeTpl.isi, res.dataStruk, activeTpl.lebar_mm);
      document.getElementById('strukModalStage').innerHTML = win.StrukEngine.renderHtml(ModState.currentStrukOps, activeTpl.lebar_mm);
      win.bootstrap.Modal.getOrCreateInstance(document.getElementById('modalStrukPreview')).show();
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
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

  win.loadNotifReminderPage = function (force) {
    var opts = { paksa: !!force };
    Promise.all([Q('reminder.preview', {}, opts), Q('notif.queue', {}, opts), Q('crm.list', {}, opts)]).then(function (res) {
      var rem = res[0] || { kandidat: [] };
      var qRows = res[1] || [];
      var crmRows = res[2] || [];

      var br = document.getElementById('badgeReminder'); if (br) br.textContent = (rem.kandidat || []).length;

      document.getElementById('tblReminderKandidat').innerHTML = (rem.kandidat || []).length ? rem.kandidat.map(function (k) {
        var bCls = k.kategori === 'TERLAMBAT' ? 'pill-revoked' : (k.kategori === 'H-0' ? 'pill-pending' : 'pill-inuse');
        return '<tr><td><span class="badge rounded-pill ' + bCls + '">' + esc(k.labelTempo) + '</span></td><td><b>' + esc(k.nama_peminjam) + '</b><div class="small text-muted">' + esc(k.email || 'Tanpa email') + '</div></td><td>' + esc(k.jenis) + ': <b>' + esc(k.item) + '</b></td><td>' + esc(k.jatuh_tempo) + '</td><td>' + (k.sudahDikirim ? '<span class="badge pill-valid">Sudah Diingatkan</span>' : '<span class="badge pill-pending">Siap Kirim</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="text-center text-muted py-4">Tidak ada pinjaman yang jatuh tempo dalam 3 hari ke depan.</td></tr>';

      document.getElementById('tblNotifQueue').innerHTML = qRows.length ? qRows.map(function (n) {
        return '<tr><td class="small">' + esc(n.dibuat_pada) + '</td><td><span class="badge bg-secondary">' + esc(n.kanal) + '</span></td><td class="small"><b>' + esc(n.nama_penerima) + '</b><br>' + esc(n.tujuan) + '</td><td class="small">' + esc(n.subjek || n.event) + '</td><td>' + win.statusBadge(n.status === 'Terkirim' ? 'Aktif' : n.status) + '</td><td class="small text-muted">' + esc(n.respon || '-') + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">Antrean notifikasi masih kosong.</td></tr>';

      document.getElementById('tblCrmKontak').innerHTML = crmRows.length ? crmRows.map(function (c) {
        return '<tr><td><b>' + esc(c.nama) + '</b></td><td class="small">' + esc(c.email || '-') + '</td><td class="small">' + esc(c.no_wa || '-') + '</td><td>' + win.statusBadge(c.segmen) + '</td><td class="small text-muted">' + esc(c.sumber) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="text-center text-muted py-4">Belum ada kontak CRM. Klik <b>Sinkronkan Kontak</b>.</td></tr>';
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

  win.loadAuditLogUI = function (force) {
    Q('audit.list', { limit: 80 }, { paksa: !!force }).then(function (rows) {
      document.getElementById('tblAuditLog').innerHTML = (rows && rows.length) ? rows.map(function (r) {
        var isAlert = /EMERGENCY|FAILED|REVOKE|DENIED/.test(String(r.action || ''));
        return '<tr><td class="small">' + esc(r.timestamp) + '</td><td class="small fw-semibold">' + esc(r.username) + '</td><td><span class="badge rounded-pill ' + (isAlert ? 'pill-revoked' : 'pill-inuse') + '">' + esc(r.action) + '</span></td><td class="small text-muted">' + esc(r.detail) + '</td></tr>';
      }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada catatan audit.</td></tr>';
    });
  };
})(window);
