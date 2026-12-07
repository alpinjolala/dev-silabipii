/**
 * js/app-core.js
 * Inti SPA SILabIPII v2.0.0 (gas-scale-turbo2 + gas-spa-iframe + gas-instant-ux):
 * - Router SPA 0ms anti-reload & anti-breakout iframe (100% aman di Google Sites)
 * - 1-Call Login (_sesudah), 0-Wait F5 Boot Restore, Prefetch Niat (hover/touch), Polling Adaptif
 * - Google OAuth 2.0 Super Admin (GIS) + Login Dosen/Mahasiswa + Pemicu Jalur Darurat Tersembunyi
 * - Portal Publik, Dashboard, Kalender FullCalendar, Lab/Inventaris/Peminjaman/Approval/SOP/Modul/Kegiatan/Users/Settings
 */
(function (win) {
  'use strict';

  var T = win.Turbo;
  var Q = T.Q, M = T.T, SafeStore = T.SafeStore;

  var State = {
    user: null,
    token: '',
    settings: {},
    publicData: {},
    dashStats: null,
    bootData: null,
    currentPage: 'dashboard',
    navSeq: 0,
    googleClientId: '',
    cacheLists: {},
    calendarInst: null,
    lastActivity: Date.now()
  };
  win.SilabState = State;

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  win.escHtml = esc;

  function toast(msg, icon) {
    if (win.Swal) {
      win.Swal.fire({
        toast: true, position: 'top-end', icon: icon || 'success',
        title: msg, showConfirmButton: false, timer: 2400, timerProgressBar: true
      });
    } else {
      alert(msg);
    }
  }
  win.silabToast = toast;

  function updateLatencyBadge(cached) {
    var el = document.getElementById('turboLatencyText');
    if (!el) return;
    var ms = T.API.lastMs || 0;
    el.textContent = cached ? ('Cache 0ms') : ('Live ' + ms + 'ms');
  }

  function copyTextClip(txt) {
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('Disalin: ' + txt.slice(0, 40)); }, function () { fallbackCopy(txt); });
    } else {
      fallbackCopy(txt);
    }
  }
  function fallbackCopy(txt) {
    var ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Tersalin ke clipboard'); } catch (e) {}
    ta.remove();
  }
  win.copyTextClip = copyTextClip;

  // === TEMA GELAP / TERANG (Instan + localStorage) ===
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-bs-theme', theme);
    SafeStore.setL('silab_theme', theme);
    var ic = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    var i1 = document.getElementById('themeIcon'); if (i1) i1.className = ic;
    var i2 = document.getElementById('themeIconLogin'); if (i2) i2.className = ic;
  }
  win.toggleTheme = function () {
    var cur = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(cur);
  };

  win.toggleSidebar = function (force) {
    var sb = document.getElementById('sidebar');
    var ov = document.getElementById('sidebarOverlay');
    if (!sb) return;
    var show = typeof force === 'boolean' ? force : !sb.classList.contains('show');
    sb.classList.toggle('show', show);
    if (ov) ov.classList.toggle('show', show);
  };

  win.togglePassword = function () {
    var inp = document.getElementById('loginPassword');
    var ic = document.getElementById('eyeIconLogin');
    if (!inp) return;
    inp.type = inp.type === 'password' ? 'text' : 'password';
    if (ic) ic.className = inp.type === 'password' ? 'fas fa-eye' : 'fas fa-eye-slash';
  };

  win.openWaAdmin = function () {
    var wa = String((State.settings && State.settings.wa) || '6281234567890').replace(/[^\d]/g, '');
    if (wa.indexOf('0') === 0) wa = '62' + wa.slice(1);
    var url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Halo Admin Laboratorium Prodi IPII UIN Antasari');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // === SESI & F5 ZERO-WAIT RESTORE ===
  var Sesi = {
    simpan: function (token, user) {
      State.token = token;
      State.user = user;
      T.API.token = token;
      SafeStore.setS('silab_token', token);
      SafeStore.setS('silab_user', JSON.stringify(user));
      T.Data.uid = (user && user.username) || 'guest';
    },
    simpanBoot: function (boot) {
      State.bootData = boot;
      SafeStore.setS('silab_boot_' + T.Data.uid, JSON.stringify(boot));
    },
    bootTersimpan: function () {
      try { return JSON.parse(SafeStore.getS('silab_boot_' + T.Data.uid) || 'null'); } catch (e) { return null; }
    },
    hapus: function () {
      T.Data.hapusSemua();
      SafeStore.delS('silab_boot_' + T.Data.uid);
      SafeStore.delS('silab_token');
      SafeStore.delS('silab_user');
      State.token = ''; State.user = null; State.bootData = null; T.API.token = ''; T.Data.uid = 'guest';
    },
    muatDariStorage: function () {
      var tok = SafeStore.getS('silab_token');
      var uRaw = SafeStore.getS('silab_user');
      if (tok && uRaw) {
        try {
          State.token = tok;
          State.user = JSON.parse(uRaw);
          T.API.token = tok;
          T.Data.uid = State.user.username || 'guest';
          return true;
        } catch (e) {}
      }
      return false;
    }
  };
  win.SilabSesi = Sesi;

  T.API.onTokenRefresh = function (newTok) {
    State.token = newTok;
    SafeStore.setS('silab_token', newTok);
  };
  T.API.onAuthExpired = function (msg) {
    Sesi.hapus();
    showLoginPortal();
    toast(msg || 'Sesi berakhir. Silakan login kembali.', 'warning');
  };

  // === DETEKSI RUTE PUBLIK (#verifikasi=... / #bukti=... / #darurat) — 100% AMAN DI IFRAME ===
  function checkHashOrQueryRoute() {
    var hash = String(window.location.hash || '');
    var search = new URLSearchParams(window.location.search || '');

    var verifyToken = search.get('token') || '';
    if (hash.indexOf('#verifikasi=') === 0) verifyToken = decodeURIComponent(hash.slice('#verifikasi='.length));
    else if (hash.indexOf('#verify=') === 0) verifyToken = decodeURIComponent(hash.slice('#verify='.length));

    var buktiCode = '';
    if (hash.indexOf('#bukti=') === 0) buktiCode = decodeURIComponent(hash.slice('#bukti='.length));
    else if (search.get('page') === 'bukti' && search.get('kode')) buktiCode = search.get('kode') + (search.get('sig') ? '.' + search.get('sig') : '');

    if (verifyToken || search.get('page') === 'verifikasi' || hash === '#verifikasi') {
      win.openVerifyLanding(verifyToken);
      return true;
    }
    if (buktiCode) {
      win.openVerifyLanding(buktiCode);
      return true;
    }
    if (hash === '#darurat') {
      setTimeout(openEmergencyModal, 250);
    }
    return false;
  }

  // === PEMICU TERSEMBUNYI JALUR DARURAT (Klik 5x badge v2.0.0 atau Ctrl+Shift+Alt+L) ===
  function initHiddenEmergencyTrigger() {
    var clicks = 0, timer = null;
    var badge = document.getElementById('secretVersionBadge');
    if (badge) {
      badge.addEventListener('click', function () {
        clicks++;
        clearTimeout(timer);
        timer = setTimeout(function () { clicks = 0; }, 1800);
        if (clicks >= 5) {
          clicks = 0;
          openEmergencyModal();
        }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.shiftKey && e.altKey && (e.key === 'L' || e.key === 'l')) {
        e.preventDefault();
        openEmergencyModal();
      }
    });
  }

  function openEmergencyModal() {
    var mEl = document.getElementById('modalEmergencyLogin');
    if (mEl && win.bootstrap) win.bootstrap.Modal.getOrCreateInstance(mEl).show();
  }
  win.openEmergencyModal = openEmergencyModal;

  // === GOOGLE OAUTH 2.0 (GOOGLE IDENTITY SERVICES) ===
  function initGoogleOAuth(clientId) {
    State.googleClientId = clientId || '';
    if (!clientId) return;
    var tries = 0;
    var waitGsi = setInterval(function () {
      tries++;
      if (win.google && win.google.accounts && win.google.accounts.id) {
        clearInterval(waitGsi);
        try {
          win.google.accounts.id.initialize({
            client_id: clientId,
            callback: handleGoogleCredentialResponse,
            ux_mode: 'popup'
          });
          var wrap = document.getElementById('googleBtnRender');
          var fb = document.getElementById('btnGoogleFallback');
          if (wrap) {
            wrap.innerHTML = '';
            win.google.accounts.id.renderButton(wrap, {
              theme: 'outline', size: 'large', shape: 'pill', width: 320, text: 'signin_with'
            });
            if (fb) fb.classList.add('d-none');
          }
        } catch (e) {}
      } else if (tries > 25) {
        clearInterval(waitGsi);
      }
    }, 300);
  }

  win.triggerGoogleSignIn = function () {
    if (!State.googleClientId) {
      Swal.fire({
        icon: 'info',
        title: 'Google OAuth 2.0 Belum Diatur',
        html: 'Kepala Lab dapat mengisi <b>Google OAuth Client ID</b> pada menu <i>Pengaturan → OAuth 2.0 & Darurat</i> setelah masuk pertama kali.'
      });
      return;
    }
    if (win.google && win.google.accounts && win.google.accounts.id) {
      win.google.accounts.id.prompt();
    } else {
      toast('Pustaka Google Sign-In sedang dimuat, coba sesaat lagi.', 'info');
    }
  };

  function handleGoogleCredentialResponse(resp) {
    if (!resp || !resp.credential) return;
    performAuthSuccessFlow(M('auth.google', { idToken: resp.credential }, {
      lengkap: true,
      sesudah: [['auth.boot', {}], ['dashboard.stats', {}]]
    }));
  }

  // === LOGIN 1-PANGGILAN (Internal & Jalur Darurat) ===
  win.handleLogin = function (e) {
    var u = document.getElementById('loginUsername').value.trim();
    var p = document.getElementById('loginPassword').value.trim();
    if (!u || !p) return;
    var btn = document.getElementById('btnLogin');
    if (btn) btn.disabled = true;
    performAuthSuccessFlow(M('auth.login', { username: u, password: p }, {
      lengkap: true,
      sesudah: [['auth.boot', {}], ['dashboard.stats', {}]]
    })).finally(function () { if (btn) btn.disabled = false; });
  };

  win.handleEmergencyLogin = function (e) {
    var u = document.getElementById('emergUsername').value.trim();
    var p = document.getElementById('emergPassword').value.trim();
    var btn = document.getElementById('btnEmergSubmit');
    if (btn) btn.disabled = true;
    performAuthSuccessFlow(M('auth.emergency', { username: u, password: p }, {
      lengkap: true,
      sesudah: [['auth.boot', {}], ['dashboard.stats', {}]]
    })).then(function (ok) {
      if (ok) {
        var mEl = document.getElementById('modalEmergencyLogin');
        if (mEl && win.bootstrap) win.bootstrap.Modal.getOrCreateInstance(mEl).hide();
        document.getElementById('emergPassword').value = '';
      }
    }).finally(function () { if (btn) btn.disabled = false; });
  };

  function performAuthSuccessFlow(promise) {
    return promise.then(function (res) {
      T.Data.hapusSemua();
      Sesi.simpan(res.data.token, res.data.user);
      var boot = res.sesudah && res.sesudah[0] && res.sesudah[0].ok ? res.sesudah[0].data : null;
      var dash = res.sesudah && res.sesudah[1] && res.sesudah[1].ok ? res.sesudah[1].data : null;
      if (boot) Sesi.simpanBoot(boot);
      if (dash) State.dashStats = dash;
      enterMainApp(boot, dash);
      toast('Selamat datang, ' + (res.data.user.fullname || res.data.user.username) + '!');
      return true;
    }).catch(function (err) {
      Swal.fire('Gagal Masuk', err.message || 'Periksa kembali kredensial Anda.', 'error');
      return false;
    });
  }

  win.logout = function () {
    Swal.fire({
      title: 'Keluar Aplikasi?',
      text: 'Sesi Anda akan diakhiri dengan aman.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Ya, Keluar',
      cancelButtonText: 'Batal'
    }).then(function (r) {
      if (!r.isConfirmed) return;
      M('auth.logout', {}, { diam: true }).catch(function () {});
      Sesi.hapus();
      showLoginPortal();
      toast('Berhasil keluar dari sistem.');
    });
  };

  // === PORTAL PUBLIK ===
  function showLoginPortal() {
    document.getElementById('verifyLandingPage').classList.add('d-none');
    document.getElementById('mainApp').classList.add('d-none');
    document.getElementById('loginPage').classList.remove('d-none');
    loadPublicPortal();
  }
  win.showLoginPortal = showLoginPortal;

  function loadPublicPortal(force) {
    if (!T.isConfigured()) {
      openApiConfigModal();
      return;
    }
    T.API.hangatkan('public');
    Q('public.boot', {}, { paksa: !!force }).then(function (d) {
      if (!d) return;
      State.publicData = d;
      State.settings = d.settings || {};
      applySettingsToUI(State.settings);
      if (d.googleClientId) initGoogleOAuth(d.googleClientId);
      renderPublicPortal(d);
    }).catch(function (err) {
      var box = document.getElementById('publicLabContainer');
      if (box) box.innerHTML = '<div class="col-12"><div class="alert alert-warning small">' + esc(err.message) + ' <button class="btn btn-sm btn-outline-primary ms-2" onclick="openApiConfigModal()">Atur URL API</button></div></div>';
    });
  }

  function applySettingsToUI(s) {
    if (!s) return;
    var j = s.judul || 'Lab IPII UIN Antasari';
    var d = s.deskripsi || 'Sistem Informasi & E-Sertifikat Laboratorium';
    ['publicJudul', 'sidebarBrandText'].forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = j; });
    var elD = document.getElementById('publicDeskripsi'); if (elD) elD.textContent = d;

    var logoHtml = (s.logoType === 'image' && s.logoValue)
      ? '<img src="' + esc(s.logoValue) + '" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" />'
      : '<i class="fas ' + esc(s.logoValue || 'fa-flask') + '"></i>';
    var c1 = document.getElementById('publicLogoContainer'); if (c1) c1.innerHTML = logoHtml;
    var c2 = document.getElementById('sidebarBrandIconContainer'); if (c2) c2.innerHTML = logoHtml;
  }

  function renderPublicPortal(d) {
    var certC = document.getElementById('publicCertCount');
    if (certC) certC.textContent = d.certPublishedCount || 0;

    // 1. Lab Status
    var labBox = document.getElementById('publicLabContainer');
    var today = new Date().toISOString().slice(0, 10);
    if (labBox) {
      var labs = d.lab || [];
      labBox.innerHTML = labs.length ? labs.map(function (l) {
        var busy = (d.pinjamLab || []).find(function (p) { return String(p.lab_id).toLowerCase() === String(l.nama).toLowerCase() && String(p.tanggal).slice(0, 10) === today; });
        var badge = busy ? '<span class="badge rounded-pill pill-inuse">Terjadwal Hari Ini</span>' : '<span class="badge rounded-pill pill-valid">Tersedia</span>';
        return '<div class="col-md-6"><div class="portal-card h-100"><div class="d-flex justify-content-between align-items-start mb-2"><h6 class="fw-bold mb-0">' + esc(l.nama) + '</h6>' + badge + '</div><div class="small text-muted"><i class="fas fa-location-dot me-1"></i>' + esc(l.lokasi) + ' · Kapasitas ' + esc(l.kapasitas) + ' org</div><div class="small text-muted mt-1"><i class="fas fa-user-tie me-1"></i>PIC: ' + esc(l.pic) + '</div></div></div>';
      }).join('') : '<div class="col-12 text-center text-muted py-4">Belum ada data ruang laboratorium.</div>';
    }

    // 2. Jadwal Publik
    var jBody = document.getElementById('publicJadwalBody');
    if (jBody) {
      var rows = (d.pinjamLab || []).slice(-25).reverse();
      jBody.innerHTML = rows.length ? rows.map(function (p) {
        return '<tr><td><b>' + esc(p.tanggal) + '</b><div class="small text-muted">' + esc(p.jam_mulai) + ' - ' + esc(p.jam_selesai) + '</div></td><td>' + esc(p.lab_id) + '</td><td>' + esc(p.mata_kuliah) + '<div class="small text-muted">' + esc(p.dosen_asisten) + '</div></td><td><span class="badge rounded-pill pill-valid">Disetujui</span></td></tr>';
      }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada jadwal penggunaan lab terdaftar.</td></tr>';
    }

    // 3. Stok & Dipinjam
    var sBody = document.getElementById('publicStokBody');
    if (sBody) {
      var items = (d.alat || []).map(function (a) {
        var dip = (d.pinjamAlat || []).filter(function (p) { return String(p.barang_id).toLowerCase() === String(a.nama_barang).toLowerCase(); }).reduce(function (s, p) { return s + (parseInt(p.jumlah || 0, 10) || 0); }, 0);
        var sisa = Math.max(0, (parseInt(a.jumlah || 0, 10) || 0) - dip);
        return '<tr><td><b>' + esc(a.nama_barang) + '</b></td><td>Alat · ' + esc(a.kategori) + '</td><td>' + esc(a.jumlah) + ' ' + esc(a.satuan || 'Unit') + '</td><td><span class="badge rounded-pill ' + (sisa > 0 ? 'pill-valid' : 'pill-revoked') + '">Tersedia: ' + sisa + '</span></td></tr>';
      }).concat((d.koleksi || []).map(function (k) {
        var dip = (d.pinjamKoleksi || []).filter(function (p) { return String(p.koleksi_id).toLowerCase() === String(k.judul).toLowerCase(); }).reduce(function (s, p) { return s + (parseInt(p.jumlah || 0, 10) || 0); }, 0);
        var sisa = Math.max(0, (parseInt(k.jumlah || 0, 10) || 0) - dip);
        return '<tr><td><b>' + esc(k.judul) + '</b></td><td>Koleksi · ' + esc(k.kategori) + '</td><td>' + esc(k.jumlah) + ' Eks</td><td><span class="badge rounded-pill ' + (sisa > 0 ? 'pill-valid' : 'pill-revoked') + '">Tersedia: ' + sisa + '</span></td></tr>';
      }));
      sBody.innerHTML = items.length ? items.join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada data stok.</td></tr>';
    }
    var dBody = document.getElementById('publicDipinjamBody');
    if (dBody) {
      var loans = (d.pinjamAlat || []).map(function (p) { return { item: p.barang_id, peminjam: p.nama_peminjam, jml: p.jumlah, kembali: p.tanggal_kembali }; })
        .concat((d.pinjamKoleksi || []).map(function (p) { return { item: p.koleksi_id, peminjam: p.nama_peminjam, jml: p.jumlah, kembali: p.tanggal_kembali }; }));
      dBody.innerHTML = loans.length ? loans.map(function (x) {
        return '<tr><td>' + esc(x.item) + '</td><td>' + esc(x.peminjam) + '</td><td>' + esc(x.jml) + '</td><td><span class="badge rounded-pill pill-pending">' + esc(x.kembali) + '</span></td></tr>';
      }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Tidak ada alat/koleksi yang sedang dipinjam.</td></tr>';
    }

    // 4. SOP & Modul
    var sopL = document.getElementById('publicSopList');
    if (sopL) {
      sopL.innerHTML = (d.sop || []).length ? d.sop.map(function (s) {
        return '<li class="d-flex justify-content-between align-items-center py-2 border-bottom"><div><b>' + esc(s.judul) + '</b><div class="small text-muted">' + esc(s.kategori) + '</div></div><a class="btn btn-sm btn-outline-primary rounded-pill" href="' + esc(s.file) + '" target="_blank" rel="noopener">Unduh</a></li>';
      }).join('') : '<li class="text-muted small py-2">Belum ada dokumen SOP.</li>';
    }
    var modL = document.getElementById('publicModulList');
    if (modL) {
      modL.innerHTML = (d.modul || []).length ? d.modul.map(function (m) {
        return '<li class="d-flex justify-content-between align-items-center py-2 border-bottom"><div><b>' + esc(m.nama_modul) + '</b><div class="small text-muted">' + esc(m.mata_kuliah) + ' · Smt ' + esc(m.semester) + '</div></div><a class="btn btn-sm btn-outline-primary rounded-pill" href="' + esc(m.file) + '" target="_blank" rel="noopener">Unduh</a></li>';
      }).join('') : '<li class="text-muted small py-2">Belum ada modul praktikum.</li>';
    }
  }

  // === MASUK KE BACK OFFICE APP SHELL ===
  function enterMainApp(boot, dash) {
    document.getElementById('verifyLandingPage').classList.add('d-none');
    document.getElementById('loginPage').classList.add('d-none');
    document.getElementById('mainApp').classList.remove('d-none');

    var u = State.user || {};
    var isAdmin = String(u.role || '').toLowerCase() === 'admin';
    document.querySelectorAll('.admin-only').forEach(function (el) { el.classList.toggle('d-none', !isAdmin); });

    var certVault = document.getElementById('certMemberVault');
    var certNavLbl = document.getElementById('navCertLabel');
    if (certVault) certVault.classList.toggle('d-none', isAdmin);
    if (certNavLbl) certNavLbl.textContent = isAdmin ? 'Studio E-Sertifikat' : 'E-Sertifikat Saya';

    var fn = u.fullname || u.username || 'Pengguna';
    ['sidebarUserName', 'topbarUserName', 'dropdownUserFullname', 'dashName'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.textContent = fn;
    });
    var roleLbl = isAdmin ? (u.darurat ? 'Super Admin (Darurat)' : 'Super Admin · Kepala Lab') : (u.role || 'Sivitas IPII');
    ['sidebarUserRole', 'dropdownUserRole'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.textContent = roleLbl;
    });
    var av = document.getElementById('topbarAvatarInitial');
    if (av) av.textContent = fn.charAt(0).toUpperCase();

    if (boot) applyBootToShell(boot);
    if (dash) renderDashboardStats(dash);

    showPage('dashboard', document.querySelector('[data-page="dashboard"]'));

    // Idle Prefetch 3 menu utama per peran (gas-scale-turbo2 §4.4)
    var prefetchList = isAdmin
      ? [['cert.events', {}], ['approval.list', {}], ['analytics.report', { period: 'bulan' }], ['reminder.preview', {}]]
      : [['cert.mine', {}], ['data.list', { sheet: 'PeminjamanLab' }], ['data.list', { sheet: 'SOP' }]];
    T.Data.prefetch(prefetchList, false);
  }

  function applyBootToShell(boot) {
    if (!boot) return;
    State.bootData = boot;
    if (boot.settings) {
      State.settings = boot.settings;
      applySettingsToUI(boot.settings);
    }
    var bp = document.getElementById('badgePending');
    if (bp) bp.textContent = boot.pendingCount || 0;
    var nd = document.getElementById('notifDot');
    if (nd) nd.classList.toggle('d-none', !(boot.pendingCount > 0));
  }

  // === ROUTER SPA INSTAN (0ms switch + Prefetch Niat + Penjaga Seq) ===
  var PAGE_PREFETCH_MAP = {
    dashboard: function () { return [['dashboard.stats', {}]]; },
    jadwal: function () { return [['data.list', { sheet: 'PeminjamanLab' }]]; },
    datalab: function () { return [['data.list', { sheet: 'Laboratorium' }]]; },
    inventaris: function () { return [['data.list', { sheet: 'Inventaris' }], ['data.list', { sheet: 'InventarisKoleksi' }]]; },
    pinjamlab: function () { return [['data.list', { sheet: 'PeminjamanLab' }], ['data.list', { sheet: 'Laboratorium' }]]; },
    pinjamalat: function () { return [['data.list', { sheet: 'PeminjamanAlat' }], ['data.list', { sheet: 'Inventaris' }]]; },
    pinjamkoleksi: function () { return [['data.list', { sheet: 'PeminjamanKoleksi' }], ['data.list', { sheet: 'InventarisKoleksi' }]]; },
    approval: function () { return [['approval.list', {}]]; },
    kegiatan: function () { return [['data.list', { sheet: 'KegiatanLab' }]]; },
    sop: function () { return [['data.list', { sheet: 'SOP' }]]; },
    modul: function () { return [['data.list', { sheet: 'ModulPraktikum' }]]; },
    esertifikat: function () {
      return (State.user && State.user.role === 'Admin') ? [['cert.events', {}]] : [['cert.mine', {}]];
    },
    laporan: function () { return [['analytics.report', { period: (document.getElementById('filterType') || {}).value || 'bulan' }]]; },
    notif: function () { return [['reminder.preview', {}], ['notif.queue', {}], ['crm.list', {}]]; },
    users: function () { return [['data.list', { sheet: 'Users' }]]; },
    pengaturan: function () { return [['security.get', {}], ['struk.list', {}]]; }
  };

  function initIntentPrefetch() {
    var lastHit = {};
    ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        if (!State.token) return;
        var a = e.target.closest && e.target.closest('[data-page]');
        if (!a) return;
        var pg = a.getAttribute('data-page');
        if (!pg || !PAGE_PREFETCH_MAP[pg] || Date.now() - (lastHit[pg] || 0) < 25000) return;
        lastHit[pg] = Date.now();
        T.Data.prefetch(PAGE_PREFETCH_MAP[pg](), true);
      }, { passive: true });
    });
  }

  win.showPage = function (pageId, navEl, forceFresh) {
    State.currentPage = pageId;
    State.navSeq++;
    var mySeq = State.navSeq;

    document.querySelectorAll('.app-page').forEach(function (p) { p.classList.add('d-none'); });
    var target = document.getElementById('page-' + pageId);
    if (target) target.classList.remove('d-none');

    document.querySelectorAll('#sidebarNavList .nav-item-custom').forEach(function (n) { n.classList.remove('active'); });
    var actNav = navEl || document.querySelector('#sidebarNavList [data-page="' + pageId + '"]');
    if (actNav) actNav.classList.add('active');
    win.toggleSidebar(false);

    loadPageData(pageId, mySeq, !!forceFresh);
  };

  win.forceRefreshCurrentPage = function () {
    win.showPage(State.currentPage, null, true);
    toast('Menyegarkan data terbaru dari server...', 'info');
  };

  function loadPageData(pageId, seq, force) {
    var opts = { paksa: force };
    if (pageId === 'dashboard') {
      Q('dashboard.stats', {}, opts).then(function (d) {
        if (seq !== State.navSeq || !d) return;
        State.dashStats = d;
        renderDashboardStats(d);
        updateLatencyBadge(!force && T.API.lastMs === 0);
      });
    } else if (pageId === 'jadwal') {
      Q('data.list', { sheet: 'PeminjamanLab' }, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        renderFullCalendar(rows);
      });
    } else if (pageId === 'datalab') {
      Q('data.list', { sheet: 'Laboratorium' }, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        State.cacheLists.Laboratorium = rows;
        renderTableLab(rows);
      });
    } else if (pageId === 'inventaris') {
      Promise.all([Q('data.list', { sheet: 'Inventaris' }, opts), Q('data.list', { sheet: 'InventarisKoleksi' }, opts)]).then(function (res) {
        if (seq !== State.navSeq) return;
        State.cacheLists.Inventaris = res[0] || [];
        State.cacheLists.InventarisKoleksi = res[1] || [];
        win.filterInventarisTable();
        win.filterKoleksiTable();
      });
    } else if (pageId === 'pinjamlab') {
      Promise.all([Q('data.list', { sheet: 'PeminjamanLab' }, opts), Q('data.list', { sheet: 'Laboratorium' }, opts)]).then(function (res) {
        if (seq !== State.navSeq) return;
        State.cacheLists.PeminjamanLab = res[0] || [];
        State.cacheLists.Laboratorium = res[1] || [];
        renderTablePinjamLab(State.cacheLists.PeminjamanLab);
      });
    } else if (pageId === 'pinjamalat') {
      Promise.all([Q('data.list', { sheet: 'PeminjamanAlat' }, opts), Q('data.list', { sheet: 'Inventaris' }, opts)]).then(function (res) {
        if (seq !== State.navSeq) return;
        State.cacheLists.PeminjamanAlat = res[0] || [];
        State.cacheLists.Inventaris = res[1] || [];
        renderTablePinjamAlat(State.cacheLists.PeminjamanAlat);
      });
    } else if (pageId === 'pinjamkoleksi') {
      Promise.all([Q('data.list', { sheet: 'PeminjamanKoleksi' }, opts), Q('data.list', { sheet: 'InventarisKoleksi' }, opts)]).then(function (res) {
        if (seq !== State.navSeq) return;
        State.cacheLists.PeminjamanKoleksi = res[0] || [];
        State.cacheLists.InventarisKoleksi = res[1] || [];
        renderTablePinjamKoleksi(State.cacheLists.PeminjamanKoleksi);
      });
    } else if (pageId === 'approval') {
      Q('approval.list', {}, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        renderTableApproval(rows);
      });
    } else if (pageId === 'kegiatan') {
      Q('data.list', { sheet: 'KegiatanLab' }, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        State.cacheLists.KegiatanLab = rows;
        renderTableKegiatan(rows);
      });
    } else if (pageId === 'sop') {
      Q('data.list', { sheet: 'SOP' }, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        State.cacheLists.SOP = rows;
        renderTableSOP(rows);
      });
    } else if (pageId === 'modul') {
      Q('data.list', { sheet: 'ModulPraktikum' }, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        State.cacheLists.ModulPraktikum = rows;
        renderTableModul(rows);
      });
    } else if (pageId === 'users') {
      Q('data.list', { sheet: 'Users' }, opts).then(function (rows) {
        if (seq !== State.navSeq || !rows) return;
        State.cacheLists.Users = rows;
        renderTableUsers(rows);
      });
    } else if (pageId === 'pengaturan') {
      fillSettingsForm();
      if (win.loadSecurityAndStrukSettings) win.loadSecurityAndStrukSettings(force);
    } else if (pageId === 'esertifikat') {
      if (State.user && State.user.role === 'Admin') {
        if (win.loadCertEvents) win.loadCertEvents(force);
      } else {
        if (win.loadMyCertificates) win.loadMyCertificates(force);
      }
    } else if (pageId === 'laporan') {
      if (win.loadAnalyticsReport) win.loadAnalyticsReport(force);
    } else if (pageId === 'notif') {
      if (win.loadNotifReminderPage) win.loadNotifReminderPage(force);
    }
  }

  // Silent refresh bila data latar berubah (gas-scale-turbo2 §4.2)
  T.Data.onSilentRefresh = function () {
    loadPageData(State.currentPage, State.navSeq, false);
  };

  // === RENDER DASHBOARD & KALENDER ===
  function renderDashboardStats(d) {
    if (!d) return;
    var setTxt = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('statLab', d.totalLab || 0);
    setTxt('statAlat', d.totalAlat || 0);
    setTxt('statPending', d.pending || 0);
    setTxt('statCert', (State.user && State.user.role === 'Admin') ? (d.totalSertifikatTerbit || 0) : (d.myCertsCount || 0));
    setTxt('badgePending', d.pending || 0);
    setTxt('badgeReminder', d.dueReminderCount || 0);

    // Popular Labs cards
    var labsEl = document.getElementById('dashPopularLabs');
    if (labsEl) {
      labsEl.innerHTML = (d.labList || []).slice(0, 4).map(function (l) {
        return '<div class="clay-card" onclick="showPage(\'datalab\')"><div class="clay-thumb clay-thumb-indigo"><i class="fas fa-door-open fa-2x text-primary"></i></div><div class="clay-body"><div class="clay-title">' + esc(l.nama) + '</div><div class="clay-sub">' + esc(l.lokasi) + ' · ' + esc(l.kapasitas) + ' org</div></div></div>';
      }).join('') || '<div class="text-muted small">Belum ada data laboratorium.</div>';
    }

    // Active Loans
    var ml = document.getElementById('dashMyLab');
    if (ml) {
      ml.innerHTML = (d.myLab || []).slice(0, 5).map(function (x) {
        var pill = x.status === 'Approved' ? 'pill-valid' : 'pill-pending';
        return '<tr><td><b>' + esc(x.lab_id) + '</b></td><td>' + esc(x.tanggal) + '</td><td><span class="badge rounded-pill ' + pill + '">' + esc(x.status) + '</span></td></tr>';
      }).join('') || '<tr><td colspan="3" class="text-center text-muted py-3">Belum ada reservasi aktif.</td></tr>';
    }
    var ma = document.getElementById('dashMyAlat');
    if (ma) {
      ma.innerHTML = (d.myAlat || []).slice(0, 5).map(function (x) {
        return '<tr><td><b>' + esc(x.barang_id || x.koleksi_id) + '</b></td><td>' + esc(x.tanggal_pinjam) + '</td><td><span class="badge rounded-pill pill-pending">' + esc(x.tanggal_kembali) + '</span></td></tr>';
      }).join('') || '<tr><td colspan="3" class="text-center text-muted py-3">Belum ada pinjaman aktif.</td></tr>';
    }

    // Side widgets
    var occ = document.getElementById('dashOccupancyList');
    if (occ) {
      occ.innerHTML = (d.labList || []).map(function (l) {
        var cnt = (d.pinjamLabAll || []).filter(function (p) { return p.status === 'Approved' && String(p.lab_id).toLowerCase() === String(l.nama).toLowerCase(); }).length;
        var pct = Math.min(100, cnt * 15);
        return '<div class="mb-3"><div class="d-flex justify-content-between small fw-semibold mb-1"><span>' + esc(l.nama) + '</span><span class="text-primary">' + cnt + ' jadwal</span></div><div class="progress" style="height:7px;border-radius:10px;"><div class="progress-bar bg-primary" style="width:' + pct + '%"></div></div></div>';
      }).join('') || '<div class="small text-muted">Belum ada data ruang.</div>';
    }
    var bi = document.getElementById('dashBestItemsList');
    if (bi) {
      bi.innerHTML = (d.alatList || []).slice(0, 4).map(function (a) {
        return '<div class="d-flex justify-content-between align-items-center py-2 border-bottom"><div><div class="fw-semibold small">' + esc(a.nama_barang) + '</div><div class="text-muted" style="font-size:0.75rem;">Stok: ' + esc(a.jumlah) + ' ' + esc(a.satuan || 'Unit') + '</div></div><button class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2" onclick="showPage(\'pinjamalat\'); openModalPinjamAlat();">Pinjam</button></div>';
      }).join('') || '<div class="small text-muted">Belum ada data alat.</div>';
    }
  }

  function renderFullCalendar(pinjamLab) {
    var calEl = document.getElementById('calendar');
    if (!calEl || !win.FullCalendar) return;
    var events = (pinjamLab || []).filter(function (p) { return p.status === 'Approved'; }).map(function (p) {
      return {
        title: (p.lab_id || 'Lab') + ' — ' + (p.mata_kuliah || 'Praktikum'),
        start: p.tanggal + (p.jam_mulai ? 'T' + p.jam_mulai : ''),
        end: p.tanggal + (p.jam_selesai ? 'T' + p.jam_selesai : ''),
        backgroundColor: '#6c5ce7',
        borderColor: '#5844d6',
        extendedProps: p
      };
    });
    if (State.calendarInst) State.calendarInst.destroy();
    State.calendarInst = new win.FullCalendar.Calendar(calEl, {
      initialView: window.innerWidth < 768 ? 'listWeek' : 'dayGridMonth',
      locale: 'id',
      headerToolbar: { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,listWeek' },
      events: events,
      eventClick: function (info) {
        var p = info.event.extendedProps || {};
        Swal.fire({
          title: esc(p.mata_kuliah || info.event.title),
          html: '<div class="text-start small"><b>Lab:</b> ' + esc(p.lab_id) + '<br><b>Tanggal:</b> ' + esc(p.tanggal) + ' (' + esc(p.jam_mulai) + ' - ' + esc(p.jam_selesai) + ')<br><b>Pengampu:</b> ' + esc(p.dosen_asisten) + '<br><b>Peminjam:</b> ' + esc(p.nama_peminjam) + '</div>',
          icon: 'info'
        });
      }
    });
    State.calendarInst.render();
  }

  // === RENDER TABEL INTI (Lab, Inventaris, Peminjaman + Tombol Cetak Struk QR, Approval, SOP, Modul, Kegiatan, Users) ===
  function statusBadge(st) {
    var s = String(st || 'Pending');
    var cls = (s === 'Approved' || s === 'Aktif' || s === 'Baik' || s === 'Kembali' || s === 'Terbit') ? 'pill-valid'
      : (s === 'Dipinjam' ? 'pill-inuse' : (s === 'Rejected' || s === 'Dicabut' || s === 'Rusak Berat' ? 'pill-revoked' : 'pill-pending'));
    return '<span class="badge rounded-pill ' + cls + '">' + esc(s) + '</span>';
  }
  win.statusBadge = statusBadge;

  function renderTableLab(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    document.getElementById('tblDataLab').innerHTML = rows.length ? rows.map(function (r) {
      var act = isAdmin ? '<td><button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'lab\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'Laboratorium\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button></td>' : '';
      return '<tr><td><b>' + esc(r.nama) + '</b></td><td>' + esc(r.lokasi) + '</td><td>' + esc(r.kapasitas) + ' org</td><td>' + esc(r.pic) + '</td><td>' + statusBadge(r.status) + '</td>' + act + '</tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada data laboratorium.</td></tr>';
  }

  win.filterInventarisTable = function () {
    var q = String((document.getElementById('searchAlat') || {}).value || '').toLowerCase();
    var k = String((document.getElementById('filterKondisi') || {}).value || '');
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.Inventaris || []).filter(function (r) {
      return (!q || String(r.nama_barang).toLowerCase().indexOf(q) !== -1 || String(r.kode_barang).toLowerCase().indexOf(q) !== -1) && (!k || r.kondisi === k);
    });
    document.getElementById('tblInventaris').innerHTML = rows.length ? rows.map(function (r) {
      var act = isAdmin
        ? '<button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'alat\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'Inventaris\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>'
        : '<button class="btn btn-sm btn-outline-primary rounded-pill" onclick="showPage(\'pinjamalat\'); openModalPinjamAlat();">Pinjam</button>';
      return '<tr><td><code>' + esc(r.kode_barang) + '</code></td><td><b>' + esc(r.nama_barang) + '</b></td><td>' + esc(r.kategori) + '</td><td>' + esc(r.jumlah) + ' ' + esc(r.satuan) + '</td><td>' + statusBadge(r.kondisi) + '</td><td>' + esc(r.lokasi_simpan) + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Data alat tidak ditemukan.</td></tr>';
  };

  win.filterKoleksiTable = function () {
    var q = String((document.getElementById('searchKoleksi') || {}).value || '').toLowerCase();
    var k = String((document.getElementById('filterKatKoleksi') || {}).value || '');
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.InventarisKoleksi || []).filter(function (r) {
      return (!q || String(r.judul).toLowerCase().indexOf(q) !== -1 || String(r.kode_koleksi).toLowerCase().indexOf(q) !== -1) && (!k || r.kategori === k);
    });
    document.getElementById('tblInventarisKoleksi').innerHTML = rows.length ? rows.map(function (r) {
      var act = isAdmin
        ? '<button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'koleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'InventarisKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>'
        : '<button class="btn btn-sm btn-outline-primary rounded-pill" onclick="showPage(\'pinjamkoleksi\'); openModalPinjamKoleksi();">Pinjam</button>';
      return '<tr><td><code>' + esc(r.kode_koleksi) + '</code></td><td><b>' + esc(r.judul) + '</b></td><td>' + esc(r.kategori) + '</td><td>' + esc(r.pengarang) + '</td><td>' + esc(r.tahun) + '</td><td>' + esc(r.jumlah) + '</td><td>' + esc(r.lokasi_simpan) + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="8" class="text-center text-muted py-3">Data koleksi tidak ditemukan.</td></tr>';
  };

  function renderTablePinjamLab(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    var mine = isAdmin ? rows : rows.filter(function (r) { return String(r.user_id).toLowerCase() === String(State.user.username).toLowerCase(); });
    document.getElementById('tblPinjamLab').innerHTML = mine.length ? mine.slice().reverse().map(function (r) {
      var canDel = isAdmin || r.status === 'Pending';
      return '<tr><td><b>' + esc(r.tanggal) + '</b><div class="small text-muted">' + esc(r.jam_mulai) + ' - ' + esc(r.jam_selesai) + '</div></td><td>' + esc(r.lab_id) + '</td><td>' + esc(r.mata_kuliah) + '<div class="small text-muted">' + esc(r.dosen_asisten) + '</div></td><td>' + esc(r.nama_peminjam) + '</td><td><code>' + esc(r.kode_bukti || '-') + '</code></td><td>' + statusBadge(r.status) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" title="Cetak Bukti QR" onclick="openBuktiStruk(\'PeminjamanLab\',\'' + esc(r.id) + '\')"><i class="fas fa-receipt"></i></button>' + (canDel ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'PeminjamanLab\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Belum ada pengajuan peminjaman ruang lab.</td></tr>';
  }

  function renderTablePinjamAlat(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    var mine = isAdmin ? rows : rows.filter(function (r) { return String(r.user_id).toLowerCase() === String(State.user.username).toLowerCase(); });
    document.getElementById('tblPinjamAlat').innerHTML = mine.length ? mine.slice().reverse().map(function (r) {
      var retBtn = (isAdmin && r.status === 'Dipinjam') ? '<button class="btn btn-sm btn-outline-success me-1" title="Tandai Kembali" onclick="markReturned(\'PeminjamanAlat\',\'' + esc(r.id) + '\')"><i class="fas fa-check"></i></button>' : '';
      var canDel = isAdmin || r.status === 'Pending';
      return '<tr><td><b>' + esc(r.barang_id) + '</b><div class="small text-muted">' + esc(r.kode_bukti || '') + '</div></td><td>' + esc(r.jumlah) + '</td><td>' + esc(r.tanggal_pinjam) + '</td><td>' + esc(r.tanggal_kembali) + '</td><td>' + esc(r.nama_peminjam) + '</td><td>' + statusBadge(r.status) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" title="Cetak Bukti QR" onclick="openBuktiStruk(\'PeminjamanAlat\',\'' + esc(r.id) + '\')"><i class="fas fa-receipt"></i></button>' + retBtn + (canDel ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'PeminjamanAlat\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Belum ada peminjaman alat.</td></tr>';
  }

  function renderTablePinjamKoleksi(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    var mine = isAdmin ? rows : rows.filter(function (r) { return String(r.user_id).toLowerCase() === String(State.user.username).toLowerCase(); });
    document.getElementById('tblPinjamKoleksi').innerHTML = mine.length ? mine.slice().reverse().map(function (r) {
      var retBtn = (isAdmin && r.status === 'Dipinjam') ? '<button class="btn btn-sm btn-outline-success me-1" title="Tandai Kembali" onclick="markReturned(\'PeminjamanKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-check"></i></button>' : '';
      var canDel = isAdmin || r.status === 'Pending';
      return '<tr><td><b>' + esc(r.koleksi_id) + '</b><div class="small text-muted">' + esc(r.kode_bukti || '') + '</div></td><td>' + esc(r.jumlah) + '</td><td>' + esc(r.tanggal_pinjam) + '</td><td>' + esc(r.tanggal_kembali) + '</td><td>' + esc(r.nama_peminjam) + '</td><td>' + statusBadge(r.status) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" title="Cetak Bukti QR" onclick="openBuktiStruk(\'PeminjamanKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-receipt"></i></button>' + retBtn + (canDel ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'PeminjamanKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Belum ada peminjaman koleksi.</td></tr>';
  }

  function renderTableApproval(rows) {
    var bp = document.getElementById('badgePending'); if (bp) bp.textContent = rows.length;
    document.getElementById('tblApproval').innerHTML = rows.length ? rows.map(function (r) {
      var jenis = r.sheet === 'PeminjamanLab' ? 'Ruang Lab' : (r.sheet === 'PeminjamanAlat' ? 'Alat' : 'Koleksi');
      var item = r.lab_id || r.barang_id || r.koleksi_id;
      var periode = r.tanggal ? (r.tanggal + ' ' + r.jam_mulai + '-' + r.jam_selesai) : (r.tanggal_pinjam + ' s/d ' + r.tanggal_kembali);
      var appStatus = r.sheet === 'PeminjamanLab' ? 'Approved' : 'Dipinjam';
      return '<tr><td><span class="badge rounded-pill pill-inuse">' + jenis + '</span></td><td><b>' + esc(item) + '</b></td><td>' + esc(r.nama_peminjam) + '<div class="small text-muted">' + esc(r.email_peminjam || '-') + '</div></td><td>' + esc(periode) + '</td><td class="small">' + esc(r.mata_kuliah || ('Jumlah: ' + r.jumlah)) + '</td><td><button class="btn btn-sm btn-success me-1" onclick="processApprovalUI(\'' + r.sheet + '\',\'' + esc(r.id) + '\',\'' + appStatus + '\')"><i class="fas fa-check me-1"></i>Setujui</button><button class="btn btn-sm btn-outline-danger" onclick="processApprovalUI(\'' + r.sheet + '\',\'' + esc(r.id) + '\',\'Rejected\')"><i class="fas fa-xmark me-1"></i>Tolak</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada antrean persetujuan pending.</td></tr>';
  }

  win.processApprovalUI = function (sheet, id, status) {
    Swal.fire({
      title: status === 'Rejected' ? 'Tolak Pengajuan?' : 'Setujui Pengajuan?',
      input: 'text',
      inputLabel: 'Catatan untuk peminjam (terkirim via email bukti)',
      inputPlaceholder: status === 'Rejected' ? 'Alasan penolakan...' : 'Opsional: silakan ambil kunci di ruang lab',
      showCancelButton: true,
      confirmButtonText: status === 'Rejected' ? 'Tolak' : 'Setujui & Kirim Email'
    }).then(function (r) {
      if (!r.isConfirmed) return;
      M('approval.process', { sheet: sheet, id: id, status: status, catatan: r.value || '-' }, {
        sesudah: [['approval.list', {}], ['dashboard.stats', {}]]
      }).then(function (res) {
        toast(res.message + ' (Email bukti masuk antrean)');
        win.showPage('approval', null, false);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    });
  };

  win.markReturned = function (sheet, id) {
    M('data.save', { sheet: sheet, record: { id: id, status: 'Kembali' } }, {
      sesudah: [['data.list', { sheet: sheet }], ['dashboard.stats', {}]]
    }).then(function () {
      toast('Status diperbarui menjadi Kembali!');
      win.showPage(State.currentPage, null, false);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  function renderTableKegiatan(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    document.getElementById('tblKegiatan').innerHTML = rows.length ? rows.slice().reverse().map(function (r) {
      var links = (r.dokumentasi ? '<a href="' + esc(r.dokumentasi) + '" target="_blank" class="btn btn-sm btn-outline-info me-1">Foto</a>' : '') + (r.file_laporan ? '<a href="' + esc(r.file_laporan) + '" target="_blank" class="btn btn-sm btn-outline-primary">Laporan</a>' : '');
      var act = isAdmin ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'KegiatanLab\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '-';
      return '<tr><td>' + esc(r.tanggal) + '</td><td><b>' + esc(r.mata_kuliah) + '</b></td><td>' + esc(r.dosen_asisten) + '</td><td>' + esc(r.topik_praktikum) + '</td><td>' + (links || '-') + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada laporan kegiatan.</td></tr>';
  }

  function renderTableSOP(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    document.getElementById('tblSOP').innerHTML = rows.length ? rows.map(function (r) {
      var act = isAdmin ? '<td><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'SOP\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button></td>' : '';
      return '<tr><td><b>' + esc(r.judul) + '</b></td><td>' + esc(r.kategori) + '</td><td class="small">' + esc(r.deskripsi) + '</td><td><a href="' + esc(r.file) + '" target="_blank" class="btn btn-sm btn-outline-primary rounded-pill">Buka PDF</a></td>' + act + '</tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">Belum ada SOP.</td></tr>';
  }

  function renderTableModul(rows) {
    var isAdmin = State.user && State.user.role === 'Admin';
    document.getElementById('tblModul').innerHTML = rows.length ? rows.map(function (r) {
      var act = isAdmin ? '<td><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'ModulPraktikum\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button></td>' : '';
      return '<tr><td><b>' + esc(r.nama_modul) + '</b></td><td>' + esc(r.mata_kuliah) + '</td><td>Smt ' + esc(r.semester) + '</td><td><a href="' + esc(r.file) + '" target="_blank" class="btn btn-sm btn-outline-primary rounded-pill">Unduh</a></td>' + act + '</tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">Belum ada modul praktikum.</td></tr>';
  }

  function renderTableUsers(rows) {
    document.getElementById('tblUsers').innerHTML = rows.length ? rows.map(function (r) {
      return '<tr><td><code>' + esc(r.username) + '</code></td><td><b>' + esc(r.fullname) + '</b></td><td class="small">' + esc(r.email || '-') + '<br><span class="text-muted">' + esc(r.no_wa || '') + '</span></td><td>' + statusBadge(r.role) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'user\',\'' + esc(r.username) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'Users\',\'' + esc(r.username) + '\')"><i class="fas fa-trash"></i></button></td></tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">Belum ada data user.</td></tr>';
  }

  // === MODALS & SAVE ENTITY (1-CALL WRITE + REFRESH VIA _sesudah!) ===
  function openModalById(id) {
    var el = document.getElementById(id);
    if (el && win.bootstrap) win.bootstrap.Modal.getOrCreateInstance(el).show();
  }
  function hideModalById(id) {
    var el = document.getElementById(id);
    if (el && win.bootstrap) win.bootstrap.Modal.getOrCreateInstance(el).hide();
  }
  win.openModalLab = function () { document.getElementById('formLab').reset(); document.getElementById('labId').value = ''; openModalById('modalLab'); };
  win.openModalAlat = function () { document.getElementById('formAlat').reset(); document.getElementById('alatId').value = ''; openModalById('modalAlat'); };
  win.openModalKoleksi = function () { document.getElementById('formKoleksi').reset(); document.getElementById('koleksiId').value = ''; openModalById('modalKoleksi'); };
  win.openModalKegiatan = function () { document.getElementById('formKegiatan').reset(); document.getElementById('kegId').value = ''; openModalById('modalKegiatan'); };
  win.openModalSOP = function () { document.getElementById('formSOP').reset(); document.getElementById('sopId').value = ''; openModalById('modalSOP'); };
  win.openModalModul = function () { document.getElementById('formModul').reset(); document.getElementById('modulId').value = ''; openModalById('modalModul'); };
  win.openModalUser = function () { document.getElementById('formUser').reset(); document.getElementById('userUsernameLama').value = ''; document.getElementById('userUsername').readOnly = false; openModalById('modalUser'); };

  win.openModalPinjamLab = function () {
    document.getElementById('formPinjamLab').reset();
    document.getElementById('plEmail').value = (State.user && State.user.email) || '';
    var sel = document.getElementById('plLab');
    var labs = State.cacheLists.Laboratorium || (State.dashStats && State.dashStats.labList) || [];
    sel.innerHTML = labs.map(function (l) { return '<option value="' + esc(l.nama) + '">' + esc(l.nama) + '</option>'; }).join('');
    openModalById('modalPinjamLab');
  };
  win.openModalPinjamAlat = function () {
    document.getElementById('formPinjamAlat').reset();
    document.getElementById('paEmail').value = (State.user && State.user.email) || '';
    var sel = document.getElementById('paAlat');
    var list = State.cacheLists.Inventaris || (State.dashStats && State.dashStats.alatList) || [];
    sel.innerHTML = list.map(function (a) { return '<option value="' + esc(a.nama_barang) + '">' + esc(a.nama_barang) + ' (Stok: ' + a.jumlah + ')</option>'; }).join('');
    openModalById('modalPinjamAlat');
  };
  win.openModalPinjamKoleksi = function () {
    document.getElementById('formPinjamKoleksi').reset();
    document.getElementById('pkEmail').value = (State.user && State.user.email) || '';
    var sel = document.getElementById('pkKoleksi');
    var list = State.cacheLists.InventarisKoleksi || (State.dashStats && State.dashStats.koleksiList) || [];
    sel.innerHTML = list.map(function (k) { return '<option value="' + esc(k.judul) + '">' + esc(k.judul) + ' (Stok: ' + k.jumlah + ')</option>'; }).join('');
    openModalById('modalPinjamKoleksi');
  };

  win.editEntity = function (type, id) {
    if (type === 'lab') {
      var r = (State.cacheLists.Laboratorium || []).find(function (x) { return String(x.id) === String(id); });
      if (!r) return;
      document.getElementById('labId').value = r.id; document.getElementById('labNama').value = r.nama;
      document.getElementById('labLokasi').value = r.lokasi; document.getElementById('labKapasitas').value = r.kapasitas;
      document.getElementById('labPic').value = r.pic; document.getElementById('labStatus').value = r.status;
      openModalById('modalLab');
    } else if (type === 'alat') {
      var a = (State.cacheLists.Inventaris || []).find(function (x) { return String(x.id) === String(id); });
      if (!a) return;
      document.getElementById('alatId').value = a.id; document.getElementById('alatKode').value = a.kode_barang;
      document.getElementById('alatNama').value = a.nama_barang; document.getElementById('alatKategori').value = a.kategori;
      document.getElementById('alatJumlah').value = a.jumlah; document.getElementById('alatSatuan').value = a.satuan;
      document.getElementById('alatKondisi').value = a.kondisi; document.getElementById('alatLokasi').value = a.lokasi_simpan;
      openModalById('modalAlat');
    } else if (type === 'koleksi') {
      var k = (State.cacheLists.InventarisKoleksi || []).find(function (x) { return String(x.id) === String(id); });
      if (!k) return;
      document.getElementById('koleksiId').value = k.id; document.getElementById('koleksiKode').value = k.kode_koleksi;
      document.getElementById('koleksiJudul').value = k.judul; document.getElementById('koleksiKategori').value = k.kategori;
      document.getElementById('koleksiPengarang').value = k.pengarang; document.getElementById('koleksiTahun').value = k.tahun;
      document.getElementById('koleksiJumlah').value = k.jumlah; document.getElementById('koleksiLokasi').value = k.lokasi_simpan;
      openModalById('modalKoleksi');
    } else if (type === 'user') {
      var u = (State.cacheLists.Users || []).find(function (x) { return String(x.username) === String(id); });
      if (!u) return;
      document.getElementById('userUsernameLama').value = u.username;
      document.getElementById('userUsername').value = u.username; document.getElementById('userUsername').readOnly = true;
      document.getElementById('userFullname').value = u.fullname; document.getElementById('userEmail').value = u.email || '';
      document.getElementById('userWa').value = u.no_wa || ''; document.getElementById('userRole').value = u.role || 'Mahasiswa';
      document.getElementById('userPassword').value = '';
      openModalById('modalUser');
    }
  };

  win.saveEntity = function (e, type) {
    var sheetMap = {
      lab: 'Laboratorium', alat: 'Inventaris', koleksi: 'InventarisKoleksi',
      pinjamlab: 'PeminjamanLab', pinjamalat: 'PeminjamanAlat', pinjamkoleksi: 'PeminjamanKoleksi',
      kegiatan: 'KegiatanLab', sop: 'SOP', modul: 'ModulPraktikum', user: 'Users'
    };
    var modalMap = {
      lab: 'modalLab', alat: 'modalAlat', koleksi: 'modalKoleksi',
      pinjamlab: 'modalPinjamLab', pinjamalat: 'modalPinjamAlat', pinjamkoleksi: 'modalPinjamKoleksi',
      kegiatan: 'modalKegiatan', sop: 'modalSOP', modul: 'modalModul', user: 'modalUser'
    };
    var rec = {};
    var val = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    if (type === 'lab') rec = { id: val('labId'), nama: val('labNama'), lokasi: val('labLokasi'), kapasitas: val('labKapasitas'), pic: val('labPic'), status: val('labStatus') };
    else if (type === 'alat') rec = { id: val('alatId'), kode_barang: val('alatKode'), nama_barang: val('alatNama'), kategori: val('alatKategori'), jumlah: val('alatJumlah'), satuan: val('alatSatuan'), kondisi: val('alatKondisi'), lokasi_simpan: val('alatLokasi') };
    else if (type === 'koleksi') rec = { id: val('koleksiId'), kode_koleksi: val('koleksiKode'), judul: val('koleksiJudul'), kategori: val('koleksiKategori'), pengarang: val('koleksiPengarang'), tahun: val('koleksiTahun'), jumlah: val('koleksiJumlah'), lokasi_simpan: val('koleksiLokasi') };
    else if (type === 'pinjamlab') rec = { id: val('plId'), lab_id: val('plLab'), tanggal: val('plTanggal'), jam_mulai: val('plJamMulai'), jam_selesai: val('plJamSelesai'), mata_kuliah: val('plMataKuliah'), dosen_asisten: val('plDosen'), email_peminjam: val('plEmail'), tujuan: val('plTujuan') };
    else if (type === 'pinjamalat') rec = { id: val('paId'), barang_id: val('paAlat'), jumlah: val('paJumlah'), tanggal_pinjam: val('paTglPinjam'), tanggal_kembali: val('paTglKembali'), email_peminjam: val('paEmail') };
    else if (type === 'pinjamkoleksi') rec = { id: val('pkId'), koleksi_id: val('pkKoleksi'), jumlah: val('pkJumlah'), tanggal_pinjam: val('pkTglPinjam'), tanggal_kembali: val('pkTglKembali'), email_peminjam: val('pkEmail') };
    else if (type === 'kegiatan') rec = { id: val('kegId'), tanggal: val('kegTanggal'), mata_kuliah: val('kegMk'), dosen_asisten: val('kegDosen'), topik_praktikum: val('kegTopik'), dokumentasi: val('kegDokumentasi'), file_laporan: val('kegLaporan') };
    else if (type === 'sop') rec = { id: val('sopId'), judul: val('sopJudul'), kategori: val('sopKategori'), deskripsi: val('sopDeskripsi'), file: val('sopFile') };
    else if (type === 'modul') rec = { id: val('modulId'), nama_modul: val('modulNama'), mata_kuliah: val('modulMk'), semester: val('modulSemester'), file: val('modulFile') };
    else if (type === 'user') rec = { id: val('userUsernameLama'), username: val('userUsername'), fullname: val('userFullname'), email: val('userEmail'), no_wa: val('userWa'), role: val('userRole'), password: val('userPassword') };

    var sheet = sheetMap[type];
    M('data.save', { sheet: sheet, record: rec }, {
      sesudah: [['data.list', { sheet: sheet }], ['dashboard.stats', {}]]
    }).then(function (res) {
      hideModalById(modalMap[type]);
      toast(res.message || 'Tersimpan!');
      win.showPage(State.currentPage, null, false);
    }).catch(function (err) {
      Swal.fire('Gagal Menyimpan', err.message, 'error');
    });
  };

  win.deleteEntity = function (sheet, id) {
    Swal.fire({ title: 'Hapus Data?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Ya, Hapus' }).then(function (r) {
      if (!r.isConfirmed) return;
      M('data.delete', { sheet: sheet, id: id }, {
        sesudah: [['data.list', { sheet: sheet }], ['dashboard.stats', {}]]
      }).then(function () {
        toast('Data dihapus.');
        win.showPage(State.currentPage, null, false);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    });
  };

  function fillSettingsForm() {
    var s = State.settings || {};
    var setV = function (id, v) { var el = document.getElementById(id); if (el) el.value = v || ''; };
    setV('settingJudul', s.judul); setV('settingDeskripsi', s.deskripsi);
    setV('settingWa', s.wa); setV('settingEmailAdmin', s.email_admin);
    setV('settingAppUrl', s.app_url || window.location.origin);
    setV('settingLogoType', s.logoType || 'icon'); setV('settingLogoValue', s.logoValue || 'fa-flask');
  }

  win.savePengaturan = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value || ''; };
    M('settings.save', {
      judul: val('settingJudul'), deskripsi: val('settingDeskripsi'),
      wa: val('settingWa'), email_admin: val('settingEmailAdmin'),
      app_url: val('settingAppUrl'), logoType: val('settingLogoType'), logoValue: val('settingLogoValue')
    }).then(function (res) {
      State.settings = res.settings;
      applySettingsToUI(res.settings);
      toast('Pengaturan web disimpan.');
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.runSyncDbUI = function () {
    M('db.sync', {}).then(function (res) { toast(res.message); }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.openApiConfigModal = function () {
    var inp = document.getElementById('localApiUrlInput');
    if (inp) inp.value = T.isConfigured() ? T.getApiUrl() : '';
    openModalById('modalApiConfig');
  };

  win.saveLocalApiUrl = function () {
    var url = document.getElementById('localApiUrlInput').value.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(url)) {
      toast('URL harus berakhiran /exec dari Google Apps Script.', 'warning');
      return;
    }
    SafeStore.setL('silab_custom_api_url', url);
    hideModalById('modalApiConfig');
    toast('URL Server GAS tersimpan! Menghubungkan...');
    loadPublicPortal(true);
  };

  win.handleGlobalSearch = function (q) {
    var s = String(q || '').toLowerCase();
    document.querySelectorAll('#sidebarNavList .nav-item-custom').forEach(function (a) {
      a.style.display = (!s || a.textContent.toLowerCase().indexOf(s) !== -1) ? '' : 'none';
    });
  };

  win.showNotifications = function () {
    var p = (State.dashStats && State.dashStats.pending) || 0;
    var rem = (State.dashStats && State.dashStats.dueReminderCount) || 0;
    Swal.fire({
      title: 'Ringkasan Notifikasi',
      html: '<div class="text-start small">• Menunggu Persetujuan Peminjaman: <b>' + p + '</b><br>• Pinjaman Jatuh Tempo (H-3 / H-0 / Terlambat): <b>' + rem + '</b></div>',
      icon: 'info'
    });
  };

  // === POLLING ADAPTIF (gas-scale-turbo2 §4.6: hanya saat tab aktif, 60s aktif / 180s diam) ===
  function startAdaptivePolling() {
    ['click', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, function () { State.lastActivity = Date.now(); }, { passive: true });
    });
    function scheduleNext() {
      var idle = (Date.now() - State.lastActivity) > 120000;
      setTimeout(function () {
        if (State.token && document.visibilityState === 'visible') {
          M('auth.boot', {}, { diam: true }).then(function (b) {
            if (b) { Sesi.simpanBoot(b); applyBootToShell(b); }
          }).catch(function () {});
        }
        scheduleNext();
      }, idle ? 180000 : 60000);
    }
    scheduleNext();
  }

  // === BOOTSTRAP AWAL ===
  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(SafeStore.getL('silab_theme') || 'light');
    initHiddenEmergencyTrigger();
    initIntentPrefetch();
    startAdaptivePolling();

    // Daftarkan Service Worker PWA (hanya untuk aset statis, bukan API GAS)
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }

    // Cek hash routing verifikasi QR / bukti terlebih dahulu
    window.addEventListener('hashchange', checkHashOrQueryRoute);
    if (checkHashOrQueryRoute()) return;

    // F5 Zero-Wait Restore (gas-scale-turbo2 §4.3)
    if (Sesi.muatDariStorage()) {
      T.Data.pulihkanSesi(State.user.username);
      var bootLama = Sesi.bootTersimpan();
      if (bootLama) {
        enterMainApp(bootLama, null); // 0ms render dari sessionStorage!
        M('auth.boot', {}, { diam: true }).then(function (bBaru) {
          if (T.hashData(bBaru) !== T.hashData(bootLama)) {
            Sesi.simpanBoot(bBaru);
            applyBootToShell(bBaru);
          }
        }).catch(function () {});
        return;
      }
      M('auth.boot', {}).then(function (b) {
        Sesi.simpanBoot(b);
        enterMainApp(b, null);
      }).catch(function () {
        Sesi.hapus();
        showLoginPortal();
      });
    } else {
      showLoginPortal();
    }
  });
})(window);
