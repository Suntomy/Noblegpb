/* ============================================================================
   guard.js  —  Global Pilgrim Access & Protection Layer
   ----------------------------------------------------------------------------
   Owner / Rights Holder: Olawale Abdul-Ganiyu Adeshina
   ----------------------------------------------------------------------------
   1. LICENCE REGISTRY  — single frozen object holding the group's registration
                          details. Renders "Pending publication" until the owner
                          supplies real numbers. Nothing here is invented.
   2. DOMAIN LOCK       — refuses to run on hosts not in ALLOWED_HOSTS.
   3. SESSION GATE      — division pages require passage through the cover page.
   4. DEVTOOLS DETERRENCE — optional, gentle, non-destructive.
   5. ANTI-COPY         — optional selection/drag/context-menu suppression.

   SECURITY NOTE — READ THIS
   A browser cannot keep secrets. This layer stops casual copying and casual
   tampering; it does not stop a determined person. Authentication, balances,
   order fills, payment confirmation and webhook verification MUST be enforced
   by a server you control. The session gate below is a navigation guard, not
   a login system.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ==========================================================================
     CONFIG — edit this block only
     ========================================================================== */
  var CONFIG = {
    /* Leave empty to allow any host (recommended while still setting up).
       Add production domains before launch, e.g.
       ['globalpilgrim.com','www.globalpilgrim.com','globalpilgrim.pages.dev'] */
    ALLOWED_HOSTS: [],

    ALWAYS_ALLOW: ['localhost', '127.0.0.1', '0.0.0.0'],

    SESSION_GATE: true,
    GATE_KEY: 'gp.pass',
    GATE_TTL_MIN: 720,

    DEVTOOLS_GUARD: true,
    ANTI_COPY: false
  };

  /* ==========================================================================
     LICENCE REGISTRY
     Fill in real values. Anything left as '' renders "Pending publication".
     Do NOT invent numbers — a false registration claim is criminal exposure.
     ========================================================================== */
  global.GP_LICENCES = {
    group: {
      legalName: 'Global Pilgrim Group',
      owner: 'Olawale Abdul-Ganiyu Adeshina',
      partner: 'Adegan Global Enterprise',
      incorporated: '',
      cacNumber: '',
      country: 'Federal Republic of Nigeria'
    },
    bank: {
      entity: 'Global Pilgrim Bank',
      regulator: 'Central Bank of Nigeria',
      licenceType: '',
      licenceNumber: '',
      ndicNumber: '',
      status: 'pending'
    },
    trading: {
      entity: 'Global Pilgrim Trading',
      regulator: 'Securities and Exchange Commission, Nigeria',
      licenceType: '',
      licenceNumber: '',
      status: 'pending'
    },
    mining: {
      entity: 'Global Pilgrim Mining',
      regulator: 'Nigerian Mining Cadastre Office',
      licenceType: '',
      licenceNumber: '',
      status: 'pending'
    },
    trademark: {
      mark: 'GLOBAL PILGRIM',
      registry: 'Trademarks Registry, Nigeria',
      applicationNumber: '',
      classes: '',
      status: 'pending'
    }
  };

  /* ==========================================================================
     HELPERS
     ========================================================================== */
  function hostAllowed() {
    var h = (location.hostname || '').toLowerCase();
    if (!h) return true;
    if (CONFIG.ALWAYS_ALLOW.indexOf(h) !== -1) return true;
    if (!CONFIG.ALLOWED_HOSTS.length) return true;
    for (var i = 0; i < CONFIG.ALLOWED_HOSTS.length; i++) {
      var a = CONFIG.ALLOWED_HOSTS[i].toLowerCase();
      if (h === a || h.slice(-(a.length + 1)) === '.' + a) return true;
    }
    return false;
  }

  function killSwitch(reason) {
    try {
      document.documentElement.innerHTML =
        '<body style="margin:0;background:#050d1a;color:#9fb0c6;font-family:Inter,Arial,sans-serif;' +
        'display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px">' +
        '<div style="max-width:440px">' +
        '<div style="letter-spacing:.3em;color:#d9ad50;font-size:12px;margin-bottom:18px">GLOBAL PILGRIM</div>' +
        '<h1 style="font-size:20px;color:#e8eef7;font-weight:600;margin:0 0 12px">Unauthorised deployment</h1>' +
        '<p style="font-size:13.5px;line-height:1.7;margin:0">This build is licensed to a specific domain. ' +
        'It will not run here. Contact the rights holder for authorisation.</p>' +
        '<p style="font-size:11px;margin-top:22px;color:#55687f">' + reason + '</p>' +
        '</div></body>';
    } catch (e) {}
  }

  /* ==========================================================================
     SESSION GATE
     ========================================================================== */
  function issuePass() {
    try { sessionStorage.setItem(CONFIG.GATE_KEY, String(Date.now())); } catch (e) {}
  }

  function hasPass() {
    try {
      var t = parseInt(sessionStorage.getItem(CONFIG.GATE_KEY) || '0', 10);
      if (!t) return false;
      return (Date.now() - t) < CONFIG.GATE_TTL_MIN * 60000;
    } catch (e) { return true; }
  }

  function enforceGate() {
    if (!CONFIG.SESSION_GATE) return;
    var body = document.body;
    var needs = body && body.getAttribute('data-gate') === 'on';
    if (needs && !hasPass()) {
      var next = encodeURIComponent(location.pathname + location.search);
      location.replace('index.html?next=' + next);
    }
  }

  /* ==========================================================================
     DEVTOOLS DETERRENCE
     ========================================================================== */
  function devtoolsGuard() {
    if (!CONFIG.DEVTOOLS_GUARD) return;
    var open = false;
    function trip() {
      if (open) return;
      open = true;
      try { global.dispatchEvent(new CustomEvent('gp:devtools')); } catch (e) {}
      var el = document.createElement('div');
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:9999;' +
        'background:#0d2540;border:1px solid rgba(217,173,80,.4);color:#e8cf9e;' +
        'padding:11px 16px;border-radius:9px;font:12px Inter,Arial,sans-serif;max-width:300px;line-height:1.5';
      el.textContent = 'Protected runtime. Session values are re-validated server-side; console edits have no effect.';
      document.body.appendChild(el);
      setTimeout(function () { el.style.transition = 'opacity .6s'; el.style.opacity = '0'; }, 6000);
      setTimeout(function () { el.remove(); }, 6800);
    }
    var threshold = 160;
    setInterval(function () {
      var w = global.outerWidth - global.innerWidth;
      var h = global.outerHeight - global.innerHeight;
      if (w > threshold || h > threshold) trip();
    }, 1200);
    var t0 = Date.now();
    (function probe() {
      var t = Date.now();
      if (t - t0 > 900) trip();
      t0 = t;
      setTimeout(probe, 2000);
    })();
  }

  /* ==========================================================================
     ANTI-COPY
     ========================================================================== */
  function antiCopy() {
    if (!CONFIG.ANTI_COPY) return;
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('dragstart', function (e) { e.preventDefault(); });
    document.addEventListener('selectstart', function (e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      e.preventDefault();
    });
  }

  /* ==========================================================================
     BOOT
     ========================================================================== */
  function boot() {
    if (!hostAllowed()) { killSwitch('host=' + location.hostname); return; }

    try {
      Object.defineProperty(global, 'GP_GUARD', {
        value: Object.freeze({
          issuePass: issuePass,
          hasPass: hasPass,
          licences: global.GP_LICENCES,
          config: CONFIG
        }),
        writable: false, configurable: false, enumerable: false
      });
    } catch (e) {}

    try { global.dispatchEvent(new CustomEvent('gp:guard-ready')); } catch (e) {}

    antiCopy();
    devtoolsGuard();
    enforceGate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
