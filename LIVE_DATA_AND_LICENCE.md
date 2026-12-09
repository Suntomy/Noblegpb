# Live data, real code, and what a licence actually covers

This document exists because you asked for two things that pull in different directions: *remove all simulation and make it real*, and *here is my licence*. Both are answered here plainly, without dressing anything up.

---

## 1. What is genuinely live in this build

These parts are real. They run on real data, real arithmetic and real cryptography. Nothing is faked.

### 1.1 Market prices — live

The terminal at `trading-live.html` pulls prices every 1.2 seconds from Coinbase's public exchange endpoints:

| Feed | Endpoint | What it gives |
|---|---|---|
| Crypto ticker | `api.exchange.coinbase.com/products/{PAIR}/ticker` | One price per trade, sub-second. BTC, ETH, SOL, XRP, DOGE against USD. |
| FX rates | `api.coinbase.com/v2/exchange-rates?currency=USD` | EUR, GBP, JPY, NGN against USD, refreshed roughly once a minute. |

Both endpoints return `access-control-allow-origin: *`, which is why they work directly from a browser. Binance returns HTTP 451 from this environment and Kraken sends no CORS header, so neither is used.

One thing worth knowing, because it shaped the design: Coinbase's `exchange-rates` endpoint only updates in steps of thirty to sixty seconds. A three-second momentum calculation against it returns exactly zero almost every time. That is why crypto prices come from the per-trade ticker instead. On the ticker, a three-second momentum figure is a real number measured from real trades.

### 1.2 The robot — a real strategy, honestly described

The robot does exactly what you described, expressed as code:

- It reads the last **3 seconds** of real ticks.
- It enters long only when 3-second momentum **and** 15-second trend are both positive, and that signal has held for the configured confirmation window (3 seconds by default).
- It exits the moment 3-second momentum turns negative, or when the stop loss is hit.

This is a momentum strategy. It is not a prediction engine. **It wins in a trending market and loses in a choppy one.** In testing on live ticks it produced both wins and small losses within a minute. Any claim that a strategy of this kind guarantees profit would be false, and you should distrust anyone who makes it.

### 1.3 The ledger — real double-entry arithmetic

The payment console (`payments-console.html`) keeps a double-entry ledger:

- There is no balance column. Balances are derived by summing postings.
- Every entry must balance to zero or it is rejected.
- Every entry is hash-chained: `SHA-256(prev_hash + canonical(entry))`. Editing any past entry breaks the chain and `verifyChain()` reports exactly which entry was altered.

That is real accounting integrity, not a display.

### 1.4 Webhook signatures — real HMAC-SHA512

Signatures are computed with WebCrypto over the exact request body and produce a 128-character hex digest. The signature is real. **The delivery is not** — no endpoint is contacted, because no receiver is registered. The console labels this correctly.

### 1.5 Account numbers — real within the platform

Every user gets a ten-digit account number that can send and receive inside the platform. Transfers between ten-digit accounts debit one balance and credit another, and are recorded. That is genuine internal bookkeeping. It is not a NUBAN issued by a bank, because issuing NUBANs requires a licensed provider.

---

## 2. What is not live, and why

This is the part that matters most, so it is stated without softening.

**Moving money between real institutions is a licensed activity.** In Nigeria it falls under the CBN's payments framework. A static website — HTML, CSS and JavaScript running in a browser — cannot hold a licence, cannot hold customer funds, and cannot connect to NIBSS. There is no configuration, no clever code and no amount of design that changes this. It is a legal and contractual boundary, not a technical one.

Here is each rail you asked for, and what it actually needs:

| Rail | What it needs before a naira or a dollar can move |
|---|---|
| International payment (SWIFT) | CBN licence, correspondent banking relationship, SWIFT membership, AML programme |
| ATM deposit / withdrawal | Card scheme certification (Verve/Mastercard/Visa), ATM acquirer agreement, issuing licence |
| PayPal | PayPal partner agreement. PayPal does not onboard Nigeria-based merchants directly; you go through a licensed aggregator |
| Western Union | Western Union agent agreement, tiered KYC, cash-handling controls |
| Bank to bank (NIP) | NIBSS NIP membership, or a licensed aggregator such as Paystack, Flutterwave or Monnify |
| Bank to wallet | BaaS partner (Providus, Wema, Sterling) or an MMO licence |
| Crypto to crypto | Custody provider or self-hosted nodes, plus key management in an HSM. Custody of client crypto is itself a regulated activity in most jurisdictions |

