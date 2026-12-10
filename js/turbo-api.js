/**
 * js/turbo-api.js
 * Mesin Kecepatan Frontend (gas-scale-turbo2 + gas-scale-turbo + gas-instant-ux):
 * - POST text/plain;charset=utf-8 (simple CORS request, TANPA OPTIONS preflight!)
 * - Auto-retry hanya untuk aksi BACA & SERVER_BUSY (aksi TULIS tidak pernah diulang saat putus)
 * - Sliding token otomatis + drain antrean notifikasi debounced 600ms (nq)
 * - SWR cache 30 detik + in-flight deduplication + epoch tulis + tick batcher (maks 10 baca)
 * - _sesudah (tulis/login + baca halaman awal dalam 1 panggilan server)
 * - Pemulihan sesi & boot di sessionStorage (F5 0 menunggu!)
 * - Prefetch niat (mouseover/touchstart/focusin) + keep-warm no-cors
 */
(function (win) {
  'use strict';

  var BACA = {};
  'auth.config public.boot auth.boot dashboard.stats data.list approval.list analytics.report cert.events cert.participants cert.mine cert.verify bukti.verify struk.list klasifikasi.list web.imageDataUrl notif.config notif.queue crm.list reminder.preview security.get audit.list migrasi.scan presensi.locations presensi.list'
    .split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; });

  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, s = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(s, a); }, ms);
    };
  }

  function hashData(d) {
    var s = JSON.stringify(d || ''), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h;
  }

  function jeda(ms) {
    return new Promise(function (ok) { setTimeout(ok, ms); });
  }

  function ApiError(code, message, fields) {
    this.code = code || 'SERVER';
    this.message = message || 'Terjadi kesalahan pada server.';
    this.fields = fields || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  // Penyimpanan aman (tahan iframe strict third-party storage sandbox di Google Sites!)
  var SafeStore = (function () {
    var mem = {};
    function okStore(st) {
      try { var k = '__t_' + Date.now(); st.setItem(k, '1'); st.removeItem(k); return true; } catch (e) { return false; }
    }
    var hasSS = okStore(win.sessionStorage);
    var hasLS = okStore(win.localStorage);
    return {
      getS: function (k) { try { return hasSS ? win.sessionStorage.getItem(k) : (mem['s:' + k] || null); } catch (e) { return mem['s:' + k] || null; } },
      setS: function (k, v) { mem['s:' + k] = String(v); try { if (hasSS) win.sessionStorage.setItem(k, String(v)); } catch (e) {} },
      delS: function (k) { delete mem['s:' + k]; try { if (hasSS) win.sessionStorage.removeItem(k); } catch (e) {} },
      getL: function (k) { try { return hasLS ? win.localStorage.getItem(k) : (mem['l:' + k] || null); } catch (e) { return mem['l:' + k] || null; } },
      setL: function (k, v) { mem['l:' + k] = String(v); try { if (hasLS) win.localStorage.setItem(k, String(v)); } catch (e) {} },
      delL: function (k) { delete mem['l:' + k]; try { if (hasLS) win.localStorage.removeItem(k); } catch (e) {} }
    };
  })();

  // Indikator bilah progres atas non-blocking
  var Progress = {
    active: 0,
    mulai: function () {
      this.active++;
      var bar = document.getElementById('topProgressBar');
      if (bar) { bar.style.opacity = '1'; bar.style.width = '72%'; }
    },
    selesai: function () {
      this.active = Math.max(0, this.active - 1);
      if (this.active === 0) {
        var bar = document.getElementById('topProgressBar');
        if (bar) {
          bar.style.width = '100%';
          setTimeout(function () { bar.style.opacity = '0'; setTimeout(function () { bar.style.width = '0%'; }, 220); }, 180);
        }
      }
    }
  };

  function getApiUrl() {
    var cfg = win.SILAB_CONFIG || {};
    var custom = SafeStore.getL('silab_custom_api_url');
    var url = (custom && /^https:\/\/script\.google\.com\/macros\/s\//.test(custom)) ? custom : (cfg.GAS_API_URL || '');
    return url;
  }

  function isConfigured() {
    var u = getApiUrl();
    return /^https?:\/\/.+/.test(u) && u.indexOf('TEMPEL_URL_EXEC') === -1;
  }

  // Klien REST API murni
  var API = {
    token: '',
    lastMs: 0,
    versiServer: '',
    putus: false,
    onAuthExpired: null,
    onTokenRefresh: null,

    panggil: function (action, payload, opts) {
      opts = opts || {};
      var self = this;
      if (!isConfigured()) {
        return Promise.reject(new ApiError('UNCONFIGURED', 'Alamat server GAS (GAS_API_URL) belum diatur di js/config.js.'));
      }
      var req = {
        action: action,
        token: this.token || '',
        payload: Object.assign({}, payload || {})
      };
      if (opts.sesudah) req.payload._sesudah = opts.sesudah;

      if (!opts.diam) Progress.mulai();

      return this._kirim(req, opts, 0).then(function (res) {
        if (!opts.diam) Progress.selesai();
        if (res.tokenBaru) {
          self.token = res.tokenBaru;
          if (self.onTokenRefresh) self.onTokenRefresh(res.tokenBaru);
        }
        if (res.ms != null) self.lastMs = res.ms;
        if (res.v) self.versiServer = res.v;
        if (res.nq > 0) kurasNotif();

        if (!res.ok) {
          var er = res.error || {};
          if (er.code === 'AUTH_REQUIRED' && !opts.skipExpire && action !== 'auth.login' && action !== 'auth.google' && action !== 'auth.emergency' && action !== 'auth.logout') {
            if (self.onAuthExpired) self.onAuthExpired(er.message);
          }
          throw new ApiError(er.code, er.message, er.fields);
        }
        if (!BACA[action] && action !== 'batch' && !opts.skipInvalidate) {
          Data.setelahTulis(opts.sesudah, res.sesudah);
        }
        return opts.lengkap ? res : res.data;
      }, function (err) {
        if (!opts.diam) Progress.selesai();
        throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi ke server gagal.');
      });
    },

    _kirim: function (req, opts, coba) {
      var self = this;
      var ctrl = win.AbortController ? new AbortController() : null;
      var timeout = setTimeout(function () { if (ctrl) ctrl.abort(); }, opts.batasMs || 45000);
      var bolehUlang = !!(BACA[req.action] || req.action === 'batch');

      return fetch(getApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // WAJIB text/plain agar TANPA OPTIONS preflight CORS!
        body: JSON.stringify(req),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) {
          clearTimeout(timeout);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (txt) {
          try { return JSON.parse(txt); }
          catch (e) { throw new Error('Respons server bukan JSON. Pastikan URL /exec & akses deployment "Anyone".'); }
        })
        .then(function (res) {
          self.putus = false;
          if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) {
            return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, opts, coba + 1); });
          }
          return res;
        }, function (err) {
          clearTimeout(timeout);
          if (bolehUlang && coba < 2) {
            return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, opts, coba + 1); });
          }
          self.putus = true;
          throw new ApiError('JARINGAN', err && err.name === 'AbortError'
            ? 'Server tidak merespons (timeout 45 detik). Silakan coba lagi.'
            : 'Tidak dapat terhubung ke server GAS. Periksa koneksi internet Anda.');
        });
    },

    hangatkan: function (lingkup) {
      if (!isConfigured()) return;
      try {
        var k = 'warm_' + lingkup;
        var last = Number(SafeStore.getS(k) || '0');
        if (Date.now() - last < 240000) return;
        SafeStore.setS(k, Date.now());
        fetch(getApiUrl() + '?w=' + encodeURIComponent(lingkup), { mode: 'no-cors' }).catch(function () {});
      } catch (e) {}
    }
  };

  var kurasNotif = debounce(function () {
    API.panggil('notif.kuras', {}, { diam: true }).catch(function () {});
  }, 600);

  // Lapisan Data SWR + Dedupe + Epoch + Tick Batcher + Prefetch + Session Restore
  var Data = {
    c: {},
    inflight: {},
    epoch: 0,
    dipakai: {},
    antre: null,
    uid: 'guest',
    SEGAR: 30000,
    onSilentRefresh: null,

    kunci: function (a, p) {
      return a + '|' + JSON.stringify(p || {});
    },

    ambil: function (a, p, opts) {
      opts = opts || {};
      var k = this.kunci(a, p);
      var entry = this.c[k];
      var ttl = opts.ttl == null ? this.SEGAR : opts.ttl;
      this.dipakai[k] = 1;

      if (entry && !opts.paksa && !entry.tulis) {
        if (entry.basi || (Date.now() - entry.t) > ttl) {
          this._jaringan(a, p, k, true);
        }
        return Promise.resolve(entry.d);
      }
      var pl = opts.paksa ? Object.assign({}, p || {}, { _fresh: true }) : (p || {});
      return this._jaringan(a, pl, k, false);
    },

    _jaringan: function (a, p, k, latar) {
      var self = this;
      var ep = this.epoch;
      if (this.inflight[k]) return this.inflight[k];

      var pr = this._antre(a, p, latar).then(function (d) {
        delete self.inflight[k];
        if (ep !== self.epoch && latar) return d;
        var lama = self.c[k];
        var h = hashData(d);
        self.c[k] = { d: d, t: Date.now(), h: h };
        self.simpanSesi();
        if (latar && lama && lama.h !== h && self.dipakai[k] && self.onSilentRefresh) {
          self.onSilentRefresh(a, d);
        }
        return d;
      }, function (er) {
        delete self.inflight[k];
        if (latar) return null;
        throw er;
      });
      this.inflight[k] = pr;
      return pr;
    },

    _antre: function (a, p, diam) {
      var self = this;
      return new Promise(function (ok, gagal) {
        if (!self.antre) {
          self.antre = [];
          setTimeout(function () { self._kirimAntre(); }, 0);
        }
        self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
      });
    },

    _kirimAntre: function () {
      var q = this.antre;
      this.antre = null;
      while (q && q.length) {
        var paket = q.splice(0, 10);
        if (paket.length === 1) {
          var j = paket[0];
          API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal);
          continue;
        }
        (function (pk) {
          API.panggil('batch', {
            calls: pk.map(function (item) { return { action: item.a, payload: item.p }; })
          }, { diam: pk.every(function (item) { return item.diam; }) })
            .then(function (hasil) {
              pk.forEach(function (item, idx) {
                var r = (hasil && hasil[idx]) || {};
                if (r.tokenBaru) {
                  API.token = r.tokenBaru;
                  if (API.onTokenRefresh) API.onTokenRefresh(r.tokenBaru);
                }
                if (r.ok) item.ok(r.data);
                else {
                  if (r.error && r.error.code === 'AUTH_REQUIRED' && API.onAuthExpired) {
                    API.onAuthExpired(r.error.message);
                  }
                  item.gagal(new ApiError((r.error || {}).code, (r.error || {}).message));
                }
              });
            }, function (er) {
              pk.forEach(function (item) { item.gagal(er); });
            });
        })(paket);
      }
    },

    setelahTulis: function (minta, hasil) {
      this.epoch++;
      var c = this.c, self = this;
      Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
      (hasil || []).forEach(function (r, i) {
        var q = minta && minta[i];
        if (r && r.ok && q) {
          self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) };
        }
      });
      this.simpanSesi();
    },

    hapusSemua: function () {
      this.c = {};
      this.inflight = {};
      this.dipakai = {};
      this.epoch++;
      SafeStore.delS('swr_' + this.uid);
    },

    prefetch: function (daftar, segera) {
      if (!isConfigured()) return;
      var self = this;
      var run = function () {
        (daftar || []).forEach(function (x) {
          var k = self.kunci(x[0], x[1]);
          if (!self.c[k] && !self.inflight[k]) {
            self._jaringan(x[0], x[1] || {}, k, true);
          }
        });
      };
      if (segera) run();
      else if (win.requestIdleCallback) win.requestIdleCallback(run, { timeout: 2200 });
      else setTimeout(run, 750);
    },

    simpanSesi: debounce(function () {
      try {
        var o = {};
        Object.keys(Data.c)
          .sort(function (a, b) { return Data.c[b].t - Data.c[a].t; })
          .slice(0, 30)
          .forEach(function (k) { o[k] = Data.c[k]; });
        SafeStore.setS('swr_' + Data.uid, JSON.stringify(o));
      } catch (e) {}
    }, 900),

    pulihkanSesi: function (uid) {
      this.uid = uid || 'guest';
      try {
        var raw = SafeStore.getS('swr_' + this.uid);
        if (!raw) return;
        var o = JSON.parse(raw);
        Object.keys(o).forEach(function (k) {
          o[k].basi = true;
          Data.c[k] = o[k];
        });
      } catch (e) {}
    }
  };

  win.Turbo = {
    API: API,
    Data: Data,
    SafeStore: SafeStore,
    Progress: Progress,
    Q: function (a, p, o) { return Data.ambil(a, p, o); },
    T: function (a, p, o) { return API.panggil(a, p, o); },
    hashData: hashData,
    debounce: debounce,
    getApiUrl: getApiUrl,
    isConfigured: isConfigured
  };
})(window);
