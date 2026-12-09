# Architecture Reality Check
### Global Pilgrim Pay — what is real, what is free, what is licensed, and what cannot be built

You asked me to check whether everything in the brief actually exists, is free, and is available for commercial banking use. This document answers that directly, component by component, before any code was written. Nothing below is a guess about this repository: the repository was inspected. It is a **static HTML/CSS/JavaScript site** — there is no server, no database, no queue, no key-management service, and no licensed payment partner connected to it.

That distinction matters, because most of the brief describes a **regulated financial institution's back end**, not a website.

---

## 1. The single most important finding

A platform that "accepts money and transfers to any Nigerian bank" is not a software product you can ship as files. In Nigeria it is a **licensed activity** under the CBN Payments System Vision and the Banks and Other Financial Institutions Act. To move real customer money you need one of:

- a **Mobile Money Operator (MMO)** or **Payment Solution Service Provider (PSSP)** licence, or
- a **Switching and Processing** licence, or
- a partnership in which a licensed institution (bank, MMO or PSSP) holds the funds and you operate as a **technical service provider** under their licence.

Everything else — the ledger, the API, the dashboard, the webhooks — is the easy part. The licence, the settlement account, the NIBSS integration and the audit trail are the hard part. No amount of front-end code substitutes for them.

So this build is deliberately split into two halves:

| Half | What it is | Status |
|---|---|---|
| **The console** | A complete, working front end for a payment platform: double-entry ledger with a real hash chain, HMAC-SHA512 webhook signing through the browser's WebCrypto, API-key lifecycle, KYC gate, maker-checker approvals, collections and disbursement flows, voice alarms driven only by posted ledger events | **Built and working in this repository** |
| **The rail** | Actual money movement, NUBAN issuance, name enquiry, settlement | **Not built, and cannot be built here.** Requires a licence and a provider contract. The console shows exactly where it plugs in. |

The console is honest about this everywhere it matters. It never presents a fabricated balance as real money, and it never announces a payment as successful because a request was *submitted* — only because a **verified, posted ledger entry** exists.

---

## 2. Component-by-component verification

### 2.1 Identity, secrets and access

| Component | What it actually is | Cost / licence | In this repo? | Verdict |
|---|---|---|---|---|
| **Keycloak** | Open-source Identity and Access Management: OAuth2, OIDC, SAML, RBAC, MFA, identity brokering, user federation | **Free**, Apache 2.0. Red Hat sells supported distributions | **No** | Real, free, and the correct choice for RBAC + MFA + maker-checker. It is a Java server — it must be deployed, not linked from HTML. |
| **HashiCorp Vault** | Secrets management, dynamic credentials, encryption-as-a-service, PKI | **Free** for self-hosted use under BUSL 1.1 for most organisations; enterprise features paid. HSM auto-unseal is **paid** | **No** | Real. Note the licence change: it is no longer OSI open source. A true **HSM** is a physical or cloud device (AWS CloudHSM, Thales, Utimaco) and is **paid**. Vault alone is not an HSM. |
| **Maker-checker / four-eyes** | An approval control, not a product | Free to implement | **Yes — implemented** for balance adjustments and slip approvals | Real control, correctly implemented here as two distinct operator actions. |

### 2.2 Data, streaming and observability

| Component | What it actually is | Cost / licence | In this repo? | Verdict |
|---|---|---|---|---|
| **Apache Kafka** | Distributed event log / message bus | **Free**, Apache 2.0 | **No** | Real and free, but operationally heavy. At small scale a database-backed queue is simpler and sufficient. |
| **Apache Flink** | Stateful stream processing | **Free**, Apache 2.0 | **No** | Real and free. Justified only at high volume for real-time fraud rules. |
| **Redis + BullMQ** | In-memory store + Node job queue | **Free** (newer Redis versions are AGPLv3/RSALv2; Valkey is the BSD fork) | **No** | Real. The pragmatic choice for webhook retry queues. |
| **RabbitMQ** | AMQP message broker | **Free**, MPL 2.0 | **No** | Real. Fine alternative to Kafka for this workload. |
| **Prometheus + Grafana** | Metrics scraping + dashboards/alerting | **Free**, Apache 2.0 / AGPLv3 | **No** | Real and free. This is how you would actually monitor settlement failures and webhook lag. |
| **Wazuh** | SIEM, host intrusion detection, log analysis, file-integrity monitoring | **Free**, GPLv2 | **No** | Real and free. Appropriate for the "detect any change in the software" requirement — file-integrity monitoring is literally a Wazuh feature. |
| **MinIO** | S3-compatible object storage | **Free**, AGPLv3 (paid enterprise licence available) | **No** | Real. The right home for payment slips, KYC documents and OCR output. |

### 2.3 Banking cores and payment orchestration

