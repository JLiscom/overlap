# Overlap

An offline-capable PWA that speeds up human connection at live events (speed dating, mixers, corporate events, game nights). Two people exchange QR codes: each code carries **salted hashes** of their interests, so the app reveals **common interests** without ever exposing raw topics.

**Core promise: matches only happen in the context of an event.** An event has a secret salt distributed only through the event QR code. Scan the event QR to join; scan each other's match QRs to compare. No backend, no accounts, no network calls after load.

## Quick start

```sh
npm install        # dev-only deps (qrcode-generator for vendoring, jsdom for tests)
npm run vendor     # sync vendor/qrcode-generator.js from node_modules (pinned version)
npm run icons      # regenerate the Venn-diagram PNG icons (dependency-free)
npm run serve      # dependency-free static dev server → http://localhost:8080/
npm test           # node --test over tests/*.test.js (unit + integration + jsdom DOM smoke)
```

The app itself is pure static files — `npm run serve` is all you need to host it. `crypto.subtle` requires a secure context, so serve over `localhost` or HTTPS (GitHub Pages qualifies).

## How it works

- **Event setup QR (black)** — the ticket. Carries the event config *and* the event's secret 128-bit salt. Only people who scan it receive the salt.
- **Match QR (green, yellow when a name is included)** — `{e: eventId, t: [hashes], n?: name}`. Hashes are SHA-256 over `normalizedTopic + salt`, truncated to 16 hex chars. **The salt never travels inside a match QR**, so strangers and late scanners literally cannot compute a comparison — they get the locked screen and are instructed to scan the event setup QR.
- **Normal mode** — shows common interests. Zero common interests is a feature, not an error ("that is a conversation starter!").
- **LCD mode (Least common denominator)** — participants rank their topics (order = preference, rank 1 = highest priority). For each shared topic the positions are added together: `sum = myRank + theirRank`, and results are sorted **least to greatest** — the smallest sum is the strongest match (a topic both people ranked 1st sums to 2, the best possible result). Ties break by spread ascending (closer agreement first), then label. Results always show the top 3 shared topics — the count is a fixed constant, not user-configurable.
- **Transfer QR (red)** — settings → "Show transfer QR". Plaintext `{kind:'transfer', profiles, settings}` **by design** (the loud contrast with hashed match codes), only between your own devices, behind an explicit "Are you sure this is not for matches?" confirmation. Import replaces all data on the target device.
- **Profiles** — independent of events; reusable at any event that allows default topics, or linked to a specific event. Profiles are always edited in their own view (the Edit button on the card) — never inline. Topic order is the preference ranking; reorder there with the ▲/▼ buttons or by dragging the ⠿ handle (Pointer Events, works on touch and mouse). Profiles linked to a different event are simply not listed at other events. If an event disallows some of a profile's topics (e.g., free text off), the valid topics are still sent and the profile card warns that the others will not be sent — only when nothing is allowed is the profile blocked. Normal events stack profiles additively; LCD events match with a single profile (and can copy an existing one into the event).
- **Names** — optional per event (`showNames`). The name rides in match QRs (`n`, plaintext — names are meant to be seen). Generation without a saved name is allowed; the QR simply omits `n`.
- **Expiry** — events have local start/end times. Once the end time passes, comparisons are blocked and the event's data + salt are purged automatically (purge runs on app start and every render/navigation). Scanning an old code then shows the locked screen.
- **Window is required** — host-created events always have a window, entered with native datetime-local pickers (display follows the device locale; values are stored as ISO 8601 `yyyy-mm-ddThh:mm`). Defaults are today midnight → today 23:59; there is no "open / no times" option for host-created events. (Events joined via a scanned QR may still carry blank times from older payloads — those stay open.)
- **Event lifecycle** — events cannot be edited after creation (delete and recreate instead). Deleting an event removes its record, its secret salt, and any profiles linked to it from the device (two-step confirmation, no undo). QR codes are shown inline on the home and event screens — there are no dedicated QR sub-panel routes.
- **Camera-less fallback** — paste any shared link into the home "No camera? Paste a link" box; it is handled exactly like scanning it.

## Architecture notes

- **No backend.** All state lives in browser storage under the `overlap.*` namespace (`overlap.profiles`, `overlap.events`, `overlap.settings`, plus sessionStorage `overlap.pending` for a resumable incoming comparison). Renaming the namespace wipes old data. "Clear all data" wipes the namespace; the empty default profile is then re-created automatically on the next home render (it holds no personal data until you pick topics).
- **Pure JS ES modules**, no framework. `src/app.js` is the only place that touches real globals; everything else is dependency injection (storage, crypto, clock, DOM, ids, salts, QR factory) wired in the composition root.
- **One normalize path** (NFKC → strip zero-width/invisible → strip whitespace → uppercase) and **one hash path** for everything. Icons never participate in hashing or matching.
- **Hash-based routing** (`#/…`) so GitHub Pages needs no server rewrites. Everything travels in the URL fragment (`#i=<base64url(JSON)>`), keeping data out of server logs. The app runs from any subpath — all asset/payload URLs derive from `location.origin + location.pathname`.
- **QR scanning is the phone's job** — no scanning library. The QR encodes a URL; the camera opens it; the app reads the fragment.
- **QR generation** uses the vendored `qrcode-generator` (see `vendor/PROVENANCE.md` for exact version, source path and SHA-256). Dev dependencies are never needed at runtime.

## Service worker & deploys

`sw.js` precaches the full app shell, serves same-origin GETs stale-while-revalidate, and falls back to the cached `index.html` for navigations when offline. The cache name (`overlap-v1`) **must be bumped on every deploy-affecting change** so clients deterministically refresh — after a deploy, a hard refresh may be needed once (v1 users saw stale builds; this is the documented fix). The precache list in `sw.js` covers every runtime file; add new files there and bump the version. `.github/workflows/deploy.yml` automates deploys: on every push to `main` it runs the test suite, stages the runtime files, rewrites the cache name in the deployed copy to the short commit SHA (`overlap-<sha>`), and publishes to GitHub Pages — so the bump happens automatically and `sw.js`/`src/constants.js` in the repo need no manual version edits.

## Privacy (honest limits)

Raw topics never leave the device inside a match/event code; only the explicitly-confirmed red transfer QR moves plaintext, and only between your own devices. Hashes + attendance-gated salt protect against **casual** reading — not against a determined offline attacker who possesses both the QR and a device copy. There are no accounts, no analytics, and no network calls at runtime.

## Tests

`npm test` runs `node --test` over `tests/*.test.js` (each file in its own process). Tests are deliberately **not DRY**: every file builds its own inline fixtures and in-memory storage fakes so a change to one test cannot affect another. jsdom is a dev-only dependency used solely by the three DOM smoke files (`dom-a`, `dom-b`, `dom-c`), which seed their own `overlap.*` localStorage fixtures.