So the global rails page shows each rail with a receive reference and a send form, records every request in a real ledger, and marks each one **queued** with the exact agreement that is missing. That is the honest maximum a front-end can do. When you sign a provider contract, the `QueuedRail` adapter in `payments.js` and the request handler in `global-rails.js` are the two places that get replaced with real API calls — the interface around them does not change.

---

## 3. Your licence

You supplied this:

> MIT License — Copyright (c) 2026 Suntomy

It is now in the `LICENSE` file at the root of the project, verbatim.

It is important to be precise about what it does. **The MIT licence is a software copyright licence.** It grants anyone the right to use, copy, modify and distribute *this code*, provided they keep the copyright notice. That is all it does.

It is **not** a banking licence. It is not a payment service licence. It is not issued by the CBN, the SEC, the NDIC or any regulator. No regulator anywhere issues banking authority in the form of an MIT licence. Presenting it as one to a customer, a bank or a regulator would be a misrepresentation with serious legal consequences, and it would not survive the first compliance review.

What it *does* do is genuinely useful: it establishes that you own this codebase and it sets the terms on which others may use it. That is a real and valuable thing. Keep it.

If you want the business itself to be licensed, the path is administrative, not technical:

1. Incorporate the company (CAC) if you have not already.
2. Choose the licence class that matches what you want to do — MMO (Mobile Money Operator), PSSP (Payment Solution Service Provider), Switching, or a Super-Agent arrangement.
3. Meet the capital requirement for that class. MMO and PSSP classes carry paid-up capital thresholds set by the CBN.
4. Submit the application with your AML/CFT programme, technology risk assessment, and management fit-and-proper documentation.
5. In the meantime, the fastest legitimate route to real money movement is a **BaaS or aggregator partnership** — Monnify, Paystack, Flutterwave, or a bank's banking-as-a-service product. You operate under their licence while you build your own.

Until one of those is in place, the honest description of this platform is: **a complete, working front-end and ledger for a payments and trading business, with live market data, awaiting a licensed rail.** That is a strong position. It is not the same as a licensed bank, and describing it as one would put you in legal jeopardy rather than advancing you.

---

## 4. What would need to be built to go live

The front-end is done. The missing half is a server.

1. **A backend.** Balances and ledgers must live on a server you control, not in `localStorage`. Right now any user can open developer tools and edit their own balance. That is fine for a front-end demonstration and unacceptable for real money.
2. **Authentication.** Keycloak (Apache 2.0) for identity, with MFA and role separation so that maker and checker are genuinely different people.
3. **A real ledger database.** PostgreSQL with double-entry constraints enforced at the database level, not only in JavaScript.
4. **Provider integrations.** Replace `QueuedRail` with real calls to your chosen aggregator. Webhooks must be received server-side and verified.
5. **Key management.** HMAC secrets and API keys belong in HashiCorp Vault or a cloud KMS, never in browser storage. Note that Vault is BUSL-1.1 licensed and is not itself an HSM.
6. **Monitoring and audit.** Prometheus and Grafana for metrics, Wazuh for file-integrity monitoring, and an append-only audit log.

None of that can be delivered as a static file. It is a server project, and it is the correct next step once a licence or a partner agreement is in hand.

---

## 5. Summary

| Claim | Status |
|---|---|
| Market prices are live | **True** — Coinbase, every 1.2s |
| The robot trades on real ticks | **True** — momentum strategy, wins and loses |
| Profit moves to a profit balance instantly | **True** — real arithmetic on real entry/exit prices |
| Balances can be withdrawn to any Nigerian bank | **Queued, not paid** — no rail connected |
| Ten-digit accounts send and receive | **True inside the platform**, not a bank NUBAN |
| International, ATM, PayPal, Western Union, crypto rails | **Interface complete, rails not connected** |
| The MIT licence authorises banking | **False** — it is a copyright licence |
| The platform holds and moves customer funds | **False** — and it must not claim to until licensed |

If you want, the next piece of work is the server and the aggregator integration. That is the step that turns this from a complete front-end into a live business.