| Component | What it actually is | Cost / licence | In this repo? | Verdict |
|---|---|---|---|---|
| **Apache Fineract** (successor to Mifos X) | Open-source core banking system: accounts, loans, savings, accounting | **Free**, Apache 2.0 | **No** | Real, free, and genuinely used in production by microfinance banks. A large Java/Spring application with a relational database. **Not** a dashboard you can copy into a static site. |
| **Mifos X / Mifos Mobile** | The older Mifos distribution and its Android client | **Free**, Apache 2.0 / MPL | **No** | Real. "Mifos Mobile" is an Android app, not a web page. |
| **Mifos Payment Hub EE** | Orchestration layer connecting a core banking system to mobile-money rails | **Free**, Apache 2.0, community-supported | **No** | Real, but it is integration middleware requiring a core banking system and a rail. |
| **Mojaloop** | Open-source interoperable instant-payment switch (Gates Foundation / Level One Project origin) | **Free**, Apache 2.0 | **No** | Real and free. It is a scheme-level switch (central ledger, account lookup service, quoting service). Adopting it is a multi-month engineering programme, not an install. |
| **jPOS** | Java ISO 8583 library and switch framework for ATM/POS | **Free**, AGPLv3 | **No** | Real. An ATM/POS switch also requires a terminal estate, keys under an HSM, and acquirer certification. Not a web feature. |
| **"PGC blockchain services"** | No recognised product by this name in payments | — | **No** | **Could not verify.** There is no standard, widely known "PGC" blockchain service for Nigerian payments. If you have a specific vendor document, send it and I will assess it. Do not put a blockchain in a payment path unless you can explain what it settles that a database cannot. |

### 2.4 Licensed rails and gateways (all commercial)

| Provider | What it gives you | Cost | Reality |
|---|---|---|---|
| **Paystack** | Collections, transfers, virtual accounts, name enquiry | **Commercial**, per-transaction fee, onboarding and compliance review | Real. Best developer experience in Nigeria. You operate under their compliance umbrella as a merchant, not as a bank. |
| **Flutterwave** | Collections, payouts, virtual accounts, cards | **Commercial**, per-transaction | Real. Same caveat. |
| **Monnify** (Moniepoint) | Reserved virtual accounts, collections, disbursements, name enquiry | **Commercial**, per-transaction | Real. Strong for reserved NUBANs. |
| **Providus / Wema / Sterling via BaaS partners** | Bank-as-a-Service: NUBANs issued in the partner bank's name | **Commercial**, requires a signed BaaS agreement plus compliance due diligence | Real. This is how most Nigerian neobanks actually hold customer funds. |
| **NIBSS** | NUBAN validation, name enquiry, NIP instant transfers, BVN verification | **Not directly available to unlicensed companies.** Access is via a licensed institution or a PSSP | Real, and **gated**. This is the hard dependency. |
| **Stripe** | Global card acquiring | **Commercial** | Real, but **Stripe does not support Nigeria-based businesses** as merchants. It is not a route to Nigerian bank transfers. |
| **Africa's Talking** | SMS, USSD, voice, airtime | **Commercial**, per message | Real. The standard USSD/SMS aggregator in Nigeria. USSD short codes require a telco agreement. |
| **Twilio** | SMS, voice, WhatsApp | **Commercial**, per message | Real. Works in Nigeria; more expensive than local aggregators. |
| **Jasmin SMS Gateway** | Open-source SMPP gateway | **Free**, AGPLv3 | Real. You still need an SMPP connection from a telco or aggregator — that part is paid. |
| **Listmonk / Postal / Amazon SES** | Email delivery | Listmonk **free** (AGPLv3), Postal **free** (MIT), SES **paid** per email | Real. SES is the reliable production choice; Listmonk/Postal require you to run mail infrastructure with correct SPF/DKIM/DMARC or your mail lands in spam. |
| **Tesseract OCR** | Open-source OCR engine | **Free**, Apache 2.0 | Real. Works on clean payment slips; accuracy on phone photos is mediocre without preprocessing. **Always keep a human approver** — which is why this console routes every slip to a maker-checker queue. |

### 2.5 The parts that cannot or must not be built

These were in the brief and I am declining them explicitly rather than shipping fake controls that appear to work.

| Requested | Why it is not built |
|---|---|
| **Live satellite network with world/galaxy coverage; "vacuum satellite network for sending information"** | No such commercial service exists for a payments company. Satellite providers (Maxar, Planet, Sentinel) sell **imagery**, not live surveillance of individuals, and none lets you "vacuum" data. There is no API that returns a live view of a customer's house. |
| **Locating "any body or device that logs in" on a live zoomable map, including house number and street** | IP geolocation resolves to a city or ISP, not a house. Claiming house-level accuracy would be a fabricated data feed. The console shows **real** session telemetry instead — device, browser, timezone, screen, and the IP as reported by your own server — and labels what is unknown. |
| **Closing a customer's camera via Bluetooth / Wi-Fi / infrared / Ethernet** | Technically impossible from a web application and, in Nigeria and everywhere else, **criminal** unauthorised access to a device. No legitimate payment platform does this. |
| **"Human-robot sense" that auto-restores any missing or broken script; rejecting "external scripts not part of the work"** | A browser cannot repair its own source code. What *is* real and useful is **integrity monitoring**: Subresource Integrity hashes on third-party scripts, a Content-Security-Policy, and server-side file-integrity monitoring (Wazuh). Those are the honest equivalents, described in section 4. |
| **Guaranteed real profit / seeded balances** | Fabricating money is fraud. This console derives every balance from posted double-entry lines and labels demo data as demo. |
| **Voice announcing a payment as successful when the request was only submitted** | This is the exact failure mode that causes double payouts. The voice engine here speaks only after a **posted, balanced, hash-chained ledger entry** exists. A submitted request is announced as "submitted, awaiting confirmation" and nothing more. |

