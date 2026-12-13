// Profiles are independent of events: a profile can be linked to an event or be
// based on the default topics (reusable at many events). Topic order is the
// preference ranking (1 = most preferred) — that is what LCD mode uses.

import { normalizeTopic, topicLabel } from '../normalize.js';
import { findCatalogTopic, iconForTopic, isSensitiveTopic } from '../catalog.js';
import { CUSTOM_FALLBACK_ICON } from '../constants.js';

function inferTopic(input) {
  // Accept strings or descriptors; produce a stored descriptor {label, icon, kind, sensitive}.
  const label = topicLabel(input).trim();
  if (!label) return null;
  const kind = input && input.kind ? input.kind : null;
  const catalog = findCatalogTopic(label);
  const resolvedKind = kind || (catalog ? 'preset' : 'custom');
  const icon = input && input.icon && String(input.icon).trim()
    ? String(input.icon).trim()
    : resolvedKind === 'preset' && catalog
      ? catalog.icon
      : '';
  return { label, icon, kind: resolvedKind, sensitive: isSensitiveTopic({ label, kind: resolvedKind }) };
}

export function createProfileService({ storage, newId, now }) {
  const clock = typeof now === 'function' ? now : () => new Date();

  function listAll() {
    const value = storage.get('profiles', []);
    return Array.isArray(value) ? value : [];
  }
  function saveAll(list) {
    storage.set('profiles', list);
  }

  function list() {
    return listAll();
  }

  function get(id) {
    return listAll().find((p) => p.id === id) || null;
  }

  function create({ name = '', topics = [], eventId = null, isDefault = false } = {}) {
    const profile = {
      id: newId(),
      name: String(name || ''),
      isDefault: !!isDefault,
      eventId: eventId || null,
      topics: topics.map(inferTopic).filter(Boolean),
      createdAt: clock().toISOString(),
    };
    saveAll([...listAll(), profile]);
    return profile;
  }

  // The default profile always exists; it is the reusable, event-independent one.
  function ensureDefault() {
    const existing = listAll().find((p) => p.isDefault);
    if (existing) return existing;
    return create({ name: 'My interests', isDefault: true });
  }

  function update(id, patch) {
    const list = listAll();
    const index = list.findIndex((p) => p.id === id);
    if (index === -1) return null;
    const next = { ...list[index] };
    if (patch.name !== undefined) next.name = String(patch.name);
    if (Array.isArray(patch.topics)) next.topics = patch.topics.map(inferTopic).filter(Boolean);
    if (patch.eventId !== undefined) next.eventId = patch.eventId || null;
    list[index] = next;
    saveAll(list);
    return next;
  }

  function addTopic(id, topic) {
    const descriptor = inferTopic(topic);
    if (!descriptor) return get(id);
    const list = listAll();
    const index = list.findIndex((p) => p.id === id);
    if (index === -1) return null;
    const profile = { ...list[index], topics: [...(list[index].topics || [])] };
    const normalized = normalizeTopic(descriptor.label);
    // Dedupe: a topic already in the profile is never added twice.
    if (profile.topics.some((t) => normalizeTopic(t.label) === normalized)) {
      saveAll(list);
      return profile;
    }
    profile.topics.push(descriptor);
    list[index] = profile;
    saveAll(list);
    return profile;
  }

  function removeTopic(id, index) {
    const list = listAll();
    const profileIndex = list.findIndex((p) => p.id === id);
    if (profileIndex === -1) return null;
    const profile = { ...list[profileIndex], topics: [...(list[profileIndex].topics || [])] };
    if (index >= 0 && index < profile.topics.length) profile.topics.splice(index, 1);
    list[profileIndex] = profile;
    saveAll(list);
    return profile;
  }

  // Raise (delta -1) / lower (delta +1) a topic's priority. Order = rank.
  function moveTopic(id, index, delta) {
    const list = listAll();
    const profileIndex = list.findIndex((p) => p.id === id);
    if (profileIndex === -1) return null;
    const profile = { ...list[profileIndex], topics: [...(list[profileIndex].topics || [])] };
    const target = index + delta;
    if (index < 0 || index >= profile.topics.length || target < 0 || target >= profile.topics.length) {
      saveAll(list);
      return profile;
    }
    const [moved] = profile.topics.splice(index, 1);
    profile.topics.splice(target, 0, moved);
    list[profileIndex] = profile;
    saveAll(list);
    return profile;
  }

  function deleteProfile(id) {
    const list = listAll();
    const next = list.filter((p) => p.id !== id);
    if (next.length === list.length) return false;
    saveAll(next);
    return true;
  }

  function describe(profile) {
    if (!profile) return null;
    const topics = (profile.topics || []).map((t) => ({
      label: t.label,
      icon: iconForTopic(t),
      kind: t.kind,
      sensitive: isSensitiveTopic(t),
    }));
    return {
      id: profile.id,
      name: profile.name,
      isDefault: !!profile.isDefault,
      eventId: profile.eventId || null,
      count: topics.length,
      hasSensitive: topics.some((t) => t.sensitive),
      topics,
    };
  }

  return { list, get, create, ensureDefault, update, addTopic, removeTopic, moveTopic, delete: deleteProfile, describe, inferTopic };
}