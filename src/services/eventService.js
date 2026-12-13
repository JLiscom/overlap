// Events. Each event gets a unique random 128-bit salt at creation, injected
// via `newSalt`. Expired events (and their salt + linked profiles) are purged
// automatically — purge runs on app start and on every render/navigation.

import { MODES } from '../constants.js';
import { eventWindowStatus } from '../rules.js';

function normalizeCustomTopics(topics) {
  return (Array.isArray(topics) ? topics : [])
    .filter((t) => t && typeof t.label === 'string' && t.label.trim())
    .map((t) => ({ label: String(t.label), icon: typeof t.icon === 'string' ? t.icon : '' }));
}

export function createEventService({ storage, newId, newSalt, now }) {
  const clock = typeof now === 'function' ? now : () => new Date();

  function listAll() {
    const value = storage.get('events', []);
    return Array.isArray(value) ? value : [];
  }
  function saveAll(list) {
    storage.set('events', list);
  }

  function list() {
    return listAll();
  }

  function get(id) {
    return listAll().find((e) => e.id === id) || null;
  }

  function create(config = {}) {
    const event = {
      id: newId(),
      name: String(config.name || ''),
      mode: config.mode === MODES.LCD ? MODES.LCD : MODES.MATCH,
      startsAt: typeof config.startsAt === 'string' ? config.startsAt : '',
      endsAt: typeof config.endsAt === 'string' ? config.endsAt : '',
      useDefaults: config.useDefaults !== false,
      customTopics: normalizeCustomTopics(config.customTopics),
      freeText: config.freeText !== false,
      showNames: !!config.showNames,
      salt: newSalt(),
      myName: '',
      setupProfileId: null,
      createdAt: clock().toISOString(),
    };
    saveAll([...listAll(), event]);
    return event;
  }

  // Update host-controlled fields. The salt is immutable here (only re-scanning
  // the event QR replaces it); id/createdAt are never touched.
  function update(id, patch = {}) {
    const list = listAll();
    const index = list.findIndex((e) => e.id === id);
    if (index === -1) return null;
    const next = { ...list[index] };
    if (patch.name !== undefined) next.name = String(patch.name);
    if (patch.mode !== undefined) next.mode = patch.mode === MODES.LCD ? MODES.LCD : MODES.MATCH;
    if (patch.startsAt !== undefined) next.startsAt = typeof patch.startsAt === 'string' ? patch.startsAt : '';
    if (patch.endsAt !== undefined) next.endsAt = typeof patch.endsAt === 'string' ? patch.endsAt : '';
    if (patch.useDefaults !== undefined) next.useDefaults = patch.useDefaults !== false;
    if (patch.customTopics !== undefined) next.customTopics = normalizeCustomTopics(patch.customTopics);
    if (patch.freeText !== undefined) next.freeText = !!patch.freeText;
    if (patch.showNames !== undefined) next.showNames = !!patch.showNames;
    if (patch.myName !== undefined) next.myName = String(patch.myName || '');
    if (patch.setupProfileId !== undefined) next.setupProfileId = patch.setupProfileId || null;
    list[index] = next;
    saveAll(list);
    return next;
  }

  // Delete an event completely: the record (with its salt) and any profiles
  // linked to it, since those profiles are unusable without their event.
  function remove(id) {
    const list = listAll();
    const next = list.filter((e) => e.id !== id);
    if (next.length === list.length) return false;
    saveAll(next);
    const profiles = storage.get('profiles', []);
    if (Array.isArray(profiles)) {
      const kept = profiles.filter((p) => !p || !p.eventId || p.eventId !== id);
      if (kept.length !== profiles.length) storage.set('profiles', kept);
    }
    return true;
  }

  // Store a scanned event QR payload. Re-scanning preserves local fields
  // (myName, setupProfileId) but always adopts the fresh config + salt.
  function saveScanned(payload) {
    const existing = get(payload.id);
    const event = {
      id: payload.id,
      name: payload.name || '',
      mode: payload.mode === MODES.LCD ? MODES.LCD : MODES.MATCH,
      startsAt: payload.startsAt || '',
      endsAt: payload.endsAt || '',
      useDefaults: payload.useDefaults !== false,
      customTopics: normalizeCustomTopics(payload.customTopics),
      freeText: payload.freeText !== false,
      showNames: !!payload.showNames,
      salt: payload.salt,
      myName: existing ? existing.myName : '',
      setupProfileId: existing ? existing.setupProfileId : null,
      createdAt: existing ? existing.createdAt : clock().toISOString(),
    };
    const list = listAll();
    const index = existing ? list.findIndex((e) => e.id === existing.id) : -1;
    if (index === -1) list.push(event);
    else list[index] = event;
    saveAll(list);
    return { event, isNew: !existing };
  }

  function setMyName(id, name) {
    return update(id, { myName: name });
  }

  // Purge ended events: remove the event (and its salt), plus any profiles
  // linked to it. Open, future and unparseable-window events are kept.
  function purgeExpired(nowDate = clock()) {
    const list = listAll();
    const expired = list.filter((e) => eventWindowStatus(e, nowDate) === 'ended');
    if (expired.length === 0) return [];
    const expiredIds = new Set(expired.map((e) => e.id));
    saveAll(list.filter((e) => !expiredIds.has(e.id)));
    const profiles = storage.get('profiles', []);
    if (Array.isArray(profiles)) {
      const kept = profiles.filter((p) => !p || !p.eventId || !expiredIds.has(p.eventId));
      if (kept.length !== profiles.length) storage.set('profiles', kept);
    }
    return [...expiredIds];
  }

  return { list, get, create, update, remove, saveScanned, setMyName, purgeExpired };
}