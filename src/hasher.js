// Hashing: SHA-256 over normalizedTopic + salt via Web Crypto, truncated to 16
// hex chars (64 bits). One hash path for the whole app. Hashing is symmetric:
// both devices hash their own topics with the event salt and check membership
// in the other device's hash list — no server, no protocol. Icons never
// participate: only the normalized label is hashed.

import { normalizeTopic, topicLabel } from './normalize.js';

export function createHasher({ subtle, today }) {
  const now = typeof today === 'function' ? today : () => new Date();

  async function hashTopic(topic, salt) {
    const normalized = normalizeTopic(topicLabel(topic));
    const bytes = new TextEncoder().encode(normalized + String(salt ?? ''));
    const digestBuf = await subtle.digest('SHA-256', bytes);
    const digest = new Uint8Array(digestBuf);
    const out = [];
    for (let i = 0; i < 8; i++) out.push(digest[i].toString(16).padStart(2, '0'));
    return out.join('');
  }

  // Ordered, deduped: list order defines rank (matters for LCD). Duplicate
  // normalized labels collapse to a single hash at first-occurrence position.
  async function hashTopics(topics, salt) {
    const seen = new Set();
    const hashes = [];
    for (const topic of topics || []) {
      const label = topicLabel(topic);
      const normalized = normalizeTopic(label);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      hashes.push(await hashTopic(label, salt));
    }
    return hashes;
  }

  return { hashTopic, hashTopics, now };
}

// 128-bit random salt as 32 lowercase hex chars. `getRandomValues` is injected.
export function createSalt({ getRandomValues }) {
  const bytes = new Uint8Array(16);
  getRandomValues(bytes);
  let hex = '';
  for (const b of bytes) hex += b.toString(16).padStart(2, '0');
  return hex;
}