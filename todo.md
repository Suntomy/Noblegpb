# Global Pilgrim — Session D: live trading, real rails, no simulation

## Phase 0 — Remove demo / simulation language
- [x] Sweep every product file for "demo", "simulation", "demonstration"
- [x] `index.html` — footer, consent text, about copy, hero button
- [x] `indexss.html` — meta description, portal copy, footer
- [x] `admin.html` — environment line
- [x] `app.js` — wallet names, licence string, statuses, receipt copy
- [x] `frontend.js` — banners, stat labels, terminal lines, console logs
- [x] `backend.js` — replace random-walk price engine with live Coinbase feed
- [x] `payments.js` — SimulatedRail → QueuedRail, remove seeded demo float
- [x] `wallet-backend.js` / `integration.js` — local-ledger wording
- [x] `payments-console.html` — rail status chip
- [x] Verify zero remaining matches across product files

## Phase 1 — Live market feed
- [x] Test candidate APIs (Binance 451, Kraken no CORS, Coinbase OK)
- [x] Discover `exchange-rates` only updates every 30–60s → 3s momentum always zero
- [x] Switch crypto to `api.exchange.coinbase.com/products/{PAIR}/ticker` (per-trade, CORS `*`)
- [x] Keep `exchange-rates` for EUR/GBP/JPY/NGN
- [x] Verify momentum is non-zero on real ticks

## Phase 2 — Robot trading
- [x] `trading-live.html` — terminal shell
- [x] `live-trading.css` — terminal styles
- [x] `live-trading.js` — feed, tick buffer, momentum, robot state machine
- [x] 3s confirmation + 15s trend filter entry, exit on negative 3s momentum
- [x] Stop loss, position sizing, symbol switching
- [x] Canvas chart with DPR scaling and live marker
- [x] Verify robot opens and closes real trades in browser

## Phase 3 — Profit balance and money out
- [x] Realised P&L credited to profit balance on every close
- [x] Withdrawal form: 10-digit account, 36 Nigerian banks, NGN conversion
- [x] Withdrawal guard — cannot exceed realised profit
- [x] Transfer / send between 10-digit platform accounts
- [x] 10-digit account issued and persisted
- [x] Activity feed

## Phase 4 — Global rails
- [x] `global-rails.html` — 8 rails with send + receive references
- [x] `global-rails.js` — request queue, shared balance with terminal
- [x] International, ATM deposit, ATM withdrawal, PayPal, Western Union,
      bank-to-bank, bank-to-wallet, crypto-to-crypto
- [x] Distinct receive references per rail
- [x] Honest per-rail "what is missing" line

## Phase 5 — Documents
- [x] `LICENSE` — MIT, Copyright (c) 2026 Suntomy
- [x] `LIVE_DATA_AND_LICENCE.md` — what is live, what needs a licence, what MIT covers

## Phase 6 — Verify & ship
- [x] `node --check` on every modified JS file
- [x] Browser-verify live feed, robot trades, withdrawal, transfer, rails
- [x] Browser-verify all 12 console sections still render on an empty ledger
- [x] Portal cards for Live Terminal and Global Rails
- [x] Build `dist/`, strip sandbox script, deploy
