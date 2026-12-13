// Single source of truth for constants used across the app.

export const APP_TITLE = 'Overlap';

// Storage — namespace `overlap.*`. Renaming the namespace wipes old data
// (acceptable; documented in README).
export const STORAGE_NAMESPACE = 'overlap';
export const KEYS = {
  profiles: 'profiles', // -> overlap.profiles
  events: 'events', // -> overlap.events
  settings: 'settings', // -> overlap.settings
  pending: 'pending', // -> sessionStorage overlap.pending (last incoming payload)
};

export const SETTINGS_DEFAULTS = Object.freeze({ theme: 'auto' });
export const THEME_OPTIONS = ['auto', 'light', 'dark'];

// LCD results always show the top 3 shared topics — not user-configurable.
export const LCD_SHOW_COUNT = 3;

// QR color coding — event setup QRs black, match QRs green (yellow when a name
// rides in the payload), transfer QRs red.
export const QR_COLORS = Object.freeze({
  event: '#000000',
  match: '#16a34a',
  matchWithName: '#eab308',
  transfer: '#dc2626',
});

// Payload mechanics: everything travels in the URL fragment (#i=<base64url(JSON)>).
export const PAYLOAD_FRAGMENT_PREFIX = '#i=';
export const PAYLOAD_KINDS = Object.freeze(['event', 'match', 'transfer']);

export const HASH_HEX_LENGTH = 16; // 64 bits of SHA-256
export const SALT_BYTES = 16; // 128-bit salt
export const SALT_HEX_LENGTH = SALT_BYTES * 2;

export const QR_ERROR_CORRECTION_LEVEL = 'M';
export const CUSTOM_FALLBACK_ICON = '🏷️';

export const MODES = Object.freeze({ MATCH: 'match', LCD: 'lcd' });

// Service worker cache name. BUMP on every deploy-affecting change so clients
// deterministically refresh (a hard refresh may be needed once after deploy).
// Keep in sync with sw.js (the classic service worker cannot import modules).
export const CACHE_NAME = 'overlap-v16';