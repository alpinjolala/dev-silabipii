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

  // === TEMA GELAP / TERANG + WARNA TEMA KUSTOM & FAVICON (ITEM #7) ===
  function hexToRgb(hex) {
    var h = String(hex || '#6c5ce7').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var num = parseInt(h, 16);
    if (isNaN(num)) return { r: 108, g: 92, b: 231 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }
  function shiftColor(hex, amt) {
    var c = hexToRgb(hex);
    var cl = function (v) { return Math.max(0, Math.min(255, v + amt)); };
    return '#' + [cl(c.r), cl(c.g), cl(c.b)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function applyCustomThemeColors(primaryHex, accentHex) {
    var p = /^#[0-9a-fA-F]{6}$/.test(primaryHex || '') ? primaryHex : '#6c5ce7';
    var a = /^#[0-9a-fA-F]{6}$/.test(accentHex || '') ? accentHex : '#ec4899';
    var rgb = hexToRgb(p);
    var light = shiftColor(p, 24);
    var dark = shiftColor(p, -22);
    var root = document.documentElement.style;
    root.setProperty('--primary', p);
    root.setProperty('--primary-light', light);
    root.setProperty('--primary-dark', dark);
    root.setProperty('--primary-gradient', 'linear-gradient(135deg, ' + light + ' 0%, ' + p + ' 55%, ' + dark + ' 100%)');
    root.setProperty('--primary-subtle', 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',0.11)');
    root.setProperty('--secondary', a);
    var mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.setAttribute('content', p);
  }
  win.applyCustomThemeColors = applyCustomThemeColors;

  function applyFavicon(url) {
    var link = document.getElementById('dynamicFavicon');
    if (!link || !url) return;
    link.href = url;
    link.type = /\.svg/i.test(url) ? 'image/svg+xml' : 'image/png';
  }

  function scrollToTopAll() {
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    ['mainContentArea', 'appWindow'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.scrollTop = 0;
    });
    document.querySelectorAll('.main-wrapper, .portal-showcase').forEach(function (el) { el.scrollTop = 0; });
    updateScrollTopBtnVisibility();
  }
  win.scrollToTopAll = scrollToTopAll;

  win.scrollToTopSmooth = function () {
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    document.querySelectorAll('.main-wrapper, .portal-showcase, #mainContentArea').forEach(function (el) {
      if (el.scrollTop > 0) {
        try { el.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { el.scrollTop = 0; }
      }
    });
  };

  function updateScrollTopBtnVisibility() {
    var btn = document.getElementById('btnScrollTop');
    if (!btn) return;
    var y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    document.querySelectorAll('.main-wrapper, .portal-showcase, #mainContentArea').forEach(function (el) {
      if (el && el.scrollTop > y) y = el.scrollTop;
    });
    btn.classList.toggle('show', y > 180);
  }

  function initScrollToTopButton() {
    window.addEventListener('scroll', updateScrollTopBtnVisibility, { passive: true });
    document.querySelectorAll('.main-wrapper, .portal-showcase, #mainContentArea').forEach(function (el) {
      el.addEventListener('scroll', updateScrollTopBtnVisibility, { passive: true });
    });
    updateScrollTopBtnVisibility();
  }

  // === MESIN PAGINASI UNIVERSAL FRONTOFFICE (KIRI/KANAN) & BACKOFFICE (BERNOMOR + PILIH JUMLAH) ===
  var PagerStore = {};
  var SilabPager = {
    ensure: function (key, defaultSize, renderFn) {
      if (!PagerStore[key]) PagerStore[key] = { page: 1, size: defaultSize || 10, renderFn: renderFn };
      if (renderFn) PagerStore[key].renderFn = renderFn;
      return PagerStore[key];
    },
    reset: function (key) {
      if (PagerStore[key]) PagerStore[key].page = 1;
    },
    slice: function (key, rows, opts) {
      opts = opts || {};
      var arr = Array.isArray(rows) ? rows : [];
      var st = this.ensure(key, opts.defaultSize || 10, opts.renderFn);
      if (opts.resetPage) st.page = 1;
      var total = arr.length;
      var size = st.size === 'all' ? Math.max(1, total) : (parseInt(st.size, 10) || opts.defaultSize || 10);
      var totalPages = Math.max(1, Math.ceil(total / size));
      if (st.page > totalPages) st.page = totalPages;
      if (st.page < 1) st.page = 1;
      var startIdx = (st.page - 1) * size;
      var items = arr.slice(startIdx, startIdx + size);
      var startNum = total ? (startIdx + 1) : 0;
      var endNum = Math.min(total, startIdx + items.length);

      if (opts.containerId) {
        this.renderControls(opts.containerId, key, {
          mode: opts.mode || 'numbered',
          total: total,
          page: st.page,
          totalPages: totalPages,
          size: st.size,
          startNum: startNum,
          endNum: endNum,
          unit: opts.unit || 'data',
          hideIfSingle: !!opts.hideIfSingle
        });
      }
      return { items: items, total: total, page: st.page, totalPages: totalPages, startNum: startNum, endNum: endNum };
    },
    renderControls: function (containerId, key, m) {
      var el = document.getElementById(containerId);
      if (!el) return;
      if (m.total === 0 || (m.hideIfSingle && m.totalPages <= 1)) {
        el.innerHTML = '';
        return;
      }
      var safeKey = esc(key);
      if (m.mode === 'simple') {
        if (m.totalPages <= 1) {
          el.innerHTML = '<div class="silab-pager-bar"><span class="silab-pager-info">Menampilkan semua ' + m.total + ' ' + esc(m.unit) + '</span></div>';
          return;
        }
        el.innerHTML = '<div class="silab-pager-bar">' +
          '<span class="silab-pager-info">' + m.startNum + '–' + m.endNum + ' dari <b>' + m.total + '</b> ' + esc(m.unit) + ' · Hal ' + m.page + '/' + m.totalPages + '</span>' +
          '<div class="silab-pager-controls">' +
            '<button type="button" class="silab-pager-btn" ' + (m.page <= 1 ? 'disabled' : '') + ' onclick="silabGoPage(\'' + safeKey + '\',' + (m.page - 1) + ')"><i class="fas fa-chevron-left"></i> Sebelumnya</button>' +
            '<button type="button" class="silab-pager-btn" ' + (m.page >= m.totalPages ? 'disabled' : '') + ' onclick="silabGoPage(\'' + safeKey + '\',' + (m.page + 1) + ')">Selengkapnya <i class="fas fa-chevron-right"></i></button>' +
          '</div></div>';
        return;
      }

      // Mode Backoffice: Pilihan jumlah tampil (10/25/50/100/Semua) + Nomor Halaman
      var sizeOpts = [10, 25, 50, 100, 'all'].map(function (v) {
        var lbl = v === 'all' ? 'Semua' : (v + ' / hal');
        var sel = String(m.size) === String(v) ? ' selected' : '';
        return '<option value="' + v + '"' + sel + '>' + lbl + '</option>';
      }).join('');

      var pageBtns = '';
      if (m.totalPages > 1) {
        pageBtns += '<button type="button" class="silab-pager-btn" title="Sebelumnya" ' + (m.page <= 1 ? 'disabled' : '') + ' onclick="silabGoPage(\'' + safeKey + '\',' + (m.page - 1) + ')"><i class="fas fa-chevron-left"></i></button>';
        var pages = [];
        var addP = function (p) { if (p >= 1 && p <= m.totalPages && pages.indexOf(p) === -1) pages.push(p); };
        addP(1); addP(m.totalPages);
        for (var d = -1; d <= 1; d++) addP(m.page + d);
        if (m.page <= 3) { addP(2); addP(3); addP(4); }
        if (m.page >= m.totalPages - 2) { addP(m.totalPages - 1); addP(m.totalPages - 2); addP(m.totalPages - 3); }
        pages.sort(function (a, b) { return a - b; });
        for (var i = 0; i < pages.length; i++) {
          if (i > 0 && pages[i] - pages[i - 1] > 1) pageBtns += '<span class="silab-pager-dots">…</span>';
          var pNum = pages[i];
          pageBtns += '<button type="button" class="silab-pager-btn' + (pNum === m.page ? ' active' : '') + '" onclick="silabGoPage(\'' + safeKey + '\',' + pNum + ')">' + pNum + '</button>';
        }
        pageBtns += '<button type="button" class="silab-pager-btn" title="Selanjutnya" ' + (m.page >= m.totalPages ? 'disabled' : '') + ' onclick="silabGoPage(\'' + safeKey + '\',' + (m.page + 1) + ')"><i class="fas fa-chevron-right"></i></button>';
      }

      el.innerHTML = '<div class="silab-pager-bar">' +
        '<span class="silab-pager-info">Menampilkan <b>' + m.startNum + '–' + m.endNum + '</b> dari <b>' + m.total + '</b> ' + esc(m.unit) + '</span>' +
        '<div class="silab-pager-controls">' +
          '<select class="form-select form-select-sm silab-pager-size" aria-label="Jumlah tampil per halaman" onchange="silabSetPageSize(\'' + safeKey + '\', this.value)">' + sizeOpts + '</select>' +
          pageBtns +
        '</div></div>';
    }
  };
  win.SilabPager = SilabPager;

  win.silabGoPage = function (key, newPage) {
    var st = PagerStore[key];
    if (!st) return;
    st.page = Math.max(1, parseInt(newPage, 10) || 1);
    if (typeof st.renderFn === 'function') st.renderFn();
  };
  win.silabSetPageSize = function (key, newSize) {
    var st = PagerStore[key];
    if (!st) return;
    st.size = newSize === 'all' ? 'all' : (parseInt(newSize, 10) || 10);
    st.page = 1;
    if (typeof st.renderFn === 'function') st.renderFn();
  };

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

  // === SIDEBAR SLIDER TOGGLE: MOBILE DRAWER + DESKTOP COLLAPSE (ITEM #9) ===
  win.toggleSidebar = function (force) {
    var sb = document.getElementById('sidebar');
    var ov = document.getElementById('sidebarOverlay');
    var winEl = document.getElementById('appWindow');
    var ic = document.getElementById('sidebarToggleIcon');
    if (!sb) return;
    if (window.innerWidth >= 992) {
      if (!winEl) return;
      var collapse = typeof force === 'boolean' ? !force : !winEl.classList.contains('sidebar-collapsed');
      winEl.classList.toggle('sidebar-collapsed', collapse);
      SafeStore.setL('silab_sidebar_collapsed', collapse ? '1' : '0');
      if (ic) ic.className = collapse ? 'fas fa-indent' : 'fas fa-bars';
      return;
    }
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

  // === DETEKSI RUTE PUBLIK (#verifikasi=... / #bukti=... / #darurat) & RIWAYAT BACK/FORWARD BACKOFFICE ===
  var ADMIN_ONLY_PAGES = { approval: 1, laporan: 1, notif: 1, users: 1, pengaturan: 1 };

  function isAllowedPageId(pageId) {
    if (!pageId || !document.getElementById('page-' + pageId)) return false;
    var isAdmin = State.user && String(State.user.role || '').toLowerCase() === 'admin';
    if (ADMIN_ONLY_PAGES[pageId] && !isAdmin) return false;
    return true;
  }

  function extractPageFromHash() {
    var hash = String(window.location.hash || '');
    if (hash.indexOf('#page=') === 0) {
      return decodeURIComponent(hash.slice('#page='.length)).trim();
    }
    return '';
  }

  function closeOpenModalsForHistoryNav() {
    if (!win.bootstrap || !win.bootstrap.Modal) return;
    document.querySelectorAll('.modal.show').forEach(function (el) {
      try { win.bootstrap.Modal.getOrCreateInstance(el).hide(); } catch (e) {}
    });
  }

  function hydrateVerifySettingsIfEmpty() {
    if (State.settings && Object.keys(State.settings).length > 0) return;
    if (!T.isConfigured()) return;
    Q('public.boot', {}).then(function (d) {
      if (d && d.settings) {
        State.publicData = d;
        State.settings = d.settings;
        applySettingsToUI(d.settings);
      }
    }).catch(function () {});
  }

  function checkHashOrQueryRoute(fromHistory) {
    var hash = String(window.location.hash || '');
    var search = new URLSearchParams(window.location.search || '');

    var verifyToken = search.get('token') || '';
    if (hash.indexOf('#verifikasi=') === 0) verifyToken = decodeURIComponent(hash.slice('#verifikasi='.length));
    else if (hash.indexOf('#verify=') === 0) verifyToken = decodeURIComponent(hash.slice('#verify='.length));

    var buktiCode = '';
    if (hash.indexOf('#bukti=') === 0) buktiCode = decodeURIComponent(hash.slice('#bukti='.length));
    else if (search.get('page') === 'bukti' && search.get('kode')) buktiCode = search.get('kode') + (search.get('sig') ? '.' + search.get('sig') : '');

    if (verifyToken || search.get('page') === 'verifikasi' || hash === '#verifikasi') {
      hydrateVerifySettingsIfEmpty();
      win.openVerifyLanding(verifyToken, { fromHistory: !!fromHistory });
      return true;
    }
    if (buktiCode) {
      hydrateVerifySettingsIfEmpty();
      win.openVerifyLanding(buktiCode, { fromHistory: !!fromHistory });
      return true;
    }
    if (hash === '#darurat') {
      setTimeout(openEmergencyModal, 250);
    }
    return false;
  }

  function handleBrowserHistoryNav(ev) {
    // 1. Jika tujuan adalah rute publik (#verifikasi / #bukti / #darurat)
    if (checkHashOrQueryRoute(true)) return;

    // 2. Jika sedang login di Backoffice, ikuti tombol Back / Forward (Redo) browser ke menu terkait
    if (State.token) {
      var st = (ev && ev.state) || {};
      var targetPage = st.silabPage || extractPageFromHash();
      if (targetPage) {
        var safePage = isAllowedPageId(targetPage) ? targetPage : 'dashboard';
        var verEl = document.getElementById('verifyLandingPage');
        var mainEl = document.getElementById('mainApp');
        var wasInVerify = verEl && !verEl.classList.contains('d-none');
        if (wasInVerify) {
          verEl.classList.add('d-none');
          if (mainEl) mainEl.classList.remove('d-none');
        }
        closeOpenModalsForHistoryNav();
        if (safePage !== State.currentPage || wasInVerify) {
          win.showPage(safePage, null, false, { fromHistory: true });
        }
        return;
      }
      // Jika user menekan Back di menu awal backoffice dan hash kosong, tetap jaga di halaman aktif backoffice
      var mainVisible = !document.getElementById('mainApp').classList.contains('d-none');
      if (mainVisible) {
        var cur = State.currentPage || 'dashboard';
        try { history.replaceState({ silabPage: cur }, '', '#page=' + cur); } catch (e) {}
      }
      return;
    }

    // 3. Jika belum login dan sebelumnya berada di Verifikasi, Back mengembalikan ke Portal Login
    var vEl = document.getElementById('verifyLandingPage');
    if (vEl && !vEl.classList.contains('d-none')) {
      showLoginPortal();
    }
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

  // === GOOGLE OAUTH 2.0 (PERBAIKAN LOGIN GOOGLE PASCA-LOGOUT DARURAT — ITEM #4) ===
  var _gsiWaitTimer = null;
  function initGoogleOAuth(clientId, forceRender) {
    var cid = String(clientId || State.googleClientId || SafeStore.getL('silab_g_cid') || '').trim();
    if (!cid) return;
    State.googleClientId = cid;
    SafeStore.setL('silab_g_cid', cid);

    var loginPage = document.getElementById('loginPage');
    if (loginPage && loginPage.classList.contains('d-none') && !forceRender) return;

    if (_gsiWaitTimer) { clearInterval(_gsiWaitTimer); _gsiWaitTimer = null; }
    var tries = 0;
    var mountBtn = function () {
      try {
        win.google.accounts.id.initialize({
          client_id: cid,
          callback: handleGoogleCredentialResponse,
          ux_mode: 'popup',
          auto_select: false,
          cancel_on_tap_outside: true
        });
        var wrap = document.getElementById('googleBtnRender');
        var fb = document.getElementById('btnGoogleFallback');
        if (wrap) {
          wrap.innerHTML = '';
          var boxW = Math.min(340, Math.max(240, (wrap.parentElement && wrap.parentElement.clientWidth) || 300));
          win.google.accounts.id.renderButton(wrap, {
            theme: 'outline', size: 'large', shape: 'pill', width: boxW, text: 'signin_with', locale: 'id'
          });
          if (fb) fb.classList.add('d-none');
        }
      } catch (e) {
        var fbErr = document.getElementById('btnGoogleFallback');
        if (fbErr) fbErr.classList.remove('d-none');
      }
    };

    if (win.google && win.google.accounts && win.google.accounts.id) {
      requestAnimationFrame(mountBtn);
      return;
    }

    _gsiWaitTimer = setInterval(function () {
      tries++;
      if (win.google && win.google.accounts && win.google.accounts.id) {
        clearInterval(_gsiWaitTimer);
        _gsiWaitTimer = null;
        mountBtn();
      } else if (tries > 30) {
        clearInterval(_gsiWaitTimer);
        _gsiWaitTimer = null;
      }
    }, 250);
  }
  win.initGoogleOAuth = initGoogleOAuth;

  win.triggerGoogleSignIn = function () {
    var cid = State.googleClientId || SafeStore.getL('silab_g_cid') || '';
    if (!cid) {
      Swal.fire({
        icon: 'info',
        title: 'Google OAuth 2.0 Belum Diatur',
        html: 'Kepala Lab dapat mengisi <b>Google OAuth Client ID</b> pada menu <i>Pengaturan → OAuth 2.0 & Darurat</i> setelah masuk pertama kali.'
      });
      return;
    }
    if (win.google && win.google.accounts && win.google.accounts.id) {
      initGoogleOAuth(cid, true);
      try {
        win.google.accounts.id.prompt(function (notif) {
          if (notif && (notif.isNotDisplayed() || notif.isSkippedMoment())) {
            toast('Silakan klik tombol "Sign in with Google" di atas untuk memilih akun Google Anda.', 'info');
          }
        });
      } catch (e) {}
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
      if (win.stopPresensiCamera) win.stopPresensiCamera();
      if (win.stopPresensiClock) win.stopPresensiClock();
      var oldToken = State.token;
      // Nonaktifkan Google One Tap auto-select & bersihkan sesi lokal dulu agar login ulang Google langsung mulus
      try {
        if (win.google && win.google.accounts && win.google.accounts.id) {
          win.google.accounts.id.disableAutoSelect();
          win.google.accounts.id.cancel();
        }
      } catch (e) {}
      if (oldToken) {
        M('auth.logout', {}, { diam: true, skipExpire: true, skipInvalidate: true }).catch(function () {});
      }
      Sesi.hapus();
      try { history.replaceState({ silabView: 'login' }, '', window.location.pathname); } catch (e) {}
      showLoginPortal();
      // Pastikan tombol Google OAuth dirender ulang saat #loginPage sudah tampil
      requestAnimationFrame(function () {
        initGoogleOAuth(State.googleClientId || SafeStore.getL('silab_g_cid'), true);
      });
      toast('Berhasil keluar dari sistem.');
    });
  };

  // === PORTAL PUBLIK ===
  function showLoginPortal() {
    document.getElementById('verifyLandingPage').classList.add('d-none');
    document.getElementById('mainApp').classList.add('d-none');
    document.getElementById('loginPage').classList.remove('d-none');
    scrollToTopAll();
    if (State.googleClientId || SafeStore.getL('silab_g_cid')) {
      requestAnimationFrame(function () { initGoogleOAuth(State.googleClientId || SafeStore.getL('silab_g_cid'), true); });
    }
    loadPublicPortal(true);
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
      maybeShowPopupPengumuman('front');
    }).catch(function (err) {
      var box = document.getElementById('publicLabContainer');
      if (box) box.innerHTML = '<div class="col-12"><div class="alert alert-warning small">' + esc(err.message) + ' <button class="btn btn-sm btn-outline-primary ms-2" onclick="openApiConfigModal()">Atur URL API</button></div></div>';
    });
  }

  function syncDocumentTitleAndVersion(s) {
    var cfgVer = (win.SILAB_CONFIG && win.SILAB_CONFIG.APP_VERSION) || '';
    var srvVer = (T && T.API && T.API.versiServer) || '';
    var ver = cfgVer || srvVer || '2.3.0';
    var judul = (s && s.judul) ? s.judul : 'Sistem Informasi Laboratorium Prodi IPII UIN Antasari';
    document.title = 'SILABIPII v' + ver + ' - ' + judul;
  }

  function applySettingsToUI(s) {
    if (!s) return;
    syncDocumentTitleAndVersion(s);
    var j = s.judul || 'Lab IPII UIN Antasari';
    var d = s.deskripsi || 'Sistem Informasi & E-Sertifikat Laboratorium';
    ['publicJudul', 'sidebarBrandText'].forEach(function (id) { var el = document.getElementById(id); if (el) el.textContent = j; });
    var elD = document.getElementById('publicDeskripsi'); if (elD) elD.textContent = d;

    // Warna tema kustom & favicon (Item #7)
    if (s.primary_color) applyCustomThemeColors(s.primary_color, s.accent_color || '#ec4899');
    if (s.favicon_url) applyFavicon(s.favicon_url);

    // Logo header
    var logoHtml = (s.logoType === 'image' && s.logoValue)
      ? '<img src="' + esc(s.logoValue) + '" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" />'
      : '<i class="fas ' + esc(s.logoValue || 'fa-flask') + '"></i>';
    var c1 = document.getElementById('publicLogoContainer'); if (c1) c1.innerHTML = logoHtml;
    var c2 = document.getElementById('sidebarBrandIconContainer'); if (c2) c2.innerHTML = logoHtml;

    // Kustomisasi gambar halaman depan sebelum login (Banner responsif + Latar kotak login konsisten + Logo Verifikasi)
    var banWrap = document.getElementById('portalCustomBannerWrap');
    var ban = document.getElementById('portalCustomBannerImg');
    if (ban && banWrap) {
      if (s.portal_banner_url) { ban.src = s.portal_banner_url; banWrap.classList.remove('d-none'); }
      else { ban.src = ''; banWrap.classList.add('d-none'); }
    }
    var lBox = document.getElementById('portalLoginBox');
    if (lBox) {
      if (s.portal_bg_url) {
        var safeBg = String(s.portal_bg_url).replace(/["'()\\]/g, '');
        lBox.style.setProperty('--portal-login-bg', 'url("' + safeBg + '")');
        lBox.classList.add('has-custom-bg');
      } else {
        lBox.style.removeProperty('--portal-login-bg');
        lBox.classList.remove('has-custom-bg');
      }
    }
    var badgeEl = document.getElementById('loginBadgeBox');
    if (badgeEl) {
      badgeEl.innerHTML = s.login_badge_url
        ? '<img src="' + esc(s.login_badge_url) + '" alt="Lencana Login" />'
        : '<i class="fas fa-shield-halved"></i>';
    }
    var verifyEl = document.getElementById('verifyBrandIconContainer');
    if (verifyEl) {
      var vLogo = String(s.verify_logo_url || '').trim();
      if (/^(https?:|data:|\/)/i.test(vLogo)) {
        verifyEl.innerHTML = '<img src="' + esc(vLogo) + '" alt="Logo Verifikasi SILabIPII" />';
      } else if (/^fa-[a-z0-9-]+$/i.test(vLogo)) {
        verifyEl.innerHTML = '<i class="fas ' + esc(vLogo) + '"></i>';
      } else {
        verifyEl.innerHTML = '<i class="fas fa-certificate"></i>';
      }
    }
  }
  win.applySettingsToUI = applySettingsToUI;

  function parseLabImages(lab) {
    try {
      var arr = JSON.parse((lab && lab.gambar_json) || '[]');
      return Array.isArray(arr) ? arr.filter(Boolean) : [];
    } catch (e) { return []; }
  }
  win.parseLabImages = parseLabImages;

  function getStokInfo(item, fallbackDipinjam) {
    var total = parseInt((item && (item.jumlah_total !== undefined ? item.jumlah_total : item.jumlah)) || 0, 10) || 0;
    var dipinjam = (item && item.dipinjam !== undefined)
      ? (parseInt(item.dipinjam, 10) || 0)
      : (parseInt(fallbackDipinjam || 0, 10) || 0);
    var tersedia = (item && item.stok_tersedia !== undefined)
      ? Math.max(0, parseInt(item.stok_tersedia, 10) || 0)
      : Math.max(0, total - dipinjam);
    return { total: total, dipinjam: dipinjam, tersedia: tersedia };
  }
  win.getStokInfo = getStokInfo;

  win.renderPublicSection = function (section, resetPage) {
    var d = State.publicData;
    if (!d) return;

    if (!section || section === 'lab') {
      var labBox = document.getElementById('publicLabContainer');
      var today = new Date().toISOString().slice(0, 10);
      if (labBox) {
        var labs = d.lab || [];
        var pgLab = SilabPager.slice('pub_lab', labs, {
          defaultSize: 4, mode: 'simple', containerId: 'pubPagerLab', unit: 'ruang lab', hideIfSingle: true,
          resetPage: !!resetPage, renderFn: function () { win.renderPublicSection('lab'); }
        });
        labBox.innerHTML = pgLab.items.length ? pgLab.items.map(function (l) {
          var busy = (d.pinjamLab || []).find(function (p) { return String(p.lab_id).toLowerCase() === String(l.nama).toLowerCase() && String(p.tanggal).slice(0, 10) === today; });
          var badge = busy ? '<span class="badge rounded-pill pill-inuse">Terjadwal Hari Ini</span>' : '<span class="badge rounded-pill pill-valid">Tersedia</span>';
          var imgs = parseLabImages(l);
          var thumbHtml = imgs.length ? '<img src="' + esc(imgs[0]) + '" class="lab-card-thumb" alt="' + esc(l.nama) + '" />' : '';
          var photoPill = '<span class="badge rounded-pill bg-primary-subtle text-primary small mt-2"><i class="fas fa-images me-1"></i>' + (imgs.length ? ('Lihat Galeri (' + imgs.length + ' Foto)') : 'Lihat Detail Lab') + '</span>';
          return '<div class="col-md-6"><div class="portal-card h-100 lab-card-clickable" onclick="openLabGalleryPreview(\'' + esc(l.id) + '\')">' + thumbHtml + '<div class="d-flex justify-content-between align-items-start gap-2 mb-1"><h6 class="fw-bold mb-0 text-primary">' + esc(l.nama) + '</h6>' + badge + '</div><div class="small text-muted"><i class="fas fa-location-dot me-1"></i>' + esc(l.lokasi) + ' · Kapasitas ' + esc(l.kapasitas) + ' org</div><div class="small text-muted mt-1"><i class="fas fa-user-tie me-1"></i>PIC: ' + esc(l.pic) + '</div>' + photoPill + '</div></div>';
        }).join('') : '<div class="col-12 text-center text-muted py-4">Belum ada data ruang laboratorium.</div>';
      }
    }

    if (!section || section === 'jadwal') {
      var jBody = document.getElementById('publicJadwalBody');
      if (jBody) {
        var qJ = String((document.getElementById('pubSearchJadwal') || {}).value || '').toLowerCase().trim();
        var rowsJ = (d.pinjamLab || []).slice().reverse().filter(function (p) {
          return !qJ || (String(p.tanggal) + ' ' + String(p.lab_id) + ' ' + String(p.mata_kuliah) + ' ' + String(p.dosen_asisten)).toLowerCase().indexOf(qJ) !== -1;
        });
        var pgJ = SilabPager.slice('pub_jadwal', rowsJ, {
          defaultSize: 5, mode: 'simple', containerId: 'pubPagerJadwal', unit: 'jadwal',
          resetPage: !!resetPage, renderFn: function () { win.renderPublicSection('jadwal'); }
        });
        jBody.innerHTML = pgJ.items.length ? pgJ.items.map(function (p) {
          return '<tr><td><b>' + esc(p.tanggal) + '</b><div class="small text-muted">' + esc(p.jam_mulai) + ' - ' + esc(p.jam_selesai) + '</div></td><td>' + esc(p.lab_id) + '</td><td>' + esc(p.mata_kuliah) + '<div class="small text-muted">' + esc(p.dosen_asisten) + '</div></td><td><span class="badge rounded-pill pill-valid">Disetujui</span></td></tr>';
        }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Belum ada jadwal penggunaan lab terdaftar.</td></tr>';
      }
    }

    if (!section || section === 'stok') {
      var sBody = document.getElementById('publicStokBody');
      if (sBody) {
        var qS = String((document.getElementById('pubSearchStok') || {}).value || '').toLowerCase().trim();
        var fType = String((document.getElementById('pubFilterStokType') || {}).value || '');
        var allItems = (d.alat || []).map(function (a) {
          var dipFb = (d.pinjamAlat || []).filter(function (p) { return String(p.barang_id).trim().toLowerCase() === String(a.nama_barang).trim().toLowerCase(); }).reduce(function (s, p) { return s + (parseInt(p.jumlah || 0, 10) || 0); }, 0);
          return { kind: 'alat', raw: a, nama: a.nama_barang, kode: a.kode_barang, kat: 'Alat · ' + (a.kategori || '-'), satuan: a.satuan || 'Unit', st: getStokInfo(a, dipFb) };
        }).concat((d.koleksi || []).map(function (k) {
          var dipFb = (d.pinjamKoleksi || []).filter(function (p) { return String(p.koleksi_id).trim().toLowerCase() === String(k.judul).trim().toLowerCase(); }).reduce(function (s, p) { return s + (parseInt(p.jumlah || 0, 10) || 0); }, 0);
          return { kind: 'koleksi', raw: k, nama: k.judul, kode: k.kode_koleksi, kat: 'Koleksi · ' + (k.kategori || '-'), satuan: 'Eks', st: getStokInfo(k, dipFb) };
        }));
        var filteredS = allItems.filter(function (it) {
          return (!fType || it.kind === fType) && (!qS || (String(it.nama) + ' ' + String(it.kode) + ' ' + String(it.kat)).toLowerCase().indexOf(qS) !== -1);
        });
        var pgS = SilabPager.slice('pub_stok', filteredS, {
          defaultSize: 5, mode: 'simple', containerId: 'pubPagerStok', unit: 'item',
          resetPage: !!resetPage, renderFn: function () { win.renderPublicSection('stok'); }
        });
        sBody.innerHTML = pgS.items.length ? pgS.items.map(function (it) {
          var isAlat = it.kind === 'alat';
          var th = it.raw.gambar_url
            ? '<img src="' + esc(it.raw.gambar_url) + '" class="inv-cover-thumb me-2" alt="" />'
            : '<div class="inv-cover-thumb me-2 d-inline-flex align-items-center justify-content-center ' + (isAlat ? 'text-primary' : 'text-info') + '"><i class="fas ' + (isAlat ? 'fa-tools' : 'fa-book') + '"></i></div>';
          var badgeTxt = it.st.tersedia > 0 ? ('Tersedia: ' + it.st.tersedia) : ('Habis (Dipinjam: ' + it.st.dipinjam + ')');
          return '<tr style="cursor:pointer;" onclick="openInvPreviewModal(\'' + it.kind + '\',\'' + esc(it.raw.id) + '\')"><td><div class="d-flex align-items-center">' + th + '<div><b class="text-primary">' + esc(it.nama) + '</b><div class="small text-muted"><code>' + esc(it.kode) + '</code> · Klik lihat gambar</div></div></div></td><td>' + esc(it.kat) + '</td><td><b>' + it.st.tersedia + '</b> / ' + it.st.total + ' ' + esc(it.satuan) + '</td><td><span class="badge rounded-pill ' + (it.st.tersedia > 0 ? 'pill-valid' : 'pill-revoked') + '">' + badgeTxt + '</span></td></tr>';
        }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Data inventaris tidak ditemukan.</td></tr>';
      }
    }

    if (!section || section === 'dipinjam') {
      var dBody = document.getElementById('publicDipinjamBody');
      if (dBody) {
        var loans = (d.pinjamAlat || []).map(function (p) { return { item: p.barang_id, peminjam: p.nama_peminjam, jml: p.jumlah, kembali: p.tanggal_kembali }; })
          .concat((d.pinjamKoleksi || []).map(function (p) { return { item: p.koleksi_id, peminjam: p.nama_peminjam, jml: p.jumlah, kembali: p.tanggal_kembali }; }));
        var pgD = SilabPager.slice('pub_dipinjam', loans, {
          defaultSize: 5, mode: 'simple', containerId: 'pubPagerDipinjam', unit: 'pinjaman',
          resetPage: !!resetPage, renderFn: function () { win.renderPublicSection('dipinjam'); }
        });
        dBody.innerHTML = pgD.items.length ? pgD.items.map(function (x) {
          return '<tr><td>' + esc(x.item) + '</td><td>' + esc(x.peminjam) + '</td><td>' + esc(x.jml) + '</td><td><span class="badge rounded-pill pill-pending">' + esc(x.kembali) + '</span></td></tr>';
        }).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">Tidak ada alat/koleksi yang sedang dipinjam.</td></tr>';
      }
    }

    if (!section || section === 'sop') {
      var sopL = document.getElementById('publicSopList');
      if (sopL) {
        var qSop = String((document.getElementById('pubSearchSop') || {}).value || '').toLowerCase().trim();
        var sops = (d.sop || []).filter(function (s) {
          return !qSop || (String(s.judul) + ' ' + String(s.kategori) + ' ' + String(s.deskripsi)).toLowerCase().indexOf(qSop) !== -1;
        });
        var pgSop = SilabPager.slice('pub_sop', sops, {
          defaultSize: 4, mode: 'simple', containerId: 'pubPagerSop', unit: 'SOP',
          resetPage: !!resetPage, renderFn: function () { win.renderPublicSection('sop'); }
        });
        sopL.innerHTML = pgSop.items.length ? pgSop.items.map(function (s) {
          var cov = s.cover_url ? '<img src="' + esc(s.cover_url) + '" class="doc-cover-thumb" alt="Cover SOP" />' : '<div class="doc-cover-placeholder"><i class="fas fa-file-contract"></i></div>';
          return '<li class="d-flex justify-content-between align-items-center gap-2 py-2 border-bottom"><div class="d-flex align-items-center gap-2">' + cov + '<div><b>' + esc(s.judul) + '</b><div class="small text-muted">' + esc(s.kategori) + '</div></div></div><div class="d-flex gap-1 flex-shrink-0"><button type="button" class="btn btn-sm btn-outline-secondary rounded-pill" onclick="openDocReaderModal(\'' + esc(s.judul).replace(/'/g, '') + '\',\'SOP · ' + esc(s.kategori).replace(/'/g, '') + '\',\'' + esc(s.file) + '\')"><i class="fas fa-eye me-1"></i>Preview</button><a class="btn btn-sm btn-outline-primary rounded-pill" href="' + esc(s.file) + '" target="_blank" rel="noopener"><i class="fas fa-download"></i></a></div></li>';
        }).join('') : '<li class="text-muted small py-2">Belum ada dokumen SOP.</li>';
      }
    }

    if (!section || section === 'modul') {
      var modL = document.getElementById('publicModulList');
      if (modL) {
        var qMod = String((document.getElementById('pubSearchModul') || {}).value || '').toLowerCase().trim();
        var mods = (d.modul || []).filter(function (m) {
          return !qMod || (String(m.nama_modul) + ' ' + String(m.mata_kuliah) + ' ' + String(m.semester)).toLowerCase().indexOf(qMod) !== -1;
        });
        var pgMod = SilabPager.slice('pub_modul', mods, {
          defaultSize: 4, mode: 'simple', containerId: 'pubPagerModul', unit: 'modul',
          resetPage: !!resetPage, renderFn: function () { win.renderPublicSection('modul'); }
        });
        modL.innerHTML = pgMod.items.length ? pgMod.items.map(function (m) {
          var cov = m.cover_url ? '<img src="' + esc(m.cover_url) + '" class="doc-cover-thumb" alt="Cover Modul" />' : '<div class="doc-cover-placeholder"><i class="fas fa-book-open"></i></div>';
          return '<li class="d-flex justify-content-between align-items-center gap-2 py-2 border-bottom"><div class="d-flex align-items-center gap-2">' + cov + '<div><b>' + esc(m.nama_modul) + '</b><div class="small text-muted">' + esc(m.mata_kuliah) + ' · Smt ' + esc(m.semester) + '</div></div></div><div class="d-flex gap-1 flex-shrink-0"><button type="button" class="btn btn-sm btn-outline-secondary rounded-pill" onclick="openDocReaderModal(\'' + esc(m.nama_modul).replace(/'/g, '') + '\',\'' + esc(m.mata_kuliah).replace(/'/g, '') + ' · Smt ' + esc(m.semester) + '\',\'' + esc(m.file) + '\')"><i class="fas fa-eye me-1"></i>Preview</button><a class="btn btn-sm btn-outline-primary rounded-pill" href="' + esc(m.file) + '" target="_blank" rel="noopener"><i class="fas fa-download"></i></a></div></li>';
        }).join('') : '<li class="text-muted small py-2">Belum ada modul praktikum.</li>';
      }
    }
  };

  function renderPublicPortal(d) {
    var certC = document.getElementById('publicCertCount');
    if (certC) certC.textContent = d.certPublishedCount || 0;
    win.renderPublicSection('', false);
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

    // Pulihkan preferensi sidebar desktop (Item #9)
    if (window.innerWidth >= 992) {
      var colPref = SafeStore.getL('silab_sidebar_collapsed') === '1';
      var winEl = document.getElementById('appWindow');
      if (winEl) winEl.classList.toggle('sidebar-collapsed', colPref);
      var ic = document.getElementById('sidebarToggleIcon');
      if (ic) ic.className = colPref ? 'fas fa-indent' : 'fas fa-bars';
    }

    var hashPg = extractPageFromHash();
    var startPage = isAllowedPageId(hashPg) ? hashPg : 'dashboard';
    showPage(startPage, document.querySelector('[data-page="' + startPage + '"]'), false, { replaceHistory: true });
    maybeShowPopupPengumuman('back');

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
    presensi: function () { return [['presensi.list', {}]]; },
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
    pengaturan: function () { return [['security.get', {}], ['struk.list', {}], ['presensi.locations', {}]]; }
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

  win.showPage = function (pageId, navEl, forceFresh, navOpts) {
    navOpts = navOpts || {};
    if (!isAllowedPageId(pageId)) pageId = 'dashboard';
    var prevPage = State.currentPage;
    State.currentPage = pageId;
    State.navSeq++;
    var mySeq = State.navSeq;

    document.querySelectorAll('.app-page').forEach(function (p) { p.classList.add('d-none'); });
    var target = document.getElementById('page-' + pageId);
    if (target) target.classList.remove('d-none');
    if (pageId !== 'presensi' && win.stopPresensiCamera) win.stopPresensiCamera();

    document.querySelectorAll('#sidebarNavList .nav-item-custom').forEach(function (n) { n.classList.remove('active'); });
    var actNav = navEl || document.querySelector('#sidebarNavList [data-page="' + pageId + '"]');
    if (actNav) actNav.classList.add('active');
    if (window.innerWidth < 992) win.toggleSidebar(false);

    // Sinkronkan riwayat browser (Back & Forward / Redo) tanpa reload & 100% aman di dalam iframe
    if (!navOpts.fromHistory) {
      var targetHash = '#page=' + encodeURIComponent(pageId);
      try {
        if (navOpts.replaceHistory) {
          history.replaceState({ silabPage: pageId }, '', targetHash);
        } else if (prevPage !== pageId || window.location.hash !== targetHash) {
          history.pushState({ silabPage: pageId }, '', targetHash);
        }
      } catch (e) {}
    }

    // Otomatis gulir kembali ke paling atas saat berpindah modul (Item #6)
    scrollToTopAll();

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
        State.cacheLists.Approval = rows;
        win.filterApprovalTable(false);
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
    } else if (pageId === 'presensi') {
      if (win.loadPresensiPage) win.loadPresensiPage(force);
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
      if (d.alatList) State.cacheLists.Inventaris = d.alatList;
      if (d.koleksiList) State.cacheLists.InventarisKoleksi = d.koleksiList;
      bi.innerHTML = (d.alatList || []).slice(0, 4).map(function (a) {
        var st = getStokInfo(a);
        var subColor = st.tersedia > 0 ? 'text-success' : 'text-danger fw-semibold';
        var btnHtml = st.tersedia > 0
          ? '<button class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2" onclick="showPage(\'pinjamalat\'); openModalPinjamAlat(\'' + esc(a.nama_barang).replace(/'/g, '') + '\');">Pinjam</button>'
          : '<span class="badge rounded-pill pill-revoked">Habis</span>';
        return '<div class="d-flex justify-content-between align-items-center py-2 border-bottom"><div><div class="fw-semibold small">' + esc(a.nama_barang) + '</div><div class="' + subColor + '" style="font-size:0.75rem;">Tersedia: ' + st.tersedia + ' / ' + st.total + ' ' + esc(a.satuan || 'Unit') + (st.dipinjam > 0 ? ' · Dipinjam: ' + st.dipinjam : '') + '</div></div>' + btnHtml + '</div>';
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

  win.filterLabTable = function (resetPage) {
    var q = String((document.getElementById('searchLab') || {}).value || '').toLowerCase().trim();
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.Laboratorium || []).filter(function (r) {
      return !q || (String(r.nama) + ' ' + String(r.lokasi) + ' ' + String(r.pic) + ' ' + String(r.deskripsi || '')).toLowerCase().indexOf(q) !== -1;
    });
    var pg = SilabPager.slice('bo_lab', rows, {
      defaultSize: 10, containerId: 'pagerLab', unit: 'ruang lab',
      resetPage: !!resetPage, renderFn: function () { win.filterLabTable(false); }
    });
    document.getElementById('tblDataLab').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var imgs = parseLabImages(r);
      var galBtn = '<button class="btn btn-sm btn-outline-info me-1" title="Lihat Galeri Foto" onclick="openLabGalleryPreview(\'' + esc(r.id) + '\')"><i class="fas fa-images"></i> ' + imgs.length + '</button>';
      var act = isAdmin ? '<td>' + galBtn + '<button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'lab\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'Laboratorium\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button></td>' : '';
      return '<tr><td><b>' + esc(r.nama) + '</b><div class="small text-muted">' + esc(r.deskripsi || '') + '</div></td><td>' + esc(r.lokasi) + '</td><td>' + esc(r.kapasitas) + ' org</td><td>' + esc(r.pic) + '</td><td>' + statusBadge(r.status) + '</td>' + act + '</tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada data laboratorium.</td></tr>';
  };
  function renderTableLab(rows) { State.cacheLists.Laboratorium = rows || []; win.filterLabTable(false); }

  win.filterInventarisTable = function (resetPage) {
    var q = String((document.getElementById('searchAlat') || {}).value || '').toLowerCase().trim();
    var k = String((document.getElementById('filterKondisi') || {}).value || '');
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.Inventaris || []).filter(function (r) {
      return (!q || (String(r.nama_barang) + ' ' + String(r.kode_barang) + ' ' + String(r.kategori) + ' ' + String(r.lokasi_simpan)).toLowerCase().indexOf(q) !== -1) && (!k || r.kondisi === k);
    });
    var pg = SilabPager.slice('bo_alat', rows, {
      defaultSize: 10, containerId: 'pagerInventaris', unit: 'alat',
      resetPage: !!resetPage, renderFn: function () { win.filterInventarisTable(false); }
    });
    document.getElementById('tblInventaris').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var st = getStokInfo(r);
      var stokHtml = '<span class="badge rounded-pill ' + (st.tersedia > 0 ? 'pill-valid' : 'pill-revoked') + '">' +
        (st.tersedia > 0 ? ('Tersedia: ' + st.tersedia + ' / ' + st.total) : ('Habis (0 / ' + st.total + ')')) +
        ' ' + esc(r.satuan || 'Unit') + '</span>' +
        (st.dipinjam > 0 ? '<div class="small text-muted mt-1">Dipinjam: ' + st.dipinjam + '</div>' : '');
      var th = r.gambar_url
        ? '<img src="' + esc(r.gambar_url) + '" class="inv-cover-thumb me-2" onclick="openInvPreviewModal(\'alat\',\'' + esc(r.id) + '\')" alt="" />'
        : '<div class="inv-cover-thumb me-2 d-inline-flex align-items-center justify-content-center text-primary" onclick="openInvPreviewModal(\'alat\',\'' + esc(r.id) + '\')"><i class="fas fa-tools"></i></div>';
      var dmgIcon = r.foto_rusak_url ? ' <i class="fas fa-camera text-danger" title="Ada foto bukti kerusakan"></i>' : '';
      var barBtn = '<button class="btn btn-sm btn-outline-secondary me-1" title="Cetak Barcode" onclick="openBarcodePrintSingle(\'alat\',\'' + esc(r.id) + '\')"><i class="fas fa-barcode"></i></button>';
      var pinjamUserBtn = st.tersedia > 0
        ? '<button class="btn btn-sm btn-outline-primary rounded-pill" onclick="showPage(\'pinjamalat\'); openModalPinjamAlat(\'' + esc(r.nama_barang).replace(/'/g, '') + '\');">Pinjam</button>'
        : '<button class="btn btn-sm btn-outline-secondary rounded-pill" disabled title="Sedang dipinjam pengguna lain">Habis</button>';
      var act = isAdmin
        ? barBtn + '<button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'alat\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'Inventaris\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>'
        : barBtn + pinjamUserBtn;
      return '<tr><td><input type="checkbox" class="form-check-input inv-chk-alat" value="' + esc(r.id) + '" /></td><td><code>' + esc(r.kode_barang) + '</code></td><td><div class="d-flex align-items-center">' + th + '<b style="cursor:pointer;" onclick="openInvPreviewModal(\'alat\',\'' + esc(r.id) + '\')">' + esc(r.nama_barang) + '</b></div></td><td>' + esc(r.kategori) + '</td><td>' + stokHtml + '</td><td>' + statusBadge(r.kondisi) + dmgIcon + '</td><td>' + esc(r.lokasi_simpan) + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="8" class="text-center text-muted py-3">Data alat tidak ditemukan.</td></tr>';
  };

  win.filterKoleksiTable = function (resetPage) {
    var q = String((document.getElementById('searchKoleksi') || {}).value || '').toLowerCase().trim();
    var k = String((document.getElementById('filterKatKoleksi') || {}).value || '');
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.InventarisKoleksi || []).filter(function (r) {
      return (!q || (String(r.judul) + ' ' + String(r.kode_koleksi) + ' ' + String(r.pengarang) + ' ' + String(r.tahun)).toLowerCase().indexOf(q) !== -1) && (!k || r.kategori === k);
    });
    var pg = SilabPager.slice('bo_koleksi', rows, {
      defaultSize: 10, containerId: 'pagerKoleksi', unit: 'koleksi',
      resetPage: !!resetPage, renderFn: function () { win.filterKoleksiTable(false); }
    });
    document.getElementById('tblInventarisKoleksi').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var st = getStokInfo(r);
      var stokHtml = '<span class="badge rounded-pill ' + (st.tersedia > 0 ? 'pill-valid' : 'pill-revoked') + '">' +
        (st.tersedia > 0 ? ('Tersedia: ' + st.tersedia + ' / ' + st.total) : ('Habis (0 / ' + st.total + ')')) + '</span>' +
        (st.dipinjam > 0 ? '<div class="small text-muted mt-1">Dipinjam: ' + st.dipinjam + '</div>' : '');
      var th = r.gambar_url
        ? '<img src="' + esc(r.gambar_url) + '" class="inv-cover-thumb me-2" onclick="openInvPreviewModal(\'koleksi\',\'' + esc(r.id) + '\')" alt="" />'
        : '<div class="inv-cover-thumb me-2 d-inline-flex align-items-center justify-content-center text-info" onclick="openInvPreviewModal(\'koleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-book"></i></div>';
      var dmgIcon = r.foto_rusak_url ? ' <i class="fas fa-camera text-danger" title="Ada foto bukti kerusakan"></i>' : '';
      var barBtn = '<button class="btn btn-sm btn-outline-secondary me-1" title="Cetak Barcode" onclick="openBarcodePrintSingle(\'koleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-barcode"></i></button>';
      var pinjamUserBtn = st.tersedia > 0
        ? '<button class="btn btn-sm btn-outline-primary rounded-pill" onclick="showPage(\'pinjamkoleksi\'); openModalPinjamKoleksi(\'' + esc(r.judul).replace(/'/g, '') + '\');">Pinjam</button>'
        : '<button class="btn btn-sm btn-outline-secondary rounded-pill" disabled title="Sedang dipinjam pengguna lain">Habis</button>';
      var act = isAdmin
        ? barBtn + '<button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'koleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'InventarisKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>'
        : barBtn + pinjamUserBtn;
      return '<tr><td><input type="checkbox" class="form-check-input inv-chk-koleksi" value="' + esc(r.id) + '" /></td><td><code>' + esc(r.kode_koleksi) + '</code></td><td><div class="d-flex align-items-center">' + th + '<b style="cursor:pointer;" onclick="openInvPreviewModal(\'koleksi\',\'' + esc(r.id) + '\')">' + esc(r.judul) + '</b></div></td><td>' + esc(r.kategori) + '</td><td>' + esc(r.pengarang) + '</td><td>' + esc(r.tahun) + '</td><td>' + stokHtml + '</td><td>' + statusBadge(r.kondisi || 'Baik') + dmgIcon + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="9" class="text-center text-muted py-3">Data koleksi tidak ditemukan.</td></tr>';
  };

  win.filterPinjamLabTable = function (resetPage) {
    var rows = State.cacheLists.PeminjamanLab || [];
    var isAdmin = State.user && State.user.role === 'Admin';
    var q = String((document.getElementById('searchPinjamLab') || {}).value || '').toLowerCase().trim();
    var stF = String((document.getElementById('filterStatusPinjamLab') || {}).value || '');
    var mine = (isAdmin ? rows : rows.filter(function (r) { return String(r.user_id).toLowerCase() === String(State.user.username).toLowerCase(); }))
      .slice().reverse().filter(function (r) {
        return (!stF || r.status === stF) &&
          (!q || (String(r.tanggal) + ' ' + String(r.lab_id) + ' ' + String(r.mata_kuliah) + ' ' + String(r.nama_peminjam) + ' ' + String(r.nomor_surat || '') + ' ' + String(r.kode_bukti || '')).toLowerCase().indexOf(q) !== -1);
      });
    var pg = SilabPager.slice('bo_pinjamlab', mine, {
      defaultSize: 10, containerId: 'pagerPinjamLab', unit: 'pengajuan',
      resetPage: !!resetPage, renderFn: function () { win.filterPinjamLabTable(false); }
    });
    document.getElementById('tblPinjamLab').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var canDel = isAdmin || r.status === 'Pending';
      return '<tr><td><b>' + esc(r.tanggal) + '</b><div class="small text-muted">' + esc(r.jam_mulai) + ' - ' + esc(r.jam_selesai) + '</div></td><td>' + esc(r.lab_id) + '</td><td>' + esc(r.mata_kuliah) + '<div class="small text-muted">' + esc(r.dosen_asisten) + '</div></td><td>' + esc(r.nama_peminjam) + '</td><td><div class="small font-monospace fw-bold">' + esc(r.nomor_surat || r.kode_bukti || '-') + '</div><code class="small">' + esc(r.kode_bukti || '') + '</code></td><td>' + statusBadge(r.status) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" title="Bukti Pengajuan & QR" onclick="openBuktiStruk(\'PeminjamanLab\',\'' + esc(r.id) + '\')"><i class="fas fa-ticket"></i></button>' + (canDel ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'PeminjamanLab\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Belum ada pengajuan peminjaman ruang lab.</td></tr>';
  };
  function renderTablePinjamLab(rows) { State.cacheLists.PeminjamanLab = rows || []; win.filterPinjamLabTable(false); }

  win.filterPinjamAlatTable = function (resetPage) {
    var rows = State.cacheLists.PeminjamanAlat || [];
    var isAdmin = State.user && State.user.role === 'Admin';
    var q = String((document.getElementById('searchPinjamAlat') || {}).value || '').toLowerCase().trim();
    var stF = String((document.getElementById('filterStatusPinjamAlat') || {}).value || '');
    var mine = (isAdmin ? rows : rows.filter(function (r) { return String(r.user_id).toLowerCase() === String(State.user.username).toLowerCase(); }))
      .slice().reverse().filter(function (r) {
        return (!stF || r.status === stF) &&
          (!q || (String(r.barang_id) + ' ' + String(r.nama_peminjam) + ' ' + String(r.nomor_surat || '') + ' ' + String(r.kode_bukti || '') + ' ' + String(r.tanggal_pinjam)).toLowerCase().indexOf(q) !== -1);
      });
    var pg = SilabPager.slice('bo_pinjamalat', mine, {
      defaultSize: 10, containerId: 'pagerPinjamAlat', unit: 'peminjaman',
      resetPage: !!resetPage, renderFn: function () { win.filterPinjamAlatTable(false); }
    });
    document.getElementById('tblPinjamAlat').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var retBtn = (isAdmin && r.status === 'Dipinjam') ? '<button class="btn btn-sm btn-outline-success me-1" title="Tandai Kembali" onclick="markReturned(\'PeminjamanAlat\',\'' + esc(r.id) + '\')"><i class="fas fa-check"></i></button>' : '';
      var canDel = isAdmin || r.status === 'Pending';
      return '<tr><td><b>' + esc(r.barang_id) + '</b><div class="small font-monospace text-muted">' + esc(r.nomor_surat || r.kode_bukti || '') + '</div></td><td>' + esc(r.jumlah) + '</td><td>' + esc(r.tanggal_pinjam) + '</td><td>' + esc(r.tanggal_kembali) + '</td><td>' + esc(r.nama_peminjam) + '</td><td>' + statusBadge(r.status) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" title="Bukti Peminjaman & QR" onclick="openBuktiStruk(\'PeminjamanAlat\',\'' + esc(r.id) + '\')"><i class="fas fa-ticket"></i></button>' + retBtn + (canDel ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'PeminjamanAlat\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Belum ada peminjaman alat.</td></tr>';
  };
  function renderTablePinjamAlat(rows) { State.cacheLists.PeminjamanAlat = rows || []; win.filterPinjamAlatTable(false); }

  win.filterPinjamKoleksiTable = function (resetPage) {
    var rows = State.cacheLists.PeminjamanKoleksi || [];
    var isAdmin = State.user && State.user.role === 'Admin';
    var q = String((document.getElementById('searchPinjamKoleksi') || {}).value || '').toLowerCase().trim();
    var stF = String((document.getElementById('filterStatusPinjamKoleksi') || {}).value || '');
    var mine = (isAdmin ? rows : rows.filter(function (r) { return String(r.user_id).toLowerCase() === String(State.user.username).toLowerCase(); }))
      .slice().reverse().filter(function (r) {
        return (!stF || r.status === stF) &&
          (!q || (String(r.koleksi_id) + ' ' + String(r.nama_peminjam) + ' ' + String(r.nomor_surat || '') + ' ' + String(r.kode_bukti || '') + ' ' + String(r.tanggal_pinjam)).toLowerCase().indexOf(q) !== -1);
      });
    var pg = SilabPager.slice('bo_pinjamkoleksi', mine, {
      defaultSize: 10, containerId: 'pagerPinjamKoleksi', unit: 'peminjaman',
      resetPage: !!resetPage, renderFn: function () { win.filterPinjamKoleksiTable(false); }
    });
    document.getElementById('tblPinjamKoleksi').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var retBtn = (isAdmin && r.status === 'Dipinjam') ? '<button class="btn btn-sm btn-outline-success me-1" title="Tandai Kembali" onclick="markReturned(\'PeminjamanKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-check"></i></button>' : '';
      var canDel = isAdmin || r.status === 'Pending';
      return '<tr><td><b>' + esc(r.koleksi_id) + '</b><div class="small font-monospace text-muted">' + esc(r.nomor_surat || r.kode_bukti || '') + '</div></td><td>' + esc(r.jumlah) + '</td><td>' + esc(r.tanggal_pinjam) + '</td><td>' + esc(r.tanggal_kembali) + '</td><td>' + esc(r.nama_peminjam) + '</td><td>' + statusBadge(r.status) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" title="Bukti Peminjaman & QR" onclick="openBuktiStruk(\'PeminjamanKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-ticket"></i></button>' + retBtn + (canDel ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'PeminjamanKoleksi\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Belum ada peminjaman koleksi.</td></tr>';
  };
  function renderTablePinjamKoleksi(rows) { State.cacheLists.PeminjamanKoleksi = rows || []; win.filterPinjamKoleksiTable(false); }

  win.filterApprovalTable = function (resetPage) {
    var allRows = State.cacheLists.Approval || [];
    var bp = document.getElementById('badgePending'); if (bp) bp.textContent = allRows.length;
    var q = String((document.getElementById('searchApproval') || {}).value || '').toLowerCase().trim();
    var filtered = allRows.filter(function (r) {
      return !q || (String(r.lab_id || r.barang_id || r.koleksi_id || '') + ' ' + String(r.nama_peminjam || '') + ' ' + String(r.mata_kuliah || '')).toLowerCase().indexOf(q) !== -1;
    });
    var pg = SilabPager.slice('bo_approval', filtered, {
      defaultSize: 10, containerId: 'pagerApproval', unit: 'antrean',
      resetPage: !!resetPage, renderFn: function () { win.filterApprovalTable(false); }
    });
    document.getElementById('tblApproval').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var jenis = r.sheet === 'PeminjamanLab' ? 'Ruang Lab' : (r.sheet === 'PeminjamanAlat' ? 'Alat' : 'Koleksi');
      var item = r.lab_id || r.barang_id || r.koleksi_id;
      var periode = r.tanggal ? (r.tanggal + ' ' + r.jam_mulai + '-' + r.jam_selesai) : (r.tanggal_pinjam + ' s/d ' + r.tanggal_kembali);
      var appStatus = r.sheet === 'PeminjamanLab' ? 'Approved' : 'Dipinjam';
      return '<tr><td><span class="badge rounded-pill pill-inuse">' + jenis + '</span></td><td><b>' + esc(item) + '</b></td><td>' + esc(r.nama_peminjam) + '<div class="small text-muted">' + esc(r.email_peminjam || '-') + '</div></td><td>' + esc(periode) + '</td><td class="small">' + esc(r.mata_kuliah || ('Jumlah: ' + r.jumlah)) + '</td><td><button class="btn btn-sm btn-success me-1" onclick="processApprovalUI(\'' + r.sheet + '\',\'' + esc(r.id) + '\',\'' + appStatus + '\')"><i class="fas fa-check me-1"></i>Setujui</button><button class="btn btn-sm btn-outline-danger" onclick="processApprovalUI(\'' + r.sheet + '\',\'' + esc(r.id) + '\',\'Rejected\')"><i class="fas fa-xmark me-1"></i>Tolak</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada antrean persetujuan pending.</td></tr>';
  };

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
      var sesudahList = [['approval.list', {}], ['dashboard.stats', {}]];
      if (sheet === 'PeminjamanAlat') sesudahList.push(['data.list', { sheet: 'Inventaris' }]);
      else if (sheet === 'PeminjamanKoleksi') sesudahList.push(['data.list', { sheet: 'InventarisKoleksi' }]);
      M('approval.process', { sheet: sheet, id: id, status: status, catatan: r.value || '-' }, {
        sesudah: sesudahList
      }).then(function (res) {
        toast(res.message + ' (Email bukti masuk antrean)');
        win.showPage('approval', null, false);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    });
  };

  win.markReturned = function (sheet, id) {
    var sesudahList = [['data.list', { sheet: sheet }], ['dashboard.stats', {}]];
    if (sheet === 'PeminjamanAlat') sesudahList.push(['data.list', { sheet: 'Inventaris' }]);
    else if (sheet === 'PeminjamanKoleksi') sesudahList.push(['data.list', { sheet: 'InventarisKoleksi' }]);
    M('data.save', { sheet: sheet, record: { id: id, status: 'Kembali' } }, {
      sesudah: sesudahList
    }).then(function () {
      toast('Status diperbarui menjadi Kembali & stok tersedia dipulihkan!');
      win.showPage(State.currentPage, null, false);
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.filterKegiatanTable = function (resetPage) {
    var q = String((document.getElementById('searchKegiatan') || {}).value || '').toLowerCase().trim();
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.KegiatanLab || []).slice().reverse().filter(function (r) {
      return !q || (String(r.tanggal) + ' ' + String(r.mata_kuliah) + ' ' + String(r.dosen_asisten) + ' ' + String(r.topik_praktikum)).toLowerCase().indexOf(q) !== -1;
    });
    var pg = SilabPager.slice('bo_kegiatan', rows, {
      defaultSize: 10, containerId: 'pagerKegiatan', unit: 'kegiatan',
      resetPage: !!resetPage, renderFn: function () { win.filterKegiatanTable(false); }
    });
    document.getElementById('tblKegiatan').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var links = (r.dokumentasi ? '<a href="' + esc(r.dokumentasi) + '" target="_blank" class="btn btn-sm btn-outline-info me-1">Foto</a>' : '') + (r.file_laporan ? '<a href="' + esc(r.file_laporan) + '" target="_blank" class="btn btn-sm btn-outline-primary">Laporan</a>' : '');
      var act = isAdmin ? '<button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'KegiatanLab\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button>' : '-';
      return '<tr><td>' + esc(r.tanggal) + '</td><td><b>' + esc(r.mata_kuliah) + '</b></td><td>' + esc(r.dosen_asisten) + '</td><td>' + esc(r.topik_praktikum) + '</td><td>' + (links || '-') + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada laporan kegiatan.</td></tr>';
  };
  function renderTableKegiatan(rows) { State.cacheLists.KegiatanLab = rows || []; win.filterKegiatanTable(false); }

  win.filterSOPTable = function (resetPage) {
    var q = String((document.getElementById('searchSOP') || {}).value || '').toLowerCase().trim();
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.SOP || []).filter(function (r) {
      return !q || (String(r.judul) + ' ' + String(r.kategori) + ' ' + String(r.deskripsi || '')).toLowerCase().indexOf(q) !== -1;
    });
    var pg = SilabPager.slice('bo_sop', rows, {
      defaultSize: 10, containerId: 'pagerSOP', unit: 'SOP',
      resetPage: !!resetPage, renderFn: function () { win.filterSOPTable(false); }
    });
    document.getElementById('tblSOP').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var cov = r.cover_url ? '<img src="' + esc(r.cover_url) + '" class="doc-cover-thumb me-2" alt="" />' : '<div class="doc-cover-placeholder me-2"><i class="fas fa-file-contract"></i></div>';
      var act = isAdmin ? '<td><button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'sop\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'SOP\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button></td>' : '';
      return '<tr><td><div class="d-flex align-items-center">' + cov + '<b>' + esc(r.judul) + '</b></div></td><td>' + esc(r.kategori) + '</td><td class="small">' + esc(r.deskripsi) + '</td><td><button type="button" class="btn btn-sm btn-outline-secondary rounded-pill me-1" onclick="openDocReaderModal(\'' + esc(r.judul).replace(/'/g, '') + '\',\'SOP · ' + esc(r.kategori).replace(/'/g, '') + '\',\'' + esc(r.file) + '\')"><i class="fas fa-eye me-1"></i>Preview</button><a href="' + esc(r.file) + '" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary rounded-pill"><i class="fas fa-download"></i></a></td>' + act + '</tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">Belum ada SOP.</td></tr>';
  };
  function renderTableSOP(rows) { State.cacheLists.SOP = rows || []; win.filterSOPTable(false); }

  win.filterModulTable = function (resetPage) {
    var q = String((document.getElementById('searchModul') || {}).value || '').toLowerCase().trim();
    var isAdmin = State.user && State.user.role === 'Admin';
    var rows = (State.cacheLists.ModulPraktikum || []).filter(function (r) {
      return !q || (String(r.nama_modul) + ' ' + String(r.mata_kuliah) + ' smt ' + String(r.semester)).toLowerCase().indexOf(q) !== -1;
    });
    var pg = SilabPager.slice('bo_modul', rows, {
      defaultSize: 10, containerId: 'pagerModul', unit: 'modul',
      resetPage: !!resetPage, renderFn: function () { win.filterModulTable(false); }
    });
    document.getElementById('tblModul').innerHTML = pg.items.length ? pg.items.map(function (r) {
      var cov = r.cover_url ? '<img src="' + esc(r.cover_url) + '" class="doc-cover-thumb me-2" alt="" />' : '<div class="doc-cover-placeholder me-2"><i class="fas fa-book-open"></i></div>';
      var act = isAdmin ? '<td><button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'modul\',\'' + esc(r.id) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'ModulPraktikum\',\'' + esc(r.id) + '\')"><i class="fas fa-trash"></i></button></td>' : '';
      return '<tr><td><div class="d-flex align-items-center">' + cov + '<b>' + esc(r.nama_modul) + '</b></div></td><td>' + esc(r.mata_kuliah) + '</td><td>Smt ' + esc(r.semester) + '</td><td><button type="button" class="btn btn-sm btn-outline-secondary rounded-pill me-1" onclick="openDocReaderModal(\'' + esc(r.nama_modul).replace(/'/g, '') + '\',\'' + esc(r.mata_kuliah).replace(/'/g, '') + ' · Smt ' + esc(r.semester) + '\',\'' + esc(r.file) + '\')"><i class="fas fa-eye me-1"></i>Preview</button><a href="' + esc(r.file) + '" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary rounded-pill"><i class="fas fa-download"></i></a></td>' + act + '</tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">Belum ada modul praktikum.</td></tr>';
  };
  function renderTableModul(rows) { State.cacheLists.ModulPraktikum = rows || []; win.filterModulTable(false); }

  win.filterUsersTable = function (resetPage) {
    var q = String((document.getElementById('searchUsers') || {}).value || '').toLowerCase().trim();
    var roleF = String((document.getElementById('filterRoleUsers') || {}).value || '');
    var rows = (State.cacheLists.Users || []).filter(function (r) {
      return (!roleF || String(r.role || '').toLowerCase() === roleF.toLowerCase()) &&
        (!q || (String(r.username) + ' ' + String(r.fullname) + ' ' + String(r.email || '') + ' ' + String(r.no_wa || '') + ' ' + String(r.role || '')).toLowerCase().indexOf(q) !== -1);
    });
    var pg = SilabPager.slice('bo_users', rows, {
      defaultSize: 10, containerId: 'pagerUsers', unit: 'pengguna',
      resetPage: !!resetPage, renderFn: function () { win.filterUsersTable(false); }
    });
    document.getElementById('tblUsers').innerHTML = pg.items.length ? pg.items.map(function (r) {
      return '<tr><td><code>' + esc(r.username) + '</code></td><td><b>' + esc(r.fullname) + '</b></td><td class="small">' + esc(r.email || '-') + '<br><span class="text-muted">' + esc(r.no_wa || '') + '</span></td><td>' + statusBadge(r.role) + '</td><td><button class="btn btn-sm btn-outline-primary me-1" onclick="editEntity(\'user\',\'' + esc(r.username) + '\')"><i class="fas fa-pen"></i></button><button class="btn btn-sm btn-outline-danger" onclick="deleteEntity(\'Users\',\'' + esc(r.username) + '\')"><i class="fas fa-trash"></i></button></td></tr>';
    }).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">Data pengguna tidak ditemukan.</td></tr>';
  };
  function renderTableUsers(rows) { State.cacheLists.Users = rows || []; win.filterUsersTable(false); }

  // === MODALS & SAVE ENTITY (1-CALL WRITE + REFRESH VIA _sesudah!) ===
  function openModalById(id) {
    var el = document.getElementById(id);
    if (el && win.bootstrap) win.bootstrap.Modal.getOrCreateInstance(el).show();
  }
  function hideModalById(id) {
    var el = document.getElementById(id);
    if (el && win.bootstrap) win.bootstrap.Modal.getOrCreateInstance(el).hide();
  }
  function fillKlasifikasiSelect(selectId, jenisDok) {
    var sel = document.getElementById(selectId);
    if (!sel) return;
    var list = ((State.bootData && State.bootData.klasifikasi) || State.cacheLists.KlasifikasiNomor || []).filter(function (k) {
      return !jenisDok || String(k.jenis_dokumen || '').toUpperCase() === jenisDok;
    });
    sel.innerHTML = '<option value="">Otomatis (Klasifikasi Baku Default)</option>' +
      list.map(function (k) { return '<option value="' + esc(k.id) + '">' + esc(k.kode_klasifikasi) + ' — ' + esc(k.nama_klasifikasi) + '</option>'; }).join('');
  }
  win.fillKlasifikasiSelect = fillKlasifikasiSelect;

  win.openModalLab = function () {
    document.getElementById('formLab').reset();
    document.getElementById('labId').value = '';
    document.getElementById('labGambarJson').value = '[]';
    if (win.renderLabGalleryEdit) win.renderLabGalleryEdit();
    openModalById('modalLab');
  };
  win.openModalAlat = function () {
    document.getElementById('formAlat').reset();
    document.getElementById('alatId').value = '';
    ['prevAlatImg', 'prevAlatRusak'].forEach(function (pid) { var el = document.getElementById(pid); if (el) { el.src = ''; el.classList.add('d-none'); } });
    if (win.toggleDamageFields) win.toggleDamageFields('alat');
    openModalById('modalAlat');
  };
  win.openModalKoleksi = function () {
    document.getElementById('formKoleksi').reset();
    document.getElementById('koleksiId').value = '';
    ['prevKoleksiImg', 'prevKoleksiRusak'].forEach(function (pid) { var el = document.getElementById(pid); if (el) { el.src = ''; el.classList.add('d-none'); } });
    if (win.toggleDamageFields) win.toggleDamageFields('koleksi');
    openModalById('modalKoleksi');
  };
  win.openModalKegiatan = function () { document.getElementById('formKegiatan').reset(); document.getElementById('kegId').value = ''; openModalById('modalKegiatan'); };
  win.openModalSOP = function () {
    document.getElementById('formSOP').reset();
    document.getElementById('sopId').value = '';
    var p = document.getElementById('prevSopCover'); if (p) { p.src = ''; p.classList.add('d-none'); }
    openModalById('modalSOP');
  };
  win.openModalModul = function () {
    document.getElementById('formModul').reset();
    document.getElementById('modulId').value = '';
    var p = document.getElementById('prevModulCover'); if (p) { p.src = ''; p.classList.add('d-none'); }
    openModalById('modalModul');
  };
  win.openModalUser = function () { document.getElementById('formUser').reset(); document.getElementById('userUsernameLama').value = ''; document.getElementById('userUsername').readOnly = false; openModalById('modalUser'); };

  win.openModalPinjamLab = function () {
    document.getElementById('formPinjamLab').reset();
    document.getElementById('plEmail').value = (State.user && State.user.email) || '';
    fillKlasifikasiSelect('plKlasifikasi', 'PINJAM_LAB');
    var sel = document.getElementById('plLab');
    var labs = State.cacheLists.Laboratorium || (State.dashStats && State.dashStats.labList) || [];
    sel.innerHTML = labs.map(function (l) { return '<option value="' + esc(l.nama) + '">' + esc(l.nama) + '</option>'; }).join('');
    openModalById('modalPinjamLab');
  };
  function renderPinjamSelectOptions(selectId, list, nameField, qtyInputId, preselectName) {
    var sel = document.getElementById(selectId);
    if (!sel) return;
    var prevVal = preselectName || sel.value || '';
    var hasAvail = false;
    sel.innerHTML = (list || []).map(function (it) {
      var st = getStokInfo(it);
      var nm = String(it[nameField] || '');
      var dis = st.tersedia <= 0;
      if (!dis) hasAvail = true;
      var lbl = dis
        ? (nm + ' (Habis — 0/' + st.total + ' tersedia)')
        : (nm + ' (Tersedia: ' + st.tersedia + ' / ' + st.total + ')');
      return '<option value="' + esc(nm) + '" data-max="' + st.tersedia + '"' + (dis ? ' disabled' : '') + '>' + esc(lbl) + '</option>';
    }).join('') || '<option value="" disabled selected>Belum ada data inventaris</option>';

    // Pilih item yang diminta bila tersedia, atau pilih item pertama yang masih ada stok
    var targetOpt = null;
    if (prevVal) {
      for (var i = 0; i < sel.options.length; i++) {
        if (!sel.options[i].disabled && sel.options[i].value.toLowerCase() === prevVal.toLowerCase()) {
          targetOpt = sel.options[i]; break;
        }
      }
    }
    if (!targetOpt) {
      for (var j = 0; j < sel.options.length; j++) {
        if (!sel.options[j].disabled) { targetOpt = sel.options[j]; break; }
      }
    }
    if (targetOpt) sel.value = targetOpt.value;
    else sel.selectedIndex = -1;

    var syncMax = function () {
      var opt = sel.options[sel.selectedIndex];
      var maxQ = opt ? (parseInt(opt.getAttribute('data-max') || '1', 10) || 0) : 0;
      var qtyEl = document.getElementById(qtyInputId);
      if (qtyEl) {
        qtyEl.max = Math.max(1, maxQ);
        if (parseInt(qtyEl.value || '1', 10) > maxQ && maxQ > 0) qtyEl.value = maxQ;
      }
    };
    sel.onchange = syncMax;
    syncMax();
    if (!hasAvail && (list || []).length > 0) {
      toast('Semua stok pada daftar ini sedang dipinjam (tersedia: 0).', 'warning');
    }
  }

  win.openModalPinjamAlat = function (preselectName) {
    document.getElementById('formPinjamAlat').reset();
    document.getElementById('paEmail').value = (State.user && State.user.email) || '';
    fillKlasifikasiSelect('paKlasifikasi', 'PINJAM_ALAT');
    var list = State.cacheLists.Inventaris || (State.dashStats && State.dashStats.alatList) || [];
    renderPinjamSelectOptions('paAlat', list, 'nama_barang', 'paJumlah', preselectName);
    openModalById('modalPinjamAlat');
    // Segarkan stok langsung dari server agar peminjaman oleh pengguna lain langsung terpantau real-time
    Q('data.list', { sheet: 'Inventaris' }, { paksa: true }).then(function (fresh) {
      if (!fresh) return;
      State.cacheLists.Inventaris = fresh;
      renderPinjamSelectOptions('paAlat', fresh, 'nama_barang', 'paJumlah', preselectName);
      if (State.currentPage === 'inventaris') win.filterInventarisTable();
    }).catch(function () {});
  };
  win.openModalPinjamKoleksi = function (preselectTitle) {
    document.getElementById('formPinjamKoleksi').reset();
    document.getElementById('pkEmail').value = (State.user && State.user.email) || '';
    fillKlasifikasiSelect('pkKlasifikasi', 'PINJAM_KOLEKSI');
    var list = State.cacheLists.InventarisKoleksi || (State.dashStats && State.dashStats.koleksiList) || [];
    renderPinjamSelectOptions('pkKoleksi', list, 'judul', 'pkJumlah', preselectTitle);
    openModalById('modalPinjamKoleksi');
    Q('data.list', { sheet: 'InventarisKoleksi' }, { paksa: true }).then(function (fresh) {
      if (!fresh) return;
      State.cacheLists.InventarisKoleksi = fresh;
      renderPinjamSelectOptions('pkKoleksi', fresh, 'judul', 'pkJumlah', preselectTitle);
      if (State.currentPage === 'inventaris') win.filterKoleksiTable();
    }).catch(function () {});
  };

  win.editEntity = function (type, id) {
    var setPrev = function (imgId, url) {
      var img = document.getElementById(imgId);
      if (!img) return;
      if (url) { img.src = url; img.classList.remove('d-none'); } else { img.src = ''; img.classList.add('d-none'); }
    };
    if (type === 'lab') {
      var r = (State.cacheLists.Laboratorium || []).find(function (x) { return String(x.id) === String(id); });
      if (!r) return;
      document.getElementById('labId').value = r.id; document.getElementById('labNama').value = r.nama;
      document.getElementById('labLokasi').value = r.lokasi; document.getElementById('labKapasitas').value = r.kapasitas;
      document.getElementById('labPic').value = r.pic; document.getElementById('labStatus').value = r.status;
      document.getElementById('labDeskripsi').value = r.deskripsi || '';
      document.getElementById('labGambarJson').value = r.gambar_json || '[]';
      if (win.renderLabGalleryEdit) win.renderLabGalleryEdit();
      openModalById('modalLab');
    } else if (type === 'alat') {
      var a = (State.cacheLists.Inventaris || []).find(function (x) { return String(x.id) === String(id); });
      if (!a) return;
      document.getElementById('alatId').value = a.id; document.getElementById('alatKode').value = a.kode_barang;
      document.getElementById('alatNama').value = a.nama_barang; document.getElementById('alatKategori').value = a.kategori;
      document.getElementById('alatJumlah').value = a.jumlah; document.getElementById('alatSatuan').value = a.satuan;
      document.getElementById('alatKondisi').value = a.kondisi; document.getElementById('alatLokasi').value = a.lokasi_simpan;
      document.getElementById('alatGambar').value = a.gambar_url || ''; setPrev('prevAlatImg', a.gambar_url);
      document.getElementById('alatFotoRusak').value = a.foto_rusak_url || ''; setPrev('prevAlatRusak', a.foto_rusak_url);
      document.getElementById('alatCatatanRusak').value = a.catatan_kerusakan || '';
      if (win.toggleDamageFields) win.toggleDamageFields('alat');
      openModalById('modalAlat');
    } else if (type === 'koleksi') {
      var k = (State.cacheLists.InventarisKoleksi || []).find(function (x) { return String(x.id) === String(id); });
      if (!k) return;
      document.getElementById('koleksiId').value = k.id; document.getElementById('koleksiKode').value = k.kode_koleksi;
      document.getElementById('koleksiJudul').value = k.judul; document.getElementById('koleksiKategori').value = k.kategori;
      document.getElementById('koleksiPengarang').value = k.pengarang; document.getElementById('koleksiTahun').value = k.tahun;
      document.getElementById('koleksiJumlah').value = k.jumlah; document.getElementById('koleksiLokasi').value = k.lokasi_simpan;
      document.getElementById('koleksiKondisi').value = k.kondisi || 'Baik';
      document.getElementById('koleksiGambar').value = k.gambar_url || ''; setPrev('prevKoleksiImg', k.gambar_url);
      document.getElementById('koleksiFotoRusak').value = k.foto_rusak_url || ''; setPrev('prevKoleksiRusak', k.foto_rusak_url);
      document.getElementById('koleksiCatatanRusak').value = k.catatan_kerusakan || '';
      if (win.toggleDamageFields) win.toggleDamageFields('koleksi');
      openModalById('modalKoleksi');
    } else if (type === 'sop') {
      var s = (State.cacheLists.SOP || []).find(function (x) { return String(x.id) === String(id); });
      if (!s) return;
      document.getElementById('sopId').value = s.id; document.getElementById('sopJudul').value = s.judul;
      document.getElementById('sopKategori').value = s.kategori; document.getElementById('sopDeskripsi').value = s.deskripsi || '';
      document.getElementById('sopCover').value = s.cover_url || ''; setPrev('prevSopCover', s.cover_url);
      document.getElementById('sopFile').value = s.file || '';
      openModalById('modalSOP');
    } else if (type === 'modul') {
      var m = (State.cacheLists.ModulPraktikum || []).find(function (x) { return String(x.id) === String(id); });
      if (!m) return;
      document.getElementById('modulId').value = m.id; document.getElementById('modulNama').value = m.nama_modul;
      document.getElementById('modulMk').value = m.mata_kuliah; document.getElementById('modulSemester').value = m.semester;
      document.getElementById('modulCover').value = m.cover_url || ''; setPrev('prevModulCover', m.cover_url);
      document.getElementById('modulFile').value = m.file || '';
      openModalById('modalModul');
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
    if (type === 'lab') rec = { id: val('labId'), nama: val('labNama'), lokasi: val('labLokasi'), kapasitas: val('labKapasitas'), pic: val('labPic'), status: val('labStatus'), deskripsi: val('labDeskripsi'), gambar_json: val('labGambarJson') || '[]' };
    else if (type === 'alat') rec = { id: val('alatId'), kode_barang: val('alatKode'), nama_barang: val('alatNama'), kategori: val('alatKategori'), jumlah: val('alatJumlah'), satuan: val('alatSatuan'), kondisi: val('alatKondisi'), lokasi_simpan: val('alatLokasi'), gambar_url: val('alatGambar'), foto_rusak_url: val('alatFotoRusak'), catatan_kerusakan: val('alatCatatanRusak') };
    else if (type === 'koleksi') rec = { id: val('koleksiId'), kode_koleksi: val('koleksiKode'), judul: val('koleksiJudul'), kategori: val('koleksiKategori'), pengarang: val('koleksiPengarang'), tahun: val('koleksiTahun'), jumlah: val('koleksiJumlah'), kondisi: val('koleksiKondisi'), lokasi_simpan: val('koleksiLokasi'), gambar_url: val('koleksiGambar'), foto_rusak_url: val('koleksiFotoRusak'), catatan_kerusakan: val('koleksiCatatanRusak') };
    else if (type === 'pinjamlab') rec = { id: val('plId'), klasifikasi_id: val('plKlasifikasi'), lab_id: val('plLab'), tanggal: val('plTanggal'), jam_mulai: val('plJamMulai'), jam_selesai: val('plJamSelesai'), mata_kuliah: val('plMataKuliah'), dosen_asisten: val('plDosen'), email_peminjam: val('plEmail'), tujuan: val('plTujuan') };
    else if (type === 'pinjamalat') rec = { id: val('paId'), klasifikasi_id: val('paKlasifikasi'), barang_id: val('paAlat'), jumlah: val('paJumlah'), tanggal_pinjam: val('paTglPinjam'), tanggal_kembali: val('paTglKembali'), email_peminjam: val('paEmail') };
    else if (type === 'pinjamkoleksi') rec = { id: val('pkId'), klasifikasi_id: val('pkKlasifikasi'), koleksi_id: val('pkKoleksi'), jumlah: val('pkJumlah'), tanggal_pinjam: val('pkTglPinjam'), tanggal_kembali: val('pkTglKembali'), email_peminjam: val('pkEmail') };
    else if (type === 'kegiatan') rec = { id: val('kegId'), tanggal: val('kegTanggal'), mata_kuliah: val('kegMk'), dosen_asisten: val('kegDosen'), topik_praktikum: val('kegTopik'), dokumentasi: val('kegDokumentasi'), file_laporan: val('kegLaporan') };
    else if (type === 'sop') rec = { id: val('sopId'), judul: val('sopJudul'), kategori: val('sopKategori'), deskripsi: val('sopDeskripsi'), cover_url: val('sopCover'), file: val('sopFile') };
    else if (type === 'modul') rec = { id: val('modulId'), nama_modul: val('modulNama'), mata_kuliah: val('modulMk'), semester: val('modulSemester'), cover_url: val('modulCover'), file: val('modulFile') };
    else if (type === 'user') rec = { id: val('userUsernameLama'), username: val('userUsername'), fullname: val('userFullname'), email: val('userEmail'), no_wa: val('userWa'), role: val('userRole'), password: val('userPassword') };

    var sheet = sheetMap[type];
    var sesudahList = [['data.list', { sheet: sheet }], ['dashboard.stats', {}]];
    if (sheet === 'PeminjamanAlat') sesudahList.push(['data.list', { sheet: 'Inventaris' }]);
    else if (sheet === 'PeminjamanKoleksi') sesudahList.push(['data.list', { sheet: 'InventarisKoleksi' }]);
    M('data.save', { sheet: sheet, record: rec }, {
      sesudah: sesudahList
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
      var sesudahList = [['data.list', { sheet: sheet }], ['dashboard.stats', {}]];
      if (sheet === 'PeminjamanAlat') sesudahList.push(['data.list', { sheet: 'Inventaris' }]);
      else if (sheet === 'PeminjamanKoleksi') sesudahList.push(['data.list', { sheet: 'InventarisKoleksi' }]);
      M('data.delete', { sheet: sheet, id: id }, {
        sesudah: sesudahList
      }).then(function () {
        toast('Data dihapus.');
        win.showPage(State.currentPage, null, false);
      }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
    });
  };

  function fillSettingsForm() {
    var s = State.settings || {};
    var setV = function (id, v) { var el = document.getElementById(id); if (el) el.value = v || ''; };
    var setImg = function (id, url) {
      var img = document.getElementById(id);
      if (!img) return;
      if (url) { img.src = url; img.classList.remove('d-none'); } else { img.src = ''; img.classList.add('d-none'); }
    };
    setV('settingJudul', s.judul); setV('settingDeskripsi', s.deskripsi);
    setV('settingWa', s.wa); setV('settingEmailAdmin', s.email_admin);
    setV('settingAppUrl', s.app_url || window.location.origin);
    setV('settingLogoType', s.logoType || 'icon'); setV('settingLogoValue', s.logoValue || 'fa-flask');

    // Tema warna, favicon & gambar halaman depan (Items #7 & #13)
    var pCol = s.primary_color || '#6c5ce7';
    var aCol = s.accent_color || '#ec4899';
    setV('settingThemePreset', s.theme_preset || 'indigo');
    setV('settingPrimaryColor', pCol); setV('settingPrimaryPicker', pCol);
    setV('settingAccentColor', aCol); setV('settingAccentPicker', aCol);
    document.querySelectorAll('#themeSwatchGrid .theme-swatch-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-preset') === (s.theme_preset || 'indigo'));
    });
    setV('settingFaviconUrl', s.favicon_url); setImg('prevWebFavicon', s.favicon_url);
    setV('settingLoginBadgeUrl', s.login_badge_url); setImg('prevLoginBadge', s.login_badge_url);
    setV('settingVerifyLogoUrl', s.verify_logo_url);
    setImg('prevVerifyLogo', /^(https?:|data:|\/)/i.test(String(s.verify_logo_url || '')) ? s.verify_logo_url : '');
    setV('settingPortalBannerUrl', s.portal_banner_url); setImg('prevPortalBanner', s.portal_banner_url);
    setV('settingPortalBgUrl', s.portal_bg_url); setImg('prevPortalBg', s.portal_bg_url);

    // Kop Laporan PDF (Item #14)
    setV('kopLogoUrl', s.kop_logo_url);
    setV('kopBaris1', s.kop_baris1 || 'KEMENTERIAN AGAMA REPUBLIK INDONESIA');
    setV('kopBaris2', s.kop_baris2 || 'UNIVERSITAS ISLAM NEGERI ANTASARI BANJARMASIN');
    setV('kopBaris3', s.kop_baris3 || 'LABORATORIUM PRODI ILMU PERPUSTAKAAN DAN INFORMASI ISLAM');
    setV('kopAlamat', s.kop_alamat || 'Jl. A. Yani Km. 4,5 Banjarmasin 70235 · Email: lab.ipii@uin-antasari.ac.id');
    setV('kopTtdJabatan', s.kop_ttd_jabatan || 'Kepala Laboratorium Prodi IPII');
    setV('kopTtdNama', s.kop_ttd_nama || 'Kepala Laboratorium');
    setV('kopTtdNip', s.kop_ttd_nip || 'NIP. -');
    if (win.previewKopLaporan) win.previewKopLaporan();

    // Pop-Up Pengumuman Frontoffice & Backoffice (v2.2.0)
    var elPf = document.getElementById('popupFrontAktif');
    if (elPf) elPf.checked = String(s.popup_front_aktif || 'TIDAK').toUpperCase() === 'YA';
    var elPb = document.getElementById('popupBackAktif');
    if (elPb) elPb.checked = String(s.popup_back_aktif || 'TIDAK').toUpperCase() === 'YA';
    setV('popupMode', s.popup_mode || 'image_text');
    setV('popupGambarUrl', s.popup_gambar_url || '');
    setImg('prevPopupImg', s.popup_gambar_url || '');
    setV('popupJudul', s.popup_judul || '');
    setV('popupIsi', s.popup_isi || '');
    setV('popupCtaLabel', s.popup_cta_label || '');
    setV('popupCtaUrl', s.popup_cta_url || '');
    win.togglePopupModeFields();
  }

  // === POP-UP PENGUMUMAN FRONTOFFICE & BACKOFFICE (v2.2.0) ===
  var _activePopupCtx = null;

  win.togglePopupModeFields = function () {
    var mode = (document.getElementById('popupMode') || {}).value || 'image_text';
    var box = document.getElementById('popupTextFieldsBox');
    if (box) box.classList.toggle('d-none', mode === 'image_only');
  };

  function showPopupPengumumanModal(cfg, scope, isPreview) {
    if (!cfg) return;
    var mode = cfg.popup_mode || 'image_text';
    var imgUrl = String(cfg.popup_gambar_url || '').trim();
    var judul = String(cfg.popup_judul || '').trim();
    var isi = String(cfg.popup_isi || '').trim();
    var ctaLabel = String(cfg.popup_cta_label || '').trim();
    var ctaUrl = String(cfg.popup_cta_url || '').trim();

    if (mode === 'image_only' && !imgUrl) return;
    if (mode !== 'image_only' && !imgUrl && !judul && !isi) return;

    var ctaHtml = (ctaUrl && /^https?:\/\//i.test(ctaUrl))
      ? '<a href="' + esc(ctaUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-uin btn-sm rounded-pill px-4 mt-3"><i class="fas fa-arrow-up-right-from-square me-1"></i>' + esc(ctaLabel || 'Lihat Informasi') + '</a>'
      : '';

    var bodyHtml = '';
    if (mode === 'image_only') {
      bodyHtml = '<img src="' + esc(imgUrl) + '" class="popup-poster-only-img" alt="Pengumuman Laboratorium" />' +
        (ctaHtml ? '<div class="p-3 text-center bg-body-tertiary">' + ctaHtml + '</div>' : '');
    } else {
      bodyHtml =
        (imgUrl ? '<img src="' + esc(imgUrl) + '" class="popup-banner-img" alt="Poster Pengumuman" />' : '') +
        '<div class="p-4">' +
          '<div class="mb-2"><span class="badge rounded-pill pill-inuse"><i class="fas fa-bullhorn me-1"></i>Pengumuman Resmi</span></div>' +
          (judul ? '<h5 class="fw-bold text-main mb-2">' + esc(judul) + '</h5>' : '') +
          (isi ? '<div class="popup-announce-text">' + esc(isi) + '</div>' : '') +
          (ctaHtml ? '<div>' + ctaHtml + '</div>' : '') +
        '</div>';
    }

    var bodyEl = document.getElementById('popupModalBody');
    if (bodyEl) bodyEl.innerHTML = bodyHtml;
    var chk = document.getElementById('popupDontShowAgain');
    if (chk) {
      chk.checked = false;
      chk.disabled = !!isPreview;
    }
    _activePopupCtx = { scope: scope, versi: String(cfg.popup_versi || '1'), isPreview: !!isPreview };
    openModalById('modalPopupPengumuman');
  }

  function maybeShowPopupPengumuman(scope) {
    var s = State.settings || {};
    var aktifKey = scope === 'front' ? 'popup_front_aktif' : 'popup_back_aktif';
    if (String(s[aktifKey] || 'TIDAK').toUpperCase() !== 'YA') return;
    if (scope === 'front' && document.getElementById('loginPage').classList.contains('d-none')) return;
    if (scope === 'back' && document.getElementById('mainApp').classList.contains('d-none')) return;

    var ver = String(s.popup_versi || '1');
    var dismissKey = 'silab_popup_hide_' + scope + '_' + ver;
    var sessKey = 'silab_popup_seen_' + scope + '_' + ver;
    if (SafeStore.getL(dismissKey) === '1' || SafeStore.getS(sessKey) === '1') return;

    SafeStore.setS(sessKey, '1');
    setTimeout(function () { showPopupPengumumanModal(s, scope, false); }, 350);
  }

  win.closePopupPengumumanUI = function () {
    var chk = document.getElementById('popupDontShowAgain');
    if (_activePopupCtx && !_activePopupCtx.isPreview && chk && chk.checked) {
      SafeStore.setL('silab_popup_hide_' + _activePopupCtx.scope + '_' + _activePopupCtx.versi, '1');
    }
    hideModalById('modalPopupPengumuman');
  };

  win.previewPopupPengumumanUI = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value || ''; };
    var cfg = {
      popup_mode: val('popupMode') || 'image_text',
      popup_gambar_url: val('popupGambarUrl').trim(),
      popup_judul: val('popupJudul').trim(),
      popup_isi: val('popupIsi').trim(),
      popup_cta_label: val('popupCtaLabel').trim(),
      popup_cta_url: val('popupCtaUrl').trim(),
      popup_versi: 'preview'
    };
    if (cfg.popup_mode === 'image_only' && !cfg.popup_gambar_url) {
      toast('Unggah atau isi URL gambar poster terlebih dahulu untuk mode Gambar Saja.', 'warning');
      return;
    }
    if (!cfg.popup_gambar_url && !cfg.popup_judul && !cfg.popup_isi) {
      toast('Isi minimal gambar atau judul/teks pengumuman untuk pratinjau.', 'warning');
      return;
    }
    showPopupPengumumanModal(cfg, 'preview', true);
  };

  win.savePopupPengumumanUI = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value || ''; };
    var frontOn = !!(document.getElementById('popupFrontAktif') || {}).checked;
    var backOn = !!(document.getElementById('popupBackAktif') || {}).checked;
    var mode = val('popupMode') || 'image_text';
    var imgUrl = val('popupGambarUrl').trim();
    if ((frontOn || backOn) && mode === 'image_only' && !imgUrl) {
      toast('Mode Gambar Saja membutuhkan URL / unggahan gambar poster.', 'warning');
      return;
    }
    M('settings.save', {
      popup_front_aktif: frontOn ? 'YA' : 'TIDAK',
      popup_back_aktif: backOn ? 'YA' : 'TIDAK',
      popup_mode: mode,
      popup_judul: val('popupJudul').trim(),
      popup_isi: val('popupIsi').trim(),
      popup_gambar_url: imgUrl,
      popup_cta_label: val('popupCtaLabel').trim(),
      popup_cta_url: val('popupCtaUrl').trim(),
      popup_versi: String(Date.now())
    }).then(function (res) {
      State.settings = res.settings;
      toast('Pengaturan Pop-Up Pengumuman berhasil disimpan!');
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  // === MODAL RIWAYAT VERSI & CATATAN PEMBARUAN (v2.3.0) ===
  var VERSION_CHANGELOG = [
    {
      ver: 'v2.3.0',
      tag: 'Terbaru',
      items: [
        'Sinkronisasi otomatis judul tab browser (<title>) mengikuti versi terbaru (v2.3.0) dan judul sistem secara dinamis.',
        'Fitur Impor Massal Inventaris Alat & Koleksi (format CSV/Excel) beserta template Excel siap pakai dan pratinjau data sebelum impor.',
        'Fitur Ekspor Rekap Total Inventaris Alat & Inventaris Koleksi (Excel, CSV, dan PDF resmi ber-Kop Surat lengkap dengan ringkasan total unit/eksemplar & stok tersedia) di modul Analitik & Laporan.',
        'Modul Baru Presensi Kunjungan Mahasiswa Laboratorium di Menu Utama: Dashboard Waktu Real-Time & total kunjungan per Laboratorium (Lab A, Lab B, dst.), Mulai Presensi wajib foto kamera langsung + validasi GPS & radius jarak + tipe Datang/Pulang, serta Riwayat berfilter periode (Harian/Bulanan/Semua), Reset Filter, Refresh sinkron data & Cetak Laporan PDF.',
        'Laporan Presensi & Kunjungan Mahasiswa Laboratorium untuk Super Admin (filter & unduh PDF) serta menu Pengaturan → Lokasi Presensi untuk mengelola titik koordinat GPS & radius tiap laboratorium (dilengkapi tombol Ambil GPS Perangkat Saat Ini).'
      ]
    },
    {
      ver: 'v2.2.0',
      items: [
        'Ringkas konten Frontoffice (Status Lab, Jadwal Penggunaan, Stok & Pinjaman, SOP & Modul) dengan pencarian cepat serta tombol kiri/kanan (Sebelumnya / Selengkapnya).',
        'Penambahan kolom pencarian, pengaturan jumlah data per halaman (10 / 25 / 50 / 100 / Semua), dan paginasi bernomor di seluruh modul Backoffice (Inventaris, Peminjaman, Approval, Kegiatan, SOP, Modul, Analitik Laporan, Studio E-Sertifikat, Peserta, Manajemen Pengguna, CRM, Klasifikasi & Audit Log).',
        'Tombol melayang Scroll-to-Top (kanan bawah) untuk kembali ke atas halaman dengan 1 klik di Frontoffice & Backoffice.',
        'Fitur pengaturan Pop-Up Pengumuman terpisah untuk Frontoffice & Backoffice (On/Off oleh Admin, mode Gambar Saja atau Gambar & Tulisan, tombol CTA opsional & pratinjau langsung).',
        'Penambahan modal Catatan Versi & Pembaruan (Changelog) terintegrasi di footer.'
      ]
    },
    {
      ver: 'v2.1.2',
      items: [
        'Perbaikan rasio logo Kop Surat PDF (skala proporsional contain agar logo tidak ketarik/stretch).',
        'Standar ukuran & rasio responsif Banner Utama halaman depan (Desktop, Tablet, HP) dan konsistensi overlay gambar latar kotak login mode terang/gelap.',
        'Pengaturan kustomisasi Logo / Ikon halaman Verifikasi Resmi SILabIPII.',
        'Upgrade navigasi riwayat browser (Back & Forward / Redo) agar kembali/maju ke menu terakhir di Backoffice.'
      ]
    },
    {
      ver: 'v2.1.1',
      items: [
        'Perbaikan stok inventaris alat & koleksi real-time (menampilkan Tersedia / Total & Dipinjam secara akurat di seluruh modul setelah dipinjam pengguna lain).',
        'Penambahan footer Copyright SILABIPII oleh Muhammad Alfin Ramadhan, M.A. pada Frontoffice dan Backoffice.'
      ]
    },
    {
      ver: 'v2.1.0',
      items: [
        'Perbaikan scroll Studio E-Sertifikat (zoom 100%), desain baru Kartu Bukti Peminjaman modern + PDF & email HTML, Klasifikasi Penomoran Baku & verifikasi E-Sertifikat khusus Kode Token.',
        'Perbaikan login Google OAuth 2.0 setelah logout jalur darurat, pendataan arsip E-Sertifikat lampau Prodi IPII, dan auto scroll-to-top saat berpindah modul.',
        'Kustomisasi warna tema & favicon, impor pengguna massal CSV/Excel, slider sidebar Desktop, cetak label barcode Code128 + cover & foto kerusakan inventaris.',
        'Cover & Document Reader inline untuk SOP dan Modul Praktikum, kustomisasi gambar halaman depan, Kop Surat Laporan PDF formal, serta galeri 5 foto ruang lab.'
      ]
    },
    {
      ver: 'v2.0.0',
      items: [
        'Rilis arsitektur decoupled REST API GAS (TurboDB + SWR + 1-call _sesudah), Studio E-Sertifikat (Google Slides/Docs + QR HMAC), Landing Page Verifikasi Publik, Analitik Chart.js + ekspor Excel/CSV/PDF, Struk Thermal 58/80mm, Pengingat H-3/H-0, dan Wizard Migrasi v1→v2.'
      ]
    }
  ];

  win.openVersionChangelogModal = function () {
    var box = document.getElementById('versionChangelogBody');
    if (box) {
      box.innerHTML = VERSION_CHANGELOG.map(function (rel) {
        return '<div class="changelog-item">' +
          '<div class="d-flex align-items-center gap-2 mb-1">' +
            '<span class="fw-bold text-primary">' + esc(rel.ver) + '</span>' +
            (rel.tag ? '<span class="badge rounded-pill pill-valid">' + esc(rel.tag) + '</span>' : '') +
          '</div>' +
          '<ul class="small text-secondary mb-0 ps-3">' +
            rel.items.map(function (it) { return '<li class="mb-1">' + esc(it) + '</li>'; }).join('') +
          '</ul>' +
        '</div>';
      }).join('');
    }
    openModalById('modalVersionChangelog');
  };

  win.selectThemePreset = function (preset, primaryHex, accentHex) {
    document.getElementById('settingThemePreset').value = preset;
    document.getElementById('settingPrimaryColor').value = primaryHex;
    document.getElementById('settingPrimaryPicker').value = primaryHex;
    document.getElementById('settingAccentColor').value = accentHex;
    document.getElementById('settingAccentPicker').value = accentHex;
    document.querySelectorAll('#themeSwatchGrid .theme-swatch-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-preset') === preset);
    });
    applyCustomThemeColors(primaryHex, accentHex);
  };

  win.syncColorHex = function (kind, hex) {
    document.getElementById('settingThemePreset').value = 'custom';
    document.getElementById(kind === 'primary' ? 'settingPrimaryColor' : 'settingAccentColor').value = hex;
    applyCustomThemeColors(document.getElementById('settingPrimaryColor').value, document.getElementById('settingAccentColor').value);
  };

  win.syncColorPicker = function (kind, hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    document.getElementById('settingThemePreset').value = 'custom';
    document.getElementById(kind === 'primary' ? 'settingPrimaryPicker' : 'settingAccentPicker').value = hex;
    applyCustomThemeColors(document.getElementById('settingPrimaryColor').value, document.getElementById('settingAccentColor').value);
  };

  win.savePengaturan = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value || ''; };
    M('settings.save', {
      judul: val('settingJudul'), deskripsi: val('settingDeskripsi'),
      wa: val('settingWa'), email_admin: val('settingEmailAdmin'),
      app_url: val('settingAppUrl'), logoType: val('settingLogoType'), logoValue: val('settingLogoValue'),
      theme_preset: val('settingThemePreset'), primary_color: val('settingPrimaryColor'), accent_color: val('settingAccentColor'),
      favicon_url: val('settingFaviconUrl'), portal_banner_url: val('settingPortalBannerUrl'),
      portal_bg_url: val('settingPortalBgUrl'), login_badge_url: val('settingLoginBadgeUrl'),
      verify_logo_url: val('settingVerifyLogoUrl')
    }).then(function (res) {
      State.settings = res.settings;
      applySettingsToUI(res.settings);
      toast('Pengaturan web, tema, favicon & gambar depan disimpan!');
    }).catch(function (err) { Swal.fire('Gagal', err.message, 'error'); });
  };

  win.saveKopLaporanUI = function () {
    var val = function (id) { return (document.getElementById(id) || {}).value || ''; };
    M('settings.save', {
      kop_logo_url: val('kopLogoUrl'),
      kop_baris1: val('kopBaris1'),
      kop_baris2: val('kopBaris2'),
      kop_baris3: val('kopBaris3'),
      kop_alamat: val('kopAlamat'),
      kop_ttd_jabatan: val('kopTtdJabatan'),
      kop_ttd_nama: val('kopTtdNama'),
      kop_ttd_nip: val('kopTtdNip')
    }).then(function (res) {
      State.settings = res.settings;
      toast('Kop Laporan PDF berhasil disimpan!');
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
    syncDocumentTitleAndVersion(State.settings);
    applyTheme(SafeStore.getL('silab_theme') || 'light');
    initHiddenEmergencyTrigger();
    initIntentPrefetch();
    initScrollToTopButton();
    startAdaptivePolling();

    // Daftarkan Service Worker PWA (hanya untuk aset statis, bukan API GAS)
    if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }

    // Dengarkan tombol Back & Forward (Redo) browser + perubahan hash (100% aman di dalam iframe)
    window.addEventListener('popstate', handleBrowserHistoryNav);
    window.addEventListener('hashchange', handleBrowserHistoryNav);
    if (checkHashOrQueryRoute(true)) return;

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
