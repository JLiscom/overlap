// URL fragment payload mechanics. Everything travels in the fragment:
// `…/#i=<base64url(JSON)>` — the fragment keeps data out of server logs and
// camera apps preserve it. Base64url = UTF-8 → base64 → `-`/`_`, no padding.
// Payload kinds: event, match, transfer. Unknown/malformed → null (never a crash).

import { PAYLOAD_FRAGMENT_PREFIX, PAYLOAD_KINDS, MODES } from './constants.js';

export function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Url(str) {
  try {
    let b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function buildShareUrl(base, payload) {
  return `${base}${PAYLOAD_FRAGMENT_PREFIX}${encodeBase64Url(JSON.stringify(payload))}`;
}

// Parse a location hash like `#i=…` into a validated payload, or null.
export function parseIncomingHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith(PAYLOAD_FRAGMENT_PREFIX)) return null;
  const json = decodeBase64Url(hash.slice(PAYLOAD_FRAGMENT_PREFIX.length));
  if (json == null) return null;
  let payload;
  try {
    payload = JSON.parse(json);
  } catch {
    return null;
  }
  return validatePayload(payload);
}

export function validatePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  if (!PAYLOAD_KINDS.includes(payload.k)) return null;
  switch (payload.k) {
    case 'event':
      return decodeEventConfig(payload);
    case 'match': {
      if (typeof payload.e !== 'string' || !payload.e) return null;
      if (!Array.isArray(payload.t) || !payload.t.every((h) => typeof h === 'string')) return null;
      const out = { k: 'match', e: payload.e, t: payload.t };
      if (typeof payload.n === 'string' && payload.n) out.n = payload.n;
      return out;
    }
    case 'transfer': {
      const profiles = Array.isArray(payload.profiles) ? payload.profiles : [];
      const settings = payload.settings && typeof payload.settings === 'object' ? payload.settings : {};
      return { k: 'transfer', profiles, settings };
    }
    default:
      return null;
  }
}

// Event QR payload: carries the event config AND the event's secret salt.
export function buildEventPayload(event) {
  return {
    k: 'event',
    id: event.id,
    name: event.name || '',
    mode: event.mode === MODES.LCD ? MODES.LCD : MODES.MATCH,
    startsAt: event.startsAt || '',
    endsAt: event.endsAt || '',
    useDefaults: event.useDefaults !== false,
    customTopics: (event.customTopics || []).map((t) => ({ label: String(t.label ?? ''), icon: String(t.icon ?? '') })),
    freeText: event.freeText !== false,
    showNames: !!event.showNames,
    salt: event.salt,
  };
}

// Decode an incoming event payload, filling defaults (normalization).
// Requires id + salt — without the salt the ticket is meaningless.
export function decodeEventConfig(payload) {
  if (!payload || typeof payload.id !== 'string' || !payload.id) return null;
  if (typeof payload.salt !== 'string' || !payload.salt) return null;
  const customTopics = Array.isArray(payload.customTopics)
    ? payload.customTopics
        .filter((t) => t && typeof t.label === 'string' && t.label.trim())
        .map((t) => ({ label: t.label, icon: typeof t.icon === 'string' ? t.icon : '' }))
    : [];
  return {
    k: 'event',
    id: payload.id,
    name: typeof payload.name === 'string' ? payload.name : '',
    mode: payload.mode === MODES.LCD ? MODES.LCD : MODES.MATCH,
    startsAt: typeof payload.startsAt === 'string' ? payload.startsAt : '',
    endsAt: typeof payload.endsAt === 'string' ? payload.endsAt : '',
    useDefaults: payload.useDefaults !== false,
    customTopics,
    freeText: payload.freeText !== false,
    showNames: !!payload.showNames,
    salt: payload.salt,
  };
}

// Match QR payload: {e: eventId, t: [hashes], n?: name}. NEVER contains the
// salt (nor any date salt) — a device without the salt cannot compute anything.
export function buildMatchPayload({ eventId, hashes, name }) {
  const payload = { k: 'match', e: eventId, t: [...hashes] };
  if (name) payload.n = String(name);
  return payload;
}

// Transfer payload: plaintext by design (contrast with hashed match codes).
export function buildTransferPayload({ profiles, settings }) {
  return { k: 'transfer', profiles: profiles || [], settings: settings || {} };
}

export function payloadKind(payload) {
  return payload && typeof payload === 'object' ? payload.k || null : null;
}