/* Global Pilgrim — Global Rails engine
   ---------------------------------------------------------------------------
   Eight rails. Each has a receive reference issued by this platform and a send
   form. Requests are written to a local ledger with a running balance. No
   provider is contracted, so nothing is transmitted — every request carries an
   explicit `status: queued` and a reason.
   ------------------------------------------------------------------------ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LS = 'gpb_rails_v1';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function usd(v) {
    var n = Number(v) || 0;
    return (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function stamp(t) {
    return new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  }

  var toastTimer = null;
  function toast(msg, kind) {
    var el = $('#grToast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'pay-toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'pay-toast'; }, 4600);
  }

  /* --------------------------------------------------------------- rails */
  var RAILS = [
    {
      id: 'international', name: 'International payment', icon: 'fa-earth-americas',
      sub: 'Cross-border wire · SWIFT MT103',
      refKind: 'platform', refLabel: 'Receive reference',
      needs: 'CBN licence + correspondent bank + SWIFT membership',
      destHint: 'IBAN / SWIFT code + beneficiary account'
    },
    {
      id: 'atm-deposit', name: 'ATM deposit', icon: 'fa-money-bill-transfer',
      sub: 'Cash in at a partner ATM',
      refKind: 'platform', refLabel: 'Deposit reference',
      needs: 'ATM acquirer agreement + card scheme certification',
      destHint: 'ATM terminal ID'
    },
    {
      id: 'atm-withdraw', name: 'ATM withdrawal', icon: 'fa-credit-card',
      sub: 'Cash out at a partner ATM',
      refKind: 'platform', refLabel: 'Card reference',
      needs: 'Card issuing licence + scheme certification',
      destHint: 'ATM terminal ID'
    },
    {
      id: 'paypal', name: 'PayPal', icon: 'fa-paypal', brand: true,
      sub: 'PayPal balance send / receive',
      refKind: 'none', refLabel: 'PayPal receiving',
      needs: 'PayPal partner agreement — not available to Nigeria-based merchants directly',
      destHint: 'PayPal email of the recipient'
    },
    {
      id: 'western-union', name: 'Western Union', icon: 'fa-globe',
      sub: 'Cash pickup and account credit',
      refKind: 'platform', refLabel: 'MTCN reference',
      needs: 'Western Union agent agreement',
      destHint: 'Receiver name, country and mobile'
    },
    {
      id: 'bank-bank', name: 'Bank to bank', icon: 'fa-building-columns',
      sub: 'NIP transfer to any Nigerian bank',
      refKind: 'account', refLabel: 'Receiving account',
      needs: 'NIBSS NIP membership or a licensed aggregator',
      destHint: '10-digit NUBAN'
    },
    {
      id: 'bank-wallet', name: 'Bank to wallet', icon: 'fa-wallet',
      sub: 'Fund a wallet from a bank account',
      refKind: 'account', refLabel: 'Wallet account',
      needs: 'BaaS partner (Providus / Wema / Sterling) or MMO licence',
      destHint: '10-digit wallet account'
    },
    {
      id: 'crypto-crypto', name: 'Crypto to crypto', icon: 'fa-coins',
      sub: 'On-chain transfer between wallets',
      refKind: 'none', refLabel: 'Custody wallet',
      needs: 'Custody provider or self-hosted node + key management (HSM)',
      destHint: 'Destination wallet address'
    }
  ];

  var BY_ID = {};
  RAILS.forEach(function (r) { BY_ID[r.id] = r; });

  /* --------------------------------------------------------------- state */
  function defaults() {
    return { account: null, balance: 0, requests: [] };
  }
  var S = defaults();

  function load() {
    // The platform account and balance live in the terminal store, so the
    // terminal, the rails and the transfer form all operate on one balance.
    try {
      var live = JSON.parse(localStorage.getItem('gpb_live_v1') || 'null');
      if (live && typeof live === 'object') {
        S.account = live.account || null;
        S.balance = Number(live.balance) || 0;
      }
    } catch (e) { /* ignore */ }
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && Array.isArray(p.requests)) S.requests = p.requests;
      }
    } catch (e) { /* ignore */ }
  }

  function save() {
    try {
      var live = JSON.parse(localStorage.getItem('gpb_live_v1') || '{}') || {};
      live.account = S.account;
      live.balance = S.balance;
      localStorage.setItem('gpb_live_v1', JSON.stringify(live));
    } catch (e) { /* quota */ }
    try {
      localStorage.setItem(LS, JSON.stringify({ account: S.account, balance: S.balance, requests: S.requests }));
    } catch (e) { /* quota */ }
  }
  function ensureAccount() {
    if (!S.account || !/^\d{10}$/.test(S.account)) {
      var n = '90';
      for (var i = 0; i < 8; i++) n += Math.floor(Math.random() * 10);
      S.account = n;
      save();
    }
    return S.account;
  }

  function receiveRef(rail) {
    var a = ensureAccount();
    if (rail.refKind === 'account') return a;
    if (rail.refKind === 'platform') return 'GPB-' + rail.id.replace(/[^a-z]/g, '').slice(0, 5).toUpperCase() + '-' + a;
    return null;
  }

  /* -------------------------------------------------------------- render */
  function renderWallet() {
    var a = ensureAccount();
    $('#grAccount').textContent = a.slice(0, 3) + ' ' + a.slice(3, 6) + ' ' + a.slice(6);
    $('#grBalance').textContent = usd(S.balance);
    $('#grConnected').textContent = '0 / ' + RAILS.length;
  }

  function renderGrid() {
    var host = $('#grGrid');
    host.innerHTML = RAILS.map(function (r) {
      var ref = receiveRef(r);
      var refBlock = ref
        ? '<div class="gr-ref"><span>' + esc(r.refLabel) + '</span><code>' + esc(ref) + '</code></div>'
        : '<div class="gr-ref gr-ref--none"><span>' + esc(r.refLabel) + '</span><code>Not provisioned</code></div>';

      return '<article class="gr-card" data-rail="' + r.id + '">' +
        '<div class="gr-card-top">' +
          '<span class="gr-ico"><i class="fa-' + (r.brand ? 'brands' : 'solid') + ' ' + r.icon + '"></i></span>' +
          '<span class="badge gr-badge">Not connected</span>' +
        '</div>' +
        '<h3>' + esc(r.name) + '</h3>' +
        '<p class="gr-sub">' + esc(r.sub) + '</p>' +
        refBlock +
        '<p class="gr-needs"><i class="fa-solid fa-key"></i> ' + esc(r.needs) + '</p>' +
        '<div class="gr-actions">' +
          '<button class="btn btn-gold btn-sm" data-send="' + r.id + '"><i class="fa-solid fa-paper-plane"></i> Send</button>' +
          '<button class="btn btn-ghost btn-sm" data-copy="' + r.id + '"' + (ref ? '' : ' disabled') + '><i class="fa-regular fa-copy"></i> Copy ref</button>' +
        '</div>' +
      '</article>';
    }).join('');

    $$('[data-send]', host).forEach(function (b) {
      b.addEventListener('click', function () { openModal(b.getAttribute('data-send')); });
    });
    $$('[data-copy]', host).forEach(function (b) {
      b.addEventListener('click', function () {
        var ref = receiveRef(BY_ID[b.getAttribute('data-copy')]);
        if (!ref) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(ref).then(function () { toast('Reference copied.', 'ok'); },
            function () { toast('Copy blocked by the browser.', 'bad'); });
        } else {
          toast('Reference: ' + ref, 'ok');
        }
      });
    });
  }

  function renderRecent() {
    var host = $('#grRecent');
    $('#grCount').textContent = String(S.requests.length);
    if (!S.requests.length) {
      host.innerHTML = '<div class="lt-empty"><i class="fa-solid fa-inbox"></i>No requests yet.</div>';
      return;
    }
    host.innerHTML = S.requests.slice(0, 6).map(function (q) {
      var r = BY_ID[q.rail] || { name: q.rail, icon: 'fa-globe' };
      return '<div class="lt-act">' +
        '<i class="fa-solid ' + esc(r.icon) + '"></i>' +
        '<div class="t">' + esc(r.name) + '<small>' + esc(q.dest) + ' · ' + stamp(q.ts) + '</small></div>' +
        '<div class="v down">' + usd(-q.amount) + '</div>' +
      '</div>';
    }).join('');
  }

  function renderTable() {
    var host = $('#grTable');
    $('#grAllCount').textContent = String(S.requests.length);
    if (!S.requests.length) {
      host.innerHTML = '<div class="lt-empty"><i class="fa-solid fa-table-list"></i>Nothing queued.</div>';
      return;
    }
    var html = '<table class="lt-tbl"><thead><tr>' +
      '<th>Ref</th><th>Rail</th><th>Destination</th><th class="num">Amount</th>' +
      '<th>Status</th><th>Reason</th></tr></thead><tbody>';
    S.requests.slice(0, 60).forEach(function (q) {
      var r = BY_ID[q.rail] || { name: q.rail };
      html += '<tr>' +
        '<td class="mono">' + esc(q.id) + '</td>' +
        '<td>' + esc(r.name) + '</td>' +
        '<td>' + esc(q.dest) + '</td>' +
        '<td class="num">' + usd(q.amount) + '</td>' +
        '<td><span class="badge gr-badge">queued</span></td>' +
        '<td class="gr-why">' + esc(q.reason) + '</td>' +
      '</tr>';
    });
    html += '</tbody></table>';
    host.innerHTML = html;
  }

  function renderAll() {
    renderWallet();
    renderGrid();
    renderRecent();
    renderTable();
  }

  /* --------------------------------------------------------------- modal */
  var active = null;

  function openModal(id) {
    var r = BY_ID[id];
    if (!r) return;
    active = id;
    $('#grMIco').innerHTML = '<i class="fa-' + (r.brand ? 'brands' : 'solid') + ' ' + r.icon + '"></i>';
    $('#grMTitle').textContent = 'Send via ' + r.name;
    $('#grMSub').textContent = r.sub;
    $('#grDest').placeholder = r.destHint;
    $('#grMHint').textContent = 'This request is recorded in the ledger and queued. ' + r.needs + ' is required before anything is transmitted.';
    $('#grAmount').value = '';
    $('#grDest').value = '';
    $('#grNote').value = '';
    $('#grModal').classList.add('open');
    $('#grModal').setAttribute('aria-hidden', 'false');
    setTimeout(function () { $('#grAmount').focus(); }, 60);
  }

  function closeModal() {
    active = null;
    $('#grModal').classList.remove('open');
    $('#grModal').setAttribute('aria-hidden', 'true');
  }

  function submit() {
    if (!active) return;
    var r = BY_ID[active];
    var amt = parseFloat($('#grAmount').value);
    var dest = ($('#grDest').value || '').trim();
    var note = ($('#grNote').value || '').trim();

    if (!isFinite(amt) || amt <= 0) return toast('Enter an amount greater than zero.', 'bad');
    if (amt > S.balance) return toast('Insufficient balance — available ' + usd(S.balance) + '.', 'bad');
    if (dest.length < 3) return toast('Enter a destination.', 'bad');

    var q = {
      id: 'GR' + Date.now().toString(36).toUpperCase(),
      ts: Date.now(),
      rail: r.id,
      amount: amt,
      dest: dest,
      note: note,
      status: 'queued',
      reason: r.needs
    };

    S.balance -= amt;
    S.requests.unshift(q);
    if (S.requests.length > 200) S.requests.length = 200;
    save();

    renderAll();
    closeModal();
    toast(r.name + ': ' + usd(amt) + ' queued to ' + dest + '. Nothing was transmitted — ' + r.needs + '.', 'ok');
  }

  /* ---------------------------------------------------------------- boot */
  function boot() {
    load();
    ensureAccount();
    renderAll();

    $('#grClose').addEventListener('click', closeModal);
    $('#grModal').addEventListener('click', function (e) { if (e.target === $('#grModal')) closeModal(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    $('#grSubmit').addEventListener('click', submit);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.GPB_RAILS = { get state() { return S; }, rails: RAILS, reset: function () { localStorage.removeItem(LS); location.reload(); } };
})();
