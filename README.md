# Global Pilgrim Trader

**Owner:** Olawale Abdul-Ganiyu
**Contact:** adeganglobal@gmail.com | +2349030277275

---

## What this is

A front-end trading platform demonstration built with plain HTML, CSS and JavaScript.
There is no build step, no package manager and no server. All state lives in the
browser's `localStorage`, which means the platform is a working interface around a
simulated ledger — not a brokerage.

This matters, so it is stated plainly: **no real funds are held, moved or
settled anywhere in this codebase.** Balances, fills, profit and loss, payment
gateway responses and market prices are all generated locally. The build is
useful for demonstrating flow, layout and interaction. It is not suitable for
custody, execution or client money in its current form.

## Design

The interface was rebuilt around a single design system in `styles.css`. Every
page draws from the same tokens, so a change to the palette or type scale
propagates everywhere.

| Token group | Purpose |
|---|---|
| `--bg-900` … `--bg-700` | Layered navy surfaces |
| `--gold-300` … `--gold-600` | Accent, primary actions, focus rings |
| `--up` / `--down` / `--warn` / `--info` | Semantic state colour |
| `--ink` … `--ink-4` | Four-step text hierarchy |
| `--font-sans` / `--font-display` / `--font-mono` | Inter, Playfair Display, JetBrains Mono |
| `--r-sm` … `--r-pill` | Radius scale |
| `--sh-sm` … `--sh-gold` | Elevation scale |
| `--ease` / `--fast` / `--slow` | Motion scale |

The visual language is deliberately restrained: a deep navy ground, a warm gold
accent used sparingly, glass panels with a hairline border, and monospaced
numerals so that prices and balances align in columns. Nothing is animated that
does not need to move, and every animation is disabled under
`prefers-reduced-motion`.

## Pages

| File | Purpose |
|---|---|
| `index.html` | Marketing landing page, hero chart, live ticker, auth modals |
| `indexss.html` | Platform portal — a directory of every surface in the build |
| `trading.html` | Markets overview and instrument specifications |
| `bank.html` | Banking surfaces |
| `mining.html` | Mining operations |
| `payment.html` | Payment collection interface |
| `assistant.html` | Support surface |
| `login.html` | Standalone sign-in |
| `account.html` | Account profile |
| `admin.html` | Owner console |
| `regulatory.html` | Licence register and compliance disclosures |
| `test.html` | Integration harness |

## Scripts

| File | Purpose |
|---|---|
| `backend.js` | `Database` class, `GPTBackend` facade, localStorage persistence |
| `frontend.js` | Session handling, dashboard construction, trading actions |
| `admin.js` | Owner console rendering and event wiring |
| `auth.js` | Standalone authentication for the split pages |
| `app.js` | Shared page bootstrap |
| `wallet-backend.js` | Wallet and payment gateway simulation |
| `wallet-frontend.js` | Wallet UI (currently a copy of `admin.js`) |
| `integration.js` | Wallet ↔ trading integration simulation |

## The simulation boundary

Three things were deliberately changed during the redesign, because the earlier
version of this codebase overstated what it did:

1. **No seeded administrator password.** The owner account is created with
   `password: null` and `mustSetPassword: true`. It is claimed on first run via
   `GPTBackend.claimOwner(password)`, which enforces a minimum length. A
   hardcoded credential would have been identical on every deployment and could
   never be revoked.

2. **No profit bias in the robot.** The price walk is symmetric —
   `(Math.random() - 0.5) * 0.0020`. A simulated strategy engineered to win every
   cycle would misrepresent what trading is, and would be indefensible if shown
   to a prospective client as evidence of performance. Positions close on either
   `+2%` or `−2%`, and a winning close does not automatically reopen.

3. **Explicit labelling.** Every dashboard carries a `.sim-banner` stating that
   balances, fills and P&L are generated locally. `window.GPT_SIMULATION`,
   `window.GPB_SIMULATION` and `window.GPB_INTEGRATION_SIMULATION` are all set to
   `true`, and the console logs the environment on load.

The password helper in `backend.js` is Base64, not a hash. It exists only so the
demo does not store plaintext. A real deployment must hash server-side with
bcrypt, scrypt or Argon2 and must never send the digest to the browser.

## Running it

Because everything is static, any file server works:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/indexss.html` for the portal, or
`http://localhost:8000/index.html` for the landing page.

Opening the files directly with `file://` mostly works, but some browsers block
`localStorage` on that scheme, so a local server is recommended.

## First run

1. Open `index.html` and choose **Open account**.
2. Register a profile. New accounts are created with `status: 'pending'`.
3. Open `admin.html`. On a fresh browser storage the owner account has no
   password, so the console prompts you to claim it. Set a password of at least
   ten characters.
4. Approve the pending account from the owner console.
5. Sign in as the trader to reach the dashboard.

## Known limitations

- **No server.** Any user can edit `localStorage` and change their own balance.
  This is inherent to the architecture, not a bug to be patched.
- **No authentication.** Sessions are a JSON object in `localStorage`.
- **No real market data.** Prices are a random walk seeded at page load.
- **`wallet-frontend.js` is a duplicate of `admin.js`.** It expects admin DOM
  nodes and will throw if loaded on a page that lacks them; it is therefore not
  included by `test.html`.
- **Licences are not granted.** `regulatory.html` lists them as pending.

## Licence

Proprietary. © Global Pilgrim / Adegan Global Enterprise.
