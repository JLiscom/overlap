// Event rules: window status and topic/profile validity. Everything here uses
// the same normalize path as profiles, events and matching.

import { normalizeTopic } from './normalize.js';
import { MODES } from './constants.js';

// Parse a local datetime string; garbage/unparseable → null (ignored, treated
// as "no window" so events stay open rather than vanishing).
export function parseLocalDateTime(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// 'open' | 'not-started' | 'ended'. Boundaries: at startsAt → open; at endsAt → ended.
export function eventWindowStatus(event, now = new Date()) {
  if (!event) return 'open';
  const starts = parseLocalDateTime(event.startsAt);
  const ends = parseLocalDateTime(event.endsAt);
  if (starts && now < starts) return 'not-started';
  if (ends && now >= ends) return 'ended';
  return 'open';
}

// Topic validity matrix:
//  - preset (catalog) topic  → valid iff event.useDefaults
//  - host (event custom) topic → valid iff the event defines that topic
//    (host topics override defaults-off; their icon overrides the catalog icon)
//  - custom (free-text) topic  → valid iff event.freeText
export function isTopicAllowed(topic, event) {
  if (!topic || !topic.label) return false;
  if (!event) return false;
  const normalized = normalizeTopic(topic.label);
  if (!normalized) return false;
  switch (topic.kind) {
    case 'preset':
      return event.useDefaults !== false;
    case 'host':
      return (event.customTopics || []).some(
        (t) => normalizeTopic(t && t.label) === normalized,
      );
    case 'custom':
      return !!event.freeText;
    default:
      return false;
  }
}

// Profile validity for an event. Returns { valid, reason, allowed, dropped }.
// Reasons: 'missing' | 'other-event' | 'empty' | 'topics'.
//
// Partial validity: a profile whose topics are only PARTIALLY allowed is still
// usable — `allowed` topics are sent, `dropped` ones are not (the UI warns
// that they will not be sent). Only when NO topic is allowed is the profile
// invalid ('topics').
export function profileValidity(profile, event) {
  if (!profile) return { valid: false, reason: 'missing', allowed: [], dropped: [] };
  if (!event) return { valid: false, reason: 'missing', allowed: [], dropped: [] };
  if (profile.eventId && profile.eventId !== event.id) {
    return { valid: false, reason: 'other-event', allowed: [], dropped: [] };
  }
  const topics = Array.isArray(profile.topics) ? profile.topics : [];
  if (topics.length === 0) return { valid: false, reason: 'empty', allowed: [], dropped: [] };
  const allowed = topics.filter((t) => isTopicAllowed(t, event));
  const dropped = topics.filter((t) => !isTopicAllowed(t, event));
  if (allowed.length === 0) return { valid: false, reason: 'topics', allowed, dropped };
  return { valid: true, reason: null, allowed, dropped };
}

// What a participant may pick for this event (constrained picker data).
export function eventTopicOptions(event) {
  return {
    presetsAllowed: event.useDefaults !== false,
    hostTopics: Array.isArray(event.customTopics) ? event.customTopics : [],
    freeTextAllowed: !!event.freeText,
  };
}

export function isLcd(event) {
  return !!event && event.mode === MODES.LCD;
}