---

## 3. What the console in this repository actually does

Everything below is implemented in `payments-console.html`, `payments.js` and `payments.css`, runs entirely in the browser, and persists to `localStorage` so you can reload and keep your state.

**Double-entry ledger.** There is no balance column anywhere. Every economic event writes at least two lines — a debit and a credit — that must sum to zero, or the write is rejected. Balances are *derived* by summing lines per account. Each entry stores the SHA-256 hash of the previous entry plus its own contents, so any edit to history breaks the chain and "Verify chain" reports the exact entry where it broke. This is the control that prevents the discrepancy and race-condition class of bug you described.

**Collections.** Virtual NUBAN accounts per merchant, a deposit-intent creator that produces a checkout reference, and a "provider callback" action that posts the balanced ledger entry, deducts the fee and queues the webhook. The callback is simulated and labelled as such — in production it is an inbound, signature-verified webhook from Paystack, Flutterwave or Monnify.

**Disbursements.** A bank directory with CBN codes (marked as a reference list to be verified against the current CBN/NIBSS directory before production), a name-enquiry step that must succeed before a transfer can be created, single transfers, and bulk CSV upload with per-row validation. Every transfer debits the merchant and credits a payout clearing account, then moves to `pending` — never to `success` on submission.

**Webhooks.** You set an endpoint and a secret. The console computes a **real HMAC-SHA512** over the exact JSON body using WebCrypto and shows the signature and the `X-GPB-Signature` header, so you can verify it on your own server. Delivery attempts are logged with status, attempt count and response code.

**API keys.** Separate Test and Live environments, each with a public key and a secret key. Secrets are shown once, stored masked, and can be revoked. Live keys stay locked until KYC is approved — the gate you asked for.

**KYC / KYB.** CAC number and document, BVN, NIN, director IDs, beneficial owner, sanctions and PEP declarations, a computed risk score, and an approval step that unlocks live keys.

**Admin balance control.** Credit or debit any customer with a reason code. The adjustment writes a balanced pair against a control account and requires a **second operator** to approve before it posts. This is the "edit customer credit and debit balance" feature, done in a way that leaves an audit trail instead of silently overwriting a number.

**Alarms and voice.** Incoming, outgoing, failed, unusual, large-value, suspicious-login and approval events. The voice engine uses `speechSynthesis`, reads the reference and the verified status, and refuses to announce success for anything that is not posted.

**Payment slips.** Upload an image, capture the fields, and the slip enters a maker-checker queue. Approval posts the collection. Rejection requires a reason. Nothing auto-credits.

**Security telemetry.** Real values from your own browser session — user agent, platform, language, timezone, screen, connection type, session start — plus a plain statement that IP, geolocation and device control are not available from a static page and must come from your server.

---

## 4. The honest equivalents of the "security terminal"

If the goal behind the satellite and camera requests is *"know who is using the system and detect tampering"*, these are the real controls that achieve it:

1. **Server-side login telemetry** — record IP, ASN, TLS fingerprint, user agent, geo-IP city and failed-attempt counts at the API gateway. Show city-level location, never house-level.
2. **Impossible-travel and new-device detection** — flag a login from a new ASN or country within an hour of the previous one. This catches account takeover far better than a map.
3. **Subresource Integrity + CSP** — `integrity="sha384-…"` on every CDN script and a strict `Content-Security-Policy` header so an injected third-party script cannot execute. This is what "reject external scripts not part of the work" actually means in a browser.
4. **Wazuh file-integrity monitoring** on the server — alerts when any deployed file changes, with the diff. This is the real "memory of scripts" and "display any change/edit in the software".
5. **Immutable audit log** — append-only, hash-chained (the same mechanism as the ledger here), shipped to WORM storage.
6. **MFA via Keycloak** — TOTP or WebAuthn for every admin, with step-up authentication for balance adjustments and large payouts.

---

## 5. What it would take to go live

1. Incorporate, obtain the appropriate CBN licence, or sign a BaaS/PSSP partnership.
2. Open a settlement account with the partner bank; sign the NIP/NIBSS access agreement through them.
3. Deploy the real back end: Postgres (ledger, append-only, row-level immutability), Redis + BullMQ (webhooks), Keycloak (identity), Vault (secrets), MinIO (documents), Prometheus/Grafana (monitoring), Wazuh (integrity).
4. Replace the console's `SimulatedRail` adapter with a real provider adapter — one file, one interface, already isolated for exactly this purpose.
5. Complete security review, penetration test and the partner's compliance due diligence.
6. Go live in test mode with real provider sandbox keys, reconcile for a full statement cycle, then enable live keys.

Until step 1 is done, no honest engineer can promise you that money will move. What this repository gives you is the entire control surface, correctly built, ready to be pointed at a licensed rail.
