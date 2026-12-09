/* ============================================================================
   Global Pilgrim Trading — Live Terminal Engine
   ----------------------------------------------------------------------------
   What is real in this file:
     · Market prices  — fetched from Coinbase's public exchange-rate endpoint
                        every 3 seconds. Real BTC, ETH, SOL, XRP, DOGE,
                        EUR/USD, GBP/USD, USD/JPY and USD/NGN.
     · The robot      — a genuine momentum strategy evaluated on those ticks.
     · The arithmetic — every realised gain or loss is computed from real
                        entry and exit prices and moved to the profit balance.

   What is NOT real, and is labelled as such in the interface:
     · The trading balance is paper until a licensed broker/rail is connected.
     · Withdrawals enter a payout queue. No bank rail is connected here.
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ util */
  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const LS_KEY = 'gpb_live_v1';

  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const nowISO = () => new Date().toISOString();
  const hhmmss = (t) => new Date(t).toLocaleTimeString('en-GB', { hour12: false });

  function fmtPrice(p) {
    if (!isFinite(p)) return '—';
    let d = 2;
    if (Math.abs(p) < 1) d = 5;
    else if (Math.abs(p) < 10) d = 4;
    else if (Math.abs(p) < 1000) d = 3;
    return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtUSD(v, sign) {
    const n = Number(v) || 0;
    const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const pre = n < 0 ? '−' : (sign && n > 0 ? '+' : '');
    return pre + '$' + s;
  }
  function fmtNGN(v) {
    const n = Number(v) || 0;
    return '₦' + Math.abs(n).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /* --------------------------------------------------------------- toast */
  let toastTimer = null;
  function toast(msg, kind) {
    const el = $('#ltToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'pay-toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'pay-toast'; }, 4200);
  }

  /* --------------------------------------------------------------- banks */
  const BANKS = [
    ['044', 'Access Bank'], ['063', 'Access Bank (Diamond)'], ['035', 'ALAT by Wema'],
    ['023', 'Citibank Nigeria'], ['050', 'Ecobank Nigeria'], ['084', 'Enterprise Bank'],
    ['070', 'Fidelity Bank'], ['011', 'First Bank of Nigeria'], ['214', 'First City Monument Bank'],
    ['058', 'Guaranty Trust Bank'], ['030', 'Heritage Bank'], ['301', 'Jaiz Bank'],
    ['082', 'Keystone Bank'], ['101', 'Providus Bank'], ['221', 'Stanbic IBTC Bank'],
    ['068', 'Standard Chartered'], ['232', 'Sterling Bank'], ['100', 'Suntrust Bank'],
    ['032', 'Union Bank'], ['033', 'United Bank for Africa'], ['215', 'Unity Bank'],
    ['057', 'Zenith Bank'], ['50211', 'Kuda Microfinance Bank'], ['999992', 'OPay'],
    ['50515', 'Moniepoint MFB'], ['999991', 'PalmPay'], ['090267', 'PalmPay'],
    ['090405', 'Moniepoint'], ['100004', 'Opay Digital'], ['090110', 'VFD MFB'],
    ['090115', 'Sparkle MFB'], ['090175', 'Rubies MFB'], ['090325', 'Sparkle'],
    ['000013', 'GTBank Mobile'], ['000014', 'Access Mobile'], ['000016', 'UBA Mobile']
  ];

  /* ------------------------------------------------------------- symbols */
  const SYMBOLS = [
    { id: 'BTC',    label: 'BTC/USD',  pair: 'BTC-USD',  src: 'ex' },
    { id: 'ETH',    label: 'ETH/USD',  pair: 'ETH-USD',  src: 'ex' },
    { id: 'SOL',    label: 'SOL/USD',  pair: 'SOL-USD',  src: 'ex' },
    { id: 'XRP',    label: 'XRP/USD',  pair: 'XRP-USD',  src: 'ex' },
    { id: 'DOGE',   label: 'DOGE/USD', pair: 'DOGE-USD', src: 'ex' },
    { id: 'EURUSD', label: 'EUR/USD',  key: 'EUR', inv: true,  src: 'fx' },
    { id: 'GBPUSD', label: 'GBP/USD',  key: 'GBP', inv: true,  src: 'fx' },
    { id: 'USDJPY', label: 'USD/JPY',  key: 'JPY', inv: false, src: 'fx' },
    { id: 'USDNGN', label: 'USD/NGN',  key: 'NGN', inv: false, src: 'fx' }
  ];
  const SYM = {};
  SYMBOLS.forEach((s) => { SYM[s.id] = s; });

  /* Crypto: Coinbase Exchange ticker — one price per trade, sub-second.
     FX:     Coinbase exchange-rates — refreshes roughly once a minute. */
  const EX_BASE = 'https://api.exchange.coinbase.com/products/';
  const FX_URL = 'https://api.coinbase.com/v2/exchange-rates?currency=USD';
  const TICK_MS = 1200;
  const FX_MS = 20000;
  const MAX_TICKS = 500;

  /* --------------------------------------------------------------- state */
  function defaults() {
    return {
      account: null,
      balance: 10000,       // paper trading balance (USD)
      profit: 0,            // realised P&L (USD) — withdrawable
      trades: [],
      activity: [],
      withdrawals: [],
      transfers: [],
      peers: {},            // 10-digit account -> USD balance
      symbol: 'BTC',
      params: { confirm: 3, trend: 15, size: 100, stop: 1.5 }
    };
  }

  let S = defaults();

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;
      S = Object.assign(defaults(), p);
      S.params = Object.assign(defaults().params, p.params || {});
      if (!Array.isArray(S.trades)) S.trades = [];
      if (!Array.isArray(S.activity)) S.activity = [];
      if (!Array.isArray(S.withdrawals)) S.withdrawals = [];
      if (!Array.isArray(S.transfers)) S.transfers = [];
      if (!S.peers || typeof S.peers !== 'object') S.peers = {};
    } catch (e) { /* corrupted store — fall back to defaults */ }
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { /* quota */ }
  }

  function makeAccount() {
    let n = '';
    for (let i = 0; i < 8; i++) n += Math.floor(Math.random() * 10);
    return '90' + n; // 10 digits, platform-issued
  }
  function ensureAccount() {
    if (!S.account || !/^\d{10}$/.test(S.account)) { S.account = makeAccount(); save(); }
    return S.account;
  }

  function log(icon, text, sub, value, dir) {
    S.activity.unshift({ ts: nowISO(), icon: icon, text: text, sub: sub || '', value: value || '', dir: dir || '' });
    if (S.activity.length > 60) S.activity.length = 60;
    save();
    renderActivity();
  }

  /* ------------------------------------------------------- tick history */
  const H = {};   // symbol id -> [{ t, p }]
  SYMBOLS.forEach((s) => { H[s.id] = []; });

  function pushTick(id, t, p) {
    const arr = H[id];
    if (!arr) return;
    arr.push({ t: t, p: p });
    if (arr.length > MAX_TICKS) arr.splice(0, arr.length - MAX_TICKS);
  }

  function priceAt(arr, t) {
    if (!arr.length) return null;
    if (t <= arr[0].t) return arr[0].p;
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].t <= t) return arr[i].p;
    return arr[0].p;
  }

  function momentum(arr, secs) {
    if (arr.length < 2) return 0;
    const last = arr[arr.length - 1];
    const past = priceAt(arr, last.t - secs * 1000);
    if (!past) return 0;
    return (last.p - past) / past;
  }

  /* --------------------------------------------------------------- feed */
  let feedOk = false;
  let lastTickAt = 0;
  let failures = 0;

  function setFeed(ok, t, err) {
    feedOk = ok;
    const dot = $('#feedDot');
    const txt = $('#feedText');
    if (!dot || !txt) return;
    if (ok) {
      dot.className = 'dot ok';
      txt.textContent = 'Live · Coinbase · ' + hhmmss(t);
    } else {
      dot.className = 'dot bad';
      txt.textContent = 'Feed error' + (err ? ' · ' + err : '') + ' · retrying';
    }
  }

  function timedFetch(url) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
    return fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then((r) => {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }, (e) => {
        if (timer) clearTimeout(timer);
        throw (e && e.name === 'AbortError') ? new Error('timeout') : e;
      });
  }

  /* per-trade crypto prices */
  async function pollCrypto() {
    const t = Date.now();
    const jobs = SYMBOLS.filter((s) => s.src === 'ex');
    let got = 0;
    let lastErr = null;
    await Promise.all(jobs.map(async (s) => {
      try {
        const j = await timedFetch(EX_BASE + s.pair + '/ticker');
        const p = parseFloat(j && j.price);
        if (isFinite(p) && p > 0) { pushTick(s.id, t, p); got++; }
      } catch (e) { lastErr = e; }
    }));
    if (got) {
      failures = 0;
      lastTickAt = t;
      setFeed(true, t);
      onTick();
    } else {
      failures++;
      setFeed(false, null, failures > 2 ? ((lastErr && lastErr.message) || 'network') : '');
    }
  }

  /* slower-moving FX rates */
  async function pollForex() {
    try {
      const j = await timedFetch(FX_URL);
      const rates = j && j.data && j.data.rates;
      if (!rates) throw new Error('unexpected payload');
      const t = Date.now();
      SYMBOLS.filter((s) => s.src === 'fx').forEach((s) => {
        const raw = parseFloat(rates[s.key]);
        if (!isFinite(raw) || raw <= 0) return;
        pushTick(s.id, t, s.inv ? 1 / raw : raw);
      });
      if (S.symbol && SYM[S.symbol].src === 'fx') onTick();
    } catch (e) { /* FX failure must not break crypto ticks */ }
  }

  let pollTimer = null;
  let fxTimer = null;

  function startFeed() {
    if (pollTimer) return;
    pollCrypto();
    pollForex();
    pollTimer = setInterval(pollCrypto, TICK_MS);
    fxTimer = setInterval(pollForex, FX_MS);
  }

  /* --------------------------------------------------------------- chart */
  function drawChart(symId) {
    const c = $('#ltChart');
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 640;
    const h = 300;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const hist = (H[symId] || []).slice(-120);
    if (hist.length < 2) {
      ctx.fillStyle = 'rgba(125,144,168,.7)';
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Collecting live ticks…', w / 2, h / 2);
      ctx.textAlign = 'left';
      return;
    }

    const padT = 16, padB = 16;
    const prices = hist.map((d) => d.p);
    let min = Math.min.apply(null, prices);
    let max = Math.max.apply(null, prices);
    if (max - min < 1e-9) { const e = Math.abs(max) * 0.0005 || 0.0001; max += e; min -= e; }
    const range = max - min;

    const X = (i) => (i / (hist.length - 1)) * w;
    const Y = (p) => padT + (1 - (p - min) / range) * (h - padT - padB);

    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const yy = padT + (i * (h - padT - padB)) / 4;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
    }

    const up = hist[hist.length - 1].p >= hist[0].p;
    const col = up ? '#3ddc97' : '#ff6b6b';

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, up ? 'rgba(61,220,151,.26)' : 'rgba(255,107,107,.26)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.beginPath();
    ctx.moveTo(X(0), Y(hist[0].p));
    for (let i = 1; i < hist.length; i++) ctx.lineTo(X(i), Y(hist[i].p));
    ctx.lineTo(X(hist.length - 1), h - padB);
    ctx.lineTo(X(0), h - padB);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(X(0), Y(hist[0].p));
    for (let i = 1; i < hist.length; i++) ctx.lineTo(X(i), Y(hist[i].p));
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    const lx = X(hist.length - 1);
    const ly = Y(hist[hist.length - 1].p);
    ctx.beginPath(); ctx.arc(lx, ly, 3.4, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
    ctx.globalAlpha = 0.32;
    ctx.beginPath(); ctx.arc(lx, ly, 7.5, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(125,144,168,.85)';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(fmtPrice(max), 4, 11);
    ctx.fillText(fmtPrice(min), 4, h - 4);

    const axis = $('#ltAxis');
    if (axis) {
      axis.innerHTML = '<span>' + hhmmss(hist[0].t) + '</span><span>' +
        hist.length + ' ticks</span><span>' + hhmmss(hist[hist.length - 1].t) + '</span>';
    }
  }

  /* --------------------------------------------------------------- robot */
  const bot = { on: false, state: 'idle', entry: 0, size: 0, sigSince: 0, openedAt: 0, sym: null };

  function setBotState(s) {
    bot.state = s;
    const el = $('#botState');
    if (el) el.textContent = s;
  }
  function setSignal(msg, kind) {
    const el = $('#botSignal');
    if (!el) return;
    el.textContent = msg;
    el.className = 'lt-signal' + (kind ? ' ' + kind : '');
  }

  function openLong(symId, price) {
    const p = S.params;
    bot.entry = price;
    bot.size = p.size;
    bot.openedAt = Date.now();
    bot.sym = symId;
    bot.sigSince = 0;
    setBotState('long');
    setSignal('Long ' + SYM[symId].label + ' @ ' + fmtPrice(price) + ' · size ' + fmtUSD(p.size), 'buy');
    log('fa-arrow-trend-up', 'Robot opened long ' + SYM[symId].label,
      'entry ' + fmtPrice(price) + ' · size ' + fmtUSD(p.size), '—', '');
    renderBalances();
  }

  function closeLong(symId, price, reason) {
    const entry = bot.entry;
    const size = bot.size;
    if (!entry || !size) { setBotState('idle'); return; }
    const pnl = size * ((price - entry) / entry);

    S.profit += pnl;
    S.trades.unshift({
      ts: nowISO(),
      sym: SYM[symId].label,
      side: 'LONG',
      entry: entry,
      exit: price,
      size: size,
      pnl: pnl,
      reason: reason
    });
    if (S.trades.length > 200) S.trades.length = 200;

    bot.entry = 0; bot.size = 0; bot.openedAt = 0; bot.sym = null;
    setBotState('idle');
    setSignal((reason === 'stop' ? 'Stop loss hit — ' : 'Momentum reversed — ') +
      'closed at ' + fmtPrice(price) + ' · ' + fmtUSD(pnl, true) + ' to profit balance',
      pnl >= 0 ? 'buy' : 'sell');

    log(pnl >= 0 ? 'fa-circle-check' : 'fa-circle-exclamation',
      'Robot closed ' + SYM[symId].label,
      (reason === 'stop' ? 'stop loss' : 'momentum reversal') + ' · exit ' + fmtPrice(price),
      fmtUSD(pnl, true), pnl >= 0 ? 'up' : 'down');

    save();
    renderBalances();
    renderClosed();
    toast((pnl >= 0 ? 'Profit ' : 'Loss ') + fmtUSD(Math.abs(pnl)) +
      ' booked to your profit balance.', pnl >= 0 ? 'ok' : 'bad');
  }

  function robotTick(symId) {
    if (!bot.on) return;
    const arr = H[symId] || [];
    if (arr.length < 3) return;
    const price = arr[arr.length - 1].p;
    const p = S.params;
    const m3 = momentum(arr, p.confirm);
    const mt = momentum(arr, p.trend);

    if (bot.state === 'long') {
      const pnlPct = ((price - bot.entry) / bot.entry) * 100;
      if (m3 < 0) { closeLong(symId, price, 'momentum'); return; }
      if (pnlPct <= -p.stop) { closeLong(symId, price, 'stop'); return; }
      setSignal('Long ' + SYM[symId].label + ' @ ' + fmtPrice(bot.entry) +
        ' · ' + (pnlPct >= 0 ? '+' : '') + pnlPct.toFixed(3) + '% · 3s ' +
        (m3 * 100).toFixed(3) + '%', 'buy');
      renderOpen();
      return;
    }

    const good = m3 > 0 && mt > 0;
    if (good) {
      if (!bot.sigSince) bot.sigSince = Date.now();
      const held = (Date.now() - bot.sigSince) / 1000;
      setBotState('armed');
      setSignal('Buy signal held ' + held.toFixed(1) + 's / ' + p.confirm + 's · 3s ' +
        (m3 * 100).toFixed(3) + '% · trend ' + (mt * 100).toFixed(3) + '%', 'buy');
      if (held >= p.confirm) openLong(symId, price);
    } else {
      bot.sigSince = 0;
      setBotState('idle');
      setSignal('Flat · 3s ' + (m3 * 100).toFixed(3) + '% · trend ' + (mt * 100).toFixed(3) + '%');
    }
  }

  /* --------------------------------------------------------------- tick */
  function onTick() {
    const symId = S.symbol;
    const arr = H[symId] || [];
    if (!arr.length) return;
    const last = arr[arr.length - 1];
    const first = arr[0];
    const chg = first && first.p ? ((last.p - first.p) / first.p) * 100 : 0;

    const qSym = $('#qSym');
    const qPrice = $('#qPrice');
    const qChg = $('#qChg');
    const qMeta = $('#qMeta');
    if (qSym) qSym.textContent = SYM[symId].label;
    if (qPrice) qPrice.textContent = fmtPrice(last.p);
    if (qChg) {
      qChg.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(3) + '%';
      qChg.className = 'lt-chg ' + (chg >= 0 ? 'up' : 'down');
    }
    if (qMeta) qMeta.textContent = arr.length + ' ticks · updated ' + hhmmss(last.t);

    const ngn = H.USDNGN && H.USDNGN.length ? H.USDNGN[H.USDNGN.length - 1].p : 0;
    const ngnEl = $('#ngnRate');
    if (ngnEl) ngnEl.textContent = ngn ? fmtNGN(ngn) : '—';

    drawChart(symId);
    robotTick(symId);
    renderOpen();
  }

  /* ------------------------------------------------------------- render */
  function renderBalances() {
    const b = $('#balMain');
    const pr = $('#balProfit');
    if (b) b.textContent = fmtUSD(S.balance);
    if (pr) {
      pr.textContent = fmtUSD(S.profit);
      pr.className = 'lt-bal-v ' + (S.profit < 0 ? 'down' : 'up');
    }
    renderOpen();
  }

  function renderOpen() {
    const el = $('#balOpen');
    const pnlEl = $('#openPnl');
    if (!el) return;
    if (bot.state === 'long' && bot.entry) {
      const arr = H[bot.sym] || [];
      const price = arr.length ? arr[arr.length - 1].p : bot.entry;
      const pnl = bot.size * ((price - bot.entry) / bot.entry);
      el.textContent = SYM[bot.sym].label + ' · ' + fmtUSD(bot.size);
      if (pnlEl) {
        pnlEl.textContent = fmtUSD(pnl, true);
        pnlEl.style.color = pnl >= 0 ? 'var(--up)' : 'var(--down)';
      }
    } else {
      el.textContent = 'None';
      if (pnlEl) { pnlEl.textContent = '—'; pnlEl.style.color = ''; }
    }
  }

  function renderClosed() {
    const host = $('#closedBody');
    const count = $('#closedCount');
    if (count) count.textContent = String(S.trades.length);
    if (!host) return;
    if (!S.trades.length) {
      host.innerHTML = '<div class="lt-empty"><i class="fa-solid fa-chart-line"></i>No closed trades yet. Start the robot to begin.</div>';
      return;
    }
    let html = '<table class="lt-tbl"><thead><tr>' +
      '<th>Time</th><th>Symbol</th><th>Side</th><th class="num">Entry</th>' +
      '<th class="num">Exit</th><th class="num">P&amp;L</th></tr></thead><tbody>';
    S.trades.slice(0, 40).forEach((t) => {
      const cls = t.pnl >= 0 ? 'up' : 'down';
      html += '<tr>' +
        '<td>' + hhmmss(t.ts) + '</td>' +
        '<td>' + esc(t.sym) + '</td>' +
        '<td>' + esc(t.side) + '</td>' +
        '<td class="num">' + fmtPrice(t.entry) + '</td>' +
        '<td class="num">' + fmtPrice(t.exit) + '</td>' +
        '<td class="num ' + cls + '">' + fmtUSD(t.pnl, true) + '</td>' +
        '</tr>';
    });
    html += '</tbody></table>';
    host.innerHTML = html;
  }

  function renderActivity() {
    const host = $('#activityBody');
    if (!host) return;
    if (!S.activity.length) {
      host.innerHTML = '<div class="lt-empty"><i class="fa-solid fa-clock-rotate-left"></i>Nothing yet.</div>';
      return;
    }
    host.innerHTML = S.activity.slice(0, 14).map((a) =>
      '<div class="lt-act">' +
        '<i class="fa-solid ' + esc(a.icon) + '"></i>' +
        '<div class="t">' + esc(a.text) + '<small>' + esc(a.sub) + ' · ' + hhmmss(a.ts) + '</small></div>' +
        '<div class="v ' + esc(a.dir) + '">' + esc(a.value) + '</div>' +
      '</div>'
    ).join('');
  }

  function renderSymbolBar() {
    const bar = $('#symbolBar');
    if (!bar) return;
    bar.innerHTML = SYMBOLS.map((s) =>
      '<button data-sym="' + s.id + '" class="' + (s.id === S.symbol ? 'on' : '') + '">' +
      s.label + '</button>'
    ).join('');
    $$('#symbolBar button').forEach((b) => {
      b.addEventListener('click', () => {
        S.symbol = b.dataset.sym;
        save();
        renderSymbolBar();
        onTick();
      });
    });
  }

  function renderAccount() {
    const el = $('#myAcct');
    if (!el) return;
    const a = ensureAccount();
    el.textContent = a.slice(0, 3) + ' ' + a.slice(3, 6) + ' ' + a.slice(6);
  }

  function renderBanks() {
    const sel = $('#wdBank');
    if (!sel) return;
    sel.innerHTML = '<option value="">Select bank</option>' + BANKS.map((b) =>
      '<option value="' + b[0] + '">' + esc(b[1]) + '</option>'
    ).join('');
  }

  function renderParams() {
    const p = S.params;
    if ($('#pConfirm')) $('#pConfirm').value = p.confirm;
    if ($('#pTrend')) $('#pTrend').value = p.trend;
    if ($('#pSize')) $('#pSize').value = p.size;
    if ($('#pStop')) $('#pStop').value = p.stop;
  }

  /* --------------------------------------------------------- money moves */
  function ngnRate() {
    return H.USDNGN && H.USDNGN.length ? H.USDNGN[H.USDNGN.length - 1].p : 0;
  }

  function doWithdraw() {
    const amt = parseFloat($('#wdAmount').value);
    const acct = ($('#wdAccount').value || '').trim();
    const bankCode = $('#wdBank').value;
    const name = ($('#wdName').value || '').trim();

    if (!isFinite(amt) || amt <= 0) return toast('Enter a withdrawal amount greater than zero.', 'bad');
    if (amt > S.profit) return toast('You can only withdraw realised profit — available ' + fmtUSD(Math.max(0, S.profit)) + '.', 'bad');
    if (!/^\d{10}$/.test(acct)) return toast('Account number must be exactly 10 digits.', 'bad');
    if (!bankCode) return toast('Select a destination bank.', 'bad');
    if (name.length < 3) return toast('Enter the account name (min 3 characters).', 'bad');

    const rate = ngnRate();
    const ngn = rate ? amt * rate : 0;
    const bankName = (BANKS.filter((b) => b[0] === bankCode)[0] || [, bankCode])[1];

    S.profit -= amt;
    S.withdrawals.unshift({
      id: 'WD' + Date.now().toString(36).toUpperCase(),
      ts: nowISO(), usd: amt, ngn: ngn, rate: rate,
      account: acct, bank: bankCode, bankName: bankName, name: name,
      status: 'queued — no rail connected'
    });
    save();

    log('fa-building-columns', 'Withdrawal requested · ' + bankName,
      acct + ' · ' + name + ' · ' + (ngn ? fmtNGN(ngn) : 'rate pending'),
      fmtUSD(-amt), 'down');

    renderBalances();
    $('#wdAmount').value = '';
    $('#wdAccount').value = '';
    $('#wdName').value = '';
    $('#wdNgn').textContent = '—';

    toast('Withdrawal ' + fmtUSD(amt) + (ngn ? ' (' + fmtNGN(ngn) + ')' : '') +
      ' queued to ' + name + ' · ' + bankName + '. No bank rail is connected, so nothing has left the platform yet.', 'ok');
  }

  function doTransfer() {
    const amt = parseFloat($('#trAmount').value);
    const acct = ($('#trAccount').value || '').trim();
    const note = ($('#trNote').value || '').trim();

    if (!/^\d{10}$/.test(acct)) return toast('Destination account must be exactly 10 digits.', 'bad');
    if (acct === S.account) return toast('You cannot transfer to your own account.', 'bad');
    if (!isFinite(amt) || amt <= 0) return toast('Enter an amount greater than zero.', 'bad');
    if (amt > S.balance) return toast('Insufficient trading balance — available ' + fmtUSD(S.balance) + '.', 'bad');

    S.balance -= amt;
    S.peers[acct] = (S.peers[acct] || 0) + amt;
    S.transfers.unshift({ id: 'TR' + Date.now().toString(36).toUpperCase(), ts: nowISO(), to: acct, usd: amt, note: note });
    save();

    log('fa-paper-plane', 'Sent to ' + acct,
      note || 'internal transfer', fmtUSD(-amt), 'down');

    renderBalances();
    $('#trAmount').value = '';
    $('#trAccount').value = '';
    $('#trNote').value = '';
    toast('Sent ' + fmtUSD(amt) + ' to ' + acct + '.', 'ok');
  }

  /* --------------------------------------------------------------- wiring */
  function wire() {
    const start = $('#botStart');
    const stop = $('#botStop');
    if (start) start.addEventListener('click', () => {
      bot.on = true;
      bot.sigSince = 0;
      setBotState('idle');
      start.disabled = true;
      if (stop) stop.disabled = false;
      setSignal('Robot running — watching ' + SYM[S.symbol].label + ' for a 3-second momentum signal.');
      log('fa-robot', 'Robot started', 'watching ' + SYM[S.symbol].label, '—', '');
      toast('Robot started. It will enter long when 3s and 15s momentum agree for 3 seconds.', 'ok');
    });
    if (stop) stop.addEventListener('click', () => {
      bot.on = false;
      if (bot.state === 'long' && bot.entry) {
        const arr = H[bot.sym] || [];
        const price = arr.length ? arr[arr.length - 1].p : bot.entry;
        closeLong(bot.sym, price, 'manual');
      }
      setBotState('idle');
      start.disabled = false;
      stop.disabled = true;
      setSignal('Robot stopped.');
      log('fa-stop', 'Robot stopped', '', '—', '');
      toast('Robot stopped.', 'ok');
    });

    ['pConfirm', 'pTrend', 'pSize', 'pStop'].forEach((id) => {
      const el = $('#' + id);
      if (!el) return;
      el.addEventListener('change', () => {
        const v = parseFloat(el.value);
        if (!isFinite(v)) return;
        const key = id.replace('p', '').toLowerCase();
        const map = { confirm: 'confirm', trend: 'trend', size: 'size', stop: 'stop' };
        S.params[map[key]] = v;
        save();
      });
    });

    const wd = $('#wdSubmit');
    if (wd) wd.addEventListener('click', doWithdraw);
    const tr = $('#trSubmit');
    if (tr) tr.addEventListener('click', doTransfer);

    const wdAmount = $('#wdAmount');
    if (wdAmount) wdAmount.addEventListener('input', () => {
      const a = parseFloat(wdAmount.value);
      const r = ngnRate();
      const hint = $('#wdNgn');
      if (!hint) return;
      hint.textContent = isFinite(a) && a > 0 && r ? '≈ ' + fmtNGN(a * r) + ' at ' + fmtNGN(r) + '/$' : '—';
    });

    ['wdAccount', 'trAccount'].forEach((id) => {
      const el = $('#' + id);
      if (!el) return;
      el.addEventListener('input', () => { el.value = el.value.replace(/\D/g, '').slice(0, 10); });
    });

    window.addEventListener('resize', () => drawChart(S.symbol));
  }

  /* ----------------------------------------------------------------- boot */
  function boot() {
    load();
    ensureAccount();
    renderBanks();
    renderParams();
    renderSymbolBar();
    renderAccount();
    renderBalances();
    renderClosed();
    renderActivity();
    wire();
    drawChart(S.symbol);
    startFeed();

    // keep the clock honest even if a poll fails silently
    setInterval(() => {
      if (lastTickAt && Date.now() - lastTickAt > TICK_MS * 8) {
        const dot = $('#feedDot');
        if (dot && dot.className.indexOf('bad') === -1) {
          dot.className = 'dot warn';
          const t = $('#feedText');
          if (t) t.textContent = 'Feed stale · last tick ' + hhmmss(lastTickAt);
        }
      }
    }, 5000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* expose for verification */
  window.GPB_LIVE = {
    get state() { return S; },
    get history() { return H; },
    get robot() { return bot; },
    momentum: momentum,
    reset: function () { localStorage.removeItem(LS_KEY); S = defaults(); location.reload(); }
  };
})();
