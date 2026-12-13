// Built-in topic catalog — data, kept editable. Each topic is {label, icon};
// `sensitive` marks topics that get a ⚠ marker and a share-with-care warning.

import { normalizeTopic } from './normalize.js';
import { CUSTOM_FALLBACK_ICON } from './constants.js';

export const CATALOG_GROUPS = [
  {
    group: 'Money & work',
    topics: [
      { label: 'Finance', icon: '💰' },
      { label: 'Crypto', icon: '🪙' },
      { label: 'Investing', icon: '📈' },
      { label: 'Startup', icon: '🚀' },
      { label: 'Career', icon: '💼' },
      { label: 'Education', icon: '🎓' },
      { label: 'Science', icon: '🔬' },
      { label: 'Politics', icon: '🗳️' },
    ],
  },
  {
    group: 'Active',
    topics: [
      { label: 'Tennis', icon: '🎾' },
      { label: 'Biking', icon: '🚴' },
      { label: 'Hiking', icon: '🥾' },
      { label: 'Running', icon: '🏃' },
      { label: 'Fitness', icon: '💪' },
      { label: 'Yoga', icon: '🧘' },
      { label: 'Skiing', icon: '⛷️' },
      { label: 'Camping', icon: '🏕️' },
      { label: 'Fishing', icon: '🎣' },
      { label: 'Dancing', icon: '💃' },
    ],
  },
  {
    group: 'Fun & culture',
    topics: [
      { label: 'Music', icon: '🎵' },
      { label: 'Movies', icon: '🎬' },
      { label: 'TV', icon: '📺' },
      { label: 'Books', icon: '📚' },
      { label: 'Gaming', icon: '🎮' },
      { label: 'Art', icon: '🎨' },
      { label: 'Photography', icon: '📷' },
      { label: 'Anime', icon: '🌸' },
      { label: 'History', icon: '🏛️' },
      { label: 'Space', icon: '🔭' },
      { label: 'Fashion', icon: '👗' },
      { label: 'Shopping', icon: '🛍️' },
    ],
  },
  {
    group: 'Food & drink',
    topics: [
      { label: 'Cooking', icon: '🍳' },
      { label: 'Foodie', icon: '🍜' },
      { label: 'Coffee', icon: '☕' },
      { label: 'Beer', icon: '🍺' },
      { label: 'Wine', icon: '🍷' },
    ],
  },
  {
    group: 'Life & home',
    topics: [
      { label: 'Travel', icon: '✈️' },
      { label: 'Cars', icon: '🚗' },
      { label: 'Car repair', icon: '🚙' },
      { label: 'DIY', icon: '🛠️' },
      { label: 'Gardening', icon: '🌱' },
      { label: 'Pets', icon: '🐶' },
      { label: 'Cats', icon: '🐈' },
      { label: 'Family', icon: '👨‍👩‍👧' },
      { label: 'Health', icon: '🩺' },
      { label: 'Mindfulness', icon: '🧠' },
      { label: 'Languages', icon: '🗣️' },
      { label: 'Volunteering', icon: '🤝' },
      { label: 'Spirituality', icon: '🙏' },
    ],
  },
  {
    group: 'Romance',
    topics: [{ label: 'Date?', icon: '💘', sensitive: true }],
  },
];

export const CATALOG_TOPICS = CATALOG_GROUPS.flatMap((g) =>
  g.topics.map((t) => ({ ...t, group: g.group })),
);

export function findCatalogTopic(label) {
  const normalized = normalizeTopic(label);
  if (!normalized) return null;
  return CATALOG_TOPICS.find((t) => normalizeTopic(t.label) === normalized) || null;
}

// Icon resolution: a user-provided emoji overrides the catalog icon; presets
// carry catalog emoji; anything else falls back to the custom icon.
export function iconForTopic(topic) {
  if (!topic) return CUSTOM_FALLBACK_ICON;
  if (topic.icon && String(topic.icon).trim()) return String(topic.icon).trim();
  if (topic.kind === 'preset') {
    const catalog = findCatalogTopic(topic.label);
    if (catalog) return catalog.icon;
  }
  return CUSTOM_FALLBACK_ICON;
}

// Only catalog presets can be sensitive (currently: Date?).
export function isSensitiveTopic(topic) {
  if (!topic || topic.kind !== 'preset') return false;
  const catalog = findCatalogTopic(topic.label);
  return !!(catalog && catalog.sensitive);
}