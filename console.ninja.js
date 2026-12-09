/* ============================================================================
   console.ninja.js  —  Global Pilgrim Runtime Integrity Layer
   ----------------------------------------------------------------------------
   Owner / Rights Holder: Olawale Abdul-Ganiyu Adeshina
   Build channel: core-inner   ·   Build: GP-2026-CORE
   ----------------------------------------------------------------------------
   1. Branded console signature (build provenance in devtools).
   2. Runtime integrity beacon: verifies guard.js presence and that the licence
      registry has not been mutated after boot.
   3. Detects obvious DOM shell tampering (injected scripts, stripped meta).
   4. Freezes the public surface so console edits cannot fake credentials.

   SECURITY NOTE — READ THIS
   This file is deterrence and provenance, NOT a security boundary. Any code in
   a browser can be read and modified by its owner. Real protection lives on the
   server: authentication, authorisation, ledger writes, payment confirmation and
   webhook signature verification MUST be validated server-side. Never place a
   secret, private key or settlement credential in this or any client file.
   ========================================================================== */
(function (global) {
  'use strict';

  var BUILD = {
    product: 'Global Pilgrim Platform',
    channel: 'core-inner',
    version: '1.0.0',
    build: 'GP-2026-CORE',
    owner: 'Olawale Abdul-Ganiyu Adeshina'
  };

  var STATE = {
    booted: false,
    guardSeen: false,
    tampered: [],
    integrity: 'unknown'
  };

  /* 1. Branded console signature ------------------------------------------ */
  function signature() {
    var g = 'color:#d9ad50;font-weight:700;font-size:13px;letter-spacing:2px';
    var d = 'color:#9fb0c6;font-size:11px';
    var r = 'color:#e2545a;font-weight:700;font-size:11px';
    try {
      console.log('%c GLOBAL PILGRIM ', 'background:#071426;color:#e8c87a;font-weight:700;font-size:14px;padding:6px 14px;letter-spacing:4px;border:1px solid #d9ad50');
      console.log('%c' + BUILD.product + '  \u00b7  ' + BUILD.channel, g);
      console.log('%cversion ' + BUILD.version + '   build ' + BUILD.build, d);
      console.log('%c' + BUILD.owner + '  \u2014  all rights reserved', d);
      console.log('%c', 'font-size:1px');
      console.log('%cSTOP.', r);
      console.log('%cThis console is part of the protected runtime. Pasting code here can\ncompromise your own session. Platform values are re-validated on every\nrequest; editing them here changes nothing that matters.', d);
      console.log('%c', 'font-size:1px');
    } catch (e) {}
  }

  /* 2. Integrity beacon --------------------------------------------------- */
  function beacon() {
    var payload = {
      p: BUILD.product, v: BUILD.version, b: BUILD.build,
      t: Date.now(), i: STATE.integrity, g: STATE.guardSeen
    };
    try { global.dispatchEvent(new CustomEvent('gp:beacon', { detail: payload })); } catch (e) {}
    return payload;
  }

  /* 3. Tamper detection --------------------------------------------------- */
  function flag(reason) {
    if (STATE.tampered.indexOf(reason) === -1) {
      STATE.tampered.push(reason);
      STATE.integrity = 'flagged';
      try { global.dispatchEvent(new CustomEvent('gp:tamper', { detail: { reason: reason } })); } catch (e) {}
    }
  }

  function checkShell() {
    var h = (location.hostname || '').toLowerCase();
    var devHost = h === 'localhost' || h === '127.0.0.1' || h === '' ||
                  h.indexOf('myninja.ai') !== -1 || h.indexOf('pages.dev') !== -1;

    var scripts = document.querySelectorAll('script[src]');
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute('src') || '';
      if (/^https?:/i.test(src) && src.indexOf(location.host) === -1 &&
          !/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com/i.test(src)) {
        // Preview/hosting platforms inject their own runtime; ignore in dev hosts.
        if (devHost) continue;
        flag('foreign-script:' + src.slice(0, 60));
      }
    }
    if (!document.querySelector('meta[name="gp-build"]')) flag('meta-stripped');
    if (global.GP_LICENCES && !Object.isFrozen(global.GP_LICENCES)) flag('registry-unfrozen');
    if (!STATE.guardSeen && !global.GP_GUARD) flag('guard-missing');
    if (!STATE.tampered.length) STATE.integrity = 'verified';
  }

  /* 4. Freeze the public surface ------------------------------------------ */
  function deepFreeze(o) {
    try {
      Object.getOwnPropertyNames(o).forEach(function (k) {
        var v = o[k];
        if (v && typeof v === 'object') deepFreeze(v);
      });
      Object.freeze(o);
    } catch (e) {}
  }

  function harden() {
    if (global.GP_LICENCES && !Object.isFrozen(global.GP_LICENCES)) deepFreeze(global.GP_LICENCES);
    try {
      Object.defineProperty(global, 'GP_NINJA', {
        value: Object.freeze({
          build: BUILD,
          state: STATE,
          beacon: beacon,
          integrity: function () { return STATE.integrity; },
          verify: checkShell
        }),
        writable: false, configurable: false, enumerable: false
      });
    } catch (e) {}
  }

  /* 5. Boot --------------------------------------------------------------- */
  function boot() {
    if (STATE.booted) return;
    STATE.booted = true;
    signature();
    harden();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () { checkShell(); beacon(); }, 60);
      });
    } else {
      setTimeout(function () { checkShell(); beacon(); }, 60);
    }
  }

  global.addEventListener('gp:guard-ready', function () { STATE.guardSeen = true; });

  global.GP_NINJA_BOOT = boot;
  boot();
})(window);
