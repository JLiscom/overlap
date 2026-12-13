// Composition root — the ONLY place that touches real globals (document,
// location, localStorage, crypto). Everything else is dependency injection:
// services are factories wired here, and the context object (ctx) is passed to
// every view.

import { qrcode } from '../vendor/qrcode-generator.js';
import { STORAGE_NAMESPACE, QR_ERROR_CORRECTION_LEVEL, KEYS } from './constants.js';
import { createLocalStorage } from './storage.js';
import { createHasher, createSalt } from './hasher.js';
import { createProfileService } from './services/profileService.js';
import { createEventService } from './services/eventService.js';
import { createSettingsService } from './services/settingsService.js';
import { createMatchService } from './services/matchService.js';
import { createTransferService } from './services/transferService.js';
import { createQrRenderer } from './services/qrRenderer.js';
import { createThemeController } from './services/themeController.js';
import { createRouter } from './router.js';
import { parseIncomingHash, buildShareUrl } from './payload.js';
import { eventWindowStatus, profileValidity } from './rules.js';
import { el } from './el.js';
import { header, section, notice, button, lockedScreen, unknownScreen } from './components.js';
import { home } from './views/home.js';
import { eventNew } from './views/eventEditor.js';
import { eventView } from './views/eventView.js';
import { eventProfile } from './views/eventProfile.js';
import { profileNew, profileEdit } from './views/profileEditor.js';
import { transfer } from './views/transfer.js';
import { settings } from './views/settings.js';

const VIEWS = {
  home,
  'profile-new': profileNew,
  'profile-edit': profileEdit,
  'event-new': eventNew,
  event: eventView,
  'event-profile': eventProfile,
  transfer,
  settings,
  'not-found': (ctx) => unknownScreen(ctx),
};

let booted = false;

