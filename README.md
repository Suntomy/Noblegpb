# GLOBAL PILGRIM — Platform Build

**Owner / Rights Holder:** Olawale Abdul-Ganiyu Adeshina
**Operating partner:** Adegan Global Enterprise
**Build:** GP-2026-CORE

---

## Files

| File | Purpose |
|---|---|
| `index.html` | Cover page — single entry point to all three divisions |
| `bank.html` | Global Pilgrim Bank — accounts, transfers, cards, trade finance |
| `trading.html` | Global Pilgrim Trading — terminal, chart, order book, order ticket |
| `mining.html` | Global Pilgrim Mining — production telemetry, sites, payouts |
| `regulatory.html` | **Authoritative** regulatory statement, licence registry, roadmap, terms, privacy |
| `login.html` | Sign in / create profile — PBKDF2 password hashing |
| `account.html` | Customer portal — overview, verification, security, notifications, activity, support, profile |
| `assistant.html` | Pilgrim Assistant — rule-based platform knowledge assistant |
| `styles.css` | Full design system (navy / gold, responsive, print-ready) |
| `app.js` | Shared runtime: feed config, licence rendering, chart engine, page logic |
| `auth.js` | Local identity: registration, hashing, sessions, notifications, activity, CSV export |
| `guard.js` | Licence registry, domain lock, session gate, devtools deterrence |
| `console.ninja.js` | Branded console signature, integrity beacon, tamper detection |

No build step. No dependencies. Open `index.html`.

---

## 0. What this build deliberately does NOT contain

An earlier build of this platform (the two `sites.super.myninja.ai` links) seeded
an administrator with a **₦5,000,000,000 balance**, a hardcoded password and PIN,
and a **live Monnify secret key** into `localStorage` and client-side JS.

None of that is carried over here, for three concrete reasons:

1. **A localStorage balance is not money.** Any visitor can open the console and
   set it to any figure. Presenting that as a customer balance is a false
   statement, and it is the first thing a compliance reviewer will test.
2. **A hardcoded admin credential is a back door**, not a login. It is identical
   for every visitor and cannot be revoked.
3. **A secret key in client code is a published key.** Anyone who loaded the page
   has it. Rotate any key that appeared in those builds.

If those two deployments are still live, take them down and rotate the Monnify
keys before doing anything else.

---

## 1. Where to put your licence details

Open `guard.js` and edit the `GP_LICENCES` object at the top. Every field you
leave as `''` renders as **"Pending publication"** across the whole site.

```js
global.GP_LICENCES = {
  group:   { cacNumber: '', incorporated: '' },
  bank:    { licenceType: '', licenceNumber: '', ndicNumber: '', status: 'pending' },
  trading: { licenceType: '', licenceNumber: '', status: 'pending' },
  mining:  { licenceType: '', licenceNumber: '', status: 'pending' },
  trademark: { applicationNumber: '', classes: '', status: 'pending' }
};
```

Set `status: 'active'` (or `'issued'`) only when the licence has actually been
granted — that switches the badge from **Pending** to **Issued** everywhere.

**Do not enter a number you have not been issued.** A false registration claim
is a criminal exposure under BOFIA 2020, the Investments and Securities Act and
the Cybercrimes Act, and it is trivially checked against the CBN, SEC and
Mining Cadastre registers.

---

## 2. Connecting real services

Open `app.js` and set the endpoints in `FEED`:

```js
var FEED = {
  bankBase:    '',   // banking core
  tradingBase: '',   // market data + order gateway
  miningBase:  '',   // site telemetry
  paymentsBase:''    // Monnify / Paystack / Flutterwave
};
```

Until a value is set, each page shows an honest **"not connected"** state
instead of invented balances or prices. That is intentional: a commercial
platform must never display fabricated financial data to a customer.

Every integration point is marked `// >>> API` in `app.js`.

---

## 3. Payments — the only safe architecture

Monnify (and Paystack/Flutterwave) must **never** be called from the browser
with a secret key. The correct flow:

1. Browser → your server: "I want to pay ₦X".
2. Your server → Monnify: create a transaction (secret key used **here only**).
3. Monnify returns a checkout URL → browser redirects to it.
4. Customer pays on Monnify's page.
5. Monnify → your server: webhook, signed with your secret hash.
6. **Your server verifies the signature**, then credits the ledger.
7. Browser is told the result — but the browser is never the source of truth.

Never trust a client-side "payment successful" message. Anyone can fake it.

The `payment4.html` file you uploaded had live-looking Monnify keys embedded in
client-side code. **Rotate those keys immediately** in the Monnify dashboard —
anyone who has seen that file can use them.

---

## 4. What the code protection does and does not do

`console.ninja.js` + `guard.js` provide:

- **Domain lock** — set `ALLOWED_HOSTS` in `guard.js` before launch. The build
  refuses to render on any other host.
- **Session gate** — division pages require arrival via the cover page.
- **Devtools deterrence** — a gentle notice, no data destruction.
- **Integrity beacon** — flags injected scripts and a stripped shell.
- **Frozen registry** — console edits cannot fake a licence number.

**This is deterrence, not security.** Any JavaScript delivered to a browser can
be read and modified by whoever receives it. There is no client-side technique
that changes this. Real protection is server-side:

- authentication and session tokens
- authorisation on every request
- balances and ledger entries
- order matching and fills
- payment confirmation and webhook signatures
- KYC/AML checks and transaction limits

If the business logic lives only in the browser, it is not protected — it is
merely inconvenient to copy.

---

## 5. Before going live

- [ ] CAC incorporation complete; number entered in `GP_LICENCES.group`
- [ ] Correct licence held for each division you actually operate
- [ ] Licence numbers entered and verified against the regulator's register
- [ ] `ALLOWED_HOSTS` set to your production domain
- [ ] Backend deployed; `FEED` endpoints configured over HTTPS
- [ ] Payment webhook signature verification implemented server-side
- [ ] Monnify keys rotated and moved out of all client files
- [ ] Terms, privacy and complaints procedure reviewed by a Nigerian lawyer
- [ ] AML/KYC programme in place before accepting any funds

---

© Global Pilgrim Group. Owner: Olawale Abdul-Ganiyu Adeshina. All rights reserved.
