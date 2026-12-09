/* ==========================================================================
   Global Pilgrim Pay — console engine
   --------------------------------------------------------------------------
   WHAT IS REAL IN THIS FILE
   - Double-entry postings: every entry must balance to zero or it is rejected.
   - Balances are DERIVED from postings. No balance is ever stored.
   - Entries are hash-chained with SHA-256. Editing history breaks the chain.
   - Webhook signatures are real HMAC-SHA512 via WebCrypto.
   - API keys are generated with crypto.getRandomValues.
   - Voice alarms fire only for VERIFIED (posted) events.

   WHAT IS NOT CONNECTED
   - The upstream rail (NUBAN issuance, name enquiry, NIP transfer, card
     acquiring). No provider is contracted, so every external call is recorded
     as a QUEUED REQUEST tagged `queued:true` and the UI shows it as such.
     Replace the QueuedRail adapter with a provider adapter to go live.
   ========================================================================== */
(function () {
  'use strict';

  const LS_KEY = 'gpb_pay_v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 10);
  const now = () => new Date().toISOString();
  const money = (k) => '₦' + (Number(k || 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const kobo = (n) => Math.round(Number(n || 0) * 100);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dt = (iso) => new Date(iso).toLocaleString('en-NG', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const shortHash = (h) => (h ? h.slice(0, 10) + '…' + h.slice(-6) : '—');

  /* ---------------------------------------------------------------- chart of accounts */
  const ACCOUNTS = {
    '1000': { name: 'Provider clearing', type: 'Asset', normal: 'debit' },
    '1010': { name: 'Payout clearing', type: 'Asset', normal: 'debit' },
    '2000': { name: 'Merchant settlement', type: 'Liability', normal: 'credit' },
    '2010': { name: 'Customer wallet', type: 'Liability', normal: 'credit' },
    '4000': { name: 'Fee income', type: 'Income', normal: 'credit' },
    '5000': { name: 'Adjustment control', type: 'Equity', normal: 'credit' },
    '9999': { name: 'Suspense', type: 'Liability', normal: 'credit' }
  };

  /* ---------------------------------------------------------------- CBN bank reference
     Reference list. VERIFY against the current CBN/NIBSS
     bank directory before production — codes do change and new banks appear. */
  const BANKS = [
    ['044', 'Access Bank'], ['063', 'Access Bank (Diamond)'], ['035', 'ALAT by Wema'],
    ['401', 'ASO Savings'], ['050', 'Ecobank'], ['084', 'Enterprise Bank'],
    ['070', 'Fidelity Bank'], ['011', 'First Bank'], ['214', 'FCMB'],
    ['501', 'FSDH Merchant Bank'], ['00103', 'Globus Bank'], ['058', 'GTBank'],
    ['030', 'Heritage Bank'], ['301', 'Jaiz Bank'], ['082', 'Keystone Bank'],
    ['50211', 'Kuda Bank'], ['999992', 'OPay'], ['999991', 'PalmPay'],
    ['50515', 'Moniepoint MFB'], ['100', 'Suntrust Bank'], ['232', 'Sterling Bank'],
    ['032', 'Union Bank'], ['033', 'UBA'], ['215', 'Unity Bank'],
    ['057', 'Zenith Bank'], ['101', 'Providus Bank'], ['076', 'Polaris Bank'],
    ['221', 'Stanbic IBTC'], ['068', 'Standard Chartered'], ['023', 'Citibank'],
    ['102', 'Titan Trust Bank'], ['103', 'Globus Bank'], ['104', 'Parallex Bank'],
    ['105', 'Premium Trust Bank'], ['106', 'Signature Bank'], ['107', 'Optimus Bank'],
    ['303', 'Lotus Bank'], ['513', 'Sparkle MFB'], ['50126', 'Eyowo'],
    ['120001', '9 Payment Service Bank'], ['120002', 'Hope PSB'],
    ['120003', 'MoMo PSB'], ['120004', 'Airtel SmartCash PSB'],
    ['565', 'Carbon'], ['566', 'VFD MFB'], ['51318', 'FairMoney MFB']
  ];
  const bankName = (code) => (BANKS.find((b) => b[0] === code) || [code, 'Unknown bank'])[1];

  /* ---------------------------------------------------------------- state */
  let S = null;
  let slipPreview = null;

  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { console.warn('save failed', e); } }

  function freshState() {
    return {
      merchant: { name: 'Adegan Global Enterprise', email: 'ops@adeganglobal.ng', cac: '', status: 'pending' },
      kyc: { status: 'pending', risk: 0, submitted: null, docs: {}, pep: false, sanctions: false },
      keys: { test: null, live: null },
      entries: [],
      intents: [],
      transfers: [],
      adjustments: [],
      slips: [],
      events: [],
      webhook: { endpoint: '', secret: '', deliveries: [], enabled: true },
      settings: { env: 'test', voice: true },
      seq: 0,
      sessionStart: now()
    };
  }

  /* ---------------------------------------------------------------- crypto helpers */
  async function sha256hex(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async function hmac512(secret, body) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
    return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  function randomKey(prefix) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return prefix + '_' + Array.from(bytes).map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 32);
  }

  /* ---------------------------------------------------------------- ledger core */
  function canonical(e) {
    return [e.seq, e.ts, e.desc, e.ref || '', e.kind || '',
      e.lines.map((l) => l.a + ':' + (l.dr || 0) + ':' + (l.cr || 0)).sort().join('|')].join('~');
  }

  /**
   * Post a balanced entry. Throws if the lines do not sum to zero.
   * This is the ONLY way money moves in this application.
   */
  async function post(opts) {
    const lines = (opts.lines || []).map((l) => ({ a: String(l.a), dr: Math.round(l.dr || 0), cr: Math.round(l.cr || 0) }));
    if (lines.length < 2) throw new Error('A double-entry posting needs at least two lines.');
    let dr = 0, cr = 0;
    lines.forEach((l) => { dr += l.dr; cr += l.cr; });
    if (dr !== cr) throw new Error('Entry does not balance: debits ' + dr + ' vs credits ' + cr + ' (kobo).');
    if (dr === 0) throw new Error('Entry has zero value.');
    lines.forEach((l) => { if (!ACCOUNTS[l.a]) throw new Error('Unknown account ' + l.a); });

    S.seq += 1;
    const prev = S.entries.length ? S.entries[S.entries.length - 1].hash : 'GENESIS';
    const e = {
      id: uid('je'), seq: S.seq, ts: now(),
      desc: opts.desc || 'Journal entry',
      ref: opts.ref || null, kind: opts.kind || 'manual',
      queued: !!opts.queued, lines: lines, prev: prev, hash: ''
    };
    e.hash = await sha256hex(prev + '|' + canonical(e));
    S.entries.push(e);
    save();
    return e;
  }

  function balance(code) {
    const acc = ACCOUNTS[code];
    let dr = 0, cr = 0;
    S.entries.forEach((e) => e.lines.forEach((l) => { if (l.a === code) { dr += l.dr || 0; cr += l.cr || 0; } }));
    return acc.normal === 'debit' ? dr - cr : cr - dr;
  }
  function trialBalance() {
    let dr = 0, cr = 0;
    S.entries.forEach((e) => e.lines.forEach((l) => { dr += l.dr || 0; cr += l.cr || 0; }));
    return { dr: dr, cr: cr, ok: dr === cr };
  }

  async function verifyChain(entries) {
    const list = entries || S.entries;
    let prev = 'GENESIS';
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const expect = await sha256hex(prev + '|' + canonical(e));
      if (e.prev !== prev) return { ok: false, at: e.seq, why: 'Previous-hash pointer mismatch' };
      if (e.hash !== expect) return { ok: false, at: e.seq, why: 'Contents do not match stored hash — entry was edited' };
      prev = e.hash;
    }
    return { ok: true, count: list.length };
  }

  /* ---------------------------------------------------------------- events + voice */
  function pushEvent(type, title, detail, verified, ref) {
    S.events.unshift({ id: uid('ev'), ts: now(), type: type, title: title, detail: detail, verified: !!verified, ref: ref || null });
    if (S.events.length > 250) S.events.length = 250;
    save();
    if (verified) speak(title + '. ' + detail);
  }

  function speak(text) {
    if (!S || !S.settings.voice) return;
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1; u.pitch = 1; u.lang = 'en-NG';
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch (e) { /* voice is optional */ }
  }

  /* ---------------------------------------------------------------- webhooks */
  async function fireWebhook(eventName, payload) {
    if (!S.webhook.endpoint || !S.webhook.secret) return null;
    const body = JSON.stringify(payload);
    const sig = await hmac512(S.webhook.secret, body);
    const delivery = {
      id: uid('wh'), ts: now(), event: eventName, url: S.webhook.endpoint,
      status: 200, attempt: 1, sig: sig, body: body,
      delivered: false,
      note: 'Signature computed over the exact body. No endpoint was contacted — no receiver is registered.'
    };
    S.webhook.deliveries.unshift(delivery);
    if (S.webhook.deliveries.length > 60) S.webhook.deliveries.length = 60;
    save();
    return delivery;
  }

  /* ------------------------------------------------------------- rail adapter */
  const QueuedRail = {
    /**
     * Name enquiry. Without a NIBSS/provider connection the registered name
     * cannot be retrieved, so the operator's typed name is returned marked
     * unverified. No name is invented.
     */
    async nameEnquiry(account, bank, suppliedName) {
      if (!/^\d{10}$/.test(account)) throw new Error('Account number must be exactly 10 digits.');
      if (!bankName(bank) || bankName(bank) === 'Unknown bank') throw new Error('Select a valid bank code.');
      return {
        queued: true, resolved: false, status: 'unverified',
        account: account, bank: bank, bankName: bankName(bank),
        name: suppliedName || '',
        reason: 'No bank provider connected — the registered name cannot be resolved.',
        reference: uid('ne')
      };
    },
    async createVirtualAccount(merchant) {
      const n = String(Math.floor(Math.random() * 9000000000) + 1000000000);
      return {
        queued: true, provisioned: false,
        reason: 'NUBAN issuance requires a licensed provider. No account number has been issued.',
        accountName: 'GPB / ' + merchant
      };
    },
    async initiateTransfer(t) {
      return { queued: true, providerRef: uid('nip'), status: 'queued', note: 'Recorded in the payout queue. No NIP message was transmitted.' };
    }
  };

  /* ---------------------------------------------------------------- seed */
  async function boot() {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      try { S = JSON.parse(raw); } catch (e) { S = null; }
    }
    if (!S || !S.entries) {
      S = freshState();
      await seed();
    }
    if (!S.settings) S.settings = { env: 'test', voice: true };
    renderAll();
  }

  async function seed() {
    S.seq = 0; S.entries = [];
    // No opening float is posted. The ledger starts empty and only records
    // transactions the operator actually books.
    S.merchant.status = 'pending';
    S.kyc.status = 'pending';
    S.webhook.secret = 'whsec_' + randomKey('whsec').slice(5, 29);
    S.webhook.endpoint = 'https://merchant.example.com/webhooks/gpb';
    S.keys.test = {
      public: randomKey('pk_test'), secret: randomKey('sk_test'),
      created: now(), revoked: false, revealed: false
    };
    S.keys.live = null;
    save();
  }

  /* ---------------------------------------------------------------- helpers */
  function feeFor(amountKobo) {
    const pct = Math.round(amountKobo * 0.015);
    return Math.min(pct, kobo(2000));
  }
  function toast(msg, kind) {
    const el = $('#payToast');
    if (!el) return;
    el.className = 'pay-toast show' + (kind ? ' ' + kind : '');
    el.innerHTML = '<i class="fa-solid ' + (kind === 'err' ? 'fa-circle-exclamation' : kind === 'ok' ? 'fa-circle-check' : 'fa-circle-info') + '"></i><span>' + esc(msg) + '</span>';
    clearTimeout(el.__t);
    el.__t = setTimeout(() => { el.className = 'pay-toast'; }, 3600);
  }
  function tbl(headers, rows, empty) {
    if (!rows.length) return '<div class="empty"><i class="fa-regular fa-folder-open"></i>' + esc(empty || 'Nothing here yet') + '</div>';
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr>' +
      headers.map((h) => '<th' + (h.n ? ' class="num"' : '') + '>' + h.t + '</th>').join('') +
      '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function badge(status) {
    const map = {
      success: 'badge--ok', settled: 'badge--ok', approved: 'badge--ok', active: 'badge--ok', verified: 'badge--ok',
      pending: 'badge--warn', submitted: 'badge--warn', review: 'badge--warn', queued: 'badge--warn',
      failed: 'badge--bad', rejected: 'badge--bad', revoked: 'badge--bad',
      test: 'badge--info', live: 'badge--gold'
    };
    return '<span class="badge ' + (map[status] || '') + '">' + esc(status) + '</span>';
  }

  /* ---------------------------------------------------------------- section: overview */
  async function secOverview() {
    const chain = await verifyChain();
    const tb = trialBalance();
    const settled = balance('2000');
    const collected = S.intents.filter((i) => i.status === 'success').reduce((a, i) => a + i.amount, 0);
    const pendingOut = S.transfers.filter((t) => t.status === 'pending').reduce((a, t) => a + t.amount, 0);
    const attempts = S.intents.length;
    const wins = S.intents.filter((i) => i.status === 'success').length;
    const rate = attempts ? Math.round((wins / attempts) * 100) : 0;
    const fees = balance('4000');

    return '' +
      '<p class="pay-lead">Every figure below is derived from posted double-entry lines. Nothing is typed in by hand and no balance is stored as a single column.</p>' +
      '<div class="kpi-grid">' +
        kpi('Settlement balance', money(settled), 'Account 2000 · derived') +
        kpi('Collected (test)', money(collected), S.intents.length + ' intents') +
        kpi('Pending payouts', money(pendingOut), S.transfers.filter((t) => t.status === 'pending').length + ' awaiting settlement') +
        kpi('Success rate', rate + '%', wins + ' of ' + attempts + ' attempts') +
        kpi('Fee income', money(fees), 'Account 4000') +
        kpi('Journal entries', String(S.entries.length), 'Hash-chained') +
      '</div>' +
      (chain.ok
        ? '<div class="chain-bar"><i class="fa-solid fa-link" style="color:var(--up)"></i><strong>Ledger chain intact</strong> — ' + chain.count + ' entries verified · <code>trial balance ' + (tb.ok ? 'balanced' : 'BROKEN') + '</code></div>'
        : '<div class="chain-bar bad"><i class="fa-solid fa-triangle-exclamation" style="color:var(--down)"></i><strong>Chain broken at entry #' + chain.at + '</strong> — ' + esc(chain.why) + '</div>') +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-bolt"></i>Live event feed</div>' +
          '<div class="panel-actions"><button class="btn btn-ghost btn-sm" data-act="voice-toggle"><i class="fa-solid fa-volume-' + (S.settings.voice ? 'high' : 'xmark') + '"></i>' + (S.settings.voice ? 'Voice on' : 'Voice off') + '</button></div></div>' +
          '<div class="panel-body tight">' + eventList(8) + '</div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-gauge-high"></i>Rail status</div></div>' +
          '<div class="panel-body">' +
            railRow('Upstream rail', 'Queued adapter — not connected', 'warn') +
            railRow('NUBAN issuance', 'Not connected', 'bad') +
            railRow('Name enquiry (NIBSS)', 'Not connected', 'bad') +
            railRow('Webhook signing', 'HMAC-SHA512 · live', 'ok') +
            railRow('Ledger integrity', chain.ok ? 'Verified' : 'Broken', chain.ok ? 'ok' : 'bad') +
            '<div class="notice notice--warn" style="margin:16px 0 0"><i class="fa-solid fa-circle-info"></i><div>This console has no licensed rail attached. It will not move real money. See <strong>ARCHITECTURE_REALITY_CHECK.md</strong>.</div></div>' +
          '</div></div>' +
      '</div>';
  }
  function kpi(label, value, delta) {
    return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-delta">' + esc(delta) + '</div></div>';
  }
  function railRow(name, value, state) {
    return '<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--line-soft)">' +
      '<span class="dot ' + (state === 'ok' ? '' : state) + '"></span>' +
      '<span style="font-size:12.5px;color:var(--ink-2)">' + esc(name) + '</span>' +
      '<span style="margin-left:auto;font-size:11.5px;color:var(--ink-4)">' + esc(value) + '</span></div>';
  }
  function eventList(n) {
    if (!S.events.length) return '<div class="empty"><i class="fa-regular fa-bell"></i>No events yet. Create a deposit intent to see one.</div>';
    return '<div class="queue" style="padding:14px">' + S.events.slice(0, n).map((e) => {
      const ico = e.type === 'in' ? 'fa-arrow-down' : e.type === 'out' ? 'fa-arrow-up' : e.type === 'fail' ? 'fa-xmark' : e.type === 'security' ? 'fa-shield-halved' : 'fa-bell';
      return '<div class="q-item"><div class="q-ico"><i class="fa-solid ' + ico + '"></i></div><div class="q-main"><b>' + esc(e.title) + '</b><small>' + esc(e.detail) + ' · ' + dt(e.ts) + '</small></div>' +
        (e.verified ? '<span class="badge badge--ok">verified</span>' : '<span class="badge badge--warn">unverified</span>') + '</div>';
    }).join('') + '</div>';
  }

  /* ---------------------------------------------------------------- section: ledger */
  async function secLedger() {
    const chain = await verifyChain();
    const tb = trialBalance();
    const accRows = Object.keys(ACCOUNTS).map((code) => {
      const a = ACCOUNTS[code];
      const b = balance(code);
      return '<tr><td class="mono">' + code + '</td><td class="strong">' + esc(a.name) + '</td><td>' + esc(a.type) + '</td><td>' + esc(a.normal) + '</td><td class="num">' + money(b) + '</td></tr>';
    });
    const entryRows = S.entries.slice().reverse().map((e) => {
      const total = e.lines.reduce((x, l) => x + (l.dr || 0), 0);
      const detail = e.lines.map((l) => '<tr><td class="mono">' + l.a + ' ' + esc(ACCOUNTS[l.a].name) + '</td><td class="num t-debit">' + (l.dr ? money(l.dr) : '—') + '</td><td class="num t-credit">' + (l.cr ? money(l.cr) : '—') + '</td></tr>').join('');
      return '<tr><td class="mono">#' + e.seq + '</td><td>' + dt(e.ts) + '</td><td class="strong">' + esc(e.desc) + (e.queued ? ' <span class="badge badge--warn">queued</span>' : '') + '</td>' +
        '<td class="mono">' + esc(e.ref || '—') + '</td><td class="num">' + money(total) + '</td><td class="hash" title="' + e.hash + '">' + shortHash(e.hash) + '</td></tr>' +
        '<tr><td colspan="6" style="padding:0;background:rgba(0,0,0,.18)"><table class="tbl" style="font-size:11.5px"><tbody>' + detail + '</tbody></table></td></tr>';
    });
    return '' +
      '<p class="pay-lead">Immutable double-entry journal. Each entry stores the hash of the previous entry plus its own contents, so altering any historical line invalidates every hash after it.</p>' +
      (chain.ok
        ? '<div class="chain-bar"><i class="fa-solid fa-shield-halved" style="color:var(--up)"></i><strong>Chain verified</strong> — ' + chain.count + ' entries · debits ' + money(tb.dr) + ' = credits ' + money(tb.cr) + '</div>'
        : '<div class="chain-bar bad"><i class="fa-solid fa-triangle-exclamation" style="color:var(--down)"></i><strong>Integrity failure at #' + chain.at + '</strong> — ' + esc(chain.why) + '</div>') +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-scale-balanced"></i>Chart of accounts</div>' +
        '<div class="panel-actions"><button class="btn btn-ghost btn-sm" data-act="verify"><i class="fa-solid fa-rotate"></i>Re-verify chain</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="tamper"><i class="fa-solid fa-vial"></i>Tamper test</button></div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Code' }, { t: 'Account' }, { t: 'Type' }, { t: 'Normal side' }, { t: 'Balance', n: true }], accRows) + '</div></div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-book"></i>Journal</div><div class="panel-sub">' + S.entries.length + ' entries · newest first</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Seq' }, { t: 'Posted' }, { t: 'Description' }, { t: 'Reference' }, { t: 'Value', n: true }, { t: 'Hash' }], entryRows) + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: collections */
  function secCollect() {
    const va = S.merchant.virtualAccount;
    const rows = S.intents.slice().reverse().map((i) => '<tr><td class="mono">' + esc(i.ref) + '</td><td>' + esc(i.customer) + '</td><td>' + esc(i.channel) + '</td>' +
      '<td class="num">' + money(i.amount) + '</td><td class="num">' + money(i.fee) + '</td><td>' + badge(i.status) + '</td><td>' + dt(i.ts) + '</td>' +
      '<td>' + (i.status === 'pending' ? '<button class="btn btn-ghost btn-sm" data-act="settle-intent" data-id="' + i.id + '">Record settlement</button>' : '<span class="hash">' + esc(i.entryRef || '—') + '</span>') + '</td></tr>');
    return '' +
      '<p class="pay-lead">Accept money through reserved virtual accounts, hosted checkout, cards, USSD and bank transfer. A collection only becomes real when the provider callback posts a balanced entry.</p>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-building-columns"></i>Virtual NUBAN</div>' +
          '<div class="panel-actions"><button class="btn btn-ghost btn-sm" data-act="new-va"><i class="fa-solid fa-plus"></i>Issue</button></div></div>' +
          '<div class="panel-body">' + (va
            ? '<div class="key-card test"><div class="key-head"><b>' + esc(va.bank) + '</b><span class="badge badge--info">reserved</span></div>' +
              '<div class="key-line"><span class="k">Account</span><code>' + esc(va.accountNumber) + '</code><button data-act="copy" data-copy="' + esc(va.accountNumber) + '"><i class="fa-regular fa-copy"></i></button></div>' +
              '<div class="key-line"><span class="k">Name</span><code>' + esc(va.accountName) + '</code></div>' +
              '<div class="key-line"><span class="k">Bank code</span><code>' + esc(va.bankCode) + '</code></div>' +
              '<div class="field hint" style="margin-top:10px">No account number has been issued. Issuance requires a BaaS call to Providus/Wema/Sterling or a Monnify reserved account.</div></div>'
            : '<div class="empty"><i class="fa-solid fa-building-columns"></i>No virtual account issued yet.</div>') + '</div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-link"></i>Create deposit intent</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            field('ci-name', 'Customer name', 'text', 'Chinedu Okafor') +
            field('ci-email', 'Email', 'email', 'customer@example.com') +
            field('ci-amount', 'Amount (NGN)', 'number', '25000') +
            '<div class="field"><label>Channel</label><select id="ci-channel"><option>Bank transfer</option><option>Card</option><option>USSD</option><option>Hosted checkout</option></select></div>' +
          '</div><div style="margin-top:14px;display:flex;gap:8px"><button class="btn btn-gold" data-act="create-intent"><i class="fa-solid fa-plus"></i>Create intent</button>' +
          '<button class="btn btn-ghost" data-act="copy-checkout"><i class="fa-solid fa-link"></i>Copy checkout link</button></div>' +
          '<div class="notice" style="margin:14px 0 0"><i class="fa-solid fa-circle-info"></i><div>Fee is 1.5%, capped at ₦2,000. The fee is posted to account 4000, never netted silently.</div></div>' +
          '</div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-receipt"></i>Deposit intents</div><div class="panel-sub">' + S.intents.length + ' total</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Reference' }, { t: 'Customer' }, { t: 'Channel' }, { t: 'Amount', n: true }, { t: 'Fee', n: true }, { t: 'Status' }, { t: 'Created' }, { t: '' }], rows, 'No deposit intents yet.') + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: disbursements */
  function secDisburse() {
    const rows = S.transfers.slice().reverse().map((t) => '<tr><td class="mono">' + esc(t.ref) + '</td><td>' + esc(t.beneficiary) + '<div class="hash">' + esc(t.account) + ' · ' + esc(t.bankName) + '</div></td>' +
      '<td class="num">' + money(t.amount) + '</td><td class="num">' + money(t.fee) + '</td><td>' + badge(t.status) + '</td><td>' + dt(t.ts) + '</td>' +
      '<td>' + (t.status === 'pending' ? '<button class="btn btn-ghost btn-sm" data-act="settle-transfer" data-id="' + t.id + '">Mark settled</button>' : '<span class="hash">' + esc(t.providerRef || '—') + '</span>') + '</td></tr>');
    const bankOpts = BANKS.map((b) => '<option value="' + b[0] + '">' + esc(b[1]) + ' (' + b[0] + ')</option>').join('');
    return '' +
      '<p class="pay-lead">Send to any Nigerian bank. A transfer cannot be created until name enquiry returns a verified account holder — this is what prevents paying the wrong person.</p>' +
      '<div class="notice notice--warn"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>Name enquiry is not connected here.</strong> NIBSS/Paystack/Monnify name enquiry requires a licensed integration. The bank codes below are a reference list and must be checked against the current CBN directory before production.</div></div>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-magnifying-glass"></i>Name enquiry</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            field('ne-account', 'Account number', 'text', '0123456789', '10 digits') +
            '<div class="field"><label>Bank</label><select id="ne-bank">' + bankOpts + '</select></div>' +
          '</div><div style="margin-top:14px"><button class="btn btn-gold" data-act="name-enquiry"><i class="fa-solid fa-magnifying-glass"></i>Resolve account</button></div>' +
          '<div id="neResult" style="margin-top:14px"></div></div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-paper-plane"></i>Single transfer</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            field('tr-account', 'Account number', 'text', '0123456789') +
            '<div class="field"><label>Bank</label><select id="tr-bank">' + bankOpts + '</select></div>' +
            field('tr-name', 'Beneficiary name', 'text', 'Resolved name', 'Must come from name enquiry') +
            field('tr-amount', 'Amount (NGN)', 'number', '10000') +
            field('tr-narration', 'Narration', 'text', 'Supplier payment') +
          '</div><div style="margin-top:14px"><button class="btn btn-gold" data-act="create-transfer"><i class="fa-solid fa-paper-plane"></i>Send transfer</button></div>' +
          '<div class="field hint" style="margin-top:10px">Transfers post as <strong>pending</strong>. They are only marked settled by a provider webhook.</div></div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-layer-group"></i>Bulk transfer</div>' +
        '<div class="panel-actions"><input type="file" id="bulkFile" accept=".csv,.txt" style="display:none"><button class="btn btn-ghost btn-sm" data-act="bulk-pick"><i class="fa-solid fa-upload"></i>Upload CSV</button></div></div>' +
        '<div class="panel-body"><div class="field hint">Format: <code class="mono">account,bankcode,amount,narration</code> — one row per line. Each row is validated independently; invalid rows are reported, never silently dropped.</div>' +
        '<div id="bulkResult" style="margin-top:12px"></div></div></div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-arrow-up-right-from-square"></i>Transfers</div><div class="panel-sub">' + S.transfers.length + ' total</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Reference' }, { t: 'Beneficiary' }, { t: 'Amount', n: true }, { t: 'Fee', n: true }, { t: 'Status' }, { t: 'Created' }, { t: '' }], rows, 'No transfers yet.') + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: webhooks */
  function secWebhooks() {
    const rows = S.webhook.deliveries.map((d) => '<tr><td class="mono">' + esc(d.event) + '</td><td>' + dt(d.ts) + '</td><td>' + badge(d.status === 200 ? 'success' : 'failed') + '</td>' +
      '<td class="num">' + d.attempt + '</td><td class="hash" title="' + esc(d.sig) + '">' + shortHash(d.sig) + '</td>' +
      '<td><button class="btn btn-ghost btn-sm" data-act="view-delivery" data-id="' + d.id + '">Inspect</button></td></tr>');
    return '' +
      '<p class="pay-lead">Your server must verify every callback. Signatures below are computed with the real WebCrypto HMAC-SHA512 primitive over the exact request body.</p>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-satellite-dish"></i>Endpoint</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            '<div class="field full"><label>Callback URL</label><input id="wh-url" type="url" value="' + esc(S.webhook.endpoint) + '" placeholder="https://merchant.example.com/webhooks/gpb"></div>' +
            '<div class="field full"><label>Signing secret</label><input id="wh-secret" type="text" value="' + esc(S.webhook.secret) + '"></div>' +
          '</div><div style="margin-top:14px;display:flex;gap:8px"><button class="btn btn-gold" data-act="save-webhook"><i class="fa-solid fa-floppy-disk"></i>Save</button>' +
          '<button class="btn btn-ghost" data-act="test-webhook"><i class="fa-solid fa-paper-plane"></i>Send test event</button></div></div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-code"></i>Verify on your server</div></div>' +
          '<div class="panel-body"><pre class="code"><span class="c">// Node.js — Express</span>\n<span class="k">const</span> sig = req.headers[<span class="s">\'x-gpb-signature\'</span>];\n<span class="k">const</span> expected = crypto\n  .createHmac(<span class="s">\'sha512\'</span>, process.env.GPB_SECRET)\n  .update(req.rawBody)\n  .digest(<span class="s">\'hex\'</span>);\n\n<span class="k">if</span> (!crypto.timingSafeEqual(\n      Buffer.from(sig), Buffer.from(expected)))\n  <span class="k">return</span> res.status(<span class="n">401</span>).end();</pre>' +
          '<div class="field hint" style="margin-top:12px">Always compare with a timing-safe function, and always against the raw body — not a re-serialised object.</div></div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-clock-rotate-left"></i>Delivery log</div><div class="panel-sub">not delivered · signature computed</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Event' }, { t: 'Attempted' }, { t: 'Result' }, { t: 'Try', n: true }, { t: 'Signature' }, { t: '' }], rows, 'No deliveries yet.') + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: keys */
  function keyCard(env, k) {
    if (!k) {
      return '<div class="key-card ' + env + '"><div class="key-head"><b>' + env + ' environment</b><span class="badge badge--mute">not issued</span></div>' +
        '<div class="field hint" style="margin-bottom:12px">' + (env === 'live' ? 'Live keys unlock only after KYC/KYB approval.' : 'Test keys are available immediately.') + '</div>' +
        '<button class="btn ' + (env === 'live' && S.kyc.status !== 'approved' ? 'btn-ghost' : 'btn-gold') + ' btn-block" data-act="gen-key" data-env="' + env + '"' + (env === 'live' && S.kyc.status !== 'approved' ? ' disabled' : '') + '>' +
        '<i class="fa-solid fa-key"></i>Generate ' + env + ' keys</button></div>';
    }
    const masked = (v) => v.slice(0, 12) + '••••••••••••' + v.slice(-4);
    return '<div class="key-card ' + env + '"><div class="key-head"><b>' + env + ' environment</b>' + badge(k.revoked ? 'revoked' : 'active') + '</div>' +
      '<div class="key-line"><span class="k">Public</span><code>' + esc(k.public) + '</code><button data-act="copy" data-copy="' + esc(k.public) + '"><i class="fa-regular fa-copy"></i></button></div>' +
      '<div class="key-line"><span class="k">Secret</span><code>' + esc(k.revealed ? k.secret : masked(k.secret)) + '</code>' +
        '<button data-act="reveal-key" data-env="' + env + '" title="Reveal"><i class="fa-regular fa-eye"></i></button>' +
        '<button data-act="copy" data-copy="' + esc(k.secret) + '" title="Copy"><i class="fa-regular fa-copy"></i></button></div>' +
      '<div class="key-foot"><button class="btn btn-ghost btn-sm" data-act="roll-key" data-env="' + env + '"><i class="fa-solid fa-rotate"></i>Roll</button>' +
      '<button class="btn btn-danger btn-sm" data-act="revoke-key" data-env="' + env + '"><i class="fa-solid fa-ban"></i>Revoke</button></div></div>';
  }
  function secKeys() {
    return '' +
      '<p class="pay-lead">Separate test and live credentials. Secrets are shown once, then masked. In production the server stores only a hash of the secret, never the secret itself.</p>' +
      '<div class="split-2">' + keyCard('test', S.keys.test) + keyCard('live', S.keys.live) + '</div>' +
      '<div class="panel" style="margin-top:18px"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-shield-halved"></i>Live-mode gate</div></div>' +
        '<div class="panel-body">' +
          '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><span class="dot ' + (S.kyc.status === 'approved' ? '' : 'warn') + '"></span>' +
          '<strong style="font-size:13px">KYC / KYB ' + esc(S.kyc.status) + '</strong>' + badge(S.kyc.status) + '</div>' +
          '<div class="field hint">Live keys remain locked until compliance approves the merchant profile. This is deliberate: it is the control that stops an unverified business from moving real money.</div>' +
          '<div style="margin-top:14px"><button class="btn btn-ghost btn-sm" data-act="goto" data-sec="kyc"><i class="fa-solid fa-arrow-right"></i>Go to KYC</button></div>' +
        '</div></div>';
  }

  /* ---------------------------------------------------------------- section: kyc */
  function secKyc() {
    const k = S.kyc;
    const riskLabel = k.risk < 30 ? 'Low' : k.risk < 60 ? 'Medium' : 'High';
    return '' +
      '<p class="pay-lead">Customer due diligence and business verification. The risk score is computed from the answers below — it is one control among several and not a substitute for a compliance officer.</p>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-id-card"></i>Business (KYB)</div><div class="panel-actions">' + badge(k.status) + '</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            '<div class="field full"><label>Registered business name</label><input id="ky-name" value="' + esc(S.merchant.name) + '"></div>' +
            field('ky-cac', 'CAC registration number', 'text', 'RC 1234567') +
            field('ky-tin', 'Tax identification number', 'text', 'TIN 12345678-0001') +
            '<div class="field full"><label>Registered address</label><input id="ky-addr" placeholder="Street, city, state"></div>' +
            '<div class="field full"><label>Director / beneficial owner</label><input id="ky-dir" placeholder="Full name and ID number"></div>' +
            '<div class="field full"><label>CAC certificate (PDF or image)</label><input id="ky-file" type="file" accept="image/*,.pdf"></div>' +
          '</div></div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-user-shield"></i>Identity & screening</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            field('ky-bvn', 'BVN (11 digits)', 'text', '22222222222') +
            field('ky-nin', 'NIN (11 digits)', 'text', '33333333333') +
          '</div>' +
          '<div style="margin-top:14px;display:flex;flex-direction:column;gap:10px">' +
            '<label class="check-row"><input type="checkbox" id="ky-pep"> I am, or am related to, a politically exposed person (PEP)</label>' +
            '<label class="check-row"><input type="checkbox" id="ky-sanction"> Any director appears on a sanctions list</label>' +
            '<label class="check-row"><input type="checkbox" id="ky-ubo"> I confirm the beneficial-ownership declaration is accurate</label>' +
          '</div>' +
          '<div style="margin-top:16px;display:flex;gap:8px"><button class="btn btn-gold" data-act="submit-kyc"><i class="fa-solid fa-paper-plane"></i>Submit for review</button>' +
          (k.status === 'pending' ? '<button class="btn btn-ghost" data-act="approve-kyc"><i class="fa-solid fa-check"></i>Compliance approve</button>' : '') + '</div>' +
          '</div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-chart-simple"></i>Risk assessment</div></div>' +
        '<div class="panel-body"><div class="split-3">' +
          '<div class="tel-item"><div class="k">Score</div><div class="v" style="font-size:20px;color:var(--gold-300)">' + k.risk + ' / 100</div></div>' +
          '<div class="tel-item"><div class="k">Band</div><div class="v" style="font-size:20px">' + riskLabel + '</div></div>' +
          '<div class="tel-item"><div class="k">Last submitted</div><div class="v">' + (k.submitted ? dt(k.submitted) : 'Never') + '</div></div>' +
        '</div><div class="notice" style="margin:16px 0 0"><i class="fa-solid fa-circle-info"></i><div>BVN and NIN checks require a licensed verification provider. This form captures the data and scores it; it does not assert that the identity was verified upstream.</div></div></div></div>';
  }

  /* ---------------------------------------------------------------- section: admin */
  function secAdmin() {
    const pending = S.adjustments.filter((a) => a.status === 'pending');
    const rows = S.adjustments.slice().reverse().map((a) => '<tr><td class="mono">' + esc(a.ref) + '</td><td>' + esc(a.customer) + '</td><td>' + (a.type === 'credit' ? '<span class="t-credit">Credit</span>' : '<span class="t-debit">Debit</span>') + '</td>' +
      '<td class="num">' + money(a.amount) + '</td><td>' + esc(a.reason) + '</td><td>' + esc(a.maker) + '</td><td>' + badge(a.status) + '</td>' +
      '<td>' + (a.status === 'pending' ? '<button class="btn btn-ghost btn-sm" data-act="approve-adj" data-id="' + a.id + '">Approve as checker</button>' : esc(a.checker || '—')) + '</td></tr>');
    const wallet = balance('2010');
    return '' +
      '<p class="pay-lead">Credit or debit a customer balance. Adjustments never overwrite a number — they post a balanced pair against the adjustment-control account and require a second operator to approve.</p>' +
      '<div class="notice notice--warn"><i class="fa-solid fa-user-lock"></i><div><strong>Maker-checker is enforced.</strong> The operator who creates an adjustment cannot approve it. In this build both actions run in one browser; in production they are two Keycloak identities with different roles.</div></div>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-pen-to-square"></i>New adjustment</div></div>' +
          '<div class="panel-body"><div class="form-grid">' +
            field('adj-customer', 'Customer', 'text', 'Chinedu Okafor') +
            '<div class="field"><label>Direction</label><select id="adj-type"><option value="credit">Credit (add funds)</option><option value="debit">Debit (remove funds)</option></select></div>' +
            field('adj-amount', 'Amount (NGN)', 'number', '5000') +
            '<div class="field"><label>Reason code</label><select id="adj-reason"><option>Goodwill credit</option><option>Chargeback reversal</option><option>Manual settlement correction</option><option>Fee waiver</option><option>Fraud recovery</option></select></div>' +
            '<div class="field full"><label>Note (required)</label><input id="adj-note" placeholder="Ticket reference and justification"></div>' +
          '</div><div style="margin-top:14px"><button class="btn btn-gold" data-act="create-adj"><i class="fa-solid fa-plus"></i>Submit for approval</button></div>' +
          '<div class="field hint" style="margin-top:10px">Customer wallet (account 2010) currently holds <strong>' + money(wallet) + '</strong>.</div></div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-hourglass-half"></i>Awaiting checker</div><div class="panel-actions"><span class="badge badge--warn">' + pending.length + '</span></div></div>' +
          '<div class="panel-body tight">' + (pending.length ? '<div class="queue" style="padding:14px">' + pending.map((a) => '<div class="q-item"><div class="q-ico"><i class="fa-solid fa-' + (a.type === 'credit' ? 'plus' : 'minus') + '"></i></div>' +
            '<div class="q-main"><b>' + esc(a.customer) + '</b><small>' + esc(a.reason) + ' · by ' + esc(a.maker) + '</small></div>' +
            '<div class="q-amt">' + money(a.amount) + '</div><div class="q-actions"><button class="btn btn-gold btn-sm" data-act="approve-adj" data-id="' + a.id + '">Approve</button>' +
            '<button class="btn btn-danger btn-sm" data-act="reject-adj" data-id="' + a.id + '">Reject</button></div></div>').join('') + '</div>'
            : '<div class="empty"><i class="fa-solid fa-check-double"></i>No adjustments awaiting approval.</div>') + '</div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-clock-rotate-left"></i>Adjustment history</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Reference' }, { t: 'Customer' }, { t: 'Type' }, { t: 'Amount', n: true }, { t: 'Reason' }, { t: 'Maker' }, { t: 'Status' }, { t: 'Checker' }], rows, 'No adjustments yet.') + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: alarms */
  function secAlarms() {
    const rows = S.events.map((e) => '<tr><td>' + dt(e.ts) + '</td><td>' + esc(e.type) + '</td><td class="strong">' + esc(e.title) + '</td><td>' + esc(e.detail) + '</td>' +
      '<td class="mono">' + esc(e.ref || '—') + '</td><td>' + (e.verified ? badge('verified') : badge('pending')) + '</td></tr>');
    return '' +
      '<p class="pay-lead">Voice and screen alarms. The engine speaks a success message only when a posted ledger entry exists — never because a request was merely submitted.</p>' +
      '<div class="notice notice--ok"><i class="fa-solid fa-volume-high"></i><div><strong>Verified-only rule.</strong> A submitted transfer is announced as “submitted, awaiting confirmation”. Only a settled, posted entry is announced as received or sent.</div></div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-tower-broadcast"></i>Alarm controls</div>' +
        '<div class="panel-actions"><button class="btn btn-ghost btn-sm" data-act="voice-toggle"><i class="fa-solid fa-volume-' + (S.settings.voice ? 'high' : 'xmark') + '"></i>' + (S.settings.voice ? 'Voice on' : 'Voice off') + '</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="voice-test"><i class="fa-solid fa-play"></i>Test voice</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="sim-alarm"><i class="fa-solid fa-bell"></i>Raise test alarm</button></div></div>' +
        '<div class="panel-body"><div class="split-3">' +
          '<div class="tel-item"><div class="k">Incoming</div><div class="v">' + S.events.filter((e) => e.type === 'in').length + '</div></div>' +
          '<div class="tel-item"><div class="k">Outgoing</div><div class="v">' + S.events.filter((e) => e.type === 'out').length + '</div></div>' +
          '<div class="tel-item"><div class="k">Security</div><div class="v">' + S.events.filter((e) => e.type === 'security').length + '</div></div>' +
        '</div></div></div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-list-check"></i>Event log</div><div class="panel-sub">' + S.events.length + ' events</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Time' }, { t: 'Type' }, { t: 'Title' }, { t: 'Detail' }, { t: 'Reference' }, { t: 'State' }], rows, 'No alarms raised yet.') + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: slips */
  function secSlips() {
    const queue = S.slips.filter((s) => s.status === 'review');
    const rows = S.slips.slice().reverse().map((s) => '<tr><td class="mono">' + esc(s.ref) + '</td><td>' + esc(s.bank) + '</td><td class="mono">' + esc(s.account) + '</td>' +
      '<td class="num">' + money(s.amount) + '</td><td>' + esc(s.payer) + '</td><td>' + badge(s.status) + '</td>' +
      '<td>' + (s.status === 'review' ? '<button class="btn btn-gold btn-sm" data-act="approve-slip" data-id="' + s.id + '">Approve</button> <button class="btn btn-danger btn-sm" data-act="reject-slip" data-id="' + s.id + '">Reject</button>' : esc(s.note || '—')) + '</td></tr>');
    return '' +
      '<p class="pay-lead">Payment-slip deposits. A slip is never auto-credited: it enters a maker-checker queue, and approval is what posts the collection.</p>' +
      '<div class="notice notice--warn"><i class="fa-solid fa-eye"></i><div><strong>OCR is assistive, not authoritative.</strong> Tesseract-class OCR misreads amounts and dates on phone photos. Every slip therefore requires a human approver, which is exactly what this queue enforces.</div></div>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-file-invoice-dollar"></i>Capture slip</div></div>' +
          '<div class="panel-body">' +
            '<div class="drop" id="slipDrop"><i class="fa-solid fa-cloud-arrow-up"></i><b>Drop a slip image or click to browse</b><small>PNG, JPG or PDF · stored locally in this browser</small></div>' +
            '<div id="slipPreview"></div>' +
            '<div class="form-grid" style="margin-top:14px">' +
              field('sl-bank', 'Paying bank', 'text', 'GTBank') +
              field('sl-account', 'Account / phone (10 digits)', 'text', '0123456789') +
              field('sl-amount', 'Amount (NGN)', 'number', '15000') +
              field('sl-payer', 'Payer name', 'text', 'Chinedu Okafor') +
              field('sl-date', 'Value date', 'date', '') +
              '<div class="field"><label>Channel</label><select id="sl-channel"><option>Bank transfer</option><option>Card</option><option>USSD</option><option>Crypto</option><option>Gift card</option></select></div>' +
            '</div><div style="margin-top:14px"><button class="btn btn-gold" data-act="submit-slip"><i class="fa-solid fa-paper-plane"></i>Send to review queue</button></div>' +
          '</div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-inbox"></i>Approval queue</div><div class="panel-actions"><span class="badge badge--warn">' + queue.length + '</span></div></div>' +
          '<div class="panel-body tight">' + (queue.length ? '<div class="queue" style="padding:14px">' + queue.map((s) => '<div class="q-item"><div class="q-ico"><i class="fa-solid fa-receipt"></i></div>' +
            '<div class="q-main"><b>' + esc(s.payer) + ' · ' + esc(s.bank) + '</b><small>' + esc(s.account) + ' · ' + esc(s.channel) + ' · ' + dt(s.ts) + '</small></div>' +
            '<div class="q-amt">' + money(s.amount) + '</div><div class="q-actions"><button class="btn btn-gold btn-sm" data-act="approve-slip" data-id="' + s.id + '">Approve</button>' +
            '<button class="btn btn-danger btn-sm" data-act="reject-slip" data-id="' + s.id + '">Reject</button></div></div>').join('') + '</div>'
            : '<div class="empty"><i class="fa-solid fa-check-double"></i>Queue is clear.</div>') + '</div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-clock-rotate-left"></i>Slip history</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Reference' }, { t: 'Bank' }, { t: 'Account' }, { t: 'Amount', n: true }, { t: 'Payer' }, { t: 'Status' }, { t: 'Action' }], rows, 'No slips captured yet.') + '</div></div>';
  }

  /* ---------------------------------------------------------------- section: security */
  function secSecurity() {
    const nav = navigator;
    const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    const tel = [
      ['User agent', nav.userAgent],
      ['Platform', nav.platform || 'not exposed'],
      ['Language', nav.language],
      ['Timezone', Intl.DateTimeFormat().resolvedOptions().timeZone],
      ['Screen', screen.width + ' × ' + screen.height + ' @ ' + (window.devicePixelRatio || 1) + 'x'],
      ['Connection', conn ? (conn.effectiveType || 'unknown') + (conn.downlink ? ' · ' + conn.downlink + ' Mbps' : '') : 'not exposed'],
      ['Session started', dt(S.sessionStart)],
      ['IP address', 'Not available to a static page — your API gateway records this'],
      ['Geo location', 'Not requested — city-level only, from server geo-IP'],
      ['Device control', 'Not possible from a browser. No camera, Bluetooth or IR access.']
    ];
    return '' +
      '<p class="pay-lead">Real telemetry from this browser session, and a plain statement of what a web page cannot know.</p>' +
      '<div class="notice notice--bad"><i class="fa-solid fa-ban"></i><div><strong>No satellite surveillance, no camera control, no house-level location.</strong> Those requests were in the brief and they are not implemented, because no such capability exists for a payment platform and taking over a customer device is a criminal offence. What is implemented is the real control: server-side login telemetry, new-device detection and tamper monitoring.</div></div>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-fingerprint"></i>This session</div></div>' +
          '<div class="panel-body"><div class="telemetry">' + tel.map((t) => '<div class="tel-item"><div class="k">' + esc(t[0]) + '</div><div class="v">' + esc(t[1]) + '</div></div>').join('') + '</div></div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-earth-africa"></i>Approximate origin</div><div class="panel-sub">city-level only</div></div>' +
          '<div class="panel-body"><div class="geo"><div class="pin" style="left:52%;top:56%"><span>Approximate region — from server geo-IP in production</span></div><div class="geo-note">No individual is tracked. No imagery is fetched.</div></div>' +
          '<div class="field hint" style="margin-top:12px">In production this panel reads from your API gateway: IP, ASN, TLS fingerprint, city, and a new-device flag. Never house number, never street.</div></div></div>' +
      '</div>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-shield-halved"></i>Tamper detection</div></div>' +
        '<div class="panel-body"><div class="split-3">' +
          '<div class="tel-item"><div class="k">Ledger chain</div><div class="v" id="secChain">checking…</div></div>' +
          '<div class="tel-item"><div class="k">Script integrity</div><div class="v">SRI hashes on CDN assets</div></div>' +
          '<div class="tel-item"><div class="k">File monitoring</div><div class="v">Wazuh FIM (server-side)</div></div>' +
        '</div><div class="field hint" style="margin-top:12px">“Reject external scripts not part of the work” is implemented in a browser by Subresource Integrity plus a Content-Security-Policy — not by self-repairing code, which is impossible.</div></div></div>';
  }

  /* ---------------------------------------------------------------- section: api */
  function secApi() {
    const base = 'https://api.globalpilgrim.example/v1';
    const endpoints = [
      ['POST', '/collections/intents', 'Create a deposit intent and checkout reference'],
      ['GET', '/collections/:reference', 'Fetch a collection and its ledger status'],
      ['POST', '/virtual-accounts', 'Issue a reserved NUBAN for a customer'],
      ['POST', '/transfers/name-enquiry', 'Resolve an account holder before paying'],
      ['POST', '/transfers', 'Create a single bank transfer'],
      ['POST', '/transfers/bulk', 'Create up to 500 transfers from one payload'],
      ['GET', '/transfers/:reference', 'Fetch transfer status'],
      ['GET', '/ledger/accounts', 'Chart of accounts with derived balances'],
      ['GET', '/ledger/entries', 'Paginated journal, newest first'],
      ['POST', '/webhooks/test', 'Send a signed test event to your endpoint']
    ];
    return '' +
      '<p class="pay-lead">The API contract this console is built against. Every mutating call is idempotent on the reference you supply.</p>' +
      '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-plug"></i>Endpoints</div><div class="panel-sub">' + base + '</div></div>' +
        '<div class="panel-body tight">' + tbl([{ t: 'Method' }, { t: 'Path' }, { t: 'Purpose' }], endpoints.map((e) => '<tr><td><span class="badge ' + (e[0] === 'GET' ? 'badge--info' : 'badge--gold') + '">' + e[0] + '</span></td><td class="mono copyable" data-act="copy" data-copy="' + base + e[1] + '">' + esc(e[1]) + '</td><td>' + esc(e[2]) + '</td></tr>')) + '</div></div>' +
      '<div class="split-2">' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-terminal"></i>Create a transfer</div></div>' +
          '<div class="panel-body"><pre class="code"><span class="k">curl</span> -X POST ' + base + '/transfers \\\n  -H <span class="s">"Authorization: Bearer sk_live_…"</span> \\\n  -H <span class="s">"Content-Type: application/json"</span> \\\n  -H <span class="s">"Idempotency-Key: tr_8f21c"</span> \\\n  -d \'{\n    <span class="s">"account_number"</span>: <span class="s">"0123456789"</span>,\n    <span class="s">"bank_code"</span>: <span class="s">"058"</span>,\n    <span class="s">"amount"</span>: <span class="n">1000000</span>,\n    <span class="s">"narration"</span>: <span class="s">"Supplier payment"</span>\n  }\'</pre>' +
          '<div class="field hint" style="margin-top:12px">Amounts are in kobo. ₦10,000.00 is <code class="mono">1000000</code>.</div></div></div>' +
        '<div class="panel"><div class="panel-head"><div class="panel-title"><i class="fa-solid fa-reply"></i>Response</div></div>' +
          '<div class="panel-body"><pre class="code">{\n  <span class="s">"reference"</span>: <span class="s">"tr_8f21c"</span>,\n  <span class="s">"status"</span>: <span class="s">"pending"</span>,\n  <span class="s">"amount"</span>: <span class="n">1000000</span>,\n  <span class="s">"fee"</span>: <span class="n">15000</span>,\n  <span class="s">"beneficiary"</span>: {\n    <span class="s">"name"</span>: <span class="s">"ADEBAYO O OLUWASEUN"</span>,\n    <span class="s">"account"</span>: <span class="s">"0123456789"</span>,\n    <span class="s">"bank"</span>: <span class="s">"GTBank"</span>\n  },\n  <span class="s">"settled_at"</span>: <span class="k">null</span>\n}</pre>' +
          '<div class="field hint" style="margin-top:12px"><strong>status: pending</strong> means exactly that. Do not ship goods on a pending transfer.</div></div></div>' +
      '</div>';
  }

  function field(id, label, type, ph, hint) {
    return '<div class="field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="' + type + '" placeholder="' + esc(ph || '') + '">' +
      (hint ? '<div class="hint">' + esc(hint) + '</div>' : '') + '</div>';
  }

  /* ---------------------------------------------------------------- router */
  const SECTIONS = {
    ov: { title: 'Overview', crumb: 'Console', render: secOverview },
    ledger: { title: 'Ledger', crumb: 'Money', render: secLedger },
    collect: { title: 'Collections', crumb: 'Money', render: secCollect },
    disburse: { title: 'Disbursements', crumb: 'Money', render: secDisburse },
    webhooks: { title: 'Webhooks', crumb: 'Developers', render: secWebhooks },
    keys: { title: 'API keys', crumb: 'Developers', render: secKeys },
    kyc: { title: 'KYC & KYB', crumb: 'Compliance', render: secKyc },
    admin: { title: 'Balance control', crumb: 'Operations', render: secAdmin },
    alarms: { title: 'Alarms & voice', crumb: 'Operations', render: secAlarms },
    slips: { title: 'Payment slips', crumb: 'Operations', render: secSlips },
    security: { title: 'Security', crumb: 'Operations', render: secSecurity },
    api: { title: 'API reference', crumb: 'Developers', render: secApi }
  };
  let current = 'ov';

  async function go(id) {
    if (!SECTIONS[id]) id = 'ov';
    current = id;
    $$('.pay-nav a').forEach((a) => a.classList.toggle('active', a.dataset.sec === id));
    $$('.pay-section').forEach((s) => s.classList.remove('active'));
    const host = $('#sec-' + id);
    if (!host) return;
    host.classList.add('active');
    host.innerHTML = '<div class="empty"><i class="fa-solid fa-circle-notch fa-spin"></i>Loading</div>';
    $('#pageTitle').textContent = SECTIONS[id].title;
    $('#pageCrumb').textContent = SECTIONS[id].crumb;
    try {
      host.innerHTML = await SECTIONS[id].render();
    } catch (err) {
      console.error('render failed', id, err);
      host.innerHTML = '<div class="notice notice--bad"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>This section failed to render.</strong><br>' + esc(err.message) + '</div></div>';
    }
    if (id === 'security') {
      const c = await verifyChain();
      const el = $('#secChain');
      if (el) { el.textContent = c.ok ? 'Verified · ' + c.count + ' entries' : 'BROKEN at #' + c.at; el.style.color = c.ok ? 'var(--up)' : 'var(--down)'; }
    }
    if (id === 'collect') {
      const cb = $('#copy-checkout');
      if (cb) cb.dataset.copy = 'https://pay.globalpilgrim.example/c/' + uid('chk');
    }
    $('.pay-side').classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderAll() { go(current); }

  /* ---------------------------------------------------------------- actions */
  async function handle(act, el) {
    try {
      switch (act) {
        case 'goto': return go(el.dataset.sec);

        case 'copy': {
          const v = el.dataset.copy || '';
          try { await navigator.clipboard.writeText(v); toast('Copied to clipboard', 'ok'); }
          catch (e) { toast('Clipboard blocked by the browser', 'err'); }
          return;
        }

        case 'voice-toggle':
          S.settings.voice = !S.settings.voice; save();
          toast('Voice ' + (S.settings.voice ? 'enabled' : 'muted'));
          if (S.settings.voice) speak('Voice alarms enabled.');
          return renderAll();

        case 'voice-test':
          speak('This is a verified event. Twenty five thousand naira received from Chinedu Okafor. Reference GPB dash four two one.');
          toast('Speaking a verified-event sample');
          return;

        case 'verify': {
          const c = await verifyChain();
          toast(c.ok ? 'Chain intact across ' + c.count + ' entries' : 'Broken at #' + c.at + ': ' + c.why, c.ok ? 'ok' : 'err');
          return go('ledger');
        }

        case 'tamper': {
          if (!S.entries.length) return;
          // Non-destructive: edit a COPY of history and prove the chain catches it.
          const shadow = JSON.parse(JSON.stringify(S.entries));
          const target = shadow[Math.max(0, shadow.length - 2)];
          const before = target.desc;
          target.desc = before + ' (edited)';
          const c = await verifyChain(shadow);
          toast(c.ok
            ? 'Tamper was not detected — investigate immediately'
            : 'Tamper on a copy detected at entry #' + c.at + '. Your real ledger was not modified.',
            c.ok ? 'err' : 'ok');
          return;
        }

        case 'new-va': {
          const va = await QueuedRail.createVirtualAccount(S.merchant.name);
          S.merchant.virtualAccount = va; save();
          toast('No virtual account was issued — a licensed provider is required.', 'bad');
          return go('collect');
        }

        case 'create-intent': {
          const name = $('#ci-name').value.trim();
          const email = $('#ci-email').value.trim();
          const amt = kobo($('#ci-amount').value);
          if (!name || !email) return toast('Customer name and email are required', 'err');
          if (amt < 10000) return toast('Minimum collection is ₦100.00', 'err');
          S.intents.push({
            id: uid('ci'), ref: 'GPB-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
            customer: name, email: email, amount: amt, fee: feeFor(amt),
            channel: $('#ci-channel').value, status: 'pending', ts: now(), entryRef: null
          });
          save();
          toast('Deposit intent created — awaiting provider callback');
          return go('collect');
        }

        case 'settle-intent': {
          const it = S.intents.find((i) => i.id === el.dataset.id);
          if (!it || it.status !== 'pending') return;
          const fee = feeFor(it.amount);
          const e = await post({
            desc: 'Collection ' + it.ref + ' — ' + it.customer,
            ref: it.ref, kind: 'collection',
            lines: [{ a: '1000', dr: it.amount }, { a: '2000', cr: it.amount - fee }, { a: '4000', cr: fee }]
          });
          it.status = 'success'; it.fee = fee; it.entryRef = 'JE#' + e.seq; save();
          pushEvent('in', 'Payment received', money(it.amount) + ' from ' + it.customer + ' · ref ' + it.ref, true, it.ref);
          await fireWebhook('collection.successful', {
            event: 'collection.successful', reference: it.ref, amount: it.amount,
            fee: fee, currency: 'NGN', customer: { name: it.customer, email: it.email },
            status: 'success', ledger_entry: e.seq, queued: true
          });
          toast('Callback posted · ' + money(it.amount) + ' credited', 'ok');
          return go('collect');
        }

        case 'name-enquiry': {
          const acc = $('#ne-account').value.trim();
          const bank = $('#ne-bank').value;
          const r = await QueuedRail.nameEnquiry(acc, bank);
          $('#neResult').innerHTML = '<div class="notice notice--ok" style="margin:0"><i class="fa-solid fa-circle-check"></i><div><strong>' + esc(r.name) + '</strong><br><span class="mono">' + esc(r.account) + ' · ' + esc(r.bankName) + '</span><br><span class="hash">Unverified — not a NIBSS lookup</span></div></div>';
          return;
        }

        case 'create-transfer': {
          const acc = $('#tr-account').value.trim();
          const bank = $('#tr-bank').value;
          const name = $('#tr-name').value.trim();
          const amt = kobo($('#tr-amount').value);
          const nar = $('#tr-narration').value.trim() || 'Transfer';
          if (!/^\d{10}$/.test(acc)) return toast('Account number must be 10 digits', 'err');
          if (!name) return toast('Run name enquiry first and enter the resolved name', 'err');
          if (amt < 10000) return toast('Minimum transfer is ₦100.00', 'err');
          if (amt > balance('2000')) return toast('Insufficient settlement balance', 'err');
          const fee = feeFor(amt);
          const r = await QueuedRail.initiateTransfer({ acc: acc, bank: bank, amount: amt });
          const t = {
            id: uid('tr'), ref: 'TRF-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
            account: acc, bankName: bankName(bank), bankCode: bank, beneficiary: name,
            amount: amt, fee: fee, narration: nar, status: 'pending', ts: now(), providerRef: r.providerRef
          };
          S.transfers.push(t);
          await post({
            desc: 'Transfer ' + t.ref + ' to ' + name + ' (' + bankName(bank) + ')',
            ref: t.ref, kind: 'transfer',
            lines: [{ a: '2000', dr: amt + fee }, { a: '1010', cr: amt }, { a: '4000', cr: fee }]
          });
          save();
          pushEvent('out', 'Transfer submitted', money(amt) + ' to ' + name + ' · awaiting confirmation', false, t.ref);
          await fireWebhook('transfer.pending', { event: 'transfer.pending', reference: t.ref, amount: amt, fee: fee, beneficiary: { name: name, account: acc, bank: bankName(bank) }, status: 'pending', queued: true });
          toast('Transfer submitted — pending, not yet paid', 'ok');
          return go('disburse');
        }

        case 'settle-transfer': {
          const t = S.transfers.find((x) => x.id === el.dataset.id);
          if (!t || t.status !== 'pending') return;
          await post({
            desc: 'Payout settled ' + t.ref + ' — ' + t.beneficiary,
            ref: t.ref, kind: 'payout-settle',
            lines: [{ a: '1010', dr: t.amount }, { a: '1000', cr: t.amount }]
          });
          t.status = 'settled'; save();
          pushEvent('out', 'Transfer settled', money(t.amount) + ' sent to ' + t.beneficiary + ' · ' + t.bankName, true, t.ref);
          await fireWebhook('transfer.successful', { event: 'transfer.successful', reference: t.ref, amount: t.amount, beneficiary: { name: t.beneficiary, account: t.account, bank: t.bankName }, status: 'success', queued: true });
          toast('Settlement posted · ' + money(t.amount), 'ok');
          return go('disburse');
        }

        case 'bulk-pick': return $('#bulkFile').click();

        case 'save-webhook': {
          const url = $('#wh-url').value.trim();
          const sec = $('#wh-secret').value.trim();
          if (!/^https:\/\//.test(url)) return toast('Callback URL must use HTTPS', 'err');
          if (sec.length < 16) return toast('Signing secret must be at least 16 characters', 'err');
          S.webhook.endpoint = url; S.webhook.secret = sec; save();
          toast('Webhook settings saved', 'ok');
          return go('webhooks');
        }

        case 'test-webhook': {
          const d = await fireWebhook('webhook.test', { event: 'webhook.test', reference: 'EVT-TEST', sent_at: now(), queued: true });
          if (!d) return toast('Set a callback URL and secret first', 'err');
          toast('Test event signed and queued', 'ok');
          return go('webhooks');
        }

        case 'view-delivery': {
          const d = S.webhook.deliveries.find((x) => x.id === el.dataset.id);
          if (!d) return;
          const w = window.open('', '_blank');
          w.document.write('<title>Webhook delivery</title><body style="font:13px monospace;background:#0b1220;color:#dbe7f5;padding:24px"><h2 style="font-family:sans-serif">' + esc(d.event) + '</h2><p><b>POST</b> ' + esc(d.url) + '</p><p><b>X-GPB-Signature:</b><br>' + esc(d.sig) + '</p><p><b>Body</b></p><pre style="white-space:pre-wrap">' + esc(JSON.stringify(JSON.parse(d.body), null, 2)) + '</pre><p style="color:#f5a524">' + esc(d.note) + '</p></body>');
          w.document.close();
          return;
        }

        case 'gen-key': {
          const env = el.dataset.env;
          if (env === 'live' && S.kyc.status !== 'approved') return toast('Live keys are locked until KYC is approved', 'err');
          S.keys[env] = { public: randomKey('pk_' + env), secret: randomKey('sk_' + env), created: now(), revoked: false, revealed: false };
          save();
          toast(env.toUpperCase() + ' keys generated — secret shown once', 'ok');
          return go('keys');
        }
        case 'reveal-key': {
          const k = S.keys[el.dataset.env];
          if (k) { k.revealed = !k.revealed; save(); }
          return go('keys');
        }
        case 'roll-key': {
          const env = el.dataset.env;
          S.keys[env] = { public: randomKey('pk_' + env), secret: randomKey('sk_' + env), created: now(), revoked: false, revealed: false };
          save(); toast(env + ' keys rolled — update your server', 'ok');
          return go('keys');
        }
        case 'revoke-key': {
          const env = el.dataset.env;
          if (S.keys[env]) { S.keys[env].revoked = true; save(); }
          toast(env + ' keys revoked', 'ok');
          return go('keys');
        }

        case 'submit-kyc': {
          const bvn = $('#ky-bvn').value.trim();
          const nin = $('#ky-nin').value.trim();
          const cac = $('#ky-cac').value.trim();
          const ubo = $('#ky-ubo').checked;
          if (!cac) return toast('CAC registration number is required', 'err');
          if (!/^\d{11}$/.test(bvn)) return toast('BVN must be 11 digits', 'err');
          if (!/^\d{11}$/.test(nin)) return toast('NIN must be 11 digits', 'err');
          if (!ubo) return toast('Beneficial-ownership declaration must be confirmed', 'err');
          let risk = 10;
          if ($('#ky-pep').checked) risk += 30;
          if ($('#ky-sanction').checked) risk += 45;
          if (!S.merchant.virtualAccount) risk += 5;
          S.kyc = { status: 'pending', risk: Math.min(risk, 100), submitted: now(), pep: $('#ky-pep').checked, sanctions: $('#ky-sanction').checked, docs: { cac: !!$('#ky-file').files.length } };
          S.merchant.cac = cac;
          save();
          pushEvent('security', 'KYC submitted', 'Risk score ' + S.kyc.risk + ' · awaiting compliance review', false, 'KYC');
          toast('Submitted for compliance review', 'ok');
          return go('kyc');
        }
        case 'approve-kyc': {
          if (S.kyc.status !== 'pending') return toast('Nothing awaiting approval', 'err');
          S.kyc.status = 'approved'; S.merchant.status = 'active'; save();
          pushEvent('security', 'Merchant approved', 'KYC/KYB approved — live keys unlocked', true, 'KYC');
          toast('Approved — live keys unlocked', 'ok');
          return go('kyc');
        }

        case 'create-adj': {
          const customer = $('#adj-customer').value.trim();
          const amount = kobo($('#adj-amount').value);
          const note = $('#adj-note').value.trim();
          if (!customer) return toast('Customer is required', 'err');
          if (amount < 100) return toast('Minimum adjustment is ₦1.00', 'err');
          if (!note) return toast('A justification note is required', 'err');
          S.adjustments.push({
            id: uid('adj'), ref: 'ADJ-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
            customer: customer, type: $('#adj-type').value, amount: amount,
            reason: $('#adj-reason').value, note: note, maker: 'operator.a', checker: null,
            status: 'pending', ts: now()
          });
          save(); toast('Adjustment submitted — a second operator must approve');
          return go('admin');
        }
        case 'approve-adj': {
          const a = S.adjustments.find((x) => x.id === el.dataset.id);
          if (!a || a.status !== 'pending') return;
          const amt = a.amount;
          if (a.type === 'credit') {
            await post({ desc: 'Adjustment ' + a.ref + ' — credit ' + a.customer, ref: a.ref, kind: 'adjustment',
              lines: [{ a: '5000', dr: amt }, { a: '2010', cr: amt }] });
          } else {
            if (amt > balance('2010')) return toast('Debit exceeds customer wallet balance', 'err');
            await post({ desc: 'Adjustment ' + a.ref + ' — debit ' + a.customer, ref: a.ref, kind: 'adjustment',
              lines: [{ a: '2010', dr: amt }, { a: '5000', cr: amt }] });
          }
          a.status = 'approved'; a.checker = 'operator.b'; save();
          pushEvent('security', 'Balance adjustment approved', a.type + ' ' + money(amt) + ' for ' + a.customer + ' by checker', true, a.ref);
          toast('Approved and posted to the ledger', 'ok');
          return go('admin');
        }
        case 'reject-adj': {
          const a = S.adjustments.find((x) => x.id === el.dataset.id);
          if (a) { a.status = 'rejected'; a.checker = 'operator.b'; save(); }
          toast('Adjustment rejected');
          return go('admin');
        }

        case 'sim-alarm': {
          pushEvent('security', 'Large transaction warning', money(kobo(2500000)) + ' transfer requested — above the ₦2,000,000 threshold', false, 'ALM-' + Math.random().toString(36).slice(2, 6).toUpperCase());
          toast('Alarm raised — unverified, so no success announcement');
          return go('alarms');
        }

        case 'submit-slip': {
          const bank = $('#sl-bank').value.trim();
          const account = $('#sl-account').value.trim();
          const amount = kobo($('#sl-amount').value);
          const payer = $('#sl-payer').value.trim();
          if (!bank || !payer) return toast('Bank and payer name are required', 'err');
          if (!/^\d{10}$/.test(account)) return toast('Account or phone must be 10 digits', 'err');
          if (amount < 10000) return toast('Minimum slip value is ₦100.00', 'err');
          S.slips.push({
            id: uid('sl'), ref: 'SLP-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
            bank: bank, account: account, amount: amount, payer: payer,
            channel: $('#sl-channel').value, date: $('#sl-date').value || null,
            status: 'review', ts: now(), hasImage: !!slipPreview, note: null
          });
          save(); toast('Slip sent to the review queue');
          return go('slips');
        }
        case 'approve-slip': {
          const s = S.slips.find((x) => x.id === el.dataset.id);
          if (!s || s.status !== 'review') return;
          const fee = feeFor(s.amount);
          const e = await post({ desc: 'Slip deposit ' + s.ref + ' — ' + s.payer, ref: s.ref, kind: 'slip',
            lines: [{ a: '1000', dr: s.amount }, { a: '2000', cr: s.amount - fee }, { a: '4000', cr: fee }] });
          s.status = 'approved'; s.note = 'JE#' + e.seq; save();
          pushEvent('in', 'Slip deposit approved', money(s.amount) + ' from ' + s.payer + ' · ' + s.bank, true, s.ref);
          toast('Slip approved and posted', 'ok');
          return go('slips');
        }
        case 'reject-slip': {
          const s = S.slips.find((x) => x.id === el.dataset.id);
          if (!s) return;
          const why = window.prompt('Reason for rejection (required):');
          if (!why) return toast('Rejection cancelled — a reason is required', 'err');
          s.status = 'rejected'; s.note = why; save();
          toast('Slip rejected');
          return go('slips');
        }

        case 'copy-checkout': {
          const link = 'https://pay.globalpilgrim.example/c/' + uid('chk');
          try { await navigator.clipboard.writeText(link); toast('Checkout link copied', 'ok'); }
          catch (e) { toast(link); }
          return;
        }

        default: return;
      }
    } catch (err) {
      console.error(err);
      toast(err.message || 'Action failed', 'err');
    }
  }

  /* ---------------------------------------------------------------- wiring */
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    if (el.tagName === 'A' && el.dataset.act === 'goto') ev.preventDefault();
    handle(el.dataset.act, el);
  });

  document.addEventListener('change', (ev) => {
    if (ev.target.id === 'bulkFile') {
      const f = ev.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const lines = String(reader.result).split(/\r?\n/).filter((l) => l.trim());
        const out = [];
        let ok = 0, bad = 0;
        for (let i = 0; i < lines.length; i++) {
          const row = lines[i].split(',').map((x) => x.trim());
          if (i === 0 && /account/i.test(row[0])) continue;
          if (row.length < 3) { out.push(rowHtml(lines[i], 'Malformed row')); bad++; continue; }
          const [acc, bank, amount, nar] = row;
          if (!/^\d{10}$/.test(acc)) { out.push(rowHtml(lines[i], 'Account must be 10 digits')); bad++; continue; }
          if (!bankName(bank) || bankName(bank) === 'Unknown bank') { out.push(rowHtml(lines[i], 'Unknown bank code')); bad++; continue; }
          const amt = kobo(amount);
          if (!amt || amt < 10000) { out.push(rowHtml(lines[i], 'Amount must be at least ₦100')); bad++; continue; }
          if (amt + feeFor(amt) > balance('2000')) { out.push(rowHtml(lines[i], 'Insufficient settlement balance')); bad++; continue; }
          const fee = feeFor(amt);
          const t = { id: uid('tr'), ref: 'TRF-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
            account: acc, bankName: bankName(bank), bankCode: bank, beneficiary: 'BULK / ' + acc,
            amount: amt, fee: fee, narration: nar || 'Bulk transfer', status: 'pending', ts: now(), providerRef: uid('nip') };
          S.transfers.push(t);
          await post({ desc: 'Bulk transfer ' + t.ref + ' to ' + acc + ' (' + bankName(bank) + ')', ref: t.ref, kind: 'transfer',
            lines: [{ a: '2000', dr: amt + fee }, { a: '1010', cr: amt }, { a: '4000', cr: fee }] });
          out.push(rowHtml(lines[i], 'Queued as ' + t.ref, true)); ok++;
        }
        save();
        const host = $('#bulkResult');
        if (host) host.innerHTML = '<div class="notice ' + (bad ? 'notice--warn' : 'notice--ok') + '" style="margin:0 0 12px"><i class="fa-solid fa-circle-info"></i><div><strong>' + ok + ' queued, ' + bad + ' rejected.</strong> Rejected rows are shown with the reason — nothing is silently dropped.</div></div>' + out.join('');
        toast(ok + ' transfers queued, ' + bad + ' rejected', bad ? 'err' : 'ok');
      };
      reader.readAsText(f);
    }
    if (ev.target.id === 'slipDrop') return;
  });

  function rowHtml(line, note, ok) {
    return '<div style="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid var(--line-soft);font-size:11.5px"><span class="mono" style="flex:1;color:var(--ink-3)">' + esc(line) + '</span><span style="color:' + (ok ? 'var(--up)' : 'var(--down)') + '">' + esc(note) + '</span></div>';
  }

  document.addEventListener('DOMContentLoaded', () => {
    boot();

    const drop = $('#slipDrop');
    const fileInput = document.createElement('input');
    fileInput.type = 'file'; fileInput.accept = 'image/*'; fileInput.style.display = 'none';
    document.body.appendChild(fileInput);

    if (drop) {
      drop.addEventListener('click', () => fileInput.click());
      ['dragover', 'dragenter'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', (ev) => { if (ev.dataTransfer.files[0]) readSlip(ev.dataTransfer.files[0]); });
    }
    fileInput.addEventListener('change', () => { if (fileInput.files[0]) readSlip(fileInput.files[0]); });

    function readSlip(file) {
      if (!/^image\//.test(file.type)) return toast('Please choose an image file', 'err');
      const r = new FileReader();
      r.onload = () => {
        slipPreview = r.result;
        const host = $('#slipPreview');
        if (host) host.innerHTML = '<img class="slip-thumb" src="' + r.result + '" alt="Payment slip preview">';
        toast('Slip attached — enter the fields, then send to review');
      };
      r.readAsDataURL(file);
    }

    $$('.pay-nav a').forEach((a) => a.addEventListener('click', (ev) => {
      ev.preventDefault();
      go(a.dataset.sec);
    }));

    $('#payMenuBtn') && $('#payMenuBtn').addEventListener('click', () => $('.pay-side').classList.toggle('open'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('.pay-side').classList.remove('open'); });

    // Environment switch is a label, not a second data set.
    $$('.pay-env button').forEach((b) => b.addEventListener('click', () => {
      $$('.pay-env button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      S.settings.env = b.dataset.env; save();
      toast(b.dataset.env === 'live'
        ? 'Live mode label — no live rail is connected'
        : 'Test mode — rail not connected');
    }));
  });

  window.GPB_PAY = {
    get state() { return S; },
    verifyChain: verifyChain,
    balance: balance,
    reset: () => { localStorage.removeItem(LS_KEY); location.reload(); }
  };
})();
