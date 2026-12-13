// One normalize path for the whole app (profiles, events, matching, validity).
// NFKC normalize → strip zero-width/invisible chars → strip all whitespace →
// trim → uppercase. " car  repair " and "CARREPAIR" are the same topic.

const INVISIBLE = /[\u200B-\u200D\uFEFF\u00A0]/g;

export function normalizeTopic(input) {
  if (input == null) return '';
  return String(input)
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, '')
    .trim()
    .toUpperCase();
}

// Topics may be strings or {label} descriptors (profiles, catalog, QR data).
export function topicLabel(topic) {
  if (topic == null) return '';
  if (typeof topic === 'string') return topic;
  return topic.label == null ? '' : String(topic.label);
}