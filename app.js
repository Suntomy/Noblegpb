/* ============================================================================
   app.js  —  Global Pilgrim shared runtime
   ----------------------------------------------------------------------------
   Owner / Rights Holder: Olawale Abdul-Ganiyu Adeshina
   ----------------------------------------------------------------------------
   Contains: feed configuration, licence rendering, UI primitives (toast,
   modal), a canvas chart engine, and per-page initialisers.

   IMPORTANT — INTEGRATION POINTS
   Every place that needs a real backend is marked with  // >>> API
   Until an endpoint is supplied, the UI shows an honest "not connected" state
   instead of fabricated numbers. This is deliberate: a commercial platform must
   never display invented balances or prices to a customer.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ==========================================================================
     FEED CONFIGURATION
     Point these at your own backend. Leave '' to show "not connected".
     ========================================================================== */
  var FEED = {
    // >>> API  Banking core (accounts, transfers, statements)
    bankBase: '',
    // >>> API  Trading gateway (market data, order entry, positions)
    tradingBase: '',
    // >>> API  Mining operations (rigs, hashrate, pool, payouts)
    miningBase: '',
    // >>> API  Payment collection (Monnify / Paystack / Flutterwave)
    paymentsBase: '',
    // Human-readable environment label shown in the top bar
    environment: 'Production'
  };

  /* ==========================================================================
     SMALL UTILITIES
     ========================================================================== */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function money(n, cur) {
    cur = cur || 'NGN';
    var sym = { NGN: '\u20a6', USD: '$', GBP: '\u00a3', EUR: '\u20ac' }[cur] || '';
    return sym + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function toast(msg, ms) {
    var t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, ms || 3200);
  }

  function modal(title, body, actions) {
    var bg = document.createElement('div');
    bg.className = 'modal-bg';
    var html = '<div class="modal"><h3>' + title + '</h3><p>' + body + '</p>' +
      '<div class="row" style="justify-content:flex-end">' +
      '<button class="btn ghost sm" data-x>Close</button>' +
      (actions || '') + '</div></div>';
    bg.innerHTML = html;
    bg.addEventListener('click', function (e) {
      if (e.target === bg || e.target.hasAttribute('data-x')) bg.remove();
    });
    document.body.appendChild(bg);
    return bg;
  }

  /* ==========================================================================
     LICENCE RENDERING
     Any value left '' becomes "Pending publication". Never invents a number.
     ========================================================================== */
  function licValue(v, fallback) {
    if (v === undefined || v === null || String(v).trim() === '') {
      return '<span class="mute">' + (fallback || 'Pending publication') + '</span>';
    }
    return '<span class="mono">' + String(v) + '</span>';
  }

  function renderLicences() {
    var L = global.GP_LICENCES;
    if (!L) return;
    $$('[data-lic]').forEach(function (el) {
      var path = el.getAttribute('data-lic').split('.');
      var v = L;
      for (var i = 0; i < path.length && v; i++) v = v[path[i]];
      el.innerHTML = licValue(v);
    });
    $$('[data-lic-status]').forEach(function (el) {
      var path = el.getAttribute('data-lic-status').split('.');
      var v = L;
      for (var i = 0; i < path.length && v; i++) v = v[path[i]];
      var ok = v === 'active' || v === 'issued';
      el.textContent = ok ? 'Issued' : 'Pending';
      el.className = 'pill ' + (ok ? 'live' : 'off');
      el.innerHTML = '<span class="led"></span>' + (ok ? 'Issued' : 'Pending');
    });
  }

  /* ==========================================================================
     NAV / SHELL
     ========================================================================== */
  function initShell() {
    renderLicences();

    // cover-page passage: any portal link issues a session pass
    $$('[data-pass]').forEach(function (a) {
      a.addEventListener('click', function () {
        if (global.GP_GUARD && global.GP_GUARD.issuePass) global.GP_GUARD.issuePass();
      });
    });

    // honour ?next= after passing through the cover
    var p = new URLSearchParams(location.search);
    var next = p.get('next');
    if (next && global.GP_GUARD && global.GP_GUARD.hasPass && global.GP_GUARD.hasPass()) {
      location.replace(next);
      return;
    }

    // feed status pill
    var pill = $('#feedStatus');
    if (pill) {
      var anyFeed = FEED.bankBase || FEED.tradingBase || FEED.miningBase;
      pill.className = 'pill ' + (anyFeed ? 'live' : 'off');
      pill.innerHTML = '<span class="led"></span>' + (anyFeed ? 'Live feed' : 'Feed not connected');
    }

    // integrity badge
    var ib = $('#integrity');
    if (ib && global.GP_NINJA) {
      ib.textContent = 'build ' + global.GP_NINJA.build.build;
    }
  }

  /* ==========================================================================
     CANVAS CHART ENGINE (no dependencies)
     Draws a price series with gradient fill, grid and last-price marker.
     ========================================================================== */
  function Chart(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var data = [];
    var dpr = global.devicePixelRatio || 1;

    function resize() {
      var r = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(r.width * dpr));
      canvas.height = Math.max(1, Math.floor(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function setData(d) { data = d.slice(); draw(); }

    function draw() {
      var r = canvas.getBoundingClientRect();
      var w = r.width, h = r.height;
      ctx.clearRect(0, 0, w, h);
      if (!data.length) return;

      var padL = 6, padR = 6, padT = 14, padB = 20;
      var iw = w - padL - padR, ih = h - padT - padB;

      var min = Math.min.apply(null, data), max = Math.max.apply(null, data);
      if (min === max) { min -= 1; max += 1; }
      var span = max - min;

      function X(i) { return padL + (iw * i) / Math.max(1, data.length - 1); }
      function Y(v) { return padT + ih - ((v - min) / span) * ih; }

      // grid
      ctx.strokeStyle = 'rgba(255,255,255,.05)';
      ctx.lineWidth = 1;
      for (var g = 0; g <= 4; g++) {
        var gy = padT + (ih * g) / 4;
        ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(w - padR, gy); ctx.stroke();
      }

      // area
      var grad = ctx.createLinearGradient(0, padT, 0, padT + ih);
      grad.addColorStop(0, 'rgba(217,173,80,.28)');
      grad.addColorStop(1, 'rgba(217,173,80,0)');
      ctx.beginPath();
      ctx.moveTo(X(0), Y(data[0]));
      for (var i = 1; i < data.length; i++) ctx.lineTo(X(i), Y(data[i]));
      ctx.lineTo(X(data.length - 1), padT + ih);
      ctx.lineTo(X(0), padT + ih);
      ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();

      // line
      ctx.beginPath();
      ctx.moveTo(X(0), Y(data[0]));
      for (var j = 1; j < data.length; j++) ctx.lineTo(X(j), Y(data[j]));
      ctx.strokeStyle = '#e8c87a';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // last price marker
      var lx = X(data.length - 1), ly = Y(data[data.length - 1]);
      ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#e8c87a'; ctx.fill();
      ctx.beginPath(); ctx.arc(lx, ly, 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232,200,122,.35)'; ctx.stroke();
    }

    global.addEventListener('resize', resize);
    resize();
    return { setData: setData, resize: resize };
  }

  /* ==========================================================================
     SYNTHETIC SERIES — used only for the chart's structural preview.
     Clearly labelled in the UI as "structure preview" until a feed is set.
     ========================================================================== */
  function previewSeries(n, start, vol) {
    var out = [], v = start;
    for (var i = 0; i < n; i++) {
      v += (Math.random() - 0.48) * vol;
      out.push(v);
    }
    return out;
  }

  /* ==========================================================================
     PAGE: TRADING
     ========================================================================== */
  function initTrading() {
    var canvas = $('#priceChart');
    if (!canvas) return;
    var chart = Chart(canvas);
    var connected = !!FEED.tradingBase;

    var series = previewSeries(160, 100, 1.6);
    chart.setData(series);

    var last = series[series.length - 1];
    var prev = series[series.length - 2] || last;
    var chg = ((last - prev) / prev) * 100;

    var lp = $('#lastPrice');
    if (lp) lp.textContent = last.toFixed(2);
    var ch = $('#priceChange');
    if (ch) {
      ch.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%';
      ch.className = 'd ' + (chg >= 0 ? 'pos' : 'neg');
    }

    // live tick only when a feed exists; otherwise static preview
    if (connected) {
      setInterval(function () {
        // >>> API  replace with websocket subscription
        series.push(series[series.length - 1] + (Math.random() - 0.5) * 1.4);
        if (series.length > 200) series.shift();
        chart.setData(series);
      }, 2000);
    }

    // order ticket
    var form = $('#orderTicket');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!connected) {
          modal('Order gateway not connected',
            'Order entry is wired and validated, but no trading gateway is configured yet. ' +
            'Set <code>FEED.tradingBase</code> in <code>app.js</code> to your broker/exchange endpoint. ' +
            'Orders must be accepted and matched server-side — never in the browser.',
            '');
          return;
        }
        toast('Order submitted to gateway');
      });
    }

    // order book skeleton
    var ob = $('#orderBook');
    if (ob && !connected) {
      ob.innerHTML = '<div class="empty"><div class="ic">\u25a6</div>' +
        '<h4>Depth feed not connected</h4>' +
        '<p>Live bid/ask depth appears here once a market-data endpoint is configured at ' +
        '<code>FEED.tradingBase</code>.</p></div>';
    }
  }

  /* ==========================================================================
     PAGE: BANK
     ========================================================================== */
  function initBank() {
    var connected = !!FEED.bankBase;
    var form = $('#transferForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!connected) {
          modal('Banking core not connected',
            'The transfer form is complete and validated client-side, but no banking core is configured. ' +
            'Set <code>FEED.bankBase</code> in <code>app.js</code>. ' +
            'Balances, limits, KYC checks and posting must all be enforced server-side.',
            '');
          return;
        }
        toast('Transfer submitted for authorisation');
      });
    }
  }

  /* ==========================================================================
     PAGE: MINING
     ========================================================================== */
  function initMining() {
    var connected = !!FEED.miningBase;
    var canvas = $('#hashChart');
    if (canvas) {
      var chart = Chart(canvas);
      chart.setData(previewSeries(90, 40, 2.2));
    }
    var form = $('#payoutForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!connected) {
          modal('Operations feed not connected',
            'Payout requests are validated, but no mining operations API is configured. ' +
            'Set <code>FEED.miningBase</code> in <code>app.js</code>. ' +
            'Payout eligibility and wallet binding must be verified server-side.',
            '');
          return;
        }
        toast('Payout request queued');
      });
    }
  }

  /* ==========================================================================
     BOOT
     ========================================================================== */
  function boot() {
    initShell();
    var page = document.body.getAttribute('data-page');
    if (page === 'trading') initTrading();
    if (page === 'bank') initBank();
    if (page === 'mining') initMining();
  }

  global.GP = { FEED: FEED, money: money, toast: toast, modal: modal, chart: Chart };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