export function boot(overrides = {}) {
  if (booted) return;
  booted = true;

  const win = overrides.win || globalThis.window;
  const doc = overrides.doc || globalThis.document;
  if (!win || !doc) return;

  const webcrypto = win.crypto && win.crypto.subtle && win.crypto.getRandomValues
    ? win.crypto
    : (globalThis.crypto && globalThis.crypto.subtle ? globalThis.crypto : null);
  const root = () => doc.getElementById('app') || doc.body;
  if (!webcrypto) {
    const r = root();
    if (r) r.replaceChildren(el('main', { class: 'screen' }, [
      section(null, [notice('Overlap needs Web Crypto (crypto.subtle). Serve it over HTTPS or localhost.', 'error')]),
    ]));
    return;
  }

  const now = overrides.now || (() => new Date());
  const newId = overrides.newId || (() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const newSalt = overrides.newSalt || (() => createSalt({ getRandomValues: (arr) => webcrypto.getRandomValues(arr) }));

  const storage = createLocalStorage({ win, namespace: STORAGE_NAMESPACE });
  const hasher = createHasher({ subtle: webcrypto.subtle, today: now });
  const profiles = createProfileService({ storage, newId, now });
  const events = createEventService({ storage, newId, newSalt, now });
  const settings = createSettingsService({ storage });
  const match = createMatchService({ hasher });
  const transferService = createTransferService({ storage });
  const qr = createQrRenderer({ factory: overrides.qrFactory || qrcode, errorCorrectionLevel: QR_ERROR_CORRECTION_LEVEL });
  const theme = createThemeController({ settings, win, doc });
  const router = createRouter({ win });

  const ctx = {
    win,
    doc,
    storage,
    settings,
    profiles,
    events,
    hasher,
    match,
    transfer: transferService,
    qr,
    theme,
    router,
    state: {
      selectedEventId: null,
      selectedProfileIds: null,
      compare: null,
      draftProfile: null,
      draftFor: null,
      eventDraft: null,
      eventDraftFor: null,
      transferRevealed: false,
      confirmClear: false,
      nameDraft: null,
      flash: null,
    },
    now,
    flash(message, kind) {
      ctx.state.flash = { message, kind };
    },
    shareUrl(payload) {
      return buildShareUrl(`${win.location.origin}${win.location.pathname}`, payload);
    },
    navigate(to) {
      const changed = router.navigate(to);
      if (!changed) render(); // same hash → no hashchange event; render directly
    },
    // Camera-less fallback: treat a pasted link exactly like a scanned one.
    ingestLink(value) {
      const str = String(value || '').trim();
      if (!str) return;
      const idx = str.indexOf('#i=');
      if (idx === -1) {
        ctx.flash('That does not look like an Overlap link.', 'error');
        render();
        return;
      }
      handleIncoming(str.slice(idx));
    },
    render,
  };

  let renderToken = 0;
  async function render() {
    const token = ++renderToken;
    // Purge expired events (and their salt) on every render/navigation.
    events.purgeExpired(now());
    const route = router.current();
    if (route.view === 'incoming') {
      handleIncoming();
      return;
    }
    let node;
    try {
      node = await VIEWS[route.view](ctx, route.params);
    } catch (err) {
      node = el('main', { class: 'screen' }, [
        header(ctx),
        section(null, [
          notice(`Something went wrong: ${err && err.message ? err.message : String(err)}`, 'error'),
          button('Back to home', { onClick: () => ctx.navigate('/') }),
        ]),
      ]);
    }
    if (token !== renderToken) return; // superseded by a newer render
    const r = root();
    if (!r) return;
    r.replaceChildren(node);
    theme.apply();
  }

  // Incoming payloads (#i=…) are intercepted before routing and handled here.
  // The hash argument defaults to the live location hash; pasted links are
  // ingested through ctx.ingestLink without touching the address bar.
  function handleIncoming(hash = win.location.hash) {
    const payload = parseIncomingHash(hash);
    if (win.location.hash.startsWith('#i=')) {
      try {
        win.history.replaceState(null, '', win.location.pathname + win.location.search);
      } catch { /* ignore */ }
    }
    if (!payload) {
      const r = root();
      if (r) r.replaceChildren(unknownScreen(ctx));
      return;
    }
    switch (payload.k) {
      case 'event': {
        const { event, isNew } = events.saveScanned(payload);
        ctx.state.selectedEventId = event.id;
        let target = '/';
        let message = isNew ? `Joined "${event.name || 'event'}"` : `Refreshed "${event.name || 'event'}"`;
        if (!event.useDefaults) {
          // Defaults off → the event is topic-specific: create an unselected
          // profile and prompt the participant to populate it.
          let profile = event.setupProfileId ? profiles.get(event.setupProfileId) : null;
          if (!profile) {
            profile = profiles.create({ name: `${event.name || 'Event'} — my topics`, eventId: event.id, topics: [] });
            events.update(event.id, { setupProfileId: profile.id });
          }
          target = `/event/${event.id}/profile/${profile.id}`;
          message = 'This event uses host topics only — pick yours to continue.';
        } else if (event.showNames && !event.myName) {
          target = `/event/${event.id}`;
          message = 'Names are collected at this event — add yours (or skip) to appear in match QRs.';
        }
        ctx.flash(message, 'info');
        ctx.navigate(target);
        break;
      }
      case 'match': {
        const event = events.get(payload.e);
        if (!event || eventWindowStatus(event, now()) === 'ended') {
          // Stranger with a photographed QR / expired event → no salt, nothing to compare.
          const r = root();
          if (r) r.replaceChildren(lockedScreen(ctx,
            'This match code belongs to an event that is not on this device — or it ended and was purged. Ask someone at the event to share the event setup QR first.'));
          return;
        }
        storage.setSession(KEYS.pending, payload);
        ctx.state.selectedEventId = payload.e;
        const def = profiles.ensureDefault();
        ctx.state.compare = {
          stage: 'incoming',
          payload,
          selectedProfileIds: profileValidity(def, event).valid ? [def.id] : [],
          result: null,
          svg: null,
          url: null,
          topics: null,
        };
        ctx.navigate(`/event/${payload.e}`);
        break;
      }
      case 'transfer': {
        storage.setSession(KEYS.pending, payload);
        ctx.navigate('/transfer');
        break;
      }
      default:
        break;
    }
  }

  theme.apply();
  theme.watch(); // re-apply when the system theme changes
  router.onChange(() => { render(); });

  if (win.location.hash.startsWith('#i=')) handleIncoming();
  else render();

  // Relative path → works from any subpath (e.g. https://user.github.io/overlap/).
  if (!overrides.skipSw && 'serviceWorker' in win.navigator) {
    try {
      win.navigator.serviceWorker.register('sw.js').catch(() => {});
    } catch { /* ignore */ }
  }
}

// Auto-boot in a browser (and in jsdom smoke tests, where globals are assigned
// before import). Set __OVERLAP_NO_AUTOBOOT to suppress.
if (typeof window !== 'undefined' && typeof document !== 'undefined' && !globalThis.__OVERLAP_NO_AUTOBOOT) {
  boot();
}